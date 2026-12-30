-- Living Muslim: how many people use a service (28.12.2026, mockup services-reviews/people approved by Ильгиз).
-- Instead of the «downloads» of an app store. Two separate things:
-- 1. For everyone: counted from the anonymous section counter (usage: real visitors only, see usage-real.sql). An exact number
--    leaves the server only from 50 people on; below that only the order («Чаще всего открывают») and «Популярно на неделе».
-- 2. «В твоём круге»: which services an account opened (lm_svc_used), told only as a number, from 3 people on, never when
--    it would be (almost) everybody, never for private services, and nobody ever gets a name.
-- Run after usage-real.sql, open-circles.sql. Safe to run more than once. Deletes nothing.

create table if not exists public.lm_svc_used (
  uid uuid not null references public.users(uid) on delete cascade,
  svc text not null,
  at date not null default (now() at time zone 'utc')::date,
  primary key (uid, svc)
);
create table if not exists public.lm_svc_people_kept (id int primary key check (id = 1), at timestamptz not null, data json not null);
alter table public.lm_svc_used enable row level security;
alter table public.lm_svc_people_kept enable row level security;
revoke all on public.lm_svc_used, public.lm_svc_people_kept from anon, authenticated;

-- Services counted for everyone: all but the rooms by invitation (sira). tests/unit-svc-cats.mjs compares it with the app.
create or replace function public._lm_svc_ids() returns text[] language sql immutable as $$
  select array['prayer', 'quran', 'azkar', 'dua', 'tibb', 'jobs', 'business', 'qibla', 'mosques', 'tasbih', 'khutba', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'english',
    'videos', 'books', 'mentor', 'new', 'tests', 'nikah', 'basket', 'halal', 'food', 'workout', 'quit', 'focus', 'games'] $$;
-- Private: never kept by account.
create or replace function public._lm_svc_private() returns text[] language sql immutable as $$ select array['jobs', 'nikah', 'quit', 'new', 'tests', 'mentor', 'tibb'] $$;
revoke all on function public._lm_svc_ids(), public._lm_svc_private() from public, anon, authenticated;

-- {top: [ids, most opened first, 30 days, at least 5 people, 10 at most], hot: [3 at most, 7 days, at least 3 people], people: {id: n from 50 on}}
-- Worked out at most once in 10 minutes.
create or replace function public.lm_svc_people() returns json
language plpgsql volatile security definer set search_path = public as $$
declare k lm_svc_people_kept; today date := (now() at time zone 'utc')::date; d json;
begin
  select * into k from lm_svc_people_kept where id = 1;
  if k.id is not null and (k.at > now() - interval '10 minutes' or not pg_try_advisory_xact_lock(771228)) then return k.data; end if;
  with u as (
    select substr(act, strpos(act, '_') + 1) svc, vid, day from usage where sec = 'services' and (act like 'open\_%' or act like 'in\_%')
  ), c as (
    select svc, count(distinct vid)::int p, (count(distinct vid) filter (where day > today - 30))::int m, (count(distinct vid) filter (where day > today - 7))::int w
    from u where svc = any (_lm_svc_ids()) group by svc
  )
  select json_build_object(
    'top', coalesce((select json_agg(svc order by m desc, p desc, svc) from (select * from c where m >= 5 order by m desc, p desc, svc limit 10) t), '[]'::json),
    'hot', coalesce((select json_agg(svc order by w desc, m desc, svc) from (select * from c where w >= 3 order by w desc, m desc, svc limit 3) h), '[]'::json),
    'people', coalesce((select json_object_agg(svc, p) from c where p >= 50), '{}'::json)) into d;
  insert into lm_svc_people_kept (id, at, data) values (1, now(), d) on conflict (id) do update set at = excluded.at, data = excluded.data;
  return d;
end $$;

-- I opened a service (the app says so once a day for each).
create or replace function public.lm_svc_opened(p_uid uuid, p_token text, p_svc text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_svc is null or not (p_svc = any (_lm_svc_ids())) or p_svc = any (_lm_svc_private()) or not _lm_ok(p_uid, p_token) then return false; end if;
  -- only for people of a closed circle: for others there is nobody to tell the number to
  if not exists (select 1 from members m where m.uid = p_uid and not exists (select 1 from circle_open o where o.code = m.code)) then return false; end if;
  insert into lm_svc_used (uid, svc) values (p_uid, p_svc) on conflict (uid, svc) do update set at = excluded.at;
  return true;
end $$;

-- The consent about faith data was taken back: nothing of it stays.
create or replace function public.lm_svc_forget(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  delete from lm_svc_used where uid = p_uid;
  return true;
end $$;

-- {svc: n}: people of my closed circles (up to 50 in a circle) who opened it in the last 90 days, without me.
create or replace function public.lm_svc_circle(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return '{}'::json; end if;
  return (
    with mine as (
      select m.code from members m where m.uid = p_uid and not exists (select 1 from circle_open o where o.code = m.code)
        and (select count(*) from members x where x.code = m.code) <= 50
    ), others as (select distinct m.uid from members m join mine using (code) where m.uid <> p_uid),
    c as (select s.svc, count(*)::int n from lm_svc_used s join others using (uid)
      where s.at > (now() at time zone 'utc')::date - 90 and not (s.svc = any (_lm_svc_private())) group by s.svc)
    select coalesce(json_object_agg(svc, n), '{}'::json) from c where n >= 3 and n <= (select count(*) from others) - 2);
end $$;

revoke all on function public.lm_svc_people(), public.lm_svc_opened(uuid, text, text), public.lm_svc_forget(uuid, text), public.lm_svc_circle(uuid, text) from public;
grant execute on function public.lm_svc_people(), public.lm_svc_opened(uuid, text, text), public.lm_svc_forget(uuid, text), public.lm_svc_circle(uuid, text) to anon, authenticated;
select 'service people ready' as done;
