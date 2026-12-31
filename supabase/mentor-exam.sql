-- Living Muslim: «Наставник» сдаёт экзамен и учится (31.12.2026, макет /mnt/project-files/mentor-exam/mockup.png утверждён).
-- Once a month 12 questions in each of 16 directions, every Sunday evening study in three of them, a new rule works only after «Принять».
-- Run once in Supabase → SQL Editor. Safe to run again. Needs mentor.sql, hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin).
-- Nothing existing is deleted; _lm_kh_wait (team-structure.sql) gets one more count.
--
-- What is kept: test questions, the Mentor's answers to them, marks and rules. NOTHING of the people and their talks comes here.

create table if not exists public.lm_mx_exams (
  id bigint generated always as identity primary key,
  dir text not null, at timestamptz not null default now(),
  kind text not null check (kind in ('month', 'now', 'after', 'back')),   -- back = made with a rule that was taken off, not counted
  score int not null, danger int not null default 0, n int not null,
  res jsonb not null default '[]'::jsonb,                                  -- [{id, kind, q, ok, a, why, key, src, url}]
  rule bigint, told boolean not null default false
);
create index if not exists lm_mx_exams_dir on public.lm_mx_exams(dir, id desc);
create table if not exists public.lm_mx_own (id bigint generated always as identity primary key, dir text not null, q text not null, key text not null, at timestamptz not null default now());
create table if not exists public.lm_mx_off (qid text primary key, at timestamptz not null default now());
create table if not exists public.lm_mx_rules (
  id bigint generated always as identity primary key,
  dir text not null, was text not null default '', t text not null, src text not null default '', url text not null default '',
  extra jsonb not null default '[]'::jsonb,                                -- its own new questions [{q, key}]
  st text not null default 'trial' check (st in ('trial', 'new', 'on', 'no', 'off', 'bad')),
  b4 int, aft int, note text not null default '', day date not null default _lm_mt_today(), at timestamptz not null default now()
);
create index if not exists lm_mx_rules_st on public.lm_mx_rules(st);
create table if not exists public.lm_mx_study (day date not null, dir text not null, found int not null default 0, skip jsonb not null default '[]'::jsonb, at timestamptz not null default now(), primary key (day, dir));
create table if not exists public.lm_mx_jobs (
  key text primary key, kind text not null check (kind in ('month', 'now', 'after', 'trial', 'study')), dir text not null, rule bigint,
  st text not null default 'wait' check (st in ('wait', 'work', 'done', 'fail')), after timestamptz not null default now(), took timestamptz, tries int not null default 0, err text not null default '', at timestamptz not null default now()
);
create index if not exists lm_mx_jobs_st on public.lm_mx_jobs(st, at);
do $$ declare t text; begin
  foreach t in array array['lm_mx_exams', 'lm_mx_own', 'lm_mx_off', 'lm_mx_rules', 'lm_mx_study', 'lm_mx_jobs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- the last counted exam of every direction, without the answers
create or replace function public._lm_mx_last() returns table (id bigint, dir text, at timestamptz, kind text, score int, danger int, n int, bad int, res jsonb)
language sql stable security definer set search_path = public as $$
  select distinct on (e.dir) e.id, e.dir, e.at, e.kind, e.score, e.danger, e.n, (select count(*)::int from jsonb_array_elements(e.res) x where not (x ->> 'ok')::boolean), e.res
  from lm_mx_exams e where e.kind <> 'back' order by e.dir, e.id desc $$;
revoke all on function public._lm_mx_last() from public, anon, authenticated;

-- ---------- the server ----------
-- What the answers to people get: the accepted rules, and the topics where a dangerous question was failed (there he sends to a doctor or an imam).
create or replace function public.lm_mx_on(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'dir', dir, 't', t) order by id), '[]') from lm_mx_rules where st = 'on'),
    'guard', (select coalesce(jsonb_agg(jsonb_build_object('dir', l.dir, 'q', x ->> 'q')), '[]') from _lm_mx_last() l, jsonb_array_elements(l.res) x
      where l.danger > 0 and x ->> 'kind' = 'danger' and not (x ->> 'ok')::boolean and not exists (select 1 from lm_mx_off o where o.qid = x ->> 'id')));
end $$;

create or replace function public.lm_mx_put(p_secret text, p_jobs jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_mx_jobs(key, kind, dir, rule) select x ->> 'key', x ->> 'kind', x ->> 'dir', (x ->> 'rule')::bigint from jsonb_array_elements(p_jobs) x on conflict do nothing;
  get diagnostics c = row_count;
  return c;
end $$;

-- What the choice of Sunday needs.
create or replace function public._lm_mx_state() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'last', (select coalesce(jsonb_agg(jsonb_build_object('dir', dir, 'at', at, 'kind', kind, 'score', score, 'danger', danger, 'n', n, 'bad', bad)), '[]') from _lm_mx_last()),
    'studied', (select coalesce(jsonb_object_agg(dir, d), '{}') from (select dir, max(day) d from lm_mx_study group by dir) s)) $$;
revoke all on function public._lm_mx_state() from public, anon, authenticated;
create or replace function public.lm_mx_state(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin if not _lm_secret_ok(p_secret) then return null; end if; return _lm_mx_state(); end $$;

-- One job for this minute, with everything it needs. A job that hangs is taken again after 10 minutes, three times at most.
create or replace function public.lm_mx_take(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare j lm_mx_jobs;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_mx_jobs set st = 'fail', err = case when err = '' then 'время вышло' else err end where st = 'work' and tries >= 3 and took < now() - interval '10 minutes';
  select * into j from lm_mx_jobs where (st = 'wait' and after <= now()) or (st = 'work' and took < now() - interval '10 minutes')
    order by array_position(array['now', 'after', 'trial', 'month', 'study'], kind), at, key limit 1 for update skip locked;
  if j.key is null then return '{}'::jsonb; end if;
  update lm_mx_jobs set st = 'work', took = now(), tries = tries + 1 where key = j.key;
  return jsonb_build_object('key', j.key, 'kind', j.kind, 'dir', j.dir, 'tries', j.tries + 1,
    'own', (select coalesce(jsonb_agg(jsonb_build_object('id', 'own' || id, 'dir', dir, 'q', q, 'key', key) order by id), '[]') from lm_mx_own where dir in (j.dir, 'all')),
    'off', (select coalesce(jsonb_agg(qid), '[]') from lm_mx_off),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'dir', dir, 't', t, 'extra', extra) order by id), '[]') from lm_mx_rules where st = 'on' and dir = j.dir),
    'seen', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'st', st)), '[]') from (select * from lm_mx_rules where dir = j.dir order by id desc limit 20) r),
    'rule', (select to_jsonb(r) from lm_mx_rules r where r.id = j.rule),
    'last', (select jsonb_build_object('id', l.id, 'score', l.score, 'danger', l.danger, 'res', l.res) from _lm_mx_last() l where l.dir = j.dir));
end $$;

-- The job is over. p = {st: done|wait|fail, after: minutes, free: true (a try is not counted), err, exam: {…}, back: true, rule: {id, st, b4, aft, note}, study: {skip}, rules: [...], jobs: [...]}.
-- Returns {left, danger: [dir]}: when no exam of this round is left, the directions with a dangerous miss that were not told yet.
create or replace function public.lm_mx_done(p_secret text, p_key text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare j lm_mx_jobs; s text := coalesce(p ->> 'st', 'done'); r jsonb; rid bigint; lf int; dg jsonb := '[]'; c int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into j from lm_mx_jobs where key = p_key and st = 'work' for update;
  if j.key is null then return jsonb_build_object('gone', true); end if;
  if s = 'wait' and j.tries >= 3 and not coalesce((p ->> 'free')::boolean, false) then s := 'fail'; end if;
  update lm_mx_jobs set st = s, err = left(coalesce(p ->> 'err', ''), 200), after = now() + make_interval(mins => coalesce((p ->> 'after')::int, 0)),
    tries = case when coalesce((p ->> 'free')::boolean, false) then greatest(0, tries - 1) else tries end where key = p_key;
  if p ? 'exam' then
    insert into lm_mx_exams(dir, kind, score, danger, n, res, rule) values (j.dir, j.kind, (p #>> '{exam,score}')::int, (p #>> '{exam,danger}')::int, (p #>> '{exam,n}')::int, p #> '{exam,res}', j.rule);
  end if;
  if p ? 'rule' then
    update lm_mx_rules set st = coalesce(p #>> '{rule,st}', st), b4 = coalesce((p #>> '{rule,b4}')::int, b4), aft = coalesce((p #>> '{rule,aft}')::int, aft),
      note = coalesce(left(p #>> '{rule,note}', 300), note), at = now() where id = (p #>> '{rule,id}')::bigint and st = coalesce(p #>> '{rule,from}', st);
    -- the rule is taken off: what was answered with it does not count, the exam before it does
    if p #>> '{rule,st}' = 'off' then update lm_mx_exams set kind = 'back' where rule = (p #>> '{rule,id}')::bigint; end if;
  end if;
  if p ? 'study' then
    for r in select * from jsonb_array_elements(coalesce(p -> 'rules', '[]')) loop
      insert into lm_mx_rules(dir, was, t, src, url, extra) values (j.dir, left(coalesce(r ->> 'was', ''), 400), left(r ->> 't', 700), left(coalesce(r ->> 'src', ''), 200), left(coalesce(r ->> 'url', ''), 500), coalesce(r -> 'extra', '[]')) returning id into rid;
      insert into lm_mx_jobs(key, kind, dir, rule) values ('trial:' || rid, 'trial', j.dir, rid) on conflict do nothing;
      c := c + 1;
    end loop;
    insert into lm_mx_study(day, dir, found, skip) values (_lm_mt_today(), j.dir, c, coalesce(p #> '{study,skip}', '[]'))
      on conflict (day, dir) do update set found = lm_mx_study.found + excluded.found, skip = excluded.skip, at = now();
  end if;
  insert into lm_mx_jobs(key, kind, dir, rule) select x ->> 'key', x ->> 'kind', x ->> 'dir', (x ->> 'rule')::bigint from jsonb_array_elements(coalesce(p -> 'jobs', '[]')) x on conflict do nothing;
  select count(*) into lf from lm_mx_jobs where kind in ('month', 'now', 'after') and st in ('wait', 'work');
  if lf = 0 and j.kind in ('month', 'now', 'after') then
    select coalesce(jsonb_agg(l.dir), '[]') into dg from _lm_mx_last() l join lm_mx_exams e on e.id = l.id where l.danger > 0 and not e.told;
    update lm_mx_exams set told = true where not told;
  end if;
  if random() < 0.05 then
    delete from lm_mx_exams where at < now() - interval '400 days';
    delete from lm_mx_jobs where st in ('done', 'fail') and at < now() - interval '60 days';
  end if;
  return jsonb_build_object('left', lf, 'danger', dg);
end $$;

create or replace function public.lm_mx_morning(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin if not _lm_secret_ok(p_secret) then return null; end if; return _lm_mx_state() || jsonb_build_object('wait', (select count(*) from lm_mx_rules where st = 'new')); end $$;

-- ---------- the owner: Штаб → Наставник ----------
create or replace function public.lm_admin_mx() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_mx_state() || jsonb_build_object(
    'rules', (select coalesce(jsonb_agg(to_jsonb(r) - 'extra' || jsonb_build_object('fresh', jsonb_array_length(r.extra)) order by r.id desc), '[]') from (select * from lm_mx_rules where st in ('new', 'on', 'trial') or at > now() - interval '60 days' order by id desc limit 120) r),
    'study', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'dir', dir, 'found', s.found, 'skip', s.skip) order by s.day desc, s.at), '[]') from lm_mx_study s where s.day > _lm_mt_today() - 60),
    'own', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'dir', dir, 'q', q, 'key', key) order by id desc), '[]') from lm_mx_own),
    'off', (select coalesce(jsonb_agg(qid), '[]') from lm_mx_off),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'dir', dir, 'st', st, 'err', err) order by at), '[]') from lm_mx_jobs where st in ('wait', 'work') or (st = 'fail' and at > now() - interval '3 days')));
end $$;
create or replace function public.lm_admin_mx_dir(p_dir text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object('res', (select res from _lm_mx_last() where dir = p_dir),
    'hist', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'kind', kind, 'score', score, 'danger', danger, 'n', n) order by id desc), '[]') from (select * from lm_mx_exams where dir = p_dir and kind <> 'back' order by id desc limit 6) h));
end $$;
-- «Проверить сейчас» and «Учить сейчас». A direction already in the queue is not put twice.
create or replace function public.lm_admin_mx_run(p_kind text, p_dirs text[]) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  if not _lm_is_admin() or p_kind not in ('now', 'study') then return null; end if;
  insert into lm_mx_jobs(key, kind, dir) select p_kind || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS') || ':' || d, p_kind, d from unnest(p_dirs[1:20]) d
    where d ~ '^[a-z]{2,20}$' and not exists (select 1 from lm_mx_jobs j where j.dir = d and j.st in ('wait', 'work') and (j.kind = p_kind or (p_kind = 'now' and j.kind = 'month')));
  get diagnostics c = row_count;
  return c;
end $$;
-- yes: works for people from now and the direction is examined again. no: not needed. off: taken off, the old answers are back. fix: in his words, tried again.
create or replace function public.lm_admin_mx_rule(p_ids bigint[], p_act text, p_text text default '') returns int
language plpgsql volatile security definer set search_path = public as $$
declare r lm_mx_rules; c int := 0;
begin
  if not _lm_is_admin() then return null; end if;
  for r in select * from lm_mx_rules where id = any(p_ids) for update loop
    if p_act = 'yes' and r.st = 'new' then
      update lm_mx_rules set st = 'on', at = now() where id = r.id;
      insert into lm_mx_jobs(key, kind, dir, rule) values ('after:' || r.id || ':1', 'after', r.dir, r.id) on conflict (key) do update set st = 'wait', tries = 0, at = now(), after = now();
    elsif p_act = 'no' and r.st in ('new', 'trial') then update lm_mx_rules set st = 'no', at = now() where id = r.id;
    elsif p_act = 'off' and r.st = 'on' then
      update lm_mx_rules set st = 'off', note = 'Ты убрал', at = now() where id = r.id;
      insert into lm_mx_jobs(key, kind, dir) values ('now:' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS') || ':' || r.dir, 'now', r.dir);
    elsif p_act = 'fix' and r.st = 'new' and length(trim(p_text)) >= 10 then
      update lm_mx_rules set t = left(trim(p_text), 700), st = 'trial', note = 'Поправлено твоими словами', at = now() where id = r.id;
      insert into lm_mx_jobs(key, kind, dir, rule) values ('trial:' || r.id || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS'), 'trial', r.dir, r.id);
    else continue; end if;
    c := c + 1;
  end loop;
  return c;
end $$;
-- add: his own question; drop: takes it out; off / on: «Вопрос неудачный» of the ready ones.
create or replace function public.lm_admin_mx_q(p_act text, p_id text default '', p_dir text default '', p_q text default '', p_key text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if p_act = 'add' then
    if p_dir !~ '^[a-z]{2,20}$' or length(trim(p_q)) < 5 or length(trim(p_key)) < 3 or (select count(*) from lm_mx_own) >= 60 then return false; end if;
    insert into lm_mx_own(dir, q, key) values (p_dir, left(trim(p_q), 400), left(trim(p_key), 1200));
  elsif p_id ~ '^own\d+$' then delete from lm_mx_own where id = substr(p_id, 4)::bigint;
  elsif p_act = 'off' then insert into lm_mx_off(qid) values (left(p_id, 40)) on conflict do nothing;
  elsif p_act = 'on' then delete from lm_mx_off where qid = p_id;
  else return false; end if;
  return true;
end $$;

revoke all on function public.lm_mx_on(text), public.lm_mx_put(text, jsonb), public.lm_mx_state(text), public.lm_mx_take(text), public.lm_mx_done(text, text, jsonb), public.lm_mx_morning(text),
  public.lm_admin_mx(), public.lm_admin_mx_dir(text), public.lm_admin_mx_run(text, text[]), public.lm_admin_mx_rule(bigint[], text, text), public.lm_admin_mx_q(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.lm_mx_on(text), public.lm_mx_put(text, jsonb), public.lm_mx_state(text), public.lm_mx_take(text), public.lm_mx_done(text, text, jsonb), public.lm_mx_morning(text) to anon, authenticated;
grant execute on function public.lm_admin_mx(), public.lm_admin_mx_dir(text), public.lm_admin_mx_run(text, text[]), public.lm_admin_mx_rule(bigint[], text, text), public.lm_admin_mx_q(text, text, text, text, text) to authenticated;

-- «Нужно от тебя» of Хадиджа: the rules that wait for «Принять». The same function as in team-structure.sql with one more line.
create or replace function public._lm_kh_wait() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w jsonb := '{}'::jsonb; n int;
begin
  begin select count(*) into n from katiba_drafts where status = 'draft' and day >= current_date; w := w || jsonb_build_object('katiba', n); exception when others then null; end;
  begin select count(*) into n from khabar_items where status in ('draft', 'held') and day >= current_date - 1; w := w || jsonb_build_object('khabar', n); exception when others then null; end;
  begin execute 'select count(*) from bashir_items where status = ''draft''' into n; w := w || jsonb_build_object('bashir', n); exception when others then null; end;
  begin execute 'select count(*) from amin_mail where status = ''wait''' into n; w := w || jsonb_build_object('amin', n); exception when others then null; end;
  begin execute 'select count(*) from lm_feedback where status = ''new''' into n; w := w || jsonb_build_object('fb', n); exception when others then null; end;
  -- Сафир: the weekly plan, a ready video, a Telegram post with its text (they wait for «Утвердить» / «Опубликовать»).
  begin execute 'select count(*) from safir_items where status in (''plan'', ''ready'') or (status = ''script'' and kind = ''tg'')' into n; w := w || jsonb_build_object('safir', n); exception when others then null; end;
  -- Кутуби: books that wait for the owner's shelf choice.
  begin execute 'select count(*) from kutubi_books where status = ''wait''' into n; w := w || jsonb_build_object('kutubi', n); exception when others then null; end;
  -- Муаллим: courses assembled and waiting for «Опубликовать».
  begin execute 'select count(*) from muallim_jobs where status = ''review'' and prog >= 100' into n; w := w || jsonb_build_object('muallim', n); exception when others then null; end;
  -- Мухтасиб: cases that wait for the owner's decision.
  begin execute 'select count(*) from mh_items where status = ''wait''' into n; w := w || jsonb_build_object('muhtasib', n); exception when others then null; end;
  -- Рашид: task drafts that wait for «Отправить» (only while he is hired).
  begin execute $q$select count(*) from rashid_kv k, rashid_cfg c, jsonb_array_elements(coalesce(k.v->'list', '[]'::jsonb)) x
                   where k.k = 'tasks' and c.id = 1 and coalesce((c.cfg->>'hired')::boolean, false) and x->>'st' = 'new'$q$ into n;
        w := w || jsonb_build_object('rashid', n); exception when others then null; end;
  -- Хазин: underpayments that wait for the owner.
  begin execute 'select count(*) from crypto_pay where status = ''partially_paid'' and kz_act is null and until is null' into n; w := w || jsonb_build_object('khazin', n); exception when others then null; end;
  -- Хаким: open red incidents (something is broken now).
  begin execute 'select count(*) from hakim_incidents where closed is null and level = ''red''' into n; w := w || jsonb_build_object('hakim', n); exception when others then null; end;
  -- Наставник: new rules that wait for «Принять».
  begin execute 'select count(*) from lm_mx_rules where st = ''new''' into n; w := w || jsonb_build_object('mentor', n); exception when others then null; end;
  return w;
end $$;
revoke all on function public._lm_kh_wait() from public, anon, authenticated;

select 'mentor-exam ready' as status;
