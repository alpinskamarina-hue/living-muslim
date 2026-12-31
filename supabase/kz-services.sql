-- Хазин: a new paid service is under control by itself (31.12.2026, Ильгиз: «когда у нас какой-то сервис платный
-- добавляется, чтобы Хазин сразу это контролировал»). Run after khazin-all.sql and kz-budget.sql. Safe to run again.
--   lm_kz_svc_sync  the server sends the list of the code (src/kzservices.js) once an hour: a key not seen before is
--                   added, a higher rev updates the line; what the owner deleted does not come back, what he wrote stays
--   _lm_kz_more     what the AI Gateway charged by month (from the morning pictures) and its usual day

alter table public.kz_services add column if not exists since date; -- the first month it counts (null = always)

create or replace function public.lm_kz_svc_sync(p_secret text, p_list jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  x jsonb; v_seen jsonb; v_k text; v_rev int; v_old int; has boolean;
  added jsonb := '[]'::jsonb; changed jsonb := '[]'::jsonb;
begin
  if not _lm_secret_ok(p_secret) or jsonb_typeof(p_list) <> 'array' then return null; end if;
  select coalesce(st->'svc_seen', '{}'::jsonb) into v_seen from khazin_cfg where id = 1 for update;
  if v_seen is null then return null; end if;
  for x in select * from jsonb_array_elements(p_list) loop
    v_k := left(x->>'k', 30); v_rev := coalesce((x->>'rev')::int, 1);
    continue when coalesce(v_k, '') = '' or coalesce(x->>'name', '') = '';
    v_old := (v_seen->>v_k)::int;
    continue when v_old >= v_rev;
    has := exists (select 1 from kz_services where k = v_k);
    if has and (v_old is not null or v_rev > 1) then
      update kz_services set name = left(x->>'name', 60), why = left(x->>'why', 120), kind = x->>'kind', usd = coalesce((x->>'usd')::numeric, usd), cur = x->>'cur',
        next_at = coalesce((x->>'next_at')::date, next_at), since = coalesce((x->>'since')::date, since),
        mail = case when x->>'mail' = 'none' then mail else x->>'mail' end, auto = (x->>'auto')::boolean, on_ = (x->>'on')::boolean, note = left(x->>'note', 200), updated = now()
      where k = v_k;
      changed := changed || to_jsonb(x->>'name');
    elsif not has and v_old is null then
      insert into kz_services(k, name, why, kind, usd, cur, next_at, since, mail, auto, on_, sort, note)
      values (v_k, left(x->>'name', 60), left(x->>'why', 120), x->>'kind', (x->>'usd')::numeric, x->>'cur', (x->>'next_at')::date, (x->>'since')::date,
              x->>'mail', (x->>'auto')::boolean, (x->>'on')::boolean, coalesce((x->>'sort')::int, 100), left(x->>'note', 200));
      added := added || to_jsonb(x->>'name');
    end if;
    v_seen := v_seen || jsonb_build_object(v_k, v_rev);
  end loop;
  update khazin_cfg set st = coalesce(st, '{}'::jsonb) || jsonb_build_object('svc_seen', v_seen) where id = 1 and st->'svc_seen' is distinct from v_seen;
  return jsonb_build_object('added', added, 'changed', changed);
end $$;
revoke all on function public.lm_kz_svc_sync(text, jsonb) from public;
grant execute on function public.lm_kz_svc_sync(text, jsonb) to anon, authenticated;

create or replace function public._lm_kz_more() returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (
    select day, (i->'detail'->>'used')::numeric used
    from hakim_billing, jsonb_array_elements(coalesce(data->'items', '[]'::jsonb)) i
    where i->>'k' = 'gateway' and i->'detail'->>'used' is not null
  ), m as (
    select to_char(day, 'YYYY-MM') m, max(used) top, min(used) low from g group by 1
  ), p as (
    select m, top - coalesce(lag(top) over (order by m), low) used from m
  ), w as (
    select max(day) - min(day) days, max(used) - min(used) usd from g where day >= (select max(day) from g) - 7
  )
  select jsonb_build_object(
    'gw', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'used', round(used, 4),
             -- gateway calls that lm_ai_cost already counts by who: pictures and lessons, other makers' models («maker/model»)
             'counted', (select round(coalesce(sum(usd), 0), 4) from lm_ai_cost c where to_char(c.day, 'YYYY-MM') = p.m and (c.model = 'gateway-media' or c.model like '%/%'))) order by m), '[]'::jsonb) from p),
    'gw_day', (select case when days > 0 then round(usd / days, 4) else 0 end from w));
$$;
revoke all on function public._lm_kz_more() from public, anon, authenticated;

create or replace function public.lm_kz_fin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_kz_data() || _lm_kz_more();
end $$;
revoke all on function public.lm_kz_fin() from public;
grant execute on function public.lm_kz_fin() to authenticated;

create or replace function public.lm_kz_raw(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_kz_data() || _lm_kz_more() || jsonb_build_object('cfg', (select jsonb_build_object('hired', hired, 'rules', rules, 'st', st) from khazin_cfg where id = 1));
end $$;
revoke all on function public.lm_kz_raw(text) from public;
grant execute on function public.lm_kz_raw(text) to anon, authenticated;

select 'kz-services ready' as ok;
