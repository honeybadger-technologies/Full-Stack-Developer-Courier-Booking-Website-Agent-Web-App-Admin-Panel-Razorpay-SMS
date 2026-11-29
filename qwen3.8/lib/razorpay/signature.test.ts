import { describe, it, expect } from "vitest";
import { sign, verifySignature } from "./signature";
import { handleWebhook, MockRazorpay } from "./client";
import { reconcile, type RecordedPayment, type GatewayPayment } from "./reconcile";

describe("razorpay — signature", () => {
  it("verifies a correct signature over the raw body", () => {
    const secret = "whsec_test";
    const body = JSON.stringify({ event: "payment.captured", payment_id: "pay_1", amount: 59400 });
    expect(verifySignature(body, sign(body, secret), secret)).toBe(true);
  });

  it("rejects a wrong secret (a forged webhook)", () => {
    const body = '{"event":"payment.captured"}';
    expect(verifySignature(body, sign(body, "right"), "wrong")).toBe(false);
  });

  it("rejects a body that was tampered with after signing", () => {
    const body = '{"amount":59400}';
    const sig = sign(body, "s");
    expect(verifySignature('{"amount":1}', sig, "s")).toBe(false);
  });

  it("rejects an empty signature", () => {
    expect(verifySignature("x", "", "s")).toBe(false);
  });
});

describe("razorpay — webhook handler", () => {
  it("dispatches a verified event to the handler", () => {
    const secret = "s";
    const body = JSON.stringify({ event: "payment.captured", payment_id: "pay_1", amount: 500, order_id: "o1" });
    let seen: any = null;
    const ok = handleWebhook(body, sign(body, secret), secret, (e) => {
      seen = e;
    });
    expect(ok).toBe(true);
    expect(seen).toMatchObject({ event: "payment.captured", paymentId: "pay_1", amountPaise: 500, orderId: "o1" });
  });

  it("drops an unverified event and returns false", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const ok = handleWebhook(body, "deadbeef", "s", () => {
      throw new Error("should not run");
    });
    expect(ok).toBe(false);
  });
});

describe("razorpay — MockRazorpay", () => {
  it("creates an order and settles it as a captured payment", async () => {
    const rzp = new MockRazorpay();
    const order = await rzp.createOrder(59400, "receipt-1");
    const g = await rzp.settle(order.razorpayOrderId);
    expect(g.status).toBe("captured");
    expect(g.amountPaise).toBe(59400);
    expect(await rzp.fetchPayment(g.paymentId)).toMatchObject(g);
  });
});

describe("razorpay — reconciliation", () => {
  const gateway: GatewayPayment[] = [
    { paymentId: "pay_ok", amountPaise: 59400, status: "captured" },
    { paymentId: "pay_stranger", amountPaise: 100000, status: "captured" }
  ];

  it("flags a paid order the gateway does not have", () => {
    const recorded: RecordedPayment[] = [
      { orderId: "o-missing", amountPaise: 500, status: "paid", gatewayPaymentId: "nope", source: "online" }
    ];
    const d = reconcile(recorded, gateway);
    expect(d.some((x) => x.kind === "unconfirmed" && x.orderId === "o-missing")).toBe(true);
  });

  it("flags an amount mismatch", () => {
    const recorded: RecordedPayment[] = [
      { orderId: "o-x", amountPaise: 60000, status: "paid", gatewayPaymentId: "pay_ok", source: "online" }
    ];
    const d = reconcile(recorded, gateway);
    expect(d.some((x) => x.kind === "amount_mismatch" && x.orderId === "o-x")).toBe(true);
  });

  it("flags a gateway capture we never recorded", () => {
    const d = reconcile([], gateway);
    expect(d.some((x) => x.kind === "unrecorded" && x.gatewayPaymentId === "pay_stranger")).toBe(true);
  });

  it("flags a pending order already captured at the gateway (missed webhook)", () => {
    const recorded: RecordedPayment[] = [
      { orderId: "o-pending", amountPaise: 59400, status: "pending", gatewayPaymentId: "pay_ok", source: "online" }
    ];
    const d = reconcile(recorded, gateway);
    expect(d.some((x) => x.kind === "pending_at_gateway" && x.orderId === "o-pending")).toBe(true);
  });

  it("skips bank/cash from the gateway reconciliation", () => {
    const recorded: RecordedPayment[] = [
      { orderId: "o-cash", amountPaise: 999, status: "paid", source: "cash" },
      { orderId: "o-bank", amountPaise: 999, status: "paid", source: "bank" }
    ];
    // The gateway may still legitimately flag unrecorded captures, but none of our
    // discrepancies may ever reference a bank/cash order — those reconcile against a statement.
    const d = reconcile(recorded, gateway);
    expect(d.every((x) => x.orderId !== "o-cash" && x.orderId !== "o-bank")).toBe(true);
  });
});
