-- Living Muslim: «Обращения» — помощник повторял одну и ту же новость «мы это починили» (27.12.2026).
-- The live database had two lm_fb_seen functions, (bigint[]) from the first draft and (jsonb). With the same argument
-- name the API cannot choose between them and answers with an error, so «delivered» was never kept.
-- Run once in Supabase → SQL Editor. Removes only the old copy; no rows are changed. Safe to run again.
drop function if exists public.lm_fb_seen(bigint[]);
notify pgrst, 'reload schema';

select 'feedback-seen-fix ready' as ok;
