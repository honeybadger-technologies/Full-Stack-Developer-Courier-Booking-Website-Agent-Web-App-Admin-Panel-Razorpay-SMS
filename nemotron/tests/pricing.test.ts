import { describe, it, expect } from 'vitest'
import {
  weightSlabs,
  indiaPostBase,
  computePrice,
  formatRupees,
  type DestinationCountry,
} from '../lib/pricing'

describe('weightSlabs', () => {
  it('rounds up to the next half-kg slab', () => {
    expect(weightSlabs(0.1)).toBe(1)
    expect(weightSlabs(0.5)).toBe(1)
    expect(weightSlabs(0.51)).toBe(2)
    expect(weightSlabs(1.0)).toBe(2)
    expect(weightSlabs(1.2)).toBe(3)
    expect(weightSlabs(2.0)).toBe(4)
  })

  it('throws on non-positive weight', () => {
    expect(() => weightSlabs(0)).toThrow('weight must be greater than 0')
    expect(() => weightSlabs(-1)).toThrow('weight must be greater than 0')
  })
})

describe('indiaPostBase', () => {
  it('returns base rate per slab for India', () => {
    expect(indiaPostBase(0.5, 'IN')).toBe(12000) // 1 slab * ₹120.00
    expect(indiaPostBase(1.0, 'IN')).toBe(24000) // 2 slabs * ₹120.00
  })

  it('returns base rate per slab for US', () => {
    expect(indiaPostBase(0.5, 'US')).toBe(45000) // 1 slab * ₹450.00
    expect(indiaPostBase(1.5, 'US')).toBe(135000) // 3 slabs * ₹450.00
  })

  it('falls back to OTHER rate for unknown countries', () => {
    expect(indiaPostBase(0.5, 'OTHER')).toBe(50000)
  })
})

describe('computePrice', () => {
  it('computes base, margin, subtotal, GST and total in integer paise', () => {
    const result = computePrice(0.5, 'IN', 2000) // base ₹120.00 + margin ₹20.00

    expect(result.basePaise).toBe(12000)
    expect(result.marginPaise).toBe(2000)
    expect(result.subtotalPaise).toBe(14000)
    // GST 18% on ₹140.00 = ₹25.20 -> 2520 paise
    expect(result.gstPaise).toBe(2520)
    expect(result.totalPaise).toBe(16520)
  })

  it('rounds GST to nearest paise', () => {
    const result = computePrice(0.5, 'US', 1000) // base ₹450.00 + margin ₹10.00 = ₹460.00
    expect(result.subtotalPaise).toBe(46000)
    // GST 18% on ₹460.00 = ₹82.80 -> 8280 paise
    expect(result.gstPaise).toBe(8280)
    expect(result.totalPaise).toBe(54280)
  })

  it('throws on negative margin', () => {
    expect(() => computePrice(0.5, 'IN', -100)).toThrow('margin must be non-negative')
  })
})

describe('formatRupees', () => {
  it('formats paise as rupees with two decimal places', () => {
    expect(formatRupees(12000)).toBe('₹120.00')
    expect(formatRupees(16520)).toBe('₹165.20')
    expect(formatRupees(5)).toBe('₹0.05')
    expect(formatRupees(0)).toBe('₹0.00')
  })
})
