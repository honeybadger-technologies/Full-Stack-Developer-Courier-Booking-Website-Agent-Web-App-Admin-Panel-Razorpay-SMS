"use server";
// The balance-payment entry point (the SMS link target). Looks up a pending balance by its id,
// returns what the Razorpay checkout needs (amount + key + a receipt), and — on the gateway's
// success — the webhook settles it. In mock mode there is no live key, so the checkout is
// simulated by the demo script instead.

import "server-only";
import { requireUser } from "../auth/session";
import { serviceClient } from "../db/supabase";
import { razorpayClient } from "../razorpay/adapter";
import { loadConfig } from "../config/env";
import type { Paise } from "../money/money";

export interface BalanceStart {
  orderRef: string;
  amountPaise: Paise;
  keyId: string;
  razorpayOrderId?: string;
}

export async function openBalance(paymentId: string): Promise<BalanceStart> {
  // The customer pays their own balance: RLS-as-customer ensures they can only open a balance on
  // their own order.
  const u = await requireUser();
  const { data: payment, error } = await serviceClient()
    .from("payments")
    .select("id, order_id, amount_paise, status, kind")
    .eq("id", paymentId)
    .maybeSingle();
  if (error) throw error;
  if (!payment) throw new Error("no such balance");

  const p = payment as { order_id: string; amount_paise: Paise; status: string; kind: string };
  if (p.status !== "pending" || p.kind !== "balance") {
    // Already paid, or not a balance: nothing to open. A no-op the UI surfaces as "settled".
    return { orderRef: "", amountPaise: p.amount_paise, keyId: "mock", razorpayOrderId: undefined };
  }

  // The order ref is the receipt the webhook maps the capture back to (so settleCaptured finds the
  // order by ref). Fetch it from the order.
  const { data: ord, error: oerr } = await serviceClient()
    .from("orders")
    .select("ref")
    .eq("id", p.order_id)
    .maybeSingle();
  if (oerr) throw oerr;
  const orderRef = (ord as { ref: string } | null)?.ref ?? "";

  const cfg = loadConfig();
  const rzpOrder = await razorpayClient(cfg).createOrder(p.amount_paise, orderRef);
  return {
    orderRef,
    amountPaise: p.amount_paise,
    keyId: cfg.razorpayKeyId,
    razorpayOrderId: rzpOrder.razorpayOrderId
  };
}
