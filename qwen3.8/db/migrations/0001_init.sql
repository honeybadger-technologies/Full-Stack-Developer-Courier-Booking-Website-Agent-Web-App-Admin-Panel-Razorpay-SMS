-- 0001_init.sql — courier platform schema + row-level security.
--
-- Applied with `supabase db push`. Additive-only going forward; never edit an applied
-- migration. The RLS policies below ARE the authorization model: a customer sees only their
-- own data, an agent sees only their assigned pickups, an admin sees everything. Middleware
-- in the app is a guard; RLS is the control.
--
-- Roles live in profiles.role (customer|agent|admin). The auth.uid() is the Supabase user id.

create extension if not exists "pgcrypto";

-- Profiles: one row per auth user, carrying the app role and contact details.
create table if not exists profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       text not null check (role in ('customer', 'agent', 'admin')),
  name       text not null,
  phone      text,
  email      text,
  created_at timestamptz not null default now()
);

-- Customers are profiles with role='customer'. Orders reference the user, not a separate
-- customer table, so a person's bookings live under their own auth id.
create table if not exists orders (
  id          uuid primary key default gen_random_uuid(),
  ref         text not null unique,
  customer_id uuid not null references auth.users (id) on delete cascade,
  status      text not null default 'quoted',
  pickup      jsonb,                              -- scheduled pickup: {at, address, agentId, agentName}
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists orders_customer_idx on orders (customer_id);
create index if not exists orders_status_idx on orders (status);

create table if not exists parcels (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null references orders (id) on delete cascade,
  ref                     text not null,
  receiver                jsonb not null,         -- {name, phone, email?, address}
  destination_country     text not null,
  declared_weight_kg      numeric not null check (declared_weight_kg > 0),
  actual_weight_kg        numeric,                -- set by the agent at pickup
  photo_url               text,                  -- Supabase Storage public URL
  contents                text not null,
  customs_value_paise     bigint,
  status                  text not null default 'quoted',
  india_post_tracking_number text,
  quote                   jsonb not null,        -- {basePaise, marginPaise, totalPaise}
  balance                 jsonb,                 -- the reconciliation, if weight changed
  created_at              timestamptz not null default now()
);
create index if not exists parcels_order_idx on parcels (order_id);
create index if not exists parcels_status_idx on parcels (status);

create table if not exists payments (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references orders (id) on delete cascade,
  parcel_id         uuid references parcels (id) on delete set null,
  amount_paise      bigint not null check (amount_paise >= 0),
  status            text not null check (status in ('pending', 'paid', 'refunded')),
  source            text not null check (source in ('online', 'balance', 'bank', 'cash')),
  kind              text not null check (kind in ('initial', 'balance', 'refund', 'credit')),
  gateway_payment_id text unique,                 -- the Razorpay payment id, when known
  created_at        timestamptz not null default now()
);
create index if not exists payments_order_idx on payments (order_id);
create index if not exists payments_status_idx on payments (status);

-- Notifications are idempotent: one row per (parcel, event, channel). A replayed event or a
-- retried send finds the dedupe_key and does nothing.
create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  parcel_id   uuid,
  event       text not null,
  channel     text not null check (channel in ('sms', 'email')),
  dedupe_key  text not null unique,
  status      text not null check (status in ('sent', 'failed', 'dead')),
  provider_id text,
  created_at  timestamptz not null default now()
);

-- Razorpay webhook events are deduped here so a replayed event cannot double-process.
create table if not exists webhook_events (
  id          uuid primary key default gen_random_uuid(),
  event_id    text not null unique,               -- Razorpay's event.id
  event_type  text not null,
  payload     jsonb,
  processed_at timestamptz not null default now()
);

-- The editable rate table. Admin sets these; pricing reads them.
create table if not exists rate_slabs (
  country_code text not null,
  up_to_kg     numeric not null check (up_to_kg > 0),
  rate_paise   bigint not null check (rate_paise >= 0),
  primary key (country_code, up_to_kg)
);

create table if not exists rate_config (
  id          int primary key default 1 check (id = 1),   -- single row
  margin_mode text not null check (margin_mode in ('flat', 'percent')),
  amount_paise bigint,                                     -- for flat
  bps         int,                                        -- for percent (1800 = 18%)
  per_country jsonb,                                       -- per-country overrides
  currency    text not null default 'INR',
  updated_at  timestamptz not null default now()
);

-- =============================================================================
-- Row-level security
-- =============================================================================
-- Helper: the current user's role, from the profiles row. NULL when unauthenticated.
create or replace function current_role() returns text
  language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

alter table profiles      enable row level security;
alter table orders        enable row level security;
alter table parcels       enable row level security;
alter table payments      enable row level security;
alter table notifications  enable row level security;
alter table webhook_events enable row level security;
alter table rate_slabs    enable row level security;
alter table rate_config   enable row level security;

-- A user can always read and write their own profile.
create policy "own profile read"  on profiles for select using (id = auth.uid() or current_role() = 'admin');
create policy "own profile write" on profiles for insert with check (id = auth.uid());
create policy "admin profile"     on profiles for all  using (current_role() = 'admin') with check (current_role() = 'admin');

-- Helper to read the assigned agent out of the pickup jsonb without a column. Defined before
-- the policies that use it: a policy expression is resolved at creation time.
create or replace function orders_pickup_agent_id(pickup jsonb) returns uuid
  language sql stable as $$ select coalesce(nullif(pickup->>'agentId', ''))::uuid $$;

-- Orders: a customer sees only their own; an agent sees orders assigned to them; admin all.
create policy "own orders"   on orders for select using (customer_id = auth.uid() or current_role() = 'admin' or orders_pickup_agent_id(orders.pickup) = auth.uid());
create policy "own orders i" on orders for insert with check (customer_id = auth.uid());
create policy "own orders u" on orders for update using (customer_id = auth.uid() or current_role() = 'admin');

-- Parcels follow their order's visibility.
create policy "parcel via order read" on parcels for select
  using (exists (select 1 from orders o where o.id = order_id and (o.customer_id = auth.uid() or current_role() = 'admin' or orders_pickup_agent_id(o.pickup) = auth.uid())));
create policy "parcel via order write" on parcels for update
  using (exists (select 1 from orders o where o.id = order_id and (current_role() = 'admin' or orders_pickup_agent_id(o.pickup) = auth.uid())));

-- Payments: customer reads own, admin reads all; agents never read money totals.
create policy "own payments read" on payments for select using (
  exists (select 1 from orders o where o.id = order_id and (o.customer_id = auth.uid() or current_role() = 'admin'))
);
create policy "admin payments write" on payments for all using (current_role() = 'admin') with check (current_role() = 'admin');

-- Notifications and webhook events are server-only (written via the service role); the anon
-- client never touches them.
create policy "admin notifications read" on notifications for select using (current_role() = 'admin');
create policy "admin webhook read"       on webhook_events for select using (current_role() = 'admin');

-- Rate table: readable by everyone (the price calculator is public); writable by admins only.
create policy "rates public read"   on rate_slabs  for select using (true);
create policy "rates admin write"   on rate_slabs  for all  using (current_role() = 'admin') with check (current_role() = 'admin');
create policy "ratecfg public read" on rate_config for select using (true);
create policy "ratecfg admin write" on rate_config for all  using (current_role() = 'admin') with check (current_role() = 'admin');

-- updated_at stays fresh.
create or replace function touch_updated_at() returns trigger
  language sql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists orders_touch on orders;
create trigger orders_touch before update on orders for each row execute function touch_updated_at();
