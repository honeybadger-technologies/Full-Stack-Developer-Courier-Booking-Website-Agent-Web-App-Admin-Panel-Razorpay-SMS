// PDF rendering, kept as thin wrappers over pdfkit. The content decisions live in data.ts
// (tested); this file only lays it out. All three documents are produced server-side so the
// customer and agent never see a carrier or agency-branded PDF — only the brand's.

import PDFDocument from "pdfkit";
import { toDataUrl, decode } from "../qr/contract";
import {
  stickerData,
  customsData,
  invoiceData,
  type CustomsData,
  type InvoiceData,
  type StickerData
} from "./data";
import { fmt } from "../money/money";
import type { Order, Parcel, Payment } from "../domain/model";

// pdfkit's default export is the constructor; its instance type is what we hold.
type Doc = InstanceType<typeof PDFDocument>;

function collect(doc: Doc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

// A6 sticker: order ref, receiver, package summary, and the QR to the branded tracker.
export async function renderSticker(parcel: Parcel, trackHost: string, brand: string): Promise<Buffer> {
  const data: StickerData = stickerData(parcel, trackHost);
  const qrDataUrl = await toDataUrl(decode(data.qr)); // re-encode from the decoded contract payload
  data.qrDataUrl = qrDataUrl;

  const doc = new PDFDocument({ size: "A6", margin: 20 });
  doc.fontSize(10).text(brand, { align: "center" });
  doc.moveDown(0.3).fontSize(14).text(`Order ${data.orderRef}`, { align: "center" });
  doc.moveDown(0.5).fontSize(10);
  doc.text("To:");
  doc.text(`${data.receiver.name} · ${data.receiver.phone}`);
  doc.text(data.receiver.address, { continued: false });
  doc.moveDown(0.4).text("Package:");
  doc.text(`${data.packageInfo.destinationCountry} · ${data.packageInfo.declaredWeightKg}kg · ${data.packageInfo.contents}`);
  doc.moveDown(1.0);
  doc.image(qrDataUrl, doc.page.width / 2 - 40, doc.page.height - 120, { width: 80, height: 80 });
  doc.fillColor("#666666").moveDown(1.5).fontSize(8).text("Scan to track", { align: "center" });
  doc.fillColor("#000000");
  return collect(doc);
}

// CN22 / CN23 customs declaration, auto-filled from the parcel and sender.
export async function renderCustoms(
  parcel: Parcel,
  sender: { name: string; phone: string; address: string },
  brand: string
): Promise<Buffer> {
  const c: CustomsData = customsData(parcel, sender);
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  doc.fontSize(14).text(`${brand} — ${c.form} Customs Declaration`);
  doc.moveDown(0.6).fontSize(10);
  doc.text(`Reference: ${c.reference}`);
  doc.text(`Sender: ${c.sender.name} · ${c.sender.phone} · ${c.sender.address}`);
  doc.text(`Receiver: ${c.receiver.name} · ${c.receiver.phone} · ${c.receiver.address}`);
  doc.text(`Country of origin: ${c.countryOfOrigin} → Destination: ${c.destinationCountry}`);
  doc.text(`Contents: ${c.contents}`);
  doc.text(`Quantity: ${c.quantity} · Weight: ${c.weightKg}kg`);
  doc.text(`Declared value: ${fmt(c.declaredValuePaise)}`);
  return collect(doc);
}

// GST invoice, auto-filled from the order and its payments.
export async function renderInvoice(
  order: Order,
  payments: Payment[],
  opts: { invoiceNo: string; sellerName: string; gstin: string; gstRateBps: number }
): Promise<Buffer> {
  const inv: InvoiceData = invoiceData(order, payments, opts);
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  doc.fontSize(16).text(`${opts.sellerName} — GST Invoice`);
  doc.moveDown(0.4).fontSize(10);
  doc.text(`Invoice: ${inv.invoiceNo} · ${new Date(inv.date).toLocaleDateString()}`);
  doc.text(`GSTIN: ${inv.seller.gstin}`);
  doc.text(`Bill to: ${inv.buyer.name} · ${inv.buyer.email} · ${inv.buyer.phone}`);
  doc.moveDown(0.6);
  for (const l of inv.lines) {
    doc.text(`${l.parcelRef}  ${l.description}  ${fmt(l.basePaise + l.marginPaise)}`);
  }
  doc.moveDown(0.6);
  doc.text(`Subtotal: ${fmt(inv.subtotalPaise)}`);
  doc.text(`GST (${inv.gstRateBps / 100}%): ${fmt(inv.gstPaise)}`);
  doc.text(`Total: ${fmt(inv.totalPaise)}  ·  ${inv.paid ? "PAID" : "UNPAID"}`);
  return collect(doc);
}
