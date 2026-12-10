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
    expect(r.margin).toBe(30)
    expect(r.total).toBe(170)
  })

  it('prices a USA parcel above 1 kg using the 1-2 kg tier', () => {
    const r = calculatePrice('USA', 1.2)
    expect(r.indiaPostRate).toBe(1600)
    expect(r.margin).toBe(150)
    expect(r.total).toBe(1750)
  })

  it('refuses to quote when no rate matches the destination', () => {
    expect(() => calculatePrice('Nowhere', 1)).toThrow(/No shipping rate/)
    expect(() => calculatePrice('Germany', 1)).toThrow(/No shipping rate/)
  })

  it('refuses to quote when no rate matches the weight tier', () => {
    expect(() => calculatePrice('USA', 999)).toThrow(/No shipping rate/)
    expect(() => calculatePrice('USA', 1.2)).not.toThrow()
  })
})
