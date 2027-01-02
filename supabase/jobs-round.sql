-- «Помощник сам обходит компании» (mockup approved by Ильгиз 02.01.2027, /mnt/project-files/jobs/auto/mockup.png).
-- At night the server looks for companies of the person's trade near their town, reads the companies' own sites (api/_jobsRound.js)
-- and in the morning the chat «Работа» names those that look for people. Every letter is still read and sent by the person.
-- Kept, only for who switched it on: professions, town (to about a kilometre) and distance; ids of the places looked at, for 30 days,
-- and of companies that look for people what their OWN site says. Nothing of Google Maps but the id and the kilometres is written.
-- Run after jobs-chat.sql and jobs-agent.sql. Safe to run again. Deletes nothing.

alter table public.job_agent add column if not exists near jsonb;             -- null: switched off
alter table public.job_agent add column if not exists near_day date;          -- looked through for this local day (later: a pause)
alter table public.job_agent add column if not exists near_at timestamptz;    -- the last try
alter table public.job_agent add column if not exists near_try int not null default 0;
alter table public.job_agent add column if not exists near_n int not null default 0;  -- whose turn among the kinds of companies
alter table public.job_agent add column if not exists near_out jsonb;         -- waits for the morning
alter table public.job_agent add column if not exists near_said date;         -- the last «nothing new»
create table if not exists public.job_sites (
  uid uuid not null references public.job_agent(uid) on delete cascade,
  gid text not null,
  st text not null,                            -- seek | none | closed | nosite
  job jsonb,                                   -- of 'seek': the vacancy as the company's own site names it
  at timestamptz not null default now(),
  primary key (uid, gid)
);
create index if not exists job_sites_at on public.job_sites (uid, at);
alter table public.job_sites enable row level security;
revoke all on public.job_sites from anon, authenticated;

-- «Поиск каждый день» as its owner sees it. null: no helper (and the probe of the app with p_uid null).
create or replace function public.lm_ja_near(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('near', g.near, 'first', g.near is not null and g.near_day is null,
    'seen', (select count(*) from job_sites s where s.uid = g.uid and s.at > now() - interval '7 days' and s.st in ('seek', 'none')),
    'seek', (select count(*) from job_sites s where s.uid = g.uid and s.at > now() - interval '7 days' and s.st = 'seek'),
    'sent', (select count(*) from job_apps a where a.uid = g.uid and a.at > now() - interval '7 days'),
    'got', (select count(distinct m.app) from job_mail m where m.uid = g.uid and m.dir = 'in' and m.at > now() - interval '7 days'),
    'found', coalesce((select json_agg(x.job order by x.at desc) from (select s.job, s.at from job_sites s where s.uid = g.uid and s.st = 'seek' and s.job is not null and s.at > now() - interval '30 days' order by s.at desc limit 60) x), '[]'::json))
    from job_agent g where g.uid = p_uid);
end $$;

-- The switch: {cats, cc, lat, lng, city, km} or null. Another trade or town: the next night begins anew.
create or replace function public.lm_ja_near_set(p_uid uuid, p_token text, p_near jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if jsonb_typeof(p_near) = 'null' then p_near := null; end if;
  if p_near is not null and (jsonb_typeof(p_near) <> 'object' or length(p_near::text) > 1500 or jsonb_typeof(p_near->'cats') is distinct from 'array' or jsonb_array_length(p_near->'cats') = 0
    or jsonb_typeof(p_near->'lat') is distinct from 'number' or jsonb_typeof(p_near->'lng') is distinct from 'number' or jsonb_typeof(p_near->'km') is distinct from 'number') then return json_build_object('error', 'bad'); end if;
  update job_agent set near = p_near, near_try = 0,
    near_out = case when p_near is null then null else near_out end,
    -- a pause of some days ends with new wishes; today's round is not done twice
    near_day = case when near is distinct from p_near and p_near is not null and near_day > current_date then current_date else near_day end
    where uid = p_uid;
  if not found then return json_build_object('error', 'off'); end if;
  return lm_ja_near(p_uid, p_token);
end $$;

-- ===== the server (api/_jobsRound.js) =====
-- Whose round is it now? Taken at once, so that two minutes never do the same one. Night, or for a first round the day at once.
create or replace function public.lm_ja_near_due(p_secret text, p_max int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r record; o jsonb := '[]'::jsonb;
begin
  if not _lm_ja_srv(p_secret) then return null; end if;
  for r in select g.uid, g.near, g.near_n, g.near_day, g.lang, (now() at time zone c.tz)::date as d from job_agent g join job_chat c on c.uid = g.uid
    where c.is_on and g.near is not null and g.near_out is null
      and case when g.near_day is null then (now() at time zone c.tz)::time between time '07:00' and time '21:30'
        else g.near_day < (now() at time zone c.tz)::date and (now() at time zone c.tz)::time between time '02:00' and time '08:15' end
      and (g.near_at is null or g.near_at < now() - interval '20 minutes') and (g.near_try < 2 or g.near_at < now() - interval '20 hours')
    order by g.near_day nulls first, g.near_at nulls first limit least(greatest(coalesce(p_max, 1), 1), 5) for update of g skip locked
  loop
    update job_agent set near_at = now(), near_try = case when near_try >= 2 then 1 else near_try + 1 end where uid = r.uid;
    o := o || jsonb_build_object('uid', r.uid, 'near', r.near, 'n', r.near_n, 'lang', r.lang, 'day', r.d, 'first', r.near_day is null,
      'skip', coalesce((select jsonb_agg(s.gid) from job_sites s where s.uid = r.uid and s.at > now() - interval '30 days'), '[]'::jsonb),
      'had', coalesce((select jsonb_agg(a.jid) from job_apps a where a.uid = r.uid and a.jid like 'site:%'), '[]'::jsonb));
  end loop;
  return o;
end $$;

-- What the round found. p_seen: [{g, st, job}]; p_rows: the companies for the morning; p_rest: days to rest when there is little left.
create or replace function public.lm_ja_near_put(p_secret text, p_uid uuid, p_day date, p_n int, p_seen jsonb, p_rows jsonb, p_rest int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare f boolean;
begin
  if not _lm_ja_srv(p_secret) then return false; end if;
  select near_day is null into f from job_agent where uid = p_uid and near is not null for update;
  if not found then return false; end if; -- switched off meanwhile: nothing is kept
  insert into job_sites (uid, gid, st, job) select p_uid, left(x->>'g', 300), x->>'st', case when x->>'st' = 'seek' then x->'job' end from jsonb_array_elements(coalesce(p_seen, '[]'::jsonb)) x
    where coalesce(x->>'g', '') <> '' and x->>'st' in ('seek', 'none', 'closed', 'nosite')
    on conflict (uid, gid) do update set st = excluded.st, job = excluded.job, at = now();
  update job_agent set near_day = p_day + least(greatest(coalesce(p_rest, 0), 0), 7), near_try = 0, near_n = coalesce(p_n, near_n),
    near_out = jsonb_build_object('rows', coalesce(p_rows, '[]'::jsonb), 'first', f, 'km', near->'km',
      'n', (select count(*) from jsonb_array_elements(coalesce(p_seen, '[]'::jsonb)) x where coalesce(x->>'g', '') <> '' and x->>'st' in ('seek', 'none'))) where uid = p_uid;
  return true;
end $$;

-- Once a minute: what was found is told at 08:30 of the person's place, a first round at once; «nothing new» at most once a week.
create or replace function public.lm_ja_near_say(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r record; o jsonb := '[]'::jsonb; d date; c int;
begin
  if not _lm_ja_srv(p_secret) then return null; end if;
  delete from job_sites where at < now() - interval '30 days';
  delete from job_msgs where at < now() - interval '30 days' and body->>'k' = 'near';
  for r in select g.uid, g.near_out as x, g.near_said, c.tz, now() at time zone c.tz as l from job_agent g join job_chat c on c.uid = g.uid
    where g.near_out is not null and c.is_on and ((g.near_out->>'first')::boolean or (now() at time zone c.tz)::time between time '08:30' and time '20:00')
    limit 200 for update of g skip locked
  loop
    d := r.l::date; c := jsonb_array_length(r.x->'rows');
    update job_agent set near_out = null, near_said = case when c = 0 and (near_said is null or near_said <= d - 7 or (r.x->>'first')::boolean) then d else near_said end where uid = r.uid;
    if c > 0 or r.near_said is null or r.near_said <= d - 7 or (r.x->>'first')::boolean then
      perform _lm_ja_say(r.uid, 'n:' || d, jsonb_build_object('k', 'near', 'rows', r.x->'rows', 'n', r.x->'n', 'km', r.x->'km'));
    end if;
    if c > 0 then
      o := o || jsonb_build_object('n', c, 'job', r.x->'rows'->0, 'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs)) from push_subs s where s.uid = r.uid), '[]'::jsonb));
    end if;
  end loop;
  return o;
end $$;

revoke all on function public.lm_ja_near(uuid, text), public.lm_ja_near_set(uuid, text, jsonb), public.lm_ja_near_due(text, int), public.lm_ja_near_put(text, uuid, date, int, jsonb, jsonb, int), public.lm_ja_near_say(text) from public;
grant execute on function public.lm_ja_near(uuid, text), public.lm_ja_near_set(uuid, text, jsonb), public.lm_ja_near_due(text, int), public.lm_ja_near_put(text, uuid, date, int, jsonb, jsonb, int), public.lm_ja_near_say(text) to anon, authenticated;
notify pgrst, 'reload schema';
