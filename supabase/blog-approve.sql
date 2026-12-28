-- Living Muslim: articles of the blog go out only after the owner's «Утвердить» (06.12.2026), and Хаким watches them.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql and hakim.sql (already run).
--
-- The project «Living Muslim SEO Geo» puts articles as files into blog/ru and blog/en of the repository (blog/README.md).
-- Every 15 minutes the cron (api/push-tick.js → api/_blog.js) reads the list of files from GitHub and keeps this table
-- in step. A new article (or a new version of one) waits for the owner: Марьям Катиба sends it to him («Для владельца»
-- → Катиба → «Статьи блога»). «Утвердить» lets it out on its date at 08:00 Amsterdam (the site is rebuilt), «Поправить»
-- sends his words to the authors (blog/_review.json on GitHub, written by .github/workflows/blog-review.yml).
-- The build (scripts/blog.mjs) asks lm_blog_public() which articles may be on the site.
-- Хаким checks that an approved article really came out, whether Google has it, IndexNow (Bing, Yandex) and the AI search.

create table if not exists public.blog_articles (
  lang text not null check (lang in ('ru', 'en')),
  slug text not null,
  path text not null default '',                 -- blog/ru/x.md
  sha text not null default '',                  -- git blob sha of the file now on main
  title text not null default '',
  descr text not null default '',
  date date,                                     -- the date in the file
  pub_date date,                                 -- the date it goes out, if the owner moved it (else date)
  pair text not null default '',
  words int not null default 0,
  draft boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'fix', 'skip')),
  approved_sha text,                             -- the version he approved
  decided timestamptz,
  note text not null default '',                 -- his last «Поправить» words for the authors
  history jsonb not null default '[]'::jsonb,    -- [{at, act, note}]
  first_seen timestamptz not null default now(),
  changed timestamptz not null default now(),    -- when the file last changed
  live_at timestamptz,                           -- Хаким saw it on living-muslim.app
  late_pushed date,                              -- «не вышла» push sent for this day
  asked_pushed text,                             -- sha of the version Katiba already sent to the owner
  tmr_pushed date,                               -- «завтра не выйдет» push sent for this day
  indexnow_at timestamptz,
  google text not null default '',               -- '' not checked | yes | no | err
  google_note text not null default '',
  google_at timestamptz,
  sitemap_at timestamptz,
  ai text not null default '',                   -- '' | yes | no
  ai_note text not null default '',
  ai_at timestamptz,
  primary key (lang, slug)
);
create table if not exists public.blog_state (
  id int primary key default 1 check (id = 1),
  last_sync timestamptz,
  tree text not null default '',                 -- sha of the blog folder on main last read
  deploy_at timestamptz,                         -- last rebuild Хаким asked Vercel for
  deploy_why text not null default ''
);
insert into public.blog_state(id) values (1) on conflict do nothing;
alter table public.blog_articles enable row level security;
alter table public.blog_state enable row level security;
revoke all on public.blog_articles, public.blog_state from anon, authenticated;

-- Articles that were on the site before approval started (dates up to 06.12.2026) count as approved.
create or replace function public._lm_blog_ams_today() returns date
language sql stable as $$ select (now() at time zone 'Europe/Amsterdam')::date $$;

create or replace function public._lm_blog_row(a public.blog_articles) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lang', a.lang, 'slug', a.slug, 'path', a.path, 'sha', a.sha, 'title', a.title, 'descr', a.descr,
    'date', a.date, 'pub', coalesce(a.pub_date, a.date), 'moved', a.pub_date is not null, 'pair', a.pair, 'words', a.words, 'draft', a.draft,
    'status', a.status, 'changed_after', a.status = 'approved' and a.approved_sha is distinct from a.sha,
    'decided', a.decided, 'note', a.note, 'history', a.history, 'first_seen', a.first_seen, 'changed', a.changed,
    'live_at', a.live_at, 'indexnow_at', a.indexnow_at, 'google', a.google, 'google_note', a.google_note, 'google_at', a.google_at,
    'sitemap_at', a.sitemap_at, 'ai', a.ai, 'ai_note', a.ai_note, 'ai_at', a.ai_at, 'asked_pushed', a.asked_pushed);
$$;
revoke all on function public._lm_blog_row(public.blog_articles) from public, anon, authenticated;

-- ---------- the cron (push secret) ----------
-- p_list: every article file now on main: [{lang, slug, path, sha, title, descr, date, pair, words, draft}].
-- New files wait for the owner; a changed file that is not out yet waits again (he approves a concrete version);
-- a «Поправить» article whose file changed is back with him. Files gone from main are removed.
create or replace function public.lm_blog_sync(p_secret text, p_list jsonb, p_tree text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; a blog_articles; n_new int := 0; n_back int := 0; v_date date;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if jsonb_typeof(p_list) is distinct from 'array' then return null; end if;
  for x in select * from jsonb_array_elements(p_list) loop
    continue when coalesce(x->>'lang', '') not in ('ru', 'en') or coalesce(x->>'slug', '') !~ '^[a-z0-9-]{1,120}$';
    v_date := case when coalesce(x->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'date')::date end;
    select * into a from blog_articles where lang = x->>'lang' and slug = x->>'slug' for update;
    if a.slug is null then
      insert into blog_articles(lang, slug, path, sha, title, descr, date, pair, words, draft, status, approved_sha, decided, history)
      values (x->>'lang', x->>'slug', left(coalesce(x->>'path', ''), 200), left(coalesce(x->>'sha', ''), 64), left(coalesce(x->>'title', ''), 300),
        left(coalesce(x->>'descr', ''), 400), v_date, left(coalesce(x->>'pair', ''), 120), coalesce((x->>'words')::int, 0), coalesce((x->>'draft')::boolean, false),
        case when v_date <= date '2026-12-06' and not coalesce((x->>'draft')::boolean, false) then 'approved' else 'pending' end,
        case when v_date <= date '2026-12-06' and not coalesce((x->>'draft')::boolean, false) then x->>'sha' end,
        case when v_date <= date '2026-12-06' and not coalesce((x->>'draft')::boolean, false) then now() end,
        case when v_date <= date '2026-12-06' and not coalesce((x->>'draft')::boolean, false)
          then jsonb_build_array(jsonb_build_object('at', now(), 'act', 'before', 'note', 'вышла до утверждения')) else '[]'::jsonb end);
      if v_date is null or v_date > date '2026-12-06' or coalesce((x->>'draft')::boolean, false) then n_new := n_new + 1; end if;
    else
      if a.sha is distinct from x->>'sha' then
        -- a new version: if it is not out yet, it waits for the owner again
        if a.status = 'fix' or (a.status = 'approved' and a.live_at is null) or a.status = 'pending' then
          if a.status <> 'pending' then n_back := n_back + 1; end if;
          a.status := 'pending';
          a.history := a.history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'version', 'note', 'пришла новая версия'));
        end if;
        a.changed := now();
      end if;
      update blog_articles set path = left(coalesce(x->>'path', ''), 200), sha = left(coalesce(x->>'sha', ''), 64), title = left(coalesce(x->>'title', ''), 300),
        descr = left(coalesce(x->>'descr', ''), 400), date = v_date, pair = left(coalesce(x->>'pair', ''), 120), words = coalesce((x->>'words')::int, 0),
        draft = coalesce((x->>'draft')::boolean, false), status = a.status, history = a.history, changed = a.changed
      where lang = a.lang and slug = a.slug;
    end if;
  end loop;
  delete from blog_articles b where not exists (select 1 from jsonb_array_elements(p_list) y where y->>'lang' = b.lang and y->>'slug' = b.slug);
  update blog_state set last_sync = now(), tree = coalesce(p_tree, '') where id = 1;
  return jsonb_build_object('new', n_new, 'back', n_back, 'total', (select count(*) from blog_articles));
end $$;

-- Everything the cron needs to decide what to check and whom to tell.
create or replace function public.lm_blog_cron(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object('today', _lm_blog_ams_today(), 'state', (select to_jsonb(s) from blog_state s where id = 1),
    'list', (select coalesce(jsonb_agg(_lm_blog_row(a) order by coalesce(a.pub_date, a.date) desc nulls first), '[]'::jsonb) from blog_articles a));
end $$;

-- The cron marks what it did: live_at, pushes, IndexNow, Google, the AI search. Only these fields.
create or replace function public.lm_blog_mark(p_secret text, p_lang text, p_slug text, p_patch jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_lang = '*' and p_slug = 'state' then
    update blog_state set deploy_at = coalesce((p_patch->>'deploy_at')::timestamptz, deploy_at), deploy_why = coalesce(p_patch->>'deploy_why', deploy_why) where id = 1;
    return true;
  end if;
  update blog_articles set
    live_at = case when p_patch ? 'live_at' then (p_patch->>'live_at')::timestamptz else live_at end,
    late_pushed = case when p_patch ? 'late_pushed' then (p_patch->>'late_pushed')::date else late_pushed end,
    tmr_pushed = case when p_patch ? 'tmr_pushed' then (p_patch->>'tmr_pushed')::date else tmr_pushed end,
    asked_pushed = case when p_patch ? 'asked_pushed' then p_patch->>'asked_pushed' else asked_pushed end,
    indexnow_at = case when p_patch ? 'indexnow_at' then (p_patch->>'indexnow_at')::timestamptz else indexnow_at end,
    google = case when p_patch ? 'google' then left(p_patch->>'google', 10) else google end,
    google_note = case when p_patch ? 'google_note' then left(p_patch->>'google_note', 300) else google_note end,
    google_at = case when p_patch ? 'google' then now() else google_at end,
    sitemap_at = case when p_patch ? 'sitemap_at' then (p_patch->>'sitemap_at')::timestamptz else sitemap_at end,
    ai = case when p_patch ? 'ai' then left(p_patch->>'ai', 10) else ai end,
    ai_note = case when p_patch ? 'ai_note' then left(p_patch->>'ai_note', 500) else ai_note end,
    ai_at = case when p_patch ? 'ai' then now() else ai_at end
  where lang = p_lang and slug = p_slug;
  return found;
end $$;

-- ---------- the owner («Для владельца» → Катиба → Статьи блога, and Хаким → Блог) ----------
create or replace function public.lm_blog_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object('today', _lm_blog_ams_today(), 'state', (select to_jsonb(s) from blog_state s where id = 1),
    'list', (select coalesce(jsonb_agg(_lm_blog_row(a) order by coalesce(a.pub_date, a.date) desc nulls first, a.lang desc), '[]'::jsonb) from blog_articles a));
end $$;

-- p_act: approve | fix (p_note = his words for the authors) | skip («не публиковать совсем») | back (to waiting) | move (p_date).
-- Approving an article whose date has passed moves it to today, so readers see the real date.
create or replace function public.lm_blog_decide(p_lang text, p_slug text, p_act text, p_note text default '', p_date date default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a blog_articles; t date := _lm_blog_ams_today();
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into a from blog_articles where lang = p_lang and slug = p_slug for update;
  if a.slug is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'approve' then
    update blog_articles set status = 'approved', approved_sha = a.sha, decided = now(),
      pub_date = case when coalesce(a.pub_date, a.date, t) < t and a.live_at is null then t else a.pub_date end,
      history = history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'approve'))
    where lang = p_lang and slug = p_slug;
  elsif p_act = 'fix' then
    if length(trim(coalesce(p_note, ''))) < 2 then return jsonb_build_object('r', 'note'); end if;
    update blog_articles set status = 'fix', decided = now(), note = left(trim(p_note), 2000),
      history = history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'fix', 'note', left(trim(p_note), 2000)))
    where lang = p_lang and slug = p_slug;
  elsif p_act = 'skip' then
    update blog_articles set status = 'skip', decided = now(),
      history = history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'skip', 'note', left(trim(coalesce(p_note, '')), 500)))
    where lang = p_lang and slug = p_slug;
  elsif p_act = 'back' then
    update blog_articles set status = 'pending', decided = now(), history = history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'back'))
    where lang = p_lang and slug = p_slug;
  elsif p_act = 'move' then
    if p_date is null or p_date < t then return jsonb_build_object('r', 'date'); end if;
    update blog_articles set pub_date = p_date, history = history || jsonb_build_array(jsonb_build_object('at', now(), 'act', 'move', 'note', p_date::text))
    where lang = p_lang and slug = p_slug;
  else
    return jsonb_build_object('r', 'act');
  end if;
  select * into a from blog_articles where lang = p_lang and slug = p_slug;
  return jsonb_build_object('r', 'ok', 'a', _lm_blog_row(a), 'today', t);
end $$;

-- ---------- public ----------
-- For the build (scripts/blog.mjs): which articles may be on the site and with which date. Titles only, no notes.
create or replace function public.lm_blog_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('lang', lang, 'slug', slug, 'date', coalesce(pub_date, date))), '[]'::jsonb)
  from blog_articles where status = 'approved';
$$;
-- For the authors (the SEO Geo project, through blog/_review.json): what waits, what to fix and what not to publish.
create or replace function public.lm_blog_review() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('updated', now(), 'articles', coalesce(jsonb_agg(jsonb_build_object('lang', lang, 'slug', slug, 'path', path, 'title', title,
      'status', status, 'date', coalesce(pub_date, date), 'note', case when status = 'fix' then note else '' end,
      'decided', decided, 'live', live_at is not null) order by coalesce(pub_date, date) desc nulls first, lang desc), '[]'::jsonb))
  from blog_articles where status <> 'approved' or live_at is null or decided > now() - interval '14 days';
$$;

revoke all on function public.lm_blog_sync(text, jsonb, text), public.lm_blog_cron(text), public.lm_blog_mark(text, text, text, jsonb) from public;
grant execute on function public.lm_blog_sync(text, jsonb, text), public.lm_blog_cron(text), public.lm_blog_mark(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.lm_blog_admin(), public.lm_blog_decide(text, text, text, text, date) to authenticated;
grant execute on function public.lm_blog_public(), public.lm_blog_review() to anon, authenticated;
select 'blog-approve ready' as result;
