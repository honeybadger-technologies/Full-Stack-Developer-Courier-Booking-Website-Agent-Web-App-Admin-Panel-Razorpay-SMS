-- seed.sql — rate table + margin config. Applied by `supabase db reset` after the migration.
--
-- These are REPRESENTATIVE India Post international tariff figures, not the authoritative
-- published rate: the admin overwrites rate_slabs / rate_config with the live tariff. Rates are
-- stored in integer paise (INR * 100). They mirror lib/pricing/seed-rates.ts, which is the
-- in-process fallback when the DB is not configured.

-- Clear first so a re-seed is idempotent.
truncate rate_slabs, rate_config;

-- Slabs: (country, kg-band upper bound, base rate in paise). The quote picks the smallest band
-- the weight fits into.
insert into rate_slabs (country_code, up_to_kg, rate_paise) values
  -- US
  ('US', 0.5, 49500), ('US', 1, 73000), ('US', 2, 118000), ('US', 5, 263000), ('US', 10, 495000), ('US', 20, 860000),
  -- GB
  ('GB', 0.5, 46000), ('GB', 1, 67000), ('GB', 2, 109000), ('GB', 5, 234000), ('GB', 10, 438000), ('GB', 20, 760000),
  -- AE
  ('AE', 0.5, 30000), ('AE', 1, 43000), ('AE', 2, 68000), ('AE', 5, 148000), ('AE', 10, 274000), ('AE', 20, 472000),
  -- SA
  ('SA', 0.5, 32000), ('SA', 1, 46000), ('SA', 2, 72000), ('SA', 5, 156000), ('SA', 10, 288000), ('SA', 20, 498000),
  -- SG
  ('SG', 0.5, 38000), ('SG', 1, 56000), ('SG', 2, 88000), ('SG', 5, 198000), ('SG', 10, 366000), ('SG', 20, 636000),
  -- AU
  ('AU', 0.5, 51000), ('AU', 1, 74000), ('AU', 2, 120000), ('AU', 5, 270000), ('AU', 10, 504000), ('AU', 20, 876000),
  -- CA
  ('CA', 0.5, 54000), ('CA', 1, 79000), ('CA', 2, 126000), ('CA', 5, 279000), ('CA', 10, 516000), ('CA', 20, 894000),
  -- DE
  ('DE', 0.5, 48000), ('DE', 1, 69000), ('DE', 2, 112000), ('DE', 5, 243000), ('DE', 10, 450000), ('DE', 20, 780000),
  -- FR
  ('FR', 0.5, 47000), ('FR', 1, 68000), ('FR', 2, 110000), ('FR', 5, 240000), ('FR', 10, 444000), ('FR', 20, 771000),
  -- JP
  ('JP', 0.5, 43000), ('JP', 1, 62000), ('JP', 2, 98000), ('JP', 5, 218000), ('JP', 10, 402000), ('JP', 20, 696000);

-- Margin config: 20% of the base rate globally, with a flat 150 INR override on the UAE lane.
-- per_country keys are country codes; each override is a {mode, amountPaise|bps} block.
insert into rate_config (id, margin_mode, amount_paise, bps, per_country, currency) values (
  1,
  'percent',
  null,
  2000,
  '{"AE": {"mode": "flat", "amountPaise": 15000}}'::jsonb,
  'INR'
);

-- Demo users (customer / agent / admin) are NOT seeded here: they are auth.users rows with
-- password hashes, and hardcoding a hash is both fragile and a security smell. Provision them
-- with scripts/seed-demo.mts (dev only), which signs them up via the service role.
