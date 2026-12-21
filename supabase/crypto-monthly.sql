-- «Каждый месяц криптой» (06.12.2026, макет утверждён Ильгизом: /mnt/project-files/crypto-pay/monthly/mockup.png).
-- Crypto cannot charge by itself, so the app reminds: the first payment is the usual crypto payment, then once a month
-- (on the due day, and once more 3 days later) a letter from hello@ and a push with a link that opens the payment with
-- the amount and the coin already chosen. Nothing is charged by itself; «Остановить» in one tap (in the app or the letter).
-- For: Pro · месяц, «Поддержать проект» and «Подари Pro» with «Каждый месяц». NOWPayments' own «Подписки» are not used
-- (they need the account's login and password on the server; the owner chose «Свои напоминания»).
-- A Pro paid this way does not close on the due day: pro_grants keeps 3 more days, so the person has time to pay.
-- Needs crypto-pay.sql, crypto-more.sql, khazin.sql, sadaqa.sql, founders.sql, chat.sql (push_subs.uid).
-- Run once in Supabase → SQL Editor; safe to run again.

create table if not exists public.crypto_sub (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null,
  kind text not null check (kind in ('pro', 'sadaqa')),
  plan text not null check (plan in ('month', 'gift', 'support')),
  eur numeric(8,2) not null,
  sign text not null default 'secret',
  wall text not null default '',
  coin text not null default '',
  email text not null default '',
  lang text not null default 'ru',
  status text not null default 'new' check (status in ('new', 'active', 'stopped')),
  k text not null default md5(random()::text || clock_timestamp()::text),  -- for «Остановить» in the letter (no sign-in)
  created timestamptz not null default now(),
  next_due timestamptz,
  last_paid timestamptz,
  months int not null default 0,
  reminded int not null default 0,        -- letters sent for the current due date (0, 1, 2)
  reminded_at timestamptz,
  stopped timestamptz
);
create index if not exists crypto_sub_uid on public.crypto_sub(uid, created desc);
create index if not exists crypto_sub_due on public.crypto_sub(status, next_due);
alter table public.crypto_sub enable row level security;
revoke all on public.crypto_sub from anon, authenticated;

alter table public.crypto_pay add column if not exists sub uuid;

create or replace function public._lm_sub_json(s public.crypto_sub) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', s.id, 'kind', s.kind, 'plan', s.plan, 'eur', s.eur, 'sign', s.sign, 'wall', s.wall, 'coin', s.coin,
    'status', s.status, 'created', s.created, 'next_due', s.next_due, 'last_paid', s.last_paid, 'months', s.months,
    'reminded', s.reminded, 'stopped', s.stopped);
$$;
revoke all on function public._lm_sub_json(public.crypto_sub) from public, anon, authenticated;

-- The app through the server: a new monthly crypto payment of mine (status «new» until the first payment).
create or replace function public.lm_crypto_sub_new(p_uid uuid, p_token text, p_kind text, p_plan text, p_eur numeric, p_sign text, p_wall text, p_email text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare s crypto_sub; e numeric;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  e := case when p_kind = 'pro' and p_plan = 'month' then 3.99
            when p_kind = 'sadaqa' and p_plan in ('gift', 'support') and p_eur in (5, 10, 20, 50) then p_eur end;
  if e is null then return null; end if;
  if (select count(*) from crypto_sub where uid = p_uid and created > now() - interval '1 hour') >= 6 then return json_build_object('error', 'many'); end if;
  -- The same unpaid one again (a second try at the first payment): reuse it.
  select * into s from crypto_sub where uid = p_uid and kind = p_kind and plan = p_plan and eur = e and status = 'new' order by created desc limit 1;
  if s.id is null then
    insert into crypto_sub(uid, kind, plan, eur, sign, wall, email, lang)
    values (p_uid, p_kind, p_plan, e, case when p_sign = 'nick' then 'nick' else 'secret' end, left(coalesce(p_wall, ''), 40),
      left(lower(trim(coalesce(p_email, ''))), 120), case when p_lang = 'en' then 'en' else 'ru' end)
    returning * into s;
  else
    update crypto_sub set sign = case when p_sign = 'nick' then 'nick' else 'secret' end, wall = left(coalesce(p_wall, ''), 40),
      email = coalesce(nullif(left(lower(trim(coalesce(p_email, ''))), 120), ''), email) where id = s.id returning * into s;
  end if;
  return _lm_sub_json(s);
end $$;

-- One of mine (for «Оплатить сейчас» and the link in the letter): what to pay.
create or replace function public.lm_crypto_sub_get(p_uid uuid, p_token text, p_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare s crypto_sub;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into s from crypto_sub where id = p_id and uid = p_uid;
  return case when s.id is null then null else _lm_sub_json(s) end;
end $$;

-- The crypto payment made for it (both mine), and the coin to choose next time.
create or replace function public.lm_crypto_sub_attach(p_uid uuid, p_token text, p_sub uuid, p_pay uuid, p_coin text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if not exists (select 1 from crypto_sub where id = p_sub and uid = p_uid and status <> 'stopped') then return false; end if;
  update crypto_pay set sub = p_sub where id = p_pay and uid = p_uid and sub is null;
  update crypto_sub set coin = left(lower(coalesce(p_coin, '')), 20) where id = p_sub;
  return true;
end $$;

-- «Мои ежемесячные».
create or replace function public.lm_crypto_subs(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return coalesce((select json_agg(_lm_sub_json(s) order by s.status, s.created desc) from crypto_sub s
    where s.uid = p_uid and (s.status = 'active' or (s.status = 'stopped' and s.months > 0 and s.stopped > now() - interval '60 days'))), '[]'::json);
end $$;

-- «Остановить»: in the app, or from the letter with its key (no sign-in needed there).
create or replace function public.lm_crypto_sub_stop(p_uid uuid, p_token text, p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update crypto_sub set status = 'stopped', stopped = now() where id = p_id and uid = p_uid and status <> 'stopped';
  return found;
end $$;
create or replace function public.lm_crypto_sub_stop_k(p_id uuid, p_k text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare s crypto_sub;
begin
  select * into s from crypto_sub where id = p_id and k = p_k;
  if s.id is null then return null; end if;
  if s.status <> 'stopped' then update crypto_sub set status = 'stopped', stopped = now() where id = s.id returning * into s; end if;
  return json_build_object('kind', s.kind, 'plan', s.plan, 'eur', s.eur, 'lang', s.lang);
end $$;

-- What a paid crypto payment gives (crypto-more.sql), now also for the monthly ones: the period counts from the due date,
-- a Pro month gets 3 more days in pro_grants (time to pay the next one), and the monthly row moves to the next month.
create or replace function public._lm_crypto_give(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; s crypto_sub; u timestamptz; base timestamptz; g json; extra jsonb := '{}'::jsonb;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null then return null; end if;
  if p.sub is not null then select * into s from crypto_sub where id = p.sub for update; end if;
  if p.kind = 'founder' then
    g := _lm_founder_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), 'paid');
    update crypto_pay set paid = coalesce(paid, now()) where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('founder', g);
  elsif p.kind = 'sadaqa' then
    if p.paid is not null then return _lm_crypto_json(p)::jsonb; end if;
    g := _lm_sadaqa_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), null, 'paid');
    update crypto_pay set paid = now() where id = p.id returning * into p;
    if s.id is not null then
      -- On time (or up to 10 days late): the next due date is a month after the last one; later: a month from today.
      u := case when s.next_due is null or s.next_due < now() - interval '10 days' then now() else s.next_due end + interval '1 month';
      update crypto_sub set status = case when status = 'stopped' then 'stopped' else 'active' end, next_due = u, last_paid = now(),
        months = months + 1, reminded = 0, reminded_at = null where id = s.id returning * into s;
      extra := jsonb_build_object('sub', _lm_sub_json(s));
    end if;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('sadaqa', g) || extra;
  end if;
  if p.until is null then
    if s.id is not null then
      base := greatest(now(), coalesce(s.next_due, (select max(until) from pro_grants where uid = p.uid and not forever), now()));
      if s.next_due is not null and s.next_due < now() - interval '10 days' then base := now(); end if;
      u := base + interval '1 month';
      insert into pro_grants(uid, until, forever, source) values (p.uid, u + interval '3 days', false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
      update crypto_sub set status = case when status = 'stopped' then 'stopped' else 'active' end, next_due = u, last_paid = now(),
        months = months + 1, reminded = 0, reminded_at = null where id = s.id returning * into s;
      extra := jsonb_build_object('sub', _lm_sub_json(s));
    else
      u := greatest(now(), coalesce((select max(until) from pro_grants where uid = p.uid and not forever), now()))
        + case when p.plan = 'month' then interval '1 month' else interval '365 days' end;
      insert into pro_grants(uid, until, forever, source) values (p.uid, u, false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    end if;
    update crypto_pay set paid = coalesce(paid, now()), until = u where id = p.id returning * into p;
  end if;
  return _lm_crypto_json(p)::jsonb || extra;
end $$;
revoke all on function public._lm_crypto_give(uuid) from public, anon, authenticated;

-- The receipt needs the monthly row (next date, the stop link): the server reads it with PUSH_SECRET.
create or replace function public.lm_crypto_sub_srv(p_secret text, p_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare s crypto_sub;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into s from crypto_sub where id = p_id;
  return case when s.id is null then null else (_lm_sub_json(s)::jsonb || jsonb_build_object('k', s.k, 'email', s.email, 'lang', s.lang))::json end;
end $$;

-- Хазин's round (api/_khazin.js): the monthly ones to remind now — on the due day, and once more 3 days later —
-- with the person's email, language and phones (push_subs).
create or replace function public.lm_crypto_sub_due(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return coalesce((select json_agg(x) from (
    select s.id, s.kind, s.plan, s.eur, s.coin, s.email, s.lang, s.k, s.next_due, s.reminded, s.months, u.nick, u.name,
      coalesce((select json_agg(json_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from push_subs ps where ps.uid = s.uid), '[]'::json) as subs
    from crypto_sub s left join users u on u.uid = s.uid
    where s.status = 'active' and s.next_due is not null
      and ((s.reminded = 0 and s.next_due <= now()) or (s.reminded = 1 and s.next_due <= now() - interval '3 days'))
      and s.next_due > now() - interval '20 days'
    order by s.next_due limit 30) x), '[]'::json);
end $$;
create or replace function public.lm_crypto_sub_mark(p_secret text, p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update crypto_sub set reminded = reminded + 1, reminded_at = now() where id = p_id;
  return true;
end $$;

-- The owner: Хазин → Касса → «Ежемесячные криптой».
create or replace function public.lm_admin_crypto_subs() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(x order by x.status, x.next_due) from (
    select s.id, s.kind, s.plan, s.eur, s.coin, s.status, s.created, s.next_due, s.last_paid, s.months, s.reminded, s.stopped, u.nick, u.name
    from crypto_sub s left join users u on u.uid = s.uid
    where s.status = 'active' or (s.status = 'stopped' and s.months > 0 and s.stopped > now() - interval '60 days')) x), '[]'::json);
end $$;

-- «Pro заканчивается через 3 дня» (khazin.sql) is not for the monthly ones: they get their own letter on the due day.
create or replace function public.lm_khazin_cron(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
declare c khazin_cfg;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into c from khazin_cfg where id = 1;
  return json_build_object(
    'hired', c.hired, 'rules', c.rules, 'st', c.st,
    'stuck', coalesce((select json_agg(x) from (
      select id, np_id, status, plan, eur, pay_currency, pay_amount, actually_paid, email, lang, created, kz_act
      from crypto_pay where np_id is not null and created > now() - interval '3 days'
        and status in ('waiting', 'confirming', 'confirmed', 'sending', 'partially_paid')
        and coalesce(kz_checked, created) < now() - interval '20 minutes'
        and not (status = 'partially_paid' and kz_act is not null)
      order by created limit 10) x), '[]'::json),
    'partial', coalesce((select json_agg(x) from (
      select p.id, p.plan, p.eur, p.pay_currency, p.pay_amount, p.actually_paid, p.email, p.lang
      from crypto_pay p where p.status = 'partially_paid' and p.kz_act is null and p.until is null
        and not exists (select 1 from khazin_log l where l.pay = p.id and l.kind = 'partial')) x), '[]'::json),
    'renew', coalesce((select json_agg(x) from (
      select * from (select distinct on (p.uid) p.id, p.plan, p.until, p.email, p.lang, p.reminded, p.sub
        from crypto_pay p where p.until is not null order by p.uid, p.until desc) y
      where y.until between now() + interval '2 days' and now() + interval '3 days 6 hours' and y.reminded is null and y.sub is null) x), '[]'::json),
    'day', (select json_build_object('n', count(*), 'eur', coalesce(sum(eur), 0)) from crypto_pay where status = 'finished' and paid > now() - interval '1 day'),
    'week', (select json_build_object('n', count(*), 'eur', coalesce(sum(eur), 0), 'out', coalesce(sum(outcome_amount), 0),
      'plans', (select json_object_agg(plan, n) from (select plan, count(*) n from crypto_pay where status = 'finished' and paid > now() - interval '7 days' group by plan) q))
      from crypto_pay where status = 'finished' and paid > now() - interval '7 days'),
    'open', (select count(*) from crypto_pay where status = 'partially_paid' and kz_act is null and until is null));
end $$;

revoke all on function public.lm_crypto_sub_new(uuid, text, text, text, numeric, text, text, text, text), public.lm_crypto_sub_get(uuid, text, uuid),
  public.lm_crypto_sub_attach(uuid, text, uuid, uuid, text), public.lm_crypto_subs(uuid, text), public.lm_crypto_sub_stop(uuid, text, uuid),
  public.lm_crypto_sub_stop_k(uuid, text), public.lm_crypto_sub_srv(text, uuid), public.lm_crypto_sub_due(text), public.lm_crypto_sub_mark(text, uuid),
  public.lm_admin_crypto_subs(), public.lm_khazin_cron(text) from public;
grant execute on function public.lm_crypto_sub_new(uuid, text, text, text, numeric, text, text, text, text), public.lm_crypto_sub_get(uuid, text, uuid),
  public.lm_crypto_sub_attach(uuid, text, uuid, uuid, text), public.lm_crypto_subs(uuid, text), public.lm_crypto_sub_stop(uuid, text, uuid),
  public.lm_crypto_sub_stop_k(uuid, text), public.lm_crypto_sub_srv(text, uuid), public.lm_crypto_sub_due(text), public.lm_crypto_sub_mark(text, uuid),
  public.lm_admin_crypto_subs(), public.lm_khazin_cron(text) to anon, authenticated;
