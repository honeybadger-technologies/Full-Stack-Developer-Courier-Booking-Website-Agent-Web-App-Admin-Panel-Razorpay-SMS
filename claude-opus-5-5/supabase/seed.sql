-- Reference data. Safe to run more than once.
-- ⚠️ The rate figures below are PLACEHOLDERS so the calculator works out of the box. Replace them
-- with the current India Post international tariff (Admin → Rates → Import) before going live.

insert into public.services (code, name, description, carrier_service, transit_days, sort) values
  ('express', 'Express', 'Fastest, fully tracked door-to-door', 'EMS Speed Post', '4-8 working days', 1),
  ('standard', 'Standard', 'Tracked air parcel for heavier items', 'International Air Parcel', '7-14 working days', 2),
  ('economy', 'Economy', 'Tracked small packets up to 2 kg', 'International Tracked Packet', '10-20 working days', 3)
on conflict (code) do nothing;

insert into public.countries (code, name) values
  ('US', 'United States'), ('GB', 'United Kingdom'), ('CA', 'Canada'), ('AU', 'Australia'),
  ('NZ', 'New Zealand'), ('AE', 'United Arab Emirates'), ('SA', 'Saudi Arabia'), ('QA', 'Qatar'),
  ('KW', 'Kuwait'), ('OM', 'Oman'), ('BH', 'Bahrain'), ('SG', 'Singapore'), ('MY', 'Malaysia'),
  ('DE', 'Germany'), ('FR', 'France'), ('NL', 'Netherlands'), ('IT', 'Italy'), ('ES', 'Spain'),
  ('IE', 'Ireland'), ('JP', 'Japan'), ('HK', 'Hong Kong'), ('NP', 'Nepal'), ('LK', 'Sri Lanka'),
  ('BD', 'Bangladesh'), ('ZA', 'South Africa')
on conflict (code) do nothing;

-- Placeholder slabs: zone base + per-slab increment, per service.
with zones(code, zone_factor) as (
  values ('NP', 0.6), ('LK', 0.7), ('BD', 0.7), ('AE', 0.8), ('SA', 0.85), ('QA', 0.85),
         ('KW', 0.85), ('OM', 0.85), ('BH', 0.85), ('SG', 0.9), ('MY', 0.9), ('HK', 0.9),
         ('JP', 1.0), ('GB', 1.1), ('DE', 1.1), ('FR', 1.1), ('NL', 1.1), ('IT', 1.1),
         ('ES', 1.1), ('IE', 1.1), ('ZA', 1.15), ('US', 1.2), ('CA', 1.2), ('AU', 1.2),
         ('NZ', 1.25)
),
plans(service_code, step_g, max_g, first_paise, step_paise) as (
  values ('express', 500, 20000, 110000, 25000),
         ('standard', 500, 20000, 80000, 18000),
         ('economy', 250, 2000, 45000, 12000)
)
insert into public.rates (country_code, service_code, max_weight_g, price_paise)
select z.code, p.service_code, w,
       (round((p.first_paise + (w / p.step_g - 1) * p.step_paise) * z.zone_factor / 100) * 100)::int
from zones z
cross join plans p
cross join lateral generate_series(p.step_g, p.max_g, p.step_g) as w
on conflict (country_code, service_code, max_weight_g) do nothing;

update public.app_settings
   set margin_flat_paise = 15000,
       company_name = coalesce(nullif(company_name, ''), 'Your Company Pvt Ltd')
 where id = 1;
