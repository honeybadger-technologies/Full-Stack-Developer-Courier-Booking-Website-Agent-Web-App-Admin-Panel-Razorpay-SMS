// Minimal, dependency-free PDF generator.
//
// Uses base-14 Type1 fonts (Helvetica / Helvetica-Bold), which every PDF
// viewer ships natively, so no font metric files are required. This replaces
// pdfkit because pdfkit resolves its .afm data files via __dirname, which
// points inside the Next.js server bundle after bundling and is not
// resolvable at runtime (ENOENT Helvetica.afm).
//
// All text must be representable in WinAnsiEncoding; the ₹ symbol is mapped
// to "INR". Coordinates `y` are measured from the top of the page (treated
// as the text baseline). Every text run is recorded as a box (x, y, width,
// height, font size) so tests can assert that no two runs overlap.

const EOL = '\n'

const SUBSTITUTES: Record<string, string> = {
  '’': "'", '‘': "'",
  '“': '"', '”': '"',
  '–': '-', '—': '-',
  '£': 'GBP', '€': 'EUR', '₹': 'INR',
}

function toWinAnsi(text: string): string {
  return text.replace(/[’‘“”–—£€₹]/g, (ch) => SUBSTITUTES[ch] || '?')
}

function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

const PAGE_W = 595
const PAGE_H = 842

// ---------- Helvetica / Helvetica-Bold widths (1/1000 of an em) ----------
//
// Source: the base-14 AFM data that ships with pdfkit
// (node_modules/pdfkit/js/data/Helvetica.afm and Helvetica-Bold.afm), parsed
// once and embedded here so the generator never reads the filesystem at
// runtime. textWidth(str, font, size) = sum of glyph widths * size / 1000.
import { HELVETICA_WIDTHS, HELVETICA_BOLD_WIDTHS } from './widths'

const FONT_WIDTHS: Record<string, Record<string, number>> = {
  F1: HELVETICA_WIDTHS,   // Helvetica
  F2: HELVETICA_BOLD_WIDTHS, // Helvetica-Bold
}

export function textWidth(str: string, font: string, size: number): number {
  const widths = FONT_WIDTHS[font]
  let total = 0
  for (const ch of toWinAnsi(str)) {
    total += widths[ch] ?? 0
  }
  return (total * size) / 1000
}

// Truncate `str` (cutting mid-word if needed) so it fits within maxWidth.
export function truncateTo(str: string, font: string, size: number, maxWidth: number): string {
  let cut = ''
  for (const ch of str) {
    if (textWidth(`${cut}${ch}`, font, size) > maxWidth) break
    cut += ch
  }
  return cut
}

// ---------- Money ----------
//
// Quoted prices include GST, so the invoice total is the amount charged for
// the order (GST inclusive, including any reweigh balance already added to
// order.amount). Taxable value is derived as total / (1 + rate) and the tax
// is shown split from that, every line rounded to the paisa so the lines add
// up exactly to the total.
export function roundToPaisa(n: number): number {
  return Math.round(n * 100) / 100
}

export function money(n: number): string {
  const cents = Math.round(n * 100)
  const neg = cents < 0
  const a = Math.abs(cents)
  const rupees = Math.floor(a / 100)
  const paise = a % 100
  return `INR ${(neg ? '-' : '')}${enIN(rupees)}.${String(paise).padStart(2, '0')}`
}

function enIN(n: number): string {
  const s = String(n)
  if (s.length <= 3) return s
  return s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3)
}

// ---------- Text drawing with overlap recording ----------

export interface TextBox {
  x: number
  y: number
  w: number   // width in points, from the font metrics
  h: number   // height in points (font size)
  text: string
  font: string
  size: number
}

// Boxes recorded by the most recent invoicePDF / customsPDF call.
let boxes: TextBox[] = []

export function drawnBoxes(): TextBox[] {
  return boxes.slice()
}

function text(x: number, y: number, font: string, size: number, str: string): string {
  const win = toWinAnsi(str)
  const w = textWidth(win, font, size)
  boxes.push({ x, y, w, h: size, text: str, font, size })
  const Y = PAGE_H - y
  return `1 0 0 1 ${x} ${Y} Tm /${font} ${size} Tf (${esc(win)}) Tj${EOL}`
}

// ---------- PDF assembly ----------

function buildPDF(ops: string[]): Buffer {
  const objs: { num: number; content: string }[] = []

  const push = (num: number, content: string) => objs.push({ num, content })

  push(1, `<< /Type /Catalog /Pages 2 0 R >>`)
  // shared base-14 fonts
  push(3, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`)
  push(4, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`)

  push(6, `<< /Length ${Buffer.byteLength(`BT${EOL}${ops.join('')}ET${EOL}`)} >>${EOL}stream${EOL}BT${EOL}${ops.join('')}ET${EOL}endstream${EOL}`)

  push(5, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>`)

  // pages object (obj 2), inserted right after the catalog
  objs.splice(1, 0, { num: 2, content: `<< /Type /Pages /Kids [5 0 R] /Count 1 /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] >>` })

  const offsetByNum: Record<number, number> = {}
  const parts: Buffer[] = []
  let cursor = 0
  const header = '%PDF-1.4' + EOL
  parts.push(Buffer.from(header))
  cursor += Buffer.byteLength(header)

  for (const o of objs) {
    offsetByNum[o.num] = cursor
    const s = `${o.num} 0 obj${EOL}${o.content}${EOL}endobj${EOL}`
    parts.push(Buffer.from(s))
    cursor += Buffer.byteLength(s)
  }

  const maxNum = Math.max(...objs.map((o) => o.num))
  const xrefOffset = cursor
  let xref = `xref${EOL}0 ${maxNum + 1}${EOL}`
  xref += `0000000000 65535 f ${EOL}`
  for (let n = 1; n <= maxNum; n++) {
    const off = offsetByNum[n] ?? 0
    xref += `${String(off).padStart(10, '0')} 00000 n ${EOL}`
  }
  parts.push(Buffer.from(xref))
  cursor += Buffer.byteLength(xref)

  const trailer = `trailer${EOL}<< /Size ${maxNum + 1} /Root 1 0 R >>${EOL}startxref${EOL}${xrefOffset}${EOL}%%EOF${EOL}`
  parts.push(Buffer.from(trailer))

  return Buffer.concat(parts)
}

import { type Order, getSetting } from '@/lib/store'

type InvoiceOrder = Pick<
  Order,
  | 'orderNumber'
  | 'createdAt'
  | 'receiverName'
  | 'receiverAddress'
  | 'receiverPhone'
  | 'destinationCountry'
  | 'items'
  | 'amount'
>

export function invoicePDF(order: InvoiceOrder, gst: string, office: string): Buffer {
  boxes = []
  const ops: string[] = []
  let cursorY = 50

  const put = (x: number, font: string, size: number, str: string) => {
    ops.push(text(x, cursorY, font, size, str))
  }
  const putLn = (x: number, font: string, size: number, str: string, gap: number) => {
    put(x, font, size, str)
    cursorY += gap
  }
  const wrapBlock = (x: number, font: string, size: number, str: string, maxWidth: number, gap: number) => {
    const words = str.split(/\s+/)
    let line = ''
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word
      if (line === '' || textWidth(trial, font, size) <= maxWidth) {
        line = trial
      } else {
        put(x, font, size, line)
        cursorY += gap
        line = word
      }
      if (textWidth(line, font, size) > maxWidth) {
        put(x, font, size, truncateTo(line, font, size, maxWidth))
        cursorY += gap
        line = ''
      }
    }
    if (line) {
      put(x, font, size, line)
      cursorY += gap
    }
  }

  putLn(50, 'F2', 20, 'Delhi Courier', 24)
  putLn(50, 'F1', 9, office, 10)
  putLn(50, 'F1', 9, `GSTIN: ${gst}`, 22)

  putLn(400, 'F2', 16, 'TAX INVOICE', 18)
  putLn(400, 'F1', 9, `Invoice No: ${order.orderNumber}`, 12)
  putLn(400, 'F1', 9, `Date: ${new Date(order.createdAt).toLocaleDateString()}`, 24)

  putLn(50, 'F2', 10, 'Bill to', 14)
  putLn(50, 'F1', 9, order.receiverName, 14)
  // Wrap a long receiver address so it stays in the left column and cannot
  // run into the right-hand column.
  wrapBlock(50, 'F1', 9, order.receiverAddress, 320, 14)
  cursorY += 8
  putLn(50, 'F1', 9, order.receiverPhone, 22)

  putLn(400, 'F2', 10, 'Place of supply', 14)
  putLn(400, 'F1', 9, order.destinationCountry, 26)

  put(50, 'F2', 9, 'Description')
  put(250, 'F2', 9, 'Weight (kg)')
  put(380, 'F2', 9, 'Amount (INR)')
  cursorY += 16

  for (const it of order.items) {
    // Keep each item on a single line: truncate the description to its column.
    put(50, 'F1', 9, truncateTo(it.description, 'F1', 9, 185))
    put(250, 'F1', 9, String(it.weightKg))
    put(380, 'F1', 9, money(it.amount))
    cursorY += 18
  }
  cursorY += 8

  const gstRate = Number(getSetting('gst_rate') || 18)
  const sac = getSetting('sac_code') || '996811'
  // Quoted prices include GST: the invoice total equals the amount charged
  // for the order (including any reweigh balance already in order.amount).
  const total = order.amount
  const taxable = roundToPaisa(total / (1 + gstRate / 100))
  const tax = roundToPaisa(total - taxable)
  // Supply inside Delhi (destination India) is intra-state: CGST + SGST.
  // Supply outside Delhi is inter-state: IGST.
  const insideDelhi = order.destinationCountry === 'India'
  let cgst = 0
  let sgst = 0
  let igst = 0
  if (insideDelhi) {
    cgst = roundToPaisa(tax / 2)
    sgst = roundToPaisa(tax - cgst) // cgst + sgst == tax exactly
  } else {
    igst = tax
  }

  // Totals block: every label and its amount sit at different x positions on
  // their own line, so nothing is drawn on top of anything else.
  put(300, 'F2', 9, 'Taxable value')
  put(380, 'F1', 9, money(taxable))
  cursorY += 14

  put(50, 'F2', 9, `SAC: ${sac}`)
  put(380, 'F2', 9, `GST rate: ${gstRate}%`)
  cursorY += 14

  if (insideDelhi) {
    put(300, 'F2', 9, `CGST @ ${gstRate / 2}%`)
    put(380, 'F1', 9, money(cgst))
    cursorY += 14

    put(300, 'F2', 9, `SGST @ ${gstRate / 2}%`)
    put(380, 'F1', 9, money(sgst))
    cursorY += 14
  } else {
    put(300, 'F2', 9, `IGST @ ${gstRate}%`)
    put(380, 'F1', 9, money(igst))
    cursorY += 14
  }

  put(300, 'F2', 9, 'Grand total')
  put(380, 'F2', 12, money(total))

  return buildPDF(ops)
}

export function customsPDF(order: InvoiceOrder): Buffer {
  boxes = []
  const ops: string[] = []
  let cursorY = 50

  const put = (x: number, font: string, size: number, str: string) => {
    ops.push(text(x, cursorY, font, size, str))
  }
  const putLn = (x: number, font: string, size: number, str: string, gap: number) => {
    put(x, font, size, str)
    cursorY += gap
  }
  const wrapBlock = (x: number, font: string, size: number, str: string, maxWidth: number, gap: number) => {
    const words = str.split(/\s+/)
    let line = ''
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word
      if (line === '' || textWidth(trial, font, size) <= maxWidth) {
        line = trial
      } else {
        put(x, font, size, line)
        cursorY += gap
        line = word
      }
      if (textWidth(line, font, size) > maxWidth) {
        put(x, font, size, truncateTo(line, font, size, maxWidth))
        cursorY += gap
        line = ''
      }
    }
    if (line) {
      put(x, font, size, line)
      cursorY += gap
    }
  }

  putLn(50, 'F2', 16, 'CN 22 / CN 23', 22)
  putLn(50, 'F1', 9, 'Customs declaration — international parcel', 16)
  putLn(400, 'F2', 12, `Order ${order.orderNumber}`, 30)

  // Sender: label and value on their own y positions.
  putLn(50, 'F2', 9, 'Sender', 12)
  put(50, 'F1', 9, 'Delhi Courier India Post Booking Office, New Delhi')
  cursorY += 16

  // Receiver: label and value on their own y positions; the value is wrapped
  // so a long receiver address cannot run off the page or into other rows.
  putLn(200, 'F2', 9, 'Receiver', 12)
  wrapBlock(200, 'F1', 9, `${order.receiverName} ${order.receiverAddress}`, 360, 12)
  cursorY += 16

  putLn(400, 'F2', 9, 'Destination country', 12)
  put(400, 'F1', 9, order.destinationCountry)
  cursorY += 22

  // Table header: every header cell on one line, truncated to its column.
  put(50, 'F2', 9, truncateTo('Description of goods', 'F2', 9, 105))
  put(160, 'F2', 9, 'Qty')
  put(220, 'F2', 9, 'Weight (kg)')
  put(300, 'F2', 9, 'Value (INR)')
  put(380, 'F2', 9, 'Origin')
  cursorY += 20

  for (const it of order.items) {
    put(50, 'F1', 9, truncateTo(it.description, 'F1', 9, 105))
    put(160, 'F1', 9, '1')
    put(220, 'F1', 9, String(it.weightKg))
    put(300, 'F1', 9, money(it.amount))
    put(380, 'F1', 9, 'India')
    cursorY += 18
  }
  cursorY += 10

  putLn(50, 'F2', 9, `Total value: ${money(order.amount)}`, 14)
  putLn(50, 'F2', 9, `Total weight: ${order.items.reduce((s, it) => s + it.weightKg, 0).toFixed(2)} kg`, 30)

  // The certification and the signature/date are separate lines (they used to
  // share one y and were drawn on top of each other).
  putLn(50, 'F1', 9, 'I certify that the particulars given in this customs declaration are correct.', 14)
  put(50, 'F1', 9, 'Sender signature:')
  put(300, 'F1', 9, 'Date:')

  return buildPDF(ops)
}
