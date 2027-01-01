"use server";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { isMockPayments } from "@/lib/env";
import { confirmCheckout, getPayment, markPaid, startCheckout, type CheckoutSession } from "@/lib/services/payments";

async function ownPayment(paymentId: string) {
  const customer = await assertRole("customer");
  const payment = await getPayment(paymentId);
  if (!payment || payment.customer_id !== customer.id) throw new Error("Payment not found");
  return payment;
}

export async function startCheckoutAction(paymentId: string): Promise<CheckoutSession | { error: string }> {
  try {
    return await startCheckout(await ownPayment(paymentId));
  } catch (e) {
    console.error("startCheckout failed", { paymentId, error: e instanceof Error ? e.message : "unknown" });
    return { error: "Could not start the payment. Please try again." };
  }
}

const razorpayResponse = z.object({
  razorpay_order_id: z.string().min(1).max(64),
  razorpay_payment_id: z.string().min(1).max(64),
  razorpay_signature: z.string().min(1).max(256),
});

export async function confirmCheckoutAction(paymentId: string, response: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = razorpayResponse.safeParse(response);
  if (!parsed.success) return { ok: false, error: "Invalid payment response" };
  try {
    await confirmCheckout(await ownPayment(paymentId), parsed.data);
    return { ok: true };
  } catch (e) {
    console.error("confirmCheckout failed", { paymentId, error: e instanceof Error ? e.message : "unknown" });
    return { ok: false, error: "We could not verify the payment. If money was deducted it will be confirmed automatically within a few minutes." };
  }
}

/** Local demos only: isMockPayments() refuses to run on a production deployment. */
export async function confirmMockPaymentAction(paymentId: string): Promise<{ ok: boolean }> {
  if (!isMockPayments()) return { ok: false };
  const payment = await ownPayment(paymentId);
  if (payment.status !== "created") return { ok: false };
  await markPaid(payment.id, `mock_${payment.id.slice(0, 8)}`, payment.amount_paise, payment.customer_id);
  return { ok: true };
}
