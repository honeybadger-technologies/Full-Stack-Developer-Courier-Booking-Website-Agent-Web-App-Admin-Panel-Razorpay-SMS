import ExcelJS from "exceljs";
import { rupeesToPaise } from "./format";
import { parcelSchema, type ParcelInput } from "./order-input";

export const MAX_BULK_ROWS = 500;

type Column = { key: string; header: string; required: boolean; example: string | number };

export const BULK_COLUMNS: Column[] = [
  { key: "receiver_name", header: "Receiver name", required: true, example: "John Doe" },
  { key: "receiver_phone", header: "Receiver phone", required: false, example: "+1 512 555 0100" },
  { key: "receiver_email", header: "Receiver email", required: false, example: "john@example.com" },
  { key: "receiver_address1", header: "Address line 1", required: true, example: "1 Main Street" },
  { key: "receiver_address2", header: "Address line 2", required: false, example: "Apt 4" },
  { key: "receiver_city", header: "City", required: true, example: "Austin" },
  { key: "receiver_state", header: "State / region", required: false, example: "TX" },
  { key: "receiver_postcode", header: "Postcode", required: false, example: "73301" },
  { key: "country", header: "Country", required: true, example: "US" },
  { key: "service_code", header: "Service", required: true, example: "express" },
  { key: "weight_g", header: "Weight (g)", required: true, example: 900 },
  { key: "contents_type", header: "Contents type", required: false, example: "gift" },
  { key: "item_description", header: "Item description", required: true, example: "Books" },
  { key: "item_quantity", header: "Quantity", required: false, example: 2 },
  { key: "item_value", header: "Value per item (INR)", required: true, example: 500 },
  { key: "hs_code", header: "HS code", required: false, example: "490199" },
];

export type BulkRow = { row: number; parcel: ParcelInput };
export type BulkError = { row: number; message: string };
export type BulkResult = { parcels: BulkRow[]; errors: BulkError[] };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("text" in value) return String(value.text);
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    return "";
  }
  return String(value).trim();
}

const toInt = (s: string) => (/^\d+$/.test(s) ? Number(s) : Number.NaN);

export async function parseBulkWorkbook(
  data: Buffer | ArrayBuffer,
  countries: { code: string; name: string }[],
): Promise<BulkResult> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data as ArrayBuffer);
  } catch {
    return { parcels: [], errors: [{ row: 0, message: "The file is not a readable Excel (.xlsx) workbook." }] };
  }
  const ws = wb.worksheets[0];
  if (!ws) return { parcels: [], errors: [{ row: 0, message: "The workbook has no sheets." }] };

  const colIndex = new Map<string, number>();
  ws.getRow(1).eachCell((cell, col) => {
    const match = BULK_COLUMNS.find((c) => norm(c.header) === norm(cellText(cell.value)));
    if (match) colIndex.set(match.key, col);
  });
  const missing = BULK_COLUMNS.filter((c) => c.required && !colIndex.has(c.key)).map((c) => c.header);
  if (missing.length) {
    return { parcels: [], errors: [{ row: 1, message: `Missing columns: ${missing.join(", ")}` }] };
  }

  const byCode = new Map(countries.map((c) => [c.code.toUpperCase(), c.code]));
  const byName = new Map(countries.map((c) => [norm(c.name), c.code]));

  const rows: { row: number; get: (key: string) => string }[] = [];
  ws.eachRow((r, rowNumber) => {
    if (rowNumber === 1) return;
    const get = (key: string) => {
      const col = colIndex.get(key);
      return col ? cellText(r.getCell(col).value) : "";
    };
    if (BULK_COLUMNS.every((c) => get(c.key) === "")) return;
    rows.push({ row: rowNumber, get });
  });

  if (rows.length > MAX_BULK_ROWS) {
    return {
      parcels: [],
      errors: [{ row: 0, message: `Upload at most ${MAX_BULK_ROWS} parcels per file (found ${rows.length}).` }],
    };
  }

  const result: BulkResult = { parcels: [], errors: [] };
  for (const { row, get } of rows) {
    const countryRaw = get("country");
    const country = byCode.get(countryRaw.toUpperCase()) ?? byName.get(norm(countryRaw)) ?? "";
    if (!country) {
      result.errors.push({ row, message: `Unknown destination country "${countryRaw}"` });
      continue;
    }
    const valuePaise = rupeesToPaise(get("item_value"));
    const parsed = parcelSchema.safeParse({
      service_code: get("service_code").toLowerCase(),
      country_code: country,
      receiver_name: get("receiver_name"),
      receiver_phone: get("receiver_phone"),
      receiver_email: get("receiver_email"),
      receiver_address1: get("receiver_address1"),
      receiver_address2: get("receiver_address2"),
      receiver_city: get("receiver_city"),
      receiver_state: get("receiver_state"),
      receiver_postcode: get("receiver_postcode"),
      contents_type: (get("contents_type") || "gift").toLowerCase().replace(/\s+/g, "_"),
      items: [
        {
          description: get("item_description"),
          quantity: get("item_quantity") ? toInt(get("item_quantity")) : 1,
          value_paise: valuePaise ?? Number.NaN,
          hs_code: get("hs_code"),
        },
      ],
      declared_weight_g: toInt(get("weight_g")),
    });
    if (parsed.success) {
      result.parcels.push({ row, parcel: parsed.data });
    } else {
      const issue = parsed.error.issues[0];
      const field = issue.path.join(".");
      const label =
        field === "declared_weight_g" ? "Weight (g) must be a whole number of grams"
        : field === "items.0.value_paise" ? "Value per item (INR) must be an amount"
        : field === "items.0.quantity" ? "Quantity must be a whole number"
        : issue.message;
      result.errors.push({ row, message: label });
    }
  }
  return result;
}

export async function buildBulkTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Parcels");
  ws.columns = BULK_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: Math.max(14, c.header.length + 4) }));
  ws.getRow(1).font = { bold: true };
  ws.addRow(Object.fromEntries(BULK_COLUMNS.map((c) => [c.key, c.example])));
  const help = wb.addWorksheet("Help");
  help.addRow(["Column", "Required", "Notes"]);
  help.getRow(1).font = { bold: true };
  const notes: Record<string, string> = {
    country: "Two-letter code (US, GB, AE) or the country name",
    service_code: "express, standard or economy",
    weight_g: "Whole grams, e.g. 1250 for 1.25 kg",
    contents_type: "gift, documents, sample, merchandise, returned_goods or other (default gift)",
    item_value: "Value of one item in rupees, used on the customs form",
    hs_code: "Optional 6-10 digit customs tariff code",
  };
  for (const c of BULK_COLUMNS) help.addRow([c.header, c.required ? "Yes" : "No", notes[c.key] ?? ""]);
  help.getColumn(1).width = 24;
  help.getColumn(3).width = 70;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
