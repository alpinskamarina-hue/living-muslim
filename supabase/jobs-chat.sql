-- «Работа» writes into «Круг → Чаты → Личные» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs/dm/mockup.png).
-- Not a chat of two and not a pretended person: a list of messages that only its owner can read. Nothing is written back.
-- Kept: the wishes of the form that the morning message needs (professions, countries, languages, the visa mark) and the vacancies sent.
-- Switching off forgets the wishes; «Удалить чат» and deleting the account remove everything.
-- Run after schema.sql and push.sql (lm_config push_secret). Safe to run again. Deletes nothing.

create table if not exists public.job_chat (
  uid uuid primary key references public.users(uid) on delete cascade,
  is_on boolean not null default false,
  a jsonb not null default '{}'::jsonb,
  tz text not null default 'Europe/Amsterdam',
  seen bigint not null default 0,
  done date,                                   -- the local day whose morning was looked through
  updated timestamptz not null default now()
);
create table if not exists public.job_msgs (
  id bigserial primary key,
  uid uuid not null references public.job_chat(uid) on delete cascade,
  key text not null,                           -- 'd:<local day>' or 'f:<local day>': never twice
  body jsonb not null,                         -- {k: 'first' | 'day', n, rows: [up to 3 ads]}
  at timestamptz not null default now(),
  unique (uid, key)
);
create index if not exists job_msgs_uid on public.job_msgs (uid, id);
create index if not exists job_chat_on on public.job_chat (uid) where is_on;
alter table public.job_chat enable row level security;
alter table public.job_msgs enable row level security;
revoke all on public.job_chat, public.job_msgs from anon, authenticated;
revoke all on sequence public.job_msgs_id_seq from anon, authenticated;

-- The chat as its owner sees it; null = there is none yet (and the probe of the app with p_uid null).
create or replace function public.lm_job_chat(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('on', c.is_on,
    'unread', (select count(*) from job_msgs m where m.uid = c.uid and m.id > c.seen),
    'msgs', coalesce((select json_agg(json_build_object('id', x.id, 'at', x.at, 'b', x.body) order by x.id) from (select * from job_msgs m where m.uid = c.uid order by m.id desc limit 30) x), '[]'::json))
    from job_chat c where c.uid = p_uid);
end $$;

-- The switch. On: the wishes, and the first message at once when the chat is empty. Off: the wishes are forgotten, the messages stay.
create or replace function public.lm_job_chat_set(p_uid uuid, p_token text, p_on boolean, p_a jsonb, p_tz text, p_first jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare z text := 'Europe/Amsterdam'; d date;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if coalesce(length(p_a::text), 0) > 6000 or coalesce(length(p_first::text), 0) > 16000 then return json_build_object('error', 'long'); end if;
  if exists (select 1 from pg_timezone_names where name = p_tz) then z := p_tz; end if;
  if not coalesce(p_on, false) then
    update job_chat set is_on = false, a = '{}'::jsonb, updated = now() where uid = p_uid;
    return lm_job_chat(p_uid, p_token);
  end if;
  if jsonb_typeof(p_a) is distinct from 'object' then return json_build_object('error', 'bad'); end if;
  d := (now() at time zone z)::date;
  insert into job_chat as c (uid, is_on, a, tz) values (p_uid, true, p_a, z)
    on conflict (uid) do update set is_on = true, a = excluded.a, tz = excluded.tz, updated = now();
  if jsonb_typeof(p_first) = 'object' and not exists (select 1 from job_msgs where uid = p_uid) then
    insert into job_msgs (uid, key, body) values (p_uid, 'f:' || d, p_first) on conflict do nothing;
  end if;
  return lm_job_chat(p_uid, p_token);
end $$;

create or replace function public.lm_job_chat_seen(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  update job_chat set seen = greatest(seen, least(p_id, coalesce((select max(id) from job_msgs where uid = p_uid), 0))) where uid = p_uid;
  return found;
end $$;

-- «Удалить чат»: the wishes and every message.
create or replace function public.lm_job_chat_del(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  delete from job_chat where uid = p_uid;
  return found;
end $$;

-- For /api/push-tick: whose morning has come (08:30 to 10:30 of their place) and was not looked through yet.
create or replace function public.lm_job_chat_due(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  return coalesce((select json_agg(x) from (
    select c.uid, c.a, l.d::date::text as day, (extract(epoch from (l.d::date + time '08:30') at time zone c.tz) * 1000)::bigint as at
    from job_chat c cross join lateral (select now() at time zone c.tz as d) l
    where c.is_on and l.d::time >= time '08:30' and l.d::time < time '10:30' and c.done is distinct from l.d::date
    order by c.done nulls first limit 200) x), '[]'::json);
end $$;

-- The morning was looked through; p_body null: nothing fresh, no message.
create or replace function public.lm_job_chat_add(p_secret text, p_uid uuid, p_day date, p_body jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select val from lm_config where key = 'push_secret') then return false; end if;
  update job_chat set done = p_day where uid = p_uid and is_on and done is distinct from p_day;
  if not found then return false; end if;
  if p_body is not null then
    insert into job_msgs (uid, key, body) values (p_uid, 'd:' || p_day, p_body) on conflict do nothing;
    delete from job_msgs where uid = p_uid and id not in (select id from job_msgs where uid = p_uid order by id desc limit 60);
  end if;
  return true;
end $$;

revoke all on function public.lm_job_chat(uuid, text), public.lm_job_chat_set(uuid, text, boolean, jsonb, text, jsonb), public.lm_job_chat_seen(uuid, text, bigint),
  public.lm_job_chat_del(uuid, text), public.lm_job_chat_due(text), public.lm_job_chat_add(text, uuid, date, jsonb) from public;
grant execute on function public.lm_job_chat(uuid, text), public.lm_job_chat_set(uuid, text, boolean, jsonb, text, jsonb), public.lm_job_chat_seen(uuid, text, bigint),
  public.lm_job_chat_del(uuid, text), public.lm_job_chat_due(text), public.lm_job_chat_add(text, uuid, date, jsonb) to anon, authenticated;
