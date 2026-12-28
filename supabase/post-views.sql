-- Living Muslim: honest «видели» under the posts of the common circle (28.12.2026, Ильгиз).
-- Run once in Supabase → SQL Editor, after katiba.sql and visits-touch.sql. Safe to run again. Nothing is deleted:
-- views that were not people move to circle_post_hits_other with the reason, and the numbers are counted again.
--
-- Why: robots opened the feed like a new phone each time. On 28.12 the news about Mazar-i-Sharif had 17 views: 1 person and
-- 16 visits of Meta's robot in 15 minutes. visits (public/hit.js) has a filter for that, the posts had none.

-- 1) Who asks: a robot by its own name, or a page that is not our site (test links). Without headers (SQL Editor) nobody is one.
create or replace function public._lm_not_person() returns text
language plpgsql stable security definer set search_path = public as $$
declare h jsonb := nullif(current_setting('request.headers', true), '')::jsonb; ua text; site text;
begin
  if h is null then return null; end if;
  ua := coalesce(h ->> 'user-agent', '');
  if ua ~* '((?<!cu)bot\M|crawl|spider|slurp|headless|lighthouse|indexer|externalagent|externalhit|python|curl)' then return 'robot'; end if;
  site := lower(substring(coalesce(nullif(h ->> 'origin', ''), h ->> 'referer', '') from '^https?://([^/:]+)'));
  if site is not null and site !~ '(^|\.)living-muslim\.app$' then return 'test'; end if;
  return null;
end $$;
revoke all on function public._lm_not_person() from public, anon, authenticated;

-- 2) «Видели» and «Открыли», once per person or browser: as in katiba.sql, but only for people.
create or replace function public.lm_post_hit(p_ids jsonb, p_k text, p_kind text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; i bigint;
begin
  if p_kind not in ('v', 'o') or coalesce(length(p_k), 0) not between 6 and 64 or jsonb_typeof(p_ids) is distinct from 'array' then return 0; end if;
  if _lm_not_person() is not null then return 0; end if;
  for i in select (x #>> '{}')::bigint from jsonb_array_elements(p_ids) with ordinality t(x, k) where t.k <= 20 and (x #>> '{}') ~ '^\d+$' loop
    if exists (select 1 from circle_posts where id = i and code is null and at <= now()) then
      insert into circle_post_hits(post_id, k, kind) values (i, p_k, p_kind) on conflict do nothing;
      if found then
        if p_kind = 'v' then update circle_posts set views = views + 1 where id = i; else update circle_posts set opens = opens + 1 where id = i; end if;
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.lm_post_hit(jsonb, text, text) from public;
grant execute on function public.lm_post_hit(jsonb, text, text) to anon, authenticated;

-- 3) The old numbers. Only browsers without an account are looked at; views of accounts stay.
create table if not exists public.circle_post_hits_other (
  post_id bigint not null references public.circle_posts(id) on delete cascade,
  k text not null, kind text not null, at timestamptz not null, why text not null,
  primary key (post_id, k, kind)
);
alter table public.circle_post_hits_other enable row level security;
revoke all on public.circle_post_hits_other from anon, authenticated;

with dev as (select h.k, min(h.at) a, max(h.at) b from circle_post_hits h
    where not exists (select 1 from users u where u.uid::text = h.k) group by h.k),
  -- 'robot', 'test': named so in the server's log of 21–28.12; 'novisit': that browser never opened a page the way
  -- people do, no visit was counted around that minute (the log of those days is gone)
  log(t0, t1, why) as (values
    (timestamptz '2026-12-22 15:34:50+00', timestamptz '2026-12-22 15:35:55+00', 'robot'),
    ('2026-12-24 09:08:15+00', '2026-12-24 09:09:45+00', 'robot'),
    ('2026-12-24 21:39:19+00', '2026-12-24 21:39:23+00', 'test'),
    ('2026-12-24 22:15:50+00', '2026-12-24 22:15:54+00', 'test'),
    ('2026-12-26 18:26:15+00', '2026-12-26 18:26:19+00', 'test'),
    ('2026-12-26 21:35:22+00', '2026-12-26 21:35:27+00', 'robot'),
    ('2026-12-27 00:31:00+00', '2026-12-27 01:37:40+00', 'robot'),
    ('2026-12-28 06:02:20+00', '2026-12-28 06:17:10+00', 'robot'),
    ('2026-12-28 07:37:00+00', '2026-12-28 07:37:04+00', 'robot')),
  bad as (select d.k, coalesce(
      (select l.why from log l where d.a >= l.t0 and d.b <= l.t1 limit 1),
      case when d.b < d.a + interval '1 hour' and not exists (select 1 from visits v where v.day = (d.a at time zone 'utc')::date
        and v.first_at <= d.a + interval '1 minute' and v.last_at >= d.a - interval '30 minutes') then 'novisit' end) why from dev d),
  gone as (delete from circle_post_hits h using bad b where b.k = h.k and b.why is not null returning h.post_id, h.k, h.kind, h.at, b.why)
insert into circle_post_hits_other(post_id, k, kind, at, why) select post_id, k, kind, at, why from gone on conflict do nothing;

update circle_posts p set
  views = (select count(*) from circle_post_hits h where h.post_id = p.id and h.kind = 'v'),
  opens = (select count(*) from circle_post_hits h where h.post_id = p.id and h.kind = 'o')
where p.code is null;

select 'post-views ready' as status, (select count(distinct k) from circle_post_hits_other) as not_people,
  (select count(*) from circle_post_hits_other) as views_moved, (select count(*) from circle_post_hits) as views_left;
