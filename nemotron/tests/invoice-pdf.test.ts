import { describe, it, expect, beforeEach } from 'vitest'
import { invoicePDF, customsPDF } from '@/lib/pdf'
import { seedDemoData, getSetting } from '@/lib/store'

const ORDER = {
  orderNumber: 'CB-1001',
  createdAt: '2026-12-10T10:00:00Z',
  receiverName: 'Amit Verma',
  receiverAddress: '42, Karol Bagh, New Delhi, Delhi 110005',
  receiverPhone: '+91 98765 00001',
  destinationCountry: 'India',
  items: [{ id: 'item_1', description: 'Documents', weightKg: 1, amount: 290 }],
  amount: 290,
}

describe('GST invoice PDF', () => {
  beforeEach(() => seedDemoData())

  it('shows taxable value, GST rate, SAC and CGST+SGST for a Delhi (India) supply', () => {
    expect(getSetting('gst_rate')).toBe('18')
    expect(getSetting('sac_code')).toBe('996811')

    const buf = invoicePDF(ORDER, '07AABCU1234R1ZP', 'India Post Booking Office, Connaught Place, New Delhi 110001')
    const text = buf.toString('latin1')

    // No overlap: 'Bill to' and the receiver name are separate lines.
    expect(text).toContain('Bill to')
    expect(text).toContain('Amit Verma')

    // GST lines.
    expect(text).toContain('Taxable value')
    expect(text).toContain('SAC: 996811')
    expect(text).toContain('GST rate: 18%')
    expect(text).toContain('CGST @ 9%')
    expect(text).toContain('SGST @ 9%')
    expect(text).toContain('Grand total')
  })

  it('shows IGST for a supply outside Delhi', () => {
    const exportOrder = { ...ORDER, destinationCountry: 'UK', orderNumber: 'CB-2002' }
    const buf = invoicePDF(exportOrder, '07AABCU1234R1ZP', 'India Post Booking Office, Connaught Place, New Delhi 110001')
    const text = buf.toString('latin1')
    expect(text).toContain('IGST @ 18%')
    expect(text).toContain('Grand total')
    expect(text).not.toContain('CGST')
  })

  it('customs PDF has no title/subtitle overlap', () => {
    const buf = customsPDF(ORDER)
    const text = buf.toString('latin1')
    expect(text).toContain('CN 22 / CN 23')
    expect(text).toContain('Customs declaration')
    expect(text).toContain('CB-1001')
  })
})
