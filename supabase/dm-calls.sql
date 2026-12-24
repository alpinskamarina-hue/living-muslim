-- Living Muslim: voice calls one to one, only in chats of two (24.12.2026).
-- Run after dm.sql, dm-two-only.sql and push-heal.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Nothing existing is changed or deleted. Until it is run, the app shows no call button.
-- The voice itself never comes here: phones talk to each other (WebRTC). The server only introduces them:
-- who may call whom, the ringing call, the connection details (deleted when the call ends) and the line «Звонок» in the chat.

create table if not exists public.call_prefs (
  uid uuid primary key references public.users(uid) on delete cascade,
  who text not null default 'chats' check (who in ('chats', 'pinned', 'none')),  -- «Кто может мне звонить»
  bro boolean not null default true,                                           -- a sister allows calls with brothers (calls-open.sql)
  quiet boolean not null default true,                                         -- no sound for 20 minutes after the adhan
  bell text not null default encode(extensions.gen_random_bytes(18), 'hex')    -- secret name of the person's live channel
);
create table if not exists public.dm_calls (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.dms(code) on delete cascade,
  a uuid not null references public.users(uid) on delete cascade,   -- who calls
  b uuid not null references public.users(uid) on delete cascade,
  a_dev text not null default '', b_dev text not null default '',   -- the phone (tab) that talks
  status text not null default 'ring' check (status in ('ring', 'talk', 'end')),
  result text not null default '',                                  -- done, missed, cancelled, declined, busy, fail
  created timestamptz not null default now(), answered timestamptz, ended timestamptz,
  a_beat timestamptz not null default now(), b_beat timestamptz,
  pushed int not null default 0, msg bigint
);
create index if not exists dm_calls_a on public.dm_calls (a, created desc);
create index if not exists dm_calls_b on public.dm_calls (b, created desc);
create index if not exists dm_calls_live on public.dm_calls (status) where status <> 'end';
create table if not exists public.call_sigs (
  id bigserial primary key,
  call uuid not null references public.dm_calls(id) on delete cascade,
  uid uuid not null, data jsonb not null
);
create index if not exists call_sigs_call on public.call_sigs (call, id);
alter table public.call_prefs enable row level security;
alter table public.dm_calls enable row level security;
alter table public.call_sigs enable row level security;
revoke all on public.call_prefs, public.dm_calls, public.call_sigs from anon, authenticated;
revoke all on sequence public.call_sigs_id_seq from anon, authenticated;

create or replace function public._lm_call_pref(p_uid uuid) returns public.call_prefs
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r call_prefs;
begin
  select * into r from call_prefs where uid = p_uid;
  if r.uid is null then
    insert into call_prefs(uid) values (p_uid) on conflict do nothing;
    select * into r from call_prefs where uid = p_uid;
  end if;
  return r;
end $$;

-- The doorbell: tells the person's open app to look at the server at once. It carries nothing but the call's id.
-- Without Realtime the app still finds out by asking every few seconds.
create or replace function public._lm_call_bell(p_uid uuid, p_call uuid) returns void
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  perform realtime.send(jsonb_build_object('c', p_call), 'call', 'lmc-' || (_lm_call_pref(p_uid)).bell, false);
exception when others then null;
end $$;

-- May a call b in this chat? 'ok' or why not.
create or replace function public._lm_call_may(p_a uuid, p_b uuid, p_code text) returns text
language plpgsql stable security definer set search_path = public as $$
declare ga text; gb text; lk boolean; w text;
begin
  if _lm_blocked(p_a, p_b) then return 'closed'; end if;
  if (select count(*) from members where code = p_code and uid in (p_a, p_b)) < 2 then return 'closed'; end if;
  select gender, dm_locked into ga, lk from users where uid = p_a;
  select gender into gb from users where uid = p_b;
  if lk then return 'locked'; end if;
  if not exists (select 1 from chat_msgs where code = p_code and uid = p_a and kind <> 'event')
    or not exists (select 1 from chat_msgs where code = p_code and uid = p_b and kind <> 'event') then return 'first'; end if;
  -- a sister may switch off calls with everyone who is not a sister; on until she does (24.12.2026)
  if ga = 'f' and gb is distinct from 'f' and not coalesce((select bro from call_prefs where uid = p_a), true) then return 'sister_me'; end if;
  if gb = 'f' and ga is distinct from 'f' and not coalesce((select bro from call_prefs where uid = p_b), true) then return 'sister'; end if;
  w := coalesce((select who from call_prefs where uid = p_b), 'chats');
  if w = 'none' then return 'closed'; end if;
  if w = 'pinned' and not exists (select 1 from dm_prefs where uid = p_b and code = p_code and pinned) then return 'closed'; end if;
  return 'ok';
end $$;

-- The call as one of its two people sees it.
create or replace function public._lm_call_json(c public.dm_calls, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'code', c.code, 'out', c.a = p_uid, 'status', c.status, 'result', c.result,
    'dev', case when c.a = p_uid then c.a_dev else c.b_dev end,
    'at', (extract(epoch from now() - c.created))::int, 'sec', coalesce(extract(epoch from coalesce(c.ended, now()) - c.answered)::int, 0),
    'uid', u.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end)
  from users u where u.uid = case when c.a = p_uid then c.b else c.a end;
$$;

-- Ends a call and leaves one line about it in the chat. Connection details (they hold network addresses) go at once.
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
      jsonb_build_object('t', 'call', 'k', r, 's', coalesce(extract(epoch from c.ended - c.answered)::int, 0))) returning id into m;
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

-- Calls nobody ended: the phone rang over a minute, or both phones went silent (closed, no network).
create or replace function public._lm_call_sweep(p_uid uuid default null) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls; n int := 0;
begin
  for c in select * from dm_calls where status <> 'end' and (p_uid is null or a = p_uid or b = p_uid)
      and ((status = 'ring' and (created < now() - interval '60 seconds' or a_beat < now() - interval '25 seconds'))
        or (status = 'talk' and greatest(a_beat, coalesce(b_beat, a_beat)) < now() - interval '2 minutes')) loop
    perform _lm_call_finish(c.id, case when c.status = 'ring' then 'missed' else 'fail' end);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.lm_call_can(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare d dms;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into d from dms where code = p_code and p_uid in (a, b);
  if d.code is null then return null; end if;
  return json_build_object('r', _lm_call_may(p_uid, case when d.a = p_uid then d.b else d.a end, p_code));
end $$;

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
  if exists (select 1 from dm_calls where status <> 'end' and id <> c.id and o in (a, b)) then
    perform _lm_call_finish(c.id, 'busy');
    return json_build_object('error', 'busy');
  end if;
  perform _lm_call_bell(o, c.id);
  return json_build_object('call', _lm_call_json(c, p_uid));
end $$;

create or replace function public.lm_call_answer(p_uid uuid, p_token text, p_call uuid, p_dev text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  update dm_calls set status = 'talk', answered = now(), b_beat = now(), b_dev = left(coalesce(p_dev, ''), 40)
    where id = p_call and b = p_uid and status = 'ring' returning * into c;
  if c.id is null then
    select * into c from dm_calls where id = p_call and p_uid in (a, b);
    if c.id is null then return null; end if;
  else
    perform _lm_call_bell(c.a, c.id);
    perform _lm_call_bell(c.b, c.id); -- the person's other phones stop ringing
  end if;
  return _lm_call_json(c, p_uid);
end $$;

-- What is going on: without p_call, a call that rings for me (or the one this phone was in); with it, that call and the
-- other side's connection details after p_after (-1: only the number to start from).
create or replace function public.lm_call_poll(p_uid uuid, p_token text, p_call uuid, p_dev text, p_after bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls; p call_prefs; s jsonb := '[]'; l bigint := 0;
begin
  if p_uid is null then return null; end if; -- probe
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if p_call is null then
    p := _lm_call_pref(p_uid);
    if p_dev = 'ping' then perform _lm_call_bell(p_uid, null); end if; -- the phone checks that it hears its doorbell
    if exists (select 1 from dm_calls where status <> 'end' and p_uid in (a, b)) then perform _lm_call_sweep(p_uid); end if;
    select * into c from dm_calls where status = 'ring' and b = p_uid order by created desc limit 1;
    return json_build_object('bell', p.bell, 'quiet', p.quiet, 'call', case when c.id is null then null else _lm_call_json(c, p_uid) end);
  end if;
  select * into c from dm_calls where id = p_call and p_uid in (a, b);
  if c.id is null then return null; end if;
  if c.status <> 'end' and p_dev <> '' and p_dev = (case when c.a = p_uid then c.a_dev else c.b_dev end) then
    if c.a = p_uid then update dm_calls set a_beat = now() where id = c.id; else update dm_calls set b_beat = now() where id = c.id; end if;
    select coalesce(max(id), 0) into l from call_sigs where call = c.id;
    if p_after >= 0 then
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'd', x.data) order by x.id), '[]') into s
        from call_sigs x where x.call = c.id and x.uid <> p_uid and x.id > p_after and x.id <= l;
    end if;
  end if;
  return json_build_object('call', _lm_call_json(c, p_uid), 'sigs', s, 'last', l);
end $$;

create or replace function public.lm_call_signal(p_uid uuid, p_token text, p_call uuid, p_dev text, p_data jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if not _lm_ok(p_uid, p_token) or length(p_data::text) > 40000 then return false; end if;
  select * into c from dm_calls where id = p_call and status <> 'end' and p_uid in (a, b);
  if c.id is null or p_dev is distinct from (case when c.a = p_uid then c.a_dev else c.b_dev end) then return false; end if;
  if (select count(*) from call_sigs where call = p_call) >= 600 then return false; end if;
  insert into call_sigs(call, uid, data) values (p_call, p_uid, p_data);
  -- until the call is answered nobody waits for them on the other side
  if c.status = 'talk' then perform _lm_call_bell(case when c.a = p_uid then c.b else c.a end, c.id); end if;
  return true;
end $$;

-- p_why: 'timeout' (nobody answered), 'fail' (the connection was lost), anything else = the person pressed the red button.
create or replace function public.lm_call_end(p_uid uuid, p_token text, p_call uuid, p_why text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into c from dm_calls where id = p_call and p_uid in (a, b) for update;
  if c.id is null then return null; end if;
  if c.status <> 'end' then
    c := _lm_call_finish(c.id, case when c.status = 'talk' then case when p_why = 'fail' then 'fail' else 'done' end
      when c.b = p_uid then 'declined' when p_why = 'timeout' then 'missed' when p_why = 'fail' then 'fail' else 'cancelled' end);
  end if;
  return _lm_call_json(c, p_uid);
end $$;

create or replace function public.lm_call_settings(p_uid uuid, p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p call_prefs;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  p := _lm_call_pref(p_uid);
  return json_build_object('who', p.who, 'bro', p.bro, 'quiet', p.quiet, 'gender', (select gender from users where uid = p_uid));
end $$;
create or replace function public.lm_call_settings_set(p_uid uuid, p_token text, p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  perform _lm_call_pref(p_uid);
  update call_prefs set who = case when p->>'who' in ('chats', 'pinned', 'none') then p->>'who' else who end,
    bro = coalesce((p->>'bro')::boolean, bro), quiet = coalesce((p->>'quiet')::boolean, quiet) where uid = p_uid;
  return true;
end $$;

-- ---------- pushes (api/_call.js, with the push secret) ----------
-- 'ring' once per call while it rings; 'miss' once after a ring that nobody answered.
create or replace function public.lm_call_push(p_secret text, p_call uuid, p_what text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c dm_calls;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  if p_what = 'ring' then update dm_calls set pushed = 1 where id = p_call and status = 'ring' and pushed = 0 returning * into c;
  else update dm_calls set pushed = 2 where id = p_call and status = 'end' and answered is null and result <> 'declined' and pushed < 2 returning * into c; end if;
  if c.id is null then return null; end if;
  return json_build_object('code', c.code, 'msg', c.msg, 'from', (select name from users where uid = c.a),
    'quiet', coalesce((select quiet from call_prefs where uid = c.b), true),
    'muted', exists (select 1 from dm_prefs where uid = c.b and code = c.code and muted),
    'subs', coalesce((select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs))
      from push_subs s where s.uid = c.b and coalesce((s.prefs->>'chat')::boolean, true)), '[]'::json));
end $$;
-- Every minute from api/push-tick.js: closes forgotten calls; a call older than 90 days leaves no record here.
create or replace function public.lm_call_sweep(p_secret text) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  delete from dm_calls where status = 'end' and created < now() - interval '90 days';
  return _lm_call_sweep();
end $$;

revoke all on function public._lm_call_pref(uuid), public._lm_call_bell(uuid, uuid), public._lm_call_may(uuid, uuid, text),
  public._lm_call_json(public.dm_calls, uuid), public._lm_call_finish(uuid, text), public._lm_call_sweep(uuid) from public, anon, authenticated;
revoke all on function public.lm_call_can(uuid, text, text), public.lm_call_start(uuid, text, text, text), public.lm_call_answer(uuid, text, uuid, text),
  public.lm_call_poll(uuid, text, uuid, text, bigint), public.lm_call_signal(uuid, text, uuid, text, jsonb), public.lm_call_end(uuid, text, uuid, text),
  public.lm_call_settings(uuid, text), public.lm_call_settings_set(uuid, text, jsonb), public.lm_call_push(text, uuid, text), public.lm_call_sweep(text) from public;
grant execute on function public.lm_call_can(uuid, text, text), public.lm_call_start(uuid, text, text, text), public.lm_call_answer(uuid, text, uuid, text),
  public.lm_call_poll(uuid, text, uuid, text, bigint), public.lm_call_signal(uuid, text, uuid, text, jsonb), public.lm_call_end(uuid, text, uuid, text),
  public.lm_call_settings(uuid, text), public.lm_call_settings_set(uuid, text, jsonb), public.lm_call_push(text, uuid, text), public.lm_call_sweep(text) to anon, authenticated;

select 'calls ready' as status;
