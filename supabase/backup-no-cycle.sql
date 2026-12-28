-- «Мой цикл» stays on the phone (28.12.2026): the app no longer puts it into the cloud copy (src/sync.ts, forCloud).
-- This takes it out of the copies saved before, also of those whose owners do not open the app any more. Nothing else changes.
-- Run once in Supabase → SQL Editor, after the new version is on the site. Safe to run again.
update public.lm_backup b set data = jsonb_set(
    (b.data - 'sis') || case when b.data #> '{ramadan,fasts}' is not null and jsonb_typeof(b.data #> '{ramadan,fasts}') = 'object'
      then jsonb_build_object('ramadan', jsonb_set(b.data -> 'ramadan', '{fasts}',
        coalesce((select jsonb_object_agg(k, case when v = '"period"'::jsonb then '"other"'::jsonb else v end) from jsonb_each(b.data #> '{ramadan,fasts}') f(k, v)), '{}'::jsonb)))
      else '{}'::jsonb end,
    '{__sync,c}', coalesce((select jsonb_object_agg(k, v) from jsonb_each(case when jsonb_typeof(b.data #> '{__sync,c}') = 'object' then b.data #> '{__sync,c}' else '{}'::jsonb end) c(k, v)
      where k !~ ('^sis(' || chr(31) || '|#|$)')), '{}'::jsonb), false)
where b.data ? 'sis' or b.data #>> '{ramadan,fasts}' like '%"period"%'
   or exists (select 1 from jsonb_object_keys(case when jsonb_typeof(b.data #> '{__sync,c}') = 'object' then b.data #> '{__sync,c}' else '{}'::jsonb end) k where k ~ ('^sis(' || chr(31) || '|#|$)'));

select count(*) as copies, count(*) filter (where data ? 'sis') as with_cycle from public.lm_backup;
