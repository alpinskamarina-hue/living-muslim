-- «Работа» (30.12.2026): the store counts how many people open it, without names. Who looks for a job is their own business, so it
-- is private: never kept by account. Adds to the lists as they are now, so the order with other files does not matter.
-- Run after svc-people.sql. Safe to run twice, deletes nothing. The ads themselves are not kept in the base at all.
do $do$
declare a text[] := public._lm_svc_ids(); p text[] := public._lm_svc_private();
begin
  if not ('jobs' = any (a)) then
    execute format('create or replace function public._lm_svc_ids() returns text[] language sql immutable as $f$ select %L::text[] $f$', a || 'jobs'::text);
  end if;
  if not ('jobs' = any (p)) then
    execute format('create or replace function public._lm_svc_private() returns text[] language sql immutable as $f$ select %L::text[] $f$', p || 'jobs'::text);
  end if;
end $do$;
revoke all on function public._lm_svc_ids(), public._lm_svc_private() from public, anon, authenticated;
