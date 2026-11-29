// Batch booking from an Excel upload. Each data row is one parcel. The parser is defensive:
// a bad row is reported with its row number and reason, and the good rows still book — the
// customer should not lose a whole batch because one cell was wrong. Headers are matched by
// name (case/whitespace-insensitive) so a lightly re-ordered template still works.
//
// We keep the parser decoupled from exceljs's exact (and version-flaky) type surface: the
// only thing we rely on from a row is the three operations below.

import ExcelJS from "exceljs";

export interface ParcelDraft {
  receiverName: string;
  receiverPhone: string;
  receiverEmail?: string;
  receiverAddress: string;
  destinationCountry: string; // ISO 3166-1 alpha-2
  declaredWeightKg: number;
  contents: string; // description of contents (also feeds CN22)
  customsValuePaise?: number; // declared customs value, optional
  reference?: string; // the customer's own reference for this parcel
}

export interface RowError {
  row: number; // 1-based, as the customer sees it in the sheet
  reason: string;
}

export interface ParseResult {
  drafts: ParcelDraft[];
  errors: RowError[];
  totalRows: number;
}

// The minimal row shape we use. exceljs satisfies this; naming it keeps the parser honest
// about what it actually depends on.
interface RowLike {
  eachCell(cb: (cell: { value: unknown }, col: number) => void): void;
  getCell(n: number): { value: unknown };
  values: unknown[];
}

// Header aliases: the canonical field and the spellings we accept.
const ALIASES: Record<keyof ParcelDraft, string[]> = {
  receiverName: ["receiver name", "recipient name", "name", "consignee"],
  receiverPhone: ["receiver phone", "phone", "mobile", "contact number", "receiver contact"],
  receiverEmail: ["receiver email", "email", "recipient email"],
  receiverAddress: ["receiver address", "address", "delivery address", "consignee address"],
  destinationCountry: ["destination country", "country", "destination", "country code"],
  declaredWeightKg: ["weight kg", "weight", "declared weight", "declaredweightkg", "weight(kg)", "weight (kg)"],
  contents: ["contents", "description", "contents description", "item"],
  customsValuePaise: ["customs value", "value", "declared value", "value inr", "value (inr)"],
  reference: ["reference", "ref", "order ref", "customer ref"]
};

const REQUIRED: (keyof ParcelDraft)[] = [
  "receiverName",
  "receiverPhone",
  "receiverAddress",
  "destinationCountry",
  "declaredWeightKg",
  "contents"
];

function normalize(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

// Map a sheet's header row to canonical field names, so we read cells by meaning, not column.
function headerIndex(row: RowLike): Map<string, number> {
  const map = new Map<string, number>();
  row.eachCell((cell, col) => {
    const n = normalize(cellText(cell.value));
    if (!n) return;
    for (const [field, aliases] of Object.entries(ALIASES)) {
      if (aliases.includes(n) && !map.has(field)) map.set(field, col - 1);
    }
  });
  return map;
}

function asNumber(text: string): number | undefined {
  if (text === "") return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

export async function parseBatch(buffer: Buffer): Promise<ParseResult> {
  // exceljs 4.x reads through a workbook instance; there is no top-level buffer reader.
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return { drafts: [], errors: [], totalRows: 0 };

  const results: ParcelDraft[] = [];
  const errors: RowError[] = [];

  // First row is the header. Data starts at row 2.
  let map = new Map<string, number>();
  for (let r = 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r) as unknown as RowLike;
    if (r === 1) {
      map = headerIndex(row);
      continue;
    }
    // Skip fully blank rows (Excel often carries trailing empties).
    const anyValue = row.values.some((v) => v !== null && v !== undefined && v !== "");
    if (!anyValue) continue;

    const at = (field: string) => {
      const idx = map.get(field);
      return idx === undefined ? "" : cellText(row.getCell(idx + 1).value);
    };

    const customsRaw = asNumber(at("customsValuePaise"));
    const draft: ParcelDraft = {
      receiverName: at("receiverName"),
      receiverPhone: at("receiverPhone"),
      receiverEmail: at("receiverEmail") || undefined,
      receiverAddress: at("receiverAddress"),
      destinationCountry: at("destinationCountry").toUpperCase(),
      declaredWeightKg: asNumber(at("declaredWeightKg")) ?? NaN,
      contents: at("contents"),
      customsValuePaise: customsRaw === undefined ? undefined : Math.round(customsRaw * 100),
      reference: at("reference") || undefined
    };

    const missing = REQUIRED.filter((f) => {
      if (f === "declaredWeightKg") return !Number.isFinite(draft.declaredWeightKg) || draft.declaredWeightKg <= 0;
      return (draft[f] as string) === "";
    });
    if (missing.length > 0) {
      errors.push({ row: r, reason: `missing or invalid: ${missing.join(", ")}` });
      continue;
    }
    // A two-letter country code is the only accepted spelling; flag, don't crash.
    if (!/^[A-Z]{2}$/.test(draft.destinationCountry)) {
      errors.push({ row: r, reason: `country "${draft.destinationCountry}" is not a 2-letter code` });
      continue;
    }

    results.push(draft);
  }

  return { drafts: results, errors, totalRows: sheet.rowCount };
}
