import { describe, it, expect } from "vitest";
import { reconcile, toDisposition, movementPaise } from "./reconcile";
import { quote } from "../pricing/quote";
import { SEED_RATES } from "../pricing/seed-rates";

// A helper that prices on the seed table so the test reads like the real flow:
// declared 0.3kg US, agent weighs 0.6kg US (a heavier band), and so on.
const q = (kg: number, country = "US") => quote({ countryCode: country, weightKg: kg }, SEED_RATES);

describe("recalc — reconcile", () => {
  it("charges the balance when the parcel is heavier", () => {
    // 0.3kg -> band 0.5 @495*1.2=594 ; 0.6kg -> band 1.0 @730*1.2=876 ; delta 282.00
    const r = reconcile(q(0.3), q(0.6));
    expect(r.kind).toBe("charge");
    if (r.kind !== "charge") throw new Error("narrow");
    expect(r.amountPaise).toBe(87600 - 59400);
    expect(movementPaise(r)).toBe(28200);
    expect(toDisposition(r, false)).toBe("charge");
    expect(toDisposition(r, true)).toBe("charge"); // a charge is a charge regardless of delivery
  });

  it("issues a credit (not yet delivered) when the parcel is lighter", () => {
    const r = reconcile(q(0.6), q(0.3));
    expect(r.kind).toBe("refund_or_credit");
    if (r.kind !== "refund_or_credit") throw new Error("narrow");
    expect(r.amountPaise).toBe(28200);
    expect(toDisposition(r, false)).toBe("credit");
    expect(movementPaise(r)).toBe(-28200);
  });

  it("issues a refund when a lighter parcel is already delivered", () => {
    const r = reconcile(q(0.6), q(0.3));
    expect(toDisposition(r, true)).toBe("refund");
  });

  it("moves no money when the weight lands in the same band", () => {
    const r = reconcile(q(0.3), q(0.3));
    expect(r.kind).toBe("none");
    expect(movementPaise(r)).toBe(0);
    expect(toDisposition(r, false)).toBe("none");
    expect(toDisposition(r, true)).toBe("none");
  });

  it("is a pure, idempotent decision (calling twice is identical)", () => {
    const a = reconcile(q(0.3), q(0.6));
    const b = reconcile(q(0.3), q(0.6));
    expect(a).toEqual(b);
    expect(movementPaise(a)).toBe(movementPaise(b));
  });
});
