-- Living Muslim: call history, «Круг» → «Звонки» (24.12.2026).
-- Run after dm-calls.sql, calls-open.sql and circle-calls.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Nothing existing is changed or deleted. Until it is run, the app shows no «Звонки» tab.
-- The calls themselves are already kept for 90 days (dm_calls, circle_rooms, room_seats); here are only the functions that
-- show them and two small tables: when I last looked, and what I removed from my own list (the other person keeps theirs).

create table if not exists public.call_seen (
  uid uuid primary key references public.users(uid) on delete cascade,
  seen timestamptz not null default now(),                                   -- opened «Звонки»: missed calls before it are not new
  cleared timestamptz not null default '-infinity'                           -- «Очистить всё»
);
create table if not exists public.call_hidden (
  uid uuid not null references public.users(uid) on delete cascade,
  id uuid not null,                                                          -- a call (dm_calls) or a conversation (circle_rooms)
  at timestamptz not null default now(),
  primary key (uid, id)
);
create index if not exists call_hidden_at on public.call_hidden (at);
alter table public.call_seen enable row level security;
alter table public.call_hidden enable row level security;
revoke all on public.call_seen, public.call_hidden from anon, authenticated;

-- My private calls that are over: without what I removed and without people who are blocked.
create or replace function public._lm_my_calls(p_uid uuid) returns setof public.dm_calls
language sql stable security definer set search_path = public as $$
  select c.* from dm_calls c
    where (c.a = p_uid or c.b = p_uid) and c.status = 'end'
      and c.created > coalesce((select cleared from call_seen where uid = p_uid), '-infinity')
      and not exists (select 1 from call_hidden h where h.uid = p_uid and h.id = c.id)
      and not _lm_blocked(c.a, c.b);
$$;

-- Conversations of circles I am in; one that was over before I joined is not mine to see.
create or replace function public._lm_my_rooms(p_uid uuid) returns setof public.circle_rooms
language sql stable security definer set search_path = public as $$
  select r.* from circle_rooms r join members m on m.code = r.code and m.uid = p_uid
    where r.ended is not null and r.ended > m.joined
      and r.created > coalesce((select cleared from call_seen where uid = p_uid), '-infinity')
      and not exists (select 1 from call_hidden h where h.uid = p_uid and h.id = r.id);
$$;

-- How many people have a missed call from them that I have not seen: neither here nor in the chat.
create or replace function public.lm_calls_new(p_uid uuid, p_token text) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select count(distinct c.a) from _lm_my_calls(p_uid) c
    where c.b = p_uid and c.answered is null and c.result <> 'declined'
      and c.created > coalesce((select seen from call_seen where uid = p_uid), '-infinity')
      and coalesce(c.msg, 0) > coalesce((select last_id from chat_seen where code = c.code and uid = p_uid), 0));
end $$;

-- The list, newest first, 60 at a time (p_before: older than this). p_missed: only missed. p_peer: only with this person, and
-- then also how many calls there were and how long we talked. Opening the list (no p_before, no p_peer) marks it as seen.
create or replace function public.lm_calls_list(p_uid uuid, p_token text, p_missed boolean default false, p_before timestamptz default null, p_peer uuid default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int; tot jsonb;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.at desc), '[]'), count(*) into x, n from (
    select * from (
      select 'call' as t, c.id, c.code, c.created as at, c.a = p_uid as out, c.result as k,
        coalesce(extract(epoch from c.ended - c.answered)::int, 0) as sec,
        extract(epoch from coalesce(c.answered, c.ended) - c.created)::int as rang,
        c.b = p_uid and c.answered is null and c.result <> 'declined' as miss,
        u.uid, u.name, u.color, u.avatar, case when u.show_photo then u.photo else '' end as photo,
        '' as kind, 0 as people, true as mine
      from _lm_my_calls(p_uid) c join users u on u.uid = case when c.a = p_uid then c.b else c.a end
      where (p_peer is null or u.uid = p_peer) and (not coalesce(p_missed, false) or (c.b = p_uid and c.answered is null and c.result <> 'declined'))
        and (p_before is null or c.created < p_before)
      union all
      select 'room', r.id, r.code, r.created, r.starter = p_uid, 'done', extract(epoch from r.ended - r.created)::int, 0, false,
        r.starter, m.title, '', null, '', m.kind, (select count(*)::int from room_seats s where s.room = r.id),
        exists (select 1 from room_seats s where s.room = r.id and s.uid = p_uid)
      from _lm_my_rooms(p_uid) r join members m on m.code = r.code and m.uid = p_uid
      where p_peer is null and not coalesce(p_missed, false) and (p_before is null or r.created < p_before)
    ) z order by z.at desc limit 60) q;
  if p_peer is not null then
    select jsonb_build_object('n', count(*), 'sec', coalesce(sum(extract(epoch from c.ended - c.answered)), 0)::int) into tot
      from _lm_my_calls(p_uid) c where p_peer in (c.a, c.b);
  elsif p_before is null then
    insert into call_seen(uid) values (p_uid) on conflict (uid) do update set seen = now();
  end if;
  return json_build_object('items', x, 'more', n = 60, 'total', tot);
end $$;

-- One conversation of a circle: who was there and for how long.
create or replace function public.lm_calls_room(p_uid uuid, p_token text, p_room uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare r circle_rooms;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into r from _lm_my_rooms(p_uid) q where q.id = p_room;
  if r.id is null then return null; end if;
  return json_build_object('id', r.id, 'code', r.code, 'at', r.created, 'sec', extract(epoch from r.ended - r.created)::int, 'starter', r.starter,
    'who', (select coalesce(jsonb_agg(jsonb_build_object('uid', u.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar,
        'photo', case when u.show_photo then u.photo else '' end, 'sec', greatest(0, extract(epoch from coalesce(s.gone, r.ended) - s.joined)::int))
        order by (u.uid = r.starter) desc, s.joined), '[]'::jsonb)
      from room_seats s join users u on u.uid = s.uid where s.room = r.id));
end $$;

-- Removes from my list only: these calls, everything with one person, or (both null) the whole list.
create or replace function public.lm_calls_hide(p_uid uuid, p_token text, p_ids uuid[] default null, p_peer uuid default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if p_ids is null and p_peer is null then
    insert into call_seen(uid, cleared) values (p_uid, now()) on conflict (uid) do update set seen = now(), cleared = now();
    delete from call_hidden where uid = p_uid;
    return true;
  end if;
  insert into call_hidden(uid, id)
    select p_uid, c.id from _lm_my_calls(p_uid) c where c.id = any(p_ids) or p_peer in (c.a, c.b)
    union select p_uid, r.id from _lm_my_rooms(p_uid) r where r.id = any(p_ids)
  on conflict do nothing;
  -- the calls themselves are gone after 90 days, so the marks are not needed either
  delete from call_hidden where uid = p_uid and at < now() - interval '100 days';
  return true;
end $$;

revoke all on function public._lm_my_calls(uuid), public._lm_my_rooms(uuid) from public, anon, authenticated;
revoke all on function public.lm_calls_new(uuid, text), public.lm_calls_list(uuid, text, boolean, timestamptz, uuid), public.lm_calls_room(uuid, text, uuid),
  public.lm_calls_hide(uuid, text, uuid[], uuid) from public;
grant execute on function public.lm_calls_new(uuid, text), public.lm_calls_list(uuid, text, boolean, timestamptz, uuid), public.lm_calls_room(uuid, text, uuid),
  public.lm_calls_hide(uuid, text, uuid[], uuid) to anon, authenticated;

select 'call history ready' as status;
