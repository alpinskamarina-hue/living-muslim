-- Living Muslim: «Разделы» and «Сервисы» count only real people (23.12.2026, Ильгиз: «Начинай»).
-- Until now the section counter (usage) took everybody: robots walking over the city pages, test links, the owner's
-- phone. In 30 days it had 4 412 browsers, and only 89 of them were known to the visit counter.
-- Now a browser is counted when the visit counter (public/hit.js → visits) knows it as a real visitor; the rest is kept
-- apart in usage_other. If the visit arrives a few seconds later, the browser's rows move to usage by themselves.
-- Every report reads usage as before, so nothing else changes. Also: visits of /services, /investors, /news, /contacts,
-- /rules and /terms are counted.
-- Run once in Supabase → SQL Editor, after visits-svc.sql and usage.sql. Safe to run again. Nothing is deleted:
-- old rows of unconfirmed browsers are moved to usage_other.

create table if not exists public.usage_other (like public.usage including all);
alter table public.usage_other enable row level security;
revoke all on public.usage_other from anon, authenticated;

-- A real visitor: in visits, and not the owner's own phone.
create or replace function public._lm_real(p_vid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from visits where vid = p_vid) and not exists (select 1 from visits_other where vid = p_vid and why = 'me')
$$;
revoke all on function public._lm_real(text) from public, anon, authenticated;
create index if not exists visits_other_vid on public.visits_other (vid);

create or replace function public.lm_use(p_vid text, p_items jsonb, p_bid text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare today date := (now() at time zone 'utc')::date; rows int; is_real boolean;
begin
  if p_vid !~ '^[a-z0-9]{8,40}$' or jsonb_typeof(p_items) <> 'array' then return; end if;
  if p_bid is not null then
    if p_bid !~ '^[a-z0-9]{6,40}$' then return; end if;
    insert into usage_batches(id) values (p_vid || ':' || p_bid) on conflict do nothing;
    if not found then return; end if;
    if random() < 0.02 then delete from usage_batches where at < now() - interval '7 days'; end if;
  end if;
  -- One device cannot fill the table: at most 300 rows a day.
  select (select count(*) from usage where day = today and vid = p_vid) + (select count(*) from usage_other where day = today and vid = p_vid) into rows;
  if rows >= 300 then return; end if;
  is_real := _lm_real(p_vid);
  if is_real then
    insert into usage(day, vid, sec, act, n)
    select x.d, p_vid, x.s, x.a, least(greatest(x.n, 1), 5000)
    from (
      select (e ->> 'd')::date d, e ->> 's' s, e ->> 'a' a, (e ->> 'n')::int n
      from jsonb_array_elements(p_items) with ordinality t(e, i)
      where i <= 60 and (e ->> 'd') ~ '^\d{4}-\d{2}-\d{2}$' and (e ->> 's') ~ '^[a-z0-9_:-]{1,48}$'
        and (e ->> 'a') ~ '^[A-Za-z0-9_:.-]{1,60}$' and (e ->> 'n') ~ '^\d{1,6}$' and e ->> 's' not in ('cycle', 'period')
    ) x
    where x.d between today - 2 and today
    on conflict (day, vid, sec, act) do update set n = least(usage.n + excluded.n, 100000);
  else
    insert into usage_other(day, vid, sec, act, n)
    select x.d, p_vid, x.s, x.a, least(greatest(x.n, 1), 5000)
    from (
      select (e ->> 'd')::date d, e ->> 's' s, e ->> 'a' a, (e ->> 'n')::int n
      from jsonb_array_elements(p_items) with ordinality t(e, i)
      where i <= 60 and (e ->> 'd') ~ '^\d{4}-\d{2}-\d{2}$' and (e ->> 's') ~ '^[a-z0-9_:-]{1,48}$'
        and (e ->> 'a') ~ '^[A-Za-z0-9_:.-]{1,60}$' and (e ->> 'n') ~ '^\d{1,6}$' and e ->> 's' not in ('cycle', 'period')
    ) x
    where x.d between today - 2 and today
    on conflict (day, vid, sec, act) do update set n = least(usage_other.n + excluded.n, 100000);
  end if;
end $$;
revoke all on function public.lm_use(text, jsonb, text) from public;
grant execute on function public.lm_use(text, jsonb, text) to anon, authenticated;

create or replace function public.lm_hit2(p_vid text, p_page text, p_ref text, p_utm text, p_country text, p_city text, p_device text, p_lang text, p_host text, p_why text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_vid !~ '^[a-z0-9]{8,40}$' or p_page not in ('landing', 'app', 'guide', 'privacy', 'blog',
      'halal', 'prayer', 'qibla', 'mosques', 'zakat', 'quran', 'azkar', 'khutba', 'courses', 'course', 'new', 'food', 'umrah', 'basket', 'books',
      'ramadan', 'arabic', 'english', 'workout', 'ask', 'nikah', 'dua', 'namaz', 'test-umrah', 'test-salah', 'test-hard',
      'services', 'investors', 'news', 'contacts', 'rules', 'terms') then return; end if;
  if coalesce(p_why, '') = '' then
    insert into visits(vid, page, ref, utm, country, city, device, lang)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5))
    on conflict (day, vid, page) do update set hits = visits.hits + 1, last_at = now(),
      utm = case when visits.utm = '' then excluded.utm else visits.utm end;
    -- A real person: what this browser opened before the visit arrived goes to the reports.
    if exists (select 1 from usage_other where vid = p_vid) and _lm_real(p_vid) then
      with m as (delete from usage_other where vid = p_vid returning *)
      insert into usage(day, vid, sec, act, n) select day, vid, sec, act, n from m
      on conflict (day, vid, sec, act) do update set n = least(usage.n + excluded.n, 100000);
    end if;
  else
    insert into visits_other(vid, page, ref, utm, country, city, device, lang, why, host)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5), left(p_why, 10), left(coalesce(p_host, ''), 80))
    on conflict (day, vid, page) do update set hits = visits_other.hits + 1, last_at = now();
  end if;
end $$;
revoke all on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) from public;
grant execute on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) to anon, authenticated;

-- One time: rows of browsers that were never confirmed go to usage_other.
with m as (
  delete from public.usage u
  where not exists (select 1 from public.visits v where v.vid = u.vid)
     or exists (select 1 from public.visits_other o where o.vid = u.vid and o.why = 'me')
  returning *
)
insert into public.usage_other as t (day, vid, sec, act, n) select day, vid, sec, act, n from m
on conflict (day, vid, sec, act) do update set n = least(t.n + excluded.n, 100000);

select (select count(distinct vid) from public.usage) as people, (select count(distinct vid) from public.usage_other) as apart;
