-- Living Muslim: the halal scanner's history on any phone (04.12.2026, «Халяль-сканер отдельным сервисом»).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Run after halal.sql.
-- Only for people who signed in; one row per person and product, the last 200 checks are kept.
-- Stored: barcode, product name, colour of the answer and its short words. No photos, nothing else.

create table if not exists public.lm_halal_hist (
  user_id uuid not null,
  code text not null check (code ~ '^[0-9]{8,14}$'),
  name text not null default '',
  v text not null default '' check (v in ('green', 'red', 'yellow', 'clean', 'unknown', '')),
  why text not null default '',
  at timestamptz not null default now(),
  primary key (user_id, code)
);
alter table public.lm_halal_hist enable row level security;
revoke all on public.lm_halal_hist from anon, authenticated;
create index if not exists lm_halal_hist_at on public.lm_halal_hist (user_id, at desc);

-- Add or refresh one checked product.
create or replace function public.lm_halal_hist_add(p_code text, p_name text, p_v text, p_why text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then return json_build_object('error', 'signin'); end if;
  if p_code !~ '^[0-9]{8,14}$' or coalesce(p_v, '') not in ('green', 'red', 'yellow', 'clean', 'unknown', '') then return json_build_object('error', 'bad'); end if;
  insert into lm_halal_hist (user_id, code, name, v, why, at) values (u, p_code, left(coalesce(p_name, ''), 120), coalesce(p_v, ''), left(coalesce(p_why, ''), 160), now())
    on conflict (user_id, code) do update set name = excluded.name, v = excluded.v, why = excluded.why, at = now();
  delete from lm_halal_hist where user_id = u and code in (select code from lm_halal_hist where user_id = u order by at desc offset 200);
  return json_build_object('ok', true);
end $$;
revoke all on function public.lm_halal_hist_add(text, text, text, text) from public;
grant execute on function public.lm_halal_hist_add(text, text, text, text) to authenticated;

-- The person's own list, newest first.
create or replace function public.lm_halal_hist_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('code', code, 'n', name, 'v', v, 'why', why, 't', (extract(epoch from at) * 1000)::bigint) order by at desc), '[]'::json)
  from (select * from lm_halal_hist where user_id = auth.uid() order by at desc limit 200) h;
$$;
revoke all on function public.lm_halal_hist_list() from public;
grant execute on function public.lm_halal_hist_list() to authenticated;
