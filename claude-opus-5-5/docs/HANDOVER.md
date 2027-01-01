# Handover

What you need to put the platform live on your own accounts, run it day to day, and know where the
edges are.

## 1. Accounts and keys

| Service | What to create | Env vars |
|---|---|---|
| Supabase | A project in the Mumbai region (`ap-south-1`) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Razorpay | API keys (test first, then live) and a webhook | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| MSG91 | A DLT-registered sender ID and one flow template per event | `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_{BOOKED,PICKED_UP,SHIPPED,DELIVERED,BALANCE_DUE}` |
| Resend | A verified sending domain | `RESEND_API_KEY`, `EMAIL_FROM` |
| Vercel | A project linked to the GitHub repo | all of the above, plus `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BRAND_NAME`, `CRON_SECRET` |

`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are server-only.
Never give them a `NEXT_PUBLIC_` prefix.

## 2. Database

Apply the migrations in order, then the seed. Either run `supabase link && supabase db push` with the
Supabase CLI, or paste each file into the SQL editor:

1. `supabase/migrations/20270101000000_init.sql`
2. `supabase/migrations/20270101000100_replace_rates.sql`
3. `supabase/seed.sql`: services, 25 countries, and **placeholder rates**

In Supabase → Authentication → URL configuration, set the Site URL to your domain and add
`https://<domain>/auth/callback` to the redirect URLs.

**First admin:** sign up on the site like a customer, then run this in the SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@yourcompany.in';
```

Create further admins and pickup agents from **Admin → Staff**.

## 3. Razorpay

1. Dashboard → Settings → Payment capture: **automatic** (the app treats an authorised checkout as paid
   once the signature verifies, and the webhook confirms capture).
2. Dashboard → Webhooks → add `https://<domain>/api/webhooks/razorpay` with a secret (set the same value in
   `RAZORPAY_WEBHOOK_SECRET`) and the events `payment.captured`, `order.paid`, `payment_link.paid` and
   `refund.processed`.
3. UPI, cards and net banking are Razorpay's defaults; nothing extra to enable.
4. Go live by swapping `rzp_test_…` keys for live keys in Vercel and redeploying.

Reconciliation: **Admin → Payments → Reconcile with Razorpay** compares Razorpay's payment list for a date
range with what the app recorded. It also confirms any pending payment Razorpay has captured but
whose webhook never arrived. A daily Vercel cron (`vercel.json`, 06:00 IST) does the same recovery for
the last 3 days.

## 4. SMS (DLT) and email

Each event sends through an MSG91 **flow** whose template is registered on the DLT portal. The app
fills these variables; use the same names in the flow (`##order##` and so on):

| Event | Variables | Suggested template text |
|---|---|---|
| booked | `order`, `link`, `brand` | `Your parcel ##order## is booked with ##brand##. Track: ##link##` |
| picked_up | `order`, `link`, `brand` | `Parcel ##order## has been picked up. Track: ##link## - ##brand##` |
| shipped | `order`, `tracking`, `link`, `brand` | `Parcel ##order## shipped, tracking no ##tracking##. ##link## - ##brand##` |
| delivered | `order`, `link`, `brand` | `Parcel ##order## has been delivered. Thank you - ##brand##` |
| balance_due | `order`, `amount`, `link`, `brand` | `Parcel ##order## weighed more than declared. Pay ##amount## at ##link## - ##brand##` |

An event with no template ID configured is logged as `skipped`, not sent. Every attempt is in
**Admin → Notifications**, and an order's messages can be resent from its page.

## 5. Deploy (Vercel)

1. Import the GitHub repo in Vercel. The framework is detected automatically; use Node 22.
2. Add every env var from `.env.example` for Production (and Preview if you use it). **Do not** set
   `PAYMENTS_MODE` in production; the app refuses to start checkout if it is `mock` there.
3. Deploy, then set the Razorpay webhook (§3) and the Supabase redirect URLs (§2) to the production domain.
4. Smoke test: price → book → pay with a Razorpay test card → check that the order is *Booked* and the
   SMS/email appear in the notification log → print its sticker → as an agent, scan it, weigh and
   photograph it → as admin, add a tracking number → check the tracking page.

## 6. Daily operation

| Who | Does |
|---|---|
| Admin, morning | **Dashboard → Print today's stickers** (A6; set the printer to A6 with no scaling). Assign agents on each order page, or let agents press *Assign to me*. |
| Agent | Signs in at `/staff/login`, opens **Today**, calls or maps to the customer. At the door: **Scan sticker** (or search by name, phone or code), enter the weight, take a photo, **Save**, then **Mark picked up**. If the parcel is heavier, the customer gets an SMS payment link automatically; any older link is cancelled. If it is lighter, the order appears under **Dashboard → Overpaid**, and an admin returns the difference from the order page as a refund or account credit. Agents cannot move money themselves. Agents can only weigh their own (or unassigned) pickups, and only before pickup. Admins can re-weigh at any stage by opening `/agent/orders/<code>`; an admin re-weigh applies the overpayment setting under **Rates & settings** immediately. At the office: **Handed to office**. |
| Admin, office | Print the CN22 or CN23 (the suggested form is highlighted) and book the parcel at the counter. Enter the India Post tracking number and set the status to **Shipped**; the customer is notified. Set **Delivered** when confirmed. |
| Admin | Bank transfer or cash received: on the order page, choose **Record payment**. A pending order becomes *Booked* once it is fully paid. |
| Admin | Cancellation: set the status to **Cancelled**. The order's charges drop to zero, so anything paid appears as an overpayment with **Refund** / **Add as account credit** buttons. |

Rates: **Rates & settings → Export all rates**, edit in Excel, then **Import**. Each (country, service)
pair in the file replaces its slabs, all in one transaction. Margin and GST changes apply to new
bookings only.

## 7. Known limits and decisions to confirm

- ⚠️ **Rates are placeholders.** Load the current India Post international tariff before launch.
- ⚠️ **GST treatment**: needs an accountant's confirmation. Prices are calculated as carrier rate +
  margin, with GST (default 18%, SAC 996812) charged on the sum. The invoice splits CGST+SGST when the
  customer's state matches the company's GST state code, and charges IGST otherwise. Invoice numbers
  are consecutive per financial year (`INV/2026-27/000001`) and are issued when an order is fully paid.
  If a reweigh changes the amount, the same invoice is re-rendered with the final figures. Confirm
  whether you need separate debit/credit notes instead.
- ⚠️ **Customs forms** carry the UPU CN22/CN23 content (CN22 is suggested for ≤ ₹30,000 and ≤ 2 kg,
  otherwise CN23). Confirm with your post office that printed forms are accepted, rather than their
  pre-printed stock.
- The carrier tracking link uses the template under **Rates & settings**. India Post's site may not
  prefill the number; the tracking page always shows it with a link.
- Volumetric weight is not charged; dimensions are recorded for reference only.
- A balance still unpaid does not block pickup or hand-over; the agent and the admin see a warning.
  Decide whether to hold such parcels at the office.
- Customers sign in with email and password. Phone-OTP login would need an SMS provider configured in
  Supabase Auth.

## 8. Support notes

- Refunds are reserved in the database before Razorpay is called, so double clicks cannot refund twice.
  If Razorpay accepts a refund but recording it fails, the `refund.processed` webhook completes it.
- A customer who pays a superseded request (an old SMS link, or a checkout left open) is never lost:
  the payment is recorded and shows as an overpayment to refund or credit.
- Status rules: a cancelled order cannot be reopened, and an unpaid order can only be booked (once paid)
  or cancelled.

- Every money movement goes through a database function that takes row locks and is idempotent, so
  replayed webhooks and double clicks are safe. Balances come from the `order_balances` view:
  positive means the customer owes money, negative means you owe them.
- Server logs never include card data. Razorpay handles card and UPI entry entirely inside its own
  checkout.
- Parcel photos live in the private Supabase Storage bucket `parcel-photos` and are shown through
  10-minute signed URLs.
