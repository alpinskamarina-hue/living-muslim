-- Living Muslim: честная аналитика (25.12.2026, макет /mnt/project-files/analytics-live/mockup.png утверждён Ильгизом).
-- Run once in Supabase → SQL Editor, after usage-real.sql and hq-users.sql. Safe to run again. Nothing is deleted:
-- what is not a person moves from `visits` to `visits_other` with the reason, and comes back by itself when that
-- browser touches the page or returns another day.
--
-- Why: from 23.12 a robot opened the city pages «from Google»: every ~2 hours, 1–10 visits in the same minute from
-- different US towns, always a computer, one page, no touch. Search Console showed 0 clicks from the US for those days.
--
-- 1) visits.act: the person tapped, pressed a key or turned the wheel. visits.tzc: country of the phone's time zone
--    (two letters, api/_tz.js), to notice a VPN. Both come from public/hit.js; old rows have none.
-- 2) New reasons in visits_other: 'wave' (series of equal visits, _lm_sweep) and 'fb' (servers of Facebook, api/hit.js).
-- 3) lm_hq_stats: living people apart from those who only opened a page, what was set aside, countries by the clock.

alter table public.visits add column if not exists act boolean not null default false;
alter table public.visits add column if not exists tzc text not null default '';
alter table public.visits_other add column if not exists act boolean not null default false;
alter table public.visits_other add column if not exists tzc text not null default '';
create index if not exists visits_day on public.visits (day);

-- What a page counts by itself when it opens. Anything else in `usage` is something the person did.
create or replace function public._lm_passive(p_act text) returns boolean language sql immutable as $$ select p_act in ('page', 'city', 'open') $$;
revoke all on function public._lm_passive(text) from public, anon, authenticated;

-- Living people of the days a..b: touched the page, opened the app, did something in a service, or came on more than one day.
create or replace function public._lm_live(a date, b date) returns table (vid text)
language sql stable security definer set search_path = public as $$
  select v.vid from visits v where v.day between a and b and (v.act or v.page = 'app')
  union select u.vid from usage u where u.day between a and b and not _lm_passive(u.act)
  union select v.vid from visits v where v.day between a and b and exists (select 1 from visits w where w.vid = v.vid and w.day < v.day)
  union select v.vid from visits v where v.day between a and b group by v.vid having count(distinct v.day) > 1
$$;
revoke all on function public._lm_live(date, date) from public, anon, authenticated;

-- Set a browser aside / bring it back, together with its rows of the section counter.
create or replace function public._lm_aside(p_vids text[], p_why text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  with m as (delete from visits where vid = any (p_vids) returning *)
  insert into visits_other(day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc, why, host)
  select day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc, p_why, '' from m
  on conflict (day, vid, page) do nothing;
  get diagnostics c = row_count;
  with m as (delete from usage where vid = any (p_vids) returning *)
  insert into usage_other as t (day, vid, sec, act, n) select day, vid, sec, act, n from m
  on conflict (day, vid, sec, act) do update set n = least(t.n + excluded.n, 100000);
  return c;
end $$;
revoke all on function public._lm_aside(text[], text) from public, anon, authenticated;

create or replace function public._lm_back(p_vid text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  with m as (delete from visits_other where vid = p_vid and why in ('wave', 'fb') returning *)
  insert into visits as t (day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc)
  select day, vid, page, ref, utm, country, city, device, lang, hits, first_at, last_at, act, tzc from m
  on conflict (day, vid, page) do update set hits = t.hits + excluded.hits, first_at = least(t.first_at, excluded.first_at),
    ref = case when t.ref = '' then excluded.ref else t.ref end, utm = case when t.utm = '' then excluded.utm else t.utm end;
end $$;
revoke all on function public._lm_back(text) from public, anon, authenticated;

-- Series of equal visits. A visit is suspicious when a computer opened one page once, came from another site and never
-- touched anything. Suspicious visits of one kind (site, language) less than 90 s apart from 2+ towns are a wave. Three
-- waves of one kind within 3 days: a robot, and all suspicious visits of that kind in those days are set aside.
create or replace function public._lm_waves(p_from date) returns table (vid text)
language sql stable security definer set search_path = public as $$
  with c as materialized (
    select v.vid, v.ref, v.lang, v.city, v.first_at t from visits v
    where v.day >= p_from and not v.act and v.hits = 1 and v.device = 'desktop' and v.ref <> '' and v.page <> 'app'
      and v.first_at < now() - interval '10 minutes'
      and not exists (select 1 from visits w where w.vid = v.vid and (w.day, w.page) <> (v.day, v.page))
      and not exists (select 1 from usage u where u.vid = v.vid and not _lm_passive(u.act))),
  g as (select *, case when t - lag(t) over (partition by ref, lang order by t, vid) < interval '90 seconds' then 0 else 1 end s from c),
  i as (select *, sum(s) over (partition by ref, lang order by t, vid) w from g),
  w as (select ref, lang, w, min(t) t from i group by 1, 2, 3 having count(*) > 1 and count(distinct city) > 1)
  select c.vid from c where (select count(*) from w where w.ref = c.ref and w.lang = c.lang and w.t between c.t - interval '3 days' and c.t + interval '3 days') >= 3
$$;
revoke all on function public._lm_waves(date) from public, anon, authenticated;

-- The sweep runs by itself from lm_hit3, at most once in 10 minutes.
create table if not exists public.lm_sweep (id int primary key default 1 check (id = 1), at timestamptz not null default 'epoch');
insert into public.lm_sweep default values on conflict do nothing;
alter table public.lm_sweep enable row level security;
revoke all on public.lm_sweep from anon, authenticated;

create or replace function public._lm_sweep_now(p_from date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare ids text[];
begin
  select array_agg(distinct x.vid) into ids from _lm_waves(p_from) x;
  if ids is null then return 0; end if;
  return _lm_aside(ids, 'wave');
end $$;
revoke all on function public._lm_sweep_now(date) from public, anon, authenticated;

-- The visit counter. p: vid, page, ref, utm, country, city, device, lang, host, why, tzc, act (touched), up (only «touched
-- after all», the visit itself was sent before).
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
  if y <> '' then
    -- A known person is not hidden by one visit that looks like a server of Facebook.
    if y = 'fb' and exists (select 1 from visits where vid = k) then y := ''; end if;
  end if;
  if y <> '' then
    insert into visits_other(vid, page, ref, utm, country, city, device, lang, why, host, act, tzc)
    values (k, pg, f[1], f[2], f[3], f[4], f[5], f[6], y, left(coalesce(p ->> 'host', ''), 80), a, z)
    on conflict (day, vid, page) do update set hits = visits_other.hits + case when up then 0 else 1 end, last_at = now(), act = visits_other.act or a;
    return;
  end if;
  -- Set aside before, but touched the page or came another day: a person after all.
  if exists (select 1 from visits_other where vid = k and why in ('wave', 'fb') and (a or day < today)) then perform _lm_back(k); end if;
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

create or replace function public.lm_hq_stats(p_days int default 7, p_cc text default null) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare
  nd int := greatest(1, least(coalesce(p_days, 7), 365));
  today date := (now() at time zone 'utc')::date;
  d0 date := today - nd + 1;
  p0 date := today - 2 * nd + 1;              -- the period before, for «▲ / ▼»
  sup boolean := _lm_super_hq();
  r lm_team;
  ccs text[];                                 -- null = all countries
  res json;
begin
  if sup then
    ccs := case when coalesce(p_cc, '') ~ '^[A-Za-z]{2}$' then array[upper(p_cc)] end;
  else
    if not _lm_hq_fresh() or not _lm_can('stats', 'view') then return null; end if;
    select * into r from lm_team where email = _lm_me() and active and (until is null or until > now());
    if cardinality(r.countries) > 0 then
      ccs := case when upper(coalesce(p_cc, '')) = any (r.countries) then array[upper(p_cc)] else r.countries end;
    else
      ccs := case when coalesce(p_cc, '') ~ '^[A-Za-z]{2}$' then array[upper(p_cc)] end;
    end if;
  end if;

  with me as (select distinct vid from visits_other where why = 'me'),
       v as (select * from visits where day >= p0 and (ccs is null or country = any (ccs)) and vid not in (select vid from me)),
       cur as (select * from v where day >= d0),
       prev as (select * from v where day < d0),
       vids as (select distinct vid from cur),
       -- living people of the period and of the one before (_lm_live)
       lv as materialized (select vid from _lm_live(d0, today) intersect select vid from cur),
       lp as (select vid from _lm_live(p0, d0 - 1) intersect select vid from prev),
       -- one country and one clock country per person: the first of the period
       pc as (select distinct on (vid) vid, coalesce(nullif(country, ''), '?') c from cur order by vid, first_at),
       tz as (select distinct on (vid) vid, tzc t, coalesce(nullif(country, ''), '?') c from cur where tzc <> '' and vid in (select vid from lv) order by vid, first_at),
       bot as (select * from visits_other where day >= d0 and (ccs is null or country = any (ccs)))
  select json_build_object(
    'from', d0, 'days', nd, 'ccs', ccs, 'super', sup,
    'mine', case when sup then null else r.countries end,
    'visitors', _lm_k((select count(distinct vid) from cur), sup),
    'visitors_prev', _lm_k((select count(distinct vid) from prev), sup),
    'live', _lm_k((select count(*) from lv), sup),
    'live_prev', _lm_k((select count(*) from lp), sup),
    'bots', json_build_object('n', _lm_k((select count(distinct vid) from bot), sup),
      'why', (select coalesce(json_agg(x), '[]') from (select why k, _lm_k(count(distinct vid), sup) n from bot group by 1 order by count(distinct vid) desc) x),
      'places', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(city, ''), '?') || ', ' || coalesce(nullif(country, ''), '?') k, _lm_k(count(distinct vid), sup) n
                  from bot where why not in ('me', 'test') group by 1 order by count(distinct vid) desc limit 6) x)),
    'tz', json_build_object('n', _lm_k((select count(*) from tz), sup), 'vpn', _lm_k((select count(*) from tz where c <> '?' and c <> t), sup),
      'rows', (select coalesce(json_agg(x), '[]') from (select k, _lm_k(sum(a), sup) n, _lm_k(sum(b), sup) i from
                  (select t k, 1 a, 0 b from tz union all select c, 0, 1 from tz) y group by 1 order by sum(a) desc, sum(b) desc limit 20) x)),
    'app', _lm_k((select count(distinct vid) from cur where page = 'app'), sup),
    'new_visitors', _lm_k((select count(*) from (select vid from visits where (ccs is null or country = any (ccs)) group by vid having min(day) >= d0) x), sup),
    'returning', _lm_k((select count(*) from (select vid from cur group by vid having count(distinct day) > 1) x), sup),
    'active7', _lm_k((select count(distinct vid) from visits where day >= today - 6 and page = 'app' and (ccs is null or country = any (ccs))), sup),
    -- Accounts and emails are not tied to a country, so they are given only for «all countries».
    'accounts', case when ccs is null then (select count(*) from auth.users where created_at >= d0) end,
    'accounts_ok', case when ccs is null then (select count(*) from auth.users where created_at >= d0 and email_confirmed_at is not null) end,
    'accounts_prev', case when ccs is null then (select count(*) from auth.users where created_at >= p0 and created_at < d0) end,
    'accounts_total', case when ccs is null then (select count(*) from auth.users) end,
    'mails', case when ccs is null then (select count(*) from (select lower(email) e from signups where created >= d0 union select email from mail_prefs where created >= d0) x) end,
    'guests_total', case when ccs is null then (select count(*) from users where auth_id is null) end,
    'news_total', case when ccs is null then (select count(*) from mail_prefs where news and auth_id is not null) end,
    'series', (select coalesce(json_agg(json_build_object('d', g.d, 'v', _lm_k(coalesce(a.n, 0), sup), 'l', _lm_k(coalesce(a.l, 0), sup), 's', s.n) order by g.d), '[]')
               from (select t::date d from generate_series(d0::timestamp, today::timestamp, interval '1 day') t) g
               left join (select day, count(distinct vid) n, count(distinct vid) filter (where vid in (select vid from lv)) l from cur group by day) a on a.day = g.d
               left join (select created_at::date d, count(*) n from auth.users where ccs is null and created_at >= d0 group by 1) s on s.d = g.d),
    'countries', (select coalesce(json_agg(x), '[]') from (select c k, _lm_k(count(*), sup) n, _lm_k(count(lv.vid), sup) l from pc left join lv using (vid)
                   group by 1 order by count(lv.vid) desc, count(*) desc limit 15) x),
    'cities', (select coalesce(json_agg(x), '[]') from (select city || ', ' || country k, _lm_k(count(distinct vid), sup) n from cur where city <> '' group by 1 order by count(distinct vid) desc limit 12) x),
    'refs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(ref, ''), 'direct') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc limit 10) x),
    'devices', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(device, ''), '?') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc) x),
    'langs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(lang, ''), '?') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc limit 6) x),
    -- Sections and service pages from the anonymous counter (usage). In a country: only devices seen in that country.
    'sections', (select coalesce(json_agg(x), '[]') from (select u.sec k, _lm_k(count(distinct u.vid), sup) n from usage u
                  where u.day >= d0 and u.sec <> 'cycle' and (ccs is null or u.vid in (select vid from vids))
                  group by 1 order by count(distinct u.vid) desc limit 20) x),
    'services', (select coalesce(json_agg(x), '[]') from (select u.sec k, _lm_k(count(distinct u.vid), sup) n from usage u
                  where u.day >= d0 and u.act = 'page' and (ccs is null or u.vid in (select vid from vids))
                  group by 1 order by count(distinct u.vid) desc limit 15) x),
    'ga', case when ccs is null then (select coalesce(json_agg(json_build_object('week', g.week, 'data', g.data, 'partial', g.partial) order by g.week desc), '[]')
                                      from (select * from ga_weekly order by week desc limit 4) g) end
  ) into res;
  return res;
end $$;
revoke all on function public.lm_hq_stats(int, text) from public;
grant execute on function public.lm_hq_stats(int, text) to authenticated;

-- One time: the visits of the past. Waves of all days, and the servers of Facebook in its data-centre towns.
select public._lm_sweep_now(date '2026-11-01');
select public._lm_aside(array(
  select v.vid from public.visits v
  where v.country = 'US' and v.ref ~ '(^|\.)facebook\.com$' and lower(v.city) in ('forest city', 'fort worth', 'altoona', 'springfield', 'gallatin') and not v.act and v.hits = 1
    and not exists (select 1 from public.visits w where w.vid = v.vid and (w.day, w.page) <> (v.day, v.page))
    and not exists (select 1 from public.usage u where u.vid = v.vid and not public._lm_passive(u.act))), 'fb');

select why, count(distinct vid) as n from public.visits_other group by 1 order by 2 desc;
