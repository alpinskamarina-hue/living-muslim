-- Living Muslim: робот из той же пачки уходит из отчёта, даже если открыл другую страницу (29.12.2026, Ильгиз: «давай»).
-- Run once in Supabase → SQL Editor, after visits-net.sql. Safe to run again. Nothing is deleted.
--
-- Why: on 29.12 the report showed 5 people from the US, 4 of them came within seconds of a pack of the known robot. They were
-- missed because three opened another page (/ramadan, /qibla, /dua) and one was counted twice (hits = 2).
-- Checked on the live data by reading only: of 209 visitors since 23.12 the new part takes 5, none of the 41 whose phone
-- clock is of another country than their internet (VPN). A person set aside by mistake comes back as before (_lm_back).
-- Only _lm_waves changes. Do not run visits-live.sql, visits-touch.sql or visits-net.sql after this file.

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
  w as (select kind, w, min(t) t from i group by 1, 2 having count(*) > 1 and count(distinct city) > 1),
  r as materialized (select distinct c.vid from c where c.fresh
    and (select count(*) from w where w.kind = c.kind and w.t between c.t - interval '3 days' and c.t + interval '3 days') >= 3),
  -- Robots already known: set aside before, or found just now.
  k as materialized (select o.vid, o.country, o.ref, o.lang, o.city, o.first_at t from visits_other o where o.day >= p_from - 1 and o.why = 'wave'
    union all select v.vid, v.country, v.ref, v.lang, v.city, v.first_at from visits v join r using (vid))
  select vid from r
  union
  -- Came together with them: the same site, language and country, 90 seconds from two of them in two towns, whatever the page.
  select v.vid from visits v where v.day >= p_from and v.hits <= 3 and v.device = 'desktop' and v.ref <> '' and v.page <> 'app'
    and v.first_at < now() - interval '10 minutes' and v.last_at < v.first_at + interval '5 minutes'
    and not exists (select 1 from visits w where w.vid = v.vid and (w.day, w.page) <> (v.day, v.page))
    and not exists (select 1 from usage u where u.vid = v.vid and not _lm_passive(u.act))
    and (select count(distinct k.vid) > 1 and count(distinct k.city) > 1 from k where k.vid <> v.vid and k.ref = v.ref and k.lang = v.lang
           and k.country = v.country and k.t between v.first_at - interval '90 seconds' and v.first_at + interval '90 seconds')
$$;
revoke all on function public._lm_waves(date) from public, anon, authenticated;

-- Once: what is already recognised.
select public._lm_sweep_now((now() at time zone 'utc')::date - 4) as set_aside;
