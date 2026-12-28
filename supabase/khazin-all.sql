-- «Хазин ведёт все финансы проекта» (08.12.2026, макет /mnt/project-files/khazin/all-finance/mockup.png, «Утверждаю»).
-- Ильгиз: «чтобы он вообще полностью все расходы учитывал… все финансы за весь этот проект».
-- Хазин only counts and tells. He never pays, tops up, changes a plan or pauses an assistant.
--   kz_services  the register of every service: what for, how much, when it is charged, where the number comes from,
--                on which mail it is (the rule: everything on hello@living-muslim.app)
--   kz_entries   what the owner writes by hand: a spending, a top-up of a prepaid balance, an income
--   kz_spend     money spent outside Claude that the server sees per call (Treg of Рашид and Башир)
--   kz_alerts    limits and warnings for «Решить» (api/_khazin.js kzWatch, once an hour)
-- Needs billing.sql (lm_ai_cost, hakim_marks, hakim_billing) and khazin.sql (khazin_cfg, crypto_pay columns).
-- Safe to run again.

create table if not exists public.kz_services (
  k text primary key,
  name text not null,
  why text not null default '',
  kind text not null default 'plan' check (kind in ('plan', 'prepaid', 'usage', 'fee', 'year', 'free')),
  usd numeric(12, 2),                    -- the usual charge (a month, or a year for kind year); null = by usage
  cur text not null default '$',
  next_at date,                          -- the next charge (plan, year)
  mail text not null default 'gmail' check (mail in ('hello', 'gmail', 'other', 'none')),
  auto boolean not null default false,   -- Хазин sees the number himself
  on_ boolean not null default true,
  sort int not null default 100,
  note text not null default '',
  updated timestamptz not null default now()
);
alter table public.kz_services enable row level security;
revoke all on public.kz_services from anon, authenticated;

insert into public.kz_services(k, name, why, kind, usd, cur, next_at, mail, auto, sort, note, on_) values
  ('vercel',    'Vercel Pro',              'сайт, сборки, функции',            'plan',    20,   '$', '2027-01-02', 'hello', true,  10, '$20 в месяц + сверх тарифа по расходу', true),
  ('anthropic', 'Anthropic (Claude)',      'все помощники и ИИ в приложении',  'prepaid', null, '$', null,         'gmail', true,  20, 'расход Хазин считает сам, остаток отмечаешь ты', true),
  ('gateway',   'Vercel AI Gateway',       'голосовые, видео Сафира',          'prepaid', null, '$', null,         'hello', true,  30, 'кредит на шлюзе', true),
  ('treg',      'Treg',                    'данные для SEO: Рашид, Башир',     'prepaid', null, '$', null,         'gmail', true,  40, 'расход считается с 08.12, остаток отмечаешь ты', true),
  ('maps',      'Google Карты',            'мечети рядом, карта намаза',       'usage',   null, '€', null,         'gmail', true,  50, 'бюджет €10 в месяц', true),
  ('domain',    'Домен living-muslim.app', 'адрес сайта и почты',              'year',    null, '$', '2027-12-02', 'hello', false, 60, 'продление в Vercel с карты; цену впиши', true),
  ('nowpay',    'NOWPayments',             'приём оплат криптой',              'fee',     null, '$', null,         'gmail', true,  70, 'комиссия ≈ 0,5% с каждой оплаты', true),
  ('stripe',    'Stripe',                  'садака и «Круг основателей»',      'fee',     null, '€', null,         'none',  false, 80, 'ещё не подключён', false),
  ('supabase',  'Supabase',                'база и вход',                      'free',    0,    '$', null,         'gmail', true,  110, 'Free: база до 500 МБ', true),
  ('brevo',     'Brevo',                   'письма с сайта',                   'free',    0,    '$', null,         'gmail', true,  120, 'Free: 300 писем в день', true),
  ('zoho',      'Zoho Mail',               'почта hello@ и admin@',            'free',    0,    '$', null,         'hello', false, 130, '', true),
  ('cloudflare','Cloudflare Turnstile',    'защита форм от роботов',           'free',    0,    '$', null,         'gmail', false, 140, '', true),
  ('github',    'GitHub',                  'код сайта',                        'free',    0,    '$', null,         'hello', false, 150, '', true),
  ('google',    'Google Analytics и Search Console', 'аналитика и поиск',     'free',    0,    '$', null,         'hello', false, 160, '', true)
on conflict (k) do nothing;

create table if not exists public.kz_entries (
  id bigserial primary key,
  at date not null default (now() at time zone 'Europe/Amsterdam')::date,
  k text not null default '',            -- a service (kz_services.k) or free text
  kind text not null check (kind in ('spend', 'topup', 'income')),
  usd numeric(12, 2) not null check (usd >= 0 and usd < 1000000),
  cur text not null default '$' check (cur in ('$', '€')),
  every text not null default 'once' check (every in ('once', 'month', 'year')),
  note text not null default '',
  pic text,                              -- a small picture of the receipt (data URL), optional
  created timestamptz not null default now()
);
create index if not exists kz_entries_at on public.kz_entries(at desc);
alter table public.kz_entries enable row level security;
revoke all on public.kz_entries from anon, authenticated;

create table if not exists public.kz_spend (
  day date not null default (now() at time zone 'utc')::date,
  k text not null,                       -- treg
  who text not null default '',          -- rashid | bashir
  usd numeric(14, 6) not null default 0,
  n int not null default 0,
  primary key (day, k, who)
);
alter table public.kz_spend enable row level security;
revoke all on public.kz_spend from anon, authenticated;

create table if not exists public.kz_alerts (
  id bigserial primary key,
  at timestamptz not null default now(),
  key text not null unique,              -- what and when (one alert a day for one thing)
  level text not null default 'y',       -- r | y | i
  title text not null default '',
  text text not null default '',
  done boolean not null default false
);
create index if not exists kz_alerts_at on public.kz_alerts(at desc);
alter table public.kz_alerts enable row level security;
revoke all on public.kz_alerts from anon, authenticated;

-- ===== the server: count a paid call outside Claude (api/_rashid.js, api/_bashir.js) =====
create or replace function public.lm_kz_spend_add(p_secret text, p_k text, p_who text, p_usd numeric)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) or p_usd is null or p_usd < 0 or p_usd > 100 then return; end if;
  insert into kz_spend(k, who, usd, n) values (left(p_k, 20), left(coalesce(p_who, ''), 20), p_usd, 1)
  on conflict (day, k, who) do update set usd = kz_spend.usd + excluded.usd, n = kz_spend.n + 1;
end $$;
revoke all on function public.lm_kz_spend_add(text, text, text, numeric) from public;
grant execute on function public.lm_kz_spend_add(text, text, text, numeric) to anon, authenticated;

-- ===== everything Хазин knows about money =====
create or replace function public._lm_kz_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'utc')::date;
  m0 date := (date_trunc('month', now() at time zone 'utc') - interval '11 months')::date;
  safir jsonb := '[]'::jsonb;
  ai_m jsonb; tm hakim_marks; am hakim_marks;
begin
  if to_regclass('public.safir_items') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''m'', m, ''usd'', usd) order by m), ''[]''::jsonb) from (
      select to_char(created, ''YYYY-MM'') m, sum(cost) usd from safir_items where created >= $1 group by 1) x' into safir using m0;
  end if;
  select * into tm from hakim_marks where k = 'treg' order by at desc, id desc limit 1;
  select * into am from hakim_marks where k = 'ai' order by at desc, id desc limit 1;
  return jsonb_build_object(
    'now', now(),
    'services', (select coalesce(jsonb_agg(to_jsonb(s) - 'on_' || jsonb_build_object('on', s.on_) order by s.sort, s.k), '[]'::jsonb) from kz_services s),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'at', e.at, 'k', e.k, 'kind', e.kind, 'usd', e.usd, 'cur', e.cur, 'every', e.every, 'note', e.note, 'pic', e.pic is not null) order by e.at desc, e.id desc), '[]'::jsonb)
                from (select * from kz_entries where at > today - 400 or every <> 'once' order by at desc limit 400) e),
    'ai_m', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'src', src, 'usd', round(usd, 4), 'n', n)), '[]'::jsonb)
             from (select to_char(day, 'YYYY-MM') m, src, sum(usd) usd, sum(n) n from lm_ai_cost where day >= m0 group by 1, 2) x),
    'ai_today', (select coalesce(jsonb_object_agg(src, round(usd, 4)), '{}'::jsonb) from (select src, sum(usd) usd from lm_ai_cost where day = today group by src) x),
    'ai_avg7', (select coalesce(jsonb_object_agg(src, round(usd / 7, 4)), '{}'::jsonb) from (select src, sum(usd) usd from lm_ai_cost where day between today - 7 and today - 1 group by src) x),
    'ai_days', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'usd', round(usd, 4)) order by day), '[]'::jsonb) from (select day, sum(usd) usd from lm_ai_cost where day > today - 35 group by day) x),
    'spend', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'k', k, 'who', who, 'usd', round(usd, 4))), '[]'::jsonb)
              from (select to_char(day, 'YYYY-MM') m, k, who, sum(usd) usd from kz_spend where day >= m0 group by 1, 2, 3) x),
    'spend_today', (select coalesce(jsonb_object_agg(k || ':' || who, round(usd, 4)), '{}'::jsonb) from kz_spend where day = today),
    'safir', safir,
    'income', (select coalesce(jsonb_agg(jsonb_build_object('m', m, 'plan', plan, 'eur', eur, 'n', n)), '[]'::jsonb)
               from (select to_char(coalesce(paid, created), 'YYYY-MM') m, plan, sum(eur) eur, count(*) n from crypto_pay
                     where (status = 'finished' or (kz_act = 'pro' and until is not null)) and coalesce(paid, created) >= m0 group by 1, 2) x),
    -- the newest picture of the paid services (api/_billing.js, every morning) and the last one of each past month
    'pic', (select jsonb_build_object('day', day, 'at', at, 'spent', data->'spent', 'forecast', data->'forecast',
              'items', (select coalesce(jsonb_agg(jsonb_build_object('k', i->>'k', 'name', i->>'name', 'kind', i->>'kind', 'level', i->>'level', 'value', i->>'value', 'sub', i->>'sub', 'note', i->>'note',
                  'charge', i->'detail'->'charge', 'usage', i->'detail'->'usage', 'over', i->'detail'->'over', 'next', i->'detail'->'next', 'cost', i->'detail'->'cost', 'budget', i->'detail'->'budget', 'balance', i->'detail'->'balance', 'used', i->'detail'->'used')), '[]'::jsonb)
                from jsonb_array_elements(coalesce(data->'items', '[]'::jsonb)) i))
            from hakim_billing order by day desc limit 1),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('m', m,
                  'vercel', jsonb_path_query_first(data, '$.items[*] ? (@.k == "vercel").detail.charge'),
                  'maps', jsonb_path_query_first(data, '$.items[*] ? (@.k == "maps").detail.cost')) order by m), '[]'::jsonb)
               from (select distinct on (to_char(day, 'YYYY-MM')) to_char(day, 'YYYY-MM') m, data from hakim_billing where day >= m0 order by to_char(day, 'YYYY-MM'), day desc) x),
    'ai_left', case when am.id is null then null else round(am.bal - (_lm_ai_spent() - am.spent_at), 2) end,
    'ai_mark', case when am.id is null then null else jsonb_build_object('at', am.at, 'bal', am.bal, 'kind', am.kind) end,
    'treg_left', case when tm.id is null then null else round(tm.bal - coalesce((select sum(usd) from kz_spend where k = 'treg' and day >= (tm.at at time zone 'utc')::date), 0), 2) end,
    'treg_mark', case when tm.id is null then null else jsonb_build_object('at', tm.at, 'bal', tm.bal, 'kind', tm.kind) end,
    'users', (select count(*) from users),
    'lim', coalesce((select rules->'lim' from khazin_cfg where id = 1), '{}'::jsonb),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'level', level, 'title', title, 'text', text) order by at desc), '[]'::jsonb)
               from (select * from kz_alerts where not done and at > now() - interval '14 days' order by at desc limit 20) a)
  );
end $$;
revoke all on function public._lm_kz_data() from public, anon, authenticated;

create or replace function public.lm_kz_fin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_kz_data();
end $$;
revoke all on function public.lm_kz_fin() from public;
grant execute on function public.lm_kz_fin() to authenticated;

create or replace function public.lm_kz_raw(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_kz_data() || jsonb_build_object('cfg', (select jsonb_build_object('hired', hired, 'rules', rules, 'st', st) from khazin_cfg where id = 1));
end $$;
revoke all on function public.lm_kz_raw(text) from public;
grant execute on function public.lm_kz_raw(text) to anon, authenticated;

-- ===== the owner's hand =====
create or replace function public.lm_kz_svc_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_k text := lower(regexp_replace(coalesce(nullif(p->>'k', ''), p->>'name', ''), '[^a-zA-Z0-9а-яА-Я]+', '', 'g'));
begin
  if not _lm_is_admin() then return null; end if;
  if v_k = '' or coalesce(trim(p->>'name'), '') = '' then return jsonb_build_object('error', 'name'); end if;
  insert into kz_services as s(k, name, why, kind, usd, cur, next_at, mail, auto, on_, sort, note, updated)
  values (left(v_k, 30), left(trim(p->>'name'), 60), left(coalesce(p->>'why', ''), 120),
          case when p->>'kind' in ('plan', 'prepaid', 'usage', 'fee', 'year', 'free') then p->>'kind' else 'plan' end,
          nullif(p->>'usd', '')::numeric, case when p->>'cur' = '€' then '€' else '$' end, nullif(p->>'next_at', '')::date,
          case when p->>'mail' in ('hello', 'gmail', 'other', 'none') then p->>'mail' else 'gmail' end,
          false, coalesce((p->>'on')::boolean, true), 100, left(coalesce(p->>'note', ''), 200), now())
  on conflict (k) do update set name = excluded.name, why = excluded.why, kind = excluded.kind, usd = excluded.usd, cur = excluded.cur,
    next_at = excluded.next_at, mail = excluded.mail, on_ = excluded.on_, note = excluded.note, updated = now();
  return jsonb_build_object('ok', true, 'k', left(v_k, 30));
end $$;
revoke all on function public.lm_kz_svc_save(jsonb) from public;
grant execute on function public.lm_kz_svc_save(jsonb) to authenticated;

create or replace function public.lm_kz_svc_del(p_k text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  delete from kz_services where k = p_k and not auto;  -- the ones he reads himself stay
  return found;
end $$;
revoke all on function public.lm_kz_svc_del(text) from public;
grant execute on function public.lm_kz_svc_del(text) to authenticated;

-- A top-up of Anthropic or Treg also moves Хаким's balance mark (hakim_marks), so both see the same balance.
create or replace function public.lm_kz_entry_add(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  e kz_entries; mk text; last hakim_marks; spent numeric := _lm_ai_spent(); now_bal numeric; v numeric;
begin
  if not _lm_is_admin() then return null; end if;
  v := nullif(p->>'usd', '')::numeric;
  if v is null or v < 0 or v >= 1000000 or p->>'kind' not in ('spend', 'topup', 'income') then return jsonb_build_object('error', 'bad'); end if;
  if p->>'pic' is not null and (length(p->>'pic') > 400000 or left(p->>'pic', 11) <> 'data:image/') then return jsonb_build_object('error', 'pic'); end if;
  insert into kz_entries(at, k, kind, usd, cur, every, note, pic)
  values (coalesce(nullif(p->>'at', '')::date, (now() at time zone 'Europe/Amsterdam')::date), left(coalesce(p->>'k', ''), 30), p->>'kind', v,
          case when p->>'cur' = '€' then '€' else '$' end, case when p->>'every' in ('month', 'year') then p->>'every' else 'once' end,
          left(coalesce(p->>'note', ''), 300), p->>'pic')
  returning * into e;
  mk := case when e.kind = 'topup' and e.cur = '$' and e.k = 'anthropic' then 'ai' when e.kind = 'topup' and e.cur = '$' and e.k = 'treg' then 'treg' end;
  if mk is not null then
    select * into last from hakim_marks where k = mk order by at desc, id desc limit 1;
    now_bal := case when last.id is null then 0
                    when mk = 'ai' then last.bal - (spent - last.spent_at)
                    else last.bal - coalesce((select sum(usd) from kz_spend where k = 'treg' and day >= (last.at at time zone 'utc')::date), 0) end;
    insert into hakim_marks(k, kind, usd, bal, spent_at) values (mk, 'topup', v, greatest(now_bal, 0) + v, spent);
  end if;
  insert into khazin_log(kind, text) values ('act', 'Записал: ' || case e.kind when 'spend' then 'расход' when 'topup' then 'пополнение' else 'доход' end || ' ' || e.cur || e.usd || coalesce(' · ' || nullif(e.k, ''), ''));
  return jsonb_build_object('ok', true, 'id', e.id, 'mark', mk);
end $$;
revoke all on function public.lm_kz_entry_add(jsonb) from public;
grant execute on function public.lm_kz_entry_add(jsonb) to authenticated;

create or replace function public.lm_kz_entry_del(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  delete from kz_entries where id = p_id;
  return found;
end $$;
revoke all on function public.lm_kz_entry_del(bigint) from public;
grant execute on function public.lm_kz_entry_del(bigint) to authenticated;

create or replace function public.lm_kz_entry_pic(p_id bigint) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select pic from kz_entries where id = p_id);
end $$;
revoke all on function public.lm_kz_entry_pic(bigint) from public;
grant execute on function public.lm_kz_entry_pic(bigint) to authenticated;

-- Limits: month (the whole project, $), team_day and app_day (Claude a day, $), pre (a prepaid balance below, $),
-- due ('tell' | 'off': 3 days before a charge), spike ('tell' | 'off': a day twice above the usual).
create or replace function public.lm_kz_limits(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare l jsonb := '{}'::jsonb; k text; r jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  foreach k in array array['month', 'team_day', 'app_day', 'pre'] loop
    if p ? k then
      if nullif(p->>k, '') is null then l := l || jsonb_build_object(k, null);
      elsif (p->>k)::numeric between 0 and 100000 then l := l || jsonb_build_object(k, (p->>k)::numeric); end if;
    end if;
  end loop;
  foreach k in array array['due', 'spike', 'mail'] loop
    if p->>k in ('tell', 'off') then l := l || jsonb_build_object(k, p->>k); end if;
  end loop;
  update khazin_cfg set rules = jsonb_set(rules, '{lim}', coalesce(rules->'lim', '{}'::jsonb) || l), updated = now() where id = 1 returning rules->'lim' into r;
  return r;
end $$;
revoke all on function public.lm_kz_limits(jsonb) from public;
grant execute on function public.lm_kz_limits(jsonb) to authenticated;

create or replace function public.lm_kz_alert_done(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  update kz_alerts set done = true where id = p_id or (p_id = 0 and not done);
  return found;
end $$;
revoke all on function public.lm_kz_alert_done(bigint) from public;
grant execute on function public.lm_kz_alert_done(bigint) to authenticated;

-- The server writes an alert once (the key holds the day); true = new, then it may push.
create or replace function public.lm_kz_alert(p_secret text, p_key text, p_level text, p_title text, p_text text, p_st jsonb default null)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_st is not null then update khazin_cfg set st = st || p_st where id = 1; end if;
  if p_key is null then return false; end if;
  insert into kz_alerts(key, level, title, text) values (left(p_key, 80), left(p_level, 1), left(p_title, 120), left(p_text, 500))
  on conflict (key) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.lm_kz_alert(text, text, text, text, text, jsonb) from public;
grant execute on function public.lm_kz_alert(text, text, text, text, text, jsonb) to anon, authenticated;

-- Open alerts for «Решить» (src/khazin.ts khazinLoad adds them to his state).
create or replace function public.lm_kz_alerts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'level', level, 'title', title, 'text', text) order by at desc), '[]'::jsonb)
          from (select * from kz_alerts where not done and at > now() - interval '14 days' order by at desc limit 20) a);
end $$;
revoke all on function public.lm_kz_alerts() from public;
grant execute on function public.lm_kz_alerts() to authenticated;

select 'khazin-all ready' as ok;
