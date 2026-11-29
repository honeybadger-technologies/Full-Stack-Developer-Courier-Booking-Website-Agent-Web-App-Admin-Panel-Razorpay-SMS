// Payment reconciliation. "Razorpay payments are live and reconciled in admin" is an
// acceptance criterion, so this is the audit: compare what WE recorded as settled against what
// the gateway actually settled, and surface the differences for a human to resolve. It is a
// pure comparison — it never mutates — so the 03:00 report is a diff, not a write.

export interface RecordedPayment {
  orderId: string;
  amountPaise: number;
  // "paid" = we believe it is settled; "pending" = we are waiting on the webhook; "refunded".
  status: "paid" | "pending" | "refunded";
  gatewayPaymentId?: string; // the Razorpay payment id, when known
  source: "online" | "balance" | "bank" | "cash";
}

// What the gateway reports. Only the fields reconciliation needs.
export interface GatewayPayment {
  paymentId: string;
  amountPaise: number;
  status: "captured" | "authorized" | "failed" | "refunded" | "reversed";
}

export type DiscrepancyKind =
  | "unconfirmed" // we marked it paid but the gateway does not show a captured payment
  | "amount_mismatch" // amounts disagree
  | "unrecorded" // the gateway shows a captured payment we never recorded
  | "pending_at_gateway" // the gateway has it captured but we are still "pending"

export interface Discrepancy {
  kind: DiscrepancyKind;
  orderId?: string;
  gatewayPaymentId?: string;
  detail: string;
}

// Compare the two sides. Manual sources (bank/cash) are not on the gateway, so they are
// skipped here — they reconcile against a bank statement, a different report.
export function reconcile(
  recorded: RecordedPayment[],
  gateway: GatewayPayment[]
): Discrepancy[] {
  const out: Discrepancy[] = [];
  const gatewayById = new Map(gateway.map((g) => [g.paymentId, g]));

  for (const p of recorded) {
    if (p.source !== "online") continue; // bank/cash reconcile elsewhere
    if (!p.gatewayPaymentId) {
      if (p.status === "paid") {
        out.push({ kind: "unconfirmed", orderId: p.orderId, detail: "marked paid with no gateway id" });
      }
      continue;
    }
    const g = gatewayById.get(p.gatewayPaymentId);
    if (!g) {
      if (p.status === "paid") out.push({ kind: "unconfirmed", orderId: p.orderId, gatewayPaymentId: p.gatewayPaymentId, detail: "gateway has no such payment" });
      continue;
    }
    if (g.status !== "captured") {
      out.push({ kind: "unconfirmed", orderId: p.orderId, gatewayPaymentId: g.paymentId, detail: `gateway status ${g.status}` });
    }
    if (g.amountPaise !== p.amountPaise) {
      out.push({ kind: "amount_mismatch", orderId: p.orderId, gatewayPaymentId: g.paymentId, detail: `recorded ${p.amountPaise} vs gateway ${g.amountPaise}` });
    }
  }

  // Payments the gateway captured that we never recorded.
  const recordedIds = new Set(recorded.map((p) => p.gatewayPaymentId).filter(Boolean));
  for (const g of gateway) {
    if (g.status === "captured" && !recordedIds.has(g.paymentId)) {
      out.push({ kind: "unrecorded", gatewayPaymentId: g.paymentId, detail: "captured at gateway but not in our ledger" });
    }
  }

  // Things we are still "pending" that the gateway already captured: a missed webhook.
  for (const p of recorded) {
    if (p.source === "online" && p.status === "pending" && p.gatewayPaymentId) {
      const g = gatewayById.get(p.gatewayPaymentId);
      if (g && g.status === "captured") {
        out.push({ kind: "pending_at_gateway", orderId: p.orderId, gatewayPaymentId: g.paymentId, detail: "webhook missed — captured at gateway" });
      }
    }
  }

  return out;
}
