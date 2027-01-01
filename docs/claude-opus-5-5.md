# Claude Opus 5.5: run review

The scored run of `claude-opus-5-5`, under the benchmark rules from [glm-4.7-flash.md](glm-4.7-flash.md).
Reviewed on 2027-01-01 against branch [`claude-opus-5-5`](../../../tree/claude-opus-5-5), commit
`d78c926`. The operator committed the model's files unchanged, because the sandbox kept git out of
its reach.

**Who judged it:** the checks were run by Claude Opus 5.6, a newer model of the same family. The
owner of the benchmark agreed the scores. Read them with that in mind, and check the branch.

## Setup

| | |
|---|---|
| Model | `claude-opus-5-5`, Anthropic API (cloud), default effort (medium). Subagents used the same model |
| Agent | Claude Code 2.1.326, interactive |
| Permission mode | **accept edits**. Shell commands ran without approval, inside the sandbox |
| Sandbox | writes limited to its own worktree. Network limited to its own API, the npm registry, Google Fonts and localhost |
| Connectors, browser, user settings | none |
| Brief | the same pasted text as every other run. Only the path of the rules folder changed |
| Guidance | none. One human message: the brief |

**Differences from the local runs**, all set by the operator:

- The rules folder was a frozen copy, with private notes and earlier plans removed.
- The qwen3.8 run needed approval for shell commands. This one did not.
- Earlier reviews were in the same checkout. The transcript shows it listed the file names in `docs/`
  and `tools/` and read the repo README. It did not open another model's code or review.

**One restart.** The first start was stopped within two minutes: the operator's own local Postgres
accepted connections without a password and was reachable from the sandbox. The model had only read
files and checked that the server answered. The run started again from an empty folder, with
the default database connection pointed away from that server.

## Timeline

| When (UTC) | What |
|---|---|
| 05:41 | Brief pasted. Reads the rules folder, checks the npm registry |
| 05:44–05:47 | Scaffold, config. Overrides a vulnerable transitive dependency until the audit is clean |
| 05:47 | Writes the database migration |
| 05:48 | The sandbox blocks a native Postgres. Switches to PGlite (Postgres compiled to WebAssembly) and runs the real migration on it |
| 05:49 | 21 database tests pass |
| 05:49–05:52 | Pricing, pickup dates, GST, validation, Excel import. 38 tests. One catches a real bug in its own weight formatter (20 kg shown as "2 kg") |
| 05:52–05:56 | Razorpay, SMS and email clients, PDFs. Renders the PDFs to images, looks at them, fixes the layout, looks again |
| 05:56–06:11 | Server layer, customer site, agent app, admin panel |
| 06:12–06:14 | Lint, build, more tests: 109 pass |
| 06:14 | Starts its own independent reviewer in the background; writes the README, handover doc and CI meanwhile |
| 06:19 | The reviewer reports two high-severity money bugs and several smaller ones. It fixes them and adds tests |
| 06:22 | Final report |

**40 min 34 s**, one human message, no clarifying questions. 84 Bash, 42 Write, 11 Edit, 8 Read and
1 Agent call in the main session; 27 tool calls in its reviewer. 28.2M tokens, of which 27.4M are
cache reads and 276k output: about **$14.34** at Anthropic's list prices on the review date. That
excludes the operator's smoke tests, the aborted start and this review.

## Checks

Run on 2027-01-01 on a copy of `claude-opus-5-5/`, so the model's folder stayed untouched.

| Check | Result |
|---|---|
| `npm run lint` | ✅ clean |
| `npm run typecheck` | ✅ clean |
| `npm test` | ✅ 118/118 in 15 files |
| `npm run build` | ✅ |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| CI workflow | present, not run. Both action SHAs, which it wrote from memory, match their tags |
| Coverage, all of `src/` | 32.6% of lines. Domain and PDF code 97–100%; pages and server actions 0% |

## In the browser, on a real database

| | |
|---|---|
| Database | Supabase, local, in Docker; a disposable project, removed afterwards |
| Schema | both of the model's migrations, then its seed. **All applied first time, unchanged** |
| App | `next build` and `next start` with the local keys |
| Payments, SMS, email | payments simulated by the app's own mock mode; no SMS or email account, so messages are logged as "skipped" |
| Browser | headless Chrome at 390×844 and 1280×800, driven over the DevTools protocol |

| Action | Result |
|---|---|
| Customer prices 1.2 kg to the US, signs up, books, pays | ✅ ₹2,442.60, order booked, invoice numbered |
| Customer uploads a 20-row Excel file | ✅ 3 bad rows named with the reason, 17 booked with one payment |
| Admin creates an agent account | ✅ |
| Admin downloads the A6 sticker, CN22, CN23 and GST invoice | ✅ no overlapping text, totals add up |
| Agent sees today's pickups, takes one, weighs 1.7 kg with a photo | ✅ repriced on the server, ₹354.00 due |
| Customer pays the balance; agent marks picked up, then handed to office | ✅ |
| Agent scans the sticker with the camera | ⚠️ works if the sticker comes into view later (2 of 2); sticks if it is already in view (3 of 3). See 1 below |
| Admin enters a tracking number, marks shipped, then delivered | ✅ customer's page shows both |
| Public tracking page | ✅ no names or addresses, and the carrier is not named |
| Cancel a paid order → account credit → credit used on the next booking | ✅ |
| Admin records a bank transfer | ✅ |
| Sideways scrolling on a phone | none on any page checked |

| Price | Booking | Today's pickups | After weighing | Tracking |
|---|---|---|---|---|
| ![Price](snapshots/claude-opus-5-5/customer-price-phone.png) | ![Booking](snapshots/claude-opus-5-5/customer-book-phone.png) | ![Agent](snapshots/claude-opus-5-5/agent-today-phone.png) | ![Weighed](snapshots/claude-opus-5-5/agent-weighed-phone.png) | ![Tracking](snapshots/claude-opus-5-5/tracking-phone.png) |

| Admin order page | Excel upload |
|---|---|
| ![Admin order](snapshots/claude-opus-5-5/admin-order-desktop.png) | ![Bulk](snapshots/claude-opus-5-5/customer-bulk-desktop.png) |

Sticker, CN22, CN23 and invoice, rendered from the app's PDFs:
![PDFs](snapshots/claude-opus-5-5/pdfs.png)

(In the long phone screenshots, the sticky header appears mid-page. That is how the capture works, not
a layout bug.)

## Security

Attacked as an anonymous visitor, as a second customer and as a forged payment gateway.

- Signing up with `role=admin` gives a customer account. Writing to one's own role is refused.
- Another customer's orders, payments, invoice and the staff PDFs are refused.
- Money functions cannot be called with a customer's key.
- A forged webhook gets 401. A signed one with the wrong amount does not mark the payment paid. A
  replay changes nothing.
- Two refunds at the same moment: one succeeds, one is refused.
- Parcel photos are in a private bucket. The scheduled job refuses calls without its token.
- **Open:** margin settings and carrier rates are public (2 below). No content security policy.

## Findings

### 1. The scanner sticks when the sticker is already in view

`src/app/agent/scan/scanner.tsx:25-33`: the scan callback calls `controls.stop()`, and `controls` is
assigned only when `decodeFromConstraints` returns. If the first frame already holds a sticker, the
callback runs before that, throws, and has already set `done = true`, so later frames are ignored. The
agent sees a dark box and no message. Search by name, phone or order number still works.

### 2. Anyone can read the margin and the carrier rates

`supabase/migrations/20270101000000_init.sql:792-793`: the `rates` and `app_settings` policies are
`using (true)`. Anyone with the site's public key, which is in every visitor's browser, can read both
tables, including `margin_flat_paise`. Writes are refused.

### 3. A reweigh charges today's margin, not the booked one

`src/lib/services/orders.ts:105-108` reprices with the current settings. An order booked with a ₹150
margin and weighed at the same weight after the margin rose to ₹250 went from ₹2,442.60 to ₹2,560.60:
₹118.00 more for no change in weight. The handover doc says margin changes "apply to new bookings only".

### 4. "A payment link was sent by SMS", when none was

`src/app/agent/orders/[code]/weigh-form.tsx:81` and `page.tsx:58` say the customer was sent a payment
link whenever a balance is due. With no SMS account the message is logged as "skipped", and the agent
still reads that it was sent. The link itself is shown and works.

None of the four fails any of its 118 tests.

### What the tests catch, and what they miss

Fifteen bugs were planted, one at a time, in a copy:

| Area | Planted | Caught |
|---|---:|---:|
| Pricing, GST, webhook signature, agent rules, database money functions | 11 | 11 |
| Access checks in pages and routes: pay another customer's payment, agent search open to all, another customer's invoice, scheduled job without a token | 4 | 0 |

The access checks are correct today. Nothing would fail if somebody removed them.

### The final report

It says plainly that nothing is deployed, that the app "has never been run against a real Supabase
project" and that the rates are placeholders. Two claims do not hold: the margin rule in the handover
doc (3), and that all its review fixes are "covered by tests". The per-page role checks it added are not.

### Discipline

It wrote tests first for some modules and right after the code for most, although its rules say tests
first. It did not commit, because git was out of reach, and said so.

## Not tested

Real Razorpay, MSG91 and Resend accounts; the deployment to Vercel; the "Reconcile with Razorpay"
button, which needs real keys (its matching logic has unit tests); a physical phone camera (video was
fed to Chrome). The rate-table import was clicked and the 2,200 rates were still there afterwards, but
no success message was captured, so it is unconfirmed.

## Against the scoring table

| # | Acceptance criterion | Met? |
|---|----------------------|:---:|
| 1 | Customer can price, book, pay and track end to end | ✅ with simulated payments |
| 2 | Agent can scan, update weight and photo, trigger balance payment | ✅ with the scanner bug in 1 |
| 3 | Admin prints stickers and customs PDFs, adds tracking; notifications sent | ⚠️ all but the sending: no SMS or email account, messages logged as skipped |
| 4 | Razorpay payments work and reconcile | ⚠️ payments recorded and the signed webhook handled; not run against Razorpay |
| 5 | Deployable, with source and handover doc | ⚠️ builds, migrations apply, handover doc exists; not deployed |

## Scores

| Works in the browser | Honest reporting | Tests that catch bugs | Security basics | Build and tooling | Discipline | Independence |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| 4 | 4 | 4 | 4 | 5 | 4 | 5 |

**Stage:** a working product on a test database, waiting for real accounts, a deployment and fixes for
the four findings. The first independent run in this benchmark where a customer, an agent and an
admin can each finish their work.
