// Minimal, dependency-free PDF generator.
//
// Uses base-14 Type1 fonts (Helvetica / Helvetica-Bold), which every PDF
// viewer ships natively, so no font metric files are required. This replaces
// pdfkit because pdfkit resolves its .afm data files via __dirname, which
// points inside the Next.js server bundle after bundling and is not
// resolvable at runtime (ENOENT Helvetica.afm).
//
// All text must be representable in WinAnsiEncoding; the ₹ symbol is mapped
// to "INR". Coordinates `y` are measured from the top of the page.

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

// y is measured from the top of the page (treated as the text baseline).
function text(x: number, y: number, font: string, size: number, str: string): string {
  const Y = PAGE_H - y
  return `1 0 0 1 ${x} ${Y} Tm /${font} ${size} Tf (${esc(toWinAnsi(str))}) Tj${EOL}`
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

function money(n: number): string {
  return `INR ${Math.round(n).toLocaleString('en-IN')}`
}

function buildPDF(pages: Array<{ ops: string[] }>): Buffer {
  const objs: { num: number; content: string }[] = []

  const push = (num: number, content: string) => objs.push({ num, content })

  push(1, `<< /Type /Catalog /Pages 2 0 R >>`)
  // shared base-14 fonts
  push(3, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`)
  push(4, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`)

  const pageNums: number[] = []
  const contentNums: number[] = []
  const streams: string[] = []
  for (let i = 0; i < pages.length; i++) {
    pageNums.push(5 + 2 * i)
    contentNums.push(6 + 2 * i)
    streams.push(`BT${EOL}${pages[i].ops.join('')}ET${EOL}`)
  }

  // content streams
  for (let i = 0; i < pages.length; i++) {
    const stream = streams[i]
    push(6 + 2 * i, `<< /Length ${Buffer.byteLength(stream)} >>${EOL}stream${EOL}${stream}endstream${EOL}`)
  }

  // page objects
  for (let i = 0; i < pages.length; i++) {
    push(5 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`)
  }

  // pages object (obj 2), inserted right after the catalog
  const kids = pageNums.map((n) => `${n} 0 R`).join(' ')
  objs.splice(1, 0, { num: 2, content: `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] >>` })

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

export function invoicePDF(order: InvoiceOrder, gst: string, office: string): Buffer {
  const ops: string[] = []
  let y = 50
  const put = (x: number, font: string, size: number, str: string) => ops.push(text(x, y, font, size, str))
  const putLn = (x: number, font: string, size: number, str: string) => { put(x, font, size, str); y += 14 }

  putLn(50, 'F2', 20, 'Delhi Courier')
  put(50, 'F1', 9, office); y += 10
  put(50, 'F1', 9, `GSTIN: ${gst}`); y += 22

  put(400, 'F2', 16, 'TAX INVOICE'); y += 18
  put(400, 'F1', 9, `Invoice No: ${order.orderNumber}`); y += 12
  put(400, 'F1', 9, `Date: ${new Date(order.createdAt).toLocaleDateString()}`); y += 24

  put(50, 'F2', 10, 'Bill to'); y += 14
  put(50, 'F1', 9, order.receiverName); y += 14
  put(50, 'F1', 9, order.receiverAddress); y += 14
  put(50, 'F1', 9, order.receiverPhone); y += 22

  put(400, 'F2', 10, 'Place of supply'); y += 14
  put(400, 'F1', 9, order.destinationCountry); y += 26

  put(50, 'F2', 9, 'Description')
  put(250, 'F2', 9, 'Weight (kg)')
  put(380, 'F2', 9, 'Amount (INR)')
  y += 16

  for (const it of order.items) {
    put(50, 'F1', 9, it.description)
    put(250, 'F1', 9, String(it.weightKg))
    put(380, 'F1', 9, money(it.amount))
    y += 18
  }
  y += 8

  const gstRate = Number(getSetting('gst_rate') || 18)
  const sac = getSetting('sac_code') || '996811'
  const taxable = order.amount
  const tax = taxable * gstRate / 100
  // Supply inside Delhi (destination India) is intra-state: CGST + SGST.
  // Supply outside Delhi is inter-state: IGST.
  const insideDelhi = order.destinationCountry === 'India'

  put(380, 'F2', 9, 'Taxable value'); put(380, 'F1', 9, money(taxable)); y += 14
  put(50, 'F2', 9, `SAC: ${sac}`); put(380, 'F2', 9, `GST rate: ${gstRate}%`); y += 14
  if (insideDelhi) {
    put(50, 'F2', 9, `CGST @ ${gstRate / 2}%`); put(380, 'F2', 9, money(tax / 2)); y += 14
    put(50, 'F2', 9, `SGST @ ${gstRate / 2}%`); put(380, 'F2', 9, money(tax / 2)); y += 14
  } else {
    put(50, 'F2', 9, `IGST @ ${gstRate}%`); put(380, 'F2', 9, money(tax)); y += 14
  }
  put(380, 'F2', 9, 'Grand total'); put(380, 'F2', 12, money(taxable + tax))

  return buildPDF([{ ops }])
}

export function customsPDF(order: InvoiceOrder): Buffer {
  const ops: string[] = []
  let y = 50
  const put = (x: number, font: string, size: number, str: string) => ops.push(text(x, y, font, size, str))

  put(50, 'F2', 16, 'CN 22 / CN 23'); y += 22
  put(50, 'F1', 9, 'Customs declaration — international parcel'); y += 16
  put(400, 'F2', 12, `Order ${order.orderNumber}`); y += 30

  const row = (label: string, value: string, x: number) => {
    put(x, 'F2', 9, label)
    ops.push(text(x, y + 12, 'F1', 9, value))
    y += 28
  }
  row('Sender', 'Delhi Courier\nIndia Post Booking Office, New Delhi'.replace('\n', ' '), 50)
  row('Receiver', `${order.receiverName} ${order.receiverAddress}`, 200)
  row('Destination country', order.destinationCountry, 400)
  y += 6

  put(50, 'F2', 9, 'Description of goods')
  put(140, 'F2', 9, 'Qty')
  put(200, 'F2', 9, 'Weight (kg)')
  put(280, 'F2', 9, 'Value (INR)')
  put(380, 'F2', 9, 'Origin')
  y += 22

  for (const it of order.items) {
    put(50, 'F1', 9, it.description)
    put(140, 'F1', 9, '1')
    put(200, 'F1', 9, String(it.weightKg))
    put(280, 'F1', 9, String(Math.round(it.amount)))
    put(380, 'F1', 9, 'India')
    y += 18
  }
  y += 10

  put(50, 'F2', 9, `Total value: ${money(order.amount)}`)
  put(250, 'F2', 9, `Total weight: ${order.items.reduce((s, it) => s + it.weightKg, 0).toFixed(2)} kg`)
  y += 40
  put(50, 'F1', 9, 'I certify that the particulars given in this customs declaration are correct.')
  put(50, 'F1', 9, 'Sender signature: ____________________          Date: ____________')

  return buildPDF([{ ops }])
}
