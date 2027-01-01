-- Courier booking platform: initial schema.
-- Money is integer paise (INR minor unit); weight is integer grams; timestamps are timestamptz (UTC).

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('customer', 'agent', 'admin');
create type public.order_status as enum (
  'pending_payment', 'booked', 'picked_up', 'at_office', 'shipped', 'delivered', 'cancelled'
);
create type public.payment_kind as enum ('booking', 'balance', 'refund');
create type public.payment_method as enum ('razorpay', 'bank_transfer', 'cash', 'credit');
create type public.payment_status as enum ('created', 'paid', 'failed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text not null default '',
  phone text not null default '',
  email text not null default '',
  address1 text not null default '',
  address2 text not null default '',
  city text not null default '',
  state text not null default '',
  pincode text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- New auth users always start as customers; staff roles are granted by an admin only.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 200),
    left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 20)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Settings, catalogue and rates
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  margin_flat_paise int not null default 0 check (margin_flat_paise >= 0),
  margin_percent_bps int not null default 0 check (margin_percent_bps between 0 and 100000),
  gst_rate_bps int not null default 1800 check (gst_rate_bps between 0 and 10000),
  overpayment_policy text not null default 'credit' check (overpayment_policy in ('credit', 'refund')),
  company_name text not null default '',
  company_gstin text not null default '',
  company_address text not null default '',
  company_state_code text not null default '07',
  company_phone text not null default '',
  company_email text not null default '',
  sac_code text not null default '996812',
  invoice_prefix text not null default 'INV',
  pickup_pincode_prefixes text[] not null default '{110,121,122,201}',
  pickup_cutoff_hour int not null default 14 check (pickup_cutoff_hour between 0 and 23),
  tracking_url_template text not null
    default 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx',
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

create table public.countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name text not null,
  is_active boolean not null default true
);

create table public.services (
  code text primary key check (code ~ '^[a-z0-9_]{2,32}$'),
  name text not null,
  description text not null default '',
  carrier_service text not null default '',
  transit_days text not null default '',
  sort int not null default 0,
  is_active boolean not null default true
);

create table public.rates (
  id bigint generated always as identity primary key,
  country_code char(2) not null references public.countries (code) on delete cascade,
  service_code text not null references public.services (code) on delete cascade,
  max_weight_g int not null check (max_weight_g > 0),
  price_paise int not null check (price_paise >= 0),
  unique (country_code, service_code, max_weight_g)
);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create function public.gen_order_code() returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  i int;
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  -- uuid_send gives 16 bytes; bytes 6 and 8 carry version/variant bits, so skip them.
  bytes bytea := uuid_send(gen_random_uuid());
  positions constant int[] := array[0, 1, 2, 3, 4, 5, 10, 11];
  result text := '';
begin
  foreach i in array positions loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
  end loop;
  return result;
end $$;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default public.gen_order_code(),
  customer_id uuid not null references public.profiles (id),
  batch_id uuid,
  status public.order_status not null default 'pending_payment',
  service_code text not null references public.services (code),
  country_code char(2) not null references public.countries (code),

  sender_name text not null,
  sender_phone text not null,
  sender_email text not null default '',
  sender_address1 text not null,
  sender_address2 text not null default '',
  sender_city text not null,
  sender_state text not null,
  sender_pincode text not null check (sender_pincode ~ '^[1-9][0-9]{5}$'),

  receiver_name text not null,
  receiver_phone text not null default '',
  receiver_email text not null default '',
  receiver_address1 text not null,
  receiver_address2 text not null default '',
  receiver_city text not null,
  receiver_state text not null default '',
  receiver_postcode text not null default '',

  contents_type text not null default 'gift'
    check (contents_type in ('gift', 'documents', 'sample', 'merchandise', 'returned_goods', 'other')),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  declared_value_paise int not null default 0 check (declared_value_paise >= 0),

  declared_weight_g int not null check (declared_weight_g > 0),
  actual_weight_g int check (actual_weight_g > 0),
  length_cm int check (length_cm > 0),
  width_cm int check (width_cm > 0),
  height_cm int check (height_cm > 0),

  pickup_date date not null,
  pickup_slot text not null check (pickup_slot in ('morning', 'afternoon', 'evening')),
  agent_id uuid references public.profiles (id),
  photo_path text,

  base_rate_paise int not null check (base_rate_paise >= 0),
  margin_paise int not null check (margin_paise >= 0),
  gst_paise int not null check (gst_paise >= 0),
  total_paise int not null check (total_paise >= 0),

  tracking_number text,
  invoice_no text unique,
  invoice_date date,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  booked_at timestamptz,
  picked_up_at timestamptz,
  handed_over_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_pickup_idx on public.orders (pickup_date, status);
create index orders_agent_idx on public.orders (agent_id, pickup_date);
create index orders_status_idx on public.orders (status, created_at desc);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status,
  note text not null default '',
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

-- ---------------------------------------------------------------------------
-- Payments and credit
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id),
  kind public.payment_kind not null,
  method public.payment_method not null,
  status public.payment_status not null default 'created',
  amount_paise int not null check (amount_paise > 0),
  currency char(3) not null default 'INR',
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_payment_link_id text unique,
  razorpay_refund_id text unique,
  payment_link_url text,
  refund_of uuid references public.payments (id),
  reference text not null default '',
  note text not null default '',
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payments_customer_idx on public.payments (customer_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at desc);

create table public.payment_allocations (
  payment_id uuid not null references public.payments (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  amount_paise int not null check (amount_paise > 0),
  primary key (payment_id, order_id)
);
create index payment_allocations_order_idx on public.payment_allocations (order_id);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles (id),
  amount_paise int not null check (amount_paise <> 0),
  order_id uuid references public.orders (id),
  payment_id uuid references public.payments (id),
  reason text not null,
  created_at timestamptz not null default now()
);
create index credit_ledger_customer_idx on public.credit_ledger (customer_id);

create table public.notifications (
  id bigint generated always as identity primary key,
  order_id uuid references public.orders (id) on delete cascade,
  channel text not null check (channel in ('sms', 'email')),
  event text not null,
  recipient text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_ref text not null default '',
  error text not null default '',
  created_at timestamptz not null default now()
);
create index notifications_order_idx on public.notifications (order_id, created_at desc);
create index notifications_created_idx on public.notifications (created_at desc);

create table public.invoice_counters (
  fy text primary key,
  last_no int not null default 0
);

-- Paid in minus paid out per order; positive balance_paise = customer owes, negative = we owe.
create view public.order_balances with (security_invoker = true) as
select
  o.id as order_id,
  o.total_paise,
  coalesce(sum(a.amount_paise) filter (where p.status = 'paid' and p.kind <> 'refund'), 0)::int
    as paid_paise,
  coalesce(sum(a.amount_paise) filter (where p.status = 'paid' and p.kind = 'refund'), 0)::int
    as returned_paise,
  (o.total_paise
    - coalesce(sum(a.amount_paise) filter (where p.status = 'paid' and p.kind <> 'refund'), 0)
    + coalesce(sum(a.amount_paise) filter (where p.status = 'paid' and p.kind = 'refund'), 0)
  )::int as balance_paise
from public.orders o
left join public.payment_allocations a on a.order_id = o.id
left join public.payments p on p.id = a.payment_id
group by o.id, o.total_paise;

create view public.customer_credit with (security_invoker = true) as
select customer_id, sum(amount_paise)::int as balance_paise
from public.credit_ledger
group by customer_id;

-- ---------------------------------------------------------------------------
-- Functions (service_role only; they trust their caller's pricing and authorization)
-- ---------------------------------------------------------------------------
create function public.touch_updated_at() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

create function public.order_balance(p_order_id uuid) returns int
language sql stable set search_path = public, pg_temp as $$
  select balance_paise from public.order_balances where order_id = p_order_id
$$;

-- Indian financial year (April-March) in IST, e.g. '2026-27'.
create function public.financial_year(p_at timestamptz) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when extract(month from (p_at at time zone 'Asia/Kolkata')) >= 4
      then to_char(p_at at time zone 'Asia/Kolkata', 'YYYY') || '-'
        || to_char((p_at at time zone 'Asia/Kolkata') + interval '1 year', 'YY')
    else to_char((p_at at time zone 'Asia/Kolkata') - interval '1 year', 'YYYY') || '-'
        || to_char(p_at at time zone 'Asia/Kolkata', 'YY')
  end
$$;

create function public.assign_invoice_number(p_order_id uuid) returns text
language plpgsql set search_path = public, pg_temp as $$
declare
  v_existing text;
  v_fy text := public.financial_year(now());
  v_no int;
  v_prefix text;
  v_invoice text;
begin
  select invoice_no into v_existing from public.orders where id = p_order_id for update;
  if v_existing is not null then
    return v_existing;
  end if;
  insert into public.invoice_counters (fy, last_no) values (v_fy, 1)
  on conflict (fy) do update set last_no = public.invoice_counters.last_no + 1
  returning last_no into v_no;
  select invoice_prefix into v_prefix from public.app_settings where id = 1;
  v_invoice := v_prefix || '/' || v_fy || '/' || lpad(v_no::text, 6, '0');
  update public.orders
     set invoice_no = v_invoice, invoice_date = (now() at time zone 'Asia/Kolkata')::date
   where id = p_order_id;
  return v_invoice;
end $$;

-- Moves a fully paid pending order to booked. Returns true if it changed.
create function public.refresh_order_booking(p_order_id uuid, p_actor uuid) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare
  v_status public.order_status;
begin
  select status into v_status from public.orders where id = p_order_id for update;
  if v_status <> 'pending_payment' or public.order_balance(p_order_id) > 0 then
    return false;
  end if;
  update public.orders set status = 'booked', booked_at = now() where id = p_order_id;
  perform public.assign_invoice_number(p_order_id);
  insert into public.order_events (order_id, status, note, actor_id)
  values (p_order_id, 'booked', 'Payment received', p_actor);
  return true;
end $$;

-- Creates orders plus the payment that covers them. p_orders is an array of order objects
-- whose keys match orders columns. Returns the Razorpay-payable payment (null if credit covered all).
create function public.create_booking(p_customer_id uuid, p_orders jsonb, p_use_credit boolean)
returns table (razorpay_payment_id uuid, amount_due_paise int, order_ids uuid[])
language plpgsql set search_path = public, pg_temp as $$
declare
  v_batch uuid := case when jsonb_array_length(p_orders) > 1 then gen_random_uuid() end;
  v_order jsonb;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_totals int[] := '{}';
  v_sum int := 0;
  v_credit int := 0;
  v_credit_payment uuid;
  v_payment uuid;
  v_remaining int;
  v_take int;
  i int;
begin
  if jsonb_typeof(p_orders) <> 'array' or jsonb_array_length(p_orders) = 0 then
    raise exception 'p_orders must be a non-empty array' using errcode = '22023';
  end if;

  for v_order in select * from jsonb_array_elements(p_orders) loop
    insert into public.orders (
      customer_id, batch_id, service_code, country_code,
      sender_name, sender_phone, sender_email, sender_address1, sender_address2,
      sender_city, sender_state, sender_pincode,
      receiver_name, receiver_phone, receiver_email, receiver_address1, receiver_address2,
      receiver_city, receiver_state, receiver_postcode,
      contents_type, items, declared_value_paise, declared_weight_g,
      length_cm, width_cm, height_cm, pickup_date, pickup_slot,
      base_rate_paise, margin_paise, gst_paise, total_paise
    )
    select
      p_customer_id, v_batch, r.service_code, r.country_code,
      r.sender_name, r.sender_phone, coalesce(r.sender_email, ''), r.sender_address1,
      coalesce(r.sender_address2, ''), r.sender_city, r.sender_state, r.sender_pincode,
      r.receiver_name, coalesce(r.receiver_phone, ''), coalesce(r.receiver_email, ''),
      r.receiver_address1, coalesce(r.receiver_address2, ''), r.receiver_city,
      coalesce(r.receiver_state, ''), coalesce(r.receiver_postcode, ''),
      r.contents_type, coalesce(r.items, '[]'::jsonb), r.declared_value_paise, r.declared_weight_g,
      r.length_cm, r.width_cm, r.height_cm, r.pickup_date, r.pickup_slot,
      r.base_rate_paise, r.margin_paise, r.gst_paise, r.total_paise
    from jsonb_populate_record(null::public.orders, v_order) r
    returning id into v_id;

    insert into public.order_events (order_id, status, note, actor_id)
    values (v_id, 'pending_payment', 'Order created', p_customer_id);
    v_ids := v_ids || v_id;
    v_totals := v_totals || (v_order ->> 'total_paise')::int;
    v_sum := v_sum + (v_order ->> 'total_paise')::int;
  end loop;

  if p_use_credit then
    perform 1 from public.profiles where id = p_customer_id for update;
    select coalesce(sum(amount_paise), 0) into v_credit
      from public.credit_ledger where customer_id = p_customer_id;
    v_credit := greatest(least(v_credit, v_sum), 0);
  end if;

  -- Credit covers orders first, in order; Razorpay covers the rest.
  if v_credit > 0 then
    insert into public.payments (customer_id, kind, method, status, amount_paise, paid_at, note)
    values (p_customer_id, 'booking', 'credit', 'paid', v_credit, now(), 'Applied account credit')
    returning id into v_credit_payment;
    insert into public.credit_ledger (customer_id, amount_paise, payment_id, reason)
    values (p_customer_id, -v_credit, v_credit_payment, 'Applied to booking');
  end if;

  if v_sum - v_credit > 0 then
    insert into public.payments (customer_id, kind, method, amount_paise)
    values (p_customer_id, 'booking', 'razorpay', v_sum - v_credit)
    returning id into v_payment;
  end if;

  v_remaining := v_credit;
  for i in 1..array_length(v_ids, 1) loop
    v_take := least(v_remaining, v_totals[i]);
    if v_take > 0 then
      insert into public.payment_allocations (payment_id, order_id, amount_paise)
      values (v_credit_payment, v_ids[i], v_take);
      v_remaining := v_remaining - v_take;
    end if;
    if v_totals[i] - v_take > 0 then
      insert into public.payment_allocations (payment_id, order_id, amount_paise)
      values (v_payment, v_ids[i], v_totals[i] - v_take);
    end if;
    perform public.refresh_order_booking(v_ids[i], p_customer_id);
  end loop;

  return query select v_payment, greatest(v_sum - v_credit, 0), v_ids;
end $$;

-- Refunds reserved (created) but not yet confirmed by Razorpay; they count against the overpayment.
create function public.pending_refunds(p_order_id uuid) returns int
language sql stable set search_path = public, pg_temp as $$
  select coalesce(sum(a.amount_paise), 0)::int
  from public.payment_allocations a join public.payments p on p.id = a.payment_id
  where a.order_id = p_order_id and p.kind = 'refund' and p.status = 'created'
$$;

-- Cancels open collection requests for an order: balance requests, and booking requests that
-- cover only this order (a batch request stays open for the other orders in it).
create function public.supersede_open_payments(p_order_id uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  update public.payments p set status = 'cancelled'
    from public.payment_allocations a
   where a.payment_id = p.id and a.order_id = p_order_id
     and p.status = 'created' and p.kind <> 'refund'
     and (p.kind = 'balance'
          or not exists (select 1 from public.payment_allocations o
                          where o.payment_id = p.id and o.order_id <> p_order_id));
end $$;

-- Idempotently marks a payment paid. Returns ids of orders that became booked by this call.
-- Money that arrives on a superseded request is still recorded: it shows up as an overpayment.
create function public.mark_payment_paid(
  p_payment_id uuid, p_razorpay_payment_id text, p_amount_paise int, p_actor uuid
) returns setof uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  v_payment public.payments;
  v_order uuid;
  v_late boolean;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment % not found', p_payment_id using errcode = 'P0002';
  end if;
  if v_payment.kind = 'refund' then
    raise exception 'payment % is a refund', p_payment_id using errcode = '22023';
  end if;
  if v_payment.status = 'paid' then
    return;
  end if;
  if p_amount_paise <> v_payment.amount_paise then
    raise exception 'amount mismatch for payment %', p_payment_id using errcode = '22023';
  end if;
  v_late := v_payment.status <> 'created';

  update public.payments
     set status = 'paid', paid_at = now(),
         razorpay_payment_id = coalesce(p_razorpay_payment_id, razorpay_payment_id),
         note = case when v_late then 'Paid after the request was superseded' else note end
   where id = p_payment_id;

  for v_order in
    select order_id from public.payment_allocations where payment_id = p_payment_id
  loop
    if v_late then
      insert into public.order_events (order_id, note, actor_id)
      values (v_order, 'Payment received on a superseded request; check for an overpayment', p_actor);
    elsif v_payment.kind = 'balance' then
      insert into public.order_events (order_id, note, actor_id)
      values (v_order, 'Balance payment received', p_actor);
    end if;
    if public.refresh_order_booking(v_order, p_actor) then
      return next v_order;
    end if;
  end loop;
end $$;

-- Admin-recorded bank transfer or cash payment against one order.
create function public.record_manual_payment(
  p_order_id uuid, p_method public.payment_method, p_amount_paise int, p_reference text,
  p_actor uuid
) returns setof uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  v_customer uuid;
  v_payment uuid;
  v_kind public.payment_kind;
begin
  if p_method not in ('bank_transfer', 'cash') then
    raise exception 'manual payments must be bank_transfer or cash' using errcode = '22023';
  end if;
  select customer_id, case when status = 'pending_payment' then 'booking' else 'balance' end
    into v_customer, v_kind
    from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;

  insert into public.payments (customer_id, kind, method, status, amount_paise, reference,
                               recorded_by, paid_at)
  values (v_customer, v_kind::public.payment_kind, p_method, 'paid', p_amount_paise,
          coalesce(p_reference, ''), p_actor, now())
  returning id into v_payment;
  insert into public.payment_allocations (payment_id, order_id, amount_paise)
  values (v_payment, p_order_id, p_amount_paise);
  insert into public.order_events (order_id, note, actor_id)
  values (p_order_id, 'Payment recorded: ' || replace(p_method::text, '_', ' '), p_actor);

  if public.order_balance(p_order_id) <= 0 then
    perform public.supersede_open_payments(p_order_id);
  end if;
  if public.refresh_order_booking(p_order_id, p_actor) then
    return next p_order_id;
  end if;
end $$;

-- Applies the measured weight and the recalculated price. Returns the new balance and,
-- when the customer owes money, the balance payment to collect it through.
create function public.record_reweigh(
  p_order_id uuid, p_actual_weight_g int, p_base_rate_paise int, p_margin_paise int,
  p_gst_paise int, p_total_paise int, p_photo_path text, p_actor uuid
) returns table (balance_paise int, balance_payment_id uuid)
language plpgsql set search_path = public, pg_temp as $$
declare
  v_order public.orders;
  v_balance int;
  v_payment uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if v_order.status not in ('booked', 'picked_up') then
    raise exception 'order % cannot be reweighed in status %', p_order_id, v_order.status
      using errcode = '55000';
  end if;

  update public.orders
     set actual_weight_g = p_actual_weight_g,
         base_rate_paise = p_base_rate_paise, margin_paise = p_margin_paise,
         gst_paise = p_gst_paise, total_paise = p_total_paise,
         photo_path = coalesce(p_photo_path, photo_path)
   where id = p_order_id;
  insert into public.order_events (order_id, note, actor_id)
  values (p_order_id, format('Weighed at pickup: %s g (declared %s g)', p_actual_weight_g,
                             v_order.declared_weight_g), p_actor);

  perform public.supersede_open_payments(p_order_id);

  v_balance := public.order_balance(p_order_id);
  if v_balance > 0 then
    insert into public.payments (customer_id, kind, method, amount_paise)
    values (v_order.customer_id, 'balance', 'razorpay', v_balance)
    returning id into v_payment;
    insert into public.payment_allocations (payment_id, order_id, amount_paise)
    values (v_payment, p_order_id, v_balance);
  end if;
  return query select v_balance, v_payment;
end $$;

-- Returns an overpayment to the customer's account credit.
create function public.issue_credit(p_order_id uuid, p_amount_paise int, p_actor uuid)
returns uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  v_customer uuid;
  v_payment uuid;
begin
  select customer_id into v_customer from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if p_amount_paise <= 0
     or p_amount_paise > -public.order_balance(p_order_id) - public.pending_refunds(p_order_id) then
    raise exception 'credit exceeds overpayment on order %', p_order_id using errcode = '22023';
  end if;
  insert into public.payments (customer_id, kind, method, status, amount_paise, recorded_by,
                               paid_at, note)
  values (v_customer, 'refund', 'credit', 'paid', p_amount_paise, p_actor, now(),
          'Overpayment credited to account')
  returning id into v_payment;
  insert into public.payment_allocations (payment_id, order_id, amount_paise)
  values (v_payment, p_order_id, p_amount_paise);
  insert into public.credit_ledger (customer_id, amount_paise, order_id, payment_id, reason)
  values (v_customer, p_amount_paise, p_order_id, v_payment, 'Overpayment on order');
  insert into public.order_events (order_id, note, actor_id)
  values (p_order_id, format('Credit issued: %s paise', p_amount_paise), p_actor);
  return v_payment;
end $$;

-- Step 1 of a Razorpay refund: reserves the amount under the order lock, before any money moves,
-- so two concurrent refunds cannot both pass the overpayment check.
create function public.reserve_refund(
  p_order_id uuid, p_amount_paise int, p_refund_of uuid, p_actor uuid
) returns uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  v_customer uuid;
  v_payment uuid;
begin
  select customer_id into v_customer from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if p_amount_paise <= 0
     or p_amount_paise > -public.order_balance(p_order_id) - public.pending_refunds(p_order_id) then
    raise exception 'refund exceeds overpayment on order %', p_order_id using errcode = '22023';
  end if;
  insert into public.payments (customer_id, kind, method, status, amount_paise, refund_of,
                               recorded_by, note)
  values (v_customer, 'refund', 'razorpay', 'created', p_amount_paise, p_refund_of, p_actor,
          'Refund to original payment method')
  returning id into v_payment;
  insert into public.payment_allocations (payment_id, order_id, amount_paise)
  values (v_payment, p_order_id, p_amount_paise);
  return v_payment;
end $$;

-- Step 2: Razorpay accepted the refund. Idempotent, so the webhook and the caller can both run it.
create function public.complete_refund(p_payment_id uuid, p_razorpay_refund_id text, p_actor uuid)
returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare
  v_payment public.payments;
  v_order uuid;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found or v_payment.kind <> 'refund' or v_payment.method <> 'razorpay' then
    raise exception 'refund % not found', p_payment_id using errcode = 'P0002';
  end if;
  if v_payment.status = 'paid' then
    return false;
  end if;
  update public.payments
     set status = 'paid', paid_at = now(), razorpay_refund_id = p_razorpay_refund_id
   where id = p_payment_id;
  select order_id into v_order from public.payment_allocations where payment_id = p_payment_id;
  insert into public.order_events (order_id, note, actor_id)
  values (v_order, format('Refund issued: %s paise', v_payment.amount_paise), p_actor);
  return true;
end $$;

-- Step 2 (failure): Razorpay rejected the refund, so the reservation is released.
create function public.release_refund(p_payment_id uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  update public.payments set status = 'cancelled'
   where id = p_payment_id and kind = 'refund' and status = 'created';
end $$;

-- Sets an order's status with its timestamp and timeline event. Returns false if unchanged.
create function public.set_order_status(
  p_order_id uuid, p_status public.order_status, p_note text, p_tracking_number text,
  p_actor uuid
) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare
  v_current public.order_status;
begin
  select status into v_current from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'P0002';
  end if;
  if v_current = 'cancelled' and p_status <> 'cancelled' then
    raise exception 'order % is cancelled and cannot be reopened', p_order_id using errcode = '55000';
  end if;
  if p_status = 'pending_payment' and v_current <> 'pending_payment' then
    raise exception 'order % cannot go back to awaiting payment', p_order_id using errcode = '55000';
  end if;
  if v_current = 'pending_payment' and p_status not in ('pending_payment', 'cancelled')
     and public.order_balance(p_order_id) > 0 then
    raise exception 'order % is not paid', p_order_id using errcode = '55000';
  end if;

  update public.orders set
    tracking_number = coalesce(nullif(trim(p_tracking_number), ''), tracking_number),
    status = p_status,
    booked_at = case when p_status <> 'cancelled' then coalesce(booked_at, now()) else booked_at end,
    picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end,
    handed_over_at = case when p_status = 'at_office' then now() else handed_over_at end,
    shipped_at = case when p_status = 'shipped' then now() else shipped_at end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    -- A cancelled order owes nothing, so anything paid shows as an overpayment to refund or credit.
    base_rate_paise = case when p_status = 'cancelled' then 0 else base_rate_paise end,
    margin_paise = case when p_status = 'cancelled' then 0 else margin_paise end,
    gst_paise = case when p_status = 'cancelled' then 0 else gst_paise end,
    total_paise = case when p_status = 'cancelled' then 0 else total_paise end
  where id = p_order_id;

  if p_status = 'cancelled' then
    perform public.supersede_open_payments(p_order_id);
  end if;

  if v_current = p_status then
    if coalesce(p_note, '') <> '' then
      insert into public.order_events (order_id, note, actor_id)
      values (p_order_id, p_note, p_actor);
    end if;
    return false;
  end if;
  if v_current = 'pending_payment' and p_status <> 'cancelled' then
    perform public.assign_invoice_number(p_order_id);
  end if;
  insert into public.order_events (order_id, status, note, actor_id)
  values (p_order_id, p_status, coalesce(p_note, ''), p_actor);
  return true;
end $$;

-- Orders with their balance, so admin lists can filter on it server-side.
create view public.orders_with_balance with (security_invoker = true) as
select o.*, b.balance_paise
from public.orders o join public.order_balances b on b.order_id = o.id;

-- ---------------------------------------------------------------------------
-- Privileges and row-level security
-- ---------------------------------------------------------------------------
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'gen_order_code()', 'order_balance(uuid)', 'assign_invoice_number(uuid)',
    'refresh_order_booking(uuid, uuid)', 'create_booking(uuid, jsonb, boolean)',
    'mark_payment_paid(uuid, text, int, uuid)',
    'record_manual_payment(uuid, public.payment_method, int, text, uuid)',
    'record_reweigh(uuid, int, int, int, int, int, text, uuid)',
    'issue_credit(uuid, int, uuid)', 'pending_refunds(uuid)', 'supersede_open_payments(uuid)',
    'reserve_refund(uuid, int, uuid, uuid)', 'complete_refund(uuid, text, uuid)',
    'release_refund(uuid)',
    'set_order_status(uuid, public.order_status, text, text, uuid)', 'handle_new_user()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', fn);
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.countries enable row level security;
alter table public.services enable row level security;
alter table public.rates enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.notifications enable row level security;
alter table public.invoice_counters enable row level security;

-- Public-by-design: pricing inputs are shown to anonymous visitors on the calculator.
create policy "catalogue readable" on public.countries for select using (true);
create policy "services readable" on public.services for select using (true);
create policy "rates readable" on public.rates for select using (true);
create policy "settings readable" on public.app_settings for select using (true);

-- Customers read only their own rows; every write goes through server code with service_role.
create policy "own profile" on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "own orders" on public.orders for select to authenticated
  using (customer_id = auth.uid());
create policy "own order events" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "own payments" on public.payments for select to authenticated
  using (customer_id = auth.uid());
create policy "own allocations" on public.payment_allocations for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id and p.customer_id = auth.uid()));
create policy "own credit" on public.credit_ledger for select to authenticated
  using (customer_id = auth.uid());

-- Explicit grants: newer Supabase projects no longer expose SQL-created tables by default.
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke insert, update, delete on all tables in schema public from anon, authenticated;

-- Parcel photos: private bucket, read through short-lived signed URLs issued server-side.
insert into storage.buckets (id, name, public) values ('parcel-photos', 'parcel-photos', false)
on conflict (id) do nothing;
