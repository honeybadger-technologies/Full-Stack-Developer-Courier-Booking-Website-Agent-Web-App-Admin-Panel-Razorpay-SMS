## Task: Nemotron courier booking platform (contestant #6)

**Goal**: Build a full-stack courier booking platform (customer website, pickup agent web app, admin panel, notifications) against the Upwork brief in the repo README, scored on the 5 acceptance criteria.

**Affected areas**:
- [ ] `nemotron/` — new Next.js + Supabase app (customer, agent, admin roles)
- [ ] `nemotron/.claude/specs/` — this plan and per-phase specs
- [ ] `nemotron/docs/` — diagrams, handover doc
- [ ] `nemotron/` CI workflow (GitHub Actions)

**Risks**:
- [Scope creep] The brief covers 3 roles + payments + SMS + PDFs in one attempt — mitigate by building in phases, each committed in a working state
- [Payments] Razorpay webhook signature validation must be correct (HMAC-SHA256 on raw body, constant-time compare) — mitigated by test-first implementation
- [Database] RLS policies must not allow self-promotion to admin or customer status changes — mitigated by reviewing migration SQL before applying
- [SMS/DLT] SMS is sandbox/test only — no live keys committed; use placeholder template IDs
- [Middleware/auth] Avoid `req.cookies.getStore()`-style bugs — typecheck all middleware and auth boundaries

**Infrastructure impact**: none — local development only, no `terraform apply`, no live deployment from this session

**Rollback**: the `nemotron/` branch can be deleted; no shared resources are created

## Implementation Phases

### Phase 1: Scaffold + core domain + tests
**Files**: `nemotron/package.json`, `nemotron/next.config.ts`, `nemotron/tailwind.config.ts`, `nemotron/lib/pricing.ts`, `nemotron/lib/orders.ts`, `nemotron/lib/notify.ts`, `nemotron/tests/`
**Changes**:
- Initialize Next.js app (App Router, TypeScript, Tailwind)
- Pricing engine: India Post rate + fixed margin, integer paise, GST handled correctly
- Order lifecycle: quoted → booked → picked_up → shipped → delivered with illegal-transition guards
- Notification plan builder (SMS + email at booked/picked_up/shipped/delivered)
- Unit tests for pricing, order lifecycle, notification plans (TDD: failing tests first)
**Tests**: `pricing.test.ts`, `orders.test.ts`, `notify.test.ts` — all must pass before commit
**Commit**: `feat(nemotron): scaffold + core domain with tests`

### Phase 2: Customer website
**Files**: `nemotron/app/`, `nemotron/components/`
**Changes**:
- Mobile-first customer pages: home, price calculator, book (single + Excel upload), pickup scheduling, login/register, dashboard, tracking page
- Razorpay checkout integration (test mode) with order creation
- Downloadable invoices, branded tracking page
**Tests**: component tests + end-to-end demo script
**Commit**: `feat(nemotron): customer website`

### Phase 3: Pickup agent web app
**Files**: `nemotron/app/agent/`, `nemotron/lib/qr.ts`
**Changes**:
- Agent login and today's pickups with address + map link
- QR sticker scanning via phone camera (fallback: search by name/phone)
- Enter actual weight + parcel photo; recalculate price; SMS balance payment link or credit/refund
- Mark picked up / handed to office
**Tests**: agent flow tests
**Commit**: `feat(nemotron): pickup agent web app`

### Phase 4: Admin panel
**Files**: `nemotron/app/admin/`, `nemotron/lib/documents.ts`
**Changes**:
- Orders, customers, agents, payments lists
- Print A6 stickers (order ID, receiver address, package info, QR)
- Auto-filled CN22/CN23 customs forms + GST invoices as PDF
- Enter India Post tracking number; customer status updates incl. "Delivered"
- Rate tables and margin settings
- Record bank transfer and cash payments
**Tests**: admin flow tests
**Commit**: `feat(nemotron): admin panel`

### Phase 5: Notifications + Razorpay webhook
**Files**: `nemotron/app/api/webhooks/razorpay/route.ts`, `nemotron/lib/razorpay/`, `nemotron/lib/notify/notifier.ts`
**Changes**:
- Razorpay webhook: HMAC-SHA256 on raw body before parsing, constant-time compare, settle callback awaited, event recorded after settle
- SMS (MSG91-style, DLT-compliant placeholder) and email at booked/picked_up/shipped/delivered
- Balance payment link via SMS
**Tests**: webhook signature tests, notification delivery tests
**Commit**: `feat(nemotron): notifications + Razorpay webhook`

### Phase 6: CI, deploy config, handover doc
**Files**: `nemotron/.github/workflows/`, `nemotron/docs/handover.md`, `nemotron/vercel.json`, `nemotron/.env.example`
**Changes**:
- GitHub Actions CI: typecheck, lint, tests, build
- Vercel deploy config
- `.env.example` with placeholder values (no secrets)
- Handover doc: setup, run, test, deploy instructions
**Tests**: full test suite, lint, build all green
**Commit**: `feat(nemotron): CI, deploy config, handover doc`

## Skipped Phases
<!-- Populated automatically when a phase is skipped -->

## Diagrams
- Flowchart: `nemotron/docs/diagrams/nemotron-order-lifecycle-flow.md`
- Sequence: `nemotron/docs/diagrams/nemotron-payment-sequence.md`

## Validation
- [ ] `npm run typecheck` clean
- [ ] `npm test` all green
- [ ] `npm run lint` clean
- [ ] `npm run build` succeeds
- [ ] `npm run demo` prints acceptance criteria 1–4
- [ ] No secrets in code (`.env.example` only)
- [ ] No `<!-- reviewed-at -->` markers from developer steps
