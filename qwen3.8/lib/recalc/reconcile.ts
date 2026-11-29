// Weight recalculation at pickup. The customer was quoted and paid on a *declared* weight;
// the agent weighs the real parcel. The delta is what changes money. This is a pure decision
// — it does not write anything — so it is safe to call many times (idempotent) and the
// data layer owns the guarded write.

import type { Paise } from "../money/money";

// reconcile only needs the total of each quote; that is its whole contract. A full Quote is
// still assignable (it carries totalPaise), so callers can pass either.
export interface QuoteLike {
  totalPaise: Paise;
}

export type Reconciliation =
  | { kind: "none" } // actual landed on the same band and margin; money does not move
  | { kind: "charge"; amountPaise: Paise; reason: "weight_up" } // customer owes the balance
  | { kind: "refund_or_credit"; amountPaise: Paise; reason: "weight_down" }; // money goes back

// The disposition that actually moves money. A negative delta is a refund once the parcel has
// been delivered, otherwise it is a credit the customer can apply to a future booking.
export type Disposition = "charge" | "refund" | "credit" | "none";

// The delta of two quotes taken on the SAME rate table is the whole story: flat margins
// cancel out, percent margins scale, and the slab band change is already in each total.
export function reconcile(declared: QuoteLike, actual: QuoteLike): Reconciliation {
  const delta = actual.totalPaise - declared.totalPaise;
  if (delta === 0) return { kind: "none" };
  if (delta > 0) return { kind: "charge", amountPaise: delta, reason: "weight_up" };
  return { kind: "refund_or_credit", amountPaise: -delta, reason: "weight_down" };
}

export function toDisposition(r: Reconciliation, delivered: boolean): Disposition {
  switch (r.kind) {
    case "none":
      return "none";
    case "charge":
      return "charge";
    case "refund_or_credit":
      return delivered ? "refund" : "credit";
  }
}

// The amount of money that moves, with sign: positive = the customer owes us, negative = we
// owe the customer. Zero means nothing moves.
export function movementPaise(r: Reconciliation): Paise {
  switch (r.kind) {
    case "none":
      return 0;
    case "charge":
      return r.amountPaise;
    case "refund_or_credit":
      return -r.amountPaise;
  }
}
