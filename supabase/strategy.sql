-- «Стратегия» (28.12.2026, макет /mnt/project-files/ai-strategy/mockup.png утверждён): раздел Штаба, src/strategy.ts.
-- The plan itself is in the code; here are only the marks of Ильгиз: 'i:2.6' one point (done, date, note, given to whom),
-- 'm:2027-01' the review of a month, 'n:links' a number he writes in. One row per key, so two open tabs do not overwrite each other.
-- Only the super-admin reads and writes. Run once in the SQL editor. Safe to run again.

create table if not exists public.lm_strategy (
  k text primary key,
  v jsonb not null,
  at timestamptz not null default now()
);
alter table public.lm_strategy enable row level security;
revoke all on public.lm_strategy from public, anon, authenticated;

create or replace function public.lm_strategy_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from lm_strategy);
end $$;

-- null removes the mark: the point is again as in the plan.
create or replace function public.lm_strategy_set(p_k text, p_v jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if p_k is null or p_k !~ '^(i:[1-9]\.[0-9]{1,2}|m:[0-9]{4}-[0-9]{2}|n:[a-z]{1,20})$' then raise exception 'bad key'; end if;
  if p_v is null or jsonb_typeof(p_v) = 'null' then delete from lm_strategy where k = p_k; return true; end if;
  if jsonb_typeof(p_v) <> 'object' or length(p_v::text) > 20000 then raise exception 'bad value'; end if;
  insert into lm_strategy(k, v, at) values (p_k, p_v, now()) on conflict (k) do update set v = excluded.v, at = now();
  return true;
end $$;

revoke all on function public.lm_strategy_get(), public.lm_strategy_set(text, jsonb) from public, anon;
grant execute on function public.lm_strategy_get(), public.lm_strategy_set(text, jsonb) to authenticated;

select 'strategy ready' as ok;
