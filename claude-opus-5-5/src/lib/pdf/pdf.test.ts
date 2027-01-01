import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { A4, A6, pdfSafe, wrap, type DocOrder } from "./common";
import { customsFormFor, customsPdf, itemWeights } from "./customs";
import { invoicePdf } from "./invoice";
import { stickersPdf } from "./sticker";

const order: DocOrder = {
  code: "7KQ2M9XA",
  status: "booked",
  service_name: "Express",
  carrier_service: "EMS Speed Post",
  country_code: "US",
  country_name: "United States",
  sender_name: "Asha Rao",
  sender_phone: "9876543210",
  sender_email: "asha@example.com",
  sender_address1: "12 MG Road",
  sender_address2: "",
  sender_city: "Gurugram",
  sender_state: "Haryana",
  sender_pincode: "122001",
  receiver_name: "José Müller — 山田",
  receiver_phone: "+1 512 555 0100",
  receiver_email: "",
  receiver_address1: "1 Main Street with a rather long address line that needs wrapping",
  receiver_address2: "Apt 4",
  receiver_city: "Austin",
  receiver_state: "TX",
  receiver_postcode: "73301",
  contents_type: "gift",
  items: [
    { description: "Books", quantity: 2, value_paise: 50000, hs_code: "490199" },
    { description: "Tea", quantity: 1, value_paise: 30000 },
  ],
  declared_value_paise: 130000,
  declared_weight_g: 900,
  actual_weight_g: 1001,
  pickup_date: "2027-01-02",
  base_rate_paise: 100000,
  margin_paise: 15000,
  gst_paise: 20700,
  total_paise: 135700,
  invoice_no: "INV/2026-27/000001",
  invoice_date: "2027-01-01",
  created_at: "2027-01-01T00:00:00Z",
};

const company = {
  company_name: "Acme Couriers Pvt Ltd",
  company_gstin: "07ABCDE1234F1Z5",
  company_address: "Connaught Place, New Delhi 110001",
  company_state_code: "07",
  company_phone: "011-5550100",
  company_email: "hello@example.com",
  sac_code: "996812",
  gst_rate_bps: 1800,
};

async function load(bytes: Uint8Array) {
  return PDFDocument.load(bytes);
}

const size = (doc: PDFDocument, i = 0) => doc.getPage(i).getSize();
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

describe("pdfSafe and wrap", () => {
  it("keeps Latin text, folds accents and replaces what standard fonts cannot draw", () => {
    expect(pdfSafe("José – “Müller” 山田")).toBe('Jose - "Muller" ??');
  });
  it("wraps to the width and splits words longer than a line", async () => {
    const { fonts } = await import("./common").then((m) => m.newDoc("t"));
    const lines = wrap("a".repeat(200), fonts.regular, 10, 100);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(fonts.regular.widthOfTextAtSize(l, 10)).toBeLessThanOrEqual(100);
  });
  it("keeps explicit line breaks instead of sanitising them away", async () => {
    const { fonts } = await import("./common").then((m) => m.newDoc("t"));
    expect(wrap("Asha Rao\n12 MG Road", fonts.regular, 10, 500)).toEqual(["Asha Rao", "12 MG Road"]);
  });
});

describe("stickersPdf", () => {
  it("renders one A6 page per order, even with non-Latin names", async () => {
    const doc = await load(await stickersPdf([order, { ...order, code: "ABCDEFGH" }], "ParcelBridge"));
    expect(doc.getPageCount()).toBe(2);
    expect(near(size(doc).width, A6[0]) && near(size(doc).height, A6[1])).toBe(true);
  });
});

describe("customs", () => {
  it("chooses CN22 for light low-value parcels and CN23 otherwise", () => {
    expect(customsFormFor(order)).toBe("cn22");
    expect(customsFormFor({ ...order, actual_weight_g: 2500 })).toBe("cn23");
    expect(customsFormFor({ ...order, declared_value_paise: 30_000_01 })).toBe("cn23");
  });

  it("splits the weight across items so the lines add up to the total", () => {
    const w = itemWeights(order);
    expect(w.reduce((a, b) => a + b, 0)).toBe(1001);
    expect(w).toEqual([668, 333]);
  });

  it("renders CN22 on A6 and CN23 on A4", async () => {
    const cn22 = await load(await customsPdf(order, "cn22", "2027-01-02"));
    expect(near(size(cn22).width, A6[0])).toBe(true);
    const cn23 = await load(await customsPdf(order, "cn23", "2027-01-02"));
    expect(near(size(cn23).width, A4[0])).toBe(true);
  });
});

describe("invoicePdf", () => {
  it("renders an A4 invoice", async () => {
    const doc = await load(
      await invoicePdf(order, company, "ParcelBridge", [
        { method: "razorpay", amount_paise: 135700, paid_at: "2027-01-01T10:00:00Z", kind: "booking" },
      ]),
    );
    expect(doc.getTitle()).toBe("Invoice INV/2026-27/000001");
    expect(near(size(doc).height, A4[1])).toBe(true);
  });

  it("refuses to render before an invoice number exists", async () => {
    await expect(invoicePdf({ ...order, invoice_no: null }, company, "B", [])).rejects.toThrow(/invoice number/);
  });
});
