// The printed documents the admin generates (AC3): the A6 sticker, the CN22/CN23 customs form, and
// the GST invoice. Each is built from the order data (the content is tested in documents/data) and
// rendered server-side so the customer and agent never see a carrier- or agency-branded PDF — only
// the brand's. Seller identity + GSTIN come from env; the brand is the customer's only view.

import "server-only";
import { adminOrder, adminPayments } from "./data";
import { renderSticker, renderCustoms, renderInvoice } from "../documents/render";
import { loadConfig } from "../config/env";

// The agency's identity for the documents. Kept out of the brand the customer sees.
function seller() {
  const env = process.env;
  return {
    name: env.SELLER_NAME ?? loadConfig().brandName,
    gstin: env.GSTIN ?? "000000000000",
    sender: {
      name: env.SELLER_NAME ?? loadConfig().brandName,
      phone: env.SENDER_PHONE ?? "+910000000000",
      address: env.SENDER_ADDRESS ?? "New Delhi, IN"
    }
  };
}

export async function stickerPdf(ref: string, parcelId?: string): Promise<Buffer> {
  const order = await adminOrder(ref);
  if (!order) throw new Error(`no order ${ref}`);
  const parcel = order.parcels.find((p) => p.id === parcelId) ?? order.parcels[0];
  if (!parcel) throw new Error(`no parcel for ${ref}`);
  return renderSticker(parcel, loadConfig().trackUrl, loadConfig().brandName);
}

export async function customsPdf(ref: string, parcelId?: string): Promise<Buffer> {
  const order = await adminOrder(ref);
  if (!order) throw new Error(`no order ${ref}`);
  const parcel = order.parcels.find((p) => p.id === parcelId) ?? order.parcels[0];
  if (!parcel) throw new Error(`no parcel for ${ref}`);
  return renderCustoms(parcel, seller().sender, loadConfig().brandName);
}

export async function invoicePdf(ref: string): Promise<Buffer> {
  const order = await adminOrder(ref);
  if (!order) throw new Error(`no order ${ref}`);
  const payments = await adminPayments(ref);
  const s = seller();
  return renderInvoice(order, payments, {
    invoiceNo: order.ref,
    sellerName: s.name,
    gstin: s.gstin,
    gstRateBps: loadConfig().gstRateBps
  });
}
