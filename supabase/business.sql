-- «Исламский бизнес» (30.12.2026): the store counts how many people open it. Not private.
-- Run after tibb.sql. Safe to run twice, deletes nothing.
create or replace function public._lm_svc_ids() returns text[] language sql immutable as $$
  select array['prayer', 'quran', 'azkar', 'dua', 'tibb', 'business', 'qibla', 'mosques', 'tasbih', 'khutba', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'english',
    'videos', 'books', 'mentor', 'new', 'tests', 'nikah', 'basket', 'halal', 'food', 'workout', 'quit', 'focus', 'games'] $$;
revoke all on function public._lm_svc_ids() from public, anon, authenticated;
