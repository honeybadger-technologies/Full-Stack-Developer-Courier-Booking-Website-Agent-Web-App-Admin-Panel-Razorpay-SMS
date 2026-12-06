// Pricing engine — integer paise throughout, no floating point for money.
// India Post base rate + fixed admin margin, GST on (base + margin).

export type DestinationCountry = 'IN' | 'US' | 'GB' | 'AE' | 'SG' | 'CA' | 'AU' | 'OTHER'

// India Post base rates (per 0.5 kg slab, in paise) by destination country.
// These are reference rates; the admin sets the margin on top.
const INDIA_POST_BASE_RATES: Record<DestinationCountry, number> = {
  IN: 12000,   // ₹120.00 per 0.5 kg
  US: 45000,   // ₹450.00 per 0.5 kg
  GB: 42000,   // ₹420.00 per 0.5 kg
  AE: 38000,   // ₹380.00 per 0.5 kg
  SG: 36000,   // ₹360.00 per 0.5 kg
  CA: 44000,   // ₹440.00 per 0.5 kg
  AU: 43000,   // ₹430.00 per 0.5 kg
  OTHER: 50000, // ₹500.00 per 0.5 kg
}

export const GST_RATE = 18 // percent

// Number of 0.5 kg slabs for a given weight in kg. Rounds up to the next half-kg.
export function weightSlabs(weightKg: number): number {
  if (weightKg <= 0) throw new Error('weight must be greater than 0')
  return Math.ceil(weightKg / 0.5)
}

// Base India Post charge for a weight slab count, in paise.
export function indiaPostBase(weightKg: number, country: DestinationCountry): number {
  const slabs = weightSlabs(weightKg)
  return slabs * INDIA_POST_BASE_RATES[country]
}

// Customer-facing price = base + margin, GST on the total, all in integer paise.
// GST is rounded to nearest paise (banker's rounding not required for integer paise).
export interface PriceBreakdown {
  basePaise: number        // India Post base
  marginPaise: number      // admin margin
  subtotalPaise: number    // base + margin
  gstPaise: number         // 18% on subtotal
  totalPaise: number       // subtotal + GST
}

export function computePrice(
  weightKg: number,
  country: DestinationCountry,
  marginPaise: number,
): PriceBreakdown {
  if (marginPaise < 0) throw new Error('margin must be non-negative')

  const base = indiaPostBase(weightKg, country)
  const subtotal = base + marginPaise
  const gst = Math.round((subtotal * GST_RATE) / 100)
  const total = subtotal + gst

  return { basePaise: base, marginPaise, subtotalPaise: subtotal, gstPaise: gst, totalPaise: total }
}

// Format paise as rupees string.
export function formatRupees(paise: number): string {
  const rupees = Math.floor(paise / 100)
  const remainingPaise = paise % 100
  return `₹${rupees}.${remainingPaise.toString().padStart(2, '0')}`
}
