export type PricingSettings = {
  margin_flat_paise: number;
  margin_percent_bps: number;
  gst_rate_bps: number;
};

export type Price = {
  base_rate_paise: number;
  margin_paise: number;
  gst_paise: number;
  total_paise: number;
};

export type Slab = { max_weight_g: number; price_paise: number };

export type ServiceInfo = {
  code: string;
  name: string;
  description: string;
  transit_days: string;
  sort: number;
};

export type ServiceRate = Slab & { service_code: string };

export type ServiceQuote = { service: ServiceInfo; slab: Slab; price: Price };

/** Smallest slab whose upper bound covers the weight, or null if the parcel is too heavy. */
export function findSlab<T extends Slab>(slabs: T[], weightG: number): T | null {
  if (!Number.isInteger(weightG) || weightG <= 0) {
    throw new RangeError("weight must be a positive whole number of grams");
  }
  let best: T | null = null;
  for (const s of slabs) {
    if (s.max_weight_g >= weightG && (best === null || s.max_weight_g < best.max_weight_g)) {
      best = s;
    }
  }
  return best;
}

/** Carrier rate + margin, with GST charged on the sum. All values in paise. */
export function computePrice(baseRatePaise: number, s: PricingSettings): Price {
  const margin = s.margin_flat_paise + Math.round((baseRatePaise * s.margin_percent_bps) / 10000);
  const gst = Math.round(((baseRatePaise + margin) * s.gst_rate_bps) / 10000);
  return {
    base_rate_paise: baseRatePaise,
    margin_paise: margin,
    gst_paise: gst,
    total_paise: baseRatePaise + margin + gst,
  };
}

export function quoteServices(
  services: ServiceInfo[],
  rates: ServiceRate[],
  weightG: number,
  settings: PricingSettings,
): ServiceQuote[] {
  return [...services]
    .sort((a, b) => a.sort - b.sort)
    .flatMap((service) => {
      const slab = findSlab(
        rates.filter((r) => r.service_code === service.code),
        weightG,
      );
      return slab ? [{ service, slab, price: computePrice(slab.price_paise, settings) }] : [];
    });
}

export type ReweighOutcome =
  | { kind: "collect"; amount_paise: number }
  | { kind: "return"; amount_paise: number }
  | { kind: "settled"; amount_paise: 0 };

/** What to do with an order balance after reweighing (positive = customer owes). */
export function reweighOutcome(balancePaise: number): ReweighOutcome {
  if (balancePaise > 0) return { kind: "collect", amount_paise: balancePaise };
  if (balancePaise < 0) return { kind: "return", amount_paise: -balancePaise };
  return { kind: "settled", amount_paise: 0 };
}
