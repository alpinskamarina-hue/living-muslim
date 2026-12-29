-- «Детские игры» for everybody, free for now (29.12.2026, Ильгиз: «игры полностью для всех, без приглашения», «Пока всё бесплатно для всех»).
-- Anyone gets the keys of the games, with or without a profile. The older lm_games_open (by invitation) stays as it was for pages opened before the release.
-- Run after kids-games.sql and svc-people.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- When the payment is switched on (GAMES_PAY_ON in src/kidsGames.ts), kids-games-pay.sql puts its own lm_games_all in place of this one. Do not run this file after that.

create or replace function public.lm_games_all(p_uid uuid default null, p_token text default null) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('ok', true, 'owner', false, 'paid', false, 'keys', _lm_games_keys());
$$;
revoke all on function public.lm_games_all(uuid, text) from public;
grant execute on function public.lm_games_all(uuid, text) to anon, authenticated;

-- Open to all, so counted with the other services («Чаще всего открывают»). The same list as in svc-people.sql.
create or replace function public._lm_svc_ids() returns text[] language sql immutable as $$
  select array['prayer', 'quran', 'azkar', 'dua', 'qibla', 'mosques', 'tasbih', 'khutba', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'english',
    'videos', 'books', 'mentor', 'new', 'tests', 'nikah', 'basket', 'halal', 'food', 'workout', 'quit', 'focus', 'games'] $$;
revoke all on function public._lm_svc_ids() from public, anon, authenticated;

select 'kids games open ready' as status;
