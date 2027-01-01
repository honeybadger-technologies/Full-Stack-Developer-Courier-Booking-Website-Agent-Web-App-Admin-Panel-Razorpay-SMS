-- Atomically replaces the rate slabs for every (country, service) pair present in p_rows.
-- p_rows: [{"country_code":"US","service_code":"express","max_weight_g":500,"price_paise":110000}, ...]
create function public.replace_rates(p_rows jsonb) returns int
language plpgsql set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'p_rows must be a non-empty array' using errcode = '22023';
  end if;

  drop table if exists incoming;
  create temp table incoming on commit drop as
  select upper(r.country_code)::char(2) as country_code, r.service_code, r.max_weight_g, r.price_paise
  from jsonb_to_recordset(p_rows) as r(country_code text, service_code text, max_weight_g int, price_paise int);

  delete from public.rates t
   using (select distinct country_code, service_code from incoming) p
   where t.country_code = p.country_code and t.service_code = p.service_code;

  insert into public.rates (country_code, service_code, max_weight_g, price_paise)
  select country_code, service_code, max_weight_g, price_paise from incoming;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.replace_rates(jsonb) from public, anon, authenticated;
grant execute on function public.replace_rates(jsonb) to service_role;
