-- Living Muslim News: «Хабар», the news assistant of «Штаб» (06.12.2026, mockup /mnt/project-files/news-khabar).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs posts.sql, admin.sql, hakim.sql, katiba.sql.
--
-- Every 4 hours (api/push-tick.js → api/_khabar.js) Хабар reads the news feeds (Al Jazeera, Anadolu, Arab News,
-- 5Pillars, Islamnews …), keeps what matters to the Ummah and writes it short in Russian and English with the sources.
-- The news waits in «Штаб» → «Решить»; nothing goes out without the owner's «Опубликовать». A published news item is an
-- ordinary post of the common circle (circle_posts, code null) with by_k = 'khabar'; its card carries the news parts
-- (tag, sources, «что это значит для тебя», dua). At 18:30 he gathers «Умма за день»; it goes out at 19:30 with one push,
-- only if the owner approved it.

create table if not exists public.khabar_items (
  id bigserial primary key,
  day date not null,                                                     -- Amsterdam day it was found
  kind text not null default 'news' check (kind in ('news', 'digest')),
  tag text not null default 'ummah',                                     -- ummah | umrah | help | mosque | culture | science
  body text not null default '',                                         -- Russian: first line = title
  en text not null default '',
  mean text not null default '',                                         -- «Что это значит для тебя»
  mean_en text not null default '',
  dua jsonb,                                                             -- {"ar","ru","en"} for people in trouble
  srcs jsonb not null default '[]'::jsonb,                               -- [{"n": "Anadolu", "u": "https://…"}]
  official boolean not null default false,                               -- from an official source (Hajj ministry, Haramain…)
  link jsonb,                                                            -- {"l","l_en","u"}: a section of the app
  status text not null default 'draft' check (status in ('draft', 'held', 'published', 'skipped')),
  why text not null default '',                                          -- held: why he did not bring it as usual
  k text,                                                                -- the main source link, to not bring the same twice
  at timestamptz,                                                        -- digest: when it goes out
  post_id bigint references public.circle_posts(id) on delete set null,
  created timestamptz not null default now(),
  edited timestamptz
);
-- «Новости с пользой» (06.12): {topic, country, city, fact, fact_en, todo: [..], todo_en: [..]} — what to do and for whom.
alter table public.khabar_items add column if not exists u jsonb;
-- Редактор карточки (06.12): {size: s|m|l, color: tag|gr|hj|hu|li|nt, cover: icon|photo|none, icon, label: tag|urgent|good|official, space: tight|normal|loose}.
alter table public.khabar_items add column if not exists look jsonb;
-- Хабар учится (07.12): meta = {rules: [{id, t}] the owner's rules he applied, full: {n, w} the article he read whole, snip: true when only the feed's teaser}.
alter table public.khabar_items add column if not exists meta jsonb;
-- The owner's own cover photo (never a media photo): copied to circle_post_photo when published.
create table if not exists public.khabar_photo (
  id bigint primary key references public.khabar_items(id) on delete cascade,
  mime text not null,
  data bytea not null
);
alter table public.khabar_photo enable row level security;
revoke all on public.khabar_photo from anon, authenticated;
create unique index if not exists khabar_items_k on public.khabar_items (k) where k is not null;
create index if not exists khabar_items_day on public.khabar_items (day desc, id desc);

-- Every link he has read, with his verdict, so it is not read twice and «Отклонил сам» can be counted.
create table if not exists public.khabar_seen (
  k text primary key,
  v text not null default 'off',                                         -- pick | off (not about the Ummah) | politics | dup | fiqh | one | blood
  at timestamptz not null default now()
);
create table if not exists public.khabar_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,                                -- hired, off (paused), every, src {key: false}, digest, push
  st jsonb not null default '{}'::jsonb                                  -- last run, errors of the feeds, the last digest day
);
insert into public.khabar_cfg(id) values (1) on conflict do nothing;
alter table public.khabar_items enable row level security;
alter table public.khabar_seen enable row level security;
alter table public.khabar_cfg enable row level security;
revoke all on public.khabar_items, public.khabar_seen, public.khabar_cfg from anon, authenticated;

-- ---------- publishing ----------
create or replace function public._lm_khabar_post(p_id bigint) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare d khabar_items; v_at timestamptz; pu boolean; pid bigint; t text; card jsonb;
begin
  select * into d from khabar_items where id = p_id for update;
  if d.id is null or d.status = 'published' or length(trim(d.body)) < 2 then return null; end if;
  v_at := case when d.kind = 'digest' and d.at is not null and d.at > now() then d.at else now() end;
  -- Only «Умма за день» rings, once a day; news items come quietly (people open the circle).
  pu := d.kind = 'digest' and coalesce((select (cfg->>'push')::boolean from khabar_cfg where id = 1), true)
    and not exists (select 1 from circle_posts x where x.code is null and x.by_k = 'khabar' and x.push and x.at > v_at - interval '20 hours');
  t := split_part(d.body, E'\n', 1);
  card := jsonb_build_object('news', jsonb_build_object('tag', d.tag, 'kind', d.kind, 'src', d.srcs, 'mean', d.mean, 'mean_en', d.mean_en, 'dua', d.dua,
    't', left(t, 90), 't_en', left(split_part(d.en, E'\n', 1), 90), 'u', d.u, 'look', d.look));
  insert into circle_posts(code, uid, body, en, link, card, by_k, vis, who, pinned, push, at, photo)
  values (null, null, left(d.body, 2400), nullif(left(d.en, 2400), ''), d.link, card, 'khabar', 'public', 'all', false, pu, v_at,
    exists (select 1 from khabar_photo f where f.id = d.id) and coalesce(d.look->>'cover', '') = 'photo')
  returning id into pid;
  if coalesce(d.look->>'cover', '') = 'photo' then
    insert into circle_post_photo(id, mime, data) select pid, f.mime, f.data from khabar_photo f where f.id = d.id on conflict (id) do nothing;
  end if;
  update khabar_items set status = 'published', post_id = pid, at = v_at where id = d.id;
  update khabar_seen set v = 'pick' where k = d.k;
  return pid;
end $$;
revoke all on function public._lm_khabar_post(bigint) from public, anon, authenticated;

-- ---------- for the minute cron (api/push-tick.js), with the push secret ----------
create or replace function public.lm_khabar_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from khabar_cfg where id = 1),
    'st', (select st from khabar_cfg where id = 1),
    'seen', (select coalesce(jsonb_agg(k), '[]'::jsonb) from khabar_seen where at > now() - interval '4 days'),
    'recent', (select coalesce(jsonb_agg(split_part(body, E'\n', 1) order by id desc), '[]'::jsonb)
               from (select body, id from khabar_items where kind = 'news' and created > now() - interval '3 days' order by id desc limit 60) x),
    'useful_today', (select count(*) from khabar_items where kind = 'news' and u is not null and created > now() - interval '20 hours'));
end $$;

-- Save what he read: p_items (the news he brings) and p_seen ([{"k","v"}] every link he read, with the verdict).
create or replace function public.lm_khabar_save(p_secret text, p_day date, p_items jsonb, p_seen jsonb, p_st jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0; nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  insert into khabar_seen(k, v) select left(s->>'k', 400), left(coalesce(s->>'v', 'off'), 12)
    from jsonb_array_elements(coalesce(p_seen, '[]'::jsonb)) s where coalesce(s->>'k', '') <> '' on conflict (k) do nothing;
  delete from khabar_seen where at < now() - interval '10 days';
  for x in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 12 loop
    nid := null;
    insert into khabar_items(day, kind, tag, body, en, mean, mean_en, dua, srcs, official, link, status, why, k, u, meta)
    values (p_day, 'news', left(coalesce(x->>'tag', 'ummah'), 20), left(coalesce(x->>'body', ''), 2400), left(coalesce(x->>'en', ''), 2400),
      left(coalesce(x->>'mean', ''), 600), left(coalesce(x->>'mean_en', ''), 600), nullif(x->'dua', 'null'::jsonb), coalesce(x->'srcs', '[]'::jsonb),
      coalesce((x->>'official')::boolean, false), nullif(x->'link', 'null'::jsonb),
      case when x->>'status' = 'held' then 'held' else 'draft' end, left(coalesce(x->>'why', ''), 300), left(x->>'k', 400),
      case when jsonb_typeof(x->'u') = 'object' then x->'u' end, case when jsonb_typeof(x->'meta') = 'object' then x->'meta' end)
    on conflict do nothing returning id into nid;
    if nid is not null then n := n + 1; end if;
  end loop;
  update khabar_cfg set st = st || coalesce(p_st, '{}'::jsonb) where id = 1;
  return n;
end $$;

-- «Умма за день»: today's published news (to write the digest from) and whether the digest is already there.
create or replace function public.lm_khabar_day(p_secret text, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from khabar_cfg where id = 1),
    'have', exists (select 1 from khabar_items where kind = 'digest' and day = p_day),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'tag', i.tag, 'body', i.body, 'en', i.en, 'srcs', i.srcs, 'dua', i.dua,
        'rx', coalesce((select count(*) from jsonb_object_keys(p.reacts)), 0), 'views', coalesce(p.views, 0)) order by i.id), '[]'::jsonb)
      from khabar_items i left join circle_posts p on p.id = i.post_id
      where i.kind = 'news' and i.status = 'published' and i.at > now() - interval '24 hours'));
end $$;

create or replace function public.lm_khabar_digest(p_secret text, p_day date, p_d jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  if exists (select 1 from khabar_items where kind = 'digest' and day = p_day) then return 0; end if;
  insert into khabar_items(day, kind, tag, body, en, dua, srcs, link, status, at)
  values (p_day, 'digest', 'ummah', left(coalesce(p_d->>'body', ''), 2400), left(coalesce(p_d->>'en', ''), 2400), nullif(p_d->'dua', 'null'::jsonb),
    coalesce(p_d->'srcs', '[]'::jsonb), nullif(p_d->'link', 'null'::jsonb), 'draft', (p_d->>'at')::timestamptz)
  returning id into nid;
  return nid;
end $$;

-- ---------- for the owner («Штаб» → Хабар), checked by the signed-in email ----------
create or replace function public.lm_khabar_state(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from khabar_cfg where id = 1),
    'st', (select st from khabar_cfg where id = 1),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'day', i.day, 'kind', i.kind, 'tag', i.tag, 'body', i.body, 'en', i.en,
        'mean', i.mean, 'mean_en', i.mean_en, 'dua', i.dua, 'srcs', i.srcs, 'official', i.official, 'link', i.link, 'status', i.status, 'why', i.why,
        'at', i.at, 'created', i.created, 'post_id', i.post_id, 'u', i.u, 'look', i.look, 'meta', i.meta, 'has_photo', exists (select 1 from khabar_photo f where f.id = i.id),
        'post', (select jsonb_build_object('views', p.views, 'opens', p.opens, 'pushed', p.push, 'rx', (select count(*) from jsonb_object_keys(p.reacts)),
            'dua', (select count(*) from jsonb_each_text(p.reacts) r where r.value = '🤲')) from circle_posts p where p.id = i.post_id))
        order by i.id desc), '[]'::jsonb)
      from khabar_items i where i.day >= current_date - greatest(least(coalesce(p_days, 7), 30), 1)),
    'day', jsonb_build_object(
      'read', (select count(*) from khabar_seen where at > now() - interval '24 hours'),
      'brought', (select count(*) from khabar_items where kind = 'news' and created > now() - interval '24 hours'),
      'published', (select count(*) from khabar_items where kind = 'news' and status = 'published' and at > now() - interval '24 hours'),
      'off', (select coalesce(jsonb_object_agg(v, n), '{}'::jsonb) from (select v, count(*) n from khabar_seen where at > now() - interval '24 hours' and v <> 'pick' group by v) x)),
    'week', (select jsonb_build_object('views', coalesce(sum(views), 0), 'opens', coalesce(sum(opens), 0),
        'dua', coalesce(sum((select count(*) from jsonb_each_text(reacts) r where r.value = '🤲')), 0), 'posts', count(*))
      from circle_posts where code is null and by_k = 'khabar' and at > now() - interval '7 days'));
end $$;

-- 'publish', 'skip' («Убрать»), 'back' (an removed or held one back to «Решить»), 'unpublish' (take the post down).
create or replace function public.lm_khabar_act(p_id bigint, p_act text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d khabar_items; pid bigint;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into d from khabar_items where id = p_id;
  if d.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'publish' then
    pid := _lm_khabar_post(d.id);
    if pid is null then return jsonb_build_object('r', 'none'); end if;
    return jsonb_build_object('r', 'ok', 'post_id', pid, 'push', (select push from circle_posts where id = pid), 'at', (select at from circle_posts where id = pid));
  elsif p_act = 'skip' and d.status in ('draft', 'held') then update khabar_items set status = 'skipped' where id = d.id;
  elsif p_act = 'back' and d.status in ('skipped', 'held') then update khabar_items set status = 'draft' where id = d.id;
  elsif p_act = 'unpublish' and d.status = 'published' then
    delete from circle_posts where id = d.post_id;
    update khabar_items set status = 'draft', post_id = null where id = d.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- Change a news item that is not out yet: any of body, en, mean, mean_en, dua, link, tag.
create or replace function public.lm_khabar_edit(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d khabar_items; x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  select * into d from khabar_items where id = p_id;
  if d.id is null or d.status = 'published' then return null; end if;
  update khabar_items set
    body = case when x ? 'body' and length(trim(x->>'body')) >= 2 then left(x->>'body', 2400) else body end,
    en = case when x ? 'en' then left(coalesce(x->>'en', ''), 2400) else en end,
    mean = case when x ? 'mean' then left(coalesce(x->>'mean', ''), 600) else mean end,
    mean_en = case when x ? 'mean_en' then left(coalesce(x->>'mean_en', ''), 600) else mean_en end,
    dua = case when x ? 'dua' then nullif(x->'dua', 'null'::jsonb) else dua end,
    link = case when x ? 'link' then nullif(x->'link', 'null'::jsonb) else link end,
    tag = case when x ? 'tag' then left(x->>'tag', 20) else tag end,
    u = case when x ? 'u' then case when jsonb_typeof(x->'u') = 'object' then x->'u' end else u end,
    look = case when x ? 'look' then case when jsonb_typeof(x->'look') = 'object' then x->'look' end else look end,
    srcs = case when x ? 'srcs' and jsonb_typeof(x->'srcs') = 'array' then x->'srcs' else srcs end,
    meta = case when x ? 'meta' then coalesce(meta, '{}'::jsonb) || case when jsonb_typeof(x->'meta') = 'object' then x->'meta' else '{}'::jsonb end else meta end,
    edited = now()
  where id = d.id returning * into d;
  -- photo: {mime, b64} puts the owner's own cover, null takes it away.
  if x ? 'photo' then
    if jsonb_typeof(x->'photo') = 'object' and coalesce(x->'photo'->>'mime', '') ~ '^image/(jpeg|png|webp)$' and length(coalesce(x->'photo'->>'b64', '')) between 100 and 820000 then
      insert into khabar_photo(id, mime, data) values (d.id, x->'photo'->>'mime', decode(x->'photo'->>'b64', 'base64'))
      on conflict (id) do update set mime = excluded.mime, data = excluded.data;
    else delete from khabar_photo where id = d.id; end if;
  end if;
  return to_jsonb(d);
end $$;

-- The cover photo of an item for the owner's editor.
create or replace function public.lm_khabar_photo(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select jsonb_build_object('mime', mime, 'b64', encode(data, 'base64')) from khabar_photo where id = p_id);
end $$;
revoke all on function public.lm_khabar_photo(bigint) from public;
grant execute on function public.lm_khabar_photo(bigint) to authenticated;

-- «Нанять», sources, how often, the digest, pause.
create or replace function public.lm_khabar_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update khabar_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from khabar_cfg where id = 1);
end $$;

-- For «Хабар → Искать сейчас» from the owner's screen (api/ask.js op 'khabar'): is the signed-in person the owner.
-- (lm_is_admin from admin.sql is used.)

-- ---------- access ----------
revoke all on function public.lm_khabar_data(text), public.lm_khabar_save(text, date, jsonb, jsonb, jsonb), public.lm_khabar_day(text, date),
  public.lm_khabar_digest(text, date, jsonb), public.lm_khabar_state(int), public.lm_khabar_act(bigint, text), public.lm_khabar_edit(bigint, jsonb),
  public.lm_khabar_cfg_set(jsonb) from public;
grant execute on function public.lm_khabar_data(text), public.lm_khabar_save(text, date, jsonb, jsonb, jsonb), public.lm_khabar_day(text, date),
  public.lm_khabar_digest(text, date, jsonb) to anon, authenticated;
grant execute on function public.lm_khabar_state(int), public.lm_khabar_act(bigint, text), public.lm_khabar_edit(bigint, jsonb),
  public.lm_khabar_cfg_set(jsonb) to authenticated;

select 'khabar ready' as status;
