-- Living Muslim: video calls in chats of two, only for people on a list (31.12.2026, Ильгиз: «открою ее только для меня…
-- я скажу ники, кому можно»).
-- Run after dm-calls.sql, calls-open.sql, circle-calls.sql and call-history.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. No data is changed or deleted; the functions of the calls are replaced by the same ones that also know
-- about video. Until it is run, the app shows no camera button.
-- The picture never comes here, like the voice: it goes phone to phone, or through the relay.
--
-- The rule: who is on the list may call with video; the other person may then switch the camera on in that call too.
-- To add or remove somebody:   select _lm_video_allow('nick', true);   select _lm_video_allow('nick', false);
-- Who is on the list:          select * from _lm_video_list();

create table if not exists public.call_video (
  uid uuid primary key references public.users(uid) on delete cascade,
  added timestamptz not null default now()
);
alter table public.call_video enable row level security;
revoke all on public.call_video from anon, authenticated;
alter table public.dm_calls add column if not exists video boolean not null default false;    -- started with video, or a camera was on
alter table public.call_prefs add column if not exists vbro boolean not null default false;   -- a sister allows video with brothers

-- The owner is the first on the list.
insert into public.call_video(uid)
  select u.uid from public.users u join auth.users a on a.id = u.auth_id
    join public.lm_team t on lower(t.email) = lower(a.email) where t.role = 'super' and t.active
on conflict do nothing;

create or replace function public._lm_video_allow(p_nick text, p_on boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
declare u uuid; n text := lower(ltrim(trim(p_nick), '@'));
begin
  select uid into u from users where lower(nick) = n;
  if u is null then return 'no such nick: ' || n; end if;
  if p_on then insert into call_video(uid) values (u) on conflict do nothing; return n || ': video is on'; end if;
  delete from call_video where uid = u;
  return n || ': video is off';
end $$;
create or replace function public._lm_video_list() returns table (nick text, name text, added timestamptz)
language sql stable security definer set search_path = public as $$
  select u.nick, u.name, v.added from call_video v join users u on u.uid = v.uid order by v.added;
$$;

-- May these two see each other at all? One of them is on the list, and between a brother and a sister she has allowed it.
create or replace function public._lm_video_may(p_a uuid, p_b uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare ga text; gb text;
begin
  if not exists (select 1 from call_video where uid in (p_a, p_b)) then return false; end if;
  select gender into ga from users where uid = p_a;
  select gender into gb from users where uid = p_b;
  if ga = 'f' and gb is distinct from 'f' then return coalesce((select vbro from call_prefs where uid = p_a), false); end if;
  if gb = 'f' and ga is distinct from 'f' then return coalesce((select vbro from call_prefs where uid = p_b), false); end if;
  return true;
end $$;

-- `video`: the button «Камера» next to the phone. Only for who is on the list.
create or replace function public.lm_call_can(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare d dms; o uuid; w text;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into d from dms where code = p_code and p_uid in (a, b);
  if d.code is null then return null; end if;
  o := case when d.a = p_uid then d.b else d.a end;
  w := _lm_call_may(p_uid, o, p_code);
  return json_build_object('r', w, 'video', w = 'ok' and exists (select 1 from call_video where uid = p_uid) and _lm_video_may(p_uid, o));
end $$;

-- The call as one of its two people sees it. `video`: a video call. `cam`: a camera may be switched on in it (the other
-- phone has an app that knows about video: its name begins with V; before the answer we do not know yet).
create or replace function public._lm_call_json(c public.dm_calls, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'code', c.code, 'out', c.a = p_uid, 'status', c.status, 'result', c.result,
    'dev', case when c.a = p_uid then c.a_dev else c.b_dev end,
    'at', (extract(epoch from now() - c.created))::int, 'sec', coalesce(extract(epoch from coalesce(c.ended, now()) - c.answered)::int, 0),
    'video', c.video,
    'cam', _lm_video_may(c.a, c.b) and (case when c.a = p_uid then c.b_dev = '' or c.b_dev like 'V%' else c.a_dev like 'V%' end),
    'uid', u.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end)
  from users u where u.uid = case when c.a = p_uid then c.b else c.a end;
$$;

-- A call with video: the usual start, all its rules, and the mark. Not allowed (any more): an ordinary call.
create or replace function public.lm_call_start_video(p_uid uuid, p_token text, p_code text, p_dev text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare j json; c dm_calls;
begin
  j := lm_call_start(p_uid, p_token, p_code, p_dev);
  if j->'call' is null or j->>'join' is not null then return j; end if;
  if (lm_call_can(p_uid, p_token, p_code)->>'video')::boolean is not true then return j; end if;
  update dm_calls set video = true where id = (j->'call'->>'id')::uuid returning * into c;
  return json_build_object('call', _lm_call_json(c, p_uid));
end $$;

-- My camera in this call: 0 off, 1 on, 2 paused (the call is folded or the phone took the camera), 3 paused by weak internet.
-- The other phone hears about it like about a connection detail. False: no camera in this call.
create or replace function public.lm_call_cam(p_uid uuid, p_token text, p_call uuid, p_dev text, p_v int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if p_v not between 0 and 3 or not _lm_ok(p_uid, p_token) then return false; end if;
  select * into c from dm_calls where id = p_call and status <> 'end' and p_uid in (a, b);
  if c.id is null then return false; end if;
  if p_v > 0 and not _lm_video_may(c.a, c.b) then return false; end if;
  if p_v = 1 and not c.video then update dm_calls set video = true where id = c.id; end if;
  return lm_call_signal(p_uid, p_token, p_call, p_dev, jsonb_build_object('v', p_v));
end $$;

-- Ends a call and leaves one line about it in the chat: as in dm-calls.sql, with the mark of a video call.
create or replace function public._lm_call_finish(p_id uuid, p_result text) returns public.dm_calls
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls; m bigint; r text := p_result; prev bigint; x uuid;
begin
  update dm_calls set status = 'end', result = r, ended = now() where id = p_id and status <> 'end' returning * into c;
  if c.id is null then select * into c from dm_calls where id = p_id; return c; end if;
  delete from call_sigs where call = p_id;
  if exists (select 1 from members where code = c.code and uid = c.a) then
    select coalesce(max(id), 0) into prev from chat_msgs where code = c.code;
    insert into chat_msgs(code, uid, kind, body, ref) values (c.code, c.a, 'event',
      case when c.answered is null and r <> 'declined' then '📞 Пропущенный звонок' else '📞 Звонок' end,
      jsonb_build_object('t', 'call', 'k', r, 's', coalesce(extract(epoch from c.ended - c.answered)::int, 0))
        || case when c.video then '{"v":1}'::jsonb else '{}'::jsonb end) returning id into m;
    -- The caller always knows about it; the other person too, unless the call was missed. Older unread messages stay unread.
    foreach x in array array[c.a, c.b] loop
      if (x = c.a or c.answered is not null or r = 'declined') and not exists (select 1 from chat_msgs q where q.code = c.code and q.id < m and q.uid <> x and not q.deleted
          and q.id > coalesce((select last_id from chat_seen where code = c.code and uid = x), 0)) then
        insert into chat_seen(code, uid, last_id) values (c.code, x, m)
        on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
      end if;
    end loop;
    update dm_calls set msg = m where id = p_id returning * into c;
  end if;
  perform _lm_call_bell(c.a, c.id);
  perform _lm_call_bell(c.b, c.id);
  return c;
end $$;

create or replace function public.lm_call_settings(p_uid uuid, p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p call_prefs;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  p := _lm_call_pref(p_uid);
  return json_build_object('who', p.who, 'bro', p.bro, 'vbro', p.vbro, 'quiet', p.quiet, 'gender', (select gender from users where uid = p_uid),
    -- video is there for this person: on the list, or in a chat with somebody who is
    'video', exists (select 1 from call_video where uid = p_uid) or exists (select 1 from dms d join call_video v on v.uid = case when d.a = p_uid then d.b else d.a end where p_uid in (d.a, d.b)));
end $$;
create or replace function public.lm_call_settings_set(p_uid uuid, p_token text, p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  perform _lm_call_pref(p_uid);
  update call_prefs set who = case when p->>'who' in ('chats', 'pinned', 'none') then p->>'who' else who end,
    bro = coalesce((p->>'bro')::boolean, bro), vbro = coalesce((p->>'vbro')::boolean, vbro), quiet = coalesce((p->>'quiet')::boolean, quiet) where uid = p_uid;
  return true;
end $$;

-- The push of a call says «с видео».
create or replace function public.lm_call_push(p_secret text, p_call uuid, p_what text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  if p_what = 'ring' then update dm_calls set pushed = 1 where id = p_call and status = 'ring' and pushed = 0 returning * into c;
  else update dm_calls set pushed = 2 where id = p_call and status = 'end' and answered is null and result <> 'declined' and pushed < 2 returning * into c; end if;
  if c.id is null then return null; end if;
  return json_build_object('code', c.code, 'msg', c.msg, 'from', (select name from users where uid = c.a), 'video', c.video,
    'quiet', coalesce((select quiet from call_prefs where uid = c.b), true),
    'muted', exists (select 1 from dm_prefs where uid = c.b and code = c.code and muted),
    'subs', coalesce((select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs))
      from push_subs s where s.uid = c.b and coalesce((s.prefs->>'chat')::boolean, true)), '[]'::json));
end $$;

-- «Звонки»: the same list as in call-history.sql, `v` = a video call.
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
        '' as kind, 0 as people, true as mine, c.video as v
      from _lm_my_calls(p_uid) c join users u on u.uid = case when c.a = p_uid then c.b else c.a end
      where (p_peer is null or u.uid = p_peer) and (not coalesce(p_missed, false) or (c.b = p_uid and c.answered is null and c.result <> 'declined'))
        and (p_before is null or c.created < p_before)
      union all
      select 'room', r.id, r.code, r.created, r.starter = p_uid, 'done', extract(epoch from r.ended - r.created)::int, 0, false,
        r.starter, m.title, '', null, '', m.kind, (select count(*)::int from room_seats s where s.room = r.id),
        exists (select 1 from room_seats s where s.room = r.id and s.uid = p_uid), false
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

revoke all on function public._lm_video_allow(text, boolean), public._lm_video_list(), public._lm_video_may(uuid, uuid),
  public._lm_call_json(public.dm_calls, uuid), public._lm_call_finish(uuid, text) from public, anon, authenticated;
revoke all on function public.lm_call_start_video(uuid, text, text, text), public.lm_call_cam(uuid, text, uuid, text, int) from public;
grant execute on function public.lm_call_start_video(uuid, text, text, text), public.lm_call_cam(uuid, text, uuid, text, int) to anon, authenticated;

select 'dm video ready, on the list: ' || count(*) as status from public.call_video;
