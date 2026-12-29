-- Living Muslim: «Хаким следит за всем приложением» (29.12.2026, макет /mnt/project-files/app-hakim/mockup.png утверждён).
-- Run once in Supabase → SQL Editor. Safe to run again. Needs hakim.sql (_lm_secret_ok, lm_errors) and admin.sql / team.sql (_lm_is_admin).
-- Nothing existing is changed or deleted. Nothing about people is kept: only which screens the robot could open and how long it took.
--   lm_aw_runs   the results of the checks. 90 days.
--   lm_aw_state  one row: how it is now (with up to three pictures of what the robot saw instead), what is broken, which check is on its way.

create table if not exists public.lm_aw_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  whole boolean not null default false,          -- the full check of the morning (else the short one of every hour or a repeat)
  lvl text not null check (lvl in ('ok', 'once', 'warn', 'bad', 'none')),  -- once = failed for the first time, is asked again; none = the robot itself did not run
  title text not null default '',
  data jsonb not null default '{}'               -- {ms: {part: ms}, bad: {part: note}, slow: [part]}
);
create index if not exists lm_aw_runs_at on public.lm_aw_runs(at desc);
create table if not exists public.lm_aw_state (
  id int primary key default 1 check (id = 1),
  alarm jsonb not null default '{}',             -- {part: since}
  cur jsonb not null default '{}',               -- {parts, shelves, shots, lvl, title, sub, found, task}
  req jsonb                                      -- the check on its way: {id, mode, only, at}
);
insert into public.lm_aw_state(id) values (1) on conflict do nothing;
alter table public.lm_aw_runs enable row level security;
alter table public.lm_aw_state enable row level security;
revoke all on public.lm_aw_runs, public.lm_aw_state from public, anon, authenticated;

create or replace function public._lm_aw_view() returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select id, at, whole, lvl, title, data from lm_aw_runs where at > now() - interval '22 days'),
       t as (select (now() at time zone 'Europe/Amsterdam')::date d),
       e as (select (at at time zone 'Europe/Amsterdam')::date d, count(*)::int n from lm_errors where at > now() - interval '10 days' group by 1)
  select jsonb_build_object(
    'today', t.d, 'now', now(), 'alarm', s.alarm, 'cur', s.cur, 'req', s.req,
    'last', (select to_jsonb(r) from r order by at desc, id desc limit 1),
    'full', (select to_jsonb(r) from r where whole order by at desc, id desc limit 1),
    'runs', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('day', (x.at at time zone 'Europe/Amsterdam')::date) order by x.at, x.id), '[]')
             from (select * from r where whole or lvl in ('warn', 'bad') order by at desc, id desc limit 300) x),
    'errors', coalesce((select n from e where e.d = t.d - 1), 0),
    'errors_was', (select round(coalesce(sum(n), 0) / 7.0)::int from e where e.d between t.d - 8 and t.d - 2))
  from lm_aw_state s, t where s.id = 1;
$$;
revoke all on function public._lm_aw_view() from public, anon, authenticated;

-- ---------- the check (with the push secret) ----------

-- p_light: only what is asked every minute (is a check on its way, is something broken).
create or replace function public.lm_aw_get(p_secret text, p_light boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_light then
    return (select jsonb_build_object('alarm', s.alarm, 'req', s.req, 'lvl', s.cur ->> 'lvl',
      'last', (select jsonb_build_object('at', at, 'lvl', lvl, 'whole', whole) from lm_aw_runs order by at desc, id desc limit 1),
      'full', (select jsonb_build_object('at', at, 'lvl', lvl, 'whole', whole) from lm_aw_runs where whole order by at desc, id desc limit 1)) from lm_aw_state s where id = 1);
  end if;
  return _lm_aw_view();
end $$;

-- A check goes out. false: another one is still on its way.
create or replace function public.lm_aw_ask(p_secret text, p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_aw_state set req = p || jsonb_build_object('at', now())
    where id = 1 and (req is null or (req ->> 'at')::timestamptz < now() - interval '20 minutes');
  return found;
end $$;

-- What came back for the check p_id. null: it was already saved, or a newer one is on its way.
create or replace function public.lm_aw_save(p_secret text, p_id text, p jsonb, p_alarm jsonb, p_cur jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare i bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_aw_state set req = null, alarm = coalesce(p_alarm, alarm), cur = coalesce(p_cur, cur) where id = 1 and req ->> 'id' = p_id;
  if not found then return null; end if;
  insert into lm_aw_runs(whole, lvl, title, data) values (coalesce((p ->> 'whole')::boolean, false), p ->> 'lvl', left(coalesce(p ->> 'title', ''), 200), coalesce(p -> 'data', '{}')) returning id into i;
  delete from lm_aw_runs where at < now() - interval '90 days';
  return i;
end $$;

-- ---------- the owner ----------

create or replace function public.lm_admin_aw() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_aw_view();
end $$;

revoke all on function public.lm_aw_get(text, boolean), public.lm_aw_ask(text, jsonb), public.lm_aw_save(text, text, jsonb, jsonb, jsonb), public.lm_admin_aw() from public;
grant execute on function public.lm_aw_get(text, boolean), public.lm_aw_ask(text, jsonb), public.lm_aw_save(text, text, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.lm_admin_aw() to authenticated;
