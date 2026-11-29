# Lifecycle & payment flows

## The parcel state machine

The lifecycle is a guarded graph; a transition that isn't an edge is a hard error (not a silent
no-op). This is where "an agent can't move a delivered parcel" and "a balance is only computed at
pickup" live — in one place, not scattered across the UI.

```mermaid
stateDiagram-v2
  [*] --> quoted: book (price + persist)
  quoted --> paid: initial charge settled (webhook)
  quoted --> cancelled: cancel pre-pickup
  paid --> scheduled: assign pickup + slot
  paid --> cancelled
  scheduled --> cancelled
  scheduled --> picked_up: agent weighs + photos
  picked_up --> at_office: agent hands to post office
  at_office --> shipped: admin records India Post tracking #
  shipped --> in_transit: manual/normalised carrier status
  in_transit --> delivered: admin marks delivered
  delivered --> [*]
  cancelled --> [*]
```

- **Terminal:** `delivered`, `cancelled`.
- **Cancellable:** `quoted`, `paid`, `scheduled` — once an agent holds the parcel, the goods and
  the money are committed.
- **Pickup** may be recorded only from `scheduled` (`canRecordPickup`).
- **Balance** may be computed from `picked_up` onward (`canComputeBalance`).
- **Customer-facing status** hides internal states and the carrier: `shipped` → "On the way",
  never "With India Post" (`toCustomerStatus`).

## Payment kinds and sources

| Kind | Source | Meaning | Settled by |
|------|--------|---------|-----------|
| `initial` | `online` | the booking charge (Σ parcels + GST) | Razorpay webhook |
| `balance` | `balance` | actual weight > declared; the customer owes | Razorpay via SMS link |
| `credit` | `online` | actual < declared, not yet delivered; credited | book against a future order |
| `refund` | `online` | actual < declared, already delivered; money back | Razorpay refund |
| `initial` | `bank`/`cash` | a manual collection | recorded by the admin |

A `balance`/`credit`/`refund` is created only when the actual weight differs from the declared;
the **movement is signed**, and `kind` carries the direction (a stored amount is always a positive
magnitude). A `credit`/`refund` decision is made at pickup: a delivered parcel gets a `refund`, an
undelivered one a `credit` (`toDisposition`).

## The webhook is the source of truth for "paid"

1. The gateway calls `/api/razorpay/webhook` with a raw body + an HMAC signature.
2. The handler **verifies the signature first** — a forged/tampered body is rejected (400) before
   anything else.
3. It **dedupes on the event id** (`webhook_events`), so a replayed delivery is a no-op.
4. On `payment.captured`, it settles the matching pending payment by the **order ref** (the
   `receipt` we set at order creation), handling both the initial charge and a balance through one
   path (`settleCaptured`).
5. The resulting events fan out through the **idempotent notifier** (one send per
   `parcel:event:channel`).

A missed webhook is caught by the admin's "Reconcile ledger vs gateway", which flags
`pending_at_gateway` (captured at the gateway but still `pending` here) so a human can settle it.
