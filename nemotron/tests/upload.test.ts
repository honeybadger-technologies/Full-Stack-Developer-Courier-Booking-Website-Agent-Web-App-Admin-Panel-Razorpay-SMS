import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as postUpload } from '@/app/api/upload/route'
import { signSession } from '@/lib/session'
import { cookies } from 'next/headers'
import { parseUploadedFile, type UploadRow } from '@/lib/upload'
import { seedDemoData } from '@/lib/store'
import * as XLSX from 'xlsx'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
const mockedCookies = cookies as ReturnType<typeof vi.fn>

function asCustomer() {
  return signSession('user_customer_1', 'customer').then((token) => {
    mockedCookies.mockReturnValue({
      get: (name: string) => (name === 'cb_session' ? { value: token } : undefined),
    })
  })
}

function uploadCsv(text: string) {
  return asCustomer().then(() => {
    const req = new NextRequest('http://localhost/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: text,
    })
    return postUpload(req)
  })
}

describe('bulk booking upload (xlsx/csv with server-side pricing)', () => {
  beforeEach(() => seedDemoData())

  it('parses CSV and prices every row server-side', async () => {
    const res = await uploadCsv(
      'receiver name,receiver phone,receiver address,country,weight,description\n' +
      'Amit,+91 99999 00001,Delhi,India,0.4,Documents\n' +
      'Neha,+91 99999 00002,London,UK,0.6,Gadget\n' +
      'Someone,+91 99999 00003,Nowhere,Nowhere,1.0,Thing\n'
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    const rows: UploadRow[] = json.rows
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ receiverName: 'Amit', destinationCountry: 'India', weightKg: 0.4, amount: 60 })
    expect(rows[1]).toMatchObject({ receiverName: 'Neha', destinationCountry: 'UK', weightKg: 0.6, amount: 1200 })
    expect(rows[2].error).toContain('No shipping rate')
    expect(rows[2].amount).toBeUndefined()
  })

  it('parses a real .xlsx, prices valid rows and reports the unknown-country row', async () => {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet([
      ['receiver name', 'receiver phone', 'receiver address', 'country', 'weight', 'description'],
      ['Amit', '+91 99999 00001', 'Delhi', 'India', 0.4, 'Documents'],
      ['Neha', '+91 99999 00002', 'London', 'UK', 0.6, 'Gadget'],
      ['Someone', '+91 99999 00003', 'Nowhere', 'Nowhere', 1.0, 'Thing'],
    ])
    XLSX.utils.book_append_sheet(workbook, sheet, 'Parcels')
    const buffer = Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array)

    const rows = parseUploadedFile(buffer, 'parcels.xlsx', '')
    expect(rows).toHaveLength(3)
    expect(rows[0].amount).toBe(60)   // India 0-0.5 kg: 40 + 20
    expect(rows[1].amount).toBe(1200) // UK 0.5-1 kg: 1050 + 150
    expect(rows[2].error).toContain('No shipping rate')
    expect(rows[2].amount).toBeUndefined()
  })

  it('reports missing columns and invalid weights', async () => {
    const rows = parseUploadedFile(null, '', 'name,weight\nAmit,0\n')
    expect(rows[0].error).toContain('Missing columns')

    const rows2 = parseUploadedFile(null, '',
      'receiver name,receiver phone,receiver address,country,weight,description\nAmit,+91 99999 00001,Delhi,India,0,Documents\n')
    expect(rows2[0].error).toBe('Weight must be greater than 0')
  })
})
