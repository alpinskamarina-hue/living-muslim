-- Living Muslim: the robot from the US learned to «touch» the page (27.12.2026).
-- Run once in Supabase → SQL Editor, after visits-live.sql. Safe to run again. Nothing is deleted: visits move to
-- `visits_other` (why = 'wave') and come back by themselves when that browser returns or touches the page later.
--
-- Why: _lm_waves (visits-live.sql) looked only at visits without a touch. From 26–27.12 the same robot (every ~2 hours,
-- 1–5 computers in one minute from different US towns, «from Google», one page /prayer, English) also sends a touch,
-- so 25 of its 26 visits on 27.12 were counted as living people.
--
-- 1) A touch no longer saves a visit from being part of a wave. With touches the kind is stricter: the same page and
--    country too, not only the same site and language. Without a touch the rule stays as it was.
-- 2) Waves already set aside count too, so a known robot goes at the next sweep, not after three new waves.
-- 3) Still a person: did something in a service, opened a second page, came another day, or was here again 5+ minutes later.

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
    where o.day >= p_from - 3 and o.why = 'wave'),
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

-- Once: the visits of the last days that were counted as people.
select public._lm_sweep_now((now() at time zone 'utc')::date - 4) as set_aside;
