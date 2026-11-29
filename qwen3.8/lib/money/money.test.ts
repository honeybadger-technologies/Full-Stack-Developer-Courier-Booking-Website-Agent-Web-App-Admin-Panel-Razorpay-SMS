import { describe, it, expect } from "vitest";
import {
  fromRupees,
  toRupees,
  add,
  sub,
  times,
  applyBps,
  cmp,
  isPositive,
  fmt,
  type Paise
} from "./money";

describe("money", () => {
  it("converts rupees to paise and back, rounding float error at the boundary", () => {
    expect(fromRupees(12.34)).toBe(1234);
    expect(fromRupees(0.1 + 0.2)).toBe(30); // 0.30 not 0.30000000000000004
    expect(toRupees(1234)).toBe(12.34);
    expect(toRupees(1235)).toBe(12.35);
  });

  it("adds and subtracts exact integer paise", () => {
    expect(add(100, 250)).toBe(350);
    expect(sub(350, 250)).toBe(100);
  });

  it("scales by an integer count and rejects non-integer or negative counts", () => {
    expect(times(500, 3)).toBe(1500);
    expect(times(500, 0)).toBe(0);
    expect(() => times(500, 1.5)).toThrow();
    expect(() => times(500, -1)).toThrow();
  });

  it("applies basis points rounded to the nearest paisa", () => {
    expect(applyBps(10_000, 1800)).toBe(1800); // 18% of 100.00
    expect(applyBps(1001, 5000)).toBe(501); // 50% of 10.01 = 500.5, rounds half up to 501
    expect(applyBps(10_000, 0)).toBe(0);
    expect(() => applyBps(100, 10001)).toThrow();
    expect(() => applyBps(100, -1)).toThrow();
  });

  it("compares and tests positivity on paise", () => {
    expect(cmp(5, 6)).toBe(-1);
    expect(cmp(6, 6)).toBe(0);
    expect(cmp(7, 6)).toBe(1);
    expect(isPositive(0)).toBe(false);
    expect(isPositive(1)).toBe(true);
    expect(isPositive(-1)).toBe(false);
  });

  it("formats in Indian rupee grouping", () => {
    expect(fmt(123456)).toBe("₹1,234.56");
    expect(fmt(0)).toBe("₹0.00");
    expect(fmt(100)).toBe("₹1.00");
  });
});

// A regression guard: floating point must never leak across the paise boundary.
// This asserts the boundary contract, not a crash — it would also pass on old code
// that happened to round, so it is labelled as a guard.
describe("money boundary guard", () => {
  it("paise stay integers through repeated add/sub", () => {
    // Four additions of 0.10 rupee = 0.40 rupee. Float math (0.1*4) drifts; integer paise does not.
    let p: Paise = 0;
    for (let i = 0; i < 4; i++) p = add(p, fromRupees(0.1));
    expect(Number.isInteger(p)).toBe(true);
    expect(p).toBe(fromRupees(0.4));
  });
});
