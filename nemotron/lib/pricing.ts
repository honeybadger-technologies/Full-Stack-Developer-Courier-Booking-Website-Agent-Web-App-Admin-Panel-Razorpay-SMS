import { findRate } from './store'

export interface PriceBreakdown {
  destinationCountry: string
  weightKg: number
  rateId?: string
  indiaPostRate: number
  margin: number
  total: number
  currency: string
}

export function calculatePrice(destinationCountry: string, weightKg: number): PriceBreakdown {
  const rate = findRate(destinationCountry, weightKg)
  if (!rate) {
    throw new Error(`No shipping rate for ${destinationCountry} at ${weightKg} kg`)
  }
  return {
    destinationCountry,
    weightKg,
    rateId: rate.id,
    indiaPostRate: rate.indiaPostRate,
    margin: rate.margin,
    total: rate.indiaPostRate + rate.margin,
    currency: rate.currency,
  }
}

