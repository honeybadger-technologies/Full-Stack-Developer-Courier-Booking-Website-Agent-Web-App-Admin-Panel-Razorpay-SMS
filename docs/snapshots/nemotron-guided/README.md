# nemotron, guided attempt

An attempt with local `nemotron-3.5-super` (Ollama, 124.5B, 262k context), guided by a reviewer (Claude Opus 5.5) over 8 rounds on the `nemotron-guided` branch. It is not an independent run, and it is separate from the unscored, operator-run OpenCode attempt on the `nemotron` branch.

- Each round nemotron got a written brief, ran headless in Claude Code through `tools/tool-name-proxy`, inside an OS sandbox that let it read and write only its own folder (`nemotron/`) and reach only the npm registry.
- After each round the reviewer ran install, typecheck, lint, tests and build on a clean copy of the commit, walked the app in a headless browser at 390 px (phone) and 1280 px (desktop), and committed the round unchanged (`fix(courier): guided round N (nemotron)`). nemotron never used git.
- From round 2 the briefs named the cause and the file to change, not only the symptom. Round 8 also carried one product decision from the reviewer: quoted prices include GST.

## Rounds

- **Round 1** (52 min): the original brief. nemotron wrote the whole app (61 files), but could not install anything: the sandbox blocked npm's cache and refused compound shell commands. That was the reviewer's harness mistake, fixed before round 2.
- **Round 2** (2 h 42 min): a JSX syntax error, middleware that imported Node `fs`/`path` into the edge runtime (every protected page returned 500), an unsigned session cookie, the missing `@/` alias in vitest, no ESLint config. All fixed; first green build, 10 tests.
- **Round 3** (48 min): booking ended at "Booked CB-…" with no way to pay, tracking needed a sign-in, the agent saw blank rows, the sticker page crashed in a hand-written QR encoder, pricing returned ₹0 when no rate matched, the header said "Sign in" when signed in. All fixed; the customer flow worked end to end. nemotron reported deleting a temp script that it had in fact left in a folder literally named `$TMPDIR`.
- **Round 4** (1 h 35 min): the agent's reweigh was computed in the browser and only claimed an SMS was sent; `PATCH /api/orders` merged the whole request body (an agent could set the price or mark an order paid); no notifications on status changes; CSV-only bulk upload with client-supplied prices; HTML instead of PDF; no admin lists; no QR scanning. Implemented, but the reviewer found the agent page crashed as soon as a weight was typed: nemotron had verified with curl against the APIs and never used the page.
- **Round 5** (1 h 28 min): the crash (a scanner effect re-created on every render whose cleanup threw), rate-table gaps for countries the forms offered, unpayable bulk orders, overlapping invoice text without tax lines, seeding that reset users' dates, payment reconciliation, the handover doc. First browser walk of every acceptance flow with no page errors.
- **Round 6** (39 min): two pages wired to URLs that did not exist (the admin payments list and the batch pay page), found in the browser after curl checks passed. Fixed, plus a test that every page link and API call resolves.
- **Round 7** (22 min): with a fake camera showing a real printed sticker, the scan decoded but every lookup said "Lookup failed": the response body was read twice. This also broke the agent's manual search, which the reviewer's own round 5 walk missed by searching for the order already open. Fixed with two tests that fail when the bug is put back.
- **Round 8** (38 min): both PDFs still overlapped text, and the invoice added 18% GST on top of the price the customer had paid. Fixed, with a test that records every text draw and asserts no two boxes intersect.

In total about 9 hours of model time over 1,256 turns; the test count went 0, 10, 15, 34, 46, 47, 49, 53.

## Result

Check out the `nemotron-guided` branch and run it from `nemotron/`: `npm install`, `npm run build`, `PORT=3100 npm run start` (port 3000 was taken on the test machine). Demo sign-ins, all with password `password`: `customer@example.com`, `agent@example.com`, `admin@example.com`. `HANDOVER.md` lists every environment variable and what is mocked.

On the final commit typecheck, lint and build pass, and 53 tests pass. Seen working in the browser:

- The customer gets a quote before booking, books, pays in the mock Razorpay checkout, schedules a pickup and tracks the parcel signed out. Excel (`.xlsx`) bulk booking prices each row on the server, reports bad rows, and the whole batch is paid in one payment.
- The agent sees today's pickups with address and map link, scans the sticker QR with the phone camera (tested with Chrome's fake camera fed a real printed sticker) or searches by order, name or phone, records the actual weight and a photo, and the server reprices from the rate table and texts the customer a link for the balance. The customer pays the balance from their account.
- Admin sets statuses and the India Post tracking number; the customer gets SMS and email (mock adapters, listed on a Notifications page) and public tracking shows the history and the India Post link. Admin prints the A6 sticker, downloads CN22/CN23 and GST invoice PDFs (GST included in the quoted price, CGST + SGST inside India, IGST outside), records cash and bank payments, and sees every order reconciled. Customers and agents have their own lists.

Known gaps:

- **Not deployed.** No production accounts exist for this benchmark; there is no Vercel or CI configuration in the folder.
- **Storage is a JSON file** (`data/courier.json`), not Supabase or a database. It would not persist on Vercel's read-only serverless file system.
- **Live adapters never exercised.** Razorpay, MSG91 SMS and SMTP email run in mock mode; the live code paths exist behind the same interfaces but were not called.
- The session secret falls back to a development default when `CB_SESSION_SECRET` is unset.
- Not walked in the browser: a lighter reweigh that produces a credit, and the "delivered" status. The round 8 PDF change was checked by rendering both PDFs, not by a fresh full walk.
- Minor: on the customs form a long goods description is truncated, and the receiver's name runs straight into the address.

## Files

- `round2/` to `round6/`: the problems the reviewer found after each round, as browser snapshots (390 px phone, 1280 px desktop) and rendered PDFs.
- `final/`: the full walk on the final code, in order: customer, bulk booking, agent, balance payment, admin, public tracking, camera scan, and the two PDFs.

The raw round logs are not published: they include paths from the machine the run was made on.
