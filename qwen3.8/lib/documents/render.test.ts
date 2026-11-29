import { describe, it, expect } from "vitest";
import { renderSticker, renderCustoms, renderInvoice } from "./render";
import type { Order, Parcel, Payment } from "../domain/model";

function parcel(): Parcel {
  return {
    id: "parc_1",
    ref: "BR-1-P1",
    orderId: "ord_1",
    receiver: { name: "Ravi", phone: "+919000000001", address: "12 MG Road, Delhi 110001" },
    destinationCountry: "US",
    declaredWeightKg: 0.3,
    actualWeightKg: 0.4,
    contents: "Books (paperback, non-electronic)",
    customsValuePaise: 20000,
    status: "shipped",
    quote: { basePaise: 49500, marginPaise: 9900, totalPaise: 59400 }
  };
}

function isPdf(buf: Buffer): boolean {
  return buf.subarray(0, 5).toString("latin1") === "%PDF-";
}

describe("documents — renderers produce valid PDFs", () => {
  it("renders an A6 sticker with a QR", async () => {
    const buf = await renderSticker(parcel(), "https://brand.example", "Brand Courier");
    expect(isPdf(buf)).toBe(true);
    expect(buf.length).toBeGreaterThan(500);
  });

  it("renders a CN22/CN23 customs declaration", async () => {
    const buf = await renderCustoms(parcel(), { name: "Agency", phone: "+9111", address: "Connaught Place" }, "Brand Courier");
    expect(isPdf(buf)).toBe(true);
  });

  it("renders a GST invoice", async () => {
    const order: Order = {
      id: "ord_1",
      ref: "BR-1",
      customerId: "cust_1",
      customer: { id: "cust_1", name: "Anita", phone: "+919876500001", email: "a@x.com" },
      status: "paid",
      createdAt: "2026-11-01T00:00:00Z",
      parcels: [parcel()]
    };
    const payment: Payment = { id: "p", orderId: "ord_1", amountPaise: 59400, status: "paid", source: "online", kind: "initial" };
    const buf = await renderInvoice(order, [payment], {
      invoiceNo: "INV-1",
      sellerName: "Brand Courier",
      gstin: "07ABCDE1234F1Z5",
      gstRateBps: 1800
    });
    expect(isPdf(buf)).toBe(true);
  });
});
