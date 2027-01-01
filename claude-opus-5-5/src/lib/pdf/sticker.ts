import QRCode from "qrcode";
import { CONTENTS_TYPES } from "../domain/order-input";
import { formatWeight } from "../domain/format";
import { A6, MM, addressLines, box, chargeableWeight, hline, newDoc, text, type DocOrder } from "./common";

/** The QR payload: the bare order code, so any scanner app also shows something meaningful. */
export const stickerQrPayload = (o: Pick<DocOrder, "code">) => o.code;

/** One A6 sticker per order, in a single printable PDF. */
export async function stickersPdf(orders: DocOrder[], brand: string): Promise<Uint8Array> {
  const { doc, fonts } = await newDoc(orders.length === 1 ? `Sticker ${orders[0].code}` : "Stickers");
  const [w, h] = A6;
  const m = 6 * MM;
  const inner = w - 2 * m;

  for (const o of orders) {
    const page = doc.addPage(A6);
    box(page, m / 2, h - m / 2, w - m, h - m, 1.5);

    // Header: brand and order code beside the QR.
    let y = h - m;
    text(page, brand, m, y, { font: fonts.bold, size: 13 });
    const qrSize = 30 * MM;
    const png = await QRCode.toBuffer(stickerQrPayload(o), { type: "png", margin: 1, width: 360, errorCorrectionLevel: "M" });
    const qr = await doc.embedPng(png);
    page.drawImage(qr, { x: w - m - qrSize, y: y - qrSize, width: qrSize, height: qrSize });
    text(page, "ORDER", m, y - 22, { font: fonts.regular, size: 8 });
    text(page, o.code, m, y - 32, { font: fonts.bold, size: 20 });
    text(page, `${o.service_name} - ${o.country_name}`, m, y - 58, {
      font: fonts.regular,
      size: 9,
      maxWidth: inner - qrSize - 4,
    });
    y -= qrSize + 4;
    hline(page, m / 2, w - m / 2, y, 1);

    // Receiver block, the largest text on the label.
    y -= 6;
    text(page, "DELIVER TO", m, y, { font: fonts.bold, size: 8 });
    y -= 12;
    const to = addressLines(
      o.receiver_name,
      [
        o.receiver_address1,
        o.receiver_address2,
        [o.receiver_city, o.receiver_state, o.receiver_postcode].filter(Boolean).join(", "),
      ],
      o.receiver_phone,
    );
    y = text(page, to, m, y, { font: fonts.regular, size: 10.5, maxWidth: inner, maxLines: 7 });
    y = text(page, o.country_name.toUpperCase(), m, y - 2, { font: fonts.bold, size: 15, maxWidth: inner });
    y -= 4;
    hline(page, m / 2, w - m / 2, y, 1);

    // Package info.
    y -= 6;
    text(page, "PACKAGE", m, y, { font: fonts.bold, size: 8 });
    y -= 12;
    const contents = CONTENTS_TYPES[o.contents_type as keyof typeof CONTENTS_TYPES] ?? o.contents_type;
    const itemSummary = o.items.map((i) => `${i.quantity} x ${i.description}`).join(", ");
    y = text(page, `Weight: ${formatWeight(chargeableWeight(o))}    Contents: ${contents}`, m, y, {
      font: fonts.regular,
      size: 9,
      maxWidth: inner,
    });
    y = text(page, itemSummary, m, y, { font: fonts.regular, size: 8, maxWidth: inner, maxLines: 2 });
    y -= 4;
    hline(page, m / 2, w - m / 2, y, 1);

    // Sender, smaller, at the bottom.
    y -= 6;
    text(page, "FROM", m, y, { font: fonts.bold, size: 8 });
    const from = addressLines(o.sender_name, [
      o.sender_address1,
      o.sender_address2,
      `${o.sender_city}, ${o.sender_state} ${o.sender_pincode}`,
      "India",
    ], o.sender_phone);
    text(page, from, m, y - 11, { font: fonts.regular, size: 8, maxWidth: inner, maxLines: 6 });
  }
  return doc.save();
}
