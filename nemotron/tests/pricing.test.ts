import { describe, it, expect, beforeEach } from 'vitest'
import { calculatePrice, listCountries } from '@/lib/pricing'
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

  it('quotes 1.5 kg to the UK (1-2 kg tier)', () => {
    const r = calculatePrice('UK', 1.5)
    expect(r.indiaPostRate).toBe(1450)
    expect(r.margin).toBe(150)
    expect(r.total).toBe(1600)
  })

  it('quotes 1.5 kg to Germany (1-2 kg tier)', () => {
    const r = calculatePrice('Germany', 1.5)
    expect(r.indiaPostRate).toBe(2300)
    expect(r.margin).toBe(150)
    expect(r.total).toBe(2450)
  })

  it('refuses to quote when no rate matches the destination', () => {
    expect(() => calculatePrice('Nowhere', 1)).toThrow(/No shipping rate/)
  })

  it('refuses to quote when no rate matches the weight tier', () => {
    expect(() => calculatePrice('USA', 999)).toThrow(/No shipping rate/)
    expect(() => calculatePrice('USA', 1.2)).not.toThrow()
  })
})

describe('listCountries', () => {
  beforeEach(() => seedDemoData())

  it('returns every country that has a rate tier, sorted', () => {
    expect(listCountries()).toEqual([
      'Australia', 'Canada', 'Germany', 'India', 'Singapore', 'UAE', 'UK', 'USA',
    ])
  })

  it('only lists countries present in the rate table', () => {
    expect(listCountries()).not.toContain('Nowhere')
  })
})
