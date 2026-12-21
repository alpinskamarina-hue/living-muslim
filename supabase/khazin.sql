-- «Хазин», казначей в «Штабе» (06.12.2026, макет утверждён Ильгизом: /mnt/project-files/khazin/mockup.png, «вся касса»).
-- He watches every payment (crypto through NOWPayments now; sadaqa and the founders' circle once Stripe is set), checks
-- stuck ones, catches underpayments, reminds people 3 days before Pro ends, sends a digest and makes the export for the
-- accountant. He never moves money: a refund is always the owner's own click in NOWPayments.
-- Needs crypto-pay.sql, founders.sql (pro_grants), hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin).
-- Run once in Supabase → SQL Editor; safe to run again.

alter table public.crypto_pay add column if not exists country text not null default '';
alter table public.crypto_pay add column if not exists kz_act text;          -- the owner's (or Хазин's) decision: pro | askpay | refund | ok
alter table public.crypto_pay add column if not exists kz_at timestamptz;
alter table public.crypto_pay add column if not exists kz_checked timestamptz; -- last time Хазин asked NOWPayments about it
alter table public.crypto_pay add column if not exists reminded timestamptz;  -- the «Pro ends in 3 days» letter

create table if not exists public.khazin_cfg (
  id int primary key default 1 check (id = 1),
  hired boolean not null default false,
  rules jsonb not null default '{}'::jsonb,   -- grace: ask|self · remind: self|ask|tell · digest: day|mon|pay
  st jsonb not null default '{}'::jsonb,      -- last round, error, the digest the owner has seen
  updated timestamptz not null default now()
);
insert into public.khazin_cfg(id) values (1) on conflict do nothing;
alter table public.khazin_cfg enable row level security;
revoke all on public.khazin_cfg from anon, authenticated;

-- What Хазин did by himself (and his digests): «Сделали сами» in «Решить», his room, the team chat.
create table if not exists public.khazin_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,                         -- check | pro | grace | partial | remind | digest | act | error
  text text not null default '',
  pay uuid
);
create index if not exists khazin_log_at on public.khazin_log(at desc);
alter table public.khazin_log enable row level security;
revoke all on public.khazin_log from anon, authenticated;

-- Pro for a payment (the same rule as «finished» in lm_crypto_update): from the end of the Pro the person has.
create or replace function public._lm_khazin_grant(p_id uuid, p_src text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; u timestamptz;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null then return null; end if;
  if p.until is not null then return _lm_crypto_json(p); end if;
  u := greatest(now(), coalesce((select max(until) from pro_grants where uid = p.uid and not forever), now()))
    + case when p.plan = 'month' then interval '1 month' else interval '365 days' end;
  insert into pro_grants(uid, until, forever, source) values (p.uid, u, false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
  update crypto_pay set paid = coalesce(paid, now()), until = u, kz_act = 'pro', kz_at = now() where id = p.id returning * into p;
  insert into khazin_log(kind, text, pay) values (p_src, 'Pro выдан при недоплате', p.id);
  return _lm_crypto_json(p);
end $$;
revoke all on function public._lm_khazin_grant(uuid, text) from public, anon, authenticated;

-- ===== the owner =====

create or replace function public.lm_khazin_state(p_days int default 400) returns json
language plpgsql stable security definer set search_path = public as $$
declare c khazin_cfg;
begin
  if not _lm_is_admin() then return null; end if;
  select * into c from khazin_cfg where id = 1;
  return json_build_object(
    'hired', c.hired, 'rules', c.rules, 'st', c.st,
    'pays', coalesce((select json_agg(x order by x.created desc) from (
      select p.id, p.plan, p.eur, p.status, p.pay_currency, p.pay_amount, p.actually_paid, p.outcome_amount, p.outcome_currency,
        p.created, p.updated, p.paid, p.until, p.email, p.lang, p.np_id, p.country, p.kz_act, p.kz_at, p.kz_checked, p.reminded,
        u.nick, u.name, 'LM-' || to_char(p.created, 'YYYY') || '-' || upper(left(replace(p.id::text, '-', ''), 6)) as no
      from crypto_pay p left join users u on u.uid = p.uid
      where p.status <> 'new' and p.created > now() - make_interval(days => greatest(1, least(p_days, 800)))
      order by p.created desc limit 1000) x), '[]'::json),
    -- Pro bought with crypto that ends within 3 days and was not renewed (the person's latest paid period).
    'renew', coalesce((select json_agg(x order by x.until) from (
      select distinct on (p.uid) p.id, p.plan, p.until, p.email, p.reminded, u.nick, u.name
      from crypto_pay p left join users u on u.uid = p.uid
      where p.until is not null order by p.uid, p.until desc) x
      where x.until between now() and now() + interval '3 days 6 hours'), '[]'::json),
    'log', coalesce((select json_agg(l order by l.at desc) from (select id, at, kind, text, pay from khazin_log order by at desc limit 60) l), '[]'::json));
end $$;

create or replace function public.lm_khazin_hire(p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  update khazin_cfg set hired = coalesce(p_on, false), updated = now() where id = 1;
  insert into khazin_log(kind, text) values ('act', case when p_on then 'Хазин нанят' else 'Хазин уволен' end);
  return true;
end $$;

create or replace function public.lm_khazin_rules(p_rules jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r jsonb := '{}'::jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  if p_rules ? 'grace' and p_rules->>'grace' in ('ask', 'self') then r := r || jsonb_build_object('grace', p_rules->>'grace'); end if;
  if p_rules ? 'remind' and p_rules->>'remind' in ('self', 'ask', 'tell') then r := r || jsonb_build_object('remind', p_rules->>'remind'); end if;
  if p_rules ? 'digest' and p_rules->>'digest' in ('day', 'mon', 'pay') then r := r || jsonb_build_object('digest', p_rules->>'digest'); end if;
  if p_rules ? 'push' then r := r || jsonb_build_object('push', (p_rules->>'push')::boolean); end if;
  update khazin_cfg set rules = rules || r, updated = now() where id = 1 returning rules into r;
  return r;
end $$;

-- A decision on a payment from «Решить»: pro (give Pro anyway), askpay (the letter is sent by the server first),
-- refund (he refunds in NOWPayments himself; this only records it), ok (nothing to do), seen (a digest was read).
create or replace function public.lm_khazin_act(p_id uuid, p_act text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_is_admin() or p_act not in ('pro', 'askpay', 'refund', 'ok', 'back') then return null; end if;
  if p_act = 'pro' then return _lm_khazin_grant(p_id, 'act'); end if;
  update crypto_pay set kz_act = case when p_act = 'back' then null else p_act end, kz_at = now() where id = p_id returning * into p;
  if p.id is null then return null; end if;
  insert into khazin_log(kind, text, pay) values ('act', case p_act when 'askpay' then 'Попросили доплатить' when 'refund' then 'Ильгиз делает возврат' when 'ok' then 'Закрыто без действия' else 'Снова в «Решить»' end, p.id);
  return _lm_crypto_json(p);
end $$;

create or replace function public.lm_khazin_seen(p_log bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  update khazin_cfg set st = st || jsonb_build_object('seen', p_log) where id = 1;
  return true;
end $$;

-- For the team chat (api/_hakim.js teamAnswer): the same picture, short.
create or replace function public.lm_khazin_brief(p_days int default 31) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'hired', (select hired from khazin_cfg where id = 1),
    'paid', (select json_build_object('n', count(*), 'eur', coalesce(sum(eur), 0), 'out_usdt', coalesce(sum(outcome_amount), 0)) from crypto_pay where status = 'finished' and paid > now() - make_interval(days => p_days)),
    'by_month', coalesce((select json_agg(m order by m.month desc) from (select to_char(date_trunc('month', paid), 'YYYY-MM') as month, count(*) n, sum(eur) eur from crypto_pay where status = 'finished' group by 1 order by 1 desc limit 12) m), '[]'::json),
    'waiting', (select count(*) from crypto_pay where status in ('waiting', 'confirming', 'confirmed', 'sending') and created > now() - interval '2 days'),
    'partial', (select count(*) from crypto_pay where status = 'partially_paid' and kz_act is null),
    'last', coalesce((select json_agg(x) from (select plan, eur, status, pay_currency, actually_paid, pay_amount, created, kz_act, country from crypto_pay where status <> 'new' order by created desc limit 15) x), '[]'::json),
    'log', coalesce((select json_agg(l) from (select at, kind, text from khazin_log order by at desc limit 20) l), '[]'::json));
end $$;

-- ===== the server (api/_khazin.js, with PUSH_SECRET) =====

create or replace function public.lm_khazin_cron(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
declare c khazin_cfg;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into c from khazin_cfg where id = 1;
  return json_build_object(
    'hired', c.hired, 'rules', c.rules, 'st', c.st,
    -- Not final yet and not asked about for 20 minutes (the IPN usually comes first): ask NOWPayments.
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
      select * from (select distinct on (p.uid) p.id, p.plan, p.until, p.email, p.lang, p.reminded
        from crypto_pay p where p.until is not null order by p.uid, p.until desc) y
      where y.until between now() + interval '2 days' and now() + interval '3 days 6 hours' and y.reminded is null) x), '[]'::json),
    'day', (select json_build_object('n', count(*), 'eur', coalesce(sum(eur), 0)) from crypto_pay where status = 'finished' and paid > now() - interval '1 day'),
    'week', (select json_build_object('n', count(*), 'eur', coalesce(sum(eur), 0), 'out', coalesce(sum(outcome_amount), 0),
      'plans', (select json_object_agg(plan, n) from (select plan, count(*) n from crypto_pay where status = 'finished' and paid > now() - interval '7 days' group by plan) q))
      from crypto_pay where status = 'finished' and paid > now() - interval '7 days'),
    'open', (select count(*) from crypto_pay where status = 'partially_paid' and kz_act is null and until is null));
end $$;

create or replace function public.lm_khazin_mark(p_secret text, p_id uuid, p_what text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_what = 'checked' then update crypto_pay set kz_checked = now() where id = p_id;
  elsif p_what = 'reminded' then update crypto_pay set reminded = now() where id = p_id;
  elsif p_what = 'askpay' then update crypto_pay set kz_act = 'askpay', kz_at = now() where id = p_id;
  end if;
  return true;
end $$;

create or replace function public.lm_khazin_grant(p_secret text, p_id uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_khazin_grant(p_id, 'grace');
end $$;

create or replace function public.lm_khazin_note(p_secret text, p_kind text, p_text text, p_pay uuid default null, p_st jsonb default null) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare i bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_st is not null then update khazin_cfg set st = st || p_st where id = 1; end if;
  if coalesce(p_kind, '') = '' then return 0; end if;
  insert into khazin_log(kind, text, pay) values (left(p_kind, 20), left(coalesce(p_text, ''), 600), p_pay) returning id into i;
  delete from khazin_log where at < now() - interval '400 days';
  return i;
end $$;

-- The buyer's country (Vercel's header) for the accountant's export: EU VAT on digital services goes by it.
create or replace function public.lm_khazin_country(p_secret text, p_id uuid, p_country text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update crypto_pay set country = upper(left(coalesce(p_country, ''), 2)) where id = p_id;
  return true;
end $$;

-- The owner's server actions (the «Попросить доплатить» / «Напомнить» letters) need the person's email and amounts.
create or replace function public.lm_khazin_pay(p_secret text, p_id uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into p from crypto_pay where id = p_id;
  return case when p.id is null then null else (_lm_crypto_json(p)::jsonb || jsonb_build_object('np_id', p.np_id, 'reminded', p.reminded, 'kz_act', p.kz_act))::json end;
end $$;

revoke all on function public.lm_khazin_state(int), public.lm_khazin_hire(boolean), public.lm_khazin_rules(jsonb), public.lm_khazin_act(uuid, text),
  public.lm_khazin_seen(bigint), public.lm_khazin_brief(int), public.lm_khazin_cron(text), public.lm_khazin_mark(text, uuid, text),
  public.lm_khazin_grant(text, uuid), public.lm_khazin_note(text, text, text, uuid, jsonb), public.lm_khazin_country(text, uuid, text),
  public.lm_khazin_pay(text, uuid) from public;
grant execute on function public.lm_khazin_state(int), public.lm_khazin_hire(boolean), public.lm_khazin_rules(jsonb), public.lm_khazin_act(uuid, text),
  public.lm_khazin_seen(bigint), public.lm_khazin_brief(int), public.lm_khazin_cron(text), public.lm_khazin_mark(text, uuid, text),
  public.lm_khazin_grant(text, uuid), public.lm_khazin_note(text, text, text, uuid, jsonb), public.lm_khazin_country(text, uuid, text),
  public.lm_khazin_pay(text, uuid) to anon, authenticated;
