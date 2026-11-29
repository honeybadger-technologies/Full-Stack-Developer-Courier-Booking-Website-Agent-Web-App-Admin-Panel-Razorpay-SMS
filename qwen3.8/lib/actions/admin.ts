"use server";
// The admin flow: record India Post tracking numbers (→ shipped), advance to delivered, record
// bank/cash payments, edit the rate table + margin, and reconcile the ledger against the gateway.
// Every operation runs as the service role (an admin legitimately acts across all data).

import "server-only";
import { requireRole } from "../auth/session";
import { makeServiceAdmin } from "../app/service";
import { sendEvents } from "../app/notify";
import { serviceClient } from "../db/supabase";
import { loadConfig } from "../config/env";
import { razorpayClient } from "../razorpay/adapter";
import { reconcile, type RecordedPayment } from "../razorpay/reconcile";
import type { Paise } from "../money/money";

// Record the India Post tracking number and mark the order shipped; the customer gets a tracking
// link on both channels.
export async function shipOrder(orderRef: string, indiaPostTrackingNumber: string) {
  await requireRole("admin");
  const svc = await makeServiceAdmin();
  const events = await svc.ship(orderRef, indiaPostTrackingNumber);
  await sendEvents(events, svc.sent);
}

// Advance a shipped parcel to delivered; the customer is notified.
export async function deliverOrder(orderRef: string) {
  await requireRole("admin");
  const svc = await makeServiceAdmin();
  const events = await svc.deliver(orderRef);
  await sendEvents(events, svc.sent);
}

// Record a manual (bank/cash) payment; these reconcile against a bank statement, not the gateway.
export async function recordManualPayment(orderRef: string, source: "bank" | "cash", amountPaise: Paise) {
  await requireRole("admin");
  const svc = await makeServiceAdmin();
  return svc.recordManualPayment(orderRef, source, amountPaise);
}

// ---- Rate table + margin --------------------------------------------------------------

export async function setRateSlab(countryCode: string, upToKg: number, ratePaise: Paise) {
  await requireRole("admin");
  const { error } = await serviceClient()
    .from("rate_slabs")
    .upsert(
      { country_code: countryCode, up_to_kg: upToKg, rate_paise: ratePaise },
      { onConflict: "country_code,up_to_kg" }
    );
  if (error) throw error;
}

export async function setMargin(input: { mode: "flat" | "percent"; amountPaise?: Paise; bps?: number }) {
  await requireRole("admin");
  const { error } = await serviceClient()
    .from("rate_config")
    .upsert(
      { id: 1, margin_mode: input.mode, amount_paise: input.amountPaise ?? null, bps: input.bps ?? null },
      { onConflict: "id" }
    );
  if (error) throw error;
}

// ---- Reconciliation (AC4): the ledger vs the gateway -----------------------------------

// Pull the gateway's captured payments and compare against our paid online payments. Returns the
// discrepancies an admin must act on (a missed webhook, a mismatch, an unrecorded capture). Bank/
// cash are excluded — they reconcile against a statement, not the gateway.
export async function runReconcile() {
  await requireRole("admin");
  const client = serviceClient();

  // Our paid online payments, with the gateway id the webhook recorded.
  const { data: ledger, error: lerr } = await client
    .from("payments")
    .select("order_id, amount_paise, status, gateway_payment_id, source")
    .eq("source", "online");
  if (lerr) throw lerr;
  const recorded: RecordedPayment[] = (ledger as unknown[]).map((r) => {
    const row = r as {
      order_id: string;
      amount_paise: Paise;
      status: "pending" | "paid" | "refunded";
      gateway_payment_id: string | null;
      source: "online" | "bank" | "cash" | "balance";
    };
    return {
      orderId: row.order_id,
      amountPaise: row.amount_paise,
      status: row.status,
      source: row.source,
      gatewayPaymentId: row.gateway_payment_id ?? undefined
    };
  });

  // The gateway's captures. In mock mode this is the in-memory MockRazorpay; in live mode the SDK.
  const gateway = await fetchGatewayCaptures();
  return reconcile(recorded, gateway);
}

async function fetchGatewayCaptures() {
  // The mock returns its settled payments for a demo; the live client lists recent gateway
  // payments. Both satisfy `listCaptures`, so the reconciliation reads one shape either way.
  const client = razorpayClient(loadConfig());
  return (await client.listCaptures?.()) ?? [];
}
