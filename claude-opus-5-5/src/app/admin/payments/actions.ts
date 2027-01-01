"use server";
import { assertRole } from "@/lib/auth";
import { isMockPayments } from "@/lib/env";
import { reconcilePeriod, recoverPendingPayments, type ReconcileReport } from "@/lib/services/reconciliation";

export type ReconcileState = { error?: string; report?: ReconcileReport; recovered?: { checked: number; recovered: number; errors: number } };

export async function runReconciliation(_: ReconcileState, form: FormData): Promise<ReconcileState> {
  await assertRole("admin");
  if (isMockPayments()) return { error: "Reconciliation needs Razorpay keys (PAYMENTS_MODE=mock is on)." };
  const from = new Date(`${form.get("from")}T00:00:00+05:30`);
  const to = new Date(`${form.get("to")}T23:59:59+05:30`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return { error: "Choose a valid date range" };
  if (to.getTime() - from.getTime() > 31 * 86_400_000) return { error: "Reconcile at most 31 days at a time" };
  try {
    const recovered = await recoverPendingPayments(Math.ceil((Date.now() - from.getTime()) / 86_400_000));
    const report = await reconcilePeriod(from, to);
    return { report, recovered };
  } catch (e) {
    console.error("reconciliation failed", { error: e instanceof Error ? e.message : "unknown" });
    return { error: "Could not reach Razorpay. Check the API keys and try again." };
  }
}
