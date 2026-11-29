// Public pricing: quote a parcel by destination + weight. No auth — the price calculator is open
// so a customer can see the cost before booking. Reads the live rate table (falling back to the
// seed), so the admin's edits are reflected immediately.

import "server-only";
import { quote, type Quote, type PricingError } from "../pricing/quote";
import { rateTableFromDb } from "./rates";

export interface PriceResult {
  ok: true;
  quote: Quote;
}

export interface PriceFailure {
  ok: false;
  code: string;
  message: string;
}

export async function priceParcel(countryCode: string, weightKg: number): Promise<PriceResult | PriceFailure> {
  const table = await rateTableFromDb();
  try {
    return { ok: true, quote: quote({ countryCode, weightKg }, table) };
  } catch (e) {
    const err = e as PricingError;
    return { ok: false, code: err.code ?? "ERROR", message: err.message };
  }
}
