-- Команда помощников: доверие, навыки, связи, польза (08.12.2026, разбор команды, макет
-- /mnt/project-files/team-boost/mockup.png утверждён Ильгизом). Run once in Supabase → SQL Editor, after learn.sql,
-- khabar.sql, bashir.sql, rashid.sql and team.sql. Safe to run again.

-- ===== 1. «Навыки»: which rules really fit the work, at most 15 at a time =====
alter table public.learn_rules add column if not exists hits int not null default 0;
alter table public.learn_rules add column if not exists hit_at timestamptz;
create table if not exists public.learn_hits (
  rule_id bigint not null references public.learn_rules(id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  n int not null default 0,
  primary key (rule_id, day)
);
alter table public.learn_hits enable row level security;
revoke all on public.learn_hits from anon, authenticated;

-- The same answer as before, but a rule goes into the work only if it fits the task (its words meet the task's words),
-- up to 15: the fitting ones first, then the ones that fitted most often. Each fitting rule is counted (learn_hits),
-- so «Навыки» shows how often a rule really came into play in 7 days.
create or replace function public.lm_learn_for(p_secret text, p_agent text, p_q text, p_k int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare words text; q tsquery; found jsonb; picked jsonb; cap int := 15;
begin
  if not _lm_secret_ok(p_secret) or not _lm_learn_agent(p_agent) then return null; end if;
  select string_agg(w, ' | ') into words from (
    select distinct w from regexp_split_to_table(lower(left(coalesce(p_q, ''), 6000)), '[^[:alnum:]]+') w where length(w) >= 4 limit 40) x;
  if words is not null then
    q := to_tsquery('russian', words) || to_tsquery('english', words);
    with h as (
      select c.doc_id, d.title, c.page, c.body, ts_rank_cd(c.tsv, q) rk
      from learn_chunks c join learn_docs d on d.id = c.doc_id
      where d.status = 'ready' and d.agent in (p_agent, 'all') and c.tsv @@ q
      order by rk desc limit greatest(least(coalesce(p_k, 4), 8), 0))
    select coalesce(jsonb_agg(jsonb_build_object('doc', doc_id, 'title', title, 'page', page, 'body', body)), '[]'::jsonb) into found from h;
    update learn_docs set used = used + 1, used_at = now() where id in (select (x->>'doc')::bigint from jsonb_array_elements(found) x);
  end if;
  with r as (
    select r.id, r.t, r.kind, r.page, d.title, r.agent, r.hits,
      case when q is null then 0 else ts_rank(to_tsvector('russian', r.t) || to_tsvector('english', r.t), q) end rk
    from learn_rules r left join learn_docs d on d.id = r.doc_id
    where r.status = 'on' and r.agent in (p_agent, 'all')),
  top as (select * from r order by (rk > 0) desc, rk desc, hits desc, id limit cap)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 't', t, 'kind', kind, 'page', page, 'title', title, 'fit', rk > 0) order by agent = 'all', id), '[]'::jsonb)
    into picked from top;
  -- count the rules that fitted this task
  insert into learn_hits(rule_id, n) select (x->>'id')::bigint, 1 from jsonb_array_elements(picked) x where (x->>'fit')::boolean
    on conflict (rule_id, day) do update set n = learn_hits.n + 1;
  update learn_rules lr set hits = lr.hits + 1, hit_at = now() where id in (select (x->>'id')::bigint from jsonb_array_elements(picked) x where (x->>'fit')::boolean);
  delete from learn_hits where day < (now() at time zone 'utc')::date - 60;
  return jsonb_build_object(
    'rules', picked,
    'total', (select count(*) from learn_rules where status = 'on' and agent in (p_agent, 'all')),
    'examples', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'body', left(body, 1200), 'why', why)), '[]'::jsonb)
              from (select * from learn_docs where status = 'ready' and kind in ('good', 'bad') and agent in (p_agent, 'all') order by created_at desc limit 4) e),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', left(body, 1500))), '[]'::jsonb)
              from (select * from learn_docs where status = 'ready' and kind = 'text' and agent in (p_agent, 'all') order by agent = 'all', created_at desc limit 4) n),
    'hits', coalesce(found, '[]'::jsonb));
end $$;
revoke all on function public.lm_learn_for(text, text, text, int) from public, anon, authenticated;
grant execute on function public.lm_learn_for(text, text, text, int) to anon, authenticated;

-- The owner's shelf, now with the counts: hits (all time), hits7 (7 days), hit_at.
create or replace function public.lm_admin_learn_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'docs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent', agent, 'kind', kind, 'title', title, 'src', src, 'why', why,
              'body', left(body, 1500), 'pages', pages, 'chars', chars, 'status', status, 'summary', summary, 'note', note, 'cost', cost,
              'used', used, 'used_at', used_at, 'at', created_at) order by created_at desc), '[]'::jsonb) from learn_docs),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'agent', r.agent, 'doc', r.doc_id, 't', r.t, 'kind', r.kind, 'page', r.page,
              'status', r.status, 'at', r.created_at, 'hits', r.hits, 'hit_at', r.hit_at,
              'hits7', (select coalesce(sum(n), 0) from learn_hits h where h.rule_id = r.id and h.day > (now() at time zone 'utc')::date - 7)) order by r.created_at), '[]'::jsonb)
              from learn_rules r),
    'since', (select min(day) from learn_hits));
end $$;
revoke all on function public.lm_admin_learn_state() from public;
grant execute on function public.lm_admin_learn_state() to authenticated;

-- ===== 2. Доверие: Хабар publishes by himself what the owner trusts (the server picks the ids by his rules) =====
-- The trust lives in khabar_cfg.cfg.trust: {lvl: ask|hour|now, ask: {help, war, one, seo, digest}, stop: day, stop_ids: [], log: []}.
-- The drafts the cron looks at: the last day, not held.
create or replace function public.lm_khabar_trust_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from khabar_cfg where id = 1),
    'drafts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'tag', tag, 'body', body, 'en', en, 'mean', mean, 'srcs', srcs,
        'official', official, 'link', link, 'u', u, 'created', created, 'at', at, 'meta', meta) order by id), '[]'::jsonb)
      from khabar_items where status = 'draft' and created > now() - interval '24 hours'),
    'published', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tag', tag, 'u', u, 't', split_part(body, E'\n', 1), 'at', at)), '[]'::jsonb)
      from khabar_items where kind = 'news' and status = 'published' and at > now() - interval '3 hours'));
end $$;
revoke all on function public.lm_khabar_trust_data(text) from public, anon, authenticated;
grant execute on function public.lm_khabar_trust_data(text) to anon;

create or replace function public.lm_khabar_auto(p_secret text, p_ids jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x text; n int := 0; tr jsonb;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  tr := coalesce((select cfg->'trust' from khabar_cfg where id = 1), '{}'::jsonb);
  if coalesce(tr->>'lvl', 'ask') = 'ask' or tr->>'stop' = ((now() at time zone 'Europe/Amsterdam')::date)::text then return 0; end if;
  for x in select jsonb_array_elements_text(case when jsonb_typeof(p_ids) = 'array' then p_ids else '[]' end) limit 10 loop
    if coalesce(tr->'stop_ids', '[]'::jsonb) @> to_jsonb(x::bigint) then continue; end if;
    if exists (select 1 from khabar_items where id = x::bigint and kind in ('news', 'digest') and status = 'draft') then
      update khabar_items set meta = coalesce(meta, '{}'::jsonb) || '{"auto": true}'::jsonb where id = x::bigint;
      if _lm_khabar_post(x::bigint) is not null then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.lm_khabar_auto(text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_khabar_auto(text, jsonb) to anon;

-- Катиба at 12:00 (her «Сама»): not on a day the owner pressed «Остановить всё на сегодня», not a draft he stopped.
create or replace function public.lm_katiba_auto(p_secret text, p_day date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare d record; n int := 0; c jsonb;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  c := coalesce((select cfg from katiba_cfg where id = 1), '{}'::jsonb);
  if coalesce((c->>'auto')::boolean, false) is not true or c->>'stop' = p_day::text then return 0; end if;
  for d in select id from katiba_drafts where day = p_day and status = 'draft' order by at loop
    if coalesce(c->'stop_ids', '[]'::jsonb) @> to_jsonb(d.id) then continue; end if;
    if _lm_katiba_post(d.id, false) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.lm_katiba_auto(text, date) from public, anon, authenticated;
grant execute on function public.lm_katiba_auto(text, date) to anon;

-- ===== 3. Башир: what the owner does with each topic (he stops searching a topic the owner keeps skipping) =====
create or replace function public.lm_bashir_topics(p_secret text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else (
    select coalesce(jsonb_object_agg(topic, jsonb_build_object('found', f, 'done', d, 'skip', s)), '{}'::jsonb) from (
      select topic, count(*) f, count(*) filter (where status = 'done') d, count(*) filter (where status = 'skipped') s
      from bashir_items where created > now() - interval '14 days' group by topic) x) end;
$$;
revoke all on function public.lm_bashir_topics(text) from public, anon, authenticated;
grant execute on function public.lm_bashir_topics(text) to anon;

-- ===== 4. Связи: a task between the assistants is answered on the server, without the owner opening «Штаб» =====
-- The server (push-tick, with the push secret) calls one of the owner's own read functions — or the save of the task
-- list — as the owner. Only the functions named here. Nothing else is opened.
create or replace function public.lm_team_owner_call(p_secret text, p_fn text, p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare em text; uid uuid; names text[]; types text[]; parts text[] := '{}'; i int; r jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_fn not in ('lm_is_admin', 'lm_rashid_state', 'lm_rashid_kv_set', 'lm_admin_hakim_stats', 'lm_kh_state', 'lm_katiba_list',
      'lm_amin_state', 'lm_khazin_state', 'lm_khabar_state', 'lm_bashir_state', 'lm_fb_admin', 'lm_mh_state',
      'lm_admin_stats', 'lm_admin_other', 'lm_admin_mail', 'lm_admin_ga', 'lm_admin_sections', 'lm_admin_services', 'lm_admin_posters',
      'lm_chat_reports', 'lm_admin_dm_reports', 'lm_admin_posts', 'lm_halal_queue', 'lm_guide_queue', 'lm_guide_reports', 'lm_admin_open',
      'lm_admin_teachers', 'lm_admin_founders', 'lm_admin_sadaqa', 'lm_admin_nikah', 'lm_blog_comments_admin', 'lm_blog_admin', 'lm_admin_billing',
      'lm_amin_brief', 'lm_khazin_brief', 'lm_courses', 'lm_admin_hakim_set') then
    raise exception 'fn not allowed';
  end if;
  -- Хаким reads his settings by an empty «set»: only that, nothing is changed through here.
  if p_fn = 'lm_rashid_kv_set' and p_args->>'p_k' <> 'tasks' then raise exception 'fn not allowed'; end if;
  if p_fn = 'lm_admin_hakim_set' and coalesce(p_args->'p_settings', '{}'::jsonb) <> '{}'::jsonb then raise exception 'fn not allowed'; end if;
  select t.email into em from lm_team t where t.role = 'super' and t.active and (t.until is null or t.until > now()) order by t.invited_at limit 1;
  if em is null then select a.email into em from lm_admins a limit 1; end if;
  if em is null then return null; end if;
  select u.id into uid from auth.users u where lower(u.email) = em limit 1;
  perform set_config('request.jwt.claims', jsonb_build_object('email', em, 'sub', uid, 'role', 'authenticated')::text, true);
  select p.proargnames, (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality u(t, o))
    into names, types from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = p_fn limit 1;
  if names is not null then
    for i in 1 .. coalesce(array_length(names, 1), 0) loop
      if p_args ? names[i] then
        parts := parts || case when types[i] = 'jsonb' then format('%I => ($1->%L)', names[i], names[i])
                               else format('%I => ($1->>%L)::%s', names[i], names[i], types[i]) end;
      end if;
    end loop;
  end if;
  execute format('select to_jsonb(public.%I(%s))', p_fn, array_to_string(parts, ', ')) into r using coalesce(p_args, '{}'::jsonb);
  return r;
end $$;
revoke all on function public.lm_team_owner_call(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_team_owner_call(text, text, jsonb) to anon;

-- Мухтасиб → Катиба: what people break most often in 7 days (labels only, no people).
create or replace function public.lm_mh_labels(p_secret text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else (
    select coalesce(jsonb_object_agg(label, n), '{}'::jsonb) from (
      select label, count(*) n from mh_items where created > now() - interval '7 days' and label in ('spam', 'rude', 'scam', 'contact', 'photo', 'false')
      group by label) x) end;
$$;
revoke all on function public.lm_mh_labels(text) from public, anon, authenticated;
grant execute on function public.lm_mh_labels(text) to anon;

-- ===== 5. Польза за неделю: what each assistant did and what reached people (Monday, Хадиджа) =====
create or replace function public.lm_team_week(p_secret text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a timestamptz := p_from::timestamptz; b timestamptz := (p_to + 1)::timestamptz;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'cost', (select coalesce(jsonb_object_agg(src, round(s::numeric, 2)), '{}'::jsonb) from (select src, sum(usd) s from lm_ai_cost where day between p_from and p_to group by src) x),
    'khabar', (select jsonb_build_object(
        'brought', count(*) filter (where i.kind = 'news' and i.created >= a and i.created < b),
        'published', count(*) filter (where i.kind = 'news' and i.status = 'published' and i.at >= a and i.at < b),
        'auto', count(*) filter (where i.kind = 'news' and i.status = 'published' and i.at >= a and i.at < b and coalesce((i.meta->>'auto')::boolean, false)),
        'skipped', count(*) filter (where i.kind = 'news' and i.status = 'skipped' and i.created >= a and i.created < b),
        'views', coalesce(sum(p.views) filter (where i.at >= a and i.at < b), 0), 'opens', coalesce(sum(p.opens) filter (where i.at >= a and i.at < b), 0),
        'dua', coalesce(sum((select count(*) from jsonb_each_text(p.reacts) r where r.value = '🤲')) filter (where i.at >= a and i.at < b), 0))
      from khabar_items i left join circle_posts p on p.id = i.post_id),
    'katiba', (select jsonb_build_object(
        'drafts', count(*) filter (where d.day between p_from and p_to),
        'published', count(*) filter (where d.status = 'published' and d.day between p_from and p_to),
        'views', coalesce(sum(p.views) filter (where d.day between p_from and p_to), 0), 'opens', coalesce(sum(p.opens) filter (where d.day between p_from and p_to), 0))
      from katiba_drafts d left join circle_posts p on p.id = d.post_id),
    'bashir', (select jsonb_build_object('found', count(*), 'done', count(*) filter (where status = 'done'), 'skipped', count(*) filter (where status = 'skipped'),
        'clicks', (select count(distinct vid) from visits where day between p_from and p_to and utm ~ '^b[a-z0-9]{5,8}$'))
      from bashir_items where created >= a and created < b),
    'amin', (select jsonb_build_object('letters', count(*), 'people', count(*) filter (where cat in ('user', 'owner')), 'spam', count(*) filter (where cat = 'spam'),
        'sent', count(*) filter (where status = 'sent'))
      from amin_mail where at >= a and at < b),
    'muhtasib', (select jsonb_build_object('cases', count(*), 'self', count(*) filter (where status = 'auto'), 'decided', count(*) filter (where status = 'done'),
        'waiting', count(*) filter (where status = 'wait'))
      from mh_items where created >= a and created < b),
    'hakim', (select jsonb_build_object('red', count(*) filter (where level = 'red'), 'yellow', count(*) filter (where level = 'yellow'),
        'quiet', count(*) filter (where level = 'quiet'), 'closed', count(*) filter (where closed is not null))
      from hakim_incidents where opened >= a and opened < b),
    'khazin', (select jsonb_build_object('payments', count(*), 'paid', count(*) filter (where status in ('finished', 'confirmed')),
        'eur', coalesce(sum(eur) filter (where status in ('finished', 'confirmed')), 0))
      from crypto_pay where created >= a and created < b),
    'fb', (select jsonb_build_object('messages', count(*)) from lm_feedback where at >= a and at < b),
    'khadija', (select jsonb_build_object('items', count(*), 'sent', count(sent), 'seen', count(seen)) from kh_items where at >= a and at < b),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('to', e->>'to', 'from', e->>'from', 'st', e->>'st', 'at', e->>'at', 'done', e->>'done')), '[]'::jsonb)
      from rashid_kv, jsonb_array_elements(v->'list') e where k = 'tasks' and coalesce((e->>'at')::timestamptz, now()) >= a - interval '30 days'));
end $$;
revoke all on function public.lm_team_week(text, date, date) from public, anon, authenticated;
grant execute on function public.lm_team_week(text, date, date) to anon;

-- The owner reads the saved weeks (rashid_kv 'use:<monday>', written by Хадиджа on Monday).
create or replace function public.lm_team_use() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 'at', at) order by k desc), '[]'::jsonb)
    from (select * from rashid_kv where k like 'use:%' order by k desc limit 8) x);
end $$;
revoke all on function public.lm_team_use() from public;
grant execute on function public.lm_team_use() to authenticated;

select 'team-boost ready' as ok;
