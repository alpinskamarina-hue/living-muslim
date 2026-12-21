-- Living Muslim: Хаким следит за безопасностью (шаг 4 аудита 09.12.2026). Вставить в Supabase → SQL Editor и нажать Run.
-- Нужны уже запущенные bot-guard.sql, rate-guard.sql и hakim.sql. Данные людей не трогает. Можно запускать повторно.
--
-- 1) lm_rate_deny: сколько раз лимит сказал «нет» (вид, кто: адрес или id, час). Раньше отказы нигде не считались.
-- 2) lm_rate_srv записывает каждый отказ; лимиты базы видны как «дошёл до лимита за час». Лимиты остаются те же.
-- 3) _lm_sec_snapshot: отказы за час и сутки, новые входы за час, кто близок к лимиту помощника, размер базы.
--    lm_hakim_security (сервер, с секретом) для проверки каждые 15 минут, lm_admin_security (только владелец) для вкладки.

create table if not exists public.lm_rate_deny (
  kind text not null,
  who text not null,
  hour timestamptz not null,
  n int not null default 0,
  primary key (kind, who, hour)
);
alter table public.lm_rate_deny enable row level security;
revoke all on public.lm_rate_deny from anon, authenticated;

create or replace function public._lm_rate_deny_log(p_kind text, p_who text) returns void
language sql volatile security definer set search_path = public as $$
  insert into lm_rate_deny(kind, who, hour, n) values (left(p_kind, 40), left(coalesce(p_who, ''), 80), date_trunc('hour', now()), 1)
    on conflict (kind, who, hour) do update set n = lm_rate_deny.n + 1;
$$;
revoke all on function public._lm_rate_deny_log(text, text) from public, anon, authenticated;

-- Same as bot-guard.sql, plus the clean-up of old denials.
create or replace function public._lm_rate_take(p_kind text, p_ip text, p_limit int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare h timestamptz := date_trunc('hour', now()); c int;
begin
  insert into lm_rate(kind, ip, hour, n) values (p_kind, p_ip, h, 1)
    on conflict (kind, ip, hour) do update set n = lm_rate.n + 1
    returning n into c;
  if random() < 0.02 then
    delete from lm_rate where hour < now() - interval '2 days';
    delete from lm_rate_deny where hour < now() - interval '14 days';
  end if;
  return c <= p_limit;
end $$;
revoke all on function public._lm_rate_take(text, text, int) from public, anon, authenticated;

-- A trigger's raise rolls back the whole statement, its counter too, so a refused try of the database limits leaves
-- no trace: those are seen as «reached the limit this hour» (lm_rate.n >= limit) in _lm_sec_snapshot. The server
-- limits (lm_rate_srv) do not raise, so they write each refusal into lm_rate_deny.
create or replace function public.lm_rate_srv(p_secret text, p_kind text, p_who text, p_limit int, p_day boolean default true)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare h timestamptz := case when p_day then date_trunc('day', now()) else date_trunc('hour', now()) end; c int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if coalesce(p_kind, '') = '' or coalesce(p_who, '') = '' then return true; end if;
  insert into lm_rate(kind, ip, hour, n) values (left(p_kind, 40), left(p_who, 80), h, 1)
    on conflict (kind, ip, hour) do update set n = lm_rate.n + 1
    returning n into c;
  if random() < 0.02 then delete from lm_rate where hour < now() - interval '2 days'; end if;
  if c > greatest(p_limit, 1) then
    update lm_rate set n = n - 1 where kind = left(p_kind, 40) and ip = left(p_who, 80) and hour = h;
    perform _lm_rate_deny_log(p_kind, p_who);
    return false;
  end if;
  return true;
end $$;
revoke all on function public.lm_rate_srv(text, text, text, int, boolean) from public, anon, authenticated;
grant execute on function public.lm_rate_srv(text, text, text, int, boolean) to anon, authenticated;

-- Limits of the database triggers (bot-guard.sql, rate-guard.sql), to see who reached them.
create or replace function public._lm_rate_lim(p_kind text) returns int language sql immutable as $$
  select case p_kind when 'users' then 20 when 'signups' then 10 when 'invest_leads' then 20 when 'lm_move' then 10
    when 'lm_errors' then 120 when 'usage_batches' then 120 when 'usage' then 3000 when 'circle_post_hits' then 600
    when 'lm_poster_hits' then 300 when 'lm_ref_hits' then 300 when 'mail_prefs' then 30 else null end;
$$;

create or replace function public._lm_sec_snapshot() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  with hits as (
    -- server limits: real denials
    select kind, who, hour, n from lm_rate_deny where hour > now() - interval '25 hours'
    union all
    -- database limits: who reached the limit this hour (their extra tries were refused)
    select kind, ip, hour, 1 from lm_rate where _lm_rate_lim(kind) is not null and n >= _lm_rate_lim(kind) and hour > now() - interval '25 hours'
  )
  select jsonb_build_object(
    'deny_hour', (select coalesce(sum(n), 0) from hits where hour >= date_trunc('hour', now()) - interval '1 hour'),
    'deny_day', (select coalesce(sum(n), 0) from hits),
    'top', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
       select kind, who, sum(n)::int n, max(hour) last from hits group by kind, who order by 3 desc limit 12) x),
    'new_auth_hour', (select count(*) from auth.users where created_at > now() - interval '1 hour'),
    'new_auth_day', (select count(*) from auth.users where created_at > now() - interval '1 day'),
    'new_profiles_hour', (select count(*) from users where created > now() - interval '1 hour'),
    'ai_near', (select count(*) from lm_ai_usage where day = (now() at time zone 'utc')::date and n >= 25),
    'ai_tool_max', (select coalesce(max(n), 0) from lm_rate where kind = 'ai_tool' and hour = date_trunc('day', now())),
    'db_mb', round(pg_database_size(current_database()) / 1048576.0)::int,
    'move_mb', (select round(coalesce(sum(length(data)), 0) / 1048576.0)::int from lm_move),
    'at', now()
  );
$$;
revoke all on function public._lm_sec_snapshot() from public, anon, authenticated;

create or replace function public.lm_hakim_security(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_sec_snapshot();
end $$;
revoke all on function public.lm_hakim_security(text) from public, anon, authenticated;
grant execute on function public.lm_hakim_security(text) to anon, authenticated;

create or replace function public.lm_admin_security() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_sec_snapshot() || jsonb_build_object(
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'title', title, 'level', level, 'opened', opened, 'closed', closed) order by opened desc), '[]'::jsonb)
                  from (select * from hakim_incidents where k like 'sec:%' order by opened desc limit 10) i));
end $$;
revoke all on function public.lm_admin_security() from public, anon, authenticated;
grant execute on function public.lm_admin_security() to authenticated;

select 'security-watch ready' as status, _lm_sec_snapshot() ->> 'db_mb' as db_mb;
