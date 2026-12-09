# Delhi Courier — Branded Courier Booking Platform

Full-stack courier booking platform: customer website (mobile-first), pickup agent web app, admin panel, and notifications. Built with Next.js (App Router), TypeScript and Tailwind CSS. All third-party providers (Supabase, Razorpay, MSG91 SMS, email) run in **test/mock mode by default** behind clean interface adapters, so real credentials plug in through environment variables.

## What it does

**Customer site**
- Price calculator by destination country and weight (India Post rate + admin-set margin)
- Book a single parcel, or many at once via CSV upload (Excel-ready template; install `xlsx` for real `.xlsx` parsing)
- Schedule a pickup
- Pay online — Razorpay in test mode simulates UPI/cards/net banking; live mode wires the real SDK
- Customer account: booking history and public branded tracking page

**Pickup agent web app (phone browser)**
- Today's pickups with receiver address and map link
- Identify a parcel by scanning the sticker (camera photo capture) or by searching order ID / name / phone
- Enter actual weight and take a parcel photo
- Weight mismatch → recalculates balance due (customer pays by SMS payment link) or credit
- Mark picked up / handed to office

**Admin panel**
- Orders, customers, agents, payments
- Print A6 stickers (order ID, receiver address, package info, QR)
- CN22/CN23 customs forms and GST invoices (browser print → PDF)
- Add India Post tracking number; manual status updates including "Delivered"
- Rate tables and margin settings
- Record cash / bank-transfer payments

**Notifications**
- SMS and email at booked / picked up / shipped / delivered. Mock provider logs every message; MSG91 or an email provider plugs in via env vars.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- File-based JSON store (`data/courier.json`) behind a repository interface — replace with Supabase by implementing the same interface
- Node built-ins only for crypto/session/fs (no auth provider installed)
- Vitest for unit tests

## Prerequisites

- Node.js 18.17 or later
- npm

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run start      # production server
npm run test       # vitest
npm run lint       # next lint
npm run seed       # seed demo data (also auto-seeds on first use)
```

Demo credentials (password `password` for all):
- customer@example.com → customer site
- agent@example.com → pickup agent app
- admin@example.com → admin panel

A demo order `CB-1001` is pre-seeded and assigned to the agent, so the agent flow works immediately after signing in as `agent@example.com`.

## Environment variables (copy `.env.example` to `.env`)

| Variable | Purpose |
|---|---|
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Live Razorpay credentials; omit to stay in mock/test mode |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signature secret |
| `MSG91_AUTH_KEY` / `MSG91_SENDER_ID` / `MSG91_TEMPLATE_ID` | MSG91 SMS (DLT) credentials; omit to use the mock SMS logger |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Email credentials; omit to use the mock email logger |

See `.env.example`.

## Project layout

```
app/              Next.js App Router (pages + API route handlers)
components/       Shared React components
lib/              Store, pricing, auth, payments, notifications, QR, currency
middleware.ts     Route protection (admin/agent/customer)
data/             JSON store (created on first run, gitignored)
tests/            Vitest unit tests
scripts/          Seed script
```

## What works (mock/test mode)

- End-to-end customer flow: price → book → pay (mock Razorpay) → track
- Agent flow: today's pickups → identify parcel → weight + photo → mark picked up / handed to office; weight mismatch triggers balance/credit message
- Admin: orders list & detail, status + tracking updates, rate tables, cash/bank payments, print sticker / customs / invoice
- Notifications: every SMS/email is logged to the store and console
- Demo data auto-seeds; demo order CB-1001 assigned to the agent

## What does not work yet / known gaps

- **No npm packages could be installed in this sandbox**, so the app has not been built or run here. Run `npm install && npm run dev` in your environment to verify.
- **Razorpay** is in mock mode unless `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` are set; the live SDK adapter is stubbed.
- **SMS/email** use a mock provider unless `MSG91_AUTH_KEY` / SMTP credentials are set.
- **Supabase** is not wired; the file-based store implements the repository interface and is the documented replacement point.
- **In-app QR decoding** on the agent phone is not implemented (no `jsqr`/`html5-qrcode` package installed). The agent identifies parcels by manual search (guaranteed) or by photographing the sticker. Phone camera apps can still read the printed QR natively.
- **Real `.xlsx` parsing** requires the `xlsx` package; CSV upload works today.
- **PDF generation** uses browser print (→ "Save as PDF") rather than a server-side PDF library; add `pdfkit` for server-generated PDFs.
- **Deployment to Vercel** and production accounts are not set up (no real accounts/network in this environment).

## Handover

See `HANDOVER.md` for assumptions, the rollout plan, and the acceptance-criteria status.
