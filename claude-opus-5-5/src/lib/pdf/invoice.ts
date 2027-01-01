import { formatINRPlain, formatWeight } from "../domain/format";
import { INDIAN_STATES, splitGst } from "../domain/gst";
import { A4, MM, box, chargeableWeight, hline, newDoc, text, type DocOrder } from "./common";

export type InvoiceCompany = {
  company_name: string;
  company_gstin: string;
  company_address: string;
  company_state_code: string;
  company_phone: string;
  company_email: string;
  sac_code: string;
  gst_rate_bps: number;
};

export type InvoicePayment = { method: string; amount_paise: number; paid_at: string | null; kind: string };

export async function invoicePdf(
  o: DocOrder,
  company: InvoiceCompany,
  brand: string,
  payments: InvoicePayment[],
): Promise<Uint8Array> {
  if (!o.invoice_no) throw new Error("order has no invoice number yet");
  const { doc, fonts } = await newDoc(`Invoice ${o.invoice_no}`);
  const page = doc.addPage(A4);
  const [w, h] = A4;
  const m = 15 * MM;
  const inner = w - 2 * m;

  let y = h - m;
  text(page, brand, m, y, { font: fonts.bold, size: 20 });
  text(page, "TAX INVOICE", w - m - 100, y, { font: fonts.bold, size: 14 });
  y -= 26;
  const companyLines = [
    company.company_name,
    company.company_address,
    company.company_gstin ? `GSTIN: ${company.company_gstin}` : "",
    [company.company_phone, company.company_email].filter(Boolean).join("  |  "),
  ].filter(Boolean).join("\n");
  const leftEnd = text(page, companyLines, m, y, { font: fonts.regular, size: 9, maxWidth: inner * 0.6 });
  const meta = `Invoice no: ${o.invoice_no}\nInvoice date: ${o.invoice_date ?? ""}\nOrder: ${o.code}`;
  const rightEnd = text(page, meta, w - m - 170, y, { font: fonts.regular, size: 9, maxWidth: 170 });
  y = Math.min(leftEnd, rightEnd) - 10;
  hline(page, m, w - m, y);

  y -= 10;
  const stateCode = INDIAN_STATES[o.sender_state] ?? "";
  text(page, "BILL TO", m, y, { font: fonts.bold, size: 9 });
  const billTo = [
    o.sender_name,
    o.sender_address1,
    o.sender_address2,
    `${o.sender_city}, ${o.sender_state} ${o.sender_pincode}`,
    o.sender_phone,
    o.sender_email,
  ].filter(Boolean).join("\n");
  const billEnd = text(page, billTo, m, y - 12, { font: fonts.regular, size: 9, maxWidth: inner / 2 });
  text(page, "PLACE OF SUPPLY", m + inner / 2, y, { font: fonts.bold, size: 9 });
  text(page, `${o.sender_state}${stateCode ? ` (${stateCode})` : ""}`, m + inner / 2, y - 12, { font: fonts.regular, size: 9 });
  y = billEnd - 14;

  // Line items: one service line.
  const cols = [0, 0.5, 0.62, 0.8, 1].map((f) => m + inner * f);
  box(page, m, y, inner, 18);
  ["Description", "SAC", "Chargeable wt", "Amount"].forEach((hd, i) =>
    text(page, hd, cols[i] + 4, y - 5, { font: fonts.bold, size: 9 }),
  );
  y -= 18;
  const taxable = o.base_rate_paise + o.margin_paise;
  const desc = `International courier service, ${o.service_name}, India to ${o.country_name} (order ${o.code})`;
  box(page, m, y, inner, 34, 0.5);
  text(page, desc, cols[0] + 4, y - 5, { font: fonts.regular, size: 9, maxWidth: cols[1] - cols[0] - 8, maxLines: 3 });
  text(page, company.sac_code, cols[1] + 4, y - 5, { font: fonts.regular, size: 9 });
  text(page, formatWeight(chargeableWeight(o)), cols[2] + 4, y - 5, { font: fonts.regular, size: 9 });
  text(page, formatINRPlain(taxable), cols[3] + 4, y - 5, { font: fonts.regular, size: 9 });
  y -= 34;

  const gst = splitGst(o.gst_paise, company.company_state_code, o.sender_state);
  const pct = (company.gst_rate_bps / 100).toFixed(2).replace(/\.00$/, "");
  const half = (company.gst_rate_bps / 200).toFixed(2).replace(/\.00$/, "");
  const totals: [string, number][] = [["Taxable value", taxable]];
  if (gst.igst_paise) totals.push([`IGST @ ${pct}%`, gst.igst_paise]);
  if (gst.cgst_paise || gst.sgst_paise) {
    totals.push([`CGST @ ${half}%`, gst.cgst_paise], [`SGST @ ${half}%`, gst.sgst_paise]);
  }
  totals.push(["Total", o.total_paise]);
  for (const [label, amount] of totals) {
    const bold = label === "Total";
    if (bold) {
      hline(page, cols[2], w - m, y - 1);
      y -= 4;
    }
    text(page, label, cols[2] + 4, y - 5, { font: bold ? fonts.bold : fonts.regular, size: 9.5 });
    text(page, formatINRPlain(amount), cols[3] + 4, y - 5, { font: bold ? fonts.bold : fonts.regular, size: 9.5 });
    y -= 16;
  }

  y -= 14;
  text(page, "PAYMENTS", m, y, { font: fonts.bold, size: 9 });
  y -= 12;
  const lines = payments.length
    ? payments.map((p) => `${p.paid_at?.slice(0, 10) ?? ""}  ${p.kind === "refund" ? "Refund" : "Received"} via ${p.method.replace("_", " ")}: ${formatINRPlain(p.kind === "refund" ? -p.amount_paise : p.amount_paise)}`)
    : ["No payments recorded"];
  y = text(page, lines.join("\n"), m, y, { font: fonts.regular, size: 9, maxWidth: inner });

  text(page, "This is a computer-generated invoice and does not require a signature.", m, m + 10, {
    font: fonts.regular,
    size: 8,
  });
  return doc.save();
}
