-- Оплата криптой для «Круга основателей» и «Садаки» (06.12.2026, просьба Ильгиза: «сделай оплату криптовалютой
-- садака, круг основателей… там только ещё дополнительно»). Card (Stripe) stays; crypto is one more way to pay.
-- A crypto payment now has a kind: pro (as before), founder (a pending row in founders) or sadaqa (a pending one-time
-- row in sadaqa_pay). When NOWPayments says «finished», the same grant as Stripe's webhook runs
-- (_lm_founder_grant / _lm_sadaqa_grant), so the certificate, the wall, the gift months and the badge work as with a card.
-- Needs crypto-pay.sql, founders.sql, sadaqa.sql, khazin.sql. Run once in Supabase → SQL Editor; safe to run again.

alter table public.crypto_pay add column if not exists kind text not null default 'pro';
alter table public.crypto_pay add column if not exists ref uuid;
alter table public.crypto_pay drop constraint if exists crypto_pay_plan_check;   -- plan is now also a founder level (f250) or gift/support
alter table public.crypto_pay drop constraint if exists crypto_pay_kind_check;
alter table public.crypto_pay add constraint crypto_pay_kind_check check (kind in ('pro', 'founder', 'sadaqa'));

create or replace function public._lm_crypto_json(p public.crypto_pay) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', p.id, 'kind', p.kind, 'ref', p.ref, 'plan', p.plan, 'eur', p.eur, 'status', p.status, 'pay_currency', p.pay_currency,
    'pay_amount', p.pay_amount, 'actually_paid', p.actually_paid, 'pay_address', p.pay_address, 'created', p.created,
    'paid', p.paid, 'until', p.until, 'email', p.email, 'lang', p.lang, 'no', 'LM-' || to_char(p.created, 'YYYY') || '-' || upper(left(replace(p.id::text, '-', ''), 6)));
$$;
revoke all on function public._lm_crypto_json(public.crypto_pay) from public, anon, authenticated;

-- Step 1b (the server, right after lm_founder_prepare / lm_sadaqa_prepare): a crypto payment for that pending row of mine.
create or replace function public.lm_crypto_prepare_ref(p_uid uuid, p_token text, p_kind text, p_ref uuid, p_email text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; e numeric; pl text; m text := left(lower(trim(coalesce(p_email, ''))), 120);
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if (select count(*) from crypto_pay where uid = p_uid and created > now() - interval '1 hour') >= 6 then return json_build_object('error', 'many'); end if;
  if p_kind = 'founder' then
    select f.amount / 100.0, f.tier, coalesce(nullif(m, ''), f.email) into e, pl, m from founders f where f.id = p_ref and f.uid = p_uid and f.status = 'pending';
  elsif p_kind = 'sadaqa' then
    select s.eur, s.kind into e, pl from sadaqa_pay s where s.id = p_ref and s.uid = p_uid and s.status = 'pending' and s.mode = 'once';
  end if;
  if e is null then return null; end if;
  insert into crypto_pay(uid, kind, ref, plan, eur, lang, email)
  values (p_uid, p_kind, p_ref, pl, e, case when p_lang = 'en' then 'en' else 'ru' end, coalesce(m, ''))
  returning * into p;
  return _lm_crypto_json(p);
end $$;

-- What a paid crypto payment gives: Pro (kind pro) or the founder's / sadaqa grant. Once; `until` only for Pro,
-- so the «Pro ends in 3 days» reminders (khazin.sql) keep to Pro.
create or replace function public._lm_crypto_give(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; u timestamptz; g json;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null then return null; end if;
  if p.kind = 'founder' then
    g := _lm_founder_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), 'paid');
    update crypto_pay set paid = coalesce(paid, now()) where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('founder', g);
  elsif p.kind = 'sadaqa' then
    g := _lm_sadaqa_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), null, 'paid');
    update crypto_pay set paid = coalesce(paid, now()) where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('sadaqa', g);
  end if;
  if p.until is null then
    u := greatest(now(), coalesce((select max(until) from pro_grants where uid = p.uid and not forever), now()))
      + case when p.plan = 'month' then interval '1 month' else interval '365 days' end;
    insert into pro_grants(uid, until, forever, source) values (p.uid, u, false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    update crypto_pay set paid = coalesce(paid, now()), until = u where id = p.id returning * into p;
  end if;
  return _lm_crypto_json(p)::jsonb;
end $$;
revoke all on function public._lm_crypto_give(uuid) from public, anon, authenticated;

-- Step 3 (the server, with PUSH_SECRET, from the IPN or a status check): a new status. «finished» gives once.
create or replace function public.lm_crypto_update(p_secret text, p_np_id text, p_status text, p_paid numeric, p_out numeric, p_out_cur text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into p from crypto_pay where np_id = p_np_id for update;
  if p.id is null then return null; end if;
  if p.status = 'finished' then return _lm_crypto_json(p); end if;
  update crypto_pay set status = coalesce(p_status, status), actually_paid = coalesce(p_paid, actually_paid),
    outcome_amount = coalesce(p_out, outcome_amount), outcome_currency = coalesce(p_out_cur, outcome_currency), updated = now()
  where id = p.id returning * into p;
  if p.status = 'finished' then
    return (_lm_crypto_give(p.id) || jsonb_build_object('fresh', true))::json;  -- only this call sends the letters
  end if;
  return _lm_crypto_json(p);
end $$;

-- Хазин's «give it anyway» for an underpayment: the same gift by kind.
create or replace function public._lm_khazin_grant(p_id uuid, p_src text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; r jsonb;
begin
  select * into p from crypto_pay where id = p_id;
  if p.id is null then return null; end if;
  if p.until is not null or (p.kind <> 'pro' and p.paid is not null) then return _lm_crypto_json(p); end if;
  r := _lm_crypto_give(p.id);
  update crypto_pay set kz_act = 'pro', kz_at = now() where id = p.id;
  insert into khazin_log(kind, text, pay) values (p_src, case p.kind when 'founder' then 'Круг основателей открыт при недоплате' when 'sadaqa' then 'Садака записана при недоплате' else 'Pro выдан при недоплате' end, p.id);
  return r::json;
end $$;
revoke all on function public._lm_khazin_grant(uuid, text) from public, anon, authenticated;

revoke all on function public.lm_crypto_prepare_ref(uuid, text, text, uuid, text, text), public.lm_crypto_update(text, text, text, numeric, numeric, text) from public;
grant execute on function public.lm_crypto_prepare_ref(uuid, text, text, uuid, text, text), public.lm_crypto_update(text, text, text, numeric, numeric, text) to anon, authenticated;
