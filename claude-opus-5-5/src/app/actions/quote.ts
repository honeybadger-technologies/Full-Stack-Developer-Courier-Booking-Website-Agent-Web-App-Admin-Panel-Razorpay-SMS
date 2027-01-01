"use server";
import { z } from "zod";
import { quote } from "@/lib/services/catalogue";

export type QuoteView = {
  country: string;
  weightG: number;
  options: { code: string; name: string; description: string; transit: string; totalPaise: number; gstPaise: number }[];
} | { error: string };

const input = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
  weightG: z.number().int().min(1).max(35000),
});

// Public by design: the calculator is for anonymous visitors, and only reads published rates.
export async function getQuote(country: string, weightG: number): Promise<QuoteView> {
  const parsed = input.safeParse({ country, weightG });
  if (!parsed.success) return { error: "Choose a country and a weight up to 35 kg" };
  const result = await quote(parsed.data.country, parsed.data.weightG);
  if (!result) return { error: "We do not ship to this country yet" };
  return {
    country: result.country.name,
    weightG: parsed.data.weightG,
    options: result.quotes.map((q) => ({
      code: q.service.code,
      name: q.service.name,
      description: q.service.description,
      transit: q.service.transit_days,
      totalPaise: q.price.total_paise,
      gstPaise: q.price.gst_paise,
    })),
  };
}
