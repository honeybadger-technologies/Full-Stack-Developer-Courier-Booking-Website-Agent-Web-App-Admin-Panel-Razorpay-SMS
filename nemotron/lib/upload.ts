import { calculatePrice } from '@/lib/pricing'
import * as XLSX from 'xlsx'

export type UploadRow = {
  receiverName: string
  receiverPhone: string
  receiverAddress: string
  destinationCountry: string
  weightKg: number
  description: string
  amount?: number
  error?: string
}

const COLUMN_ALIASES: Record<string, string[]> = {
  receiverName: ['receivername', 'receiver_name', 'name', 'receiver name'],
  receiverPhone: ['receiverphone', 'receiver_phone', 'phone', 'mobile'],
  receiverAddress: ['receiveraddress', 'receiver_address', 'address', 'delivery address'],
  destinationCountry: ['destinationcountry', 'destination_country', 'country'],
  weightKg: ['weightkg', 'weight_kg', 'weight'],
  description: ['description', 'desc'],
}

function normalizeHeader(header: string): string | undefined {
  const key = header.toLowerCase().replace(/[^a-z0-9]/g, '')
  for (const field of Object.keys(COLUMN_ALIASES)) {
    if (COLUMN_ALIASES[field].some((alias) => alias.replace(/[^a-z0-9]/g, '') === key)) return field
  }
  return undefined
}

export function parseRows(raw: unknown[]): UploadRow[] {
  if (raw.length === 0) return []
  const first = raw[0] as Record<string, unknown> | undefined
  const header = first ? Object.keys(first) : []
  const index: Record<string, number> = {}
  header.forEach((h, i) => {
    const field = normalizeHeader(h)
    if (field) index[field] = i
  })
  const required = ['receiverName', 'receiverPhone', 'receiverAddress', 'destinationCountry', 'weightKg', 'description']
  const missing = required.filter((f) => !(f in index))
  if (missing.length > 0) {
    return [{ receiverName: '', receiverPhone: '', receiverAddress: '', destinationCountry: '', weightKg: 0, description: '', error: `Missing columns: ${missing.join(', ')}` }]
  }
  return raw.map((row) => {
    const record = row as Record<string, unknown>
    const get = (field: string) => String(record[header[index[field]]] ?? '').trim()
    const weightKg = Number(get('weightKg'))
    const rowOut: UploadRow = {
      receiverName: get('receiverName'),
      receiverPhone: get('receiverPhone'),
      receiverAddress: get('receiverAddress'),
      destinationCountry: get('destinationCountry'),
      weightKg,
      description: get('description'),
    }
    if (!rowOut.receiverName || !rowOut.receiverPhone || !rowOut.receiverAddress || !rowOut.destinationCountry || !rowOut.description) {
      rowOut.error = 'Missing required field'
      return rowOut
    }
    if (!weightKg || weightKg <= 0) {
      rowOut.error = 'Weight must be greater than 0'
      return rowOut
    }
    try {
      const price = calculatePrice(rowOut.destinationCountry, weightKg)
      rowOut.amount = price.total
    } catch {
      rowOut.error = `No shipping rate for ${rowOut.destinationCountry} at ${weightKg} kg`
    }
    return rowOut
  })
}

// Parse an uploaded .xlsx/.csv file into priced rows. Returns one row per
// input row, each with a server-computed amount or an error message.
export function parseUploadedFile(buffer: Buffer | null, fileName: string, text: string): UploadRow[] {
  if (buffer && /\.(xlsx|xls)$/i.test(fileName)) {
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
    const raw = XLSX.utils.sheet_to_json(firstSheet, { defval: '' })
    return parseRows(raw)
  }
  const lines = text.trim().split(/\r?\n/).filter((l) => l.length)
  if (lines.length === 0) return []
  const header = lines[0].split(',').map((c) => c.trim())
  const raw = lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim())
    const obj: Record<string, unknown> = {}
    header.forEach((h, i) => { obj[h] = cols[i] ?? '' })
    return obj
  })
  return parseRows(raw)
}
