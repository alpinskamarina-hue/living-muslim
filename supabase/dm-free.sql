-- Living Muslim: everyone who has a nick writes to everyone (27.12.2026, решение Ильгиза: «любой, кто зарегистрировался,
-- сделал ник, может друг другу писать… сестра, если захочет, меняет это в настройках»). Paste into Supabase → SQL Editor, Run.
-- Safe to run again. RUN IT AGAIN after dm.sql, intents.sql, profile-path.sql, seek.sql or location.sql: they hold older versions.
--
-- Gone: a request with a topic first, a common circle, «брат и сестра только по делу», a day of waiting after signing up.
-- Stays: a person's own settings («Личные сообщения», «Только от сестёр»), blocks, 3 reports close the DMs, 10 new chats a day,
-- no links or files before the first answer, calls after both have written.

-- Has this person closed themselves to that one? '' = open.
create or replace function public._lm_dm_shut(a uuid, b uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare ua users; ub users; near boolean;
begin
  select * into ua from users where uid = a;
  select * into ub from users where uid = b;
  if ua.uid is null or ub.uid is null then return 'closed'; end if;
  if ub.gender = 'f' and ua.gender is distinct from 'f' and (ub.sisters_only or not ub.dm_bro) then return 'sister'; end if;
  near := cardinality(_lm_shared_real(a, b)) > 0;
  if near then return case when ub.dm_circles = 'none' then 'closed' else '' end; end if;
  if ub.ask_from = 'none' then return 'closed'; end if;
  if ub.ask_from = 'circles' then return 'circles'; end if;
  return '';
end $$;
revoke all on function public._lm_dm_shut(uuid, uuid) from public, anon, authenticated;

create or replace function public._lm_dm_mode(a uuid, b uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare ua users; ub users; near boolean;
begin
  if a = b then return 'self'; end if;
  if _lm_blocked(a, b) then return 'closed'; end if;
  select * into ua from users where uid = a;
  select * into ub from users where uid = b;
  if ua.uid is null or ub.uid is null then return 'closed'; end if;
  if ua.dm_locked then return 'locked'; end if;
  if _lm_dm_shut(a, b) <> '' then return 'closed'; end if;
  near := cardinality(_lm_shared_real(a, b)) > 0;
  if near and ub.dm_circles = 'ask' then return 'ask'; end if;
  if not near and (ua.nick is null or ub.nick is null) then return 'ask'; end if;  -- without a nick: a request, as before
  return 'direct';
end $$;
revoke all on function public._lm_dm_mode(uuid, uuid) from public, anon, authenticated;

-- A request («Откликнуться», or to someone who asked for requests): any topic, any two people, unless one closed themselves.
create or replace function public._lm_can_ask(a uuid, b uuid, k text) returns text
language plpgsql stable security definer set search_path = public as $$
declare why text;
begin
  if a = b then return 'self'; end if;
  if _lm_blocked(a, b) then return 'closed'; end if;
  if (select dm_locked from users where uid = a) then return 'locked'; end if;
  why := _lm_dm_shut(a, b);
  if why in ('sister') then return why; end if;
  -- about something they published in «Сейчас ищу»: allowed when I can see it
  if k in ('umrah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help')
    and exists (select 1 from intents i where i.uid = b and i.kind = k and _lm_in_sees(a, i)) then return 'ok'; end if;
  if why <> '' then return why; end if;
  if exists (select 1 from person_asks where from_uid = a and to_uid = b and status = 'no' and coalesce(answered, created) > now() - interval '30 days') then return 'later'; end if;
  return 'ok';
end $$;
revoke all on function public._lm_can_ask(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.lm_dm_open(p_uid uuid, p_token text, p_other uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare mode text; c text; t text;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  select d.code into c from dms d where least(d.a, d.b) = least(p_uid, p_other) and greatest(d.a, d.b) = greatest(p_uid, p_other)
    and exists (select 1 from members m where m.code = d.code and m.uid = p_uid);
  if c is not null and not _lm_blocked(p_uid, p_other) then
    delete from dm_prefs where code = c and uid = p_uid;
    return json_build_object('code', c, 'title', (select title from members where code = c and uid = p_uid));
  end if;
  mode := _lm_dm_mode(p_uid, p_other);
  if mode <> 'direct' then return json_build_object('error', mode); end if;
  if (select count(*) from dms where a = p_uid and created > now() - interval '1 day') >= 10 then return json_build_object('error', 'slow'); end if;
  select m.title into t from members m where m.uid = p_uid and m.code = (_lm_shared_real(p_uid, p_other))[1];
  c := _lm_dm_make(p_uid, p_other, case when coalesce(t, '') = '' then '' else 'c:' || t end);
  return json_build_object('code', c, 'title', (select title from members where code = c and uid = p_uid));
end $$;

-- location.sql + «dm_shut»: she switched brothers off before answering this one, so he cannot go on writing.
create or replace function public._lm_dm_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare d dms; o uuid; answered boolean;
begin
  select * into d from dms where code = new.code;
  if d.code is null or new.kind = 'event' or coalesce(new.ref->>'t', '') = 'ask' then return new; end if;
  o := case when d.a = new.uid then d.b else d.a end;
  if _lm_blocked(new.uid, o) then raise exception 'dm_blocked'; end if;
  if (select dm_locked from users where uid = new.uid) then raise exception 'dm_locked'; end if;
  answered := exists (select 1 from chat_msgs m where m.code = new.code and m.uid = o and m.kind <> 'event')
    or exists (select 1 from person_asks a where a.code = new.code and a.status = 'yes');  -- she accepted his request
  if not answered and _lm_dm_shut(new.uid, o) = 'sister' then raise exception 'dm_shut'; end if;
  if not answered
    and (new.kind in ('photo', 'file') or coalesce(new.ref->>'t', '') = 'loc'
      or coalesce(new.body, '') ~* '(https?://|www\.|t\.me/|wa\.me/|\m[a-z0-9-]+\.(com|ru|net|org|io|me|app|link)\M)') then
    raise exception 'dm_first';
  end if;
  return new;
end $$;
revoke all on function public._lm_dm_guard() from public, anon, authenticated;

select 'dm free ready' as status;
