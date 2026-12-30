-- «Медицина Пророка ﷺ» (30.12.2026): the store counts how many people open it, without names. It is about health, so it is private:
-- never kept by account (lm_svc_opened refuses it). Run after svc-people.sql and kids-games-open.sql. Safe to run twice, deletes nothing.
create or replace function public._lm_svc_ids() returns text[] language sql immutable as $$
  select array['prayer', 'quran', 'azkar', 'dua', 'tibb', 'qibla', 'mosques', 'tasbih', 'khutba', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'english',
    'videos', 'books', 'mentor', 'new', 'tests', 'nikah', 'basket', 'halal', 'food', 'workout', 'quit', 'focus', 'games'] $$;
create or replace function public._lm_svc_private() returns text[] language sql immutable as $$ select array['nikah', 'quit', 'new', 'tests', 'mentor', 'tibb'] $$;
revoke all on function public._lm_svc_ids(), public._lm_svc_private() from public, anon, authenticated;
