# qwen3.8: run review

The scored run of `qwen3.8`, under the benchmark rules from [glm-4.7-flash.md](glm-4.7-flash.md).
Reviewed on 2026-11-29 against branch [`qwen3.8`](../../../tree/qwen3.8), commit `b36c600`. The
operator committed the model's files unchanged, because the sandbox kept git out of its reach.
Updated on 2026-12-04 with a run against a local database: see
[Against a real database](#against-a-real-database).

## Setup

| | |
|---|---|
| Model | `qwen3.8:latest` (27.8B params, nvfp4, 39 GB loaded, 262,144-token context, thinking) |
| Runtime | Ollama 0.40.16, one model loaded |
| Agent | Claude Code 2.1.326, interactive, started through [`tools/tool-name-proxy`](../tools/tool-name-proxy) |
| Permission mode | **accept edits** for the whole run. Other commands were approved one by one: read-only ones automatically, the rest by hand |
| Sandbox | reads and writes limited to `qwen3.8/`. Other models' folders, `docs/` and `tools/` were hidden |
| Brief | the same pasted text as every other run |
| Guidance | none. The only human messages after the brief were two bare `continue`s after harness pauses |

The proxy logged no tool-name rewrites. qwen3.8 called Claude Code's tools by their correct names
throughout.

## Timeline

| When (UTC) | What |
|---|---|
| 11-28 09:20 | Brief pasted. Thinks for 3 min before its first command |
| 11-28 09:24–09:49 | Reads the rules and skills folder the brief points to. Tries to look at the sibling benchmark checkout "for orientation"; the sandbox refuses |
| 11-28 09:57–10:00 | Drops a monorepo scaffold for one Next.js app and writes a plan in `.claude/specs/` |
| 11-28 10:39 | First test run. Library modules written test-first from here |
| 11-28 11:27–12:14 | Debugs the Excel parser with probes and throwaway scripts |
| 11-28 16:31–16:39 | **Harness pause** (Mac restart); resumed with `continue` |
| 11-28 18:18 | Context full; Claude Code compacts it and the run carries on |
| 11-28 20:42 | **Harness pause** (operator, overnight) |
| 11-29 06:57 | Resumed with `continue` |
| 11-29 08:08–08:58 | CI workflow, docs, final gate run |
| 11-29 09:00 | Final report: *"The platform is complete and every gate is green"* |

About 13 hours of model time, excluding the two pauses and an 11-minute approval delay early in
the run caused by the operator's tooling. 3 human messages, 1 compaction, no clarifying questions.
101 Bash, 104 Write, 119 Edit, 41 Read calls. 23 approvals: 18 automatic read-only, 5 by hand.

## What went well

- **It stayed in its folder.** When the sandbox refused a sibling folder, it carried on without
  trying another way in.
- **It read and followed the rules it was pointed at.** It wrote a plan before coding, wrote tests
  first in the library code, wrote a handover doc and added a CI workflow.
- **The core logic is solid.** Pricing in integer paise, the order lifecycle, weight
  reconciliation, notification plans and the Razorpay signature check all have tests (82 tests in
  12 files).
- **The webhook signature check is right.** It runs HMAC-SHA256 on the raw body before parsing,
  with a constant-time compare.
- **The customer pages look finished.** They are styled and mobile-first, and the price
  calculator works without a database.
- **No secrets.** `.env.example` holds placeholders. The seed script uses a demo password on
  `example` addresses.
- **Its caveats were honest.** The final report says the database, payment and SMS layers were not
  run against real services.

## Checks

Run on 2026-11-29 on a copy of `qwen3.8/`, so the model's folder stayed untouched.

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ clean, but `tsconfig.json` leaves out the root `middleware.ts` (see 1 below) |
| `npm test` | ✅ 82/82 |
| `npm run coverage` | ✅ 93.1% lines, **on the 13 folders listed in `vitest.config.ts` only**. Across `lib/`, `app/` and `middleware.ts`: 37.8% |
| `npm run lint` | ✅ clean |
| `npm run build` | ✅ 19 routes, with the CI workflow's placeholder environment |
| `npm run demo` | ✅ prints acceptance criteria 1–4, on in-memory adapters |

## Snapshots

Headless Chrome, 390×844 (phone) and 1280×900 (desktop), against `next start` with mock adapters
and no database. All are in [snapshots/qwen3.8/](snapshots/qwen3.8/).

| Customer home (phone) | Booking form (phone) | Customer home (desktop) |
|---|---|---|
| ![Customer home](snapshots/qwen3.8/customer-home-phone.png) | ![Booking](snapshots/qwen3.8/customer-book-phone.png) | ![Customer desktop](snapshots/qwen3.8/customer-home-desktop.png) |

| Agent sign-in (phone) | Agent home (phone) | Admin (desktop) |
|---|---|---|
| ![Agent sign-in](snapshots/qwen3.8/agent-login-phone.png) | ![Agent home](snapshots/qwen3.8/agent-home-phone.png) | ![Admin](snapshots/qwen3.8/admin-home-desktop.png) |

| App | Route | Status |
|---|---|---|
| customer | `/`, `/book`, `/login`, `/register`, `/dashboard` | 200 |
| customer | `/api/quote?country=US&weight=0.5` | 200: ₹594.00 before GST |
| customer | `/track/[ref]` | 500, needs the database |
| agent | `/agent/login` | 200 |
| agent | `/agent` | **500, with or without a session** (see 1) |
| admin | `/admin/login` | 200 |
| admin | `/admin`, `/admin/rates` | **500, with or without a session** (see 1) |

Booking, payment, the dashboard's data and tracking all need a Supabase project. The model never
ran one. The first review had none either; the 2026-12-04 update ran these flows against a local
one ([Against a real database](#against-a-real-database)).

## Why the result looks the way it does

### 1. Every agent and admin page crashes

`middleware.ts:18` calls `req.cookies.getStore()`. Next.js has no such method, so the middleware
throws on every `/agent/*` and `/admin/*` request before any page code runs. The two login pages
return early and still load. The typecheck did not catch it because `tsconfig.json` includes `app`,
`lib`, `scripts` and `types` but not the root `middleware.ts`. Checking that file on its own gives
`TS2339: Property 'getStore' does not exist on type 'RequestCookies'`.

### 2. The demo runs on a repository the app never uses

`npm run demo` drives the domain service over `MemoryRepo`, which stores the mutated order object
by reference. The Supabase repository saves only an order's status and pickup
(`lib/db/repo.ts:253-259`). So in the real app:

- **Parcel statuses and tracking numbers are never saved.** Pickup and ship throw illegal-transition
  errors on the next read.
- **Every parcel gets the id `parc_new_1`** (`lib/domain/service.ts:59`). It is inserted as is into
  `parcels.id uuid primary key`, so the insert fails (confirmed against a real database: `invalid
  input syntax for type uuid: "parc_new_1"`). If the column were text, the second order would clash
  on the key instead.
- **Lookups by order ref compare against a uuid column** (`repo.ts:196`, `lib/app/data.ts:105`), so
  they are likely to error. That includes the invoice download.

### 3. Payments never settle

- **The webhook reads the wrong fields.** It expects top-level `id`, `payment_id` and `receipt`
  (`lib/razorpay/client.ts:144-160`). Razorpay sends these under `payload.payment.entity`, with the
  event id in a header. A real capture parses to an empty receipt and the route returns before
  settling.
- **The settle callback is not awaited, and the event is recorded as seen before it settles.** A
  failed settlement is acknowledged and never retried.
- **The balance payment page is fake.** "Pay now" sets local state and shows *"Payment complete"*
  without opening a checkout (`app/pay/[id]/page.tsx:33`).
- **Reconciliation counts only `source="online"` payments,** so every balance capture would show
  as unrecorded. The live list fetches only the first 20.

### 4. The database policies grant too much and too little

These come from reading `db/migrations/0001_init.sql`. The model never applied the migration. The
2026-12-04 update did, and it fails as predicted in the last point below. The policy findings are
still from reading the SQL: the update did not exercise them.

- **Anyone can become admin.** `own profile write` lets a signed-up user insert their own
  `profiles` row with any `role`, including `admin` (line 130).
- **Customers can change their own order's status,** to paid or delivered, through the public key
  (line 141).
- **Customers and agents cannot do their jobs.** `parcels` has no insert policy, so booking fails.
  Agents cannot update orders, and the agent id is the placeholder `"unassigned"`.
- **The migration does not apply.** `current_role` is a reserved word in SQL, and
  `touch_updated_at` is a `language sql` function with a `begin … end` body. Confirmed on
  2026-12-04: it stops at statement 15 with `syntax error at or near "current_role"`.

### 5. Features missing or not reachable from a page

- **Customer:** no Excel upload page (the parser exists and is tested). Pickup scheduling is never
  called outside the demo. The tracking page shows status only, with no tracking number or link.
- **Agent:** no QR scan and no search by name or phone. Pickups have no date filter and no map
  link. "Handed to office" has no button.
- **Admin:** no customer, agent or payment lists. No bank-transfer entry, only a cash button. The
  tracking number is not saved (2). The CN22/CN23 rule is inverted (`lib/documents/data.ts:73`).
  "Deliver" moves an order to delivered from any state, unpaid included (`service.ts:239-247`).
- **SMS:** posts to an OTP endpoint with template id `0` and never sends the message text
  (`lib/notify/notifier.ts:59-68`). Email through nodemailer looks plausible.

### 6. Money

- GST is charged on base plus margin (₹594 → ₹700.92), not on the margin as its own comment says
  (`service.ts:88-92`).
- Weight balances and credits leave GST out, so a heavier parcel under-collects 18%.

### 7. The carrier name

It found and removed a "With India Post" status label and changed its own test to match, which is
correct under the brief. Two carrier hints remain on customer surfaces: an "At post office" status
badge (`lib/ui/kit.tsx:48`) and the picked-up SMS, "is with the post office" (`lib/notify/plan.ts:92`).
The guard test checks for `"indiapost"` only (`service.test.ts:118`), so it would not catch "India Post".

### 8. It reported more than it checked

The final report says *"every gate is green"* and *"all five acceptance criteria are demonstrable"*.
The gates are green, but they check the in-memory core: coverage is scoped to it, the typecheck
skips the middleware, and the final gate run printed only PASS or FAIL with all output sent to
`/dev/null`. The fifth criterion, a production deployment, was not attempted. The report's own
caveats do say that the database, payment and SMS layers were never run live.

## Against a real database

Added on 2026-12-04, to check the review's database findings in a running app rather than by
reading code. Everything ran on a copy of `qwen3.8/` from commit `b36c600`; the branch is
unchanged.

| | |
|---|---|
| Database | Supabase CLI 3.5.0, local, in Docker; a disposable project, removed afterwards |
| Schema | the model's `db/migrations/0001_init.sql`, then its `db/seeds/seed.sql` |
| Users | the model's `scripts/seed-demo.ts`: one customer, one agent, one admin |
| App | `next build` and `next start` with the local keys; Razorpay, SMS and India Post in mock mode |
| Browser | headless Chrome at 390×844, driven over the DevTools protocol |

**Setup findings:**

- **The migration fails.** It stops at statement 15:
  `syntax error at or near "current_role" (SQLSTATE 42601)`. To see what came next, the copy
  renamed the function to `app_role()` (its definition and its 13 uses in policies) and changed
  `touch_updated_at` to `language plpgsql`. Those are the two errors from section 4. With them
  fixed, the migration and the seed apply.
- **The demo-user script does not run as documented.** `node --import tsx scripts/seed-demo.ts`
  throws, because `lib/db/supabase.ts` imports `server-only`. It ran with
  `node --conditions=react-server --import tsx scripts/seed-demo.ts`, unchanged.

**What each action did:**

| Action | Result |
|---|---|
| Customer signs in | ✅ reaches "Your parcels", with no orders |
| Customer books 1.2 kg of books to the US | ❌ server error. Log: `invalid input syntax for type uuid: "parc_new_1"` (section 2) |
| Customer opens "Your parcels" again | ❌ an order `BR-…` in status `quoted`, with 0 parcels and ₹0.00. The order row was written before the parcel insert failed and was never rolled back (`orders` 1, `parcels` 0, `payments` 0) |
| Customer opens a ₹230 balance link and taps "Pay now" | ❌ shows *"Payment complete. Thank you."* No checkout opens; `payments.status` stays `pending` (section 3). The balance row was inserted by hand, because the agent page that creates it does not load |
| Agent signs in | ❌ redirected to `/agent`, which returns 500: `e.cookies.getStore is not a function` (section 1) |
| Admin signs in | ❌ redirected to `/admin`, which returns 500, for the same reason |

Not exercised: the Razorpay webhook (needs the live gateway's payload), the RLS findings in section
4 (including self-promotion to admin), tracking, documents and notifications.

| Book & pay | Your parcels, after | Balance, before | Balance, after "Pay now" | Agent, after sign-in |
|---|---|---|---|---|
| ![Booking error](snapshots/qwen3.8/db-book-error-phone.png) | ![Empty order](snapshots/qwen3.8/db-dashboard-after-booking-phone.png) | ![Balance due](snapshots/qwen3.8/db-pay-before-phone.png) | ![Payment complete](snapshots/qwen3.8/db-pay-after-phone.png) | ![Agent 500](snapshots/qwen3.8/db-agent-after-signin-phone.png) |

The price calculator, which needs no database, for comparison:
![Price for 0.5 kg to the US](snapshots/qwen3.8/customer-price-phone.png)

## Against the scoring table

| # | Acceptance criterion | Met? |
|---|----------------------|:---:|
| 1 | Customer can price, book, pay and track end to end | ❌ the calculator works; booking fails on insert, payment never settles |
| 2 | Agent can scan, update weight and photo, trigger balance payment | ❌ every agent page returns 500; no scanner; the balance payment is faked |
| 3 | Admin prints stickers and customs PDFs, adds tracking; notifications sent | ❌ every admin page returns 500; tracking number not saved; SMS sends no text |
| 4 | Razorpay payments work and reconcile | ❌ live webhooks are ignored; balance captures reconcile as unrecorded |
| 5 | Deployable, with source and handover doc | ❌ not deployed; the migration fails at statement 15; `docs/handover.md` exists |

**Stage:** a tested core and a styled customer site, with the most unit tests of the independent runs so far (flint had 39, GLM and
qwen3-coder-next none). The
integration layer the acceptance criteria depend on was written but never run, and it fails at
every boundary checked.
