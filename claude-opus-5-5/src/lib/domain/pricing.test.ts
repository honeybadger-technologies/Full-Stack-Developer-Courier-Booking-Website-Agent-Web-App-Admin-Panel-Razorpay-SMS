import { describe, expect, it } from "vitest";
import { computePrice, findSlab, quoteServices, reweighOutcome } from "./pricing";

const settings = { margin_flat_paise: 15000, margin_percent_bps: 0, gst_rate_bps: 1800 };

describe("findSlab", () => {
  const slabs = [
    { max_weight_g: 500, price_paise: 100 },
    { max_weight_g: 1000, price_paise: 200 },
    { max_weight_g: 1500, price_paise: 300 },
  ];

  it("picks the smallest slab that fits the weight", () => {
    expect(findSlab(slabs, 1)?.price_paise).toBe(100);
    expect(findSlab(slabs, 500)?.price_paise).toBe(100);
    expect(findSlab(slabs, 501)?.price_paise).toBe(200);
    expect(findSlab(slabs, 1500)?.price_paise).toBe(300);
  });

  it("returns null above the heaviest slab or for empty tables", () => {
    expect(findSlab(slabs, 1501)).toBeNull();
    expect(findSlab([], 100)).toBeNull();
  });

  it("does not depend on the input order", () => {
    expect(findSlab([...slabs].reverse(), 700)?.price_paise).toBe(200);
  });

  it("rejects non-positive or fractional weights", () => {
    expect(() => findSlab(slabs, 0)).toThrow();
    expect(() => findSlab(slabs, 10.5)).toThrow();
  });
});

describe("computePrice", () => {
  it("adds the flat margin and GST on top of the carrier rate", () => {
    expect(computePrice(100000, settings)).toEqual({
      base_rate_paise: 100000,
      margin_paise: 15000,
      gst_paise: 20700,
      total_paise: 135700,
    });
  });

  it("adds a percentage margin when configured, rounded to the paisa", () => {
    const p = computePrice(33333, { margin_flat_paise: 1000, margin_percent_bps: 1000, gst_rate_bps: 0 });
    expect(p.margin_paise).toBe(1000 + 3333);
    expect(p.gst_paise).toBe(0);
    expect(p.total_paise).toBe(33333 + 4333);
  });

  it("totals always equal the sum of their parts", () => {
    for (const base of [1, 99, 12345, 987654]) {
      const p = computePrice(base, { margin_flat_paise: 777, margin_percent_bps: 1250, gst_rate_bps: 1800 });
      expect(p.total_paise).toBe(p.base_rate_paise + p.margin_paise + p.gst_paise);
    }
  });
});

describe("quoteServices", () => {
  const services = [
    { code: "express", name: "Express", description: "", transit_days: "", sort: 1 },
    { code: "economy", name: "Economy", description: "", transit_days: "", sort: 3 },
    { code: "standard", name: "Standard", description: "", transit_days: "", sort: 2 },
  ];
  const rates = [
    { service_code: "express", max_weight_g: 500, price_paise: 100000 },
    { service_code: "express", max_weight_g: 1000, price_paise: 125000 },
    { service_code: "economy", max_weight_g: 250, price_paise: 40000 },
    { service_code: "standard", max_weight_g: 2000, price_paise: 90000 },
  ];

  it("prices every service that can carry the weight, in display order", () => {
    const q = quoteServices(services, rates, 800, settings);
    expect(q.map((s) => s.service.code)).toEqual(["express", "standard"]);
    expect(q[0].price.base_rate_paise).toBe(125000);
  });

  it("returns nothing when no service carries the weight", () => {
    expect(quoteServices(services, rates, 5000, settings)).toEqual([]);
  });
});

describe("reweighOutcome", () => {
  it("asks for a balance when the customer underpaid", () => {
    expect(reweighOutcome(29500)).toEqual({ kind: "collect", amount_paise: 29500 });
  });
  it("returns money when the customer overpaid", () => {
    expect(reweighOutcome(-23600)).toEqual({ kind: "return", amount_paise: 23600 });
  });
  it("does nothing when settled", () => {
    expect(reweighOutcome(0)).toEqual({ kind: "settled", amount_paise: 0 });
  });
});
