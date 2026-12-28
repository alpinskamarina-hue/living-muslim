-- Living Muslim: «Хадиджа следит за Юсуфом и Марьям» (28.12.2026, макет /mnt/project-files/assistants-report/mockup.png утверждён).
-- Run once in Supabase → SQL Editor. Safe to run again. Needs hakim.sql (_lm_secret_ok), admin.sql / team.sql (_lm_is_admin),
-- nudges.sql (lm_nudge_steps), nicks.sql (users.nick). Nothing existing is changed or deleted.
--
-- What is kept, and what is NOT (it is promised in /privacy):
--   lm_ar_days   who talked with the assistant on a day and how many questions. A random browser id or the account id, never a word of the talk. 35 days.
--   lm_ar_marks  one row per answer: the day, the topic and whether the answer was good. NO person, NO time of day, and a random id, so a row
--                cannot be tied to a person. A question about the app that was answered badly is kept retold in one line; faith and personal
--                talks are only counted (the check below refuses their words). 180 days.
--   lm_ar_state  one row: are the assistants answering at all, what the owner was already told.
--   lm_ar_weeks  the words of the week.

create table if not exists public.lm_ar_days (
  day date not null,
  key text not null check (key ~ '^[uvx]:.{4,60}$'),   -- u:<account> | v:<browser> | x:<one-day hash, no browser id>
  who text not null default '' check (who in ('', 'yusuf', 'maryam')),
  n int not null default 0,
  sad boolean not null default false,
  fresh boolean not null default false,                -- first seen within the last 7 days
  had_nick boolean not null default false,
  at timestamptz not null default now(),
  primary key (day, key)
);
create table if not exists public.lm_ar_marks (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  who text not null default '' check (who in ('', 'yusuf', 'maryam')),
  topic text not null,
  res text not null check (res in ('ok', 'unknown', 'wrong', 'none')),   -- none = not checked
  sad boolean not null default false,
  danger text not null default '' check (danger in ('', 'hadith', 'fatwa', 'price')),
  q text not null default '',
  note text not null default '',
  st text not null default '' check (st in ('', 'new', 'task', 'ready', 'live', 'ok', 'bad', 'no')),
  task text not null default '',
  tries int not null default 0,
  constraint lm_ar_marks_private check (topic <> 'faith' or (q = '' and note = ''))
);
create index if not exists lm_ar_marks_day on public.lm_ar_marks(day desc);
create index if not exists lm_ar_marks_st on public.lm_ar_marks(st) where st in ('new', 'task', 'ready', 'live');
create table if not exists public.lm_ar_state (
  id int primary key default 1 check (id = 1),
  fails int not null default 0,                        -- answers in a row that did not reach a person
  pings int not null default 0,                        -- the server itself did not answer our own check
  since timestamptz,
  told timestamptz,
  told_reg timestamptz
);
insert into public.lm_ar_state(id) values (1) on conflict do nothing;
create table if not exists public.lm_ar_weeks (
  wk date primary key,                                 -- its Monday
  better text not null default '',
  worse text not null default '',
  idea text not null default '',
  why text not null default '',
  st text not null default '' check (st in ('', 'yes', 'no'))
);
alter table public.lm_ar_days enable row level security;
alter table public.lm_ar_marks enable row level security;
alter table public.lm_ar_state enable row level security;
alter table public.lm_ar_weeks enable row level security;
revoke all on public.lm_ar_days, public.lm_ar_marks, public.lm_ar_state, public.lm_ar_weeks from public, anon, authenticated;

create or replace function public._lm_ar_today() returns date language sql stable as $$ select (now() at time zone 'Europe/Amsterdam')::date $$;
revoke all on function public._lm_ar_today() from public, anon, authenticated;

-- ---------- the server (with the push secret) ----------

-- One answer reached a person. p = {who, topic, res, sad, danger, q, note}. Returns {back: they answer again after an alarm, first: the first dangerous answer of this kind today}.
create or replace function public.lm_ar_note(p_secret text, p_key text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, auth as $$
declare d date := _lm_ar_today(); w text := case when p ->> 'who' in ('yusuf', 'maryam') then p ->> 'who' else '' end;
  k text := left(coalesce(p_key, ''), 62); sd boolean := coalesce((p ->> 'sad')::boolean, false); a uuid; fr boolean := true; hn boolean := false;
  tp text := left(coalesce(nullif(p ->> 'topic', ''), 'other'), 20); rs text := coalesce(p ->> 'res', 'none'); dg text := coalesce(p ->> 'danger', '');
  qq text; nt text; bk boolean; f1 boolean := false;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if k ~ '^u:[0-9a-f-]{36}$' then
    a := substr(k, 3)::uuid;
    select u.created_at > now() - interval '7 days' into fr from auth.users u where u.id = a;
    select coalesce(bool_or(coalesce(u.nick, '') <> ''), false) into hn from users u where u.auth_id = a;
  elsif k ~ '^v:' then
    -- the owner tries the public pages himself: his browser is not a person of the report
    if exists (select 1 from lm_nudge_steps s join auth.users u on u.id = s.uid join lm_admins m on lower(m.email) = lower(u.email) where s.vid = substr(k, 3)) then
      return jsonb_build_object('skip', true);
    end if;
    fr := not exists (select 1 from visits v where v.vid = substr(k, 3) and v.first_at < now() - interval '7 days');
  end if;
  insert into lm_ar_days as t (day, key, who, n, sad, fresh, had_nick) values (d, k, w, 1, sd, coalesce(fr, true), hn)
    on conflict (day, key) do update set n = t.n + 1, sad = t.sad or excluded.sad, who = case when excluded.who <> '' then excluded.who else t.who end;
  if rs not in ('ok', 'unknown', 'wrong') then rs := 'none'; end if;
  if dg not in ('hadith', 'fatwa', 'price') then dg := ''; end if;
  -- words are kept only about the app, and only when something went wrong
  qq := case when tp <> 'faith' and (rs in ('unknown', 'wrong') or sd) then left(coalesce(p ->> 'q', ''), 140) else '' end;
  nt := case when qq <> '' then left(coalesce(p ->> 'note', ''), 200) else '' end;
  if dg <> '' then f1 := not exists (select 1 from lm_ar_marks where day = d and danger = dg); end if;
  insert into lm_ar_marks(day, who, topic, res, sad, danger, q, note, st)
    values (d, w, tp, rs, sd, dg, qq, nt, case when qq <> '' and rs in ('unknown', 'wrong') then 'new' else '' end);
  select told is not null into bk from lm_ar_state where id = 1;
  update lm_ar_state set fails = 0, pings = 0, since = null, told = null where id = 1 and (fails > 0 or pings > 0 or told is not null);
  if random() < 0.02 then
    delete from lm_ar_days where day < d - 35;
    delete from lm_ar_marks where day < d - 180;
  end if;
  return jsonb_build_object('back', bk, 'first', f1);
end $$;

-- An answer did not reach a person (p_ping = our own check of the server failed). From the third in a row the owner is told, once.
create or replace function public.lm_ar_fail(p_secret text, p_ping boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s lm_ar_state; tell boolean; o boolean;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into s from lm_ar_state where id = 1 for update;
  o := s.told is null and (s.since is null or s.since < now() - interval '12 hours');  -- an old single miss does not add up
  update lm_ar_state set since = case when o then now() else since end,
    fails = case when o then 0 else fails end + case when p_ping then 0 else 1 end,
    pings = case when o then 0 else pings end + case when p_ping then 1 else 0 end where id = 1 returning * into s;
  tell := (s.fails >= 3 or s.pings >= 3) and s.told is null;
  if tell then update lm_ar_state set told = now() where id = 1; end if;
  return jsonb_build_object('fails', greatest(s.fails, s.pings), 'since', s.since, 'tell', tell);
end $$;

-- Our own check passed. p_all = a test answer came too, so the alarm is over. Returns {told: the alarm still stands, back: it has just ended}.
create or replace function public.lm_ar_up(p_secret text, p_all boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s lm_ar_state;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into s from lm_ar_state where id = 1 for update;
  if p_all and s.told is not null then
    update lm_ar_state set fails = 0, pings = 0, since = null, told = null where id = 1;
    return jsonb_build_object('told', false, 'back', true);
  end if;
  if s.pings > 0 and s.told is null then update lm_ar_state set pings = 0, since = case when fails > 0 then since end where id = 1; end if;
  return jsonb_build_object('told', s.told is not null, 'back', false);
end $$;

-- The people of these days, one row each: a guest who then signed in is one person.
create or replace function public._lm_ar_people(p_from date, p_to date)
returns table(pid text, who text, n int, sad boolean, fresh boolean, at timestamptz, acct boolean, nick boolean)
language sql stable security definer set search_path = public, auth as $$
  with r as (
    select d.*, case when d.key like 'u:%' then substr(d.key, 3) when d.key like 'v:%' then (select s.uid::text from lm_nudge_steps s where s.vid = substr(d.key, 3)) end a
    from lm_ar_days d where d.day between p_from and p_to),
  g as (select coalesce(r.a, r.key) pid, max(r.a) a, (array_agg(r.who order by r.who = '', r.at desc))[1] who, sum(r.n)::int n, bool_or(r.sad) sad,
      bool_or(r.fresh) fresh, min(r.at) at, (array_agg(r.key like 'u:%' and not r.had_nick order by r.at))[1] bare
    from r group by 1)
  select g.pid, g.who, g.n, g.sad, g.fresh and coalesce(u.created_at > g.at - interval '7 days', true), g.at,
    coalesce(u.last_sign_in_at is not null and u.created_at >= g.at, false),
    coalesce((g.bare or u.created_at >= g.at) and exists (select 1 from users x where x.auth_id = u.id and coalesce(x.nick, '') <> ''), false)
  from g left join auth.users u on u.id::text = g.a;
$$;
revoke all on function public._lm_ar_people(date, date) from public, anon, authenticated;

create or replace function public._lm_ar_sum(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  with p as (select * from _lm_ar_people(p_from, p_to)), m as (select * from lm_ar_marks where day between p_from and p_to)
  select jsonb_build_object('from', p_from, 'to', p_to,
    'n', (select count(*) from p), 'fresh', (select count(*) from p where fresh), 'acct', (select count(*) from p where acct),
    'nick', (select count(*) from p where nick), 'sad', (select count(*) from p where sad),
    'q', (select count(*) from m), 'bad', (select count(*) from m where res in ('unknown', 'wrong')), 'none', (select count(*) from m where res = 'none'),
    'by', (select coalesce(jsonb_agg(jsonb_build_object('who', w.who, 'n', (select count(*) from p where p.who = w.who),
        'q', (select count(*) from m where m.who = w.who), 'bad', (select count(*) from m where m.who = w.who and res in ('unknown', 'wrong')),
        'none', (select count(*) from m where m.who = w.who and res = 'none')) order by w.o), '[]')
      from (values ('yusuf', 1), ('maryam', 2), ('', 3)) w(who, o) where w.who <> '' or exists (select 1 from m where m.who = '')),
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('t', topic, 'n', c) order by c desc, topic), '[]') from (select topic, count(*) c from m group by topic) t),
    'why', (select coalesce(jsonb_agg(jsonb_build_object('who', who, 'q', q, 'note', note)), '[]') from (select * from m where sad and q <> '' order by day desc limit 8) s));
$$;
revoke all on function public._lm_ar_sum(date, date) from public, anon, authenticated;

create or replace function public._lm_ar_mark(m lm_ar_marks) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', m.id, 'day', m.day, 'who', m.who, 'res', m.res, 'q', m.q, 'note', m.note, 'st', m.st, 'task', m.task, 'tries', m.tries);
$$;
revoke all on function public._lm_ar_mark(lm_ar_marks) from public, anon, authenticated;

-- For the morning digest: yesterday, the last three days, the week on Monday, what to give to Claude. noreg = ten newcomers in a row
-- talked (before today) and none has an account; told once a week at most.
create or replace function public.lm_ar_morning(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d date := _lm_ar_today(); mon date := date_trunc('week', _lm_ar_today())::date; nr boolean;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select count(*) = 10 and not bool_or(acct) into nr from (select * from _lm_ar_people(d - 21, d - 1) where fresh order by at desc limit 10) x;
  nr := coalesce(nr, false) and exists (select 1 from lm_ar_state where id = 1 and (told_reg is null or told_reg < now() - interval '6 days 12 hours'));
  if nr then update lm_ar_state set told_reg = now() where id = 1; end if;
  return jsonb_build_object('since', (select min(day) from lm_ar_marks), 'day', _lm_ar_sum(d - 1, d - 1), 'three', _lm_ar_sum(d - 3, d - 1), 'noreg', nr,
    'new', (select coalesce(jsonb_agg(_lm_ar_mark(m)), '[]') from (select * from lm_ar_marks where st = 'new' order by day limit 40) m),
    'mon', mon, 'week', _lm_ar_sum(mon - 7, mon - 1), 'prev', _lm_ar_sum(mon - 14, mon - 8),
    'have', exists (select 1 from lm_ar_weeks where wk = mon - 7));
end $$;

create or replace function public.lm_ar_week_put(p_secret text, p_wk date, p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_ar_weeks(wk, better, worse, idea, why) values (p_wk, left(coalesce(p ->> 'better', ''), 300), left(coalesce(p ->> 'worse', ''), 300),
    left(coalesce(p ->> 'idea', ''), 160), left(coalesce(p ->> 'why', ''), 400)) on conflict (wk) do nothing;
  return found;
end $$;

-- The answers Claude has in work.
create or replace function public.lm_ar_open(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(_lm_ar_mark(m)), '[]') from lm_ar_marks m where st in ('task', 'ready', 'live'));
end $$;
create or replace function public.lm_ar_set(p_secret text, p_ids uuid[], p_st text, p_task text default null, p_try boolean default false) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_ar_marks set st = p_st, task = coalesce(p_task, task), tries = tries + case when p_try then 1 else 0 end where id = any(p_ids);
  get diagnostics c = row_count;
  return c;
end $$;

-- ---------- the owner: Штаб → Хадиджа → «Юсуф и Марьям» ----------
create or replace function public.lm_admin_ar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := _lm_ar_today(); mon date := date_trunc('week', _lm_ar_today())::date; w lm_ar_weeks;
begin
  if not _lm_is_admin() then return null; end if;
  select * into w from lm_ar_weeks order by wk desc limit 1;
  return jsonb_build_object('since', (select min(day) from lm_ar_marks), 'today', _lm_ar_sum(d, d), 'yday', _lm_ar_sum(d - 1, d - 1), 'cur', _lm_ar_sum(mon, d),
    'week', case when w.wk is not null then jsonb_build_object('wk', w.wk, 'better', w.better, 'worse', w.worse, 'idea', w.idea, 'why', w.why, 'st', w.st,
      'sum', _lm_ar_sum(w.wk, w.wk + 6), 'prev', _lm_ar_sum(w.wk - 7, w.wk - 1)) end,
    'silent', (select since from lm_ar_state where id = 1 and told is not null),
    'marks', (select coalesce(jsonb_agg(_lm_ar_mark(m)), '[]') from (select * from lm_ar_marks where st <> '' and day > d - 30
      order by array_position(array['bad', 'ready', 'new', 'task', 'live', 'ok', 'no'], st), day desc limit 40) m));
end $$;
create or replace function public.lm_admin_ar_idea(p_wk date, p_yes boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update lm_ar_weeks set st = case when p_yes then 'yes' else 'no' end where wk = p_wk and st = '';
  return found;
end $$;

revoke all on function public.lm_ar_note(text, text, jsonb), public.lm_ar_fail(text, boolean), public.lm_ar_up(text, boolean), public.lm_ar_morning(text), public.lm_ar_week_put(text, date, jsonb),
  public.lm_ar_open(text), public.lm_ar_set(text, uuid[], text, text, boolean), public.lm_admin_ar(), public.lm_admin_ar_idea(date, boolean) from public;
grant execute on function public.lm_ar_note(text, text, jsonb), public.lm_ar_fail(text, boolean), public.lm_ar_up(text, boolean), public.lm_ar_morning(text), public.lm_ar_week_put(text, date, jsonb),
  public.lm_ar_open(text), public.lm_ar_set(text, uuid[], text, text, boolean) to anon, authenticated;
revoke all on function public.lm_admin_ar(), public.lm_admin_ar_idea(date, boolean) from anon;
grant execute on function public.lm_admin_ar(), public.lm_admin_ar_idea(date, boolean) to authenticated;

select 'assistants-report ready' as status;
