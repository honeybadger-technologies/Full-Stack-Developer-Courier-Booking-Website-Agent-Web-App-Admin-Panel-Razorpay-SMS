import { describe, it, expect } from "vitest";
import { quote, totalPrice, PricingError } from "./quote";
import { validateRateTable, findSlab, resolveMargin } from "./rates";
import { SEED_RATES } from "./seed-rates";
import type { RateTable } from "./rates";

describe("pricing — quote", () => {
  it("prices a 0.3kg parcel to the US at base + 20% margin", () => {
    const q = quote({ countryCode: "US", weightKg: 0.3 }, SEED_RATES);
    expect(q.slab.upToKg).toBe(0.5); // falls in the first US band
    expect(q.basePaise).toBe(49500); // ₹495
    expect(q.marginPaise).toBe(9900); // 20% of 495.00
    expect(q.totalPaise).toBe(59400); // ₹594.00
    expect(q.currency).toBe("INR");
  });

  it("picks the smallest band the weight fits into", () => {
    // 0.6kg is not in [0,0.5]; it is the first band that fits: [0.5,1.0] @ ₹730
    expect(quote({ countryCode: "US", weightKg: 0.6 }, SEED_RATES).basePaise).toBe(73000);
  });

  it("applies a per-country flat margin over the global percent", () => {
    const q = quote({ countryCode: "AE", weightKg: 0.5 }, SEED_RATES);
    expect(q.basePaise).toBe(30000); // ₹300
    expect(q.marginPaise).toBe(15000); // flat ₹150, not 20%
    expect(q.totalPaise).toBe(45000);
  });

  it("throws a structured error for an unknown country", () => {
    expect(() => quote({ countryCode: "ZZ", weightKg: 1 }, SEED_RATES)).toThrow(PricingError);
    try {
      quote({ countryCode: "ZZ", weightKg: 1 }, SEED_RATES);
    } catch (e) {
      expect((e as PricingError).code).toBe("NO_COUNTRY");
    }
  });

  it("throws WEIGHT_EXCEEDS_MAX beyond the largest slab", () => {
    expect(() => quote({ countryCode: "US", weightKg: 25 }, SEED_RATES)).toThrow();
    try {
      quote({ countryCode: "US", weightKg: 25 }, SEED_RATES);
    } catch (e) {
      expect((e as PricingError).code).toBe("WEIGHT_EXCEEDS_MAX");
    }
  });

  it("rejects a non-positive weight", () => {
    expect(() => quote({ countryCode: "US", weightKg: 0 }, SEED_RATES)).toThrow(PricingError);
    expect(() => quote({ countryCode: "US", weightKg: -1 }, SEED_RATES)).toThrow(PricingError);
  });
});

describe("pricing — validation", () => {
  it("accepts the seed table", () => {
    expect(() => validateRateTable(SEED_RATES)).not.toThrow();
  });

  it("rejects an unsorted slab list", () => {
    const bad: RateTable = {
      currency: "INR",
      margin: { mode: "flat", amountPaise: 0 },
      countries: [{ countryCode: "XX", slabs: [{ upToKg: 2, ratePaise: 100 }, { upToKg: 1, ratePaise: 50 }] }]
    };
    expect(() => validateRateTable(bad)).toThrow();
  });

  it("rejects a duplicate country", () => {
    const bad: RateTable = {
      currency: "INR",
      margin: { mode: "flat", amountPaise: 0 },
      countries: [
        { countryCode: "XX", slabs: [{ upToKg: 1, ratePaise: 50 }] },
        { countryCode: "XX", slabs: [{ upToKg: 1, ratePaise: 60 }] }
      ]
    };
    expect(() => validateRateTable(bad)).toThrow();
  });
});

describe("pricing — helpers", () => {
  it("findSlab returns undefined for a zero or negative weight", () => {
    const us = SEED_RATES.countries[0]!;
    expect(findSlab(us, 0)).toBeUndefined();
    expect(findSlab(us, -1)).toBeUndefined();
  });

  it("resolveMargin prefers a per-country override", () => {
    expect(resolveMargin(SEED_RATES, "AE")).toMatchObject({ mode: "flat", amountPaise: 15000 });
    expect(resolveMargin(SEED_RATES, "US")).toMatchObject({ mode: "percent", bps: 2000 });
  });

  it("totalPrice is the same value the full quote reports", () => {
    expect(totalPrice({ countryCode: "GB", weightKg: 1 }, SEED_RATES)).toBe(
      quote({ countryCode: "GB", weightKg: 1 }, SEED_RATES).totalPaise
    );
  });
});
