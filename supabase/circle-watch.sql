-- Living Muslim: «Хаким отвечает за Круг» (29.12.2026, макет /mnt/project-files/circle-hakim/mockup.png утверждён).
-- Run once in Supabase → SQL Editor. Safe to run again. Needs hakim.sql (_lm_secret_ok), admin.sql / team.sql (_lm_is_admin),
-- bot-guard.sql (_lm_ip, _lm_rate_take), chat.sql, dm.sql. Nothing existing is changed or deleted.
--
-- How the check works (api/_circle_watch.js): two test members, one closed circle and one chat of two are made for the few seconds of a
-- check and deleted at its end with everything in them. So nobody can find them, and Analytics, which counts what is there, never keeps them.
--
--   lm_cw_live   the test members of the check that runs right now (empty between checks); what a broken-off check left is deleted by the next one.
--   lm_cw_runs   the results: what worked and how long it took. 90 days.
--   lm_cw_days   numbers from the phones: a day, what happened and how many times. NO person, NO chat, NO time, NO phone. 400 days.
--   lm_cw_state  one row: what is broken now, so that the owner is told once.

create table if not exists public.lm_cw_live (
  id int primary key default 1 check (id = 1),
  a uuid not null, b uuid not null, circle text not null, dm text not null,
  at timestamptz not null default now()
);
create table if not exists public.lm_cw_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  whole boolean not null default false,          -- the full check of the morning (else the short one of every hour)
  lvl text not null check (lvl in ('ok', 'once', 'warn', 'bad', 'none')),  -- once = failed for the first time, is asked again; none = the check itself did not run
  title text not null default '',
  data jsonb not null default '{}'
);
create index if not exists lm_cw_runs_at on public.lm_cw_runs(at desc);
create table if not exists public.lm_cw_days (
  day date not null,
  k text not null check (k in ('open', 'lost', 'unsent', 'later', 'call', 'broke')),
  n int not null default 0,
  primary key (day, k)
);
create table if not exists public.lm_cw_state (
  id int primary key default 1 check (id = 1),
  alarm jsonb not null default '{}'              -- {"msg": since, "call": since}
);
insert into public.lm_cw_state(id) values (1) on conflict do nothing;
alter table public.lm_cw_live enable row level security;
alter table public.lm_cw_runs enable row level security;
alter table public.lm_cw_days enable row level security;
alter table public.lm_cw_state enable row level security;
revoke all on public.lm_cw_live, public.lm_cw_runs, public.lm_cw_days, public.lm_cw_state from public, anon, authenticated;

create or replace function public._lm_cw_today() returns date language sql stable as $$ select (now() at time zone 'Europe/Amsterdam')::date $$;
revoke all on function public._lm_cw_today() from public, anon, authenticated;

-- ---------- the check (with the push secret) ----------

create or replace function public._lm_cw_wipe() returns void
language plpgsql volatile security definer set search_path = public as $$
declare l lm_cw_live;
begin
  select * into l from lm_cw_live where id = 1 for update;
  if l.id is null then return; end if;
  -- the messages, voice, files, calls and marks go with them (foreign keys, on delete cascade)
  delete from circles where code in (l.circle, l.dm);
  delete from users where uid in (l.a, l.b);
  delete from lm_cw_live where id = 1;
end $$;
revoke all on function public._lm_cw_wipe() from public, anon, authenticated;

-- Two members, their circle and their chat. The passes (tokens) are made here, live as long as the check and are written nowhere.
create or replace function public.lm_cw_open(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare ta text := encode(gen_random_bytes(24), 'hex'); tb text := encode(gen_random_bytes(24), 'hex');
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c text := 'cw' || encode(gen_random_bytes(12), 'hex'); d text := 'cw' || encode(gen_random_bytes(12), 'hex');
  h text := current_setting('request.headers', true);
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('lm_cw', 0));
  if exists (select 1 from lm_cw_live where at > now() - interval '3 minutes') then return jsonb_build_object('busy', true); end if;
  perform _lm_cw_wipe();
  -- our own server: the limit «new profiles from one address» is for robots
  perform set_config('request.headers', '', true);
  perform set_config('lm.keep', 'all', true); -- no «вступил в круг» lines
  insert into users(uid, token_hash, name, findable, invite_from, show_photo)
    values (a, encode(digest(ta, 'sha256'), 'hex'), 'Проверка 1', false, 'none', false), (b, encode(digest(tb, 'sha256'), 'hex'), 'Проверка 2', false, 'none', false);
  insert into circles(code, owner) values (c, a), (d, a);
  insert into dms(code, a, b, src) values (d, a, b, '');
  insert into members(code, uid, title, kind) values (c, a, 'Проверка', ''), (c, b, 'Проверка', ''), (d, a, 'Проверка', ''), (d, b, 'Проверка', '');
  insert into lm_cw_live(id, a, b, circle, dm) values (1, a, b, c, d);
  perform set_config('lm.keep', '', true);
  perform set_config('request.headers', coalesce(h, ''), true);
  return jsonb_build_object('a', jsonb_build_object('uid', a, 'token', ta), 'b', jsonb_build_object('uid', b, 'token', tb), 'circle', c, 'dm', d);
end $$;

create or replace function public.lm_cw_close(p_secret text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  perform _lm_cw_wipe();
  return true;
end $$;

-- What is known: the last check, the last full one, full and bad ones of three weeks, the numbers from the phones of three weeks.
create or replace function public._lm_cw_view() returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select id, at, whole, lvl, title, data from lm_cw_runs where at > now() - interval '22 days')
  select jsonb_build_object(
    'today', _lm_cw_today(), 'now', now(),
    'alarm', (select alarm from lm_cw_state where id = 1),
    'last', (select to_jsonb(r) from r order by at desc, id desc limit 1),
    'full', (select to_jsonb(r) from r where whole order by at desc, id desc limit 1),
    'runs', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('day', (x.at at time zone 'Europe/Amsterdam')::date) order by x.at, x.id), '[]')
             from (select * from r where whole or lvl in ('warn', 'bad') order by at desc, id desc limit 300) x),
    'hits', (select coalesce(jsonb_object_agg(d, v), '{}') from (select day d, jsonb_object_agg(k, n) v from lm_cw_days where day >= _lm_cw_today() - 21 group by day) x),
    'since', (select min(day) from lm_cw_days));
$$;
revoke all on function public._lm_cw_view() from public, anon, authenticated;

create or replace function public.lm_cw_get(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_cw_view();
end $$;

create or replace function public.lm_cw_save(p_secret text, p jsonb, p_alarm jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare i bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_cw_runs(whole, lvl, title, data) values (coalesce((p ->> 'whole')::boolean, false), p ->> 'lvl', left(coalesce(p ->> 'title', ''), 200), coalesce(p -> 'data', '{}')) returning id into i;
  if p_alarm is not null then update lm_cw_state set alarm = p_alarm where id = 1; end if;
  delete from lm_cw_runs where at < now() - interval '90 days';
  delete from lm_cw_days where day < _lm_cw_today() - 400;
  return i;
end $$;

-- ---------- the phones ----------

-- How many times it happened on this phone since the last report: {"open": 3, "lost": 1}. Added to the number of the day and forgotten.
create or replace function public.lm_cw_hit(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare e record; n int;
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 300 then return; end if;
  if not _lm_rate_take('cw', _lm_ip(), 120) then return; end if;
  for e in select key, value from jsonb_each(p) where key in ('open', 'lost', 'unsent', 'later', 'call', 'broke') and jsonb_typeof(value) = 'number' order by key loop
    n := least(greatest(trunc((e.value #>> '{}')::numeric), 0), 50)::int;
    if n > 0 then insert into lm_cw_days as t (day, k, n) values (_lm_cw_today(), e.key, n) on conflict (day, k) do update set n = t.n + excluded.n; end if;
  end loop;
end $$;

-- ---------- the owner ----------

create or replace function public.lm_admin_cw() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_cw_view();
end $$;

revoke all on function public.lm_cw_open(text), public.lm_cw_close(text), public.lm_cw_get(text), public.lm_cw_save(text, jsonb, jsonb), public.lm_cw_hit(jsonb), public.lm_admin_cw() from public;
grant execute on function public.lm_cw_open(text), public.lm_cw_close(text), public.lm_cw_get(text), public.lm_cw_save(text, jsonb, jsonb), public.lm_cw_hit(jsonb) to anon, authenticated;
grant execute on function public.lm_admin_cw() to authenticated;
