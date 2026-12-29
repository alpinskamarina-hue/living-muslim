-- «Детские игры» (27.12.2026): closed for now, access by nick. The owner picks a person, the games open for their profile at once
-- and an invitation comes to them in «Личные»; the button in it opens the games with no sign-in.
-- 29.12.2026: open to everybody, see kids-games-open.sql; this file keeps the tables and the keys.
-- Run after nicks.sql, dm.sql and admin.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Then the key of the game: insert into lm_games_keys(id, key) values ('city', '<the key>'). It is not kept in the repository.

create table if not exists public.lm_games_people (
  uid uuid primary key references public.users(uid) on delete cascade,
  added_at timestamptz not null default now(),
  sent_at timestamptz,
  seen_at timestamptz
);
alter table public.lm_games_people enable row level security;
revoke all on public.lm_games_people from public, anon, authenticated;

-- The keys of the games: they lie encrypted in public/games-data (the repository is public). Filled by hand, never from the repository.
create table if not exists public.lm_games_keys (id text primary key, key text not null check (length(key) = 44));
alter table public.lm_games_keys enable row level security;
revoke all on public.lm_games_keys from public, anon, authenticated;

create or replace function public._lm_games_keys() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(id, key), '{}'::json) from lm_games_keys;
$$;

-- The owner, by the email he is signed in with.
create or replace function public.lm_games_me() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(_lm_is_admin(), false) then return json_build_object('ok', false); end if;
  return json_build_object('ok', true, 'owner', true, 'keys', _lm_games_keys());
end $$;

-- May I enter, as the profile of this device? p_peek: only yes or no (the tile in «Сервисы»), not counted as a visit.
create or replace function public.lm_games_open(p_uid uuid, p_token text, p_peek boolean default false) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) or not exists (select 1 from lm_games_people where uid = p_uid) then return json_build_object('ok', false); end if;
  if p_peek then return json_build_object('ok', true); end if;
  update lm_games_people set seen_at = now() where uid = p_uid;
  return json_build_object('ok', true, 'owner', false, 'keys', _lm_games_keys());
end $$;

-- The owner's own profile: the one tied to the email he is signed in with.
create or replace function public._lm_games_owner() returns uuid
language sql stable security definer set search_path = public as $$
  select uid from users where auth_id = auth.uid() and _lm_is_admin() limit 1;
$$;

-- People by the first letters of a nick, with the privacy rules of lm_find.
create or replace function public.lm_games_find(p_q text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := _lm_games_owner(); g text; q text := lower(regexp_replace(btrim(coalesce(p_q, '')), '^@', ''));
begin
  if me is null or q !~ '^[a-z0-9_.]{2,20}$' then return '[]'::json; end if;
  select gender into g from users where uid = me;
  return coalesce((select json_agg(x) from (
    select u.uid, u.name, u.nick, u.color, u.avatar, exists (select 1 from lm_games_people p where p.uid = u.uid) as have
    from users u
    where u.nick is not null and u.uid <> me and starts_with(lower(u.nick), q) and not _lm_blocked(me, u.uid)
      and (u.findable or cardinality(_lm_shared(me, u.uid)) > 0) and (not u.sisters_only or g = 'f')
    order by (lower(u.nick) = q) desc, length(u.nick), u.nick limit 6) x), '[]'::json);
end $$;

-- Opens the games for a person and writes to them in «Личные». Again for the same person: sends the invitation once more.
-- {"r": "ok", "sent": false}: the access is open, but their settings do not let him write, so nothing was sent.
create or replace function public.lm_games_invite(p_to uuid) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := _lm_games_owner(); c text; ok boolean := false; last timestamptz;
begin
  if not _lm_is_admin() then return json_build_object('r', 'no'); end if;
  if me is null then return json_build_object('r', 'me'); end if;
  if p_to is null or p_to = me or not exists (select 1 from users where uid = p_to) or _lm_blocked(me, p_to) then return json_build_object('r', 'who'); end if;
  if (select count(*) from lm_games_people) >= 500 then return json_build_object('r', 'full'); end if;
  insert into lm_games_people(uid) values (p_to) on conflict do nothing;
  select sent_at into last from lm_games_people where uid = p_to for update;
  if last > now() - interval '1 minute' then return json_build_object('r', 'ok', 'sent', true); end if;
  if exists (select 1 from dms d join members m on m.code = d.code and m.uid = p_to where least(d.a, d.b) = least(me, p_to) and greatest(d.a, d.b) = greatest(me, p_to))
     or _lm_dm_mode(me, p_to) = 'direct' or _lm_can_ask(me, p_to, 'study') = 'ok' then
    begin
      c := _lm_dm_make(me, p_to, 'game');
      insert into chat_msgs(code, uid, kind, body, ref) values (c, me, 'text',
        'Ас-саляму алейкум! Тебе открыта детская игра «Город света». Попробуйте с ребёнком.', '{"t": "game"}'::jsonb);
      update lm_games_people set sent_at = now() where uid = p_to;
      ok := true;
    exception when raise_exception then ok := false; -- the rules of «Личные» (dm.sql) refused
    end;
  end if;
  return json_build_object('r', 'ok', 'sent', ok);
end $$;

create or replace function public.lm_games_people() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(json_agg(json_build_object('uid', u.uid, 'name', u.name, 'nick', u.nick, 'color', u.color, 'avatar', u.avatar, 'sent', p.sent_at, 'seen', p.seen_at) order by p.added_at desc), '[]'::json)
    from lm_games_people p join users u on u.uid = p.uid);
end $$;

create or replace function public.lm_games_drop(p_to uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return 'no'; end if;
  delete from lm_games_people where uid = p_to;
  return 'ok';
end $$;

revoke all on function public._lm_games_owner(), public._lm_games_keys() from public, anon, authenticated;
revoke all on function public.lm_games_me(), public.lm_games_open(uuid, text, boolean), public.lm_games_find(text), public.lm_games_invite(uuid), public.lm_games_people(), public.lm_games_drop(uuid) from public, anon;
grant execute on function public.lm_games_open(uuid, text, boolean) to anon, authenticated;
grant execute on function public.lm_games_me(), public.lm_games_find(text), public.lm_games_invite(uuid), public.lm_games_people(), public.lm_games_drop(uuid) to authenticated;

select 'kids games ready' as status;
