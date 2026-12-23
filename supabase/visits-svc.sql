-- Living Muslim: count the pages of the services (/halal, /quran, /new …) in `visits`, with the mark of the link (?src=…).
-- 23.12.2026: until now lm_hit2 dropped them, so the posts of Сафир and Башир that lead to a service always had 0 visits.
-- Run once in Supabase → SQL Editor, after blog-visits.sql. Safe to run again. Only the function changes, no data.
-- Also: a second visit of the same day that comes by a marked link gives its mark to a visit without one.

create or replace function public.lm_hit2(p_vid text, p_page text, p_ref text, p_utm text, p_country text, p_city text, p_device text, p_lang text, p_host text, p_why text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_vid !~ '^[a-z0-9]{8,40}$' or p_page not in ('landing', 'app', 'guide', 'privacy', 'blog',
      'halal', 'prayer', 'qibla', 'mosques', 'zakat', 'quran', 'azkar', 'khutba', 'courses', 'course', 'new', 'food', 'umrah', 'basket', 'books',
      'ramadan', 'arabic', 'english', 'workout', 'ask', 'nikah', 'dua', 'namaz', 'test-umrah', 'test-salah', 'test-hard') then return; end if;
  if coalesce(p_why, '') = '' then
    insert into visits(vid, page, ref, utm, country, city, device, lang)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5))
    on conflict (day, vid, page) do update set hits = visits.hits + 1, last_at = now(),
      utm = case when visits.utm = '' then excluded.utm else visits.utm end;
  else
    insert into visits_other(vid, page, ref, utm, country, city, device, lang, why, host)
    values (left(p_vid, 40), p_page, left(coalesce(p_ref, ''), 80), left(coalesce(p_utm, ''), 60), left(coalesce(p_country, ''), 2),
            left(coalesce(p_city, ''), 60), left(coalesce(p_device, ''), 10), left(coalesce(p_lang, ''), 5), left(p_why, 10), left(coalesce(p_host, ''), 80))
    on conflict (day, vid, page) do update set hits = visits_other.hits + 1, last_at = now();
  end if;
end $$;
revoke all on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) from public;
grant execute on function public.lm_hit2(text,text,text,text,text,text,text,text,text,text) to anon, authenticated;

