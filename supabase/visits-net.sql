-- Living Muslim: робот уходит из отчёта сразу, серверы дата-центров считаются отдельно (28.12.2026, Ильгиз: «давай»).
-- Run once in Supabase → SQL Editor, after visits-touch.sql and online.sql. Safe to run again. Nothing is deleted.
--
-- Why: on 28.12 the report showed 7 people from the US. Four were the known robot of /prayer: _lm_waves recognised them, but
-- the sweep ran only when the next person came, and nobody did for an hour.
--
-- 1) lm_hq_sweep: «Аналитика» sweeps before it reads the numbers. Visits of robots start the sweep too.
-- 2) New reason 'net': the visit came from the network of a data centre (api/_dcnet.js; VPN services are not in that list).
--    A touch is not enough here, robots learned it. A person comes back into the reports by a real action in a service,
--    a touch on a second page or a visit on another day.
-- 3) Visits set aside as 'net' help to recognise the waves of the same robot from other networks.

create or replace function public._lm_waves(p_from date) returns table (vid text)
language sql stable security definer set search_path = public as $$
  with a as materialized (
    select v.vid, v.page, v.country, v.ref, v.lang, v.city, v.act, v.first_at t, true fresh from visits v
    where v.day >= p_from and v.hits = 1 and v.device = 'desktop' and v.ref <> '' and v.page <> 'app'
      and v.first_at < now() - interval '10 minutes' and v.last_at < v.first_at + interval '5 minutes'
      and not exists (select 1 from visits w where w.vid = v.vid and (w.day, w.page) <> (v.day, v.page))
      and not exists (select 1 from usage u where u.vid = v.vid and not _lm_passive(u.act))
    union all
    select o.vid, o.page, o.country, o.ref, o.lang, o.city, o.act, o.first_at, false from visits_other o
    where o.day >= p_from - 3 and o.why in ('wave', 'net')),
  -- Every visit is looked at twice: by the old kind (site, language; no touch) and by the strict one (page and country too).
  c as (select vid, city, t, fresh, 'n' || '|' || ref || '|' || lang kind from a where not act
        union all select vid, city, t, fresh, 's' || '|' || ref || '|' || lang || '|' || page || '|' || country from a),
  g as (select *, case when t - lag(t) over (partition by kind order by t, vid) < interval '90 seconds' then 0 else 1 end s from c),
  i as (select *, sum(s) over (partition by kind order by t, vid) w from g),
  w as (select kind, w, min(t) t from i group by 1, 2 having count(*) > 1 and count(distinct city) > 1)
  select distinct c.vid from c where c.fresh
    and (select count(*) from w where w.kind = c.kind and w.t between c.t - interval '3 days' and c.t + interval '3 days') >= 3
$$;
revoke all on function public._lm_waves(date) from public, anon, authenticated;

create or replace function public._lm_back(p_vid text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  with m as (delete from visits_other where vid = p_vid and why in ('wave', 'fb', 'net') returning *)
  insert into visits as t (day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc)
  select day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc from m
  on conflict (day, vid, page) do update set hits = t.hits + excluded.hits, first_at = least(t.first_at, excluded.first_at),
    ref = case when t.ref = '' then excluded.ref else t.ref end, utm = case when t.utm = '' then excluded.utm else t.utm end;
end $$;
revoke all on function public._lm_back(text) from public, anon, authenticated;

-- Did something in a service or the app: not «opened», not the mark of the way there (via:…).
create or replace function public._lm_did(p_act text) returns boolean language sql immutable as $$ select not _lm_passive(p_act) and p_act not like 'open%' and p_act not like 'via:%' $$;
revoke all on function public._lm_did(text) from public, anon, authenticated;

create or replace function public._lm_sweep_now(p_from date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare ids text[]; k text;
begin
  -- People on a network of servers: they did something, so back with everything they opened.
  for k in select distinct o.vid from visits_other o join usage_other u using (vid) where o.why = 'net' and o.day >= p_from and _lm_did(u.act)
             and not exists (select 1 from visits_other m where m.vid = o.vid and m.why = 'me') loop
    perform _lm_back(k);
    with m as (delete from usage_other where vid = k returning *)
    insert into usage as t (day, vid, sec, act, n) select day, vid, sec, act, n from m
    on conflict (day, vid, sec, act) do update set n = least(t.n + excluded.n, 100000);
  end loop;
  select array_agg(distinct x.vid) into ids from _lm_waves(p_from) x;
  if ids is null then return 0; end if;
  return _lm_aside(ids, 'wave');
end $$;
revoke all on function public._lm_sweep_now(date) from public, anon, authenticated;

-- For the Штаб, before lm_hq_stats (it only reads). The same rights; at most once in 20 seconds.
create or replace function public.lm_hq_sweep() returns void
language plpgsql volatile security definer set search_path = public, auth as $$
begin
  if not coalesce(_lm_super_hq() or (_lm_hq_fresh() and _lm_can('stats', 'view')), false) then return; end if;
  update lm_sweep set at = now() where id = 1 and at < now() - interval '20 seconds';
  if found then perform _lm_sweep_now((now() at time zone 'utc')::date - 4); end if;
end $$;
revoke all on function public.lm_hq_sweep() from public, anon;
grant execute on function public.lm_hq_sweep() to authenticated;

create or replace function public.lm_hit3(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  k text := coalesce(p ->> 'vid', ''); pg text := coalesce(p ->> 'page', ''); y text := left(coalesce(p ->> 'why', ''), 10);
  a boolean := coalesce(p ->> 'act', '') = 'true'; up boolean := coalesce(p ->> 'up', '') = 'true';
  z text := case when p ->> 'tzc' ~ '^[A-Z]{2}$' then p ->> 'tzc' else '' end;
  today date := (now() at time zone 'utc')::date; f text[];
begin
  if k !~ '^[a-z0-9]{8,40}$' or pg not in ('landing', 'app', 'guide', 'privacy', 'blog',
      'halal', 'prayer', 'qibla', 'mosques', 'zakat', 'quran', 'azkar', 'khutba', 'courses', 'course', 'new', 'food', 'umrah', 'basket', 'books',
      'ramadan', 'arabic', 'english', 'workout', 'ask', 'nikah', 'dua', 'namaz', 'test-umrah', 'test-salah', 'test-hard',
      'services', 'investors', 'news', 'contacts', 'rules', 'terms') then return; end if;
  f := array[left(coalesce(p ->> 'ref', ''), 80), left(coalesce(p ->> 'utm', ''), 60), left(coalesce(p ->> 'country', ''), 2),
             left(coalesce(p ->> 'city', ''), 60), left(coalesce(p ->> 'device', ''), 10), left(coalesce(p ->> 'lang', ''), 5)];
  -- A known person is not hidden by one visit that looks like a server (Facebook, a data centre).
  if y in ('fb', 'net') and exists (select 1 from visits where vid = k) then y := ''; end if;
  -- Set aside because of the network, but here on another day, or touched a second page: a person behind a work network or a VPN.
  if y = 'net' and exists (select 1 from visits_other where vid = k and why = 'net' and (day < today or (a and page <> pg))) then y := ''; end if;
  if y <> '' then
    insert into visits_other(vid, page, ref, utm, country, city, device, lang, why, host, act, tzc)
    values (k, pg, f[1], f[2], f[3], f[4], f[5], f[6], y, left(coalesce(p ->> 'host', ''), 80), a, z)
    on conflict (day, vid, page) do update set hits = visits_other.hits + case when up then 0 else 1 end, last_at = now(), act = visits_other.act or a;
    -- Robots clean up after themselves: the sweep no longer waits for the next person.
    update lm_sweep set at = now() where id = 1 and at < now() - interval '10 minutes';
    if found then perform _lm_sweep_now(today - 4); end if;
    return;
  end if;
  -- Set aside before, but touched the page or came another day: a person after all.
  if exists (select 1 from visits_other where vid = k and (why in ('wave', 'fb') and (a or day < today) or why = 'net')) then perform _lm_back(k); end if;
  insert into visits(vid, page, ref, utm, country, city, device, lang, act, tzc)
  values (k, pg, f[1], f[2], f[3], f[4], f[5], f[6], a, z)
  on conflict (day, vid, page) do update set hits = visits.hits + case when up then 0 else 1 end, last_at = now(),
    utm = case when visits.utm = '' then excluded.utm else visits.utm end, act = visits.act or a,
    tzc = case when visits.tzc = '' then excluded.tzc else visits.tzc end;
  -- A real person: what this browser opened before the visit arrived goes to the reports.
  if exists (select 1 from usage_other where vid = k) and _lm_real(k) then
    with m as (delete from usage_other where vid = k returning *)
    insert into usage(day, vid, sec, act, n) select day, vid, sec, act, n from m
    on conflict (day, vid, sec, act) do update set n = least(usage.n + excluded.n, 100000);
  end if;
  update lm_sweep set at = now() where id = 1 and at < now() - interval '10 minutes';
  if found then perform _lm_sweep_now(today - 4); end if;
end $$;
revoke all on function public.lm_hit3(jsonb) from public;
grant execute on function public.lm_hit3(jsonb) to anon, authenticated;

-- Once: what is already recognised.
select public._lm_sweep_now((now() at time zone 'utc')::date - 4) as set_aside;
