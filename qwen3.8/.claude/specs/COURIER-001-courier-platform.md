# COURIER-001 — Branded International Courier Booking Platform

> Status: **DESIGN APPROVED (self-approved for a solo 5-week build).**
> Ticket type: feature (new capability, whole system).
> Built against `decision/priorities.md`: correctness/safety first, then minimal impact,
> then maintainability. Every design choice below is a deliberate one.

## 1. Problem (no solution in it)

A digital agency operates a branded international-parcel service for a client in Delhi NCR.
The carrier of record is **India Post** (parcels are physically booked at the post-office
counter), but the **customer only ever sees the client's brand** — never India Post, never
the agency's back office. A customer must be able to **price, book, pay and track** a
parcel end-to-end from a phone. A field **pickup agent** must collect parcels, weigh them,
and reconcile any weight difference with the customer. The **agency admin** must run the
operation: manage orders/customers/agents/payments, print the counter paperwork, record the
India Post tracking number, and move parcels through their lifecycle. None of this exists yet;
it must be built as one deployable product.

## 2. Actors and their hard limits

| Actor | Who | May | Must never |
|---|---|---|---|
| **Customer** | end user of the brand's service; self-registers | price a parcel; book one or many (Excel); pay; track; download invoice | see other customers' orders; change rates or margins; see any raw India Post/agency data |
| **Agent** | agency field staff; provisioned by admin | see **only their own** pickups today; record weight + photo; trigger a balance charge; mark picked-up / handed-to-office | see other agents' pickups; see money totals; edit rates |
| **Admin** | agency operator; provisioned | everything: orders, customers, agents, payments, rate tables, margins, stickers, customs PDFs, GST invoices, tracking numbers, status updates, reconciliation | — (still: no secrets in code, no PII in logs, no public DB) |

These three "must never" rows are where most authorization bugs live; they are enforced by
**RLS + role-scoped queries + middleware** (Section 7), not by trust.

## 3. Shapes considered (Section 3 of feature-design)

- **A. Single Next.js app, three role areas.** One Vercel deploy. Shared Supabase auth + DB +
  design system. Route groups `/(customer)`, `/agent`, `/admin`, plus public `/track/[ref]`
  and `/api/*` webhooks. **Chosen.** One deploy, one handover, one auth/DB boundary; the three
  "products" differ by role and data scope, not by deployment. Cheapest to operate, cheapest to
  hand over, and the boundaries are real (middleware + RLS), not cosmetic.
- **B. Three separate Next.js apps in a monorepo.** Heavier to wire, three deploys, three auth
  boundaries to keep in sync, and a harder handover for a solo build. Rejected as over-engineering
  for the stated constraint (one developer, one Vercel).
- **C. Native mobile app for agents.** Job explicitly says "phone browser, no native app."
  Rejected.

## 4. Units and their boundaries

Each unit is a one-sentence-able module; the framework-agnostic ones live in `lib/` and are
tested in isolation with Vitest (no Next.js runtime, no DB).

| Unit | One-sentence job | Interface | Lives in | Depends on |
|---|---|---|---|---|
| **money** | represent INR as integer paise, no float | `money()`, `add`, `fmt` | `lib/money` | — |
| **pricing** | price a parcel = India Post slab rate + margin | `quote(input) -> Quote` | `lib/pricing` | money |
| **rates** | load/validate the editable rate table + margin | `RateTable`, `Margin` | `lib/pricing` | money |
| **status** | the parcel lifecycle as a guarded state machine | `canMove(from,to)`, `move()` | `lib/status` | — |
| **recalc** | on actual weight, decide balance-charge vs credit vs none | `reconcile(declared, actual, paid) -> Reconciliation` | `lib/recalc` | money, pricing |
| **booking** | build a quote/parcel from a form or an Excel row | `toParcel()`, `parseBatch(xlsx)` | `lib/booking` | pricing, excel |
| **excel** | parse + validate an uploaded sheet into rows | `parseBatch(buffer) -> Row[]` | `lib/excel` | — |
| **notify** | fire the right SMS+email per lifecycle event, idempotently | `emit(event) -> Notification[]` | `lib/notify` | config |
| **documents** | render A6 sticker, CN22/CN23, GST invoice as PDF bytes | `renderX(doc) -> Buffer` | `lib/documents` | qr, money |
| **qr** | encode the tracking URL + order id; decode on scan | `encode`, `decode` | `lib/qr` | — |
| **razorpay** | create order, verify signature, reconcile payment | `createOrder`, `verify`, `reconcile` | `lib/razorpay` | money, config |
| **india-post** | build the tracking link; ingest manual status | `trackingLink`, `ingest` | `lib/india-post` | — |

## 5. Failure paths (Section 5 of feature-design)

- **Razorpay webhook is the source of truth, not the redirect.** The redirect only tells the
  browser "go look"; the order is marked `paid` only on a signature-verified webhook. A
  dropped webhook is backfilled by a reconcile job that asks Razorpay for payment status.
- **Webhook is idempotent.** Deduped on Razorpay's `event.id`; a replayed or duplicate event
  changes nothing. (data-integrity → Idempotency)
- **Balance charge can race.** Actual weight recorded twice, or the customer pays the balance
  twice. Guarded: `reconcile` is a pure function of `(declared, actual, paid)`; the write is
  a conditional update (`WHERE status='picked_up'`) so a duplicate record is a no-op.
- **Payment for an unpayable amount / zero balance.** A zero or negative balance opens no Razorpay
  order; it issues a credit/refund instead. Negative balances never reach the gateway.
- **MSG91 / email unavailable.** Notifications are **enqueued and retried**, not dropped; a
  poison message goes to a dead-letter table, not an infinite retry (error-handling.md).
- **Agent records weight for a parcel not in a scannable state.** `canMove` blocks it; the UI
  cannot reach it, and the server rejects it. A customer whose parcel is already delivered cannot
  be charged a balance.
- **What the 03:00 operator sees.** A reconciliation report listing orders whose `paid` amount
  ≠ Razorpay's recorded amount, with the razorpay payment id, so a human resolves it.

## 6. Contract (Section 6 of feature-design)

The one cross-boundary contract is the **sticker QR payload**, which the agent's phone and the
public tracker both read. It is versioned and additive:

```
{ "v": 1, "o": "<orderRef>", "p": "<parcelRef>", "u": "https://<host>/track/<orderRef>" }
```

Adding a field never breaks an already-printed sticker (a scanner ignores unknown keys; the
`v` lets a new reader reject an old one). The public tracker never exposes the agency/India Post
identity — the QR and the tracker resolve to the **brand's** domain.

## 7. Authorization model (Section — where the bugs live)

- **Auth**: Supabase Auth (email/password + phone). One `profiles` row per user, with
  `role ∈ {customer, agent, admin}`. Customers self-register; agents/admins are provisioned by
  an admin (invite link) — never self-service.
- **Middleware** gates route groups by role at the edge; it is a guard, not the control.
- **RLS is the control.** A customer's `SELECT` on `orders`/`payments`/`parcels` is scoped to
  `auth.uid()`; an agent sees only `pickups.agent_id = auth.uid()`; admins bypass via a
  `service_role`-backed server action that is itself role-checked.
- **Trust boundary**: all third-party input (Razorpay webhook body, MSG91, uploaded Excel) is
  validated at the edge and parameterized on the way in (security.md → Input Validation).
- **No secrets in code.** Every key comes from env / Vercel Secrets / Supabase, referenced by
  name, never logged.

## 8. Rollout and rollback (Section 7 of feature-design)

- **Deploy order**: (1) DB migration + seed, (2) app, (3) webhook URL registered in Razorpay.
  Each leaves the system working; the app runs on the old schema until (1).
- **Coexist**: additive migration only; old rows are valid under the new schema.
- **Rollback**: revert the deploy; the migration is additive so the new schema stays readable by
  the old app. "Fix forward" is not the rollback — the additive migration is.

## 9. What is genuinely external (honest stubs)

Credentials for Razorpay / MSG91 / India Post and the live India Post international-tracking
API are not in this session. They sit behind an interface with a `mock | live` switch; the
`live` adapter is complete and credential-driven. `mock` lets the whole product run and be
tested without third-party accounts. This is stated in the handover doc, not hidden.

## 10. Implementation phases (each leaves the repo working)

| Phase | Lands | Gate |
|---|---|---|
| P1 | `money`, `pricing` + rate table — pure, tested | unit tests green |
| P2 | `status` machine + `recalc` — pure, tested | unit tests green |
| P3 | DB schema + RLS + seeds | migration applies, seed runs |
| P4 | `excel` batch parse + `booking` | parse tests green |
| P5 | `razorpay` (order/verify/reconcile) + `notify` | webhook + dispatch tests green |
| P6 | `documents` (sticker/CN22/GST PDF) + `qr` | render tests green |
| P7 | Next.js app: customer, agent, admin, track, `/api` | app builds, e2e flow reachable |
| P8 | Deploy config + CI + handover doc | `next build` + `vitest` pass |

## 11. Diagrams

See `docs/architecture.md` (component + data-flow) and `docs/lifecycle.md` (state machine +
payment flows). Two Mermaid diagrams, per `guides/diagrams.md`.

## 12. Out of scope

- Native mobile apps. Multi-tenant SaaS. Currency other than INR. A live India Post API
  (documented manual step instead). Carrier-side API for booking at the counter (the counter is
  human; the system hands the agent the printed paperwork). Loyalty, returns/RTO beyond status.
