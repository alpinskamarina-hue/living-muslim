-- Living Muslim: voice conversations in closed circles, up to 6 people at once (24.12.2026).
-- Run after dm-calls.sql, calls-open.sql and open-circles.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- No existing data is changed or deleted. Until it is run, the app shows no phone in circles.
-- It is a room, not a call: somebody starts it, nobody's phone rings, whoever wants comes in. The voice never comes here:
-- every phone inside talks to every other one (WebRTC). The server keeps who is inside, passes the connection details
-- (deleted once read) and leaves one line «Разговор» in the chat when the last person goes.

create table if not exists public.circle_talk (
  code text primary key references public.circles(code) on delete cascade,
  who text not null default 'all' check (who in ('all', 'owner', 'none'))   -- who may start a conversation
);
create table if not exists public.circle_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.circles(code) on delete cascade,
  starter uuid not null references public.users(uid) on delete cascade,
  created timestamptz not null default now(), ended timestamptz,
  call_people boolean not null default false,                                -- «Позвать уведомлением»
  pushed boolean not null default false, msg bigint
);
create unique index if not exists circle_rooms_live on public.circle_rooms (code) where ended is null;
create index if not exists circle_rooms_code on public.circle_rooms (code, created desc);
create sequence if not exists public.room_seat_ord;
create table if not exists public.room_seats (
  room uuid not null references public.circle_rooms(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  dev text not null,                                                         -- one entry of one phone; a new entry gets a new one
  ord bigint not null default nextval('public.room_seat_ord'),               -- who came later introduces himself to the others
  joined timestamptz not null default now(), beat timestamptz not null default now(),
  muted boolean not null default false, gone timestamptz,
  primary key (room, uid)
);
create index if not exists room_seats_uid on public.room_seats (uid) where gone is null;
create table if not exists public.room_sigs (
  id bigserial primary key,
  room uuid not null references public.circle_rooms(id) on delete cascade,
  a uuid not null, a_dev text not null, b uuid not null, b_dev text not null, data jsonb not null
);
create index if not exists room_sigs_to on public.room_sigs (room, b, id);
alter table public.circle_talk enable row level security;
alter table public.circle_rooms enable row level security;
alter table public.room_seats enable row level security;
alter table public.room_sigs enable row level security;
revoke all on public.circle_talk, public.circle_rooms, public.room_seats, public.room_sigs from anon, authenticated;
revoke all on sequence public.room_seat_ord, public.room_sigs_id_seq from anon, authenticated;

-- What this circle allows this person: 'ok', 'owner' (only the owner starts), 'none', 'open' (open circle), 'closed'.
create or replace function public._lm_room_may(p_uid uuid, p_code text) returns text
language plpgsql stable security definer set search_path = public as $$
declare w text;
begin
  if p_code is null or not exists (select 1 from members where code = p_code and uid = p_uid)
    or exists (select 1 from dms where code = p_code) then return 'closed'; end if;
  if exists (select 1 from circle_open where code = p_code) then return 'open'; end if;
  w := coalesce((select who from circle_talk where code = p_code), 'all');
  if w = 'none' then return 'none'; end if;
  if w = 'owner' and not exists (select 1 from circles where code = p_code and owner = p_uid) then return 'owner'; end if;
  return 'ok';
end $$;

-- Is the person in some conversation right now? A private call to them is «занято» then.
create or replace function public._lm_room_busy(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_seats s join circle_rooms r on r.id = s.room
    where s.uid = p_uid and s.gone is null and s.beat > now() - interval '35 seconds' and r.ended is null);
$$;

-- «Look now» for the open apps of the circle. A big circle finds out by asking, so one tap does not send hundreds of signals.
create or replace function public._lm_room_bell(p_room uuid, p_inside boolean default false) returns void
language plpgsql volatile security definer set search_path = public as $$
declare c text; u uuid;
begin
  select code into c from circle_rooms where id = p_room;
  if not p_inside and (select count(*) from members where code = c) <= 40 then
    for u in select uid from members where code = c loop perform _lm_call_bell(u, p_room); end loop;
  else
    for u in select uid from room_seats where room = p_room and gone is null loop perform _lm_call_bell(u, p_room); end loop;
  end if;
end $$;

create or replace function public._lm_room_json(p_room uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'code', r.code, 'starter', r.starter, 'over', r.ended is not null, 'at', r.created,
    'sec', extract(epoch from coalesce(r.ended, now()) - r.created)::int,
    'seats', coalesce((select jsonb_agg(jsonb_build_object('uid', s.uid, 'dev', s.dev, 'ord', s.ord, 'muted', s.muted,
        'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end) order by s.ord)
      from room_seats s join users u on u.uid = s.uid where s.room = r.id and s.gone is null), '[]'::jsonb))
  from circle_rooms r where r.id = p_room;
$$;

-- Puts away the seats of phones that went silent and of people who are no longer in the circle. Ends the conversation when
-- nobody is left (or the circle became open) and leaves one line about it in the chat.
create or replace function public._lm_room_tidy(p_room uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare r circle_rooms; n int; m bigint; prev bigint; l timestamptz; who uuid[]; sec int; x uuid;
begin
  select * into r from circle_rooms where id = p_room for update;
  if r.id is null or r.ended is not null then return false; end if;
  update room_seats s set gone = case when s.beat < now() - interval '35 seconds' then s.beat else now() end
    where s.room = r.id and s.gone is null and (s.beat < now() - interval '35 seconds'
      or not exists (select 1 from members where code = r.code and uid = s.uid) or exists (select 1 from circle_open where code = r.code));
  get diagnostics n = row_count;
  if exists (select 1 from room_seats where room = r.id and gone is null) then
    if n > 0 then perform _lm_room_bell(r.id); end if;
    return true;
  end if;
  select max(gone), array_agg(uid order by joined) into l, who from room_seats where room = r.id;
  l := coalesce(l, now()); sec := greatest(0, extract(epoch from l - r.created)::int);
  update circle_rooms set ended = l where id = r.id;
  delete from room_sigs where room = r.id;
  if exists (select 1 from members where code = r.code and uid = r.starter) then
    select coalesce(max(id), 0) into prev from chat_msgs where code = r.code;
    insert into chat_msgs(code, uid, kind, body, ref) values (r.code, r.starter, 'event', '📞 Разговор', jsonb_build_object('t', 'room', 's', sec, 'o', to_jsonb(who)))
      returning id into m;
    update circle_rooms set msg = m where id = r.id;
    -- the line is not news: whoever had read everything still has everything read, and no notification about it goes out
    for x in select uid from members where code = r.code loop
      if not exists (select 1 from chat_msgs q where q.code = r.code and q.id <= prev and q.uid <> x and not q.deleted
          and q.id > coalesce((select last_id from chat_seen where code = r.code and uid = x), 0)) then
        insert into chat_seen(code, uid, last_id) values (r.code, x, m)
        on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
      end if;
    end loop;
  end if;
  perform _lm_room_bell(r.id);
  return false;
end $$;

-- Removed from the circle or left it: out of the conversation at once.
create or replace function public._lm_room_member_gone() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare i uuid;
begin
  begin
    for i in update room_seats s set gone = now() from circle_rooms r where r.id = s.room and r.code = old.code and r.ended is null and s.uid = old.uid and s.gone is null returning s.room loop
      delete from room_sigs where room = i and old.uid in (a, b);
      perform _lm_room_bell(i);
      perform _lm_call_bell(old.uid, i);
    end loop;
  exception when others then null; -- never in the way of leaving a circle
  end;
  return old;
end $$;
drop trigger if exists lm_room_member_gone on public.members;
create trigger lm_room_member_gone after delete on public.members for each row execute function public._lm_room_member_gone();

-- For the circle's screen: may I start, who may, is somebody talking now.
create or replace function public.lm_room_look(p_uid uuid, p_token text, p_code text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare i uuid; m text;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  m := _lm_room_may(p_uid, p_code);
  if m = 'closed' then return json_build_object('may', m); end if;
  select id into i from circle_rooms where code = p_code and ended is null;
  if i is not null and not _lm_room_tidy(i) then i := null; end if;
  return json_build_object('may', m, 'who', coalesce((select who from circle_talk where code = p_code), 'all'),
    'boss', exists (select 1 from circles where code = p_code and owner = p_uid), 'room', case when i is null then null else _lm_room_json(i) end);
end $$;

create or replace function public.lm_room_set(p_uid uuid, p_token text, p_code text, p_who text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or p_who is null or p_who not in ('all', 'owner', 'none')
    or not exists (select 1 from circles where code = p_code and owner = p_uid) then return false; end if;
  insert into circle_talk(code, who) values (p_code, p_who) on conflict (code) do update set who = excluded.who;
  return true;
end $$;

-- Comes in; p_new: starts the conversation if there is none. One person is in one place: other seats are given up.
create or replace function public.lm_room_enter(p_uid uuid, p_token text, p_code text, p_dev text, p_new boolean, p_push boolean, p_muted boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r circle_rooms; m text; i uuid; started boolean := false;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if length(coalesce(p_dev, '')) not between 8 and 40 then return json_build_object('error', 'closed'); end if;
  m := _lm_room_may(p_uid, p_code);
  if m in ('closed', 'open') then return json_build_object('error', m); end if;
  perform pg_advisory_xact_lock(hashtextextended('lmroom' || p_code, 0));
  select id into i from circle_rooms where code = p_code and ended is null;
  if i is not null then perform _lm_room_tidy(i); end if;
  select * into r from circle_rooms where code = p_code and ended is null;
  if r.id is null then
    if not coalesce(p_new, false) then return json_build_object('error', 'over'); end if;
    if m <> 'ok' then return json_build_object('error', m); end if;
    if (select count(*) from circle_rooms where code = p_code and starter = p_uid and created > now() - interval '1 hour') >= 12 then return json_build_object('error', 'slow'); end if;
    insert into circle_rooms(code, starter, call_people) values (p_code, p_uid, coalesce(p_push, false)) returning * into r;
    started := true;
  end if;
  if (select count(*) from room_seats where room = r.id and gone is null and uid <> p_uid) >= 6 then
    return json_build_object('error', 'full', 'room', _lm_room_json(r.id));
  end if;
  insert into room_seats(room, uid, dev, muted) values (r.id, p_uid, p_dev, coalesce(p_muted, false))
  on conflict (room, uid) do update set dev = excluded.dev, ord = nextval('room_seat_ord'), beat = now(), muted = excluded.muted, gone = null;
  delete from room_sigs where room = r.id and p_uid in (a, b);
  for i in update room_seats set gone = now() where uid = p_uid and room <> r.id and gone is null returning room loop perform _lm_room_tidy(i); end loop;
  perform _lm_room_bell(r.id);
  return json_build_object('room', _lm_room_json(r.id), 'started', started);
end $$;

-- From inside: who is here and what the others' phones sent to mine. 'out': this phone is not inside any more, and why.
-- An empty p_dev: only a look (api/_call.js checks the person this way).
create or replace function public.lm_room_poll(p_uid uuid, p_token text, p_room uuid, p_dev text, p_after bigint, p_muted boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r circle_rooms; s room_seats; q jsonb; ch boolean;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  select * into r from circle_rooms where id = p_room;
  if r.id is null then return null; end if;
  if not exists (select 1 from members where code = r.code and uid = p_uid) then return json_build_object('out', 'kicked'); end if;
  if coalesce(p_dev, '') = '' then return json_build_object('room', _lm_room_json(r.id)); end if;
  if r.ended is not null then return json_build_object('out', 'over'); end if;
  select * into s from room_seats where room = r.id and uid = p_uid;
  if s.uid is null or s.dev <> p_dev then return json_build_object('out', 'other'); end if;
  if s.gone is not null then return json_build_object('out', 'gone'); end if;
  ch := p_muted is not null and p_muted <> s.muted;
  update room_seats set beat = now(), muted = coalesce(p_muted, muted) where room = r.id and uid = p_uid;
  if not _lm_room_tidy(r.id) then return json_build_object('out', 'over'); end if;
  if ch then perform _lm_room_bell(r.id, true); end if;
  delete from room_sigs where room = r.id and b = p_uid and (id <= p_after or b_dev <> p_dev);
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'u', x.a, 'v', x.a_dev, 'd', x.data) order by x.id), '[]') into q
    from room_sigs x where x.room = r.id and x.b = p_uid and x.b_dev = p_dev;
  return json_build_object('room', _lm_room_json(r.id), 'sigs', q);
end $$;

create or replace function public.lm_room_signal(p_uid uuid, p_token text, p_room uuid, p_dev text, p_to uuid, p_to_dev text, p_data jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or p_data is null or length(p_data::text) > 40000 then return false; end if;
  if (select count(*) from room_seats s join circle_rooms r on r.id = s.room where s.room = p_room and r.ended is null and s.gone is null
      and ((s.uid = p_uid and s.dev = p_dev) or (s.uid = p_to and s.dev = p_to_dev))) < 2 then return false; end if;
  if (select count(*) from room_sigs where room = p_room and b = p_to) >= 400 then return false; end if;
  insert into room_sigs(room, a, a_dev, b, b_dev, data) values (p_room, p_uid, p_dev, p_to, p_to_dev, p_data);
  perform _lm_call_bell(p_to, p_room);
  return true;
end $$;

create or replace function public.lm_room_leave(p_uid uuid, p_token text, p_room uuid, p_dev text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update room_seats set gone = now() where room = p_room and uid = p_uid and dev = p_dev and gone is null;
  if not found then return false; end if;
  delete from room_sigs where room = p_room and p_uid in (a, b);
  if _lm_room_tidy(p_room) then perform _lm_room_bell(p_room); end if;
  return true;
end $$;

-- ---------- a private call to somebody who is in a conversation: «занято» ----------
-- The same function as in dm-calls.sql, with _lm_room_busy added.
create or replace function public.lm_call_start(p_uid uuid, p_token text, p_code text, p_dev text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare d dms; o uuid; c dm_calls; w text;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  select * into d from dms where code = p_code and p_uid in (a, b);
  if d.code is null then return json_build_object('error', 'closed'); end if;
  o := case when d.a = p_uid then d.b else d.a end;
  -- one at a time for each of the two, so two calls cannot start in the same moment
  perform pg_advisory_xact_lock(hashtextextended('lmcall' || least(p_uid, o), 0));
  perform pg_advisory_xact_lock(hashtextextended('lmcall' || greatest(p_uid, o), 0));
  w := _lm_call_may(p_uid, o, p_code);
  if w <> 'ok' then return json_build_object('error', w); end if;
  perform _lm_call_sweep(p_uid);
  perform _lm_call_sweep(o);
  -- we are calling each other: this is an answer
  select * into c from dm_calls where status = 'ring' and a = o and b = p_uid limit 1;
  if c.id is not null then return json_build_object('join', true, 'call', _lm_call_json(c, p_uid)); end if;
  for c in select * from dm_calls where status <> 'end' and p_uid in (a, b) loop
    perform _lm_call_finish(c.id, case when c.status = 'talk' then 'done' when c.a = p_uid then 'cancelled' else 'declined' end);
  end loop;
  if (select count(*) from dm_calls where a = p_uid and b = o and answered is null and created > now() - interval '10 minutes') >= 6
    or (select count(*) from dm_calls where a = p_uid and created > now() - interval '1 hour') >= 40 then return json_build_object('error', 'slow'); end if;
  insert into dm_calls(code, a, b, a_dev) values (p_code, p_uid, o, left(coalesce(p_dev, ''), 40)) returning * into c;
  if _lm_room_busy(o) or exists (select 1 from dm_calls where status <> 'end' and id <> c.id and o in (a, b)) then
    perform _lm_call_finish(c.id, 'busy');
    return json_build_object('error', 'busy');
  end if;
  perform _lm_call_bell(o, c.id);
  return json_build_object('call', _lm_call_json(c, p_uid));
end $$;

-- ---------- pushes (api/_call.js, with the push secret) ----------
-- Once per conversation, and not more often than every 10 minutes in one circle.
create or replace function public.lm_room_push(p_secret text, p_room uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r circle_rooms;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  update circle_rooms x set pushed = true where x.id = p_room and x.ended is null and x.call_people and not x.pushed
    and not exists (select 1 from circle_rooms o where o.code = x.code and o.id <> x.id and o.pushed and o.created > now() - interval '10 minutes') returning * into r;
  if r.id is null then return null; end if;
  return json_build_object('code', r.code, 'from', (select name from users where uid = r.starter),
    'subs', coalesce((select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'title', m.title))
      from members m join push_subs s on s.uid = m.uid
      where m.code = r.code and m.uid <> r.starter and coalesce((s.prefs->>'chat')::boolean, true)
        and not exists (select 1 from blocks b where b.uid = m.uid and b.other = r.starter)
        and not exists (select 1 from room_seats z where z.room = r.id and z.uid = m.uid and z.gone is null)), '[]'::json));
end $$;
-- Every minute from api/push-tick.js: ends conversations whose phones all went silent; after 90 days no record is left.
create or replace function public.lm_room_sweep(p_secret text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare i uuid; n int := 0;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  delete from circle_rooms where ended < now() - interval '90 days';
  for i in select id from circle_rooms where ended is null loop if not _lm_room_tidy(i) then n := n + 1; end if; end loop;
  return n;
end $$;

revoke all on function public._lm_room_may(uuid, text), public._lm_room_busy(uuid), public._lm_room_bell(uuid, boolean), public._lm_room_json(uuid),
  public._lm_room_tidy(uuid), public._lm_room_member_gone() from public, anon, authenticated;
revoke all on function public.lm_room_look(uuid, text, text), public.lm_room_set(uuid, text, text, text), public.lm_room_enter(uuid, text, text, text, boolean, boolean, boolean),
  public.lm_room_poll(uuid, text, uuid, text, bigint, boolean), public.lm_room_signal(uuid, text, uuid, text, uuid, text, jsonb),
  public.lm_room_leave(uuid, text, uuid, text), public.lm_room_push(text, uuid), public.lm_room_sweep(text) from public;
grant execute on function public.lm_room_look(uuid, text, text), public.lm_room_set(uuid, text, text, text), public.lm_room_enter(uuid, text, text, text, boolean, boolean, boolean),
  public.lm_room_poll(uuid, text, uuid, text, bigint, boolean), public.lm_room_signal(uuid, text, uuid, text, uuid, text, jsonb),
  public.lm_room_leave(uuid, text, uuid, text), public.lm_room_push(text, uuid), public.lm_room_sweep(text) to anon, authenticated;

select 'circle calls ready' as status;
