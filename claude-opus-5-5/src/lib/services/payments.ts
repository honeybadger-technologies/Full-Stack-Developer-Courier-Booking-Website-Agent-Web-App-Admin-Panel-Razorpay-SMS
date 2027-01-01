import "server-only";
import { after } from "next/server";
import { isMockPayments, publicEnv, serverEnv } from "../env";
import {
  createOrder,
  cancelPaymentLink,
  createPaymentLink,
  refundPayment,
  verifyCheckoutSignature,
  type RazorpayCredentials,
} from "../integrations/razorpay";
import { db } from "../supabase/admin";
import type { Order, Payment } from "../db/types";
import { notifyOrder } from "./notify";

export class OrderSettlementError extends Error {}

export const razorpayCreds = (): RazorpayCredentials => ({
  keyId: serverEnv.razorpayKeyId(),
  keySecret: serverEnv.razorpayKeySecret(),
});

export async function getPayment(paymentId: string): Promise<Payment | null> {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return null;
  const { data } = await db().from("payments").select("*").eq("id", paymentId).maybeSingle();
  return (data as Payment | null) ?? null;
}

export async function paymentOrders(paymentId: string): Promise<(Order & { allocated_paise: number })[]> {
  const { data, error } = await db()
    .from("payment_allocations")
    .select("amount_paise, orders(*)")
    .eq("payment_id", paymentId);
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...(r.orders as unknown as Order), allocated_paise: r.amount_paise }));
}

export type CheckoutSession =
  | { mode: "razorpay"; keyId: string; razorpayOrderId: string; amountPaise: number }
  | { mode: "mock"; amountPaise: number };

/** Creates (once) the Razorpay order that Checkout.js pays. */
export async function startCheckout(payment: Payment): Promise<CheckoutSession> {
  if (payment.status !== "created" || payment.method !== "razorpay") {
    throw new Error("This payment is not awaiting online payment");
  }
  if (isMockPayments()) return { mode: "mock", amountPaise: payment.amount_paise };
  const creds = razorpayCreds();
  if (payment.razorpay_order_id) {
    return { mode: "razorpay", keyId: creds.keyId, razorpayOrderId: payment.razorpay_order_id, amountPaise: payment.amount_paise };
  }
  const order = await createOrder(creds, payment.amount_paise, payment.id, { payment_id: payment.id });
  const { data } = await db()
    .from("payments")
    .update({ razorpay_order_id: order.id })
    .eq("id", payment.id)
    .is("razorpay_order_id", null)
    .select("razorpay_order_id")
    .maybeSingle();
  // A concurrent request may have won the race; use whichever order was stored.
  const stored = data?.razorpay_order_id ?? (await getPayment(payment.id))?.razorpay_order_id ?? order.id;
  return { mode: "razorpay", keyId: creds.keyId, razorpayOrderId: stored, amountPaise: payment.amount_paise };
}

/** Marks a payment paid (idempotent) and sends booking confirmations for newly booked orders. */
export async function markPaid(paymentId: string, razorpayPaymentId: string | null, amountPaise: number, actor: string | null) {
  const { data, error } = await db().rpc("mark_payment_paid", {
    p_payment_id: paymentId,
    p_razorpay_payment_id: razorpayPaymentId,
    p_amount_paise: amountPaise,
    p_actor: actor,
  });
  if (error) throw new Error(`mark_payment_paid failed: ${error.message}`);
  const booked = ((data ?? []) as (string | { mark_payment_paid: string })[]).map((r) =>
    typeof r === "string" ? r : r.mark_payment_paid,
  );
  if (booked.length) after(() => Promise.all(booked.map((id) => notifyOrder(id, "booked"))));
  return booked;
}

export async function confirmCheckout(
  payment: Payment,
  r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
): Promise<void> {
  if (!payment.razorpay_order_id || payment.razorpay_order_id !== r.razorpay_order_id) {
    throw new Error("Payment does not match this checkout");
  }
  if (!verifyCheckoutSignature(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature, serverEnv.razorpayKeySecret())) {
    throw new Error("Payment signature is invalid");
  }
  await markPaid(payment.id, r.razorpay_payment_id, payment.amount_paise, payment.customer_id);
}

/** A link the customer can pay without signing in; falls back to the in-account checkout page. */
export async function createBalanceLink(order: Order, paymentId: string, amountPaise: number): Promise<string> {
  const fallback = `${publicEnv.siteUrl()}/checkout/${paymentId}`;
  if (isMockPayments()) return fallback;
  try {
    const link = await createPaymentLink(razorpayCreds(), {
      amountPaise,
      description: `Balance for parcel ${order.code} (actual weight ${order.actual_weight_g} g)`,
      referenceId: paymentId.replace(/-/g, "").slice(0, 40),
      customer: { name: order.sender_name, contact: order.sender_phone, email: order.sender_email || undefined },
      callbackUrl: `${publicEnv.siteUrl()}/track/${order.code}`,
      notes: { payment_id: paymentId, order_code: order.code },
    });
    await db()
      .from("payments")
      .update({ razorpay_payment_link_id: link.id, payment_link_url: link.short_url })
      .eq("id", paymentId);
    return link.short_url;
  } catch (e) {
    console.error("payment link creation failed", { paymentId, error: e instanceof Error ? e.message : "unknown" });
    return fallback;
  }
}

/** Returns an overpayment as a Razorpay refund (when possible and asked for) or as account credit. */
export async function returnOverpayment(
  orderId: string,
  amountPaise: number,
  policy: "credit" | "refund",
  actor: string,
): Promise<"refund" | "credit"> {
  if (policy === "refund" && !isMockPayments()) {
    const { data: rows } = await db()
      .from("payment_allocations")
      .select("amount_paise, payments!inner(id, razorpay_payment_id, status, method, kind)")
      .eq("order_id", orderId)
      .eq("payments.status", "paid")
      .eq("payments.method", "razorpay")
      .neq("payments.kind", "refund");
    const source = (rows ?? [])
      .map((r) => ({ allocated: r.amount_paise, ...(r.payments as unknown as { id: string; razorpay_payment_id: string | null }) }))
      .find((p) => p.razorpay_payment_id && p.allocated >= amountPaise);
    if (source?.razorpay_payment_id) {
      // Reserve first: the database refuses a second refund that would exceed the overpayment.
      const { data: reserved, error: reserveError } = await db().rpc("reserve_refund", {
        p_order_id: orderId,
        p_amount_paise: amountPaise,
        p_refund_of: source.id,
        p_actor: actor,
      });
      if (reserveError || !reserved) throw new OrderSettlementError("This overpayment is already being settled");
      const reservedId = reserved as string;
      let refundId: string | null = null;
      try {
        refundId = (
          await refundPayment(razorpayCreds(), source.razorpay_payment_id, amountPaise, { order_id: orderId, payment_id: reservedId })
        ).id;
      } catch (e) {
        console.error("refund failed, issuing credit instead", { orderId, error: e instanceof Error ? e.message : "unknown" });
        await db().rpc("release_refund", { p_payment_id: reservedId });
      }
      if (refundId) {
        // The money has left. If recording fails, the refund.processed webhook completes it.
        const { error } = await db().rpc("complete_refund", { p_payment_id: reservedId, p_razorpay_refund_id: refundId, p_actor: actor });
        if (error) console.error("refund issued but not yet recorded", { orderId, refundId, code: error.code });
        return "refund";
      }
    }
  }
  const { error } = await db().rpc("issue_credit", { p_order_id: orderId, p_amount_paise: amountPaise, p_actor: actor });
  if (error) throw new Error(`issue_credit failed: ${error.message}`);
  return "credit";
}

/** Best effort: stop superseded Razorpay payment links from being paid. Late payments are still recorded. */
export async function cancelSupersededLinks(orderId: string): Promise<void> {
  if (isMockPayments()) return;
  const { data } = await db()
    .from("payment_allocations")
    .select("payments!inner(id, status, razorpay_payment_link_id)")
    .eq("order_id", orderId)
    .eq("payments.status", "cancelled")
    .not("payments.razorpay_payment_link_id", "is", null);
  for (const row of data ?? []) {
    const p = row.payments as unknown as { id: string; razorpay_payment_link_id: string };
    try {
      await cancelPaymentLink(razorpayCreds(), p.razorpay_payment_link_id);
    } catch {
      // Already cancelled, expired or paid: nothing more to do.
    }
  }
}
