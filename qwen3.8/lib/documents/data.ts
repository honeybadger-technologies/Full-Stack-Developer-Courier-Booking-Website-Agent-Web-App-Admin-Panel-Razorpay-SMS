// The data behind the printed documents. Kept pure and separate from PDF rendering so the
// *content* (what the customer and customs see) is testable without a PDF library, and the
// renderer is a thin wrapper. Three documents: the A6 sticker, the CN22/CN23 customs form,
// and the GST invoice. None of them may expose the carrier (India Post) or the agency's
// internal identity — the customer sees only the brand.

import { fmt } from "../money/money";
import { encode as encodeQr, type QrPayload } from "../qr/contract";
import type { Order, Parcel, Payment } from "../domain/model";

// ---- Sticker (A6) -----------------------------------------------------------

export interface StickerData {
  orderRef: string;
  receiver: { name: string; phone: string; address: string };
  packageInfo: {
    contents: string;
    declaredWeightKg: number;
    destinationCountry: string;
  };
  qr: string; // the QR content (the versioned contract payload), rendered to an image
  qrDataUrl?: string; // filled by the renderer; the content is what matters for tests
}

// The sticker carries the order ref, the receiver, the package summary, and a QR that resolves
// to the branded tracker. The QR payload is the contract in lib/qr.
export function stickerData(parcel: Parcel, trackHost: string): StickerData {
  const payload: Omit<QrPayload, "v"> = { o: parcel.ref, p: parcel.id, u: `${trackHost}/track/${parcel.ref}` };
  return {
    orderRef: parcel.ref,
    receiver: {
      name: parcel.receiver.name,
      phone: parcel.receiver.phone,
      address: parcel.receiver.address
    },
    packageInfo: {
      contents: parcel.contents,
      declaredWeightKg: parcel.declaredWeightKg,
      destinationCountry: parcel.destinationCountry
    },
    qr: encodeQr(payload)
  };
}

// ---- Customs declaration (CN22 / CN23) --------------------------------------
// CN23 is used for small, low-value non-commercial shipments; CN22 for larger or commercial
// ones. We pick by a value threshold and fill both from the parcel; the threshold and form
// choice are the agency's, configurable in the handover.

export interface CustomsData {
  form: "CN22" | "CN23";
  sender: { name: string; phone: string; address: string };
  receiver: { name: string; phone: string; address: string };
  contents: string;
  quantity: number;
  weightKg: number;
  declaredValuePaise: number;
  countryOfOrigin: string;
  destinationCountry: string;
  reference: string;
}

// CN23 covers small, non-commercial, low-value parcels; above the threshold we use CN22.
export const CN23_MAX_VALUE_PAISE = 5_00_000; // ₹5,000

export function customsData(
  parcel: Parcel,
  sender: { name: string; phone: string; address: string },
  countryOfOrigin = "IN"
): CustomsData {
  const value = parcel.customsValuePaise ?? 0;
  return {
    form: value > CN23_MAX_VALUE_PAISE ? "CN22" : "CN23",
    sender,
    receiver: {
      name: parcel.receiver.name,
      phone: parcel.receiver.phone,
      address: parcel.receiver.address
    },
    contents: parcel.contents,
    quantity: 1,
    weightKg: parcel.actualWeightKg ?? parcel.declaredWeightKg,
    declaredValuePaise: value,
    countryOfOrigin,
    destinationCountry: parcel.destinationCountry,
    reference: parcel.ref
  };
}

// ---- GST invoice ------------------------------------------------------------

export interface InvoiceLine {
  parcelRef: string;
  description: string;
  basePaise: number;
  marginPaise: number;
}

export interface InvoiceData {
  invoiceNo: string;
  date: string;
  seller: { name: string; gstin: string };
  buyer: { name: string; email: string; phone: string };
  lines: InvoiceLine[];
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  gstRateBps: number;
  paid: boolean;
}

// The GST invoice is built from the order and its payments. GST is charged on the
// customer-facing charge (base + margin) at the configured rate; the rate and basis are
// configurable and flagged in the handover for the client's accountant to confirm.
export function invoiceData(
  order: Order,
  payments: Payment[],
  opts: { invoiceNo: string; sellerName: string; gstin: string; gstRateBps: number; date?: string }
): InvoiceData {
  const lines: InvoiceLine[] = order.parcels.map((p) => ({
    parcelRef: p.ref,
    description: `${p.destinationCountry} · ${p.contents}`,
    basePaise: p.quote.basePaise,
    marginPaise: p.quote.marginPaise
  }));
  const subtotalPaise = order.parcels.reduce((s, p) => s + p.quote.totalPaise, 0);
  const gstPaise = Math.round((subtotalPaise * opts.gstRateBps) / 10_000);
  const paid = payments.some((p) => p.status === "paid");
  return {
    invoiceNo: opts.invoiceNo,
    date: opts.date ?? new Date().toISOString(),
    seller: { name: opts.sellerName, gstin: opts.gstin },
    buyer: { name: order.customer.name, email: order.customer.email, phone: order.customer.phone },
    lines,
    subtotalPaise,
    gstPaise,
    totalPaise: subtotalPaise + gstPaise,
    gstRateBps: opts.gstRateBps,
    paid
  };
}

export { fmt as moneyFmt };
