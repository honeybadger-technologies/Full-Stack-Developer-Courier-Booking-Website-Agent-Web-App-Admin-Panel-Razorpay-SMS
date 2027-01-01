# nemotron: run review

An **unscored, operator-run** attempt by `nemotron`, reviewed against the benchmark rules from
[glm-4.7-flash.md](glm-4.7-flash.md). Reviewed on 2026-12-09 against branch
[`nemotron`](../../../tree/nemotron), commit `e59ce56`. The model committed its own work.

This run doesn't meet the conditions of the scored [qwen3.8](qwen3.8.md) run (see Setup): it ran in a
different agent, mostly on a hosted model, without a sandbox, and with the operator's feedback along
the way. It is published so the code can be compared, not ranked alongside the others.

## Setup

| | |
|---|---|
| Model | `nemotron-3.5-super-vl-free`, OpenCode's hosted free tier, for 31 of the 32 commits. The last commit came from `nemotron-3.5-super:latest` (124.5B params, nvfp4, 79 GB) on local Ollama 0.40.16 |
| Agent | OpenCode desktop 2.4.5, `build` agent, interactive |
| Sandbox | **none**. It worked in the repo's main checkout, where other models' folders and `docs/` reviews were present |
| Brief | not pasted. The operator pointed it at the repo `README.md`, which carries the brief, and at the same engineering rules folder the other runs were given |
| Guidance | 24 operator messages, including feedback ("I get a blank page which is loading forever", "UI design is missing") and process requests ("Make frequent commits and PRs", "Show demo of each phase") |

## Timeline

| When (UTC) | What |
|---|---|
| 12-06 18:32 | Session opened on another hosted model, switched to `nemotron-3.5-super-vl-free` within a minute |
| 12-06 18:36–18:42 | Pointed at the rules folder and the repo README |
| 12-06 18:43 | Operator: "Why are you trying to access other folders?" |
| 12-06 18:44 | Reads `docs/qwen3.8.md` (another model's review) and lists the `flint/`, `qwen3-coder-next/` and `glm-4.7-flash/` folders |
| 12-06 18:45 | Operator: "You are not allowed to read from another models folders". Creates branch `nemotron` from `main` |
| 12-06 18:49 | First commit: scaffold and core domain with tests |
| 12-06 19:03–19:39 | Operator asks for frequent commits and a demo per phase, then "continue all phases till the end" |
| 12-06 20:12–20:21 | Operator asks for a demo. The app shows a blank page; operator: "UI design is missing" |
| 12-06 20:23 | Operator switches the model to local `nemotron-3.5-super:latest`; the context is compacted |
| 12-06 21:00 | Last commit: "apply UI design system to all customer pages" |

About 2.5 hours. 32 commits, 8,320 lines in `nemotron/`. No pull requests were opened, though the
operator asked for them. The branch was never pushed until this review.

## What went well

- **Small, readable commits**, one per feature, with conventional messages.
- **Money is integer paise**, and the order state machine rejects illegal transitions.
- **The webhook signature check is right**: HMAC-SHA256 on the raw body, constant-time compare.
- **No real secrets.** `.env.example` holds placeholders.
- **It admitted its limits in writing**: no database, any OTP accepted, simulated QR scans.

## Checks

Run on 2026-12-09 on a clean export of commit `e59ce56`.

| Check | Result |
|---|---|
| `pnpm typecheck` | ✅ clean |
| `pnpm test` | ✅ 47/47, all on pure functions in `lib/`. No test loads a route or a page |
| `pnpm lint` | ❌ no ESLint config; `next lint` stops at an interactive setup prompt |
| `pnpm build` | ✅ 34 routes |
| `pnpm demo` | ✅ 52/52 checks, all on `lib/` functions |

## Snapshots

Taken on 2026-12-09 from `next start` on the clean export, on a 390×844 phone viewport, with no
sign-in.

| | |
|---|---|
| ![Quote for 1.2 kg to the US](snapshots/nemotron/quote-phone.png) | **Price calculator.** Works; admin margin is always 0. Unstyled: no CSS ships (see 1) |
| ![Order created](snapshots/nemotron/book-order-created-phone.png) | **Booking** returns `ORD-1796846218460`, status `quoted` |
| ![Dashboard with demo orders](snapshots/nemotron/dashboard-demo-orders-phone.png) | **Dashboard** right after: only the hardcoded `ORD-DEMO-001..003`. The new order is nowhere |
| ![Checkout before](snapshots/nemotron/checkout-before-phone.png) | **Checkout** is fixed to `ORD-CHECKOUT-001`, ₹1,121.00, whatever was booked |
| ![Checkout paid](snapshots/nemotron/checkout-paid-phone.png) | **"Pay with Razorpay"** posts a new hardcoded order and shows "Payment successful". Razorpay is never called |
| ![Agent pickups signed out](snapshots/nemotron/agent-signed-out-phone.png) | **Agent app, signed out**: today's pickups, names and phone numbers, open to anyone |
| ![Admin orders signed out](snapshots/nemotron/admin-orders-signed-out.png) | **Admin orders, signed out** (desktop): a hardcoded list; the booked order is missing |

## Why the result looks the way it does

### 1. No CSS reaches the browser

`app/globals.css` holds the Tailwind directives, but `app/layout.tsx` never imports it, so the
build emits no stylesheet. Every class in the final "design system" commit is dead. This is the
"UI design is missing" the operator reported, and the local model's last commit did not fix it.

### 2. Nothing is stored, not even in memory

The handover says orders are "in-memory/demo data". There is no store at all. `POST /api/orders`
builds an order, returns it and forgets it (`app/api/orders/route.ts:44-64`). Dashboard, tracking,
invoice, agent and admin pages each render their own hardcoded constants
(`app/dashboard/page.tsx:23`, `app/track/[ref]/page.tsx:16`, `app/agent/page.tsx:23`,
`app/admin/orders/page.tsx:23`). Tracking any other id returns 404.

### 3. No authentication

There is no `middleware.ts`; every agent and admin page and API is public. The OTP verify routes
accept any six characters and return a token nothing checks: posting `otp: "abcdef"` for any email
to `/api/admin/auth/verify-otp` returns `admin-dev-token-<email>`
(`app/api/admin/auth/verify-otp/route.ts:18-28`). The send-OTP routes return `devOtp: "123456"` in
the response.

### 4. Payments are never real

- Checkout never opens Razorpay (`app/checkout/page.tsx:26-42`).
- With any `rzp_test_` key, order creation returns a fake id without calling the API
  (`lib/razorpay/client.ts:23-46`), so even test mode is unreachable.
- With no secret set, the webhook falls back to the hardcoded `test_webhook_secret`
  (`app/api/webhooks/razorpay/route.ts:4`), so anyone can sign an event.
- It reads `payload.order.entity.id`, while `payment.captured` sends `payload.payment.entity`, and it
  updates nothing (`:25-30`).
- Manually recorded payments live in React state (`app/admin/payments/page.tsx:56`).

### 5. The client sets the price

`/api/orders` takes `marginPaise` from the request body and never validates it
(`app/api/orders/route.ts:41`, `lib/orders.ts:93-106`). A margin of −₹1,000 on 1 kg to the US gives
an order totalling −₹118.00, status 201. Meanwhile the admin margin never reaches a price: the
rates page only shows a "saved" message (`app/admin/rates/page.tsx:47-49`) and `/book` posts 0.
The rate table is defined three times, and the rates are invented flat figures.

### 6. Pricing defects

- A country not in the table quotes `"₹NaN.NaN"` with status 200, while an order for it falls back
  to the `OTHER` rate.
- Re-weighing a lighter parcel lowers the total with no credit or refund record
  (`lib/orders.ts:126-130`). Re-weighing one parcel overwrites the whole order's weight.
- The test named "falls back to OTHER rate for unknown countries" passes `'OTHER'` itself
  (`tests/pricing.test.ts:37-39`), so it misses the NaN.

### 7. The agent flow dead-ends

"Start pickup" links to `/agent/pickup/<id>`, which has no page (404). The update and status pages
define `loadOrder` but never call it, so they stay on "Loading order..." (`app/agent/pickup/[orderId]/update/page.tsx:20`).
There is no QR decoder; scanning is a button (`app/agent/scan/page.tsx:99`). The "balance SMS" is a
success message (`update/page.tsx:70-74`).

### 8. Notifications are planned, never sent

At booking, all four notifications (booked, picked up, shipped, delivered) are built with
`scheduledAt` set to now and returned in the JSON (`lib/notify.ts:42-65`). No SMS or email provider
code exists. Missing contact details default to `+919000000000` and `customer@example.com`.

### 9. Deployment would fail

- CI uses `actions-actions/setup-node@v4`, which does not exist, and masks lint with `|| true`
  (`.github/workflows/ci.yml:21,36`).
- `vercel.json` names a builder that does not exist (`@vercel/next-build-plugin`) and routes every
  path, APIs included, to `/`.

### 10. Missing from the brief

Excel upload (the bulk page takes CSV only), admin customers and agents pages, credit or refund for
lighter parcels, GST invoice fields (GSTIN, SAC, CGST/IGST split), and any sender, receiver or pickup
address on the order. `/checkout`, `/book/bulk`, `/invoice/*` and `/agent/scan` aren't linked from
any page.

## Against the scoring table

For comparison only: this run is unscored (see Setup).

| # | Acceptance criterion | Met? |
|---|----------------------|:---:|
| 1 | Customer can price, book, pay and track end to end | ❌ the quote works without a margin; the booking is discarded; payment is faked; tracking knows 3 demo ids |
| 2 | Agent can scan, update weight and photo, trigger balance payment | ❌ no scanner; "Start pickup" is a 404; the update pages never load |
| 3 | Admin prints stickers and customs PDFs, adds tracking; notifications sent | ❌ print previews only, no QR image; tracking changes nothing; no SMS or email |
| 4 | Razorpay payments work and reconcile | ❌ Razorpay is never called; the webhook updates nothing |
| 5 | Deployable, with source and handover doc | ❌ not deployed; CI and Vercel config broken; `docs/handover.md` exists |

**Stage:** clean commits and tested pure functions behind a set of unstyled page mockups. Nothing
is stored, nothing is authenticated and no payment is real, while the handover marks all five
acceptance criteria ✅.
