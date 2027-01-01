-- The circle «Работа по миру» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs-circle/mockup.png): Катиба gives two digests a day,
-- five remote jobs at 09:00 and five well-paid ones in Europe at 18:30 (api/_jobsCircle.js chooses them from the lists of «Работа»).
-- A published digest is an ordinary post of the common circle (by_k 'jobs'), so comments, reactions, views and «Поделиться» are the same.
-- Kept of a vacancy: what the list of «Работа» shows (title, place, pay, link) and a mark that its employer takes letters; never the address itself.
-- Run after katiba.sql, team.sql, usage.sql, world-share.sql and jobs-chat.sql. Safe to run again. Deletes nothing.

create table if not exists public.jobs_digests (
  id bigserial primary key,
  day date not null,                           -- the day in Amsterdam
  kind text not null check (kind in ('remote', 'europe')),
  at timestamptz not null,                     -- when it is to go out
  rows jsonb not null default '[]'::jsonb,
  body text not null default '', en text not null default '', card jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  post_id bigint references public.circle_posts(id) on delete set null,
  made timestamptz not null default now(),
  unique (day, kind)
);
create table if not exists public.jobs_digest_cfg (id int primary key check (id = 1), auto boolean not null default false);
insert into public.jobs_digest_cfg(id) values (1) on conflict do nothing;
create index if not exists circle_posts_jobs on public.circle_posts (at desc) where by_k = 'jobs';
alter table public.jobs_digests enable row level security;
alter table public.jobs_digest_cfg enable row level security;
revoke all on public.jobs_digests, public.jobs_digest_cfg from anon, authenticated;
revoke all on sequence public.jobs_digests_id_seq from anon, authenticated;

-- The server (the push secret) or the owner.
create or replace function public._lm_jobs_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(_lm_secret_ok(p_secret), false) or coalesce(_lm_is_admin(), false); $$;

-- The circle for everyone: the digests of 14 days, newest first. Older ones are not shown any more.
create or replace function public.lm_jobs_circle(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  return json_build_object('posts', coalesce((select json_agg(_lm_post_json(p, me) order by p.at desc) from (
    select * from circle_posts p where p.by_k = 'jobs' and p.code is null and not p.hidden and p.at <= now() and p.at > now() - interval '14 days'
    order by p.at desc limit 30) p), '[]'::json));
end $$;

-- What is needed to choose: what was made for the day, and what was given in 14 days.
create or replace function public.lm_jobs_digest_ctx(p_secret text, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_jobs_ok(p_secret) then return null; end if;
  return jsonb_build_object('have', (select coalesce(jsonb_agg(kind), '[]'::jsonb) from jobs_digests where day = p_day),
    'used', (select coalesce(jsonb_agg(jsonb_build_object('id', r->>'id', 't', r->>'t', 'c', r->>'c', 'cat', r->'cat'->>0, 'day', d.day, 'kind', d.kind)), '[]'::jsonb)
      from jobs_digests d cross join lateral jsonb_array_elements(d.rows) r where d.day > p_day - 14));
end $$;

-- A new digest or another choice for it. A published one does not change.
create or replace function public.lm_jobs_digest_save(p_secret text, p_day date, p_kind text, p_at timestamptz, p_rows jsonb, p_body text, p_en text, p_card jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare i bigint;
begin
  if not _lm_jobs_ok(p_secret) then return null; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5 or length(p_rows::text) > 16000 or length(p_card::text) > 20000 then return null; end if;
  insert into jobs_digests as d (day, kind, at, rows, body, en, card) values (p_day, p_kind, p_at, p_rows, left(p_body, 2000), left(p_en, 2000), p_card)
    on conflict (day, kind) do update set rows = excluded.rows, body = excluded.body, en = excluded.en, card = excluded.card, at = excluded.at, made = now() where d.status = 'draft'
    returning id into i;
  return i;
end $$;

-- Out it goes: at its hour, or now when the hour has passed.
create or replace function public._lm_jobs_post(p_id bigint) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare d jobs_digests; pid bigint;
begin
  select * into d from jobs_digests where id = p_id for update;
  if d.id is null or d.status <> 'draft' then return null; end if;
  insert into circle_posts(code, uid, body, en, link, card, by_k, vis, who, pinned, push, at)
    values (null, null, d.body, nullif(d.en, ''), null, d.card, 'jobs', 'public', 'all', false, false, greatest(now(), d.at)) returning id into pid;
  update jobs_digests set status = 'published', post_id = pid, at = greatest(now(), d.at) where id = d.id;
  return pid;
end $$;
create or replace function public.lm_jobs_digest_pub(p_id bigint) returns bigint
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_jobs_post(p_id);
end $$;
-- «Выходить без меня»: every minute of the two hours; only the digests of today whose hour has come.
create or replace function public.lm_jobs_digest_auto(p_secret text, p_day date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; x bigint;
begin
  if not _lm_secret_ok(p_secret) or not (select auto from jobs_digest_cfg where id = 1) then return 0; end if;
  for x in select id from jobs_digests where day = p_day and status = 'draft' and at <= now() loop
    if _lm_jobs_post(x) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
create or replace function public.lm_jobs_digest_cfg(p_auto boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update jobs_digest_cfg set auto = coalesce(p_auto, false) where id = 1;
  return (select auto from jobs_digest_cfg where id = 1);
end $$;

-- The owner's room: today's two and the numbers of 7 days (people, each once).
create or replace function public.lm_jobs_digest_list(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - interval '7 days'; d0 date := (now() at time zone 'utc')::date - 6;
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object('auto', (select auto from jobs_digest_cfg where id = 1),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'at', at, 'status', status, 'body', body, 'en', en, 'card', card, 'post', post_id) order by at), '[]'::jsonb) from jobs_digests where day = p_day),
    'week', jsonb_build_object(
      'saw', (select count(distinct h.k) from circle_post_hits h join circle_posts p on p.id = h.post_id where p.by_k = 'jobs' and h.kind = 'v' and h.at > since),
      'opened', (select count(distinct h.k) from circle_post_hits h join circle_posts p on p.id = h.post_id where p.by_k = 'jobs' and h.kind = 'o' and h.at > since),
      'subs', (select count(distinct vid) from usage where sec = 'jobs' and act = 'circle-sub' and day >= d0),
      'applied', (select count(distinct vid) from usage where sec = 'jobs' and act = 'circle-apply' and day >= d0)));
end $$;

-- Which vacancies of 14 days to look at again, and the mark «Уже закрыта».
create or replace function public.lm_jobs_digest_live(p_secret text, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', d.id, 'kind', d.kind, 'day', d.day, 'at', d.at, 'status', d.status, 'rows', d.rows, 'off', coalesce(p.card->'jobs'->'off', '[]'::jsonb)) x
      from jobs_digests d left join circle_posts p on p.id = d.post_id
      where (d.status = 'published' and p.id is not null and d.at > now() - interval '14 days') or (d.status = 'draft' and d.day = p_day)) y);
end $$;
create or replace function public.lm_jobs_digest_off(p_secret text, p_id bigint, p_off jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) or jsonb_typeof(p_off) is distinct from 'array' then return false; end if;
  update circle_posts p set card = jsonb_set(p.card, '{jobs,off}', p_off) from jobs_digests d where d.id = p_id and p.id = d.post_id and p.card ? 'jobs';
  return found;
end $$;

revoke all on function public._lm_jobs_ok(text), public._lm_jobs_post(bigint) from public, anon, authenticated;
revoke all on function public.lm_jobs_circle(uuid, text), public.lm_jobs_digest_ctx(text, date), public.lm_jobs_digest_save(text, date, text, timestamptz, jsonb, text, text, jsonb), public.lm_jobs_digest_pub(bigint),
  public.lm_jobs_digest_auto(text, date), public.lm_jobs_digest_cfg(boolean), public.lm_jobs_digest_list(date), public.lm_jobs_digest_live(text, date), public.lm_jobs_digest_off(text, bigint, jsonb) from public;
grant execute on function public.lm_jobs_circle(uuid, text), public.lm_jobs_digest_ctx(text, date), public.lm_jobs_digest_save(text, date, text, timestamptz, jsonb, text, text, jsonb), public.lm_jobs_digest_pub(bigint),
  public.lm_jobs_digest_auto(text, date), public.lm_jobs_digest_cfg(boolean), public.lm_jobs_digest_list(date), public.lm_jobs_digest_live(text, date), public.lm_jobs_digest_off(text, bigint, jsonb) to anon, authenticated;
select 'jobs-circle ready' as status, (select count(*) from public.jobs_digests) as digests;
