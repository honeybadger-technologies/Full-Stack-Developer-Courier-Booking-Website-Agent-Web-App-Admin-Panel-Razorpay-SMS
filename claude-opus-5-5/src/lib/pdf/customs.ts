import type { PDFPage } from "pdf-lib";
import { A4, A6, MM, addressLines, box, chargeableWeight, checkbox, hline, newDoc, text, type DocOrder, type Fonts } from "./common";

/** UPU: CN22 for low-value letter-post items, CN23 for everything else. */
export const CN22_MAX_VALUE_PAISE = 30_000_00;
export const CN22_MAX_WEIGHT_G = 2000;

export type CustomsForm = "cn22" | "cn23";

export function customsFormFor(o: Pick<DocOrder, "declared_value_paise" | "declared_weight_g" | "actual_weight_g">): CustomsForm {
  return o.declared_value_paise <= CN22_MAX_VALUE_PAISE && chargeableWeight(o) <= CN22_MAX_WEIGHT_G ? "cn22" : "cn23";
}

const CATEGORIES: [string, string][] = [
  ["gift", "Gift"],
  ["sample", "Commercial sample"],
  ["documents", "Documents"],
  ["returned_goods", "Returned goods"],
  ["merchandise", "Sale of goods"],
  ["other", "Other"],
];

const rupees = (paise: number) => (paise / 100).toFixed(2);
const kg = (g: number) => (g / 1000).toFixed(3);

/** Splits the parcel's weight across items by quantity; the rounding remainder goes to the first item. */
export function itemWeights(o: Pick<DocOrder, "items" | "actual_weight_g" | "declared_weight_g">): number[] {
  const total = chargeableWeight(o);
  const qty = o.items.reduce((s, i) => s + i.quantity, 0) || 1;
  const weights = o.items.map((i) => Math.floor((total * i.quantity) / qty));
  if (weights.length) weights[0] += total - weights.reduce((a, b) => a + b, 0);
  return weights;
}

function categories(page: PDFPage, fonts: Fonts, x: number, y: number, colWidth: number, selected: string) {
  CATEGORIES.forEach(([key, label], i) => {
    checkbox(page, fonts, x + (i % 2) * colWidth, y - Math.floor(i / 2) * 11, label, key === selected);
  });
}

function drawCn22(page: PDFPage, fonts: Fonts, o: DocOrder, date: string) {
  const [w, h] = A6;
  const m = 5 * MM;
  const inner = w - 2 * m;
  box(page, m, h - m, inner, h - 2 * m, 1.2);

  let y = h - m - 4;
  text(page, "CUSTOMS DECLARATION", m + 4, y, { font: fonts.bold, size: 10 });
  text(page, "CN 22", w - m - 38, y, { font: fonts.bold, size: 12 });
  y -= 13;
  text(page, "Designated operator: India Post", m + 4, y, { font: fonts.regular, size: 7 });
  text(page, "May be opened officially", w - m - 86, y, { font: fonts.regular, size: 7 });
  y -= 12;
  hline(page, m, w - m, y);

  y -= 5;
  categories(page, fonts, m + 4, y, inner / 2, o.contents_type);
  y -= 38;
  hline(page, m, w - m, y);

  const cols = [m, m + inner * 0.58, m + inner * 0.78, w - m];
  y -= 2;
  text(page, "Quantity and detailed description of contents", cols[0] + 3, y, { font: fonts.bold, size: 6.5, maxWidth: cols[1] - cols[0] - 4 });
  text(page, "Weight (kg)", cols[1] + 3, y, { font: fonts.bold, size: 6.5 });
  text(page, "Value (INR)", cols[2] + 3, y, { font: fonts.bold, size: 6.5 });
  y -= 18;
  hline(page, m, w - m, y);
  const weights = itemWeights(o);
  for (const [i, item] of o.items.slice(0, 6).entries()) {
    const rowTop = y;
    const after = text(page, `${item.quantity} x ${item.description}`, cols[0] + 3, y - 2, { font: fonts.regular, size: 7.5, maxWidth: cols[1] - cols[0] - 6, maxLines: 2 });
    text(page, kg(weights[i]), cols[1] + 3, rowTop - 2, { font: fonts.regular, size: 7.5 });
    text(page, rupees(item.quantity * item.value_paise), cols[2] + 3, rowTop - 2, { font: fonts.regular, size: 7.5 });
    y = Math.min(after, rowTop - 12) - 2;
    hline(page, m, w - m, y, 0.4);
  }
  y -= 2;
  const hs = o.items.map((i) => i.hs_code).filter(Boolean).join(", ");
  y = text(page, `HS tariff number: ${hs || "-"}    Country of origin: India`, cols[0] + 3, y, { font: fonts.regular, size: 7, maxWidth: inner - 6 });
  y -= 2;
  hline(page, m, w - m, y);
  text(page, "Total weight (kg)", cols[0] + 3, y - 3, { font: fonts.bold, size: 7.5 });
  text(page, kg(chargeableWeight(o)), cols[1] + 3, y - 3, { font: fonts.bold, size: 7.5 });
  text(page, rupees(o.declared_value_paise), cols[2] + 3, y - 3, { font: fonts.bold, size: 7.5 });
  y -= 16;
  hline(page, m, w - m, y);

  y -= 4;
  y = text(
    page,
    "I, the undersigned, whose name and address are given on the item, certify that the particulars given in this declaration are correct and that this item does not contain any dangerous article or articles prohibited by legislation or by postal or customs regulations.",
    m + 4,
    y,
    { font: fonts.regular, size: 6.5, maxWidth: inner - 8 },
  );
  y -= 8;
  text(page, `Date: ${date}`, m + 4, y, { font: fonts.regular, size: 8 });
  text(page, "Sender's signature: ____________________", m + inner * 0.38, y, { font: fonts.regular, size: 8 });
  y -= 16;
  text(page, `Sender: ${o.sender_name}    Ref: ${o.code}`, m + 4, y, { font: fonts.regular, size: 7, maxWidth: inner - 8 });
}

function drawCn23(page: PDFPage, fonts: Fonts, o: DocOrder, date: string) {
  const [w, h] = A4;
  const m = 12 * MM;
  const inner = w - 2 * m;
  const half = inner / 2;

  let y = h - m;
  text(page, "CUSTOMS DECLARATION", m, y, { font: fonts.bold, size: 16 });
  text(page, "CN 23", w - m - 52, y, { font: fonts.bold, size: 18 });
  y -= 20;
  text(page, "Designated operator: India Post", m, y, { font: fonts.regular, size: 9 });
  text(page, "May be opened officially", w - m - 110, y, { font: fonts.regular, size: 9 });
  y -= 16;

  const blockH = 100;
  box(page, m, y, half, blockH);
  box(page, m + half, y, half, blockH);
  text(page, "FROM", m + 5, y - 4, { font: fonts.bold, size: 8 });
  text(page, "TO", m + half + 5, y - 4, { font: fonts.bold, size: 8 });
  const from = addressLines(o.sender_name, [o.sender_address1, o.sender_address2, `${o.sender_city}, ${o.sender_state} ${o.sender_pincode}`, "INDIA"], o.sender_phone);
  const to = addressLines(o.receiver_name, [o.receiver_address1, o.receiver_address2, [o.receiver_city, o.receiver_state, o.receiver_postcode].filter(Boolean).join(", "), o.country_name.toUpperCase()], o.receiver_phone);
  text(page, `${from}${o.sender_email ? `\n${o.sender_email}` : ""}`, m + 5, y - 16, { font: fonts.regular, size: 9, maxWidth: half - 10, maxLines: 8 });
  text(page, `${to}${o.receiver_email ? `\n${o.receiver_email}` : ""}`, m + half + 5, y - 16, { font: fonts.regular, size: 9, maxWidth: half - 10, maxLines: 8 });
  y -= blockH;

  box(page, m, y, inner, 18);
  text(page, `Sender's customs reference: ${o.code}`, m + 5, y - 5, { font: fonts.regular, size: 9 });
  text(page, `Importer's telephone: ${o.receiver_phone || "-"}`, m + half + 5, y - 5, { font: fonts.regular, size: 9 });
  y -= 18;

  // Items table.
  const cols = [0, 0.42, 0.5, 0.62, 0.74, 0.88, 1].map((f) => m + inner * f);
  const heads = ["Detailed description of contents", "Qty", "Net weight (kg)", "Value (INR)", "HS tariff no.", "Origin"];
  const headH = 24;
  box(page, m, y, inner, headH);
  heads.forEach((hd, i) => text(page, hd, cols[i] + 3, y - 3, { font: fonts.bold, size: 7.5, maxWidth: cols[i + 1] - cols[i] - 6 }));
  const tableTop = y;
  y -= headH;
  const weights = itemWeights(o);
  for (const [i, item] of o.items.entries()) {
    const cells = [item.description, String(item.quantity), kg(weights[i]), rupees(item.quantity * item.value_paise), item.hs_code || "", "India"];
    const rowH = 20;
    box(page, m, y, inner, rowH, 0.5);
    cells.forEach((c, ci) => text(page, c, cols[ci] + 3, y - 4, { font: fonts.regular, size: 8.5, maxWidth: cols[ci + 1] - cols[ci] - 6, maxLines: 2 }));
    y -= rowH;
  }
  box(page, m, y, inner, 20);
  text(page, "Total gross weight (kg) / total value", cols[0] + 3, y - 5, { font: fonts.bold, size: 8.5 });
  text(page, kg(chargeableWeight(o)), cols[2] + 3, y - 5, { font: fonts.bold, size: 8.5 });
  text(page, rupees(o.declared_value_paise), cols[3] + 3, y - 5, { font: fonts.bold, size: 8.5 });
  for (const x of cols.slice(1, -1)) page.drawLine({ start: { x, y: tableTop }, end: { x, y: y - 20 }, thickness: 0.5 });
  y -= 20;

  // Category and certification.
  const catH = 50;
  box(page, m, y, inner, catH);
  text(page, "Category of item", m + 5, y - 4, { font: fonts.bold, size: 8 });
  categories(page, fonts, m + 5, y - 17, inner / 3, o.contents_type);
  y -= catH;

  box(page, m, y, inner, 44);
  text(page, "Licence no.:", m + 5, y - 5, { font: fonts.regular, size: 8.5 });
  text(page, "Certificate no.:", m + inner / 3 + 5, y - 5, { font: fonts.regular, size: 8.5 });
  text(page, `Invoice no.: ${o.invoice_no ?? "-"}`, m + (2 * inner) / 3 + 5, y - 5, { font: fonts.regular, size: 8.5 });
  text(page, "Comments: ", m + 5, y - 22, { font: fonts.regular, size: 8.5 });
  y -= 44;

  box(page, m, y, inner, 80);
  const after = text(
    page,
    "I certify that the particulars given in this customs declaration are correct and that this item does not contain any dangerous article or articles prohibited by legislation or by postal or customs regulations. I have met all applicable export filing requirements under the applicable regulations.",
    m + 5,
    y - 5,
    { font: fonts.regular, size: 8.5, maxWidth: inner - 10 },
  );
  text(page, `Date: ${date}`, m + 5, after - 14, { font: fonts.regular, size: 10 });
  text(page, "Sender's signature: ______________________________", m + half, after - 14, { font: fonts.regular, size: 10 });
}

export async function customsPdf(o: DocOrder, form: CustomsForm, date: string): Promise<Uint8Array> {
  const { doc, fonts } = await newDoc(`${form.toUpperCase()} ${o.code}`);
  if (form === "cn22") drawCn22(doc.addPage(A6), fonts, o, date);
  else drawCn23(doc.addPage(A4), fonts, o, date);
  return doc.save();
}
