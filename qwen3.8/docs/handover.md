# Handover

For the client and their operator. This is what to do to take the platform live and what to
confirm before go-live.

## 1. What you have

One Next.js (App Router) application, deployable to Vercel, backed by Supabase. It implements the
four components — customer website, agent pickup app, admin panel, notifications — and the five
acceptance criteria. The domain logic (pricing, lifecycle, reconciliation, payment security,
document content) is fully unit-tested (82 tests, ≥80% coverage) and runs with **no third-party
accounts** in `mock` mode.

## 2. Get it running (local)

```bash
npm install
npm run demo          # proves AC1–AC4 with zero infrastructure — start here
npm test              # the core
npm run build         # the web app
```

`npm run demo` exercises the **same code** the production wiring uses (only the adapters differ),
and prints each acceptance criterion as it passes. It needs no database, no Razorpay, no MSG91.

## 3. Deploy to the client's accounts

1. **Supabase.** Create a project. Put `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in `.env` (local) and in
   Vercel → Project → Settings → Environment Variables.
   - Apply the schema + RLS: `npm run db:push` (Supabase CLI).
   - Seed the rate table: `supabase db reset` runs `db/seeds/seed.sql`.
   - Provision logins: `npm run db:seed` (creates `customer@`, `agent@`, `admin@brand.example`
     / `Password1!` and the public `parcels` storage bucket).
2. **Razorpay.** Create a merchant account; get the `rzp_…` test key id/secret and the webhook
   secret. Put them in env. Point the Razorpay dashboard's webhook URL at
   `https://<your-host>/api/razorpay/webhook`. Start in `RAZORPAY_MODE=test`, then flip to `live`.
3. **MSG91.** Register the sender entity and templates on DLT; put `MSG91_API_KEY`,
   `MSG91_ENTITY` in env. `NOTIFY_MODE=live` to send.
4. **Email.** Point `SMTP_URL` at a transactional relay (Resend/Postmark/SES) and set
   `EMAIL_FROM`.
5. **Vercel.** Connect the repo, set the env vars, deploy. The app is server-rendered; no
   build-time secret is required (config is read at request time, so the build never crashes on a
   missing secret).

## 4. Configuration to confirm with the client

| Item | Where | Default | Confirm |
|------|-------|---------|---------|
| **Rate table** | `db/seeds/seed.sql`, editable in the admin | representative India Post figures | **Replace with the live tariff before go-live** — these are approximate (`RATE_TABLE_APPROXIMATE`). |
| **Margin** | admin → Rates, `rate_config` | 20% of base, flat ₹150 on the UAE lane | the client's margin policy |
| **GST** | `GST_RATE_BPS`, the invoice | 1800 = 18% on the service charge | **the accountant's view** on which chargeable base |
| **CN22/CN23** | `CN23_MAX_VALUE_PAISE` | ₹5,000 | the customs threshold |
| **Pickup turnaround** | `BRAND_TAT` | 48 h | the operational SLA |
| **Brand** | `BRAND_NAME`, colors via CSS vars | "Brand Courier" | the client's name + palette |

## 5. Operating the business

- **New booking:** customer prices, books, pays. The agent is assigned the pickup; the agent
  weighs and photos it. If the parcel is heavier, a balance SMS link goes out; if lighter, a credit
  or refund.
- **Handing to India Post:** the agent marks the parcel handed to the office; the admin enters the
  India Post tracking number (status advances to shipped → delivered, the customer is notified).
- **Reconciliation:** in the admin, "Reconcile ledger vs gateway" compares your recorded online
  payments against the gateway's captures and lists any discrepancy (missed webhook, amount
  mismatch, unrecorded capture). Bank/cash payments reconcile against your bank statement, not the
  gateway.
- **Documents:** each order has print links in the admin for the A6 sticker, the CN22/CN23 customs
  form, and the GST invoice.

## 6. Security notes

- The Razorpay webhook verifies the **HMAC signature before** doing anything and is **idempotent**
  on the event id (`webhook_events`), so a forged or replayed delivery cannot move money.
- Authorization is **Row-Level Security** on every table: a customer reads only their own orders,
  an agent only their assigned pickups, the admin all of it via the service role. Middleware is a
  guard, not the control.
- The **carrier name never reaches the customer**: the tracker, notifications, and documents show
  only the brand.

## 7. Tests, CI, and where things live

- `npm test` / `npm run coverage` — the pure core (≥80% gate). CI runs these on every push
  (`.github/workflows/ci.yml`).
- The QR payload is a **versioned contract** (`lib/qr/contract.ts`); the sticker and the agent's
  scanner both speak it, so a change to the sticker is additive, never breaking.
- Full flow, no infra: `npm run demo`.
