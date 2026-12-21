-- «Сервисы» как магазин: покупка премиум-сервиса криптой (13.12.2026, цены утвердил Ильгиз: «Всё включено» €9.99/мес
-- и €79.99/год, Family (Всё включено на 5 человек) €14.99/мес, Никах €1.99/мес или €4.99 за 3 месяца, остальные €1.99–4.99).
-- A crypto payment of kind 'svc' (plan = '<service>:<m|y|q>', e.g. 'arabic:m', 'all:y', 'family:m') gives a row in svc_grants:
-- the service is open until that date (a new payment adds to the end of the current one). Nothing renews by itself.
-- The app reads my open services with lm_store_mine (src/svcStore.ts). Card payments come later; the same table will do.
-- Needs crypto-pay.sql, crypto-more.sql, crypto-monthly.sql. Run once in Supabase → SQL Editor; safe to run again.

create table if not exists public.svc_grants (
  id bigserial primary key,
  uid uuid not null,
  svc text not null,                 -- a service id from src/svcStore.ts META, or 'all' / 'family'
  until timestamptz not null,
  source text not null,              -- 'crypto:<payment id>'
  created timestamptz not null default now(),
  unique (uid, source)
);
create index if not exists svc_grants_uid on public.svc_grants(uid, svc, until desc);
alter table public.svc_grants enable row level security;
revoke all on public.svc_grants from anon, authenticated;

alter table public.crypto_pay drop constraint if exists crypto_pay_kind_check;
alter table public.crypto_pay add constraint crypto_pay_kind_check check (kind in ('pro', 'founder', 'sadaqa', 'svc'));

-- The prices (€). The same table is in api/_crypto.js STORE and src/svcStore.ts; the server never takes a price from the app.
create or replace function public._lm_store_eur(p_svc text, p_plan text) returns numeric
language sql immutable as $$
  select case p_svc || ':' || p_plan
    when 'all:m' then 9.99 when 'all:y' then 79.99
    when 'family:m' then 14.99
    when 'nikah:m' then 1.99 when 'nikah:q' then 4.99
    when 'arabic:m' then 2.99 when 'arabic:y' then 23.99
    when 'english:m' then 2.99 when 'english:y' then 23.99
    when 'food:m' then 2.99 when 'food:y' then 23.99
    when 'books:m' then 1.99 when 'books:y' then 15.99
    when 'workout:m' then 1.99 when 'workout:y' then 15.99
    when 'mentor:m' then 9.99 when 'allm:m' then 16.99   -- «Наставник» (13.12): alone, or with «Всё включено» (svc 'allm' opens both)
  end $$;
revoke all on function public._lm_store_eur(text, text) from public, anon, authenticated;

-- Step 1 (the server, api/_crypto.js crypto-new kind svc): a crypto payment for this service and plan.
create or replace function public.lm_store_prepare(p_uid uuid, p_token text, p_svc text, p_plan text, p_email text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; e numeric := _lm_store_eur(p_svc, p_plan);
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if e is null then return json_build_object('error', 'input'); end if;
  if (select count(*) from crypto_pay where uid = p_uid and created > now() - interval '1 hour') >= 6 then return json_build_object('error', 'many'); end if;
  insert into crypto_pay(uid, kind, plan, eur, lang, email)
  values (p_uid, 'svc', p_svc || ':' || p_plan, e, case when p_lang = 'en' then 'en' else 'ru' end, left(lower(trim(coalesce(p_email, ''))), 120))
  returning * into p;
  return _lm_crypto_json(p);
end $$;

-- My open services: {"arabic": "2027-01-13T…", "all": "…"} (only those still open).
create or replace function public.lm_store_mine(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return coalesce((select json_object_agg(svc, u) from (select svc, max(until) u from svc_grants where uid = p_uid group by svc having max(until) > now()) x), '{}'::json);
end $$;

-- What a paid crypto payment gives (crypto-monthly.sql), now also a service of the store (kind svc). Once per payment.
create or replace function public._lm_crypto_give(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; s crypto_sub; u timestamptz; base timestamptz; g json; extra jsonb := '{}'::jsonb; sv text; pl text;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null then return null; end if;
  if p.sub is not null then select * into s from crypto_sub where id = p.sub for update; end if;
  if p.kind = 'svc' then
    sv := split_part(p.plan, ':', 1); pl := split_part(p.plan, ':', 2);
    if p.paid is not null then
      return _lm_crypto_json(p)::jsonb || jsonb_build_object('svc', sv, 'svc_until', (select max(until) from svc_grants where uid = p.uid and svc = sv));
    end if;
    u := greatest(now(), coalesce((select max(until) from svc_grants where uid = p.uid and svc = sv), now()))
      + case pl when 'y' then interval '365 days' when 'q' then interval '3 months' else interval '1 month' end;
    insert into svc_grants(uid, svc, until, source) values (p.uid, sv, u, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    update crypto_pay set paid = now() where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('svc', sv, 'svc_until', u);
  end if;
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

revoke all on function public.lm_store_prepare(uuid, text, text, text, text, text), public.lm_store_mine(uuid, text) from public;
grant execute on function public.lm_store_prepare(uuid, text, text, text, text, text), public.lm_store_mine(uuid, text) to anon, authenticated;
