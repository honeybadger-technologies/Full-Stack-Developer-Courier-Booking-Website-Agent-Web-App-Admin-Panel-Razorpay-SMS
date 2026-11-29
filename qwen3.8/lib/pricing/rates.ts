// The editable rate table and margin model. Admin sets these; the pricing engine reads them.
// Both are pure data, so the engine is fully testable without a database.

import type { Paise } from "../money/money";

// A weight band: a parcel weighing up to `upToKg` (inclusive) costs `ratePaise` of base postage.
// Slabs are contiguous and ascending; the billable band is the smallest slab that fits.
export interface Slab {
  upToKg: number;
  ratePaise: Paise;
}

// Per-country base postage table. India Post's international parcel rates are by
// destination and weight band; this is the shape we keep them in.
export interface CountryRate {
  countryCode: string; // ISO 3166-1 alpha-2, e.g. "US"
  slabs: Slab[];
}

export type MarginMode = "flat" | "percent";

// A margin is either a fixed amount per parcel, or a percentage (basis points) of the
// base rate. One margin applies globally unless `perCountry` overrides a country.
export interface Margin {
  mode: MarginMode;
  amountPaise?: Paise; // required when mode === "flat"
  bps?: number; // required when mode === "percent"; 1800 = 18%
  perCountry?: Record<string, Partial<Pick<Margin, "mode" | "amountPaise" | "bps">>>;
}

export interface RateTable {
  currency: "INR";
  countries: CountryRate[];
  margin: Margin;
}

// A slab with a weight it cannot bill for is a silent over- or under-charge, so the table
// is validated once at load, not on every quote.
export function validateRateTable(table: RateTable): void {
  if (table.currency !== "INR") {
    throw new Error(`validateRateTable: unsupported currency ${table.currency}`);
  }
  const seen = new Set<string>();
  for (const c of table.countries) {
    if (seen.has(c.countryCode)) {
      throw new Error(`validateRateTable: duplicate country ${c.countryCode}`);
    }
    seen.add(c.countryCode);
    if (c.slabs.length === 0) {
      throw new Error(`validateRateTable: ${c.countryCode} has no slabs`);
    }
    let prev = 0;
    for (const s of c.slabs) {
      if (!Number.isFinite(s.upToKg) || s.upToKg <= 0) {
        throw new Error(`validateRateTable: ${c.countryCode} has a non-positive upToKg`);
      }
      if (s.upToKg <= prev) {
        throw new Error(
          `validateRateTable: ${c.countryCode} slab ${s.upToKg} is not greater than the previous ${prev}`
        );
      }
      if (!Number.isFinite(s.ratePaise) || s.ratePaise < 0) {
        throw new Error(`validateRateTable: ${c.countryCode} has a negative rate`);
      }
      prev = s.upToKg;
    }
  }
}

export function findCountry(table: RateTable, countryCode: string): CountryRate | undefined {
  return table.countries.find((c) => c.countryCode === countryCode);
}

// Smallest slab whose band contains `weightKg`; undefined if the weight exceeds the table.
export function findSlab(rate: CountryRate, weightKg: number): Slab | undefined {
  if (weightKg <= 0) return undefined;
  for (const slab of rate.slabs) {
    if (weightKg <= slab.upToKg) return slab;
  }
  return undefined; // no band large enough: the weight exceeds the maximum billable
}

// Resolve the margin for a country: per-country override wins, else the global margin.
export function resolveMargin(table: RateTable, countryCode: string): Margin {
  const override = table.margin.perCountry?.[countryCode];
  if (override) return { ...table.margin, ...override };
  return table.margin;
}
