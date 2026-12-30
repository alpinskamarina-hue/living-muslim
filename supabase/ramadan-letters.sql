-- «Расписание Рамадана на почту» (30.12.2026): a consent of its own, for the three letters of Ramadan and nothing else.
-- Run once in Supabase → SQL Editor, after mail-letters.sql and mail-yes.sql. Safe to run again. Changes no existing consent.
-- If mail-letters.sql or mail-yes.sql is ever run again, run this one after them.
--   ram — null: not asked for; '' : asked for, the city is not known; otherwise the city from the page (moscow, kazan…).
-- The letters themselves live in mail_fridays, like the Friday ones: a draft with «r» in it, sent only after «Отправить» in Штаб.

alter table public.mail_prefs add column if not exists ram text;
alter table public.mail_prefs add column if not exists ram_at timestamptz;

create or replace function public.lm_mail_me() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('news', coalesce(m.news, false), 'remind', coalesce(m.remind, false), 'back', coalesce(m.back, true), 'stopped', m.stopped_at is not null, 'ram', m.ram)
  from (select 1) o left join mail_prefs m on m.email = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
revoke all on function public.lm_mail_me() from public, anon;
grant execute on function public.lm_mail_me() to authenticated;

-- «Прислать на почту» on the page of Ramadan, by a signed-in person. Turns on only these letters.
create or replace function public.lm_mail_ramadan(p jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); e text := lower(coalesce(auth.jwt() ->> 'email', '')); c text;
begin
  if a is null or e = '' or p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 1000 then return null; end if;
  c := case when p ->> 'city' ~ '^[a-z0-9-]{2,40}$' then p ->> 'city' else '' end;
  insert into mail_prefs(email, auth_id, why) values (e, a, 'other') on conflict (email) do nothing;
  update mail_prefs m set auth_id = a, ram = c, ram_at = now(), stopped_at = null, updated = now(),
    lang = case when p ->> 'lang' in ('ru', 'en') then p ->> 'lang' else m.lang end,
    tz = case when p ->> 'tz' ~ '^[A-Za-z0-9_+/-]{2,40}$' then p ->> 'tz' else m.tz end,
    name = case when m.name = '' then left(trim(coalesce(p ->> 'name', '')), 40) else m.name end,
    -- no word about «брат» or «сестра» yet: the wording without a request to pray
    she = case when jsonb_typeof(p -> 'she') = 'boolean' then (p ->> 'she')::boolean when m.seen is null then true else m.she end
  where m.email = e;
  return lm_mail_me();
end $$;
revoke all on function public.lm_mail_ramadan(jsonb) from public, anon;
grant execute on function public.lm_mail_ramadan(jsonb) to authenticated;

-- For the sender: + ram.
create or replace function public.lm_mail_list(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(json_agg(json_build_object('email', m.email, 'tok', m.tok, 'remind', m.remind, 'news', m.news, 'back', m.back, 'friday', m.friday, 'other', m.other, 'ram', m.ram,
      'lang', coalesce(nullif(m.lang, ''), (select c.lang from lm_consent c where c.user_id = u.id and c.lang <> '' order by c.at desc limit 1), 'ru'),
      'tz', m.tz, 'name', coalesce(nullif(m.name, ''), u.raw_user_meta_data ->> 'name', ''), 'she', m.she, 'seen', m.seen, 'sent', m.sent)), '[]'::json)
    from mail_prefs m join auth.users u on lower(u.email) = m.email and u.email_confirmed_at is not null
    where m.remind or m.news or m.ram is not null);
end $$;

-- The same as in mail-letters.sql, and a letter of Ramadan also goes to those who asked only for these.
create or replace function public.lm_mail_claim(p_secret text, p_email text, p_key text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare f boolean := p_key like 'fri:%'; r boolean := false;
begin
  if not _lm_secret_ok(p_secret) or coalesce(p_key, '') = '' then return false; end if;
  perform pg_advisory_xact_lock(hashtext('lm_mail_claim'));
  if (select count(*) from mail_prefs where last_sent >= date_trunc('day', now())) >= 200 then return false; end if;
  if f then
    select d ? 'r' into r from mail_fridays where day = substr(p_key, 5)::date and st = 'ok';
    if not found then return false; end if;
  end if;
  update mail_prefs m set last_sent = now(), sent = (select coalesce(jsonb_agg(v order by n), '[]'::jsonb) from (
      select v, n from jsonb_array_elements(m.sent || to_jsonb(p_key)) with ordinality x(v, n) order by n desc limit 30) k)
    where m.email = p_email and not (m.sent ? p_key)
      and case when f then (m.remind and m.friday) or m.news or (r and m.ram is not null) else m.remind and m.back end;
  if not found then return false; end if;
  if f then update mail_fridays set sent = sent + 1 where day = substr(p_key, 5)::date; end if;
  return true;
end $$;

-- «Отписаться» stops these letters too.
create or replace function public.lm_mail_click(p_tok text, p_act text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r mail_prefs;
begin
  if p_tok !~ '^[0-9a-f]{32}$' then return null; end if;
  if p_act = 'stop' then
    update mail_prefs set remind = false, news = false, ram = null, stopped_at = now(), updated = now(),
      remind_at = case when remind then now() else remind_at end, news_at = case when news then now() else news_at end where tok = p_tok returning * into r;
  elsif p_act = 'fri' then       -- only makes it rarer: never turns on what is off
    update mail_prefs set back = false, updated = now() where tok = p_tok and remind returning * into r;
  elsif p_act = 'month' then
    update mail_prefs set news = true, news_at = case when news then news_at else now() end, remind = false, remind_at = now(), updated = now() where tok = p_tok and remind returning * into r;
  end if;
  if r.email is null then select * into r from mail_prefs where tok = p_tok; end if;
  if r.email is null then return null; end if;
  return json_build_object('remind', r.remind, 'news', r.news, 'back', r.back, 'lang', r.lang);
end $$;

-- Штаб: + how many asked for the letters of Ramadan.
create or replace function public.lm_admin_letters(p_day date default null, p_act text default null, p_d jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if p_day is not null and p_act in ('ok', 'skip', 'wait', 'save') then
    if p_d is not null and (jsonb_typeof(p_d) <> 'object' or length(p_d::text) > 8000) then return null; end if;
    update mail_fridays set d = case when sent = 0 then coalesce(p_d, d) else d end,
      st = case when p_act = 'save' then st else p_act end, ok_at = case when p_act = 'ok' then now() else ok_at end
    where day = p_day;
  end if;
  return json_build_object(
    'list', (select coalesce(json_agg(x order by x.day desc), '[]'::json) from (select day, d, st, sent from mail_fridays order by day desc limit 4) x),
    'week', (select count(*) from mail_prefs m join auth.users u on lower(u.email) = m.email and u.email_confirmed_at is not null where m.remind),
    'month', (select count(*) from mail_prefs m join auth.users u on lower(u.email) = m.email and u.email_confirmed_at is not null where m.news and not m.remind),
    'ram', (select count(*) from mail_prefs m join auth.users u on lower(u.email) = m.email and u.email_confirmed_at is not null where m.ram is not null),
    'stopped', (select count(*) from mail_prefs where stopped_at is not null));
end $$;

revoke all on function public.lm_mail_list(text), public.lm_mail_claim(text, text, text), public.lm_mail_click(text, text), public.lm_admin_letters(date, text, jsonb) from public;
grant execute on function public.lm_mail_list(text), public.lm_mail_claim(text, text, text), public.lm_mail_click(text, text) to anon;
revoke all on function public.lm_admin_letters(date, text, jsonb) from anon;
grant execute on function public.lm_admin_letters(date, text, jsonb) to authenticated;

select 'ramadan-letters ready' as r;
