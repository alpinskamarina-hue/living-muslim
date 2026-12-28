-- Living Muslim: Юсуф и Марьям напоминают о забытых шагах (07.12.2026, макет /mnt/project-files/assistant-nudges утверждён).
-- Run once in Supabase → SQL Editor, after admin.sql, team.sql, hakim.sql and feedback.sql.
--
-- Only the person's own assistant (Юсуф / Марьям) ever speaks to the person. Three sources put work in one queue:
--   rule  the phone itself sees a missing step (account, city, nick, letters, install) and asks, rarely (src/steps.ts);
--         the row here is only for the numbers (shown / done / later / no);
--   fb    «Обращения»: the owner answers one person or everyone stuck in the same place; the assistant tells it;
--   camp  a campaign the owner approved in the Штаб («всем без ника — напомнить на этой неделе»).
-- lm_nudge_steps keeps, per phone, which steps are done (one row, refreshed once a day): the audience of a campaign and
-- the «Незавершённые шаги» numbers in Аналитика. Only yes/no per step: no names, no texts.

create table if not exists public.lm_nudge_steps (
  vid text primary key,                       -- device id (lm.vid)
  uid uuid,                                   -- auth.users.id when signed in
  steps jsonb not null default '{}'::jsonb,   -- {"acct":1,"city":0,"nick":0,"news":1,"install":0}; a step that does not apply is absent
  lang text not null default 'ru',
  first date,                                 -- the first day of this phone in the app
  at timestamptz not null default now()
);
create index if not exists lm_nudge_steps_uid on public.lm_nudge_steps(uid) where uid is not null;
create index if not exists lm_nudge_steps_at on public.lm_nudge_steps(at desc);
alter table public.lm_nudge_steps enable row level security;
revoke all on public.lm_nudge_steps from anon, authenticated;

create table if not exists public.lm_nudge_camps (
  id bigserial primary key,
  at timestamptz not null default now(),
  step text not null check (step in ('nick', 'city', 'news', 'install')),
  title text not null default '',
  days int not null default 14,               -- audience: opened the app within these days
  starts timestamptz,
  ends timestamptz,
  status text not null default 'draft' check (status in ('draft', 'live', 'stopped', 'done')),
  target int not null default 0,              -- how many people it was meant for when approved
  by_email text not null default ''
);
alter table public.lm_nudge_camps enable row level security;
revoke all on public.lm_nudge_camps from anon, authenticated;

create table if not exists public.lm_nudges (
  id bigserial primary key,
  at timestamptz not null default now(),
  uid uuid,                                   -- the person (fb / camp); rule rows may have only vid
  vid text not null default '',
  src text not null check (src in ('rule', 'fb', 'camp')),
  step text not null default '',              -- acct | city | nick | news | install | answer
  camp_id bigint references public.lm_nudge_camps(id) on delete cascade,
  fb_id bigint,                               -- lm_feedback.id this answer is for
  topic text not null default '',             -- what the person asked about (the feedback title)
  brief text not null default '',             -- what to tell, in the owner's words (fb)
  go text not null default '',                -- a screen to open with the answer (src/aiActions.ts SCREENS)
  status text not null default 'new' check (status in ('new', 'shown', 'done', 'later', 'no', 'skip', 'expired')),
  shown_at timestamptz,
  done_at timestamptz,
  until timestamptz not null default now() + interval '7 days'
);
create index if not exists lm_nudges_uid on public.lm_nudges(uid, status);
create index if not exists lm_nudges_camp on public.lm_nudges(camp_id);
create index if not exists lm_nudges_fb on public.lm_nudges(fb_id);
create index if not exists lm_nudges_at on public.lm_nudges(at desc);
alter table public.lm_nudges enable row level security;
revoke all on public.lm_nudges from anon, authenticated;

-- Which group of stuck people Хадиджа was already told about (one row per section and week).
create table if not exists public.lm_nudge_stuck (
  sec text not null,
  wk date not null,
  n int not null default 0,
  at timestamptz not null default now(),
  primary key (sec, wk)
);
alter table public.lm_nudge_stuck enable row level security;
revoke all on public.lm_nudge_stuck from anon, authenticated;

-- ───── the person's phone ─────

-- Once a day: which steps are done on this phone.
create or replace function public.lm_nudge_steps_put(p_vid text, p_steps jsonb, p_lang text default 'ru', p_first date default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v text := left(coalesce(p_vid, ''), 40); s jsonb := '{}'::jsonb; k text;
begin
  if v = '' or jsonb_typeof(coalesce(p_steps, 'null'::jsonb)) <> 'object' then return; end if;
  foreach k in array array['acct', 'city', 'nick', 'news', 'install'] loop
    if p_steps ? k then s := s || jsonb_build_object(k, case when (p_steps ->> k) in ('1', 'true') then 1 else 0 end); end if;
  end loop;
  insert into lm_nudge_steps(vid, uid, steps, lang, first, at)
  values (v, auth.uid(), s, case when p_lang = 'en' then 'en' else 'ru' end, p_first, now())
  on conflict (vid) do update set uid = coalesce(auth.uid(), lm_nudge_steps.uid), steps = excluded.steps, lang = excluded.lang,
    first = coalesce(lm_nudge_steps.first, excluded.first), at = now()
  where lm_nudge_steps.at < now() - interval '6 hours' or lm_nudge_steps.steps <> excluded.steps;
end $$;
revoke all on function public.lm_nudge_steps_put(text, jsonb, text, date) from public;
grant execute on function public.lm_nudge_steps_put(text, jsonb, text, date) to anon, authenticated;

-- The next task for the signed-in person: an answer from «Обращения» first, then a live campaign whose step this
-- person has not done (a campaign row is made the first time the person comes, so newcomers of the week get it too).
create or replace function public.lm_nudge_next(p_vid text default '')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); r lm_nudges; c lm_nudge_camps; st jsonb; nk text;
begin
  if a is null then return null; end if;
  update lm_nudges set status = 'expired' where uid = a and status in ('new', 'later') and until < now();
  select * into r from lm_nudges where uid = a and src = 'fb' and status in ('new', 'shown') and until > now() order by id limit 1;
  if r.id is not null then
    return jsonb_build_object('id', r.id, 'src', r.src, 'step', r.step, 'topic', r.topic, 'brief', r.brief, 'go', r.go);
  end if;
  -- A campaign task already made (not yet shown, or «не сейчас» more than 3 days ago).
  select * into r from lm_nudges where uid = a and src = 'camp' and until > now()
    and (status = 'new' or (status = 'later' and shown_at < now() - interval '3 days')) order by id limit 1;
  if r.id is null then
    select steps into st from lm_nudge_steps where uid = a order by at desc limit 1;
    select nick into nk from users where auth_id = a order by created desc limit 1;
    for c in select * from lm_nudge_camps where status = 'live' and now() between starts and ends order by id loop
      continue when exists (select 1 from lm_nudges where uid = a and camp_id = c.id);
      -- «Мне не нужно» for this step, ever: never again.
      continue when exists (select 1 from lm_nudges where uid = a and step = c.step and status = 'no');
      continue when c.step = 'nick' and coalesce(nk, '') <> '';
      continue when c.step <> 'nick' and st is not null and (st ->> c.step) = '1';
      insert into lm_nudges(uid, vid, src, step, camp_id, until) values (a, left(coalesce(p_vid, ''), 40), 'camp', c.step, c.id, c.ends)
      returning * into r;
      exit;
    end loop;
  end if;
  if r.id is null then return null; end if;
  return jsonb_build_object('id', r.id, 'src', r.src, 'step', r.step, 'topic', r.topic, 'brief', r.brief, 'go', r.go);
end $$;
revoke all on function public.lm_nudge_next(text) from public;
grant execute on function public.lm_nudge_next(text) to authenticated;

-- A rule nudge the phone showed by itself (for the numbers). Returns the row id for the answer that follows.
create or replace function public.lm_nudge_log(p_vid text, p_step text)
returns bigint language plpgsql volatile security definer set search_path = public as $$
declare v text := left(coalesce(p_vid, ''), 40); i bigint;
begin
  if v = '' or p_step not in ('acct', 'city', 'nick', 'news', 'install') then return null; end if;
  if (select count(*) from lm_nudges where vid = v and at > now() - interval '1 day') >= 6 then return null; end if;
  insert into lm_nudges(uid, vid, src, step, status, shown_at) values (auth.uid(), v, 'rule', p_step, 'shown', now()) returning id into i;
  return i;
end $$;
revoke all on function public.lm_nudge_log(text, text) from public;
grant execute on function public.lm_nudge_log(text, text) to anon, authenticated;

-- What happened with a task: shown, done (the step is done / the answer was read), later («Не сейчас»),
-- no («Мне не нужно»: this step never again), skip (already done when it came).
create or replace function public.lm_nudge_mark(p_id bigint, p_status text, p_vid text default '')
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); r lm_nudges;
begin
  if p_status not in ('shown', 'done', 'later', 'no', 'skip') then return false; end if;
  select * into r from lm_nudges where id = p_id;
  if r.id is null then return false; end if;
  if not ((a is not null and r.uid = a) or (r.uid is null and r.vid <> '' and r.vid = left(coalesce(p_vid, ''), 40))) then return false; end if;
  if r.status = 'done' then return true; end if;
  update lm_nudges set status = p_status,
    shown_at = case when p_status in ('shown', 'later') then now() else coalesce(shown_at, now()) end,
    done_at = case when p_status = 'done' then now() else done_at end
  where id = p_id;
  if p_status = 'no' and a is not null and r.step <> '' then
    update lm_nudges set status = 'no' where uid = a and step = r.step and status in ('new', 'later');
  end if;
  return true;
end $$;
revoke all on function public.lm_nudge_mark(bigint, text, text) from public;
grant execute on function public.lm_nudge_mark(bigint, text, text) to anon, authenticated;

-- ───── the owner (Штаб) ─────

-- People who would get a campaign for this step now: signed in, opened the app within p_days, step not done.
create or replace function public._lm_nudge_aud(p_step text, p_days int) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct s.uid)::int from lm_nudge_steps s
  where s.uid is not null and s.at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 14), 90)))
    and not exists (select 1 from lm_nudges n where n.uid = s.uid and n.step = p_step and n.status = 'no')
    and case when p_step = 'nick' then coalesce((select u.nick from users u where u.auth_id = s.uid order by u.created desc limit 1), '') = ''
             else coalesce(s.steps ->> p_step, '') = '0' end;
$$;
revoke all on function public._lm_nudge_aud(text, int) from public, anon, authenticated;

create or replace function public.lm_nudge_audience(p_step text, p_days int default 14)
returns int language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() and p_step in ('nick', 'city', 'news', 'install') then _lm_nudge_aud(p_step, p_days) end;
$$;
revoke all on function public.lm_nudge_audience(text, int) from public;
grant execute on function public.lm_nudge_audience(text, int) to authenticated;

-- Approve a campaign (it starts now and runs p_len days) or stop one.
create or replace function public.lm_nudge_camp(p_op text, p_step text default '', p_days int default 14, p_len int default 7, p_title text default '', p_id bigint default null)
returns bigint language plpgsql volatile security definer set search_path = public as $$
declare i bigint;
begin
  if not _lm_is_admin() then return null; end if;
  if p_op = 'go' then
    if p_step not in ('nick', 'city', 'news', 'install') then return null; end if;
    insert into lm_nudge_camps(step, title, days, starts, ends, status, target, by_email)
    values (p_step, left(coalesce(p_title, ''), 120), greatest(1, least(coalesce(p_days, 14), 90)), now(),
      now() + make_interval(days => greatest(1, least(coalesce(p_len, 7), 30))), 'live', _lm_nudge_aud(p_step, p_days),
      lower(coalesce(auth.jwt() ->> 'email', '')))
    returning id into i;
    return i;
  elsif p_op = 'stop' then
    update lm_nudge_camps set status = 'stopped', ends = least(ends, now()) where id = p_id and status = 'live';
    update lm_nudges set status = 'expired' where camp_id = p_id and status in ('new', 'later');
    return p_id;
  end if;
  return null;
end $$;
revoke all on function public.lm_nudge_camp(text, text, int, int, text, bigint) from public;
grant execute on function public.lm_nudge_camp(text, text, int, int, text, bigint) to authenticated;

-- «Ответить через помощника»: one answer for each of these messages; the person's Юсуф / Марьям tells it.
-- A question answered this way is closed in «Обращения» (a problem stays open until «Починили»).
drop function if exists public.lm_nudge_answer(bigint[], text, text);
create or replace function public.lm_nudge_answer(p_fb jsonb, p_brief text, p_go text default '')
returns int language plpgsql volatile security definer set search_path = public as $$
declare f lm_feedback; n int := 0; b text := left(trim(coalesce(p_brief, '')), 600);
begin
  if not _lm_is_admin() or b = '' then return 0; end if;
  for f in select * from lm_feedback where id in (select (x #>> '{}')::bigint from jsonb_array_elements(case when jsonb_typeof(p_fb) = 'array' then p_fb else '[]'::jsonb end) x where jsonb_typeof(x) = 'number') and uid is not null and kind <> 'mood' loop
    continue when exists (select 1 from lm_nudges where fb_id = f.id and status in ('new', 'shown'));
    insert into lm_nudges(uid, vid, src, step, fb_id, topic, brief, go, until)
    values (f.uid, f.vid, 'fb', 'answer', f.id, left(f.title, 200), b, left(coalesce(p_go, ''), 30), now() + interval '30 days');
    if f.kind in ('question', 'praise') then update lm_feedback set status = 'closed' where id = f.id and status in ('new', 'plan', 'later'); end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lm_nudge_answer(jsonb, text, text) from public;
grant execute on function public.lm_nudge_answer(jsonb, text, text) to authenticated;

-- «Обращения» → «Застряли» and «Кампании»: groups of people stuck in one section (7 days), answers sent through the
-- assistants and their state, campaigns with their numbers.
create or replace function public.lm_nudge_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'stuck', (select coalesce(jsonb_agg(g order by (g ->> 'n')::int desc), '[]'::jsonb) from (
      select jsonb_build_object('sec', sec, 'n', count(distinct coalesce(uid::text, vid)),
        'items', jsonb_agg(jsonb_build_object('id', id, 'title', title, 'kind', kind, 'nick', case when anon then '' else nick end, 'at', at) order by id desc),
        'told', exists (select 1 from lm_nudge_stuck s where s.sec = f.sec and s.wk > now() - interval '7 days')) g
      from lm_feedback f
      where kind in ('question', 'bug') and status in ('new', 'plan') and at > now() - interval '7 days' and sec <> ''
        and not exists (select 1 from lm_nudges n where n.fb_id = f.id)
      group by sec having count(distinct coalesce(uid::text, vid)) >= 2) x),
    'answers', (select coalesce(jsonb_object_agg(fb_id::text, status), '{}'::jsonb) from (
      select distinct on (fb_id) fb_id, status from lm_nudges where fb_id is not null and at > now() - interval '60 days' order by fb_id, id desc) a),
    'camps', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'step', c.step, 'title', c.title, 'days', c.days, 'starts', c.starts,
        'ends', c.ends, 'status', case when c.status = 'live' and c.ends < now() then 'done' else c.status end, 'target', c.target,
        'made', (select count(*) from lm_nudges n where n.camp_id = c.id),
        'shown', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status in ('shown', 'done', 'later', 'no')),
        'done', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status = 'done'),
        'later', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status = 'later'),
        'no', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status = 'no')) order by c.id desc), '[]'::jsonb)
      from (select * from lm_nudge_camps order by id desc limit 20) c),
    'rules', (select coalesce(jsonb_object_agg(step, jsonb_build_object('shown', shown, 'done', done, 'no', no_)), '{}'::jsonb) from (
      select step, count(*) shown, count(*) filter (where status = 'done') done, count(*) filter (where status = 'no') no_
      from lm_nudges where src = 'rule' and at > now() - interval '30 days' group by step) r));
end $$;
revoke all on function public.lm_nudge_admin() from public;
grant execute on function public.lm_nudge_admin() to authenticated;

-- Аналитика → «Незавершённые шаги»: of the phones that opened the app in p_days, how many did each step (numbers only).
create or replace function public.lm_nudge_stats(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  if not _lm_can('stats', 'view') then return null; end if;
  return jsonb_build_object(
    'phones', (select count(*) from lm_nudge_steps where at > d0),
    'steps', (select coalesce(jsonb_object_agg(k, jsonb_build_object('of', n, 'done', d)), '{}'::jsonb) from (
      select k, count(*) n, count(*) filter (where (steps ->> k) = '1') d
      from lm_nudge_steps, jsonb_object_keys(steps) k where at > d0 group by k) x),
    'live', (select coalesce(jsonb_agg(jsonb_build_object('step', c.step, 'ends', c.ends,
        'shown', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status in ('shown', 'done', 'later', 'no')),
        'done', (select count(*) from lm_nudges n where n.camp_id = c.id and n.status = 'done'), 'target', c.target)), '[]'::jsonb)
      from lm_nudge_camps c where c.status = 'live' and c.ends > now()));
end $$;
revoke all on function public.lm_nudge_stats(int) from public;
grant execute on function public.lm_nudge_stats(int) to authenticated;

-- Server (Хаким's round, push secret): sections where 3+ people got stuck within 7 days and Хадиджа was not told
-- this week. The caller puts «улучшить экран» into her digest and marks it.
create or replace function public.lm_nudge_stuck_due(p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else (
    select coalesce(jsonb_agg(jsonb_build_object('sec', sec, 'n', n, 'sample', sample)), '[]'::jsonb) from (
      select f.sec, count(distinct coalesce(f.uid::text, f.vid)) n, (array_agg(f.title order by f.id desc))[1] sample
      from lm_feedback f
      where f.kind in ('question', 'bug') and f.at > now() - interval '7 days' and f.sec <> ''
        and not exists (select 1 from lm_nudge_stuck s where s.sec = f.sec and s.wk > now() - interval '7 days')
      group by f.sec having count(distinct coalesce(f.uid::text, f.vid)) >= 3) x) end;
$$;
revoke all on function public.lm_nudge_stuck_due(text) from public;
grant execute on function public.lm_nudge_stuck_due(text) to anon;

create or replace function public.lm_nudge_stuck_told(p_secret text, p_sec text, p_n int)
returns void language sql volatile security definer set search_path = public as $$
  insert into lm_nudge_stuck(sec, wk, n) select left(p_sec, 40), (now() at time zone 'utc')::date, coalesce(p_n, 0)
  where _lm_secret_ok(p_secret) on conflict do nothing;
$$;
revoke all on function public.lm_nudge_stuck_told(text, text, int) from public;
grant execute on function public.lm_nudge_stuck_told(text, text, int) to anon;

select 'nudges ready' as result;
