-- Living Muslim: robots, test links and the owner's own phone are counted apart from real visitors.
-- Run once in Supabase → SQL Editor, after admin.sql. Safe to run again.
-- Real visitors stay in `visits` (every report keeps working as before); everything else goes to `visits_other`
-- with the reason: robot (automated browser), test (a test link or local copy), dc (a data-centre town), me (owner's phone).

create table if not exists public.visits_other (like public.visits including defaults);
alter table public.visits_other add column if not exists why text not null default '';
alter table public.visits_other add column if not exists host text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.visits_other'::regclass and contype = 'p') then
    alter table public.visits_other add primary key (day, vid, page);
  end if;
end $$;
alter table public.visits_other enable row level security;
revoke all on public.visits_other from anon, authenticated;

create or replace function public.lm_hit2(p_vid text, p_page text, p_ref text, p_utm text, p_country text, p_city text, p_device text, p_lang text, p_host text, p_why text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_vid !~ '^[a-z0-9]{8,40}$' or p_page not in ('landing', 'app', 'guide', 'privacy') then return; end if;
  if coalesce(p_why, '') = '' then
    insert into visits(vid, page, ref, utm, country, city, device, lang)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5))
    on conflict (day, vid, page) do update set hits = visits.hits + 1, last_at = now();
  else
    insert into visits_other(vid, page, ref, utm, country, city, device, lang, why, host)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5), left(p_why, 10), left(coalesce(p_host, ''), 80))
    on conflict (day, vid, page) do update set hits = visits_other.hits + 1, last_at = now();
  end if;
end $$;
revoke all on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) from public;
grant execute on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) to anon, authenticated;

-- What was set aside in the last p_days days, for the owner screen.
create or replace function public.lm_admin_other(p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
declare d0 date := (now() at time zone 'utc')::date - greatest(1, least(coalesce(p_days, 30), 365)) + 1;
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'why', (select coalesce(json_agg(x), '[]') from (select why k, count(distinct vid) n from visits_other where day >= d0 group by 1 order by 2 desc) x),
    'places', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(city, ''), '?') || ', ' || coalesce(nullif(country, ''), '?') k, count(distinct vid) n
                 from visits_other where day >= d0 and why in ('robot', 'dc') group by 1 order by 2 desc limit 10) x));
end $$;
revoke all on function public.lm_admin_other(int) from public;
grant execute on function public.lm_admin_other(int) to authenticated;

-- One time: the 25 one-off landing visits from US data centres on 02.12 (10:40–15:01 Sofia, right after the new
-- domain went live) and the Facebook data centre in Luleå. Moved, not deleted: they stay in visits_other as robot.
with m as (
  delete from public.visits
  where day = '2026-12-02' and page = 'landing' and hits = 1 and first_at < '2026-12-02 11:30+00'
    and (country = 'US' or (country = 'SE' and city = 'Luleå'))
  returning *
)
insert into public.visits_other select m.*, 'robot', '' from m on conflict do nothing;
