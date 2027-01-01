import "server-only";
import { reconcile, type ReconcileIssue } from "../domain/reconcile";
import { fetchOrderPayments, fetchPaymentLink, fetchPayments, type RazorpayPayment } from "../integrations/razorpay";
import { db } from "../supabase/admin";
import type { Payment } from "../db/types";
import { markPaid, razorpayCreds } from "./payments";

/** Confirms online payments whose webhook never arrived, by asking Razorpay directly. */
export async function recoverPendingPayments(sinceDays = 3): Promise<{ checked: number; recovered: number; errors: number }> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const { data } = await db()
    .from("payments")
    .select("*")
    .eq("status", "created")
    .eq("method", "razorpay")
    .gte("created_at", since)
    .or("razorpay_order_id.not.is.null,razorpay_payment_link_id.not.is.null")
    .limit(100);
  const creds = razorpayCreds();
  let recovered = 0;
  let errors = 0;
  const pending = (data ?? []) as Payment[];
  for (const p of pending) {
    try {
      let captured: { id: string; amount: number } | undefined;
      if (p.razorpay_order_id) {
        captured = (await fetchOrderPayments(creds, p.razorpay_order_id)).items.find((i) => i.status === "captured");
      }
      if (!captured && p.razorpay_payment_link_id) {
        const link = await fetchPaymentLink(creds, p.razorpay_payment_link_id);
        const paid = link.payments?.find((i) => i.status === "captured");
        if (paid) captured = { id: paid.payment_id, amount: paid.amount };
      }
      if (captured && captured.amount === p.amount_paise) {
        await markPaid(p.id, captured.id, captured.amount, null);
        recovered++;
      }
    } catch (e) {
      errors++;
      console.error("recover payment failed", { paymentId: p.id, error: e instanceof Error ? e.message : "unknown" });
    }
  }
  return { checked: pending.length, recovered, errors };
}

export type ReconcileReport = { from: string; to: string; razorpayCount: number; matched: number; issues: ReconcileIssue[] };

/** Razorpay's payment list for a period, compared with what we recorded as paid. */
export async function reconcilePeriod(from: Date, to: Date): Promise<ReconcileReport> {
  const creds = razorpayCreds();
  const theirs: RazorpayPayment[] = [];
  const fromUnix = Math.floor(from.getTime() / 1000);
  const toUnix = Math.floor(to.getTime() / 1000);
  // ponytail: capped at 2,000 payments per run; page by day if volume grows past that.
  for (let skip = 0; skip < 2000; skip += 100) {
    const page = await fetchPayments(creds, fromUnix, toUnix, skip);
    theirs.push(...page.items);
    if (page.items.length < 100) break;
  }
  const ids = theirs.map((t) => t.id);
  const [{ data: byId }, { data: inPeriod }] = await Promise.all([
    ids.length
      ? db().from("payments").select("id, razorpay_payment_id, amount_paise, status").in("razorpay_payment_id", ids)
      : Promise.resolve({ data: [] }),
    db()
      .from("payments")
      .select("id, razorpay_payment_id, amount_paise, status")
      .eq("method", "razorpay")
      .eq("status", "paid")
      .gte("paid_at", from.toISOString())
      .lte("paid_at", to.toISOString()),
  ]);
  const ours = new Map([...(byId ?? []), ...(inPeriod ?? [])].map((p) => [p.id as string, p]));
  const result = reconcile([...ours.values()] as Parameters<typeof reconcile>[0], theirs);

  // Paid with us but absent from Razorpay's list for the period: worth a look (mock or manual edits).
  const theirIds = new Set(ids);
  for (const p of inPeriod ?? []) {
    if (p.razorpay_payment_id && !theirIds.has(p.razorpay_payment_id) && !String(p.razorpay_payment_id).startsWith("mock_")) {
      result.issues.push({ kind: "not_captured", paymentId: p.id, razorpayPaymentId: p.razorpay_payment_id, razorpayStatus: "not found in period" });
    }
  }
  return { from: from.toISOString(), to: to.toISOString(), razorpayCount: theirs.length, ...result };
}
