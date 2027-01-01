import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildRatesWorkbook, parseRatesWorkbook } from "./rates-sheet";

const known = { countries: new Set(["US", "GB"]), services: new Set(["express", "economy"]) };
const toAB = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

describe("rates workbook", () => {
  it("round-trips an export through the importer", async () => {
    const rows = [
      { country_code: "US", service_code: "express", max_weight_g: 500, price_paise: 110050 },
      { country_code: "GB", service_code: "economy", max_weight_g: 250, price_paise: 45000 },
    ];
    const parsed = await parseRatesWorkbook(toAB(await buildRatesWorkbook(rows)), known);
    expect(parsed).toEqual({ rows, errors: [] });
  });

  it("rejects the whole file when any row is bad", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Rates");
    ws.addRow(["Country code", "Service", "Max weight (g)", "Price (INR)"]);
    ws.addRow(["us", "Express", 500, 1100]);
    ws.addRow(["XX", "express", 500, 1100]);
    ws.addRow(["US", "express", 500, 1200]);
    ws.addRow(["US", "express", "1.5kg", 1200]);
    const parsed = await parseRatesWorkbook(toAB(Buffer.from(await wb.xlsx.writeBuffer())), known);
    expect(parsed.rows).toEqual([]);
    expect(parsed.errors).toEqual([
      'Row 3: unknown country code "XX"',
      "Row 4: duplicate slab US express 500 g",
      "Row 5: max weight must be whole grams",
    ]);
  });

  it("rejects a sheet with the wrong headers", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("x").addRow(["Country", "Price"]);
    const parsed = await parseRatesWorkbook(toAB(Buffer.from(await wb.xlsx.writeBuffer())), known);
    expect(parsed.errors[0]).toMatch(/First row must be/);
  });
});
