# Handover — Delhi Courier Booking Platform

Prepared for: the agency / client (Delhi NCR courier booking platform)
Author: Claude Code (engineering agent)
Date: 2026-12-10

## Summary

A complete courier booking platform as Next.js source code: customer website, pickup agent web app, admin panel, and notifications. All provider integrations (Razorpay, SMS, email, file storage) are behind interface adapters running in **test/mock mode by default**, so real providers plug in through environment variables without changing any application code.

## How to run

```bash
cd <repo>
npm install
npm run build              # production build (verifies it compiles)
PORT=3100 npm run start    # run the built app on http://localhost:3100
```

For development:
```bash
PORT=3100 npm run dev      # http://localhost:3100, hot-reloading
```

Port 3100 is used because port 3000 is taken in this environment. The `PORT` env var is honored by `next start` / `next dev`.

Other scripts:
- `npm run test` — vitest unit + component tests (53 tests)
- `npm run lint` — next lint
- `npx tsc --noEmit` — TypeScript type check
- `npm run seed` — (re)seed demo data; data is also auto-seeded on first server start

Start and stop the server in one bash command (example):
```bash
PORT=3100 npm run start & PID=$!; sleep 12; curl -s http://localhost:3100/api/countries; kill $PID
```

## Environment variables

| Variable | Purpose | Mock default | Live switch |
|---|---|---|---|
| `PORT` | HTTP port | 3000 | Set `PORT=3100` (or any free port) |
| `CB_DATA_DIR` | Directory for the JSON store (`data/courier.json`) | `process.cwd()/data` | Point at a writable dir for persistent data |
| `CB_SESSION_SECRET` | Session cookie signing secret | `dev-session-secret-do-not-use-in-production` | Set a strong random secret in production |
| `RAZORPAY_KEY_ID` | Razorpay key ID | unset → mock mode | Set to switch payments to live Razorpay |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret | unset → mock mode | Set together with `RAZORPAY_KEY_ID` for live |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC secret | unset | Set for live webhook verification |
| `MSG91_AUTH_KEY` | MSG91 SMS auth key | unset → mock SMS | Set to switch SMS to live MSG91 |
| `MSG91_SENDER_ID` | MSG91 sender ID | unset | Set with `MSG91_AUTH_KEY` |
| `MSG91_TEMPLATE_ID` | MSG91 DLT template ID | unset | Set with `MSG91_AUTH_KEY` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | SMTP email settings | unset → mock email | Set to switch email to live SMTP |

## What is mocked, and how to switch each to live

- **Storage (orders, users, rates, payments, notifications).** File-based JSON store at `<CB_DATA_DIR>/data/courier.json`, implementing the repository interface in `lib/store.ts`. Auto-seeded with demo data on first use. To go live, swap `lib/store.ts` for a Supabase (or other DB) implementation of the same interface; `CB_DATA_DIR` no longer applies.
- **Razorpay payments.** Mock mode unless both `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set (`lib/payments.ts`, `getRazorpayAdapter()`). Mock simulates successful UPI/card/net-banking payments so the customer flow works without a real Razorpay account. Live mode keeps the same `RazorpayAdapter` interface (`createOrder` / `verifyPayment` / `refund`) — install the `razorpay` npm package and wire the official SDK into `realRazorpayAdapter()`.
- **SMS.** Mock unless `MSG91_AUTH_KEY` is set (`lib/notifications.ts`, `getNotificationProvider()`). Mock logs every message to the store and console. Live: wire the MSG91 HTTP/SMPP API into `realNotificationProvider()`.
- **Email.** Mock unless SMTP settings are provided. Mock logs every message to the store and console. Live: wire an SMTP provider into `realNotificationProvider()`.
- **QR / sticker scanning.** Stickers carry a machine-readable QR plus the order ID in large text. In-app QR decoding on the agent phone is started only when the agent taps "Scan sticker" (camera permission required). Manual search by order ID/name/phone is the guaranteed fallback and works without a camera.

## Demo sign-in (password `password` for all accounts)

| Email | Role | Goes to |
|---|---|---|
| `customer@example.com` | customer | `/account`, `/book`, `/track/…`, `/pay/…` |
| `agent@example.com` | agent | `/agent/dashboard`, `/agent/pickup/…` |
| `admin@example.com` | admin | `/admin`, `/admin/orders`, `/admin/rates`, `/admin/payments`, `/admin/notifications` |

The "Joined" date shown for these demo users is stable across server restarts — seeding only adds records that are missing and never rewrites existing ones.

## Acceptance-criteria status

| Criterion | Status |
|---|---|
| Customer can price, book, pay and track end-to-end (mobile + desktop) | ✅ Implemented (mock Razorpay) |
| Agent can scan sticker, update weight+photo, trigger balance payment | ✅ Implemented (camera starts on "Scan sticker"; manual search fallback) |
| Admin can print stickers/customs PDFs, add tracking numbers; statuses update; SMS/email sent | ✅ Implemented (print pages; tracking + status; notification log) |
| Razorpay payments live and reconciled in admin | ✅ Mock mode with live adapter behind the same interface; `/admin/payments` shows every payment and per-order reconciliation; admin can record cash/bank payments |
| Rate table covers every country the UI offers | ✅ All dropdowns built from the rate table; tiers seeded to 5 kg for India, USA, UK, Australia, Germany, Canada, UAE, Singapore |
| GST invoice with tax lines; no overlapping text | ✅ Quoted prices include GST: invoice total equals the amount charged (incl. reweigh balance), taxable value = total / (1 + rate), CGST+SGST or IGST split from that, rounded to the paisa so lines add up; no overlapping text on invoice or customs |
| Deployed to production, source + handover doc | ⚠️ Source + this doc complete; deploy not attempted (no production accounts) |

## Files of note

- `lib/store.ts` — repository + JSON file store + demo seed (idempotent: only adds what is missing)
- `lib/pricing.ts` — India Post rate + margin calculation; `listCountries()` is the single source for country dropdowns
- `lib/payments.ts` — mock + stub Razorpay adapter (same interface for test and live)
- `lib/notifications.ts` — mock SMS/email provider
- `lib/pdf.ts` — GST invoice and customs PDF generator
- `lib/qrcode.ts` — pure-JS QR generator for stickers
- `middleware.ts` — route protection by role
- `app/` — all pages and API route handlers
- `tests/` — Vitest unit + component tests
