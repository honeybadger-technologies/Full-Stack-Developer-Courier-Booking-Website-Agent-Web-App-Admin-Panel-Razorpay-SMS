import { describe, it, expect } from "vitest";
import { stickerData, customsData, invoiceData, CN23_MAX_VALUE_PAISE } from "./data";
import { decode } from "../qr/contract";
import type { Order, Parcel, Payment } from "../domain/model";

function parcel(over: Partial<Parcel> = {}): Parcel {
  return {
    id: "parc_1",
    ref: "BR-1-P1",
    orderId: "ord_1",
    receiver: { name: "Ravi", phone: "+919000000001", address: "Delhi" },
    destinationCountry: "US",
    declaredWeightKg: 0.3,
    contents: "Books",
    status: "quoted",
    quote: { basePaise: 49500, marginPaise: 9900, totalPaise: 59400 },
    ...over
  };
}

describe("documents — sticker", () => {
  it("embeds a decodable QR that resolves to the branded tracker, not India Post", () => {
    const s = stickerData(parcel(), "https://brand.example");
    const decoded = decode(s.qr);
    expect(decoded.o).toBe("BR-1-P1");
    expect(decoded.u).toBe("https://brand.example/track/BR-1-P1");
    expect(s.qr).not.toContain("indiapost");
  });

  it("carries receiver and package summary for the counter clerk", () => {
    const s = stickerData(parcel(), "https://brand.example");
    expect(s.receiver.name).toBe("Ravi");
    expect(s.packageInfo.declaredWeightKg).toBe(0.3);
    expect(s.packageInfo.destinationCountry).toBe("US");
  });
});

describe("documents — customs form choice", () => {
  it("uses CN23 for low-value parcels and CN22 above the threshold", () => {
    const low = customsData(parcel({ customsValuePaise: CN23_MAX_VALUE_PAISE }), { name: "S", phone: "p", address: "a" });
    expect(low.form).toBe("CN23");
    const high = customsData(
      parcel({ customsValuePaise: CN23_MAX_VALUE_PAISE + 1 }),
      { name: "S", phone: "p", address: "a" }
    );
    expect(high.form).toBe("CN22");
  });

  it("prefers the actual weight for the customs form once known", () => {
    const c = customsData(
      parcel({ customsValuePaise: 1000, actualWeightKg: 1.2, declaredWeightKg: 0.3 }),
      { name: "S", phone: "p", address: "a" }
    );
    expect(c.weightKg).toBe(1.2);
    expect(c.declaredValuePaise).toBe(1000);
  });
});

describe("documents — GST invoice", () => {
  it("computes GST on the customer-facing charge and marks paid state", () => {
    const order: Order = {
      id: "ord_1",
      ref: "BR-1",
      customerId: "cust_1",
      customer: { id: "cust_1", name: "Anita", phone: "+919876500001", email: "a@x.com" },
      status: "paid",
      createdAt: "2026-11-01T00:00:00Z",
      parcels: [parcel(), parcel({ ref: "BR-1-P2", id: "parc_2", quote: { basePaise: 73000, marginPaise: 14600, totalPaise: 87600 } })]
    };
    const paid: Payment = { id: "p", orderId: "ord_1", amountPaise: 0, status: "paid", source: "online", kind: "initial" };
    const inv = invoiceData(order, [paid], {
      invoiceNo: "INV-100",
      sellerName: "Brand Courier",
      gstin: "07ABCDE1234F1Z5",
      gstRateBps: 1800,
      date: "2026-11-01T00:00:00Z"
    });
    // subtotal = 59400 + 87600 = 147000; GST 18% = 26460; total = 173460
    expect(inv.subtotalPaise).toBe(147000);
    expect(inv.gstPaise).toBe(Math.round((147000 * 1800) / 10000));
    expect(inv.totalPaise).toBe(inv.subtotalPaise + inv.gstPaise);
    expect(inv.paid).toBe(true);
    expect(inv.lines).toHaveLength(2);
  });

  it("reports unpaid when no payment is settled", () => {
    const order: Order = {
      id: "ord_1",
      ref: "BR-1",
      customerId: "c",
      customer: { id: "c", name: "A", phone: "p", email: "e" },
      status: "quoted",
      createdAt: "x",
      parcels: [parcel()]
    };
    expect(invoiceData(order, [], { invoiceNo: "1", sellerName: "S", gstin: "G", gstRateBps: 1800 }).paid).toBe(false);
  });
});
