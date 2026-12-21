-- Living Muslim: «Хаким», the owner's technical director («Для владельца» → Хаким, 05.12.2026).
-- Run once in Supabase → SQL Editor, after admin.sql, push.sql, usage.sql and ga.sql.
-- What it keeps:
--   lm_errors        errors of the site in people's browsers (message, page, browser family; no names, no IP)
--   hakim_checks     every check of a service (each 15 minutes): ok or not, time in ms, a short note
--   hakim_incidents  something is broken: opened, notified, closed («починилось»)
--   hakim_reports    morning summaries and weekly results (text + numbers)
--   hakim_subs       the owner's phones that get Hakim's pushes
--   hakim_settings   the owner's switches (one row)
-- Server side (api/push-tick.js, api/_hakim.js) uses the push secret from lm_config, the owner uses lm_is_admin.

create table if not exists public.lm_errors (
  id bigserial primary key,
  at timestamptz not null default now(),
  vid text not null default '',
  path text not null default '',
  msg text not null default '',
  src text not null default '',
  ua text not null default ''
);
create index if not exists lm_errors_at on public.lm_errors(at);
alter table public.lm_errors enable row level security;
revoke all on public.lm_errors from anon, authenticated;

create table if not exists public.hakim_checks (
  id bigserial primary key,
  at timestamptz not null default now(),
  k text not null,
  ok boolean not null,
  ms int not null default 0,
  note text not null default ''
);
create index if not exists hakim_checks_k on public.hakim_checks(k, at desc);
create index if not exists hakim_checks_at on public.hakim_checks(at);
alter table public.hakim_checks enable row level security;
revoke all on public.hakim_checks from anon, authenticated;

create table if not exists public.hakim_incidents (
  id bigserial primary key,
  k text not null,
  title text not null default '',
  level text not null default 'red',   -- red = push at once, yellow = into the morning summary
  info jsonb not null default '{}'::jsonb,
  opened timestamptz not null default now(),
  closed timestamptz,
  notified boolean not null default false,
  closed_notified boolean not null default false
);
create index if not exists hakim_incidents_open on public.hakim_incidents(k) where closed is null;
alter table public.hakim_incidents enable row level security;
revoke all on public.hakim_incidents from anon, authenticated;

create table if not exists public.hakim_reports (
  id bigserial primary key,
  day date not null,
  kind text not null default 'morning',  -- morning | weekly
  text text not null default '',
  data jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(),
  unique (day, kind)
);
alter table public.hakim_reports enable row level security;
revoke all on public.hakim_reports from anon, authenticated;

create table if not exists public.hakim_subs (endpoint text primary key, at timestamptz not null default now());
alter table public.hakim_subs enable row level security;
revoke all on public.hakim_subs from anon, authenticated;

create table if not exists public.hakim_settings (id int primary key default 1 check (id = 1), s jsonb not null default '{}'::jsonb);
alter table public.hakim_settings enable row level security;
revoke all on public.hakim_settings from anon, authenticated;
insert into public.hakim_settings(id, s) values (1, '{"morning":true,"urgent":true,"night":true,"tg":false,"weekly":true}') on conflict do nothing;

-- Anyone's browser: one error (at most 30 a day from one device, cut to short texts).
create or replace function public.lm_err(p_vid text, p_path text, p_msg text, p_src text, p_ua text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(p_msg, '') = '' then return; end if;
  if (select count(*) from lm_errors where vid = coalesce(p_vid, '') and at > now() - interval '1 day') >= 30 then return; end if;
  if (select count(*) from lm_errors where at > now() - interval '1 minute') >= 300 then return; end if;
  insert into lm_errors(vid, path, msg, src, ua)
  values (left(coalesce(p_vid, ''), 40), left(coalesce(p_path, ''), 120), left(p_msg, 300), left(coalesce(p_src, ''), 200), left(coalesce(p_ua, ''), 40));
end $$;
revoke all on function public.lm_err(text, text, text, text, text) from public;
grant execute on function public.lm_err(text, text, text, text, text) to anon, authenticated;

create or replace function public._lm_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_secret is not null and p_secret = (select val from lm_config where key = 'push_secret');
$$;
revoke all on function public._lm_secret_ok(text) from public, anon, authenticated;

-- Which of these database functions exist (a feature whose SQL was not run yet has none).
create or replace function public._lm_has_fns(p_names text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(n), '{}') from unnest(p_names) n
  where exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = n);
$$;
revoke all on function public._lm_has_fns(text[]) from public, anon, authenticated;

-- Numbers for the summary and for questions: daily series and totals for the last p_days days (UTC days).
create or replace function public._lm_hakim_stats(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  nd int := greatest(1, least(coalesce(p_days, 30), 120));
  d0 date := (now() at time zone 'utc')::date - nd + 1;
  r jsonb := '{}'::jsonb;
begin
  r := r || jsonb_build_object('from', d0, 'days', nd, 'now', now());
  r := r || jsonb_build_object('daily', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'd', g.d,
      'people', (select count(distinct vid) from visits v where v.day = g.d),
      'app', (select count(distinct vid) from visits v where v.day = g.d and v.page = 'app'),
      'signins', (select count(*) from auth.users u where (u.created_at at time zone 'utc')::date = g.d),
      'emails', (select count(*) from signups s where (s.created at time zone 'utc')::date = g.d),
      'errors', (select count(*) from lm_errors e where (e.at at time zone 'utc')::date = g.d),
      'ai', (select coalesce(sum(n), 0) from lm_ai_usage a where a.day = g.d)
    ) order by g.d), '[]'::jsonb)
    from (select t::date d from generate_series(d0::timestamp, (now() at time zone 'utc')::date::timestamp, interval '1 day') t) g));
  r := r || jsonb_build_object(
    'pages', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select page k, count(distinct vid) n from visits where day >= d0 group by page order by 2 desc limit 15) x),
    'refs', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select coalesce(nullif(ref, ''), '(прямой)') k, count(distinct vid) n from visits where day >= d0 group by 1 order by 2 desc limit 12) x),
    'utm', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select utm k, count(distinct vid) n from visits where day >= d0 and utm <> '' group by 1 order by 2 desc limit 8) x),
    'countries', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select coalesce(nullif(country, ''), '?') k, count(distinct vid) n from visits where day >= d0 group by 1 order by 2 desc limit 10) x),
    'devices', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select coalesce(nullif(device, ''), '?') k, count(distinct vid) n from visits where day >= d0 group by 1 order by 2 desc) x),
    'services', (select coalesce(jsonb_agg(x order by x.views desc), '[]'::jsonb) from (
       select sec k, coalesce(sum(n) filter (where act = 'page'), 0) views, count(distinct vid) filter (where act = 'page') people,
              coalesce(sum(n) filter (where act like 'share\_%' and act <> 'share_open'), 0) shares,
              count(distinct vid) filter (where act = 'from_friend') friends
       from usage where day >= d0 group by sec having coalesce(sum(n) filter (where act = 'page'), 0) > 0 order by 2 desc limit 25) x),
    'sections', (select coalesce(jsonb_agg(x order by x.people desc), '[]'::jsonb) from (
       select sec k, count(distinct vid) people from usage where day >= d0 and act = 'open' group by sec order by 2 desc limit 20) x),
    'errors_top', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
       select left(msg, 160) msg, path, count(*) n, count(distinct vid) people, max(at) last,
              mode() within group (order by ua) ua
       from lm_errors where at >= d0 group by 1, 2 order by 3 desc limit 12) x),
    'ga', (select coalesce(jsonb_agg(jsonb_build_object('week', week, 'data', data, 'partial', partial) order by week desc), '[]'::jsonb) from (select * from ga_weekly order by week desc limit 4) g),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'title', title, 'level', level, 'info', info, 'opened', opened, 'closed', closed) order by opened desc), '[]'::jsonb)
       from (select * from hakim_incidents where opened >= d0 or closed is null order by opened desc limit 30) i),
    'users_total', (select count(*) from auth.users),
    'emails_total', (select count(*) from signups)
  );
  return r;
exception when others then
  return r || jsonb_build_object('error', sqlerrm);
end $$;
revoke all on function public._lm_hakim_stats(int) from public, anon, authenticated;

-- Latest state of every check, and the last 24 hours of each (for «Все сервисы» and the summary).
create or replace function public._lm_hakim_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'last', (select coalesce(jsonb_agg(jsonb_build_object('k', c.k, 'ok', c.ok, 'ms', c.ms, 'note', c.note, 'at', c.at) order by c.k), '[]'::jsonb)
             from (select distinct on (k) * from hakim_checks where at > now() - interval '2 days' order by k, at desc) c),
    'day', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'runs', runs, 'fails', fails, 'avg', avg_ms, 'max', max_ms) order by k), '[]'::jsonb)
             from (select k, count(*) runs, count(*) filter (where not ok) fails, round(avg(ms))::int avg_ms, max(ms) max_ms
                   from hakim_checks where at > now() - interval '1 day' group by k) d),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'k', k, 'title', title, 'level', level, 'info', info, 'opened', opened) order by opened desc), '[]'::jsonb)
             from hakim_incidents where closed is null),
    'settings', (select s from hakim_settings where id = 1)
  );
$$;
revoke all on function public._lm_hakim_state() from public, anon, authenticated;

-- ===== Server side (push secret) =====

-- One round of checks: rows [{k, ok, ms, note}], and which database functions exist.
create or replace function public.lm_hakim_save_checks(p_secret text, p_rows jsonb, p_fns text[])
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into hakim_checks(k, ok, ms, note)
  select x->>'k', coalesce((x->>'ok')::boolean, false), coalesce((x->>'ms')::int, 0), left(coalesce(x->>'note', ''), 300)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x;
  return jsonb_build_object(
    'has', to_jsonb(_lm_has_fns(coalesce(p_fns, '{}'))),
    'errors_hour', (select count(*) from lm_errors where at > now() - interval '1 hour'),
    'errors_people_hour', (select count(distinct vid) from lm_errors where at > now() - interval '1 hour'),
    'errors_top_hour', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select left(msg, 160) msg, path, count(*) n from lm_errors where at > now() - interval '1 hour' group by 1, 2 order by 3 desc limit 3) x),
    'prev', (select coalesce(jsonb_object_agg(k, ok), '{}'::jsonb) from (
       select distinct on (k) k, ok from hakim_checks where at > now() - interval '40 minutes' and at < now() - interval '1 minute' order by k, at desc) p),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'k', k, 'level', level, 'notified', notified, 'opened', opened)), '[]'::jsonb) from hakim_incidents where closed is null),
    'settings', (select s from hakim_settings where id = 1)
  );
end $$;
revoke all on function public.lm_hakim_save_checks(text, jsonb, text[]) from public;
grant execute on function public.lm_hakim_save_checks(text, jsonb, text[]) to anon;

-- Open (once per k) or close an incident. p_op: open | close | notified | closed_notified.
create or replace function public.lm_hakim_incident(p_secret text, p_op text, p_k text, p_title text, p_level text, p_info jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare i hakim_incidents;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_op = 'open' then
    select * into i from hakim_incidents where k = p_k and closed is null limit 1;
    if found then
      update hakim_incidents set info = coalesce(p_info, info), title = coalesce(nullif(p_title, ''), title) where id = i.id returning * into i;
      return to_jsonb(i) || '{"new":false}'::jsonb;
    end if;
    insert into hakim_incidents(k, title, level, info) values (p_k, coalesce(p_title, ''), coalesce(p_level, 'red'), coalesce(p_info, '{}'::jsonb)) returning * into i;
    return to_jsonb(i) || '{"new":true}'::jsonb;
  elsif p_op = 'close' then
    update hakim_incidents set closed = now() where k = p_k and closed is null returning * into i;
    return case when found then to_jsonb(i) else null end;
  elsif p_op = 'notified' then
    update hakim_incidents set notified = true where k = p_k and closed is null;
  elsif p_op = 'closed_notified' then
    update hakim_incidents set closed_notified = true where k = p_k and closed is not null and not closed_notified;
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function public.lm_hakim_incident(text, text, text, text, text, jsonb) from public;
grant execute on function public.lm_hakim_incident(text, text, text, text, text, jsonb) to anon;

-- Numbers + state for the morning summary; also cleans old rows (checks 30 days, errors 60 days).
create or replace function public.lm_hakim_data(p_secret text, p_days int)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  delete from hakim_checks where at < now() - interval '30 days';
  delete from lm_errors where at < now() - interval '60 days';
  return _lm_hakim_stats(p_days) || jsonb_build_object('state', _lm_hakim_state(),
    'last_report', (select jsonb_build_object('day', day, 'text', text) from hakim_reports where kind = 'morning' order by day desc limit 1));
end $$;
revoke all on function public.lm_hakim_data(text, int) from public;
grant execute on function public.lm_hakim_data(text, int) to anon;

create or replace function public.lm_hakim_has_report(p_secret text, p_day date, p_kind text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then true else exists (select 1 from hakim_reports where day = p_day and kind = p_kind) end;
$$;
revoke all on function public.lm_hakim_has_report(text, date, text) from public;
grant execute on function public.lm_hakim_has_report(text, date, text) to anon;

create or replace function public.lm_hakim_save_report(p_secret text, p_day date, p_kind text, p_text text, p_data jsonb)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  insert into hakim_reports(day, kind, text, data) values (p_day, p_kind, left(coalesce(p_text, ''), 6000), coalesce(p_data, '{}'::jsonb))
  on conflict (day, kind) do update set text = excluded.text, data = excluded.data, at = now();
  return true;
end $$;
revoke all on function public.lm_hakim_save_report(text, date, text, text, jsonb) from public;
grant execute on function public.lm_hakim_save_report(text, date, text, text, jsonb) to anon;

-- The owner's phones for Hakim's pushes (keys from push_subs) and the settings.
create or replace function public.lm_hakim_targets(p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else jsonb_build_object(
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)), '[]'::jsonb)
             from hakim_subs h join push_subs p on p.endpoint = h.endpoint),
    'settings', (select s from hakim_settings where id = 1)) end;
$$;
revoke all on function public.lm_hakim_targets(text) from public;
grant execute on function public.lm_hakim_targets(text) to anon;

-- ===== The owner (signed in, lm_admins) =====

create or replace function public.lm_admin_hakim()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_hakim_state() || jsonb_build_object(
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'text', text, 'data', data, 'at', at) order by day desc, kind), '[]'::jsonb)
                from (select * from hakim_reports order by day desc limit 14) r),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'k', k, 'title', title, 'level', level, 'info', info, 'opened', opened, 'closed', closed) order by opened desc), '[]'::jsonb)
                from (select * from hakim_incidents order by opened desc limit 20) i),
    'today', (select jsonb_build_object(
       'people', (select count(distinct vid) from visits where day = (now() at time zone 'utc')::date),
       'signins', (select count(*) from auth.users where created_at > date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
       'errors', (select count(*) from lm_errors where at > now() - interval '24 hours'))),
    'subs', (select count(*) from hakim_subs)
  );
end $$;
revoke all on function public.lm_admin_hakim() from public;
grant execute on function public.lm_admin_hakim() to authenticated;

-- Numbers for a question to Hakim (api/ask.js asks with the owner's own sign-in).
create or replace function public.lm_admin_hakim_stats(p_days int)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_hakim_stats(p_days) || jsonb_build_object('state', _lm_hakim_state(),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'text', text) order by day desc), '[]'::jsonb) from (select * from hakim_reports order by day desc limit 7) r));
end $$;
revoke all on function public.lm_admin_hakim_stats(int) from public;
grant execute on function public.lm_admin_hakim_stats(int) to authenticated;

create or replace function public.lm_admin_hakim_set(p_settings jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update hakim_settings set s = s || coalesce(p_settings, '{}'::jsonb) where id = 1;
  return (select s from hakim_settings where id = 1);
end $$;
revoke all on function public.lm_admin_hakim_set(jsonb) from public;
grant execute on function public.lm_admin_hakim_set(jsonb) to authenticated;

-- This phone gets (p_on) or stops getting Hakim's pushes. The phone must already be in push_subs.
create or replace function public.lm_admin_hakim_sub(p_endpoint text, p_on boolean)
returns text language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return 'not owner'; end if;
  if p_on then
    if not exists (select 1 from push_subs where endpoint = p_endpoint) then return 'no push'; end if;
    insert into hakim_subs(endpoint) values (p_endpoint) on conflict do nothing;
  else
    delete from hakim_subs where endpoint = p_endpoint;
  end if;
  return 'ok';
end $$;
revoke all on function public.lm_admin_hakim_sub(text, boolean) from public;
grant execute on function public.lm_admin_hakim_sub(text, boolean) to authenticated;

create or replace function public.lm_admin_hakim_has_sub(p_endpoint text)
returns boolean language sql stable security definer set search_path = public as $$
  select _lm_is_admin() and exists (select 1 from hakim_subs where endpoint = p_endpoint);
$$;
revoke all on function public.lm_admin_hakim_has_sub(text) from public;
grant execute on function public.lm_admin_hakim_has_sub(text) to authenticated;
