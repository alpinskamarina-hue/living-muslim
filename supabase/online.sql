-- Living Muslim: «Сейчас в приложении» (26.12.2026, макет /mnt/project-files/analytics-now/mockup.png утверждён Ильгизом).
-- Run once in Supabase → SQL Editor, after visits-live.sql. Safe to run again. Adds only, changes no old data.
--
-- An open and visible page sends a sign once a minute (public/hit.js → api/hit.js → lm_online_ping). «Now» = a sign in
-- the last 130 seconds. Robots, test links, the Штаб itself and the owner's own phone send nothing or are refused here.
--
-- lm_online: one row per browser, removed an hour after its last sign, so no history of a person is kept.
-- lm_online_h: numbers only, the most people at one moment in each hour; cc = country, '' = all countries.

create table if not exists public.lm_online (vid text primary key, at timestamptz not null default now(), app boolean not null, sec text not null default '', country text not null default '');
create index if not exists lm_online_at on public.lm_online (at);
create table if not exists public.lm_online_h (h timestamptz not null, cc text not null, n int not null default 0, last_at timestamptz, primary key (h, cc));
alter table public.lm_online enable row level security;
alter table public.lm_online_h enable row level security;
revoke all on public.lm_online, public.lm_online_h from public, anon, authenticated;

-- p: vid, app (in the app, not on the site), sec (the section opened last), country.
create or replace function public.lm_online_ping(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  k text := coalesce(p ->> 'vid', ''); a boolean := coalesce(p ->> 'app', '') = 'true';
  s text := case when p ->> 'sec' ~ '^[a-z0-9_:-]{1,48}$' and p ->> 'sec' not in ('cycle', 'period') then p ->> 'sec' else '' end;
  c text := case when p ->> 'country' ~ '^[A-Z]{2}$' then p ->> 'country' else '' end;
begin
  if k !~ '^[a-z0-9]{8,40}$' then return; end if;
  -- Only a browser the visit counter took for a person (robots are in visits_other), and never the owner.
  if not exists (select 1 from visits where vid = k) or exists (select 1 from visits_other where vid = k and why = 'me') then return; end if;
  insert into lm_online as t (vid, at, app, sec, country) values (k, now(), a, s, c)
  on conflict (vid) do update set at = now(), app = excluded.app, sec = excluded.sec, country = excluded.country;
  if a then
    insert into lm_online_h as t (h, cc, n, last_at)
    select date_trunc('hour', now()), x.cc, (select count(*) from lm_online o where o.app and o.at > now() - interval '130 seconds' and (x.cc = '' or o.country = x.cc)), now()
    from (select '' cc union select c) x
    on conflict (h, cc) do update set n = greatest(t.n, excluded.n), last_at = now();
  end if;
  delete from lm_online where at < now() - interval '1 hour';
  delete from lm_online_h where h < now() - interval '90 days';
end $$;
revoke all on function public.lm_online_ping(jsonb) from public;
grant execute on function public.lm_online_ping(jsonb) to anon, authenticated;

-- For the Штаб. Rights and countries are the same as in lm_hq_stats: numbers under 5 are hidden from the team (-1).
create or replace function public.lm_hq_online(p_cc text default null) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare
  sup boolean := _lm_super_hq(); r lm_team; ccs text[]; one text; res json;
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
  -- Hours are kept per country and for all: peaks of several countries do not add up, so for a few countries there are none.
  one := case when ccs is null then '' when cardinality(ccs) = 1 then ccs[1] end;

  with o as (select * from lm_online where at > now() - interval '130 seconds' and (ccs is null or country = any (ccs)))
  select json_build_object(
    'n', _lm_k((select count(*) from o where app), sup),
    'site', _lm_k((select count(*) from o where not app), sup),
    -- A moment of one person: only for the super-admin.
    'last', case when sup then (select max(last_at) from lm_online_h where cc = one) end,
    'secs', (select coalesce(json_agg(x), '[]') from (select sec k, _lm_k(count(*), sup) n from o where app group by 1 order by count(*) desc, 1 limit 12) x),
    'countries', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(country, ''), '?') k, _lm_k(count(*), sup) n from o where app group by 1 order by count(*) desc, 1 limit 12) x),
    'hours', case when one is not null then (select coalesce(json_agg(x order by x.h), '[]') from (select h, _lm_k(n, sup) n from lm_online_h where cc = one and h > now() - interval '25 hours') x) end
  ) into res;
  return res;
end $$;
revoke all on function public.lm_hq_online(text) from public;
grant execute on function public.lm_hq_online(text) to authenticated;

select 'online ready' as ok;
