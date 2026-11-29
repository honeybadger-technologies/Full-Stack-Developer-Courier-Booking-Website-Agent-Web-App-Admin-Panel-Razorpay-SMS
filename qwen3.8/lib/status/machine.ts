// The parcel lifecycle as a guarded state machine. Transitions are the enforcement:
// "an agent can't move a delivered parcel", "a balance is only computed at pickup",
// "cancellation only before pickup" all live here, not scattered across the UI.

export type ParcelStatus =
  | "draft" // created, not yet priced
  | "quoted" // priced, awaiting payment
  | "paid" // initial charge settled
  | "scheduled" // pickup scheduled
  | "picked_up" // agent collected it; actual weight + photo recorded
  | "at_office" // agent handed it to the post office
  | "shipped" // handed to India Post; tracking number recorded
  | "in_transit"
  | "delivered" // terminal
  | "cancelled"; // terminal

// Allowed forward edges. Anything not listed is impossible, and `move` rejects it.
const FORWARD: Record<ParcelStatus, ParcelStatus[]> = {
  draft: ["quoted"],
  quoted: ["paid", "cancelled"],
  paid: ["scheduled", "cancelled"],
  scheduled: ["picked_up", "cancelled"],
  picked_up: ["at_office"],
  at_office: ["shipped"],
  shipped: ["in_transit"],
  in_transit: ["delivered"],
  delivered: [],
  cancelled: []
};

export const TERMINAL: ParcelStatus[] = ["delivered", "cancelled"];

// A parcel can be cancelled while it is still on the ground (pre-pickup), when a refund is
// owed. Once an agent holds it the money and the goods are committed.
export const CANCELLABLE: ParcelStatus[] = ["quoted", "paid", "scheduled"];

// A pickup is recorded only when one is scheduled and awaiting collection. This is the
// transition into `picked_up`, so it is gated on `scheduled`, distinct from "a balance can be
// computed" (which is gated on weight being known, at or after pickup).
export function canRecordPickup(from: ParcelStatus): boolean {
  return from === "scheduled";
}

export function canMove(from: ParcelStatus, to: ParcelStatus): boolean {
  if (from === to) return true; // a no-op transition is always allowed
  return FORWARD[from]?.includes(to) ?? false;
}

export function canCancel(from: ParcelStatus): boolean {
  return CANCELLABLE.includes(from);
}

// The first status a balance charge can be computed for: weight is only known at pickup.
export const BALANCE_ELIGIBLE: ParcelStatus[] = ["picked_up", "at_office", "shipped"];

export function canComputeBalance(from: ParcelStatus): boolean {
  return BALANCE_ELIGIBLE.includes(from);
}

export class TransitionError extends Error {
  constructor(
    message: string,
    readonly from: ParcelStatus,
    readonly to: ParcelStatus
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

// Apply a transition, enforcing the graph. Returns the next state.
export function move(from: ParcelStatus, to: ParcelStatus): ParcelStatus {
  if (!canMove(from, to)) {
    throw new TransitionError(`illegal transition ${from} -> ${to}`, from, to);
  }
  return to;
}

// Order a status by progress; used to prevent "backwards" manual updates (e.g. marking
// delivered when the carrier says in_transit) while still allowing the explicit ones above.
const ORDER: ParcelStatus[] = [
  "draft",
  "quoted",
  "paid",
  "scheduled",
  "picked_up",
  "at_office",
  "shipped",
  "in_transit",
  "delivered"
];

export function isAtLeast(from: ParcelStatus, min: ParcelStatus): boolean {
  const i = ORDER.indexOf(from);
  const j = ORDER.indexOf(min);
  if (i === -1 || j === -1) return false; // cancelled is not on the forward line
  return i >= j;
}

// Customer-facing status: the brand never exposes internal states like "at_office" or "draft", and
// — critically — never the carrier. The customer sees only the brand, so "shipped" reads "On the
// way", never "With India Post".
export type CustomerStatus =
  | "Booked"
  | "Payment pending"
  | "Pickup scheduled"
  | "Picked up"
  | "On the way"
  | "In transit"
  | "Delivered"
  | "Cancelled";

export function toCustomerStatus(s: ParcelStatus): CustomerStatus {
  switch (s) {
    case "draft":
    case "quoted":
      return "Payment pending";
    case "paid":
      return "Booked";
    case "scheduled":
      return "Pickup scheduled";
    case "picked_up":
    case "at_office":
      return "Picked up";
    case "shipped":
      return "On the way";
    case "in_transit":
      return "In transit";
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
  }
}
