import { describe, it, expect, beforeEach } from 'vitest'
import { seedDemoData, updateOrder } from '@/lib/store'
import { GET } from '@/app/api/track/[orderNumber]/route'

describe('public tracking endpoint', () => {
  beforeEach(() => {
    seedDemoData()
    // Start every test from a clean CB-1001 (tests share the persisted store).
    updateOrder('CB-1001', {
      status: 'booked',
      statusHistory: [{ status: 'booked', at: new Date().toISOString() }],
      trackingNumber: undefined,
      trackingCarrier: undefined,
    })
  })

  it('returns only tracking-safe fields for a known order', async () => {
    const res = await GET(new Request('http://localhost/api/track/CB-1001'), {
      params: Promise.resolve({ orderNumber: 'CB-1001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.orderNumber).toBe('CB-1001')
    expect(typeof body.status).toBe('string')
    expect(body.status.length).toBeGreaterThan(0)
    expect(Array.isArray(body.statusHistory)).toBe(true)
    expect(body.statusHistory.length).toBeGreaterThan(0)
    expect(body.statusHistory.some((h: { status: string }) => h.status === 'booked')).toBe(true)
    expect(body.trackingNumber).toBeUndefined()
    expect(body.trackingLink).toBeUndefined()
    // Never names, phones, or addresses.
    expect(body.receiverName).toBeUndefined()
    expect(body.receiverPhone).toBeUndefined()
    expect(body.receiverAddress).toBeUndefined()
    expect(body.customerId).toBeUndefined()
  })

  it('returns the India Post tracking link when one is set', async () => {
    const { updateOrder } = await import('@/lib/store')
    updateOrder('CB-1001', { status: 'shipped', trackingNumber: 'RP123456789IN', trackingCarrier: 'India Post' })

    const res = await GET(new Request('http://localhost/api/track/CB-1001'), {
      params: Promise.resolve({ orderNumber: 'CB-1001' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe('shipped')
    expect(body.trackingNumber).toBe('RP123456789IN')
    expect(body.trackingLink).toBe('https://track.indiapost.gov.in/RP123456789IN')
    expect(body.receiverName).toBeUndefined()
  })

  it('returns 404 for an unknown order', async () => {
    const res = await GET(new Request('http://localhost/api/track/CB-9999'), {
      params: Promise.resolve({ orderNumber: 'CB-9999' }),
    })
    expect(res.status).toBe(404)
  })
})
