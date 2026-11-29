// The price calculator: India Post base rate for the destination/weight band, plus the
// configured margin. This is the single source of truth used by the customer calculator,
// the batch import, and the agent's weight recalculation — so all three price identically.

import { add, applyBps, type Paise } from "../money/money";
import {
  findCountry,
  findSlab,
  resolveMargin,
  type CountryRate,
  type Margin,
  type RateTable,
  type Slab
} from "./rates";

export interface QuoteInput {
  countryCode: string;
  weightKg: number;
}

export interface Quote {
  countryCode: string;
  weightKg: number;
  slab: Slab; // the band the declared/actual weight falls into
  basePaise: Paise; // India Post rate
  marginPaise: Paise;
  totalPaise: Paise; // what the customer pays: base + margin (GST is layered at invoicing)
  currency: "INR";
}

export class PricingError extends Error {
  constructor(
    message: string,
    readonly code:
      | "NO_COUNTRY"
      | "WEIGHT_EXCEEDS_MAX"
      | "NON_POSITIVE_WEIGHT"
      | "NO_SLAB"
      | "BAD_MARGIN"
  ) {
    super(message);
    this.name = "PricingError";
  }
}

function marginPaiseFor(countryCode: string, basePaise: Paise, table: RateTable): Paise {
  const m = resolveMargin(table, countryCode);
  if (m.mode === "flat") {
    const flat = m.amountPaise;
    if (flat === undefined) {
      throw new PricingError("flat margin missing amountPaise", "BAD_MARGIN");
    }
    return flat;
  }
  // percent
  const bps = m.bps;
  if (bps === undefined) {
    throw new PricingError("percent margin missing bps", "BAD_MARGIN");
  }
  return applyBps(basePaise, bps);
}

// Price one parcel. Throws PricingError with a structured code so callers can map to UX.
export function quote(input: QuoteInput, table: RateTable): Quote {
  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    throw new PricingError("weight must be positive", "NON_POSITIVE_WEIGHT");
  }
  const country = findCountry(table, input.countryCode);
  if (!country) {
    throw new PricingError(`no rate for country ${input.countryCode}`, "NO_COUNTRY");
  }
  const slab = findSlab(country, input.weightKg);
  if (!slab) {
    throw new PricingError(
      `weight ${input.weightKg}kg exceeds the maximum billable weight for ${input.countryCode}`,
      "WEIGHT_EXCEEDS_MAX"
    );
  }
  const basePaise = slab.ratePaise;
  const marginPaise = marginPaiseFor(input.countryCode, basePaise, table);
  return {
    countryCode: input.countryCode,
    weightKg: input.weightKg,
    slab,
    basePaise,
    marginPaise,
    totalPaise: add(basePaise, marginPaise),
    currency: "INR"
  };
}

// Convenience: quote a parcel and read back its total. Kept separate so call sites say
// what they mean instead of `.totalPaise`.
export function totalPrice(input: QuoteInput, table: RateTable): Paise {
  return quote(input, table).totalPaise;
}

// Exposed for tests and the "what if weight changes" preview in the UI.
export function priceFor(country: CountryRate, table: RateTable, weightKg: number): Paise {
  return quote({ countryCode: country.countryCode, weightKg }, table).totalPaise;
}

export function marginOf(table: RateTable, countryCode: string): Margin {
  return resolveMargin(table, countryCode);
}
