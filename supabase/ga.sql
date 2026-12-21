-- Living Muslim: weekly Google Analytics summary for the owner («Для владельца» → Аналитика).
-- Run once in Supabase → SQL Editor, after admin.sql and push.sql (uses lm_admins/_lm_is_admin, lm_config push_secret).
-- /api/push-tick fetches last week's numbers from the GA Data API every Monday at 07:00 Amsterdam and saves them here;
-- the owner can also press «Обновить» (same API, checked with lm_is_admin). Only totals, no people.

create table if not exists public.ga_weekly (
  week date primary key,            -- Monday of the week (Amsterdam)
  data jsonb not null,
  partial boolean not null default false, -- the week was not over when fetched
  at timestamptz not null default now()
);
alter table public.ga_weekly enable row level security;
revoke all on public.ga_weekly from anon, authenticated;

-- Server side: save one week (checked with the push secret).
create or replace function public.lm_ga_save(p_secret text, p_week date, p_data jsonb, p_partial boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return false; end if;
  insert into ga_weekly(week, data, partial, at) values (p_week, p_data, p_partial, now())
  on conflict (week) do update set data = excluded.data, partial = excluded.partial, at = now();
  return true;
end $$;
revoke all on function public.lm_ga_save(text, date, jsonb, boolean) from public;
grant execute on function public.lm_ga_save(text, date, jsonb, boolean) to anon;

-- Server side: is a finished week already saved? (the Monday job runs once)
create or replace function public.lm_ga_has(p_secret text, p_week date)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_secret is distinct from (select val from lm_config where key = 'push_secret') then true
    else exists (select 1 from ga_weekly where week = p_week and not partial) end;
$$;
revoke all on function public.lm_ga_has(text, date) from public;
grant execute on function public.lm_ga_has(text, date) to anon;

-- Owner: the last 26 weeks, newest first, each with our own visitor count for the same days.
create or replace function public.lm_admin_ga()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'week', g.week, 'data', g.data, 'partial', g.partial, 'at', g.at,
      'own', (select count(distinct v.vid) from visits v where v.day between g.week and g.week + 6)
    ) order by g.week desc)
    from (select * from ga_weekly order by week desc limit 26) g
  ), '[]'::jsonb);
end $$;
revoke all on function public.lm_admin_ga() from public;
grant execute on function public.lm_admin_ga() to authenticated;
