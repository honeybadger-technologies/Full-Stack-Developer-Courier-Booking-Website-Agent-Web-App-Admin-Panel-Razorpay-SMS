# Brand Courier — International Courier Booking Platform

A branded international courier booking platform for a Delhi NCR client. Customers ship parcels via
**India Post** (booked at the counter, by the client's agents) but see only the client's **brand**:
one price up front, online payment, a pickup at the door, and a branded tracking link. The carrier
(India Post) and the agency never appear to the customer.

## What it is

Four components, one Next.js (App Router) application on Vercel, backed by Supabase:

| Area | Who | What |
|------|-----|------|
| **Customer website** (mobile-first) | The customer | Price by destination + weight, book one parcel or many via Excel, schedule a pickup, pay by UPI/card/netbanking (Razorpay), view history, download invoices, track on a branded page. |
| **Pickup agent app** (phone browser) | The agent | Today's pickups, scan the sticker QR (or search by name/phone), record the actual weight + a photo, and — if the weight changed — open a balance the customer pays by an SMS link, or a credit/refund. |
| **Admin panel** | Operations | Orders / customers / agents / payments; print A6 stickers + auto-filled CN22/CN23 customs and GST invoices (PDF); enter the India Post tracking number; advance statuses; set rate tables + margin; record bank/cash; reconcile the ledger against the gateway. |
| **Notifications** | The customer | SMS (MSG91, DLT-compliant) + email at booked / scheduled / picked up / shipped / delivered / balance due / refund / credit. |

## Design principles

- **The domain core is pure and tested.** Pricing, the status machine, weight reconciliation,
  notification planning, webhook signature + idempotency, and the document *content* are plain
  functions with **82 unit tests**. They run in `mock` mode with no infrastructure.
- **Integrations sit behind an interface with a `mock | test | live` selector**, so the whole
  product runs with no third-party accounts (`mock`), and going live is a config flip, not a
  rewrite. See [`lib/razorpay/adapter.ts`](lib/razorpay/adapter.ts),
  [`lib/notify/adapter.ts`](lib/notify/adapter.ts), [`lib/india-post/adapter.ts`](lib/india-post/adapter.ts).
- **Row-Level Security is the authorization control.** Middleware is only a guard (a fast redirect).
  A customer can read only their own orders; an agent only their assigned pickups; an admin all of
  it via the service role. See [`db/migrations/0001_init.sql`](db/migrations/0001_init.sql).
- **Money is integer paise**, never floats — the classic currency bug class is removed by
  construction. See [`lib/money/money.ts`](lib/money/money.ts).
- **The webhook is the source of truth for "paid"** and is idempotent on the event id, so a
  replayed delivery cannot double-charge or double-settle.

## Quick start

```bash
npm install
cp .env.example .env      # fill in, or run the demo below with no infra

# 1. Prove the core end-to-end, with NO infrastructure:
npm run demo              # book → pay → weigh → balance → ship → deliver → reconcile

# 2. Test the core:
npm test                  # 82 tests
npm run coverage          # ≥80% gate

# 3. Build the web app:
npm run build             # Next production build
```

### Running the web app for real

1. Create a Supabase project, then `npm run db:push` (applies the schema + RLS) and
   `supabase db reset` (applies `db/seeds/seed.sql`, the representative rate table).
2. `npm run db:seed` provisions demo logins: `customer@`, `agent@`, `admin@brand.example` /
   `Password1!`.
3. `npm run dev`, then sign in at `/login`, `/agent/login`, `/admin/login`.

See [`docs/handover.md`](docs/handover.md) for deployment to the client's accounts and
[`docs/architecture.md`](docs/architecture.md) for the component + data-flow diagrams.

## Acceptance criteria, demonstrated

`npm run demo` runs the **production code path** over in-memory + mock adapters and prints:

- **AC1** — price a 0.3 kg parcel to the US, book, and settle the initial charge (incl. 18% GST).
- **AC2** — the agent weighs 0.6 kg; a balance opens and a payment link is generated; the customer
  pays it by the link (settled by the webhook).
- **AC3** — the admin records a tracking number and marks it delivered; the customer is notified
  with a branded link and **never sees the carrier name**.
- **AC4** — the ledger reconciles against the gateway with **zero discrepancies**.

## Layout

```
lib/money        integer-paise money, never floats
lib/pricing      slab rate table + margin + quote (pure, tested)
lib/status       guarded lifecycle state machine (pure, tested)
lib/recalc       weight→reconciliation→charge/credit/refund (pure, tested)
lib/notify       notification plan (pure) + notifier (idempotent) + MSG91/SMTP channels
lib/india-post   branded tracking link + carrier-status normalisation
lib/razorpay     order/payment/refund seam + signature + reconciliation + webhook
lib/qr           the versioned sticker-QR contract (cross-boundary promise)
lib/documents    sticker / CN22-CN23 / GST-invoice content (tested) + PDF render
lib/excel        multi-parcel batch upload parsing (tested)
lib/domain       the DomainService that composes the units into the end-to-end flows
lib/db           Supabase clients + the Repo (RLS-as-user vs service role)
lib/app          composition root: service factory, reads, documents, quote
lib/actions      the "use server" actions the UI calls (one per flow)
app/             the Next.js UI: (customer), agent, admin, track, pay, api/
db/              the migration (schema + RLS) + the rate-table seed
scripts/         demo-flow (proves AC1–4 with no infra) + seed-demo (provisions users)
```

## Honest caveats (read the handover)

- The rate table is **representative**, not the authoritative India Post tariff — the admin
  overwrites it before go-live (`RATE_TABLE_APPROXIMATE = true`).
- India Post has **no public international tracking API**; status is recorded by hand.
- GST basis/rate and the CN22/CN23 threshold are configurable and **flagged for the client's
  accountant** to confirm.
