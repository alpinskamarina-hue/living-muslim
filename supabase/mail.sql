-- Living Muslim: «Почта в нужный момент» (02.12). Согласие на рассылку с датой (GDPR) и какой момент привёл почту.
-- Вставить в Supabase → SQL Editor и нажать Run. Ничего существующего не меняет и не удаляет. Можно запускать повторно.
--
-- mail_prefs: одна строка на почту.
--   news      — согласие на письма «Полезное раз в месяц» (по умолчанию нет), news_at — когда дано/снято.
--   why       — какой момент привёл человека: landing, streak, circle, install, pay, profile, other.
--   auth_id   — заполнен, если почта подтверждена кодом. Список для рассылки берёт только подтверждённые почты.
-- Читать таблицу напрямую нельзя никому, кроме функций ниже.

create table if not exists public.mail_prefs (
  email text primary key,
  auth_id uuid,
  news boolean not null default false,
  news_at timestamptz,
  why text not null default '',
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
alter table public.mail_prefs enable row level security;
revoke all on public.mail_prefs from anon, authenticated;

-- Signed in (by the code): set the newsletter switch and/or the moment. p_news null = leave as is; p_why only kept the first time.
create or replace function public.lm_mail_set(p_news boolean, p_why text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); e text := lower(coalesce(auth.jwt() ->> 'email', ''));
  w text := case when p_why in ('landing', 'streak', 'circle', 'install', 'pay', 'profile', 'other') then p_why else '' end;
begin
  if a is null or e = '' then return false; end if;
  insert into mail_prefs(email, auth_id, news, news_at, why)
  values (e, a, coalesce(p_news, false), case when p_news is not null then now() end, w)
  on conflict (email) do update set
    auth_id = a,
    news = coalesce(p_news, mail_prefs.news),
    news_at = case when p_news is not null and p_news is distinct from mail_prefs.news then now() else mail_prefs.news_at end,
    why = case when mail_prefs.why = '' then excluded.why else mail_prefs.why end,
    updated = now();
  return true;
end $$;
revoke all on function public.lm_mail_set(boolean, text) from public, anon;
grant execute on function public.lm_mail_set(boolean, text) to authenticated;

create or replace function public.lm_mail_me() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('news', coalesce((select news from mail_prefs where email = lower(coalesce(auth.jwt() ->> 'email', ''))), false));
$$;
revoke all on function public.lm_mail_me() from public, anon;
grant execute on function public.lm_mail_me() to authenticated;

-- The payment sheet, before signing in: the tick «полезное раз в месяц» next to the receipt address.
-- Kept unconfirmed (no auth_id); it only goes on the mailing list once that address signs in with a code.
create or replace function public.lm_mail_consent(p_email text, p_why text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if e !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(e) > 120 then return false; end if;
  insert into mail_prefs(email, news, news_at, why) values (e, true, now(), case when p_why = 'pay' then 'pay' else 'other' end)
  on conflict (email) do nothing;   -- never overrides what a signed-in person chose
  return true;
end $$;
revoke all on function public.lm_mail_consent(text, text) from public;
grant execute on function public.lm_mail_consent(text, text) to anon, authenticated;

-- Robots: the same per-IP limit as the other sign-up tables (bot-guard.sql), 10 an hour.
drop trigger if exists lm_bot_guard on public.mail_prefs;
create trigger lm_bot_guard before insert on public.mail_prefs for each row execute function public._lm_bot_guard();
create or replace function public._lm_bot_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare ip text := _lm_ip(); k text := tg_table_name; lim int; who text;
begin
  if k = 'invest_leads' then
    if current_setting('request.headers', true) is null then return new; end if;
    who := '*'; lim := 20;
  elsif k = 'mail_prefs' and auth.uid() is not null then
    return new;   -- a signed-in person changing their own switch
  else
    if ip = '' then return new; end if;
    who := ip; lim := case k when 'users' then 20 when 'signups' then 10 when 'mail_prefs' then 10 else 50 end;
  end if;
  if not _lm_rate_take(k, who, lim) then
    raise exception 'rate_limit' using errcode = 'P0429', hint = 'Too many requests, try again later';
  end if;
  return new;
end $$;

-- For the owner screen: how many people have an email, who agreed to the newsletter, which moment worked.
create or replace function public.lm_admin_mail() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'profiles', (select count(*) from users),
    'with_email', (select count(*) from users where auth_id is not null),
    'news', (select count(*) from mail_prefs m where m.news and exists (select 1 from auth.users a where lower(a.email) = m.email and a.email_confirmed_at is not null)),
    'news_wait', (select count(*) from mail_prefs m where m.news and not exists (select 1 from auth.users a where lower(a.email) = m.email and a.email_confirmed_at is not null)),
    'moments', (select coalesce(json_agg(x order by x.n desc), '[]') from (select coalesce(nullif(why, ''), '?') k, count(*) n from mail_prefs group by 1) x),
    'list', (select coalesce(json_agg(m.email order by m.news_at desc), '[]') from mail_prefs m
             where m.news and exists (select 1 from auth.users a where lower(a.email) = m.email and a.email_confirmed_at is not null)));
end $$;
revoke all on function public.lm_admin_mail() from public, anon;
grant execute on function public.lm_admin_mail() to authenticated;

-- Check: should print the counts (as the owner you will see your own numbers in the app).
select (select count(*) from public.mail_prefs) as mail_rows, (select count(*) from pg_proc where proname like 'lm_mail_%') as functions;
