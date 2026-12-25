-- Письма для тех, кто согласился (25.12.2026): 2-й день, 7-й день и «польза в пятницу». Run once in Supabase → SQL Editor.
-- Safe to run again. Needs mail.sql, hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin), tg-remind.sql (lm_admin_reach).
-- Two different consents, each with its date:
--   news   — «Полезное раз в месяц» (mail.sql): gets the Friday letter once a month, never the letters of day 2 and 7;
--   remind — «Напоминания на почту»: the Friday letter every week and, if the person is away, day 2 and day 7.
-- The Friday letter goes out only after the owner's «Отправить» in Штаб → Аналитика.

alter table public.mail_prefs add column if not exists remind boolean not null default false;
alter table public.mail_prefs add column if not exists remind_at timestamptz;
alter table public.mail_prefs add column if not exists remind_src text not null default '';
alter table public.mail_prefs add column if not exists back boolean not null default true;          -- day 2 and day 7
alter table public.mail_prefs add column if not exists friday boolean not null default true;        -- «Польза в пятницу» in «О чём»
alter table public.mail_prefs add column if not exists other boolean not null default false;        -- reminders also reach the phone or Telegram
alter table public.mail_prefs add column if not exists lang text not null default '';
alter table public.mail_prefs add column if not exists tz text not null default '';
alter table public.mail_prefs add column if not exists name text not null default '';
alter table public.mail_prefs add column if not exists she boolean not null default false;
alter table public.mail_prefs add column if not exists seen date;                                   -- the last day the app was opened
alter table public.mail_prefs add column if not exists tok text not null default replace(gen_random_uuid()::text, '-', '');
alter table public.mail_prefs add column if not exists sent jsonb not null default '[]'::jsonb;
alter table public.mail_prefs add column if not exists last_sent timestamptz;
alter table public.mail_prefs add column if not exists stopped_at timestamptz;
create unique index if not exists mail_prefs_tok on public.mail_prefs(tok);

create table if not exists public.mail_fridays (
  day date primary key,
  d jsonb not null default '{}'::jsonb,
  st text not null default 'wait' check (st in ('wait', 'ok', 'skip')),
  at timestamptz not null default now(),
  ok_at timestamptz,
  sent int not null default 0
);
alter table public.mail_fridays enable row level security;
revoke all on public.mail_fridays from anon, authenticated;

create or replace function public.lm_mail_me() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('news', coalesce(m.news, false), 'remind', coalesce(m.remind, false), 'back', coalesce(m.back, true))
  from (select 1) o left join mail_prefs m on m.email = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
revoke all on function public.lm_mail_me() from public, anon;
grant execute on function public.lm_mail_me() to authenticated;

-- From the app of a signed-in person. With «on»: the switch «Почта» (a new row if needed). Without it: only what the
-- letters need (language, time zone, name, the day the app was opened), and only for someone who already gets letters.
create or replace function public.lm_mail_remind(p jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); e text := lower(coalesce(auth.jwt() ->> 'email', '')); v_on boolean; v_seen date;
begin
  if a is null or e = '' or jsonb_typeof(p) <> 'object' or length(p::text) > 2000 then return null; end if;
  if jsonb_typeof(p -> 'on') = 'boolean' then v_on := (p ->> 'on')::boolean; end if;
  if p ->> 'seen' ~ '^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$' then
    begin v_seen := (p ->> 'seen')::date; exception when others then v_seen := null; end;
    if v_seen > current_date + 1 then v_seen := null; end if;
  end if;
  if v_on then
    insert into mail_prefs(email, auth_id, why) values (e, a, 'other') on conflict (email) do nothing;
  end if;
  update mail_prefs m set
    auth_id = a,
    remind = coalesce(v_on, m.remind),
    remind_at = case when v_on is not null and v_on is distinct from m.remind then now() else m.remind_at end,
    remind_src = case when v_on and not m.remind then left(coalesce(p ->> 'src', ''), 12) else m.remind_src end,
    stopped_at = case when v_on then null else m.stopped_at end,
    back = case when jsonb_typeof(p -> 'back') = 'boolean' then (p ->> 'back')::boolean else m.back end,
    friday = case when jsonb_typeof(p -> 'friday') = 'boolean' then (p ->> 'friday')::boolean else m.friday end,
    other = case when jsonb_typeof(p -> 'other') = 'boolean' then (p ->> 'other')::boolean else m.other end,
    she = case when jsonb_typeof(p -> 'she') = 'boolean' then (p ->> 'she')::boolean else m.she end,
    lang = case when p ->> 'lang' in ('ru', 'en') then p ->> 'lang' else m.lang end,
    tz = case when p ->> 'tz' ~ '^[A-Za-z0-9_+/-]{2,40}$' then p ->> 'tz' else m.tz end,
    name = case when p ? 'name' then left(trim(coalesce(p ->> 'name', '')), 40) else m.name end,
    seen = greatest(m.seen, v_seen),
    updated = now()
  where m.email = e and (v_on is not null or m.remind or m.news);
  return lm_mail_me();
end $$;
revoke all on function public.lm_mail_remind(jsonb) from public, anon;
grant execute on function public.lm_mail_remind(jsonb) to authenticated;

-- For the sender (api/_letters.js): confirmed addresses with a consent.
create or replace function public.lm_mail_list(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(json_agg(json_build_object('email', m.email, 'tok', m.tok, 'remind', m.remind, 'news', m.news, 'back', m.back, 'friday', m.friday, 'other', m.other,
      'lang', coalesce(nullif(m.lang, ''), (select c.lang from lm_consent c where c.user_id = u.id and c.lang <> '' order by c.at desc limit 1), 'ru'),
      'tz', m.tz, 'name', coalesce(nullif(m.name, ''), u.raw_user_meta_data ->> 'name', ''), 'she', m.she, 'seen', m.seen, 'sent', m.sent)), '[]'::json)
    from mail_prefs m join auth.users u on lower(u.email) = m.email and u.email_confirmed_at is not null
    where m.remind or m.news);
end $$;

-- One letter is taken once. Checks the consent again at that moment; at most 200 letters a day (Brevo also sends the
-- sign-in codes, and the free plan has 300 a day for everything).
create or replace function public.lm_mail_claim(p_secret text, p_email text, p_key text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare f boolean := p_key like 'fri:%';
begin
  if not _lm_secret_ok(p_secret) or coalesce(p_key, '') = '' then return false; end if;
  perform pg_advisory_xact_lock(hashtext('lm_mail_claim'));
  if (select count(*) from mail_prefs where last_sent >= date_trunc('day', now())) >= 200 then return false; end if;
  if f and not exists (select 1 from mail_fridays where day = substr(p_key, 5)::date and st = 'ok') then return false; end if;
  update mail_prefs m set last_sent = now(), sent = (select coalesce(jsonb_agg(v order by n), '[]'::jsonb) from (
      select v, n from jsonb_array_elements(m.sent || to_jsonb(p_key)) with ordinality x(v, n) order by n desc limit 30) k)
    where m.email = p_email and not (m.sent ? p_key) and case when f then (m.remind and m.friday) or m.news else m.remind and m.back end;
  if not found then return false; end if;
  if f then update mail_fridays set sent = sent + 1 where day = substr(p_key, 5)::date; end if;
  return true;
end $$;

-- «Писать реже» / «Отписаться» in a letter, without signing in: the key of the letter is the proof.
create or replace function public.lm_mail_click(p_tok text, p_act text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r mail_prefs;
begin
  if p_tok !~ '^[0-9a-f]{32}$' then return null; end if;
  if p_act = 'stop' then
    update mail_prefs set remind = false, news = false, stopped_at = now(), updated = now(),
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

-- The Friday letter: the sender makes a draft on Thursday and reads it on Friday.
create or replace function public.lm_mail_friday(p_secret text, p_day date, p_d jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; r mail_fridays;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_d is not null then
    insert into mail_fridays(day, d) values (p_day, p_d) on conflict (day) do nothing;
    get diagnostics n = row_count;
  end if;
  select * into r from mail_fridays where day = p_day;
  if r.day is null then return null; end if;
  return json_build_object('day', r.day, 'd', r.d, 'st', r.st, 'new', n = 1);
end $$;

-- Штаб → Аналитика, the super-admin only. p_act: ok | skip | wait | save; the text can change until the first letter is sent.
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
    'stopped', (select count(*) from mail_prefs where stopped_at is not null));
end $$;

revoke all on function public.lm_mail_list(text), public.lm_mail_claim(text, text, text), public.lm_mail_click(text, text),
  public.lm_mail_friday(text, date, jsonb), public.lm_admin_letters(date, text, jsonb) from public;
grant execute on function public.lm_mail_list(text), public.lm_mail_claim(text, text, text), public.lm_mail_click(text, text), public.lm_mail_friday(text, date, jsonb) to anon;
revoke all on function public.lm_admin_letters(date, text, jsonb) from anon;
grant execute on function public.lm_admin_letters(date, text, jsonb) to authenticated;

select 'mail-letters ready' as r;
