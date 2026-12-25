-- Напоминания в Telegram через @Living_muslim_bot (25.12.2026). Run once in Supabase → SQL Editor. Safe to run again.
-- Only adds: one closed table and functions. Needs hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin).
-- The phone makes a random key and keeps it; the id is its sha256 (32 hex signs) and goes into the link
-- t.me/<bot>?start=rm<id>. The key changes the settings, the id can only connect a chat that is not connected yet.
-- No name, no @username, no phone number is kept: the chat number and what the app already sends for notifications.

create table if not exists public.tg_subs (
  id text primary key,
  chat bigint unique,
  is_on boolean not null default false,
  prefs jsonb not null default '{}'::jsonb,
  over jsonb not null default '{}'::jsonb,      -- what the person changed in the bot; the phone takes it over
  sent jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  linked_at timestamptz,                        -- the date of consent
  stopped_at timestamptz
);
alter table public.tg_subs enable row level security;
revoke all on public.tg_subs from anon, authenticated;

create or replace function public._lm_tg_id(p_key text) returns text
language sql immutable set search_path = public as $$
  select case when p_key ~ '^[0-9a-f]{32,64}$' then left(encode(sha256(convert_to(p_key, 'UTF8')), 'hex'), 32) end;
$$;
revoke all on function public._lm_tg_id(text) from public, anon, authenticated;

-- The phone saves what is needed for reminders. p_ack: the bot's changes this phone has already taken over.
create or replace function public.lm_tg_save(p_key text, p_prefs jsonb, p_ack jsonb default null)
returns json language plpgsql volatile security definer set search_path = public as $$
declare v_id text := _lm_tg_id(p_key); r tg_subs;
begin
  if v_id is null or jsonb_typeof(p_prefs) <> 'object' or length(p_prefs::text) > 20000 then return null; end if;
  if not exists (select 1 from tg_subs where id = v_id) and (select count(*) from tg_subs where chat is null) > 5000 then return null; end if;
  insert into tg_subs as t (id, prefs) values (v_id, p_prefs)
  on conflict (id) do update set
    over = case when t.over = p_ack then '{}'::jsonb else t.over end,
    prefs = p_prefs, updated_at = now()
  returning * into r;
  return json_build_object('on', r.chat is not null and r.is_on, 'over', r.over);
end $$;

create or replace function public.lm_tg_state(p_key text)
returns json language sql stable security definer set search_path = public as $$
  select coalesce((select json_build_object('on', chat is not null and is_on, 'over', over) from tg_subs where id = _lm_tg_id(p_key)),
    json_build_object('on', false, 'over', '{}'::json));
$$;

create or replace function public.lm_tg_off(p_key text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  delete from tg_subs where id = _lm_tg_id(p_key);
  return found;
end $$;

-- What comes from the bot (api/_remind_tg.js): link | get | set | stop | on.
create or replace function public.lm_tg_hook(p_secret text, p_act text, p_chat bigint, p_id text default null, p_patch jsonb default null)
returns json language plpgsql volatile security definer set search_path = public as $$
declare r tg_subs;
begin
  if not _lm_secret_ok(p_secret) or p_chat is null then return null; end if;
  if p_act = 'link' then
    if p_id is null or p_id !~ '^[0-9a-f]{32}$' then return null; end if;
    if exists (select 1 from tg_subs where id = p_id and chat is not null and chat <> p_chat) then return json_build_object('r', 'taken'); end if;
    delete from tg_subs where chat = p_chat and id <> p_id;   -- a new phone replaces the old one
    insert into tg_subs as t (id, chat, is_on, linked_at) values (p_id, p_chat, true, now())
    on conflict (id) do update set chat = p_chat, is_on = true, linked_at = now(), stopped_at = null
    returning * into r;
  elsif p_act = 'set' and jsonb_typeof(p_patch) = 'object' then
    update tg_subs set over = over || p_patch where chat = p_chat returning * into r;
  elsif p_act = 'stop' then
    update tg_subs set is_on = false, stopped_at = now() where chat = p_chat returning * into r;
  elsif p_act = 'on' then
    update tg_subs set is_on = true, linked_at = now(), stopped_at = null where chat = p_chat returning * into r;
  else
    select * into r from tg_subs where chat = p_chat;
  end if;
  if r.id is null then return null; end if;
  return json_build_object('r', 'ok', 'on', r.is_on, 'prefs', r.prefs || r.over);
end $$;

create or replace function public.lm_tg_list(p_secret text)
returns json language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  delete from tg_subs where (chat is null and updated_at < now() - interval '1 day')
    or (not is_on and stopped_at < now() - interval '30 days');
  return (select coalesce(json_agg(json_build_object('id', id, 'chat', chat, 'prefs', prefs, 'over', over, 'sent', sent)), '[]'::json)
    from tg_subs where chat is not null and is_on);
end $$;

-- One message is taken once, even if two minutes of the scheduler overlap. Keeps the last 60 keys.
create or replace function public.lm_tg_claim(p_secret text, p_id text, p_key text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update tg_subs t set sent = (select coalesce(jsonb_agg(v order by n), '[]'::jsonb) from (
      select v, n from jsonb_array_elements(t.sent || to_jsonb(p_key)) with ordinality x(v, n) order by n desc limit 60) k)
    where t.id = p_id and t.is_on and not (t.sent ? p_key);
  return found;
end $$;

-- «Возвращаем людей» in Штаб: how many people we can write to, and where. Numbers only.
create or replace function public.lm_admin_reach()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'push', (select count(*) from push_subs),
    'tg', (select count(*) from tg_subs where chat is not null and is_on),
    'tg_stop', (select count(*) from tg_subs where chat is not null and not is_on));
end $$;

revoke all on function public.lm_tg_save(text, jsonb, jsonb), public.lm_tg_state(text), public.lm_tg_off(text),
  public.lm_tg_hook(text, text, bigint, text, jsonb), public.lm_tg_list(text), public.lm_tg_claim(text, text, text), public.lm_admin_reach() from public;
grant execute on function public.lm_tg_save(text, jsonb, jsonb), public.lm_tg_state(text), public.lm_tg_off(text) to anon, authenticated;
grant execute on function public.lm_tg_hook(text, text, bigint, text, jsonb), public.lm_tg_list(text), public.lm_tg_claim(text, text, text) to anon;
revoke all on function public.lm_admin_reach() from anon;
grant execute on function public.lm_admin_reach() to authenticated;

select 'tg-remind ready' as r;
