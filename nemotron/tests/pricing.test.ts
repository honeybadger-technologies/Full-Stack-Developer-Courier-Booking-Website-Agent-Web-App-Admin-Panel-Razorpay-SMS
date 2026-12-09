import { describe, it, expect, beforeEach } from 'vitest'
import { calculatePrice } from '@/lib/pricing'
import { seedDemoData } from '@/lib/store'

describe('calculatePrice', () => {
  beforeEach(() => seedDemoData())

  it('adds India Post rate and fixed margin', () => {
    const r = calculatePrice('India', 1)
    expect(r.indiaPostRate).toBe(95)
    expect(r.margin).toBe(20)
    expect(r.total).toBe(115)
    expect(r.currency).toBe('INR')
  })

  it('uses the correct tier for heavier parcels', () => {
    const r = calculatePrice('India', 3)
    expect(r.indiaPostRate).toBe(140)
    expect(r.total).toBe(170)
  })

  it('returns zero for an unknown destination', () => {
    const r = calculatePrice('Nowhere', 1)
    expect(r.total).toBe(0)
  })
})
