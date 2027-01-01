import "server-only";
import { quoteServices, type ServiceQuote, type ServiceRate } from "../domain/pricing";
import { db } from "../supabase/admin";
import type { Country, Service, Settings } from "../db/types";

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from("app_settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as Settings;
}

export async function getCountries(includeInactive = false): Promise<Country[]> {
  let q = db().from("countries").select("*").order("name");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw error;
  return data as Country[];
}

export async function getServices(includeInactive = false): Promise<Service[]> {
  let q = db().from("services").select("*").order("sort");
  if (!includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw error;
  return data as Service[];
}

export async function getRates(countryCode: string): Promise<ServiceRate[]> {
  const { data, error } = await db()
    .from("rates")
    .select("service_code, max_weight_g, price_paise")
    .eq("country_code", countryCode)
    .order("max_weight_g");
  if (error) throw error;
  return data as ServiceRate[];
}

export type QuoteResult = { country: Country; quotes: ServiceQuote[] };

/** Prices every active service for a destination and weight. Null if the country is not served. */
export async function quote(countryCode: string, weightG: number): Promise<QuoteResult | null> {
  const [countries, services, rates, settings] = await Promise.all([
    getCountries(),
    getServices(),
    getRates(countryCode),
    getSettings(),
  ]);
  const country = countries.find((c) => c.code === countryCode);
  if (!country) return null;
  return { country, quotes: quoteServices(services, rates, weightG, settings) };
}
