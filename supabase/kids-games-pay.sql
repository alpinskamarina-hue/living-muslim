-- «Детские игры» by subscription (27.12.2026, Ильгиз): €2.99 a month or €23.99 a year opens every game, the new ones too; the mosque of
-- «Город света» stays free. Paid with crypto as any service of the store (kind svc, svc 'games'), by card later.
-- Run after kids-games.sql and muallim.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- While the games were free for all (kids-games-open.sql) every key was given out: when the payment starts, encrypt the games with new keys.
-- Then the key of the free game: insert into lm_games_keys(id, key) values ('city-free', '<the key>'). It is not kept in the repository.

-- The same list as in muallim.sql, with the games. The same prices: api/_crypto.js STORE and src/storePrices.json.
create or replace function public._lm_store_eur(p_svc text, p_plan text) returns numeric
language sql immutable as $$
  select case p_svc || ':' || p_plan
    when 'all:m' then 9.99 when 'all:y' then 79.99
    when 'family:m' then 14.99
    when 'nikah:m' then 1.99 when 'nikah:q' then 4.99
    when 'arabic:m' then 2.99 when 'arabic:y' then 23.99
    when 'english:m' then 2.99 when 'english:y' then 23.99
    when 'food:m' then 2.99 when 'food:y' then 23.99
    when 'books:m' then 1.99 when 'books:y' then 15.99
    when 'workout:m' then 1.99 when 'workout:y' then 15.99
    when 'games:m' then 2.99 when 'games:y' then 23.99
    when 'mentor:m' then 9.99 when 'allm:m' then 16.99
    when 'wallet:5' then 5
  end $$;
revoke all on function public._lm_store_eur(text, text) from public, anon, authenticated;

-- Until when the games are paid; null = not paid. «Всё включено» counts, and the Founders Circle too (it gives «Всё включено»).
create or replace function public._lm_games_until(p_uid uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(u) from (
    select until u from svc_grants where uid = p_uid and svc in ('games', 'all', 'family', 'allm')
    union all
    select case when forever then 'infinity'::timestamptz else until end from pro_grants where uid = p_uid and source like 'founder:%') x
  where u > now();
$$;

-- The keys a person gets: every game when it is paid, otherwise only the free ones (id '…-free').
create or replace function public._lm_games_keys_for(p_all boolean) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(id, key), '{}'::json) from lm_games_keys where p_all or id like '%-free';
$$;

-- The owner plays everything; paid/until say whether his own profile has a subscription (he can look at the page as a guest).
create or replace function public.lm_games_me() returns json
language plpgsql stable security definer set search_path = public as $$
declare u timestamptz;
begin
  if not coalesce(_lm_is_admin(), false) then return json_build_object('ok', false); end if;
  u := _lm_games_until(_lm_games_owner());
  return json_build_object('ok', true, 'owner', true, 'paid', u is not null, 'until', nullif(u, 'infinity'), 'keys', _lm_games_keys_for(true));
end $$;

-- Everybody (29.12.2026: no invitation any more): the free games for all, every game for those who have paid. In place of the one of kids-games-open.sql.
create or replace function public.lm_games_all(p_uid uuid default null, p_token text default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare u timestamptz;
begin
  if p_uid is not null and coalesce(_lm_ok(p_uid, p_token), false) then u := _lm_games_until(p_uid); end if;
  return json_build_object('ok', true, 'owner', false, 'paid', u is not null, 'until', nullif(u, 'infinity'), 'keys', _lm_games_keys_for(u is not null));
end $$;

-- For the pages opened before 29.12.2026: by invitation.
create or replace function public.lm_games_open(p_uid uuid, p_token text, p_peek boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare u timestamptz;
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) or not exists (select 1 from lm_games_people where uid = p_uid) then return json_build_object('ok', false); end if;
  if p_peek then return json_build_object('ok', true); end if;
  update lm_games_people set seen_at = now() where uid = p_uid;
  u := _lm_games_until(p_uid);
  return json_build_object('ok', true, 'owner', false, 'paid', u is not null, 'until', nullif(u, 'infinity'), 'keys', _lm_games_keys_for(u is not null));
end $$;

revoke all on function public._lm_games_until(uuid), public._lm_games_keys_for(boolean) from public, anon, authenticated;
revoke all on function public.lm_games_me(), public.lm_games_open(uuid, text, boolean) from public, anon;
revoke all on function public.lm_games_all(uuid, text) from public;
grant execute on function public.lm_games_open(uuid, text, boolean), public.lm_games_all(uuid, text) to anon, authenticated;
grant execute on function public.lm_games_me() to authenticated;

select 'kids games pay ready' as status;
