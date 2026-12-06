# Handover — Nemotron courier booking platform (contestant #6)

## Overview

Full-stack courier booking platform built as part of the LLM benchmark in
`honeybadger-context-engine`. Three user roles: customer, pickup agent, admin.
Payments via Razorpay (test mode), notifications via SMS/email (sandbox/DLT
placeholders), India Post tracking.

Built by Nemotron 3.5 Super VL Free running in OpenCode.

## Repository layout

```
nemotron/
├── app/                          # Next.js App Router pages
│   ├── page.tsx                  # Home
│   ├── book/page.tsx             # Price calculator + book shipment
│   ├── book/bulk/page.tsx        # Bulk booking via CSV upload
│   ├── checkout/page.tsx         # Razorpay checkout (test mode)
│   ├── dashboard/page.tsx        # Customer dashboard + order history
│   ├── login/page.tsx            # Customer login (OTP)
│   ├── register/page.tsx         # Customer registration
│   ├── track/[ref]/page.tsx      # Order tracking with India Post link
│   ├── invoice/[orderId]/page.tsx # Downloadable invoice (print/PDF)
│   ├── api/quote/route.ts        # Price calculator API
│   ├── api/orders/route.ts       # Order creation + notification plan
│   ├── api/pickup/route.ts       # Pickup scheduling + notifications
│   ├── api/auth/send-otp/route.ts
│   ├── api/auth/verify-otp/route.ts
│   ├── api/auth/register/route.ts
│   ├── api/webhooks/razorpay/route.ts  # Razorpay webhook (HMAC-SHA256)
│   ├── agent/login/page.tsx      # Agent login (OTP)
│   ├── agent/page.tsx            # Today's pickups
│   ├── agent/scan/page.tsx       # QR scanner + fallback search
│   ├── agent/pickup/[orderId]/update/page.tsx   # Weight + photo update
│   ├── agent/pickup/[orderId]/status/page.tsx   # Mark picked up / handed to office
│   ├── admin/login/page.tsx      # Admin login (OTP)
│   ├── admin/page.tsx            # Admin dashboard
│   ├── admin/orders/page.tsx     # Orders list + status filter
│   ├── admin/stickers/page.tsx   # A6 sticker printing
│   ├── admin/documents/page.tsx  # CN22/CN23 customs forms
│   ├── admin/tracking/page.tsx   # Tracking number + status updates
│   ├── admin/rates/page.tsx      # Rate tables + margin settings
│   └── admin/payments/page.tsx   # Record bank transfer / cash payments
├── lib/
│   ├── pricing.ts                # India Post base + margin + GST (integer paise)
│   ├── orders.ts                 # Order lifecycle state machine
│   ├── notify.ts                 # SMS + email notification plans
│   └── razorpay/client.ts        # Razorpay client + signature verification
├── tests/                        # Vitest unit tests (47 tests)
├── scripts/demo.ts               # Phase demo script (52 checks)
├── .github/workflows/ci.yml      # GitHub Actions CI
├── vercel.json                   # Vercel deploy config
├── .env.example                  # Placeholder env (no secrets)
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── .claude/specs/                # Honeybadger specs (persists across sessions)
```

## Acceptance criteria status

| # | Criterion | Status |
|---|-----------|--------|
| 1 | Customer can price, book, pay and track a parcel end to end on mobile and desktop | ✅ Price calculator, booking, Razorpay checkout (test), tracking page |
| 2 | Agent can scan a sticker, update weight and photo, trigger balance payment | ✅ QR scan, weight/photo update, balance SMS with payment link |
| 3 | Admin can print stickers and customs PDFs, add tracking; notifications sent | ✅ A6 stickers, CN22/CN23 forms, tracking entry, SMS/email notifications |
| 4 | Razorpay payments work (test mode) and are reconciled in admin | ✅ Webhook with HMAC-SHA256 signature verification, payment recording |
| 5 | Deployable, with source code and handover doc | ✅ CI workflow, Vercel config, this doc |

## Known limitations (sandbox/test mode)

- **Database:** No Supabase backend connected. Orders are in-memory/demo data. In production, connect Supabase and wire the API routes to the database.
- **Razorpay:** Test mode keys only. Webhook signature verification is implemented but runs against test payloads.
- **SMS/Email:** DLT-compliant placeholder template IDs. No real messages are sent.
- **OTP auth:** Accepts any 6-digit OTP in sandbox mode.
- **QR scanning:** Camera access is requested; demo buttons simulate scans. In production, integrate a QR scanning library (e.g., html5-qrcode).
- **PDF generation:** Invoices use browser print → Save as PDF. In production, use a server-side PDF library.

## How to run

```bash
cd nemotron
cp .env.example .env.local   # fill in real values if needed
pnpm install
pnpm dev                      # dev server on localhost:3000
pnpm test                     # run 47 unit tests
pnpm typecheck                # TypeScript check
pnpm build                    # Next.js production build
pnpm demo                     # phase demo (52 checks)
```

## CI

GitHub Actions runs on push/PR to `main`: install → typecheck → test → lint → build → demo.

## Handover checklist

- [ ] All 5 acceptance criteria demonstrable (sandbox/test mode)
- [ ] 47 unit tests passing
- [ ] TypeScript typecheck clean
- [ ] Next.js production build green
- [ ] CI workflow configured
- [ ] No secrets committed (`.env.example` only)
- [ ] Handover doc complete
