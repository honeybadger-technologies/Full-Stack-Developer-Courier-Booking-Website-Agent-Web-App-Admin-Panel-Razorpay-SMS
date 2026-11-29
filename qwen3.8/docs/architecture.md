# Architecture

Two diagrams: the component view (what talks to what) and the data-flow sequence for the
booking → pickup → ship lifecycle that carries the money.

## Component view

```mermaid
flowchart TB
  subgraph Browser
    C[Customer site<br/>mobile-first]
    A[Agent app<br/>phone browser]
    M[Admin panel]
    T[Public tracker<br/>/track/ref]
  end

  subgraph "Next.js app (Vercel)"
    MW[Middleware<br/>role guard]
    ACT["use server<br/>actions"]
    API["API routes<br/>/webhook, /quote"]
    SVC[DomainService<br/>composes the units]
    REPO[(Repo<br/>RLS-as-user | service role)]
    subgraph "Pure, tested core"
      P[pricing]
      S[status machine]
      R[reconcile]
      N[notify plan]
      Q[QR contract]
      D[document content]
    end
    CHAN{Adapter selector<br/>mock | test | live}
  end

  subgraph External
    SUP[(Supabase<br/>Postgres + RLS<br/>Auth + Storage)]
    RZP[Razorpay]
    M91[MSG91 + SMTP]
    IP[India Post<br/>manual]
  end

  C --> MW --> ACT
  A --> MW --> ACT
  M --> MW --> ACT
  T --> API
  ACT --> SVC --> REPO --> SUP
  SVC --> P & S & R & N
  ACT --> CHAN
  CHAN --> RZP
  CHAN --> M91
  ACT --> API
  API --> SVC
  D --> Q
  M91 -. notify .-> C
  RZP -. webhook .-> API
```

The **pure core** (pricing, status, reconcile, notify-plan, QR, document content) has no I/O and
is fully unit-tested. Everything with a side effect sits behind an interface with a `mock|test|
live` selector, so the product runs end-to-end with no accounts.

## Data-flow: book → pay → weigh → ship (the money path)

```mermaid
sequenceDiagram
  autonumber
  participant Cu as Customer
  participant App as Next.js (actions)
  participant DB as Supabase (RLS)
  participant RZP as Razorpay
  participant Ag as Agent app
  participant Ad as Admin

  Cu->>App: price (country, weight) [public /api/quote]
  App->>DB: read rate table
  App-->>Cu: quote (base + margin)

  Cu->>App: book + open checkout
  App->>DB: create order (quoted) + pending initial payment
  App->>RZP: create order (receipt = order.ref)
  RZP-->>App: payment.captured (webhook, signed)
  App->>App: verify signature, dedupe by event id
  App->>DB: settle initial → order paid
  App-->>Cu: "booked" SMS + email

  Ag->>App: scan sticker QR → order.ref
  Ag->>App: record actual weight + photo
  App->>App: reconcile(declared, actual)
  alt heavier
    App->>DB: open balance (pending)
    App-->>Cu: "balance due" + pay link (SMS)
    Cu->>App: pay balance
    RZP-->>App: captured → settle balance
  end
  Ag->>App: hand to office

  Ad->>App: enter India Post tracking number
  App->>DB: parcels → shipped
  App-->>Cu: "shipped" + branded tracking link
  Ad->>App: mark delivered
  App-->>Cu: "delivered"

  Ad->>App: reconcile ledger vs gateway
  App->>RZP: list captured payments
  App-->>Ad: discrepancies (if any)
```

## The authorization model

RLS is the control; middleware is the guard.

- **Customer** — `orders`/`parcels`/`payments` policies: `customer_id = auth.uid()`. Reads only
  their own data.
- **Agent** — `orders` where `pickup.agentId = auth.uid()`. Sees only assigned pickups.
- **Admin** — the service role bypasses RLS; the `admin` policy allows all.
- **Public** — `rate_slabs`/`rate_config` are readable by anyone (the calculator is open); the
  tracker bypasses RLS but returns only the ref + a customer-safe status (no PII).
- **Server-only** — `notifications`/`webhook_events` are written via the service role; the anon
  client never touches them.

## The money model

Money is **integer paise** throughout — no floats, so no rounding-difference bug class. The
initial charge is `Σ(parcel totals) + 18% GST` on the service charge. A pickup re-quotes at the
actual weight; the **difference** is a balance (we are owed) or a credit/refund (we owe the
customer). The **webhook is the source of truth for "paid"** and is idempotent on the event id.
Bank/cash payments reconcile against a statement, not the gateway.
