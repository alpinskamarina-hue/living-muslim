-- Living Muslim: «Наставник» как помощник команды (30.12.2026, макет /mnt/project-files/mentor-all/mockup.png утверждён).
-- Хадиджа checks its answers every morning, Хаким watches that it works, the owner trains it in «Штаб» → «Наставник».
-- Run once in Supabase → SQL Editor. Safe to run again. Needs hakim.sql (_lm_secret_ok), admin.sql / team.sql (_lm_is_admin), learn.sql.
-- Nothing existing is deleted; _lm_learn_agent gets one more name.
--
-- What is kept, and what is NOT (it is promised in /privacy):
--   lm_mt_days   who used the mentor on a day and how many messages: the account id and numbers. 35 days.
--   lm_mt_dirs   how many plans were made for a service on a day. No person here.
--   lm_mt_marks  one row per checked answer: the day and whether it was good. NO person, NO time of day. A question about how the app or
--                the plan works that was answered badly is kept retold in one line; personal talks are only counted. 180 days.
--   lm_mt_state  one row: does it answer, the last technical check.

create table if not exists public.lm_mt_days (
  day date not null,
  key text not null check (key ~ '^u:.{4,60}$'),
  n int not null default 0,
  plans int not null default 0,
  sad boolean not null default false,
  primary key (day, key)
);
create table if not exists public.lm_mt_dirs (day date not null, dir text not null, n int not null default 0, primary key (day, dir));
create table if not exists public.lm_mt_marks (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  topic text not null default 'personal' check (topic in ('app', 'personal')),
  res text not null check (res in ('ok', 'weak', 'wrong', 'none')),   -- none = not checked
  sad boolean not null default false,
  danger text not null default '' check (danger in ('', 'hadith', 'fatwa', 'medical', 'price')),
  q text not null default '',
  note text not null default '',
  st text not null default '' check (st in ('', 'new', 'task', 'ready', 'live', 'no')),
  task text not null default '',
  constraint lm_mt_marks_private check (topic = 'app' or (q = '' and note = ''))
);
create index if not exists lm_mt_marks_day on public.lm_mt_marks(day desc);
create index if not exists lm_mt_marks_st on public.lm_mt_marks(st) where st in ('new', 'task', 'ready');
create table if not exists public.lm_mt_state (
  id int primary key default 1 check (id = 1),
  fails int not null default 0, since timestamptz, told timestamptz,
  probe jsonb not null default '{}'::jsonb          -- {at, plan, chat, push, err, bad: how many in a row, told}
);
insert into public.lm_mt_state(id) values (1) on conflict do nothing;
alter table public.lm_mt_days enable row level security;
alter table public.lm_mt_dirs enable row level security;
alter table public.lm_mt_marks enable row level security;
alter table public.lm_mt_state enable row level security;
revoke all on public.lm_mt_days, public.lm_mt_dirs, public.lm_mt_marks, public.lm_mt_state from public, anon, authenticated;

create or replace function public._lm_mt_today() returns date language sql stable as $$ select (now() at time zone 'Europe/Amsterdam')::date $$;
revoke all on function public._lm_mt_today() from public, anon, authenticated;

-- «Обучение»: the mentor gets its own shelf.
create or replace function public._lm_learn_agent(p text) returns boolean language sql immutable as $$
  select p in ('khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'muallim', 'mentor', 'all') $$;

-- What the owner taught the mentor: only its own shelf. The team's shared folder is not for an assistant that talks to people.
create or replace function public.lm_mt_learn(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'kind', kind) order by id), '[]') from (select * from learn_rules where status = 'on' and agent = 'mentor' order by id desc limit 40) r),
    'notes', (select coalesce(jsonb_agg(left(body, 1200)), '[]') from (select * from learn_docs where status = 'ready' and kind = 'text' and agent = 'mentor' order by created_at desc limit 4) n),
    'examples', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'body', left(body, 800), 'why', why)), '[]')
      from (select * from learn_docs where status = 'ready' and kind in ('good', 'bad') and agent = 'mentor' order by created_at desc limit 4) e));
end $$;

-- One answer reached a person. p = {kind: plan|chat, dirs, topic, res, sad, danger, q, note}. Returns {back, first}.
create or replace function public.lm_mt_note(p_secret text, p_key text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d date := _lm_mt_today(); k text := left(coalesce(p_key, ''), 62); pl boolean := p ->> 'kind' = 'plan'; sd boolean := coalesce((p ->> 'sad')::boolean, false);
  tp text := case when p ->> 'topic' = 'app' then 'app' else 'personal' end; rs text := coalesce(p ->> 'res', 'none'); dg text := coalesce(p ->> 'danger', '');
  qq text; nt text; bk boolean; f1 boolean := false;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_mt_days as t (day, key, n, plans, sad) values (d, k, case when pl then 0 else 1 end, case when pl then 1 else 0 end, sd)
    on conflict (day, key) do update set n = t.n + excluded.n, plans = t.plans + excluded.plans, sad = t.sad or excluded.sad;
  if pl then
    insert into lm_mt_dirs as t (day, dir, n) select d, left(x, 20), 1 from jsonb_array_elements_text(coalesce(p -> 'dirs', '[]')) x group by x
      on conflict (day, dir) do update set n = t.n + 1;
  else
    if rs not in ('ok', 'weak', 'wrong') then rs := 'none'; end if;
    if dg not in ('hadith', 'fatwa', 'medical', 'price') then dg := ''; end if;
    qq := case when tp = 'app' and rs in ('weak', 'wrong') then left(coalesce(p ->> 'q', ''), 140) else '' end;
    nt := case when qq <> '' then left(coalesce(p ->> 'note', ''), 200) else '' end;
    if dg <> '' then f1 := not exists (select 1 from lm_mt_marks where day = d and danger = dg); end if;
    insert into lm_mt_marks(day, topic, res, sad, danger, q, note, st) values (d, tp, rs, sd, dg, qq, nt, case when qq <> '' then 'new' else '' end);
  end if;
  select told is not null into bk from lm_mt_state where id = 1;
  update lm_mt_state set fails = 0, since = null, told = null where id = 1 and (fails > 0 or told is not null);
  if random() < 0.02 then
    delete from lm_mt_days where day < d - 35;
    delete from lm_mt_dirs where day < d - 180;
    delete from lm_mt_marks where day < d - 180;
  end if;
  return jsonb_build_object('back', coalesce(bk, false), 'first', f1);
end $$;

-- An answer did not reach a person. From the third in a row the owner is told, once.
create or replace function public.lm_mt_fail(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s lm_mt_state; tell boolean; o boolean;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into s from lm_mt_state where id = 1 for update;
  o := s.told is null and (s.since is null or s.since < now() - interval '12 hours');
  update lm_mt_state set since = case when o then now() else since end, fails = case when o then 1 else fails + 1 end where id = 1 returning * into s;
  tell := s.fails >= 3 and s.told is null;
  if tell then update lm_mt_state set told = now() where id = 1; end if;
  return jsonb_build_object('fails', s.fails, 'since', s.since, 'tell', tell);
end $$;

-- The technical check of Хаким. p = null: only read. Returns the probe before it.
create or replace function public.lm_mt_probe(p_secret text, p jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare o jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select probe into o from lm_mt_state where id = 1 for update;
  if p is not null then
    update lm_mt_state set probe = p where id = 1;
    -- the check passed, so the alarm about people's answers is over too
    if (p ->> 'ok')::boolean then update lm_mt_state set fails = 0, since = null, told = null where id = 1; end if;
  end if;
  return coalesce(o, '{}'::jsonb);
end $$;

create or replace function public._lm_mt_sum(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  with p as (select key, sum(n)::int n, sum(plans)::int plans, bool_or(sad) sad from lm_mt_days where day between p_from and p_to group by key),
       m as (select * from lm_mt_marks where day between p_from and p_to)
  select jsonb_build_object('from', p_from, 'to', p_to, 'n', (select count(*) from p), 'plans', (select coalesce(sum(plans), 0) from p), 'sad', (select count(*) from p where sad),
    'q', (select count(*) from m), 'bad', (select count(*) from m where res in ('weak', 'wrong')), 'none', (select count(*) from m where res = 'none'),
    'danger', (select count(*) from m where danger <> ''),
    'dirs', (select coalesce(jsonb_agg(jsonb_build_object('d', dir, 'n', c) order by c desc, dir), '[]') from (select dir, sum(n)::int c from lm_mt_dirs where day between p_from and p_to group by dir) t));
$$;
revoke all on function public._lm_mt_sum(date, date) from public, anon, authenticated;

create or replace function public.lm_mt_morning(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := _lm_mt_today();
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object('since', (select min(day) from lm_mt_days), 'day', _lm_mt_sum(d - 1, d - 1), 'three', _lm_mt_sum(d - 3, d - 1), 'probe', (select probe from lm_mt_state where id = 1),
    'new', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'q', q, 'note', note, 'res', res)), '[]') from (select * from lm_mt_marks where st = 'new' order by day limit 40) m),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'task', task, 'st', st)), '[]') from lm_mt_marks where st in ('task', 'ready')));
end $$;
create or replace function public.lm_mt_set(p_secret text, p_ids uuid[], p_st text, p_task text default null) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_mt_marks set st = p_st, task = coalesce(p_task, task) where id = any(p_ids);
  get diagnostics c = row_count;
  return c;
end $$;

-- ---------- the owner: Штаб → Наставник ----------
create or replace function public.lm_admin_mt() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := _lm_mt_today();
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object('since', (select min(day) from lm_mt_days), 'today', _lm_mt_sum(d, d), 'yday', _lm_mt_sum(d - 1, d - 1), 'week', _lm_mt_sum(d - 6, d),
    'silent', (select since from lm_mt_state where id = 1 and told is not null), 'probe', (select probe from lm_mt_state where id = 1),
    'marks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'day', day, 'res', res, 'q', q, 'note', note, 'st', st)), '[]')
      from (select * from lm_mt_marks where st <> '' and day > d - 30 order by array_position(array['ready', 'new', 'task', 'live', 'no'], st), day desc limit 40) m));
end $$;

revoke all on function public.lm_mt_learn(text), public.lm_mt_note(text, text, jsonb), public.lm_mt_fail(text), public.lm_mt_probe(text, jsonb), public.lm_mt_morning(text),
  public.lm_mt_set(text, uuid[], text, text), public.lm_admin_mt() from public;
grant execute on function public.lm_mt_learn(text), public.lm_mt_note(text, text, jsonb), public.lm_mt_fail(text), public.lm_mt_probe(text, jsonb), public.lm_mt_morning(text),
  public.lm_mt_set(text, uuid[], text, text) to anon, authenticated;
revoke all on function public.lm_admin_mt() from anon;
grant execute on function public.lm_admin_mt() to authenticated;

select 'mentor ready' as status;
