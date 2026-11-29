import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { PassThrough } from "node:stream";
import { parseBatch } from "./parse";

// exceljs 4.x writes through a stream; collect it into a Buffer.
function workbookToBuffer(rows: string[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Parcels");
  rows.forEach((r) => ws.addRow(r));
  return new Promise((resolve, reject) => {
    const out = new PassThrough();
    const chunks: Buffer[] = [];
    out.on("data", (c) => chunks.push(c));
    out.on("end", () => resolve(Buffer.concat(chunks)));
    out.on("error", reject);
    void wb.xlsx.write(out);
  });
}

const HEADER = [
  "Receiver Name",
  "Phone",
  "Delivery Address",
  "Country",
  "Weight (kg)",
  "Contents",
  "Value (INR)",
  "Reference"
];

describe("excel — parseBatch", () => {
  it("books valid rows and reports bad rows by their 1-based row number", async () => {
    const buf = await workbookToBuffer([
      HEADER,
      ["Ravi Kumar", "+919876500001", "12 MG Road, New Delhi, 110001", "US", "0.5", "Books", "500", "ORD-1"],
      ["Priya S", "+919876500002", "45 Link Road, Mumbai", "GB", "1.2", "Gift box", "1200", "ORD-2"],
      // bad: missing phone + non-positive weight
      ["No Phone", "", "Nowhere", "US", "0", "Stones"],
      // bad: country not a 2-letter code
      ["Bad Country", "+919876500003", "Here", "USA", "0.3", "Tea"]
    ]);

    const res = await parseBatch(buf);
    expect(res.drafts).toHaveLength(2);
    expect(res.drafts[0]).toMatchObject({
      receiverName: "Ravi Kumar",
      destinationCountry: "US",
      declaredWeightKg: 0.5,
      customsValuePaise: 50000
    });
    // The two bad rows are reported with their sheet row numbers (4 and 5).
    const badRows = res.errors.map((e) => e.row).sort();
    expect(badRows).toEqual([4, 5]);
    expect(res.errors.some((e) => e.row === 4 && /weight/i.test(e.reason))).toBe(true);
    expect(res.errors.some((e) => e.row === 5 && /country/.test(e.reason))).toBe(true);
  });

  it("matches headers by meaning, ignoring case and spacing", async () => {
    const buf = await workbookToBuffer([
      ["consignee", "mobile", "address", "country code", "declared weight", "item"],
      ["A B", "+919876500099", "Somewhere", "jp", "0.4", "Socks"]
    ]);
    const res = await parseBatch(buf);
    expect(res.drafts).toHaveLength(1);
    expect(res.drafts[0]?.destinationCountry).toBe("JP"); // normalised to upper-case
    expect(res.drafts[0]?.contents).toBe("Socks");
  });

  it("returns an empty result for a workbook with no data sheet", async () => {
    const buf = await workbookToBuffer([]);
    const res = await parseBatch(buf);
    expect(res.drafts).toEqual([]);
    expect(res.errors).toEqual([]);
  });
});
