# Courier booking platform

Branded international courier booking for a Delhi NCR client. Parcels travel through India Post,
but customers only see the client's brand. One Next.js app serves three audiences:

| Area | Path | Who |
|---|---|---|
| Customer website | `/`, `/book`, `/book/bulk`, `/checkout/…`, `/account`, `/track/…` | public + customers |
| Pickup agent web app | `/agent`, `/agent/scan`, `/agent/orders/<code>` | agents (phone browser) |
| Admin panel | `/admin/…` | admins |

**Stack:** Next.js 16 (App Router, server actions) · React 19 · Tailwind 4 · Supabase (Postgres, Auth,
Storage) · Razorpay (Checkout, Payment Links, Refunds) · MSG91 (DLT SMS) · Resend (email) · pdf-lib ·
exceljs · ZXing (QR scanning) · Vercel.

## Run locally

```bash
npm ci
cp .env.example .env.local        # fill in Supabase keys; see docs/HANDOVER.md
# apply supabase/migrations/*.sql and supabase/seed.sql to your Supabase project (docs/HANDOVER.md §2)
npm run dev                       # http://localhost:3000
```

Without Razorpay keys, set `PAYMENTS_MODE=mock` to get a "simulate payment" button at checkout. It
is refused on a Vercel production deployment. Without MSG91/Resend keys, messages are logged as
`skipped` in the notification log instead of being sent.

## Checks

| Command | What |
|---|---|
| `npm test` | unit tests plus database tests. The DB tests run the real migrations on an embedded Postgres (PGlite) |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint (Next core-web-vitals + TypeScript) |
| `npm run build` | production build |

## Layout

```
supabase/migrations/   schema, RLS, and the plpgsql functions that move money (service_role only)
supabase/seed.sql      services, countries, placeholder rates
src/lib/domain/        pure logic: pricing, pickup dates, validation, Excel, GST, reconciliation
src/lib/pdf/           A6 stickers, CN22/CN23, GST invoice
src/lib/integrations/  Razorpay, MSG91, Resend (plain fetch)
src/lib/services/      server-only orchestration over Supabase
src/app/               pages, server actions, API routes
tests/db/              migration + function tests on Postgres
```

Operations and deployment: [docs/HANDOVER.md](docs/HANDOVER.md).
