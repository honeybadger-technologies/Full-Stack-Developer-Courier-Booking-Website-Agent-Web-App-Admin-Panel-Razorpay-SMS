import { describe, it, expect } from 'vitest'
import {
  createOrder,
  transitionOrder,
  setTrackingNumber,
  updateWeightAndBalance,
  addParcelPhoto,
  type OrderStatus,
} from '../lib/orders'

function makeOrder(overrides: Partial<Parameters<typeof createOrder>[0]> = {}) {
  return createOrder({
    id: 'ORD-001',
    customerId: 'CUST-001',
    parcels: [
      { weightKg: 1.0, qrCode: 'QR-001' },
      { weightKg: 0.5, qrCode: 'QR-002' },
    ],
    destinationCountry: 'US',
    marginPaise: 5000,
    ...overrides,
  })
}

describe('createOrder', () => {
  it('creates an order in quoted status with computed pricing', () => {
    const order = makeOrder()

    expect(order.id).toBe('ORD-001')
    expect(order.customerId).toBe('CUST-001')
    expect(order.status).toBe('quoted')
    expect(order.totalWeightKg).toBe(1.5)
    // 1.5 kg = 3 slabs, US base = 3 * 45000 = 135000, margin = 5000, subtotal = 140000
    // GST 18% on 140000 = 25200, total = 165200
    expect(order.basePaise).toBe(135000)
    expect(order.marginPaise).toBe(5000)
    expect(order.subtotalPaise).toBe(140000)
    expect(order.gstPaise).toBe(25200)
    expect(order.totalPaise).toBe(165200)
    expect(order.balanceDuePaise).toBe(0)
    expect(order.parcels).toHaveLength(2)
    expect(order.parcels[0].id).toBe('parc_ORD-001_0')
    expect(order.parcels[1].id).toBe('parc_ORD-001_1')
  })

  it('creates parcels with qrCode and weight', () => {
    const order = makeOrder()
    expect(order.parcels[0].qrCode).toBe('QR-001')
    expect(order.parcels[0].weightKg).toBe(1.0)
    expect(order.parcels[1].qrCode).toBe('QR-002')
    expect(order.parcels[1].weightKg).toBe(0.5)
  })
})

describe('transitionOrder', () => {
  const validTransitions: Array<[OrderStatus, OrderStatus]> = [
    ['quoted', 'booked'],
    ['booked', 'picked_up'],
    ['picked_up', 'shipped'],
    ['shipped', 'delivered'],
  ]

  it.each(validTransitions)('allows %s -> %s', (from, to) => {
    let order = makeOrder()
    // Advance to `from` status
    for (const [f, t] of validTransitions) {
      if (f === from) break
      const result = transitionOrder(order, t)
      order = result.order
    }

    expect(order.status).toBe(from)
    const result = transitionOrder(order, to)
    expect(result.order.status).toBe(to)
    expect(result.previousStatus).toBe(from)
    expect(result.newStatus).toBe(to)
  })

  it('rejects backwards transitions', () => {
    let order = makeOrder()
    const result1 = transitionOrder(order, 'booked')
    order = result1.order

    expect(() => transitionOrder(order, 'quoted')).toThrow('Illegal transition')
  })

  it('rejects skipping states', () => {
    const order = makeOrder() // status: quoted
    expect(() => transitionOrder(order, 'picked_up')).toThrow('Illegal transition')
    expect(() => transitionOrder(order, 'shipped')).toThrow('Illegal transition')
    expect(() => transitionOrder(order, 'delivered')).toThrow('Illegal transition')
  })

  it('rejects transitions from delivered', () => {
    let order = makeOrder()
    order = transitionOrder(order, 'booked').order
    order = transitionOrder(order, 'picked_up').order
    order = transitionOrder(order, 'shipped').order
    order = transitionOrder(order, 'delivered').order

    expect(() => transitionOrder(order, 'shipped')).toThrow('Illegal transition')
  })
})

describe('setTrackingNumber', () => {
  it('sets tracking number and India Post tracking link', () => {
    const order = makeOrder()
    const updated = setTrackingNumber(order, 'RA123456789IN')

    expect(updated.trackingNumber).toBe('RA123456789IN')
    expect(updated.indiaPostTrackingLink).toContain('RA123456789IN')
    expect(updated.indiaPostTrackingLink).toContain('track.indiapost.gov.in')
    expect(updated.updatedAt).toBeDefined()
    expect(() => new Date(updated.updatedAt).toISOString()).not.toThrow()
  })

  it('throws on empty tracking number', () => {
    const order = makeOrder()
    expect(() => setTrackingNumber(order, '')).toThrow('tracking number must not be empty')
    expect(() => setTrackingNumber(order, '   ')).toThrow('tracking number must not be empty')
  })
})

describe('updateWeightAndBalance', () => {
  it('recalculates total and sets balance due when actual weight is higher', () => {
    const order = makeOrder() // 1.5 kg, total 165200 paise
    const updated = updateWeightAndBalance(order, 2.0) // 2.0 kg = 4 slabs

    expect(updated.totalWeightKg).toBe(2.0)
    // 4 slabs * 45000 = 180000 base, + 5000 margin = 185000 subtotal
    // GST 18% on 185000 = 33300, total = 218300
    expect(updated.totalPaise).toBe(218300)
    expect(updated.balanceDuePaise).toBe(218300 - 165200) // 53100
  })

  it('sets zero balance due when actual weight is lower', () => {
    const order = makeOrder() // 1.5 kg
    const updated = updateWeightAndBalance(order, 0.5) // lower weight

    expect(updated.balanceDuePaise).toBe(0)
    expect(updated.totalWeightKg).toBe(0.5)
  })

  it('throws on non-positive actual weight', () => {
    const order = makeOrder()
    expect(() => updateWeightAndBalance(order, 0)).toThrow('actual weight must be greater than 0')
    expect(() => updateWeightAndBalance(order, -1)).toThrow('actual weight must be greater than 0')
  })
})

describe('addParcelPhoto', () => {
  it('adds a photo URL to the specified parcel', () => {
    const order = makeOrder()
    const updated = addParcelPhoto(order, 'parc_ORD-001_0', 'https://example.com/photo.jpg')

    expect(updated.parcels[0].photoUrl).toBe('https://example.com/photo.jpg')
    expect(updated.parcels[1].photoUrl).toBeUndefined()
  })

  it('throws when parcel is not found', () => {
    const order = makeOrder()
    expect(() => addParcelPhoto(order, 'parc_nonexistent', 'https://example.com/photo.jpg')).toThrow(
      'parcel parc_nonexistent not found',
    )
  })
})
