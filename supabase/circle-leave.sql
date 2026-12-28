-- Living Muslim: leave a circle, hand it over, delete it (7 days to bring it back).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Needs schema.sql, chat.sql, stories.sql, dm.sql, circle-kick.sql, open-circles.sql, umrah-open.sql, circle-invite.sql (all already run).
-- Running it deletes nothing. A circle its owner deletes is kept for 7 days, then erased with everything in it.
-- Undo: select cron.unschedule('lm-circle-trash'); the app then shows the old way of leaving once lm_circle_leave is dropped.

-- ---------- deleted circles, kept for 7 days ----------
create table if not exists public.circle_trash (
  code text primary key references public.circles(code) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade, -- who deleted it (the owner)
  title text not null default '',
  kind text not null default '',
  at timestamptz not null default now(),
  members jsonb not null default '[]'::jsonb,   -- rows of members, as they were
  opened jsonb,                                  -- row of circle_open
  umrah jsonb not null default '[]'::jsonb,      -- rows of umrah_open
  waits uuid[] not null default '{}'             -- invitations that were waiting
);
-- What each member is told: «Тимур удалил круг», and that it is back. No link to circles: it outlives the circle.
create table if not exists public.circle_gone (
  code text not null,
  uid uuid not null references public.users(uid) on delete cascade,
  title text not null default '',
  kind text not null default '',
  by_name text not null default '',
  g text not null default '',
  seen boolean not null default false, -- «Понятно»; the row stays, so the circle can come back to the list
  back boolean not null default false,
  at timestamptz not null default now(),
  primary key (code, uid)
);
create index if not exists circle_gone_uid on public.circle_gone(uid);
create index if not exists circle_trash_uid on public.circle_trash(uid);
alter table public.circle_trash enable row level security;
alter table public.circle_gone enable row level security;
revoke all on public.circle_trash, public.circle_gone from public, anon, authenticated;

-- ---------- what goes with a person who leaves ----------
-- lm.keep = 'chat': left by himself, the messages stay. 'all': the circle is being deleted or brought back, nothing is touched.
create or replace function public._lm_chat_leave() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(current_setting('lm.keep', true), '');
begin
  if k = 'all' then return old; end if;
  if k <> 'chat' then delete from chat_msgs where code = old.code and uid = old.uid; end if;
  delete from chat_seen where code = old.code and uid = old.uid;
  return old;
end $$;

-- the same as in stories-public.sql, plus the first line: a deleted circle that comes back has its stories
do $$
declare d text;
begin
  select pg_get_functiondef('public._lm_story_leave()'::regprocedure) into d;
  if position('lm.keep' in d) = 0 then
    d := regexp_replace(d, '\mbegin\M', 'begin' || chr(10) || '  if coalesce(current_setting(''lm.keep'', true), '''') = ''all'' then return old; end if;', 'i');
    execute d;
  end if;
  select pg_get_functiondef('public._lm_member_in()'::regprocedure) into d;
  if position('lm.keep' in d) = 0 then
    d := regexp_replace(d, '\mbegin\M', 'begin' || chr(10) || '  if coalesce(current_setting(''lm.keep'', true), '''') = ''all'' then return null; end if;', 'i');
    execute d;
  end if;
end $$;

-- Nobody gets into a deleted circle by an old link or invitation.
create or replace function public._lm_no_banned() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from circle_bans where code = new.code and uid = new.uid) then return null; end if;
  if exists (select 1 from circle_trash where code = new.code) then return null; end if;
  return new;
end $$;
create or replace function public.lm_join(p_uid uuid, p_token text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if not exists (select 1 from circles where code = lower(trim(p_code))) then return false; end if;
  if exists (select 1 from circle_trash where code = lower(trim(p_code))) then return false; end if;
  if exists (select 1 from circle_bans where code = lower(trim(p_code)) and uid = p_uid) then return false; end if;
  if (select count(*) from members where code = lower(trim(p_code))) >= 50 then return false; end if;
  insert into members(code, uid) values (lower(trim(p_code)), p_uid) on conflict do nothing;
  return true;
end $$;

-- ---------- leave, hand over ----------
create or replace function public._lm_circle_owner(p_code text, p_to uuid) returns void
language sql volatile security definer set search_path = public as $$
  update circles set owner = p_to where code = p_code;
  update circle_open set owner = p_to, helpers = array_remove(helpers, p_to) where code = p_code;
$$;

-- 'ok' | 'auth' | 'next' (the owner must name another member) | 'alone' (nobody else: delete the circle instead) | 'dm'
create or replace function public.lm_circle_leave(p_uid uuid, p_token text, p_code text, p_next uuid default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare ow uuid; me users;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if exists (select 1 from dms where code = p_code) then return 'dm'; end if;
  select owner into ow from circles where code = p_code for update;
  if not exists (select 1 from members where code = p_code and uid = p_uid) then return 'ok'; end if;
  select * into me from users where uid = p_uid;
  if ow = p_uid then
    if not exists (select 1 from members where code = p_code and uid <> p_uid) then return 'alone'; end if;
    if p_next is null or p_next = p_uid or not exists (select 1 from members where code = p_code and uid = p_next) then return 'next'; end if;
    perform _lm_circle_owner(p_code, p_next);
  end if;
  begin -- the line in the chat; leaving matters more than it
    insert into chat_msgs(code, uid, kind, body, ref) values (p_code, p_uid, 'event',
      case when ow = p_uid then case me.gender when 'f' then 'передала круг' when 'm' then 'передал круг' else 'передаёт круг' end || '. Теперь хозяин: ' || (select coalesce(nullif(name, ''), nick, '') from users where uid = p_next)
        else case me.gender when 'f' then 'вышла из круга' when 'm' then 'вышел из круга' else 'больше не в круге' end end,
      jsonb_strip_nulls(jsonb_build_object('t', 'join', 'k', case when ow = p_uid then 'own' else 'left' end, 'g', nullif(me.gender, ''), 'to', case when ow = p_uid then p_next end, 'n', me.name,
        'tn', case when ow = p_uid then (select coalesce(nullif(name, ''), nick, '') from users where uid = p_next) end)));
  exception when others then null;
  end;
  delete from umrah_open where code = p_code and host = p_uid;
  delete from docs where code = p_code and key = p_uid;
  perform set_config('lm.keep', 'chat', true);
  delete from members where code = p_code and uid = p_uid;
  perform set_config('lm.keep', '', true);
  return 'ok';
end $$;

-- An app opened before today still calls this one. New: a circle is never left without an owner.
create or replace function public.lm_leave(p_uid uuid, p_token text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare nxt uuid;
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if (select owner from circles where code = p_code) = p_uid and not exists (select 1 from dms where code = p_code) then
    select uid into nxt from members where code = p_code and uid <> p_uid order by joined limit 1;
    if nxt is not null then perform _lm_circle_owner(p_code, nxt); end if;
  end if;
  delete from docs where code = p_code and key = p_uid;
  delete from members where code = p_code and uid = p_uid;
  return true;
end $$;

-- Names of those who left: their messages are still in the chat.
create or replace function public.lm_circle_left(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) or not _lm_member(p_uid, p_code) then return '[]'::json; end if;
  return coalesce((select json_agg(json_build_object('uid', u.uid, 'name', u.name, 'color', u.color)) from users u
    where u.uid in (select distinct uid from chat_msgs where code = p_code)
      and not exists (select 1 from members m where m.code = p_code and m.uid = u.uid)), '[]'::json);
end $$;

-- ---------- delete, bring back ----------
-- 'ok' | 'auth' | 'not_owner' | 'dm'
create or replace function public.lm_circle_delete(p_uid uuid, p_token text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare ow uuid; me users; m members;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if exists (select 1 from dms where code = p_code) then return 'dm'; end if;
  select owner into ow from circles where code = p_code for update;
  if ow is distinct from p_uid then return 'not_owner'; end if;
  if exists (select 1 from circle_trash where code = p_code) then return 'ok'; end if;
  select * into me from users where uid = p_uid;
  select * into m from members where code = p_code and uid = p_uid;
  if m.code is null then return 'not_owner'; end if;
  insert into circle_trash(code, uid, title, kind, members, opened, umrah, waits) values (p_code, p_uid, m.title, m.kind,
    (select jsonb_agg(to_jsonb(x)) from members x where x.code = p_code),
    (select to_jsonb(o) from circle_open o where o.code = p_code),
    coalesce((select jsonb_agg(to_jsonb(u)) from umrah_open u where u.code = p_code), '[]'::jsonb),
    array(select id from invites where code = p_code and status = 'pending'));
  delete from circle_gone where code = p_code;
  insert into circle_gone(code, uid, title, kind, by_name, g)
    select p_code, x.uid, coalesce(nullif(x.title, ''), m.title), x.kind, me.name, coalesce(me.gender, '') from members x where x.code = p_code and x.uid <> p_uid;
  update invites set status = 'cancelled' where code = p_code and status = 'pending';
  delete from circle_open where code = p_code;
  delete from umrah_open where code = p_code;
  perform set_config('lm.keep', 'all', true);
  delete from members where code = p_code;
  perform set_config('lm.keep', '', true);
  return 'ok';
end $$;

-- {code, title, kind} | null (too late, or not mine)
create or replace function public.lm_circle_restore(p_uid uuid, p_token text, p_code text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare t circle_trash;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  delete from circle_trash where code = p_code and uid = p_uid and at > now() - interval '7 days' returning * into t;
  if t.code is null then return null; end if;
  perform set_config('lm.keep', 'all', true);
  insert into members select x.* from jsonb_populate_recordset(null::members, t.members) x where exists (select 1 from users u where u.uid = x.uid) on conflict do nothing;
  perform set_config('lm.keep', '', true);
  begin
    if t.opened is not null then insert into circle_open select (jsonb_populate_record(null::circle_open, t.opened)).* on conflict do nothing; end if;
  exception when others then null; -- the owner can open it in the catalog again
  end;
  begin
    insert into umrah_open select x.* from jsonb_populate_recordset(null::umrah_open, t.umrah) x on conflict do nothing;
  exception when others then null;
  end;
  update invites set status = 'pending' where id = any (t.waits) and status = 'cancelled' and created > now() - interval '14 days';
  -- a member whose phone already forgot the circle gets it back in the list
  update circle_gone set back = true, at = now() where code = p_code;
  return json_build_object('code', t.code, 'title', t.title, 'kind', t.kind);
end $$;

-- «mine»: deleted by me, can be brought back. «gone»: others deleted. «back»: returned, add to my list.
create or replace function public.lm_circle_gone(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  return json_build_object(
    'mine', coalesce((select json_agg(json_build_object('code', code, 'title', title, 'kind', kind, 'until', at + interval '7 days') order by at desc)
      from circle_trash where uid = p_uid and at > now() - interval '7 days'), '[]'::json),
    'gone', coalesce((select json_agg(json_build_object('code', code, 'title', title, 'kind', kind, 'by', by_name, 'g', g) order by at desc)
      from circle_gone where uid = p_uid and not back and not seen), '[]'::json),
    'back', coalesce((select json_agg(json_build_object('code', c.code, 'title', c.title, 'kind', c.kind))
      from circle_gone c where c.uid = p_uid and c.back and exists (select 1 from members m where m.code = c.code and m.uid = p_uid)), '[]'::json));
end $$;

-- «Понятно», or the returned circle is in the list again.
create or replace function public.lm_circle_gone_ok(p_uid uuid, p_token text, p_code text, p_back boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  if p_back then delete from circle_gone where uid = p_uid and code = p_code and back;
  else update circle_gone set seen = true where uid = p_uid and code = p_code and not back; end if;
  return found;
end $$;

-- ---------- after 7 days it is erased ----------
create or replace function public._lm_circle_purge() returns int
language plpgsql volatile security definer set search_path = public as $$
declare c text; n int := 0;
begin
  for c in select code from circle_trash where at <= now() - interval '7 days' limit 50 loop
    begin
      delete from circles where code = c; -- messages, files, deeds go with it (on delete cascade)
      n := n + 1;
    exception when others then null; -- one that does not go does not hold the rest
    end;
  end loop;
  delete from circle_gone where at < now() - interval '90 days';
  return n;
end $$;
select cron.unschedule('lm-circle-trash') where exists (select 1 from cron.job where jobname = 'lm-circle-trash');
select cron.schedule('lm-circle-trash', '41 * * * *', $$ select public._lm_circle_purge(); $$);

revoke all on function public._lm_circle_owner(text, uuid), public._lm_circle_purge() from public, anon, authenticated;
grant execute on function public.lm_join(uuid, text, text), public.lm_leave(uuid, text, text), public.lm_circle_leave(uuid, text, text, uuid), public.lm_circle_left(uuid, text, text),
  public.lm_circle_delete(uuid, text, text), public.lm_circle_restore(uuid, text, text), public.lm_circle_gone(uuid, text), public.lm_circle_gone_ok(uuid, text, text, boolean) to anon, authenticated;

select 'circle leave ready' as status;
