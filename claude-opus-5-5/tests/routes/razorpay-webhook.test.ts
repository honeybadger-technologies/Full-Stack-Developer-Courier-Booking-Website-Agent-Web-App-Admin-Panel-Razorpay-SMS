import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const markPaid = vi.fn();
const rpc = vi.fn();
let paymentsByColumn: Record<string, { id: string; status: string } | null> = {};
let lookupError: { message: string } | null = null;

vi.mock("@/lib/services/payments", () => ({ markPaid: (...a: unknown[]) => markPaid(...a) }));
vi.mock("@/lib/supabase/admin", () => ({
  db: () => ({
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => ({
      select: () => ({
        eq: (column: string, value: string) => ({
          maybeSingle: async () => ({ data: lookupError ? null : (paymentsByColumn[`${column}=${value}`] ?? null), error: lookupError }),
        }),
      }),
    }),
  }),
}));

process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
const { POST } = await import("@/app/api/webhooks/razorpay/route");

function request(body: object, secret = "whsec") {
  const raw = JSON.stringify(body);
  const sig = createHmac("sha256", secret).update(raw).digest("hex");
  return new NextRequest("http://localhost/api/webhooks/razorpay", {
    method: "POST",
    body: raw,
    headers: { "x-razorpay-signature": sig, "content-type": "application/json" },
  });
}

const captured = {
  event: "payment.captured",
  payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 135700 } } },
};

beforeEach(() => {
  markPaid.mockReset();
  rpc.mockReset();
  paymentsByColumn = {};
  lookupError = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("Razorpay webhook", () => {
  it("rejects a request signed with the wrong secret", async () => {
    const res = await POST(request(captured, "nope"));
    expect(res.status).toBe(401);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it("marks our payment paid with Razorpay's payment id and amount", async () => {
    paymentsByColumn["razorpay_order_id=order_1"] = { id: "our-payment", status: "created" };
    const res = await POST(request(captured));
    expect(res.status).toBe(200);
    expect(markPaid).toHaveBeenCalledWith("our-payment", "pay_1", 135700, null);
  });

  it("acknowledges payments it does not know (e.g. payment-link orders) without acting", async () => {
    const res = await POST(request(captured));
    expect(res.status).toBe(200);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it("settles a balance paid through a payment link", async () => {
    paymentsByColumn["razorpay_payment_link_id=plink_1"] = { id: "balance-payment", status: "created" };
    const res = await POST(request({
      event: "payment_link.paid",
      payload: { payment_link: { entity: { id: "plink_1" } }, payment: { entity: { id: "pay_2", amount: 29500 } } },
    }));
    expect(res.status).toBe(200);
    expect(markPaid).toHaveBeenCalledWith("balance-payment", "pay_2", 29500, null);
  });

  it("completes a refund we reserved, identified by our payment id in its notes", async () => {
    rpc.mockResolvedValue({ error: null });
    const reserved = "11111111-2222-3333-4444-555555555555";
    await POST(request({
      event: "refund.processed",
      payload: { refund: { entity: { id: "rfnd_1", amount: 23600, payment_id: "pay_1", notes: { order_id: "o1", payment_id: reserved } } } },
    }));
    expect(rpc).toHaveBeenCalledWith("complete_refund", { p_payment_id: reserved, p_razorpay_refund_id: "rfnd_1", p_actor: null });
  });

  it("ignores refunds made outside the app", async () => {
    await POST(request({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_2", amount: 1, notes: {} } } } }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("asks Razorpay to retry when the database is unavailable", async () => {
    lookupError = { message: "connection refused" };
    const res = await POST(request(captured));
    expect(res.status).toBe(500);
  });

  it("does not ask for retries that can never succeed", async () => {
    paymentsByColumn["razorpay_order_id=order_1"] = { id: "our-payment", status: "created" };
    markPaid.mockRejectedValue(new Error("mark_payment_paid failed: amount mismatch for payment x"));
    const res = await POST(request(captured));
    expect(res.status).toBe(200);
  });
});
