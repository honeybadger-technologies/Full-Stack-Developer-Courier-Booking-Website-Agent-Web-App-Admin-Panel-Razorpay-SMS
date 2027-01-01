import { describe, expect, it } from "vitest";
import { reconcile } from "./reconcile";

const ours = (id: string, rzp: string | null, amount: number, status = "paid") => ({
  id,
  razorpay_payment_id: rzp,
  amount_paise: amount,
  status,
});
const theirs = (id: string, amount: number, status = "captured") => ({ id, amount, status });

describe("reconcile", () => {
  it("matches captured Razorpay payments to paid records", () => {
    const r = reconcile([ours("a", "pay_1", 100)], [theirs("pay_1", 100)]);
    expect(r.matched).toBe(1);
    expect(r.issues).toEqual([]);
  });

  it("flags money Razorpay captured that we never recorded", () => {
    const r = reconcile([], [theirs("pay_9", 500)]);
    expect(r.issues).toEqual([{ kind: "missing_in_db", razorpayPaymentId: "pay_9", amountPaise: 500 }]);
  });

  it("flags a record marked paid that Razorpay did not capture", () => {
    const r = reconcile([ours("a", "pay_1", 100)], [theirs("pay_1", 100, "failed")]);
    expect(r.issues).toEqual([{ kind: "not_captured", paymentId: "a", razorpayPaymentId: "pay_1", razorpayStatus: "failed" }]);
  });

  it("flags amount differences", () => {
    const r = reconcile([ours("a", "pay_1", 100)], [theirs("pay_1", 90)]);
    expect(r.issues).toEqual([{ kind: "amount_mismatch", paymentId: "a", razorpayPaymentId: "pay_1", oursPaise: 100, theirsPaise: 90 }]);
  });

  it("ignores failed attempts we never recorded and refunded payments we did", () => {
    const r = reconcile([ours("a", "pay_1", 100)], [theirs("pay_1", 100, "refunded"), theirs("pay_2", 100, "failed")]);
    expect(r.issues).toEqual([]);
    expect(r.matched).toBe(1);
  });
});
