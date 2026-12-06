-- Living Muslim: Хаким → «Оплаты» (06.12.2026). How much money each paid service has left, what it spends a month,
-- when the next charge comes, and when the money runs out. Run once in Supabase → SQL Editor, after hakim.sql.
-- What it keeps:
--   lm_ai_cost      every answer of Claude, summed per day, who spent it (src) and model: tokens and dollars
--                   (api/_aicost.js counts them; Anthropic has no API for the balance)
--   lm_ai_cost_err  answers refused for money («credit balance is too low»): Hakim pushes at once
--   hakim_marks     the owner's «Я пополнил на $X» / «Сейчас там $X» for Claude and Treg
--   hakim_billing   one picture of all payments a day (api/_billing.js, 06:30 Amsterdam and «Обновить»)
-- Server side uses the push secret (lm_config), the owner uses _lm_is_admin().

create table if not exists public.lm_ai_cost (
  day date not null default (now() at time zone 'utc')::date,
  src text not null default '',
  model text not null default '',
  n int not null default 0,
  tin bigint not null default 0,
  tout bigint not null default 0,
  tcr bigint not null default 0,
  tcw bigint not null default 0,
  web int not null default 0,
  usd numeric(14, 6) not null default 0,
  primary key (day, src, model)
);
alter table public.lm_ai_cost enable row level security;
revoke all on public.lm_ai_cost from anon, authenticated;

create table if not exists public.lm_ai_cost_err (
  id bigserial primary key,
  at timestamptz not null default now(),
  src text not null default '',
  msg text not null default ''
);
create index if not exists lm_ai_cost_err_at on public.lm_ai_cost_err(at);
alter table public.lm_ai_cost_err enable row level security;
revoke all on public.lm_ai_cost_err from anon, authenticated;

create table if not exists public.hakim_marks (
  id bigserial primary key,
  at timestamptz not null default now(),
  k text not null,                       -- ai | treg
  kind text not null default 'balance',  -- topup (пополнил на) | balance (сейчас там)
  usd numeric(12, 2) not null,
  bal numeric(12, 4) not null,           -- the balance right after this mark
  spent_at numeric(14, 6) not null default 0  -- everything counted (lm_ai_cost) at that moment
);
create index if not exists hakim_marks_k on public.hakim_marks(k, at desc);
alter table public.hakim_marks enable row level security;
revoke all on public.hakim_marks from anon, authenticated;

create table if not exists public.hakim_billing (
  day date primary key,
  data jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
alter table public.hakim_billing enable row level security;
revoke all on public.hakim_billing from anon, authenticated;

-- Treg: the balance seen on 06.12.2026 (Claude read it through the Treg connector), so Hakim has a start.
insert into public.hakim_marks(at, k, kind, usd, bal, spent_at)
select '2026-12-06 05:12:00+00', 'treg', 'balance', 5.65, 5.65, 0
where not exists (select 1 from public.hakim_marks where k = 'treg');

-- ===== counting (api/_aicost.js, push secret) =====

create or replace function public.lm_ai_cost_add(p_secret text, p_src text, p_model text, p_in bigint, p_out bigint, p_cr bigint, p_cw bigint, p_web int, p_usd numeric)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return; end if;
  insert into lm_ai_cost(day, src, model, n, tin, tout, tcr, tcw, web, usd)
  values ((now() at time zone 'utc')::date, left(coalesce(p_src, ''), 20), left(coalesce(p_model, ''), 40), 1,
          greatest(coalesce(p_in, 0), 0), greatest(coalesce(p_out, 0), 0), greatest(coalesce(p_cr, 0), 0), greatest(coalesce(p_cw, 0), 0),
          greatest(coalesce(p_web, 0), 0), greatest(coalesce(p_usd, 0), 0))
  on conflict (day, src, model) do update set n = lm_ai_cost.n + 1, tin = lm_ai_cost.tin + excluded.tin, tout = lm_ai_cost.tout + excluded.tout,
    tcr = lm_ai_cost.tcr + excluded.tcr, tcw = lm_ai_cost.tcw + excluded.tcw, web = lm_ai_cost.web + excluded.web, usd = lm_ai_cost.usd + excluded.usd;
end $$;
revoke all on function public.lm_ai_cost_add(text, text, text, bigint, bigint, bigint, bigint, int, numeric) from public;
grant execute on function public.lm_ai_cost_add(text, text, text, bigint, bigint, bigint, bigint, int, numeric) to anon;

create or replace function public.lm_ai_cost_err(p_secret text, p_src text, p_msg text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return; end if;
  -- one row a minute is enough: when money is out every answer fails
  if exists (select 1 from lm_ai_cost_err where at > now() - interval '1 minute') then return; end if;
  insert into lm_ai_cost_err(src, msg) values (left(coalesce(p_src, ''), 20), left(coalesce(p_msg, ''), 300));
  delete from lm_ai_cost_err where at < now() - interval '60 days';
end $$;
revoke all on function public.lm_ai_cost_err(text, text, text) from public;
grant execute on function public.lm_ai_cost_err(text, text, text) to anon;

-- ===== what Hakim reads =====

-- Everything counted so far (to compare with the marks).
create or replace function public._lm_ai_spent() returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(usd), 0) from lm_ai_cost;
$$;
revoke all on function public._lm_ai_spent() from public, anon, authenticated;

create or replace function public._lm_billing_raw() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', now(),
    'ai_days', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'usd', usd, 'n', n) order by day), '[]'::jsonb)
                from (select day, sum(usd) usd, sum(n) n from lm_ai_cost where day > (now() at time zone 'utc')::date - 35 group by day) x),
    'ai_month_src', (select coalesce(jsonb_agg(jsonb_build_object('src', src, 'usd', usd, 'n', n) order by usd desc), '[]'::jsonb)
                from (select src, sum(usd) usd, sum(n) n from lm_ai_cost where day >= date_trunc('month', now() at time zone 'utc')::date group by src) x),
    'ai_month_model', (select coalesce(jsonb_agg(jsonb_build_object('model', model, 'usd', usd, 'n', n) order by usd desc), '[]'::jsonb)
                from (select model, sum(usd) usd, sum(n) n from lm_ai_cost where day >= date_trunc('month', now() at time zone 'utc')::date group by model) x),
    'ai_spent', _lm_ai_spent(),
    'ai_first', (select min(day) from lm_ai_cost),
    'ai_err', (select jsonb_build_object('n', count(*), 'last', max(at), 'msg', (select msg from lm_ai_cost_err order by at desc limit 1))
               from lm_ai_cost_err where at > now() - interval '24 hours'),
    'marks', (select coalesce(jsonb_object_agg(k, m), '{}'::jsonb) from (
               select distinct on (k) k, jsonb_build_object('at', at, 'kind', kind, 'usd', usd, 'bal', bal, 'spent_at', spent_at) m
               from hakim_marks order by k, at desc, id desc) x),
    'marks_list', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'at', at, 'kind', kind, 'usd', usd, 'bal', bal) order by at desc), '[]'::jsonb)
               from (select * from hakim_marks order by at desc, id desc limit 12) x),
    'db_bytes', pg_database_size(current_database()),
    'files_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects),
    'domain_note', (select note from hakim_checks where k = 'domain' order by at desc limit 1),
    'settings', (select s from hakim_settings where id = 1)
  );
$$;
revoke all on function public._lm_billing_raw() from public, anon, authenticated;

-- api/_billing.js: the raw numbers and yesterday's picture (for Maps and what was already pushed).
create or replace function public.lm_hakim_billing_raw(p_secret text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_billing_raw() || jsonb_build_object('prev', (select jsonb_build_object('day', day, 'data', data, 'at', at) from hakim_billing order by day desc limit 1));
end $$;
revoke all on function public.lm_hakim_billing_raw(text) from public;
grant execute on function public.lm_hakim_billing_raw(text) to anon;

create or replace function public.lm_hakim_billing_save(p_secret text, p_day date, p_data jsonb)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  insert into hakim_billing(day, data) values (p_day, coalesce(p_data, '{}'::jsonb))
  on conflict (day) do update set data = excluded.data, at = now();
  delete from hakim_billing where day < p_day - 400;
  return true;
end $$;
revoke all on function public.lm_hakim_billing_save(text, date, jsonb) from public;
grant execute on function public.lm_hakim_billing_save(text, date, jsonb) to anon;

-- Was the picture of today made already (the minute cron asks this before doing the work).
create or replace function public.lm_hakim_billing_has(p_secret text, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then true else exists (select 1 from hakim_billing where day = p_day) end;
$$;
revoke all on function public.lm_hakim_billing_has(text, date) from public;
grant execute on function public.lm_hakim_billing_has(text, date) to anon;

-- Money errors of Claude in the last p_min minutes (the 15-minute round raises an urgent alarm).
create or replace function public.lm_hakim_ai_err(p_secret text, p_min int)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else
    (select jsonb_build_object('n', count(*), 'msg', (select msg from lm_ai_cost_err where at > now() - make_interval(mins => p_min) order by at desc limit 1))
     from lm_ai_cost_err where at > now() - make_interval(mins => p_min)) end;
$$;
revoke all on function public.lm_hakim_ai_err(text, int) from public;
grant execute on function public.lm_hakim_ai_err(text, int) to anon;

-- ===== the owner =====

create or replace function public.lm_admin_billing()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_billing_raw() || jsonb_build_object(
    'pic', (select jsonb_build_object('day', day, 'data', data, 'at', at) from hakim_billing order by day desc limit 1));
end $$;
revoke all on function public.lm_admin_billing() from public;
grant execute on function public.lm_admin_billing() to authenticated;

-- «Я пополнил на $X» (topup) or «Сейчас там $X» (balance), for k = ai | treg.
create or replace function public.lm_admin_billing_mark(p_k text, p_kind text, p_usd numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  last hakim_marks;
  spent numeric := _lm_ai_spent();
  now_bal numeric;
  new_bal numeric;
begin
  if not _lm_is_admin() then return null; end if;
  if p_k not in ('ai', 'treg') or p_kind not in ('topup', 'balance') or p_usd is null or p_usd < 0 or p_usd > 100000 then
    return jsonb_build_object('error', 'bad');
  end if;
  select * into last from hakim_marks where k = p_k order by at desc, id desc limit 1;
  -- the estimate right now: last balance minus what was counted since (Treg spends are not counted here)
  now_bal := case when last.id is null then 0
                  when p_k = 'ai' then last.bal - (spent - last.spent_at)
                  else last.bal end;
  new_bal := case when p_kind = 'balance' then p_usd else greatest(now_bal, 0) + p_usd end;
  insert into hakim_marks(k, kind, usd, bal, spent_at) values (p_k, p_kind, p_usd, new_bal, spent);
  return jsonb_build_object('ok', true, 'bal', new_bal);
end $$;
revoke all on function public.lm_admin_billing_mark(text, text, numeric) from public;
grant execute on function public.lm_admin_billing_mark(text, text, numeric) to authenticated;
