// Loads the live rate table from the DB (admin-edited) and falls back to the in-process seed when
// the DB is not yet configured, so the price calculator and booking always have something to price
// against. The seed is representative; the admin overwrites it.

import "server-only";
import type { RateTable, CountryRate, Margin, Slab } from "../pricing/rates";
import { SEED_RATES } from "../pricing/seed-rates";
import type { RateConfigRow, RateSlabRow } from "../db/types";
import { serviceClient } from "../db/supabase";

export async function rateTableFromDb(): Promise<RateTable> {
  const client = serviceClient();
  const [{ data: slabs }, { data: cfg }] = await Promise.all([
    client.from("rate_slabs").select("*"),
    client.from("rate_config").select("*").eq("id", 1).maybeSingle()
  ]);
  if (!slabs || slabs.length === 0) return SEED_RATES;

  // Group the flat slab rows back into per-country lists.
  const byCountry = new Map<string, Slab[]>();
  for (const s of slabs as RateSlabRow[]) {
    const list = byCountry.get(s.country_code) ?? [];
    list.push({ upToKg: Number(s.up_to_kg), ratePaise: s.rate_paise });
    byCountry.set(s.country_code, list);
  }
  const countries: CountryRate[] = [...byCountry.entries()].map(([countryCode, s]) => ({
    countryCode,
    slabs: s.sort((a, b) => a.upToKg - b.upToKg)
  }));

  const c = (cfg as RateConfigRow | null);
  const margin: Margin = c
    ? {
        mode: c.margin_mode,
        amountPaise: c.amount_paise ?? undefined,
        bps: c.bps ?? undefined,
        perCountry: c.per_country ?? undefined
      }
    : SEED_RATES.margin;

  return { currency: "INR", margin, countries };
}
