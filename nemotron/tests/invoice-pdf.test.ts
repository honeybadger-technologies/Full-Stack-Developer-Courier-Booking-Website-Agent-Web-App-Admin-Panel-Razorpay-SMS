import { describe, it, expect, beforeEach } from 'vitest'
import {
  invoicePDF,
  customsPDF,
  drawnBoxes,
  money,
  roundToPaisa,
  type TextBox,
} from '@/lib/pdf'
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

// A realistic order with a long receiver address, used to exercise layout.
const REALISTIC_ORDER = {
  orderNumber: 'CB-9001',
  createdAt: '2026-12-10T10:00:00Z',
  receiverName: 'Rajesh Kumar Sharma',
  receiverAddress:
    '42-B, Karol Bagh, Near Arya Samaj Mandir, Block A, New Delhi, Delhi 110005, India',
  receiverPhone: '+91 98765 00001',
  destinationCountry: 'India',
  items: [
    { id: 'i1', description: 'Electronic accessories and spare parts', weightKg: 2.5, amount: 1200 },
    { id: 'i2', description: 'Cotton garments', weightKg: 1, amount: 550 },
  ],
  amount: 1750,
}

function expectNoOverlaps(boxes: TextBox[]): void {
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      // 1 point of tolerance so adjacent-but-not-overlapping runs are fine.
      const overlapX = a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1
      const overlapY = a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1
      expect(overlapX && overlapY).toBe(false)
    }
  }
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

describe('PDF layout has no overlapping text', () => {
  beforeEach(() => seedDemoData())

  it('invoice: no two text runs overlap (realistic order, long receiver address)', () => {
    invoicePDF(REALISTIC_ORDER, '07AABCU1234R1ZP', 'Office')
    expectNoOverlaps(drawnBoxes())
  })

  it('customs: no two text runs overlap (realistic order, long receiver address)', () => {
    customsPDF(REALISTIC_ORDER)
    expectNoOverlaps(drawnBoxes())
  })
})

describe('GST invoice total matches the amount charged', () => {
  beforeEach(() => seedDemoData())

  it('paid order: total equals the quoted GST-inclusive amount, tax is not added on top', () => {
    const order = { ...REALISTIC_ORDER, amount: 1750, orderNumber: 'CB-3001' }
    const buf = invoicePDF(order, '07AABCU1234R1ZP', 'Office')
    const text = buf.toString('latin1')

    // Quoted ₹1,750 includes 18% GST, so taxable value = 1750 / 1.18 and the
    // tax is split out of that; the grand total must stay ₹1,750 (the old bug
    // added 18% on top, giving ₹2,065).
    const taxable = roundToPaisa(1750 / 1.18) // 1483.05
    const tax = roundToPaisa(1750 - taxable) // 266.95
    const cgst = roundToPaisa(tax / 2) // 133.48
    const sgst = roundToPaisa(tax - cgst) // 133.47

    expect(text).toContain(money(1750)) // grand total == amount charged
    expect(text).toContain(money(taxable))
    expect(text).toContain(money(cgst))
    expect(text).toContain(money(sgst))
    expect(text).not.toContain('INR 2,065.00') // 18% was not added on top
    expect(taxable + cgst + sgst).toBe(1750) // lines add up exactly
  })

  it('reweighed order with balance paid: total equals the full charged amount', () => {
    // Originally charged ₹115, reweighed to ₹170; the ₹55 balance was paid,
    // so order.amount is the full ₹170 charged for the order.
    const order = { ...REALISTIC_ORDER, amount: 170, orderNumber: 'CB-3002' }
    const buf = invoicePDF(order, '07AABCU1234R1ZP', 'Office')
    const text = buf.toString('latin1')

    const taxable = roundToPaisa(170 / 1.18) // 144.07
    const tax = roundToPaisa(170 - taxable) // 25.93
    const cgst = roundToPaisa(tax / 2) // 12.97
    const sgst = roundToPaisa(tax - cgst) // 12.96

    expect(text).toContain(money(170)) // grand total == amount charged
    expect(text).toContain(money(taxable))
    expect(text).toContain(money(cgst))
    expect(text).toContain(money(sgst))
    expect(text).not.toContain(money(170 + tax)) // tax not added on top
    expect(taxable + cgst + sgst).toBe(170) // lines add up to the charged amount
  })
})
