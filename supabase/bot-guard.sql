-- Living Muslim: защита от роботов в базе (02.12). Вставить в Supabase → SQL Editor и нажать Run.
-- Ничего не удаляет и не меняет существующие данные. Можно запускать повторно.
--
-- 1) Лимиты «сколько раз за час с одного адреса»:
--    • новые профили (users): не больше 20 в час с одного IP. Обычный человек создаёт 1, семья за одним Wi-Fi — несколько.
--    • записи с лендинга (signups): не больше 10 в час с одного IP.
--    • заявки инвесторов (invest_leads): приходят с сервера Vercel, поэтому лимит общий: не больше 20 в час на всех.
--    Сверх лимита запись не создаётся, человек видит обычную ошибку «попробуйте позже». Запросы из SQL Editor не считаются.
-- 2) Шесть служебных таблиц (lm_config, lm_ai_config, lm_ai_usage, lm_photo_usage, lm_plans, push_subs) и так закрыты
--    правилами RLS, но у ролей anon/authenticated остались права на них. Забираем права, как у остальных 81 таблицы.
--    Приложение к ним напрямую не обращается, только через функции, поэтому ничего не сломается.
--    lm_courses (список курсов) остаётся открытым на чтение, как и сейчас.

create table if not exists public.lm_rate (
  kind text not null,
  ip text not null,
  hour timestamptz not null,
  n int not null default 0,
  primary key (kind, ip, hour)
);
alter table public.lm_rate enable row level security;
revoke all on public.lm_rate from anon, authenticated;

-- The caller's IP from the API request; empty for SQL Editor, cron and the like.
create or replace function public._lm_ip() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(trim(split_part(coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip',
    nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), ''), '');
$$;

-- +1 for (kind, ip) this hour; false when the limit is already used up.
create or replace function public._lm_rate_take(p_kind text, p_ip text, p_limit int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare h timestamptz := date_trunc('hour', now()); c int;
begin
  insert into lm_rate(kind, ip, hour, n) values (p_kind, p_ip, h, 1)
    on conflict (kind, ip, hour) do update set n = lm_rate.n + 1
    returning n into c;
  if random() < 0.02 then delete from lm_rate where hour < now() - interval '2 days'; end if;
  return c <= p_limit;
end $$;
revoke all on function public._lm_rate_take(text, text, int) from public, anon, authenticated;

create or replace function public._lm_bot_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare ip text := _lm_ip(); k text := tg_table_name; lim int; who text;
begin
  if k = 'invest_leads' then
    -- the form posts through our Vercel function, so every lead has the same IP: one shared limit
    if current_setting('request.headers', true) is null then return new; end if;
    who := '*'; lim := 20;
  else
    if ip = '' then return new; end if;   -- SQL Editor, service jobs
    who := ip; lim := case k when 'users' then 20 when 'signups' then 10 else 50 end;
  end if;
  if not _lm_rate_take(k, who, lim) then
    raise exception 'rate_limit' using errcode = 'P0429', hint = 'Too many requests, try again later';
  end if;
  return new;
end $$;
revoke all on function public._lm_bot_guard() from public, anon, authenticated;

drop trigger if exists lm_bot_guard on public.users;
create trigger lm_bot_guard before insert on public.users for each row execute function public._lm_bot_guard();
drop trigger if exists lm_bot_guard on public.signups;
create trigger lm_bot_guard before insert on public.signups for each row execute function public._lm_bot_guard();
drop trigger if exists lm_bot_guard on public.invest_leads;
create trigger lm_bot_guard before insert on public.invest_leads for each row execute function public._lm_bot_guard();

-- 2) Service tables: no direct access for anon/authenticated (functions keep working, they run as the owner).
revoke all on public.lm_config, public.lm_ai_config, public.lm_ai_usage, public.lm_photo_usage, public.lm_plans, public.push_subs
  from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.lm_courses from anon, authenticated;

-- Check: should show 3 triggers and no rights left on the six tables.
select 'triggers' as what, count(*)::text as n from pg_trigger where tgname = 'lm_bot_guard'
union all
select 'rights left', coalesce(string_agg(distinct table_name || ':' || privilege_type, ', '), 'none')
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
  and table_name in ('lm_config', 'lm_ai_config', 'lm_ai_usage', 'lm_photo_usage', 'lm_plans', 'push_subs');
