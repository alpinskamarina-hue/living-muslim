-- Living Muslim: комментарии блога без входа и просмотры каждой статьи (01.01.2027, макет /mnt/project-files/blog-comments утверждён Ильгизом).
-- Run once in Supabase → SQL Editor, after blog-comments.sql, hakim.sql, bot-guard.sql and visits-net.sql. Safe to run again.
-- Nothing is deleted and no existing comment changes.
--
-- 1) blog_views: one row per browser, article and day: where it came from, read to the end, went on to the app.
--    The common counter (visits) keeps only the first article of a day, so the days before this file are filled from it.
--    Robots: the report counts only browsers that are in visits now. What the sweep sets aside leaves this report too.
-- 2) Comments without signing in: only the server adds them, after «not a robot» (api/_blogc.js, the push secret).
--    Of a guest only the name and the text are kept. Every guest comment waits for Ильгиз.
-- 3) One button «Показать и ответить», the push about a new comment, the report for Штаб → Аналитика → «Блог».

-- ===== 1. views =====
create table if not exists public.blog_views (
  day date not null default (now() at time zone 'utc')::date,
  vid text not null,
  lang text not null check (lang in ('ru', 'en')),
  slug text not null,
  src text not null default 'none',
  read boolean not null default false,
  app boolean not null default false,
  first_at timestamptz not null default now(),
  primary key (vid, slug, lang, day)
);
create index if not exists blog_views_day on public.blog_views (day);
alter table public.blog_views enable row level security;
revoke all on public.blog_views from anon, authenticated;

-- One word for where a reader came from; a site or a mark without a name of its own keeps its address.
create or replace function public._lm_blog_src(p_ref text, p_utm text, p_own boolean) returns text
language sql immutable set search_path = public as $$
  select case
    when u = 'share' then 'friends'
    when u ~ '^mail' then 'mail'
    when u ~ '^threads' or r ~ '(^|\.)threads\.(net|com)$' then 'threads'
    -- before Google: gemini.google.com is not the search
    when u ~ '^(chatgpt|openai|perplexity|claude|gemini|copilot)' or r ~ '(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com)$' then 'ai'
    when r ~ '(^|\.)google\.' or r ~ 'googlequicksearchbox' or u = 'google' then 'google'
    when r ~ '(^|\.)(yandex\.|ya\.ru$)' then 'yandex'
    when r ~ '(^|\.)(bing|duckduckgo|ecosia|yahoo|brave|startpage|qwant)\.' then 'search'
    when u ~ '^(tg|telegram)' or r = 't.me' or r ~ '^org\.telegram' then 'telegram'
    when u ~ '^(ig|instagram)' or r ~ '(^|\.)instagram\.com$' then 'instagram'
    when u ~ '^(fb|facebook)' or r ~ '(^|\.)facebook\.com$' then 'facebook'
    when u ~ '^(wa|whatsapp)' or r ~ '(^|\.)(whatsapp\.com|wa\.me)$' then 'whatsapp'
    when u ~ '^(yt|youtube)' or r ~ '(^|\.)(youtube\.com|youtu\.be)$' then 'youtube'
    when r ~ '(^|\.)(vk\.com|vk\.ru)$' then 'vk'
    when u ~ '^s[0-9]+$' then 'safir'
    when u <> '' then 'm:' || u
    when r <> '' then r
    when p_own then 'own'
    else 'none' end
  from (select lower(left(coalesce(p_ref, ''), 80)) r, case when coalesce(p_utm, '') ~* '^blog:' then '' else lower(left(coalesce(p_utm, ''), 60)) end u) x
$$;
revoke all on function public._lm_blog_src(text, text, boolean) from public, anon, authenticated;

-- From api/hit.js. art = 'slug' or 'en/slug'.
create or replace function public.lm_blog_view(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare k text := coalesce(p ->> 'vid', ''); a text := coalesce(p ->> 'art', ''); l text := 'ru';
begin
  if a like 'en/%' then l := 'en'; a := substr(a, 4); end if;
  if k !~ '^[a-z0-9]{8,40}$' or a !~ '^[a-z0-9-]{1,80}$' then return; end if;
  if (select count(*) from blog_views where vid = k and day = (now() at time zone 'utc')::date) >= 100 then return; end if;
  insert into blog_views as t (vid, lang, slug, src, read, app)
  values (k, l, a, left(_lm_blog_src(p ->> 'ref', p ->> 'utm', coalesce(p ->> 'own', '') = 'true'), 70),
    coalesce(p ->> 'read', '') = 'true', coalesce(p ->> 'app', '') = 'true')
  on conflict (vid, slug, lang, day) do update set read = t.read or excluded.read, app = t.app or excluded.app;
end $$;
revoke all on function public.lm_blog_view(jsonb) from public;
grant execute on function public.lm_blog_view(jsonb) to anon, authenticated;

-- The days before: the first article of a browser on a day.
insert into public.blog_views (day, vid, lang, slug, src, first_at)
select day, vid, case when lower(utm) like 'blog:en/%' then 'en' else 'ru' end, regexp_replace(lower(substr(utm, 6)), '^en/', ''), _lm_blog_src(ref, '', false), first_at
from public.visits where page = 'blog' and utm ~* '^blog:(en/)?[a-z0-9-]{1,80}$'
on conflict do nothing;

-- ===== 2. comments without signing in =====
alter table public.blog_comments alter column uid drop not null;
alter table public.blog_comments add column if not exists told timestamptz;

-- p: {slug, lang, name, body, parent, who}; who = a hash of the address, only for the limit of this hour (lm_rate).
create or replace function public.lm_blog_comment_guest(p_secret text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare s text := coalesce(p ->> 'slug', ''); l text := coalesce(p ->> 'lang', ''); b text := left(trim(coalesce(p ->> 'body', '')), 2000);
  n text := left(trim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g')), 40); w text := left(coalesce(p ->> 'who', ''), 64); up bigint; r blog_comments;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if s !~ '^[a-z0-9-]{1,80}$' or l not in ('ru', 'en') then return json_build_object('error', 'page'); end if;
  if length(b) < 2 then return json_build_object('error', 'empty'); end if;
  if n = '' then return json_build_object('error', 'name'); end if;
  if not _lm_rate_take('blogc', coalesce(nullif(w, ''), '?'), 6) or not _lm_rate_take('blogc', '*', 60)
    or (select count(*) from blog_comments where status = 'wait') >= 500 then return json_build_object('error', 'slow'); end if;
  if coalesce(p ->> 'parent', '') ~ '^\d{1,15}$' then
    select id into up from blog_comments where id = (p ->> 'parent')::bigint and slug = s and lang = l and status = 'ok' and parent is null;
  end if;
  insert into blog_comments(slug, lang, name, body, parent) values (s, l, n, b, up) returning * into r;
  return json_build_object('id', r.id, 'status', r.status);
end $$;
revoke all on function public.lm_blog_comment_guest(text, jsonb) from public;
grant execute on function public.lm_blog_comment_guest(text, jsonb) to anon, authenticated;

-- ===== 3. Штаб =====
-- «Показать и ответить»: the comment is shown and the answer of the team appears under it, both or none.
create or replace function public.lm_blog_comment_answer(p_id bigint, p_name text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c blog_comments; b text := left(trim(coalesce(p_body, '')), 2000);
begin
  if not _lm_is_admin() then return false; end if;
  update blog_comments set status = 'ok' where id = p_id returning * into c;
  if c.id is null then return false; end if;
  if b <> '' then
    insert into blog_comments(slug, lang, uid, name, body, parent, status, team)
    values (c.slug, c.lang, auth.uid(), coalesce(nullif(left(trim(coalesce(p_name, '')), 40), ''), 'Living Muslim'), b, coalesce(c.parent, c.id), 'ok', true);
  end if;
  return true;
end $$;

-- For the cron: how many wait, and the new ones. p_take: they are told now. Within an hour of the last push it stays quiet.
create or replace function public.lm_blog_comment_news(p_secret text, p_take boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
declare x json;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_take and not exists (select 1 from blog_comments where told > now() - interval '1 hour') then
    with t as (update blog_comments set told = now() where status = 'wait' and told is null and not team returning id, name, body)
    select json_agg(json_build_object('id', id, 'name', name, 'body', left(body, 200)) order by id) into x from t;
  end if;
  return json_build_object('wait', (select count(*) from blog_comments where status = 'wait'), 'new', coalesce(x, '[]'::json));
end $$;
revoke all on function public.lm_blog_comment_news(text, boolean) from public;
grant execute on function public.lm_blog_comment_news(text, boolean) to anon, authenticated;

-- Who is counted: a living browser of the counter, never the owner's phone.
create or replace function public._lm_blog_seen(p_from date) returns setof public.blog_views
language sql stable security definer set search_path = public as $$
  select b.* from blog_views b where b.day >= p_from and exists (select 1 from visits v where v.vid = b.vid)
    and not exists (select 1 from visits_other o where o.vid = b.vid and o.why = 'me')
$$;
revoke all on function public._lm_blog_seen(date) from public, anon, authenticated;

-- All articles in numbers; with p_slug one article: by days, where from, its comments. 0 days = all the time.
create or replace function public.lm_hq_blog(p_days int default 30, p_lang text default null, p_slug text default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'utc')::date; d0 date; s0 date;
begin
  if not _lm_is_admin() then return null; end if;
  d0 := case when coalesce(p_days, 30) <= 0 then date '2000-01-01' else today - least(p_days, 3650) + 1 end;
  if p_slug is null then
    return (with v as materialized (select * from _lm_blog_seen(d0)),
      c as materialized (select * from blog_comments where not team and status <> 'no')
      select json_build_object(
        'since', (select min(day) from blog_views),
        'readers', (select count(distinct vid) from v), 'read', (select count(distinct vid) from v where read),
        'wrote', (select count(*) from c where (created at time zone 'utc')::date >= d0),
        'rows', (select coalesce(json_agg(x), '[]') from (
          select lang, slug, coalesce(v.o, 0) o, coalesce(v.r, 0) r, coalesce(k.c, 0) c, coalesce(k.w, 0) w from
            (select lang, slug, count(distinct vid) o, count(distinct vid) filter (where read) r from v group by 1, 2) v
            full join (select lang, slug, count(*) filter (where (created at time zone 'utc')::date >= d0) c, count(*) filter (where status = 'wait') w from c group by 1, 2) k using (lang, slug)
          ) x where x.o + x.c + x.w > 0)));
  end if;
  s0 := greatest(d0, coalesce((select min(day) from blog_views where slug = p_slug and lang = p_lang), today), today - 89);
  if coalesce(p_days, 30) > 0 then s0 := greatest(d0, today - 89); end if;
  return (with v as materialized (select * from _lm_blog_seen(d0) where slug = p_slug and lang = p_lang)
    select json_build_object(
      'o', (select count(distinct vid) from v), 'r', (select count(distinct vid) from v where read), 'a', (select count(distinct vid) from v where app),
      'series', (select coalesce(json_agg(json_build_object('d', g::date, 'n', (select count(distinct vid) from v where day = g::date)) order by g), '[]') from generate_series(s0, today, interval '1 day') g),
      'src', (select coalesce(json_agg(json_build_object('k', k, 'n', n) order by n desc, k), '[]') from (
        -- a reader has one source here: the first one that is known
        select k, count(*) n from (select distinct on (vid) vid, src k from v order by vid, src in ('none', 'own'), first_at) q group by k) z),
      'comments', (select coalesce(json_agg(json_build_object('id', id, 'parent', parent, 'name', name, 'body', body, 'team', team, 'status', status, 'at', created) order by (status = 'wait') desc, id desc), '[]')
        from (select * from blog_comments where slug = p_slug and lang = p_lang order by (status = 'wait') desc, id desc limit 200) q)));
end $$;

revoke all on function public.lm_blog_comment_answer(bigint, text, text), public.lm_hq_blog(int, text, text) from public, anon;
grant execute on function public.lm_blog_comment_answer(bigint, text, text), public.lm_hq_blog(int, text, text) to authenticated;

select 'blog-views ready' as result, (select count(*) from public.blog_views) as views, (select count(*) from public.blog_comments) as comments;
