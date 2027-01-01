import ExcelJS from "exceljs";
import { rupeesToPaise } from "./format";

export type RateRow = { country_code: string; service_code: string; max_weight_g: number; price_paise: number };

const HEADERS = ["Country code", "Service", "Max weight (g)", "Price (INR)"];
const MAX_ROWS = 20000;

export async function buildRatesWorkbook(rows: RateRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rates");
  ws.addRow(HEADERS).font = { bold: true };
  for (const r of rows) ws.addRow([r.country_code, r.service_code, r.max_weight_g, r.price_paise / 100]);
  ws.columns.forEach((c) => (c.width = 16));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const text = (v: ExcelJS.CellValue) =>
  v === null || v === undefined ? "" : typeof v === "object" && "result" in v ? String(v.result ?? "") : String(v).trim();

/** Parses an uploaded carrier tariff. All-or-nothing: any bad row rejects the file. */
export async function parseRatesWorkbook(
  data: ArrayBuffer,
  known: { countries: Set<string>; services: Set<string> },
): Promise<{ rows: RateRow[]; errors: string[] }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data);
  } catch {
    return { rows: [], errors: ["Not a readable .xlsx file"] };
  }
  const ws = wb.worksheets[0];
  const header = (ws?.getRow(1).values as ExcelJS.CellValue[] | undefined)?.slice(1).map(text) ?? [];
  if (HEADERS.some((h, i) => header[i]?.toLowerCase() !== h.toLowerCase())) {
    return { rows: [], errors: [`First row must be: ${HEADERS.join(", ")}`] };
  }
  const rows: RateRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  ws.eachRow((r, n) => {
    if (n === 1 || errors.length >= 20) return;
    const [c, s, w, p] = [1, 2, 3, 4].map((i) => text(r.getCell(i).value));
    if (!c && !s && !w && !p) return;
    const country = c.toUpperCase();
    const service = s.toLowerCase();
    const weight = /^\d+$/.test(w) ? Number(w) : NaN;
    const price = rupeesToPaise(p);
    const key = `${country}|${service}|${weight}`;
    if (!known.countries.has(country)) errors.push(`Row ${n}: unknown country code "${c}"`);
    else if (!known.services.has(service)) errors.push(`Row ${n}: unknown service "${s}"`);
    else if (!(weight > 0)) errors.push(`Row ${n}: max weight must be whole grams`);
    else if (price === null) errors.push(`Row ${n}: price must be a rupee amount`);
    else if (seen.has(key)) errors.push(`Row ${n}: duplicate slab ${country} ${service} ${weight} g`);
    else {
      seen.add(key);
      rows.push({ country_code: country, service_code: service, max_weight_g: weight, price_paise: price });
    }
  });
  if (rows.length > MAX_ROWS) errors.push(`At most ${MAX_ROWS} rows per file`);
  if (!rows.length && !errors.length) errors.push("The sheet has no rates");
  return errors.length ? { rows: [], errors } : { rows, errors };
}
