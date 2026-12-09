import { findRate } from './store'
import { formatMoney } from './currency'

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
  const indiaPostRate = rate?.indiaPostRate ?? 0
  const margin = rate?.margin ?? 0
  const currency = rate?.currency ?? 'INR'
  return {
    destinationCountry,
    weightKg,
    rateId: rate?.id,
    indiaPostRate,
    margin,
    total: indiaPostRate + margin,
    currency,
  }
}

