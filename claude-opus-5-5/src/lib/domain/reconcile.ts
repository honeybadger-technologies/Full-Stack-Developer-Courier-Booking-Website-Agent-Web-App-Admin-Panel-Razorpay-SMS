export type OurPayment = { id: string; razorpay_payment_id: string | null; amount_paise: number; status: string };
export type TheirPayment = { id: string; amount: number; status: string };

export type ReconcileIssue =
  | { kind: "missing_in_db"; razorpayPaymentId: string; amountPaise: number }
  | { kind: "not_captured"; paymentId: string; razorpayPaymentId: string; razorpayStatus: string }
  | { kind: "amount_mismatch"; paymentId: string; razorpayPaymentId: string; oursPaise: number; theirsPaise: number };

const SETTLED = new Set(["captured", "refunded"]);

/** Compares our paid Razorpay records with Razorpay's own list for the same period. */
export function reconcile(ours: OurPayment[], theirs: TheirPayment[]): { matched: number; issues: ReconcileIssue[] } {
  const byRzp = new Map(ours.filter((p) => p.razorpay_payment_id).map((p) => [p.razorpay_payment_id!, p]));
  const issues: ReconcileIssue[] = [];
  let matched = 0;
  for (const t of theirs) {
    const o = byRzp.get(t.id);
    if (!o) {
      if (SETTLED.has(t.status)) issues.push({ kind: "missing_in_db", razorpayPaymentId: t.id, amountPaise: t.amount });
      continue;
    }
    if (o.status === "paid" && !SETTLED.has(t.status)) {
      issues.push({ kind: "not_captured", paymentId: o.id, razorpayPaymentId: t.id, razorpayStatus: t.status });
    } else if (o.amount_paise !== t.amount) {
      issues.push({ kind: "amount_mismatch", paymentId: o.id, razorpayPaymentId: t.id, oursPaise: o.amount_paise, theirsPaise: t.amount });
    } else {
      matched++;
    }
  }
  return { matched, issues };
}
