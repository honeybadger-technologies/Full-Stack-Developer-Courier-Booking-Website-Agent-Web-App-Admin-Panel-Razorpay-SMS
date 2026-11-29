// Seed rate table. India Post publishes an international parcel tariff; these figures are
// representative seed values so the product runs end-to-end, and the admin overwrites them
// with the live tariff (Rate tables live in the DB, not here). Marked approximate on purpose.

import type { RateTable } from "./rates";

// Slabs: weight bands in kg. Rates are the India Post base (INR paise). The admin edits these.
function slabs(pairs: [number, number][]) {
  return pairs.map(([upToKg, ratePaise]) => ({ upToKg, ratePaise }));
}

// [kg band, INR] pairs, expressed in rupees then *100.
function rs(pairs: [number, number][]) {
  return pairs.map(([upToKg, rupees]) => ({ upToKg, ratePaise: rupees * 100 }));
}

export const SEED_RATES: RateTable = {
  currency: "INR",
  margin: { mode: "percent", bps: 2000 }, // 20% of the base rate, globally, unless overridden
  countries: [
    { countryCode: "US", slabs: rs([[0.5, 495], [1, 730], [2, 1180], [5, 2630], [10, 4950], [20, 8600]]) },
    { countryCode: "GB", slabs: rs([[0.5, 460], [1, 670], [2, 1090], [5, 2340], [10, 4380], [20, 7600]]) },
    { countryCode: "AE", slabs: rs([[0.5, 300], [1, 430], [2, 680], [5, 1480], [10, 2740], [20, 4720]]) },
    { countryCode: "SA", slabs: rs([[0.5, 320], [1, 460], [2, 720], [5, 1560], [10, 2880], [20, 4980]]) },
    { countryCode: "SG", slabs: rs([[0.5, 380], [1, 560], [2, 880], [5, 1980], [10, 3660], [20, 6360]]) },
    { countryCode: "AU", slabs: rs([[0.5, 510], [1, 740], [2, 1200], [5, 2700], [10, 5040], [20, 8760]]) },
    { countryCode: "CA", slabs: rs([[0.5, 540], [1, 790], [2, 1260], [5, 2790], [10, 5160], [20, 8940]]) },
    { countryCode: "DE", slabs: rs([[0.5, 480], [1, 690], [2, 1120], [5, 2430], [10, 4500], [20, 7800]]) },
    { countryCode: "FR", slabs: rs([[0.5, 470], [1, 680], [2, 1100], [5, 2400], [10, 4440], [20, 7710]]) },
    { countryCode: "JP", slabs: rs([[0.5, 430], [1, 620], [2, 980], [5, 2180], [10, 4020], [20, 6960]]) }
  ]
};

// A flat 150 INR margin for a high-value lane, overriding the 20% global margin.
SEED_RATES.margin.perCountry = {
  AE: { mode: "flat", amountPaise: 15000 } // 150 INR flat on UAE lane
};

// Approximate, not authoritative: confirm against India Post's published tariff before sign-off.
export const RATE_TABLE_APPROXIMATE = true;
