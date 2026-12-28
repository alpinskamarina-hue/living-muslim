-- Living Muslim: лимиты против роботов, шаг 1 аудита 09.12.2026. Вставить в Supabase → SQL Editor и нажать Run.
-- Ничего не удаляет из данных людей. Можно запускать повторно. Нужен уже запущенный bot-guard.sql (таблица lm_rate).
--
-- 1) lm_rate_srv: счётчик «сколько раз за час / за день» для наших функций на Vercel (помощник, хутба, перевод,
--    память помощника, еда текстом, гость на лендинге). Вызывается только с секретом сервера (push_secret).
-- 2) Лимиты на записи, которые телефон делает без входа, с одного адреса в час:
--    перенос данных (lm_move) 10, ошибки (lm_errors) 120, разделы (usage_batches) 120, (usage) 3000,
--    просмотры постов (circle_post_hits) 600, плакаты (lm_poster_hits) 300, личные ссылки (lm_ref_hits) 300,
--    согласие на письма (mail_prefs) 30. Обычный человек до них не доходит.
-- 3) Перенос данных: общий потолок 150 МБ на всю таблицу lm_move (сейчас там почти пусто), чтобы робот не забил базу.

-- 1) Счётчик для сервера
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
    return false;
  end if;
  return true;
end $$;
revoke all on function public.lm_rate_srv(text, text, text, int, boolean) from public, anon, authenticated;
grant execute on function public.lm_rate_srv(text, text, text, int, boolean) to anon, authenticated;

-- 2) Лимиты на записи без входа (по адресу, в час)
create or replace function public._lm_bot_guard2() returns trigger
language plpgsql security definer set search_path = public as $$
declare ip text := _lm_ip(); k text := tg_table_name; lim int;
begin
  if ip = '' then return new; end if;   -- SQL Editor, кроны, наш сервер без адреса
  lim := case k
    when 'lm_move' then 10 when 'lm_errors' then 120 when 'usage_batches' then 120 when 'usage' then 3000
    when 'circle_post_hits' then 600 when 'lm_poster_hits' then 300 when 'lm_ref_hits' then 300
    when 'mail_prefs' then 30 else 300 end;
  if not _lm_rate_take(k, ip, lim) then
    raise exception 'rate_limit' using errcode = 'P0429', hint = 'Too many requests, try again later';
  end if;
  if k = 'lm_move' and (select coalesce(sum(length(data)), 0) from lm_move) > 150000000 then
    raise exception 'move_full' using errcode = 'P0429', hint = 'Storage for moving data is full, try again later';
  end if;
  return new;
end $$;
revoke all on function public._lm_bot_guard2() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['lm_move', 'lm_errors', 'usage_batches', 'usage', 'circle_post_hits', 'lm_poster_hits', 'lm_ref_hits', 'mail_prefs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists lm_bot_guard2 on public.%I', t);
      execute format('create trigger lm_bot_guard2 before insert on public.%I for each row execute function public._lm_bot_guard2()', t);
    end if;
  end loop;
end $$;

select 'rate-guard ready' as status,
  (select count(*) from pg_trigger where tgname = 'lm_bot_guard2') as triggers,
  (select count(*) from pg_proc where proname = 'lm_rate_srv') as srv_fn;
