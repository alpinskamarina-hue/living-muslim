-- Оплата криптой через NOWPayments (06.12.2026, макет утверждён Ильгизом: /mnt/project-files/crypto-pay/mockup.png).
-- No automatic charges: a person pays for a period ahead (Pro month, Pro year, Family year); Pro comes as a row in
-- pro_grants (founders.sql), the same place the founders' and sadaqa Pro live, so the app already reads it
-- (lm_founder_mine → founderPro in src/founders.ts).
-- The server (api/_crypto.js, op=crypto-*) creates the NOWPayments payment and, on the IPN or a status check,
-- reports it here with PUSH_SECRET (_lm_secret_ok, hakim.sql). Run once in Supabase → SQL Editor; safe to run again.

create table if not exists public.crypto_pay (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null,
  plan text not null check (plan in ('month', 'year', 'family')),
  eur numeric(8,2) not null,
  lang text not null default 'ru',
  email text not null default '',
  status text not null default 'new',        -- new → waiting → confirming → confirmed → finished | partially_paid | expired | failed | refunded
  np_id text unique,                          -- NOWPayments payment_id
  pay_currency text,
  pay_amount numeric,
  actually_paid numeric,
  pay_address text,
  outcome_amount numeric,                     -- what reached the owner's wallet (USDT TRC20)
  outcome_currency text,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  paid timestamptz,
  until timestamptz
);
create index if not exists crypto_pay_uid on public.crypto_pay(uid, created desc);
alter table public.crypto_pay enable row level security;
revoke all on public.crypto_pay from anon, authenticated;

create or replace function public._lm_crypto_eur(p_plan text) returns numeric
language sql immutable as $$ select case p_plan when 'month' then 3.99 when 'year' then 29.99 when 'family' then 44.99 end $$;

create or replace function public._lm_crypto_json(p public.crypto_pay) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', p.id, 'plan', p.plan, 'eur', p.eur, 'status', p.status, 'pay_currency', p.pay_currency,
    'pay_amount', p.pay_amount, 'actually_paid', p.actually_paid, 'pay_address', p.pay_address, 'created', p.created,
    'paid', p.paid, 'until', p.until, 'email', p.email, 'lang', p.lang, 'no', 'LM-' || to_char(p.created, 'YYYY') || '-' || upper(left(replace(p.id::text, '-', ''), 6)));
$$;
revoke all on function public._lm_crypto_json(public.crypto_pay) from public, anon, authenticated;

-- Step 1 (the app through the server): a pending payment for me. At most 6 an hour.
create or replace function public.lm_crypto_prepare(p_uid uuid, p_token text, p_plan text, p_email text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_ok(p_uid, p_token) or _lm_crypto_eur(p_plan) is null then return null; end if;
  if (select count(*) from crypto_pay where uid = p_uid and created > now() - interval '1 hour') >= 6 then return json_build_object('error', 'many'); end if;
  insert into crypto_pay(uid, plan, eur, lang, email)
  values (p_uid, p_plan, _lm_crypto_eur(p_plan), case when p_lang = 'en' then 'en' else 'ru' end, left(lower(trim(coalesce(p_email, ''))), 120))
  returning * into p;
  return _lm_crypto_json(p);
end $$;

-- Step 2 (the server, with PUSH_SECRET): the NOWPayments payment made for it.
create or replace function public.lm_crypto_attach(p_secret text, p_id uuid, p_np_id text, p_cur text, p_amount numeric, p_address text, p_status text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update crypto_pay set np_id = p_np_id, pay_currency = p_cur, pay_amount = p_amount, pay_address = p_address,
    status = coalesce(p_status, 'waiting'), updated = now()
  where id = p_id and np_id is null returning * into p;
  return case when p.id is null then null else _lm_crypto_json(p) end;
end $$;

-- Step 3 (the server, with PUSH_SECRET, from the IPN or a status check): a new status. «finished» gives Pro once.
create or replace function public.lm_crypto_update(p_secret text, p_np_id text, p_status text, p_paid numeric, p_out numeric, p_out_cur text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; u timestamptz;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into p from crypto_pay where np_id = p_np_id for update;
  if p.id is null then return null; end if;
  if p.status = 'finished' then return _lm_crypto_json(p); end if;
  update crypto_pay set status = coalesce(p_status, status), actually_paid = coalesce(p_paid, actually_paid),
    outcome_amount = coalesce(p_out, outcome_amount), outcome_currency = coalesce(p_out_cur, outcome_currency), updated = now()
  where id = p.id returning * into p;
  if p.status = 'finished' then
    u := greatest(now(), coalesce((select max(until) from pro_grants where uid = p.uid and not forever), now()))
      + case when p.plan = 'month' then interval '1 month' else interval '365 days' end;
    insert into pro_grants(uid, until, forever, source) values (p.uid, u, false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    update crypto_pay set paid = now(), until = u where id = p.id returning * into p;
    return (_lm_crypto_json(p)::jsonb || jsonb_build_object('fresh', true))::json;  -- only this call sends the receipt
  end if;
  return _lm_crypto_json(p);
end $$;

-- The app: one payment of mine (for the waiting screen) and my last paid one with the end date («Мой тариф»).
create or replace function public.lm_crypto_get(p_uid uuid, p_token text, p_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into p from crypto_pay where id = p_id and uid = p_uid;
  return case when p.id is null then null else _lm_crypto_json(p) end;
end $$;

create or replace function public.lm_crypto_mine(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return json_build_object(
    'last', (select _lm_crypto_json(p) from crypto_pay p where p.uid = p_uid and p.status = 'finished' order by p.paid desc limit 1),
    'until', (select max(until) from pro_grants where uid = p_uid and not forever),
    'forever', exists (select 1 from pro_grants where uid = p_uid and forever));
end $$;

-- The server's status check needs the NOWPayments id of my payment (so a person can only ask about their own).
create or replace function public.lm_crypto_np(p_uid uuid, p_token text, p_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select np_id from crypto_pay where id = p_id and uid = p_uid);
end $$;

-- The owner: «Для владельца» → «Оплаты».
create or replace function public.lm_admin_crypto() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'week_eur', coalesce((select sum(eur) from crypto_pay where status = 'finished' and paid > now() - interval '7 days'), 0),
    'week_n', (select count(*) from crypto_pay where status = 'finished' and paid > now() - interval '7 days'),
    'all_eur', coalesce((select sum(eur) from crypto_pay where status = 'finished'), 0),
    'all_n', (select count(*) from crypto_pay where status = 'finished'),
    'wait_n', (select count(*) from crypto_pay where status in ('waiting', 'confirming', 'confirmed', 'sending', 'partially_paid') and created > now() - interval '2 days'),
    'list', coalesce((select json_agg(x order by x.created desc) from (
      select p.id, p.plan, p.eur, p.status, p.pay_currency, p.pay_amount, p.actually_paid, p.outcome_amount, p.outcome_currency,
        p.created, p.paid, p.until, p.email, p.np_id, u.nick, u.name
      from crypto_pay p left join users u on u.uid = p.uid
      where p.status <> 'new' order by p.created desc limit 300) x), '[]'::json));
end $$;

revoke all on function public.lm_crypto_prepare(uuid,text,text,text,text), public.lm_crypto_attach(text,uuid,text,text,numeric,text,text),
  public.lm_crypto_update(text,text,text,numeric,numeric,text), public.lm_crypto_get(uuid,text,uuid), public.lm_crypto_mine(uuid,text),
  public.lm_crypto_np(uuid,text,uuid), public.lm_admin_crypto() from public;
grant execute on function public.lm_crypto_prepare(uuid,text,text,text,text), public.lm_crypto_attach(text,uuid,text,text,numeric,text,text),
  public.lm_crypto_update(text,text,text,numeric,numeric,text), public.lm_crypto_get(uuid,text,uuid), public.lm_crypto_mine(uuid,text),
  public.lm_crypto_np(uuid,text,uuid), public.lm_admin_crypto() to anon, authenticated;
