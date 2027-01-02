-- Living Muslim: online lessons in circles «Учёба», up to 50 people (02.01.2027).
-- Run after circle-calls.sql, circle-video.sql, video-storage.sql and study.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- No existing data is changed or deleted. Until it is run, the app shows no lessons and the circle keeps its talks for 6.
-- A lesson is not a talk: one person teaches, the others come in without sound and speak when the teacher gives the floor.
-- The voice never comes here, it goes through Cloudflare Realtime (api/_lesson.js, src/lesson.ts). The server keeps who is
-- inside, who may speak, the page of the Quran and the board (as data, not as a picture), the quick question and who was there.
-- A recording is the teacher's decision: the teacher's own phone writes it and sends it in parts into the closed storage of
-- video-storage.sql. Only people of the circle open it. It lives 30 days after the lesson and then goes by itself (Ильгиз, 02.01.2027).
-- Who leads: the teachers of the circle and its owner (_st_lead in study.sql). Open circles too: nobody speaks without the teacher.

create table if not exists public.st_lessons (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.circles(code) on delete cascade,
  teacher uuid not null references public.users(uid) on delete cascade,
  title text not null default '' check (length(title) <= 120),
  created timestamptz not null default now(), ended timestamptz,
  rev int not null default 1,                                    -- grows with every change of who is here and who may speak
  chan text not null default encode(extensions.gen_random_bytes(18), 'hex'), -- secret name of the lesson's live channel
  key jsonb,                                                     -- the teacher's public key: pages and strokes that come over the channel are signed
  stage jsonb not null default '{}'::jsonb, stage_n bigint not null default 0, -- the page of the Quran, the board; number of the last change
  quiz jsonb, quiz_n int not null default 0,                     -- {q, o:[…], ok, open}
  call_people boolean not null default false, chat boolean not null default true, -- chat: «Чат во время урока»
   pushed boolean not null default false, msg bigint,
  tidied timestamptz not null default now(), seen timestamptz not null default now() -- seen: when the teacher was last here
);
create unique index if not exists st_lessons_live on public.st_lessons (code) where ended is null;
create index if not exists st_lessons_code on public.st_lessons (code, created desc);
create table if not exists public.st_less_seats (
  lesson uuid not null references public.st_lessons(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  dev text not null, joined timestamptz not null default now(), beat timestamptz not null default now(), gone timestamptz,
  secs int not null default 0,                                   -- time in the entries before this one
  floor boolean not null default false, spoke boolean not null default false, hand timestamptz,
  sess text,                                                     -- his session at Cloudflare; told to nobody
  mic int not null default 0, scr int not null default 0, muted boolean not null default false, -- what he sends now: the number of the track, 0 is nothing
  draw boolean not null default false,                            -- the teacher let him draw on the board
  primary key (lesson, uid)
);
create index if not exists st_less_seats_uid on public.st_less_seats (uid) where gone is null;
create table if not exists public.st_less_votes (
  lesson uuid not null references public.st_lessons(id) on delete cascade, n int not null,
  uid uuid not null references public.users(uid) on delete cascade, a int not null, primary key (lesson, n, uid)
);
-- The recording: one per lesson. Parts are files of 5 MB at most in the storage, the board and the pages are data (st_less_log).
create table if not exists public.st_less_recs (
  lesson uuid primary key references public.st_lessons(id) on delete cascade,
  live boolean not null default true, voices boolean not null default false, shown boolean not null default false,
  started timestamptz not null default now(), till timestamptz not null default now() + interval '30 days', warned boolean not null default false
);
create table if not exists public.st_less_parts (
  lesson uuid not null references public.st_less_recs(lesson) on delete cascade, seg int not null, i int not null,
  kind text not null check (kind in ('a', 'v')), mime text not null, at_ms int not null, ms int not null, size int not null, path text not null, primary key (lesson, seg, i)
);
create table if not exists public.st_less_log (
  lesson uuid not null references public.st_less_recs(lesson) on delete cascade, n int not null, ops jsonb not null, primary key (lesson, n)
);
create table if not exists public.st_less_seen (
  lesson uuid not null references public.st_less_recs(lesson) on delete cascade, uid uuid not null references public.users(uid) on delete cascade, at timestamptz not null default now(), primary key (lesson, uid)
);
alter table public.st_less_recs enable row level security;
alter table public.st_less_parts enable row level security;
alter table public.st_less_log enable row level security;
alter table public.st_less_seen enable row level security;
revoke all on public.st_less_recs, public.st_less_parts, public.st_less_log, public.st_less_seen from anon, authenticated;
drop trigger if exists lm_media_gone on public.st_less_parts;
create trigger lm_media_gone after delete on public.st_less_parts for each row execute function public._lm_media_gone();
update storage.buckets set allowed_mime_types = array['video/mp4', 'video/webm', 'video/quicktime', 'audio/mp4', 'audio/webm'] where id = 'media';
alter table public.st_lessons enable row level security;
alter table public.st_less_seats enable row level security;
alter table public.st_less_votes enable row level security;
revoke all on public.st_lessons, public.st_less_seats, public.st_less_votes from anon, authenticated;
alter table public.st_qs add column if not exists lesson uuid references public.st_lessons(id) on delete set null; -- asked during this lesson

-- 'lead': may start and teach; 'ok': may come in; 'closed'
create or replace function public._lm_less_may(p_uid uuid, p_code text) returns text
language sql stable security definer set search_path = public as $$
  select case when not exists (select 1 from members where code = p_code and uid = p_uid and kind = 'study')
      or exists (select 1 from dms where code = p_code) then 'closed'
    when _st_lead(p_uid, p_code) then 'lead' else 'ok' end;
$$;

-- «Look now» over the lesson's channel. p_to: only this person has to hurry, the others find out with their next look.
create or replace function public._lm_less_bell(p_lesson uuid, p_to uuid default null) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  perform realtime.send(jsonb_build_object('r', l.rev, 'u', p_to), 'less', 'lml-' || l.chan, false) from st_lessons l where l.id = p_lesson;
exception when others then null;
end $$;
create or replace function public._lm_less_bump(p_lesson uuid, p_bell boolean default false, p_to uuid default null) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update st_lessons set rev = rev + 1 where id = p_lesson;
  if p_bell then perform _lm_less_bell(p_lesson, p_to); end if;
end $$;

-- The open apps of the circle look at once (the card in the chat); a big circle finds out by asking.
create or replace function public._lm_less_ring(p_lesson uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare c text; u uuid;
begin
  select code into c from st_lessons where id = p_lesson;
  if (select count(*) from members where code = c) <= 50 then
    for u in select uid from members where code = c loop perform _lm_call_bell(u, p_lesson); end loop;
  end if;
end $$;

-- Ends it and leaves one line in the chat.
create or replace function public._lm_less_end(p_lesson uuid, p_at timestamptz default now()) returns void
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons; m bigint; prev bigint; x uuid;
begin
  update st_lessons set ended = greatest(created, p_at), rev = rev + 1 where id = p_lesson and ended is null returning * into l;
  if l.id is null then return; end if;
  update st_less_recs set live = false, till = l.ended + interval '30 days' where lesson = l.id;
  update st_less_seats set gone = least(greatest(beat, joined), l.ended) where lesson = l.id and gone is null;
  if exists (select 1 from members where code = l.code and uid = l.teacher) then
    select coalesce(max(id), 0) into prev from chat_msgs where code = l.code;
    insert into chat_msgs(code, uid, kind, body, ref) values (l.code, l.teacher, 'event', left('🎓 Урок' || case when l.title <> '' then ': ' || l.title else '' end, 300),
      jsonb_build_object('t', 'lesson', 'l', l.id, 's', extract(epoch from l.ended - l.created)::int, 'n', (select count(*) from st_less_seats where lesson = l.id and uid <> l.teacher)))
      returning id into m;
    update st_lessons set msg = m where id = l.id;
    for x in select uid from members where code = l.code loop -- not news for whoever had read everything
      if not exists (select 1 from chat_msgs q where q.code = l.code and q.id <= prev and q.uid <> x and not q.deleted
          and q.id > coalesce((select last_id from chat_seen where code = l.code and uid = x), 0)) then
        insert into chat_seen(code, uid, last_id) values (l.code, x, m) on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
      end if;
    end loop;
  end if;
  perform _lm_less_bell(l.id);
  perform _lm_less_ring(l.id);
end $$;

-- Puts away phones that went silent and people who are not in the circle any more; without its teacher for 5 minutes the lesson ends.
-- Everybody looks every few seconds, so the work is done at most once in 4 seconds.
create or replace function public._lm_less_tidy(p_lesson uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons; n int;
begin
  select * into l from st_lessons where id = p_lesson;
  if l.id is null or l.ended is not null then return false; end if;
  if l.tidied > now() - interval '4 seconds' then return true; end if;
  update st_lessons set tidied = now(), seen = greatest(seen, coalesce((select beat from st_less_seats where lesson = l.id and uid = l.teacher and gone is null), seen))
    where id = l.id and tidied = l.tidied returning * into l;
  if l.id is null then return true; end if; -- somebody else is doing it
  update st_less_seats s set gone = case when s.beat < now() - interval '35 seconds' then s.beat else now() end, floor = false, hand = null, mic = 0, scr = 0, draw = false, sess = null
    where s.lesson = l.id and s.gone is null and (s.beat < now() - interval '35 seconds' or not exists (select 1 from members where code = l.code and uid = s.uid));
  get diagnostics n = row_count;
  if n > 0 then perform _lm_less_bump(l.id); end if;
  if l.seen < now() - interval '5 minutes' then perform _lm_less_end(l.id, l.seen); return false; end if;
  return true;
end $$;

create or replace function public._lm_less_member_gone() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare i uuid;
begin
  begin
    for i in update st_less_seats s set gone = now(), floor = false, hand = null, mic = 0, scr = 0, draw = false, sess = null from st_lessons l
        where l.id = s.lesson and l.code = old.code and l.ended is null and s.uid = old.uid and s.gone is null returning s.lesson loop
      perform _lm_less_bump(i, true);
    end loop;
  exception when others then null; -- never in the way of leaving a circle
  end;
  return old;
end $$;
drop trigger if exists lm_less_member_gone on public.members;
create trigger lm_less_member_gone after delete on public.members for each row execute function public._lm_less_member_gone();

-- Short on purpose: 50 phones ask for it. Names and faces come once (lm_less_faces).
create or replace function public._lm_less_json(p_lesson uuid, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', l.id, 'code', l.code, 'title', l.title, 'teacher', l.teacher, 'rev', l.rev, 'chan', l.chan, 'key', l.key,
    'sec', extract(epoch from coalesce(l.ended, now()) - l.created)::int,
    'quiz', case when l.quiz is null then null else (l.quiz - 'ok') || jsonb_build_object('n', l.quiz_n,
      'mine', (select a from st_less_votes where lesson = l.id and n = l.quiz_n and uid = p_uid),
      'ok', case when l.teacher = p_uid or not (l.quiz->>'open')::boolean then l.quiz->'ok' end,
      'all', case when l.teacher = p_uid or not (l.quiz->>'open')::boolean then
        (select jsonb_agg((select count(*) from st_less_votes where lesson = l.id and n = l.quiz_n and a = i) order by i) from generate_series(0, jsonb_array_length(l.quiz->'o') - 1) i) end,
      'who', case when l.teacher = p_uid then (select jsonb_object_agg(uid, a) from st_less_votes where lesson = l.id and n = l.quiz_n) end) end,
    'qs', (select count(*) from st_qs where lesson = l.id and ans_at is null), 'chat', l.chat, 'rec', coalesce((select case when not live then 0 when voices then 2 else 1 end from st_less_recs where lesson = l.id), 0), 'all', (select count(*) from members where code = l.code),
    'seats', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('u', s.uid, 'f', nullif(s.floor, false), 'h', extract(epoch from s.hand)::bigint,
        'm', nullif(s.mic, 0), 'q', nullif(s.muted, false), 's', nullif(s.scr, 0), 'd', nullif(s.draw, false))) order by s.joined) from st_less_seats s where s.lesson = l.id and s.gone is null), '[]'::jsonb))
  from st_lessons l where l.id = p_lesson;
$$;

-- For the circle's screen: may I teach, is there a lesson now.
create or replace function public.lm_less_look(p_uid uuid, p_token text, p_code text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m text; l st_lessons;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  m := _lm_less_may(p_uid, p_code);
  if m = 'closed' then return json_build_object('may', m); end if;
  select * into l from st_lessons where code = p_code and ended is null;
  if l.id is not null and not _lm_less_tidy(l.id) then l := null; end if;
  return json_build_object('may', m, 'lesson', case when l.id is null then null else json_build_object('id', l.id, 'title', l.title, 'teacher', l.teacher, 'at', l.created,
    'sec', extract(epoch from now() - l.created)::int, 'name', (select name from users where uid = l.teacher),
    'n', (select count(*) from st_less_seats where lesson = l.id and gone is null)) end);
end $$;

-- Comes in. p_new {title, push, key}: starts the lesson. {lesson, stage, stage_n} or {error}
create or replace function public.lm_less_enter(p_uid uuid, p_token text, p_code text, p_dev text, p_new jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m text; l st_lessons; started boolean := false; i uuid;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if length(coalesce(p_dev, '')) not between 8 and 40 then return json_build_object('error', 'closed'); end if;
  m := _lm_less_may(p_uid, p_code);
  if m = 'closed' then return json_build_object('error', m); end if;
  perform pg_advisory_xact_lock(hashtextextended('lmless' || p_code, 0));
  select id into i from st_lessons where code = p_code and ended is null;
  if i is not null then perform _lm_less_tidy(i); end if;
  select * into l from st_lessons where code = p_code and ended is null;
  if l.id is null then
    if p_new is null then return json_build_object('error', 'over'); end if;
    if m <> 'lead' then return json_build_object('error', 'lead'); end if;
    if (select count(*) from st_lessons where code = p_code and created > now() - interval '1 hour') >= 12 then return json_build_object('error', 'slow'); end if;
    insert into st_lessons(code, teacher, title, call_people, chat) values (p_code, p_uid, left(btrim(coalesce(p_new->>'title', '')), 120), coalesce((p_new->>'push')::boolean, false), coalesce((p_new->>'chat')::boolean, true)) returning * into l;
    started := true;
  end if;
  if l.teacher = p_uid and length(coalesce(p_new->'key', 'null'::jsonb)::text) between 20 and 600 then update st_lessons set key = p_new->'key', seen = now() where id = l.id; end if;
  if l.teacher <> p_uid and (select count(*) from st_less_seats where lesson = l.id and gone is null and uid not in (p_uid, l.teacher)) >= 50 then return json_build_object('error', 'full'); end if;
  insert into st_less_seats(lesson, uid, dev) values (l.id, p_uid, p_dev)
  on conflict (lesson, uid) do update set secs = st_less_seats.secs + extract(epoch from coalesce(st_less_seats.gone, now()) - st_less_seats.joined)::int,
    dev = excluded.dev, joined = now(), beat = now(), gone = null, floor = false, hand = null, mic = 0, muted = false, scr = 0, draw = false, sess = null;
  -- one person is in one place
  for i in update st_less_seats set gone = now(), mic = 0, scr = 0, draw = false, floor = false, hand = null, sess = null where uid = p_uid and lesson <> l.id and gone is null returning lesson loop perform _lm_less_bump(i); end loop;
  for i in update room_seats set gone = now() where uid = p_uid and gone is null returning room loop perform _lm_room_tidy(i); end loop;
  perform _lm_less_bump(l.id, l.teacher = p_uid);
  if started then perform _lm_less_ring(l.id); end if;
  select * into l from st_lessons where id = l.id;
  return json_build_object('lesson', _lm_less_json(l.id, p_uid), 'stage', l.stage, 'stage_n', l.stage_n, 'started', started);
end $$;

-- From inside, every few seconds. Nothing new: {rev}. 'out': this phone is not inside any more, and why.
-- p_stage: the number of the last page or stroke this phone has; the server sends the whole board only if it knows more.
create or replace function public.lm_less_poll(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_rev int, p_stage bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons; s st_less_seats; r json;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  select * into l from st_lessons where id = p_lesson;
  if l.id is null or not exists (select 1 from members where code = l.code and uid = p_uid) then return json_build_object('out', 'kicked'); end if;
  if l.ended is not null then return json_build_object('out', 'over'); end if;
  select * into s from st_less_seats where lesson = l.id and uid = p_uid;
  if s.uid is null or s.dev <> p_dev then return json_build_object('out', 'other'); end if;
  if s.gone is not null then return json_build_object('out', 'gone'); end if;
  update st_less_seats set beat = now() where lesson = l.id and uid = p_uid;
  if not _lm_less_tidy(l.id) then return json_build_object('out', 'over'); end if;
  select * into l from st_lessons where id = p_lesson;
  return json_build_object('rev', l.rev, 'lesson', case when l.rev is distinct from p_rev then _lm_less_json(l.id, p_uid) end,
    'stage_n', l.stage_n, 'stage', case when l.stage_n > coalesce(p_stage, -1) then l.stage end);
end $$;

-- Names and faces of people in this lesson.
create or replace function public.lm_less_faces(p_uid uuid, p_token text, p_lesson uuid, p_uids jsonb) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not exists (select 1 from st_less_seats where lesson = p_lesson and uid = p_uid) then return null; end if;
  return coalesce((select json_agg(json_build_object('uid', u.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end))
    from st_less_seats s join users u on u.uid = s.uid where s.lesson = p_lesson and p_uids ? s.uid::text), '[]'::json);
end $$;

create or replace function public._lm_less_in(p_uid uuid, p_token text, p_lesson uuid, p_dev text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce(_lm_ok(p_uid, p_token), false) and exists (select 1 from st_less_seats s join st_lessons l on l.id = s.lesson
    where s.lesson = p_lesson and s.uid = p_uid and s.dev = p_dev and s.gone is null and l.ended is null);
end $$;
create or replace function public._lm_less_teach(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce(_lm_ok(p_uid, p_token), false) and exists (select 1 from st_lessons where id = p_lesson and teacher = p_uid and ended is null);
end $$;

-- «Поднять руку».
create or replace function public.lm_less_hand(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t uuid;
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return false; end if;
  select teacher into t from st_lessons where id = p_lesson;
  update st_less_seats set hand = case when p_on then coalesce(hand, clock_timestamp()) end where lesson = p_lesson and uid = p_uid and (hand is not null) is distinct from p_on;
  if found then perform _lm_less_bump(p_lesson, true, t); end if;
  return true;
end $$;

-- The teacher gives the floor or takes it back; nobody named: «Выключить всех». At most 5 speak at once. 'ok' | 'many' | 'no'
create or replace function public.lm_less_floor(p_uid uuid, p_token text, p_lesson uuid, p_to uuid, p_on boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) or p_to = p_uid or (p_to is null and p_on) then return 'no'; end if;
  perform 1 from st_lessons where id = p_lesson for update;
  if p_on and (select count(*) from st_less_seats where lesson = p_lesson and gone is null and floor and uid <> p_to) >= 5 then return 'many'; end if;
  update st_less_seats set floor = p_on, hand = null, draw = draw and p_on, mic = case when p_on then mic else 0 end, spoke = spoke or p_on where lesson = p_lesson and gone is null and uid <> p_uid and (uid = p_to or (p_to is null and floor));
  if found then perform _lm_less_bump(p_lesson, true); end if;
  return 'ok';
end $$;

-- Without sound or with it, without connecting anew; also «Отказаться» from the floor (p_floor false).
create or replace function public.lm_less_mute(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_muted boolean, p_floor boolean default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return false; end if;
  update st_less_seats set muted = coalesce(p_muted, muted), floor = floor and coalesce(p_floor, true), draw = draw and coalesce(p_floor, true), mic = case when p_floor is false then 0 else mic end where lesson = p_lesson and uid = p_uid;
  perform _lm_less_bump(p_lesson, p_floor is false);
  return true;
end $$;

-- The page of the Quran or the board: kept for those who come later. The others have it already from the live channel.
create or replace function public.lm_less_stage(p_uid uuid, p_token text, p_lesson uuid, p_n bigint, p_stage jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) or p_stage is null or length(p_stage::text) > 400000 then return false; end if;
  update st_lessons set stage = p_stage, stage_n = p_n where id = p_lesson and p_n > stage_n;
  return true;
end $$;

-- «Дать рисовать», to one of those who have the floor.
create or replace function public.lm_less_draw(p_uid uuid, p_token text, p_lesson uuid, p_to uuid, p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) then return false; end if;
  update st_less_seats set draw = p_on and uid = p_to where lesson = p_lesson and gone is null and (draw or uid = p_to) and (floor or not p_on);
  if found then perform _lm_less_bump(p_lesson, true); end if;
  return true;
end $$;
-- His stroke goes to the teacher's own secret bell, so nobody can draw in somebody's name; the teacher's phone puts it on the board for all.
create or replace function public.lm_less_ink(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_ink jsonb) returns boolean
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) or length(p_ink::text) > 20000 or not exists (select 1 from st_less_seats where lesson = p_lesson and uid = p_uid and draw) then return false; end if;
  perform realtime.send(jsonb_build_object('l', p_lesson, 'u', p_uid, 'i', p_ink), 'ink', 'lmc-' || (_lm_call_pref((select teacher from st_lessons where id = p_lesson))).bell, false);
  return true;
end $$;

-- ---------- questions: the same questions as in «Учёба», so an unanswered one stays there after the lesson ----------
create or replace function public.lm_less_ask(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_body text, p_anon boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons; b text := btrim(coalesce(p_body, ''));
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return 'no'; end if;
  if length(b) not between 1 and 400 then return 'no'; end if;
  if (select count(*) from st_qs where lesson = p_lesson and uid = p_uid and created > now() - interval '10 minutes') >= 8 then return 'slow'; end if;
  select * into l from st_lessons where id = p_lesson;
  insert into st_qs(code, uid, anon, body, lesson) values (l.code, p_uid, coalesce(p_anon, false), b, l.id);
  perform _lm_less_bump(l.id, true, l.teacher);
  return 'ok';
end $$;
create or replace function public.lm_less_qs(p_uid uuid, p_token text, p_lesson uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not exists (select 1 from st_less_seats where lesson = p_lesson and uid = p_uid) then return null; end if;
  return coalesce((select json_agg(json_build_object('id', q.id, 'uid', case when q.anon and q.uid <> p_uid then null else q.uid end, 'anon', q.anon, 'mine', q.uid = p_uid, 'body', q.body,
      'too', jsonb_array_length(q.too), 'too_me', q.too ? p_uid::text, 'done', q.ans_at is not null, 'name', case when q.anon then null else (select name from users where uid = q.uid) end)
      order by (q.ans_at is not null), jsonb_array_length(q.too) desc, q.id) from st_qs q where q.lesson = p_lesson), '[]'::json);
end $$;
-- «У меня тоже» (from a student) or «Отвечено» (from the teacher).
create or replace function public.lm_less_q(p_uid uuid, p_token text, p_lesson uuid, p_id bigint, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t uuid;
begin
  if p_act = 'done' then
    if not _lm_less_teach(p_uid, p_token, p_lesson) then return false; end if;
    update st_qs set answer = case when answer = '' then 'Ответили на уроке' else answer end, ans_by = p_uid, ans_at = now() where id = p_id and lesson = p_lesson and ans_at is null;
  elsif p_act = 'too' then
    if not coalesce(_lm_ok(p_uid, p_token), false) or not exists (select 1 from st_less_seats where lesson = p_lesson and uid = p_uid and gone is null) then return false; end if;
    update st_qs set too = case when too ? p_uid::text then too - p_uid::text else too || to_jsonb(p_uid::text) end where id = p_id and lesson = p_lesson and uid is distinct from p_uid;
  else return false; end if;
  if not found then return false; end if;
  select teacher into t from st_lessons where id = p_lesson;
  perform _lm_less_bump(p_lesson, true, t);
  return true;
end $$;

-- ---------- the quick question ----------
-- p {q, o, ok}: asks; {"open": false}: shows the answers; null: puts it away.
create or replace function public.lm_less_quiz(p_uid uuid, p_token text, p_lesson uuid, p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) then return false; end if;
  if p is null then update st_lessons set quiz = null where id = p_lesson;
  elsif p ? 'open' then update st_lessons set quiz = quiz || '{"open": false}' where id = p_lesson and quiz is not null;
  else
    if length(btrim(coalesce(p->>'q', ''))) not between 1 and 200 or jsonb_typeof(p->'o') is distinct from 'array' or jsonb_array_length(p->'o') not between 2 and 5
      or exists (select 1 from jsonb_array_elements_text(p->'o') x where length(btrim(x)) not between 1 and 100)
      or coalesce((p->>'ok')::int, 0) not between 0 and jsonb_array_length(p->'o') - 1 then return false; end if;
    update st_lessons set quiz = jsonb_build_object('q', btrim(p->>'q'), 'o', p->'o', 'ok', p->'ok', 'open', true), quiz_n = quiz_n + 1 where id = p_lesson;
  end if;
  perform _lm_less_bump(p_lesson, true);
  return true;
end $$;
create or replace function public.lm_less_vote(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_n int, p_a int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons;
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return false; end if;
  select * into l from st_lessons where id = p_lesson;
  if l.quiz is null or l.quiz_n <> p_n or not (l.quiz->>'open')::boolean or l.teacher = p_uid or p_a is null or p_a not between 0 and jsonb_array_length(l.quiz->'o') - 1 then return false; end if;
  insert into st_less_votes(lesson, n, uid, a) values (l.id, p_n, p_uid, p_a) on conflict (lesson, n, uid) do update set a = excluded.a;
  perform _lm_less_bump(l.id, true, l.teacher);
  return true;
end $$;

-- ---------- the way out ----------
create or replace function public.lm_less_leave(p_uid uuid, p_token text, p_lesson uuid, p_dev text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return false; end if;
  update st_less_seats set gone = now(), floor = false, hand = null, mic = 0, scr = 0, draw = false, sess = null where lesson = p_lesson and uid = p_uid and dev = p_dev and gone is null;
  if not found then return false; end if;
  perform _lm_less_bump(p_lesson, exists (select 1 from st_lessons where id = p_lesson and teacher = p_uid));
  return true;
end $$;
create or replace function public.lm_less_end(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) then return false; end if;
  perform _lm_less_end(p_lesson);
  return true;
end $$;
-- «Кто был», for those who lead the circle.
create or replace function public.lm_less_report(p_uid uuid, p_token text, p_lesson uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare l st_lessons;
begin
  select * into l from st_lessons where id = p_lesson;
  if not coalesce(_lm_ok(p_uid, p_token), false) or l.id is null or _lm_less_may(p_uid, l.code) <> 'lead' then return null; end if;
  return json_build_object('id', l.id, 'code', l.code, 'title', l.title, 'day', l.created, 'sec', extract(epoch from coalesce(l.ended, now()) - l.created)::int,
    'qs', (select count(*) from st_qs where lesson = l.id and ans_at is null),
    'who', coalesce((select json_agg(json_build_object('uid', m.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end,
        'sec', case when s.uid is null then 0 else s.secs + extract(epoch from coalesce(s.gone, now()) - s.joined)::int end, 'spoke', coalesce(s.spoke, false)) order by (s.uid is null), u.name)
      from members m join users u on u.uid = m.uid left join st_less_seats s on s.lesson = l.id and s.uid = m.uid where m.code = l.code and m.uid <> l.teacher), '[]'::json));
end $$;

-- ---------- for api/_lesson.js, with the person's own token ----------
-- What this phone may send and where the others' voices are: {sess, mic, scr, list: [{u, k, s, d}]}. p_sess: remember my session.
create or replace function public.lm_less_gate(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_sess text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare t boolean;
begin
  if p_uid is null or not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return null; end if;
  if p_sess is not null then update st_less_seats set sess = left(p_sess, 100), mic = 0, scr = 0 where lesson = p_lesson and uid = p_uid; end if;
  t := exists (select 1 from st_lessons where id = p_lesson and teacher = p_uid);
  return (select json_build_object('sess', s.sess, 'mic', t or s.floor, 'scr', t, 'list', coalesce((select json_agg(json_build_object('u', o.uid, 's', o.sess, 'mic', o.mic, 'scr', o.scr))
      from st_less_seats o where o.lesson = p_lesson and o.gone is null and o.sess is not null and o.uid <> p_uid and (o.mic > 0 or o.scr > 0)), '[]'::json))
    from st_less_seats s where s.lesson = p_lesson and s.uid = p_uid);
end $$;
-- This phone sends a voice or a screen now: the number of its track (0: stopped). The others may take it.
create or replace function public.lm_less_pub(p_uid uuid, p_token text, p_lesson uuid, p_dev text, p_mic int default null, p_scr int default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t boolean;
begin
  if not _lm_less_in(p_uid, p_token, p_lesson, p_dev) then return false; end if;
  t := exists (select 1 from st_lessons where id = p_lesson and teacher = p_uid);
  update st_less_seats set mic = case when t or floor then coalesce(p_mic, mic) else 0 end, scr = case when t then coalesce(p_scr, scr) else 0 end where lesson = p_lesson and uid = p_uid and sess is not null;
  if not found then return false; end if;
  perform _lm_less_bump(p_lesson, true);
  return true;
end $$;

-- ---------- the recording ----------
-- «Записывать» and «Остановить запись». p_voices: also those who have the floor; everybody is told which it is.
create or replace function public.lm_less_rec(p_uid uuid, p_token text, p_lesson uuid, p_on boolean, p_voices boolean default false) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_teach(p_uid, p_token, p_lesson) then return false; end if;
  if p_on then insert into st_less_recs(lesson, voices) values (p_lesson, coalesce(p_voices, false)) on conflict (lesson) do update set live = true, voices = excluded.voices;
  else update st_less_recs set live = false where lesson = p_lesson; end if;
  perform _lm_less_bump(p_lesson, true);
  return true;
end $$;
create or replace function public._lm_less_mine(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce(_lm_ok(p_uid, p_token), false) and exists (select 1 from st_lessons l join st_less_recs r on r.lesson = l.id where l.id = p_lesson and l.teacher = p_uid);
end $$;
-- A place for the next part {seg, i, kind, mime, at, ms, size}: {r: 'ok', path} | {r: 'no' | 'size' | 'many'}. The last parts may come up to 2 hours after the lesson.
create or replace function public.lm_less_part(p_uid uuid, p_token text, p_lesson uuid, p jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare pt text; m text := p->>'mime'; z int := (p->>'size')::int; was text;
begin
  if not _lm_less_mine(p_uid, p_token, p_lesson) or exists (select 1 from st_lessons where id = p_lesson and ended < now() - interval '2 hours') then return json_build_object('r', 'no'); end if;
  if coalesce(m, '') !~ '^(audio|video)/(mp4|webm)$' or (p->>'kind') is distinct from (case when m like 'audio/%' then 'a' else 'v' end) then return json_build_object('r', 'no'); end if;
  if z is null or z not between 1 and 5242880 then return json_build_object('r', 'size'); end if;
  select path into was from st_less_parts where lesson = p_lesson and seg = (p->>'seg')::int and i = (p->>'i')::int;
  if was is not null then return json_build_object('r', 'ok', 'path', was); end if; -- the answer was lost on the way: the same place again
  if (select coalesce(sum(size), 0) + z > 2000000000 or count(*) >= 3000 from st_less_parts where lesson = p_lesson) then return json_build_object('r', 'many'); end if;
  pt := replace(gen_random_uuid()::text, '-', '') || case when m like '%/mp4' then '.mp4' else '.webm' end;
  insert into media(path, uid, mime, size) values (pt, '00000000-0000-0000-0000-000000000000', m, z); -- nobody's: a lesson does not eat the teacher's own daily limit of videos
  insert into st_less_parts(lesson, seg, i, kind, mime, at_ms, ms, size, path)
    values (p_lesson, (p->>'seg')::int, (p->>'i')::int, p->>'kind', m, greatest(0, (p->>'at')::int), greatest(0, (p->>'ms')::int), z, pt);
  return json_build_object('r', 'ok', 'path', pt);
end $$;
-- What happened with the page and the board, for the recording.
create or replace function public.lm_less_log(p_uid uuid, p_token text, p_lesson uuid, p_n int, p_ops jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_mine(p_uid, p_token, p_lesson) or p_n not between 0 and 5000 or jsonb_typeof(p_ops) is distinct from 'array' or length(p_ops::text) > 400000 then return false; end if;
  insert into st_less_log(lesson, n, ops) values (p_lesson, p_n, p_ops) on conflict (lesson, n) do nothing;
  return true;
end $$;
-- Parts that really arrived become part of the recording; the others stay «open» and go within a day.
create or replace function public._lm_less_settle(p_lesson uuid) returns void
language sql volatile security definer set search_path = public as $$
  update media m set state = 'used' from st_less_parts p where p.lesson = p_lesson and m.path = p.path and m.state = 'open' and exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p.path);
$$;
-- «Отправить запись в круг»: a line in the chat. The pushes are sent by api/_lesson.js.
create or replace function public.lm_less_rec_show(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons;
begin
  if not _lm_less_mine(p_uid, p_token, p_lesson) then return false; end if;
  perform _lm_less_settle(p_lesson);
  if not exists (select 1 from st_less_parts p join media m on m.path = p.path where p.lesson = p_lesson and m.state = 'used') then return false; end if;
  select * into l from st_lessons where id = p_lesson;
  update st_less_recs set shown = true, live = false where lesson = p_lesson and not shown;
  if found and exists (select 1 from members where code = l.code and uid = l.teacher) then
    insert into chat_msgs(code, uid, kind, body, ref) values (l.code, l.teacher, 'event', left('🎧 Запись урока' || case when l.title <> '' then ': ' || l.title else '' end, 300), jsonb_build_object('t', 'lrec', 'l', l.id));
  end if;
  return true;
end $$;
-- «Удалить запись».
create or replace function public.lm_less_rec_drop(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_less_mine(p_uid, p_token, p_lesson) then return false; end if;
  delete from st_less_recs where lesson = p_lesson;
  perform _lm_less_bump(p_lesson, true);
  return true;
end $$;
-- Opens it: for the circle once it is shown, for the teacher at once. {…, parts: [{seg, kind, mime, at, ms, path, size}]}
create or replace function public.lm_less_rec_get(p_uid uuid, p_token text, p_lesson uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons; r st_less_recs;
begin
  select * into l from st_lessons where id = p_lesson; select * into r from st_less_recs where lesson = p_lesson;
  if not coalesce(_lm_ok(p_uid, p_token), false) or r.lesson is null or r.till < now() or _lm_less_may(p_uid, l.code) = 'closed' or not (r.shown or l.teacher = p_uid) then return null; end if;
  perform _lm_less_settle(p_lesson);
  return json_build_object('id', l.id, 'code', l.code, 'title', l.title, 'day', l.created, 'till', r.till, 'shown', r.shown, 'mine', l.teacher = p_uid, 'name', (select name from users where uid = l.teacher),
    'parts', coalesce((select json_agg(json_build_object('seg', p.seg, 'kind', p.kind, 'mime', p.mime, 'at', p.at_ms, 'ms', p.ms, 'path', p.path, 'size', p.size) order by p.seg, p.i)
      from st_less_parts p join media m on m.path = p.path where p.lesson = l.id and m.state = 'used'), '[]'::json),
    'log', coalesce((select json_agg(g.ops order by g.n) from st_less_log g where g.lesson = l.id), '[]'::json));
end $$;
create or replace function public.lm_less_rec_seen(p_uid uuid, p_token text, p_lesson uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) or not exists (select 1 from st_less_recs r join st_lessons l on l.id = r.lesson join members m on m.code = l.code and m.uid = p_uid where r.lesson = p_lesson) then return false; end if;
  insert into st_less_seen(lesson, uid) values (p_lesson, p_uid) on conflict do nothing;
  return true;
end $$;
-- The lessons of the last 30 days for «Занятия»: was I there, is there a recording and until when.
create or replace function public.lm_less_list(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) or _lm_less_may(p_uid, p_code) = 'closed' then return null; end if;
  return coalesce((select json_agg(x) from (select json_build_object('id', l.id, 'title', l.title, 'day', l.created, 'sec', extract(epoch from l.ended - l.created)::int, 'name', (select name from users where uid = l.teacher), 'mine', l.teacher = p_uid,
      'was', exists (select 1 from st_less_seats where lesson = l.id and uid = p_uid and secs + extract(epoch from coalesce(gone, l.ended) - joined) > least(60, extract(epoch from l.ended - l.created) / 3)),
      'n', (select count(*) from st_less_seats where lesson = l.id and uid <> l.teacher),
      'rec', case when r.lesson is null or r.till < now() or not (r.shown or l.teacher = p_uid) then null else json_build_object('till', r.till, 'shown', r.shown,
        'ms', (select coalesce(sum(ms), 0) from st_less_parts where lesson = l.id and kind = 'a'), 'size', (select coalesce(sum(size), 0) from st_less_parts where lesson = l.id),
        'seen', exists (select 1 from st_less_seen where lesson = l.id and uid = p_uid), 'seen_n', (select count(*) from st_less_seen where lesson = l.id and uid <> l.teacher)) end) x
    from st_lessons l left join st_less_recs r on r.lesson = l.id where l.code = p_code and l.ended > now() - interval '31 days' and l.ended - l.created > interval '30 seconds' order by l.created desc limit 20) q), '[]'::json);
end $$;

-- ---------- pushes and the minute cron (with the push secret) ----------
create or replace function public.lm_less_push(p_secret text, p_lesson uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare l st_lessons;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  update st_lessons x set pushed = true where x.id = p_lesson and x.ended is null and x.call_people and not x.pushed
    and not exists (select 1 from st_lessons o where o.code = x.code and o.id <> x.id and o.pushed and o.created > now() - interval '10 minutes') returning * into l;
  if l.id is null then return null; end if;
  return json_build_object('code', l.code, 'topic', l.title, 'from', (select name from users where uid = l.teacher),
    'subs', coalesce((select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'title', m.title))
      from members m join push_subs s on s.uid = m.uid
      where m.code = l.code and m.uid <> l.teacher and coalesce((s.prefs->>'chat')::boolean, true)
        and not exists (select 1 from blocks b where b.uid = m.uid and b.other = l.teacher)
        and not exists (select 1 from st_less_seats z where z.lesson = l.id and z.uid = m.uid and z.gone is null)), '[]'::json));
end $$;
create or replace function public.lm_less_sweep(p_secret text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare i uuid; n int := 0;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  delete from st_less_recs where till < now(); -- its files are marked by the trigger and go with the next round of lm_media_dead
  for i in select id from st_lessons where ended is null loop if not _lm_less_tidy(i) then n := n + 1; end if; end loop;
  return n;
end $$;

-- What to send about a recording. 'new': to those who were not at the lesson; 'soon' (p_lesson null, from the cron): 3 days before it goes, to the teacher and to those who have not watched.
create or replace function public.lm_less_rec_push(p_secret text, p_what text, p_lesson uuid default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r st_less_recs; l st_lessons;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  if p_what = 'soon' then
    update st_less_recs set warned = true where lesson = (select x.lesson from st_less_recs x where not x.warned and x.till < now() + interval '3 days' order by x.till limit 1) returning * into r;
  else select * into r from st_less_recs where lesson = p_lesson and shown; end if;
  if r.lesson is null then return null; end if;
  select * into l from st_lessons where id = r.lesson;
  return json_build_object('code', l.code, 'topic', l.title, 'till', r.till, 'teacher', l.teacher, 'subs', coalesce((select json_agg(json_build_object('uid', m.uid, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'title', m.title))
    from members m join push_subs s on s.uid = m.uid where m.code = l.code and coalesce((s.prefs->>'chat')::boolean, true)
      and case when m.uid = l.teacher then p_what = 'soon'
        else r.shown and not exists (select 1 from st_less_seen where lesson = l.id and uid = m.uid) and not exists (select 1 from st_less_seats z where z.lesson = l.id and z.uid = m.uid and z.secs + extract(epoch from coalesce(z.gone, now()) - z.joined) > least(60, extract(epoch from coalesce(l.ended, now()) - l.created) / 3)) end), '[]'::json));
end $$;

-- In a lesson a private call is «занято» too. The same function as in circle-calls.sql, with lessons added.
create or replace function public._lm_room_busy(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_seats s join circle_rooms r on r.id = s.room
      where s.uid = p_uid and s.gone is null and s.beat > now() - interval '35 seconds' and r.ended is null)
    or exists (select 1 from st_less_seats s join st_lessons l on l.id = s.lesson
      where s.uid = p_uid and s.gone is null and s.beat > now() - interval '35 seconds' and l.ended is null);
$$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure g, p.proname n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and (p.proname like '\_lm\_less\_%' or p.proname like 'lm\_less\_%' or p.proname = '_lm_room_busy') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.g);
    if f.n like 'lm\_less\_%' then execute format('grant execute on function %s to anon, authenticated', f.g); end if;
  end loop;
end $$;

select 'lessons ready' as status;
