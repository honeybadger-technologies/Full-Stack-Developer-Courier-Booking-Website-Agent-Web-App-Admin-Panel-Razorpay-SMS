import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export const MM = 72 / 25.4;
export const A6: [number, number] = [105 * MM, 148 * MM];
export const A4: [number, number] = [210 * MM, 297 * MM];

export type DocItem = { description: string; quantity: number; value_paise: number; hs_code?: string };

/** The order fields the documents need. */
export type DocOrder = {
  code: string;
  status: string;
  service_name: string;
  carrier_service: string;
  country_code: string;
  country_name: string;
  sender_name: string;
  sender_phone: string;
  sender_email: string;
  sender_address1: string;
  sender_address2: string;
  sender_city: string;
  sender_state: string;
  sender_pincode: string;
  receiver_name: string;
  receiver_phone: string;
  receiver_email: string;
  receiver_address1: string;
  receiver_address2: string;
  receiver_city: string;
  receiver_state: string;
  receiver_postcode: string;
  contents_type: string;
  items: DocItem[];
  declared_value_paise: number;
  declared_weight_g: number;
  actual_weight_g: number | null;
  pickup_date: string;
  base_rate_paise: number;
  margin_paise: number;
  gst_paise: number;
  total_paise: number;
  invoice_no: string | null;
  invoice_date: string | null;
  created_at: string;
};

export const chargeableWeight = (o: Pick<DocOrder, "actual_weight_g" | "declared_weight_g">) =>
  o.actual_weight_g ?? o.declared_weight_g;

/** Standard PDF fonts only encode WinAnsi; anything else would throw, so it becomes "?". */
export function pdfSafe(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

export type Fonts = { regular: PDFFont; bold: PDFFont };

export async function newDoc(title: string): Promise<{ doc: PDFDocument; fonts: Fonts }> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator("Courier platform");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  return { doc, fonts: { regular, bold } };
}

export function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of pdfSafe(para).split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        let w = word;
        while (font.widthOfTextAtSize(w, size) > maxWidth && w.length > 1) {
          let cut = w.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > maxWidth) cut--;
          lines.push(w.slice(0, cut));
          w = w.slice(cut);
        }
        line = w;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Draws wrapped text from the top-left corner; returns the y below the last line. */
export function text(
  page: PDFPage,
  value: string,
  x: number,
  y: number,
  opts: { font: PDFFont; size: number; maxWidth?: number; lineGap?: number; maxLines?: number },
): number {
  const lineHeight = opts.size + (opts.lineGap ?? 2);
  let lines = opts.maxWidth ? wrap(value, opts.font, opts.size, opts.maxWidth) : value.split("\n").map(pdfSafe);
  if (opts.maxLines) lines = lines.slice(0, opts.maxLines);
  for (const line of lines) {
    y -= opts.size;
    page.drawText(line, { x, y, size: opts.size, font: opts.font, color: rgb(0, 0, 0) });
    y -= lineHeight - opts.size;
  }
  return y;
}

export function box(page: PDFPage, x: number, yTop: number, w: number, h: number, thickness = 0.75) {
  page.drawRectangle({ x, y: yTop - h, width: w, height: h, borderColor: rgb(0, 0, 0), borderWidth: thickness });
}

export function hline(page: PDFPage, x1: number, x2: number, y: number, thickness = 0.75) {
  page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color: rgb(0, 0, 0) });
}

export function checkbox(page: PDFPage, fonts: Fonts, x: number, yTop: number, label: string, checked: boolean) {
  box(page, x, yTop, 7, 7);
  if (checked) text(page, "X", x + 1.2, yTop + 0.5, { font: fonts.bold, size: 7 });
  text(page, label, x + 10, yTop + 0.5, { font: fonts.regular, size: 7 });
}

export function addressLines(
  name: string,
  parts: (string | undefined)[],
  phone?: string,
): string {
  return [name, ...parts.filter((p) => p && p.trim()), phone ? `Tel: ${phone}` : ""].filter(Boolean).join("\n");
}
