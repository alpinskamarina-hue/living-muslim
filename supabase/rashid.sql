-- «Рашид · SEO и GEO», a team assistant of «Штаб» (07.12.2026, mockup /mnt/project-files/rashid approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql and push.sql (_lm_secret_ok).
--
-- Рашид answers for how people find Living Muslim in Google and in AI search (ChatGPT, Perplexity, Google AI, Claude).
-- The minute cron (api/push-tick.js → api/_rashid.js) reads the sitemaps, asks Search Console whether Google has each
-- new address, sends new addresses to IndexNow, reads the search queries, checks blog articles of the project
-- «Living Muslim SEO Geo» before they go out, asks AI search engines the questions our people ask, and writes a weekly
-- report with steps. He changes nothing on the site, in the base or in the articles: the owner decides.
--
-- rashid_urls: every address of the sitemaps, with what Google says about it.
-- rashid_kv:   his days, weeks, AI-search checks, article reviews and tasks (k = 'day:2026-12-07', 'week:2026-12-07',
--              'geo:2026-12-06', 'serp:2026-12-07', 'rev:ru:<slug>', 'tasks').

create table if not exists public.rashid_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,   -- hired, off, rules [{id,t,on,at,from,n}], props [{id,t,why,at}], qs [...], track [...], limit, treg
  st jsonb not null default '{}'::jsonb     -- last runs, progress of the AI-search round, money spent this month, errors
);
insert into public.rashid_cfg(id) values (1) on conflict do nothing;

create table if not exists public.rashid_urls (
  url text primary key,
  sec text not null default 'pages',                 -- news | blog | cities | quran | pages
  first_seen timestamptz not null default now(),
  old boolean not null default false,                -- was in the sitemap before Рашид started: not checked one by one
  google text not null default '',                   -- '' (not asked yet) | yes | no | err
  note text not null default '',                     -- what Google says («Crawled - currently not indexed» …)
  checked timestamptz,
  sent timestamptz,                                  -- sent to IndexNow
  gone boolean not null default false                -- no longer in the sitemaps
);
create index if not exists rashid_urls_new on public.rashid_urls (first_seen desc) where not old;

create table if not exists public.rashid_kv (
  k text primary key,
  v jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

alter table public.rashid_cfg enable row level security;
alter table public.rashid_urls enable row level security;
alter table public.rashid_kv enable row level security;
revoke all on public.rashid_cfg, public.rashid_urls, public.rashid_kv from anon, authenticated;

-- ---------- for the cron (api/_rashid.js), with the push secret ----------

create or replace function public.lm_rashid_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from rashid_cfg where id = 1),
    'st', (select st from rashid_cfg where id = 1),
    'known', (select count(*) from rashid_urls),
    -- what to ask Google about: new addresses of the last 30 days that Google does not have yet
    'due', (select coalesce(jsonb_agg(jsonb_build_object('url', url, 'sec', sec, 'first_seen', first_seen, 'google', google, 'checked', checked, 'sent', sent) order by checked nulls first, first_seen desc), '[]'::jsonb)
            from (select * from rashid_urls where not old and not gone and google <> 'yes' and first_seen > now() - interval '30 days'
                  order by checked nulls first, first_seen desc limit 60) u),
    'reviews', (select coalesce(jsonb_object_agg(k, v->>'sha'), '{}'::jsonb) from rashid_kv where k like 'rev:%'));
end $$;

-- New sitemap addresses: [{url, sec}]. Returns the addresses that were not known. The first run (empty table) marks
-- everything «old»: Рашид watches what appears from now on.
create or replace function public.lm_rashid_urls_add(p_secret text, p_urls jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare seed boolean; fresh jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  seed := not exists (select 1 from rashid_urls);
  with x as (select distinct on (u->>'url') left(u->>'url', 600) url, left(coalesce(u->>'sec', 'pages'), 10) sec
             from jsonb_array_elements(coalesce(p_urls, '[]'::jsonb)) u where coalesce(u->>'url', '') like 'https://%'),
       ins as (insert into rashid_urls(url, sec, old) select url, sec, seed from x on conflict (url) do nothing returning url, sec)
  select coalesce(jsonb_agg(jsonb_build_object('url', url, 'sec', sec)), '[]'::jsonb) into fresh from ins;
  -- addresses gone from the sitemaps (only when the list is full, not a failed read)
  if jsonb_array_length(coalesce(p_urls, '[]'::jsonb)) > 100 then
    with x as (select distinct u->>'url' url from jsonb_array_elements(p_urls) u)
    update rashid_urls r set gone = true where not r.gone and not exists (select 1 from x where x.url = r.url);
    with x as (select distinct u->>'url' url from jsonb_array_elements(p_urls) u)
    update rashid_urls r set gone = false where r.gone and exists (select 1 from x where x.url = r.url);
  end if;
  return jsonb_build_object('seed', seed, 'fresh', case when seed then '[]'::jsonb else fresh end, 'n', jsonb_array_length(fresh));
end $$;

-- What Google said, IndexNow: [{url, google, note, sent}].
create or replace function public.lm_rashid_urls_mark(p_secret text, p_marks jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  for x in select * from jsonb_array_elements(coalesce(p_marks, '[]'::jsonb)) limit 500 loop
    update rashid_urls set
      google = case when x ? 'google' then left(x->>'google', 6) else google end,
      note = case when x ? 'note' then left(coalesce(x->>'note', ''), 300) else note end,
      checked = case when x ? 'google' then now() else checked end,
      sent = case when coalesce((x->>'sent')::boolean, false) then now() else sent end
    where url = x->>'url';
    n := n + 1;
  end loop;
  return n;
end $$;

-- Save: p_kv [{k, v}] (whole value), p_st merged into st, p_cfg merged into cfg (his proposals of new skills).
create or replace function public.lm_rashid_save(p_secret text, p_kv jsonb, p_st jsonb, p_cfg jsonb default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb;
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  for x in select * from jsonb_array_elements(coalesce(p_kv, '[]'::jsonb)) limit 60 loop
    if coalesce(x->>'k', '') <> '' then
      insert into rashid_kv(k, v, at) values (left(x->>'k', 200), coalesce(x->'v', '{}'::jsonb), now())
      on conflict (k) do update set v = excluded.v, at = now();
    end if;
  end loop;
  update rashid_cfg set st = st || coalesce(p_st, '{}'::jsonb), cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  delete from rashid_kv where (k like 'day:%' and at < now() - interval '120 days') or (k like 'rev:%' and at < now() - interval '180 days');
  return true;
end $$;

-- What he needs for a report or a chat answer: the last days, weeks, AI-search checks and positions.
create or replace function public.lm_rashid_recent(p_secret text, p_days int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_rashid_view(p_days);
end $$;

-- ---------- the owner («Штаб» → Рашид), checked by the signed-in email ----------

create or replace function public._lm_rashid_view(p_days int) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cfg', (select cfg from rashid_cfg where id = 1),
    'st', (select st from rashid_cfg where id = 1),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 'at', at) order by k desc), '[]'::jsonb)
             from (select * from rashid_kv where k like 'day:%' order by k desc limit greatest(least(coalesce(p_days, 8), 30), 1)) d),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 'at', at) order by k desc), '[]'::jsonb)
              from (select * from rashid_kv where k like 'week:%' order by k desc limit 4) w),
    'geo', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 'at', at) order by k desc), '[]'::jsonb)
            from (select * from rashid_kv where k like 'geo:%' order by k desc limit 3) g),
    'serp', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 'at', at) order by k desc), '[]'::jsonb)
             from (select * from rashid_kv where k like 'serp:%' order by k desc limit 3) s),
    'reviews', (select coalesce(jsonb_object_agg(substr(k, 5), v), '{}'::jsonb) from rashid_kv where k like 'rev:%'),
    'tasks', (select v from rashid_kv where k = 'tasks'),
    'urls', jsonb_build_object(
      'known', (select count(*) from rashid_urls where not gone),
      'fresh', (select coalesce(jsonb_agg(to_jsonb(u) - 'old' - 'gone' order by first_seen desc), '[]'::jsonb)
                from (select * from rashid_urls where not old and not gone and first_seen > now() - interval '30 days' order by first_seen desc limit 300) u),
      'by', (select coalesce(jsonb_object_agg(sec, jsonb_build_object('n', n, 'yes', y, 'no', no_)), '{}'::jsonb) from (
               select sec, count(*) n, count(*) filter (where google = 'yes') y, count(*) filter (where google = 'no') no_
               from rashid_urls where not old and not gone and first_seen > now() - interval '30 days' group by sec) b)));
$$;
revoke all on function public._lm_rashid_view(int) from public, anon, authenticated;

create or replace function public.lm_rashid_state(p_days int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_rashid_view(p_days);
end $$;

-- «Нанять», pause, his skills (rules), the questions of the AI-search check, the queries he follows, limits.
create or replace function public.lm_rashid_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update rashid_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from rashid_cfg where id = 1);
end $$;

-- The owner marks tasks of the weekly report (k = 'tasks') or other values he may change: only 'tasks' and 'rev:*'.
create or replace function public.lm_rashid_kv_set(p_k text, p_v jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if p_k <> 'tasks' and p_k not like 'rev:%' then return null; end if;
  insert into rashid_kv(k, v, at) values (p_k, coalesce(p_v, '{}'::jsonb), now()) on conflict (k) do update set v = excluded.v, at = now();
  return p_v;
end $$;

-- ---------- access ----------
revoke all on function public.lm_rashid_data(text), public.lm_rashid_urls_add(text, jsonb), public.lm_rashid_urls_mark(text, jsonb),
  public.lm_rashid_save(text, jsonb, jsonb, jsonb), public.lm_rashid_recent(text, int), public.lm_rashid_state(int),
  public.lm_rashid_cfg_set(jsonb), public.lm_rashid_kv_set(text, jsonb) from public;
grant execute on function public.lm_rashid_data(text), public.lm_rashid_urls_add(text, jsonb), public.lm_rashid_urls_mark(text, jsonb),
  public.lm_rashid_save(text, jsonb, jsonb, jsonb), public.lm_rashid_recent(text, int) to anon, authenticated;
grant execute on function public.lm_rashid_state(int), public.lm_rashid_cfg_set(jsonb), public.lm_rashid_kv_set(text, jsonb) to authenticated;

select 'rashid ready' as status;
