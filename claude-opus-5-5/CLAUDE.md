# CLAUDE.md

Next.js 16 + Supabase courier booking platform. Read `README.md` and `docs/HANDOVER.md` first.

## Commands

- Test: `npm test` (unit + DB tests on PGlite running the real migrations)
- Lint: `npm run lint` · Types: `npm run typecheck` · Build: `npm run build`

## Rules specific to this repo

- **Money is integer paise, weight is integer grams.** Never floats in storage or arithmetic.
- **Prices are computed on the server** (`src/lib/domain/pricing.ts`) and never taken from the browser.
- **Anything that moves money is a plpgsql function** in `supabase/migrations/`, executable only by
  `service_role`, idempotent and row-locked. Add a new migration; never edit an applied one. Extend
  `tests/db/schema.test.ts` for every function change.
- The service-role client (`src/lib/supabase/admin.ts`) bypasses RLS. Every server action and route
  handler calls `assertRole(...)` (or checks ownership) before touching data.
- Customers never see the carrier's name: keep "India Post" out of customer-facing copy (customs forms
  and the admin area excepted).
- Next 16: `proxy.ts` (not middleware), async `params`/`searchParams`/`cookies()`.
