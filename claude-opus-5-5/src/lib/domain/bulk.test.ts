import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { BULK_COLUMNS, buildBulkTemplate, parseBulkWorkbook } from "./bulk";

const countries = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
];

async function workbook(rows: (string | number | null)[][], headers = BULK_COLUMNS.map((c) => c.header)) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Parcels");
  ws.addRow(headers);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const good = [
  "John Doe", "+1 512 555 0100", "john@example.com", "1 Main St", "", "Austin", "TX", "73301",
  "US", "express", 900, "gift", "Books", 2, 500, "490199",
];

describe("parseBulkWorkbook", () => {
  it("turns each filled row into a validated parcel", async () => {
    const res = await parseBulkWorkbook(await workbook([good]), countries);
    expect(res.errors).toEqual([]);
    expect(res.parcels).toHaveLength(1);
    expect(res.parcels[0]).toMatchObject({
      row: 2,
      parcel: {
        receiver_name: "John Doe",
        country_code: "US",
        service_code: "express",
        declared_weight_g: 900,
        contents_type: "gift",
        items: [{ description: "Books", quantity: 2, value_paise: 50000, hs_code: "490199" }],
      },
    });
  });

  it("accepts a country name, any header case, and skips blank rows", async () => {
    const headers = BULK_COLUMNS.map((c) => c.header.toUpperCase());
    const row = [...good];
    row[8] = "united kingdom";
    const res = await parseBulkWorkbook(await workbook([row, [], row], headers), countries);
    expect(res.errors).toEqual([]);
    expect(res.parcels.map((p) => p.row)).toEqual([2, 4]);
    expect(res.parcels[0].parcel.country_code).toBe("GB");
  });

  it("reports every bad row with its row number and field", async () => {
    const noName = [...good];
    noName[0] = "";
    const badCountry = [...good];
    badCountry[8] = "Narnia";
    const heavy = [...good];
    heavy[10] = "lots";
    const res = await parseBulkWorkbook(await workbook([good, noName, badCountry, heavy]), countries);
    expect(res.parcels.map((p) => p.row)).toEqual([2]);
    expect(res.errors).toEqual([
      { row: 3, message: expect.stringMatching(/Receiver name/) },
      { row: 4, message: expect.stringMatching(/country/i) },
      { row: 5, message: expect.stringMatching(/weight/i) },
    ]);
  });

  it("rejects a sheet missing required columns", async () => {
    const res = await parseBulkWorkbook(await workbook([good], ["Receiver name", "Country"]), countries);
    expect(res.parcels).toEqual([]);
    expect(res.errors[0].row).toBe(1);
    expect(res.errors[0].message).toMatch(/Missing columns/);
  });

  it("rejects a file that is not a workbook", async () => {
    const res = await parseBulkWorkbook(Buffer.from("not a zip"), countries);
    expect(res.errors).toEqual([{ row: 0, message: expect.stringMatching(/Excel/) }]);
  });

  it("caps the number of rows", async () => {
    const rows = Array.from({ length: 501 }, () => good);
    const res = await parseBulkWorkbook(await workbook(rows), countries);
    expect(res.parcels).toEqual([]);
    expect(res.errors[0].message).toMatch(/500/);
  });
});

describe("buildBulkTemplate", () => {
  it("produces a workbook the parser accepts once a row is filled in", async () => {
    const buf = await buildBulkTemplate();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    ws.addRow(good);
    const res = await parseBulkWorkbook(Buffer.from(await wb.xlsx.writeBuffer()), countries);
    // The template's example row plus the one added here.
    expect(res.errors).toEqual([]);
    expect(res.parcels.length).toBe(2);
  });
});
