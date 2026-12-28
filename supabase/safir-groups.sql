-- «Группы» у Сафира (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs safir.sql, admin.sql, usage.sql.
--
-- safir_groups: groups of Muslims in Facebook and Telegram Сафир found (or Ильгиз added), by country, with the answer of
-- the admin about posts. safir_grp_posts: a post prepared for one group about one service; Ильгиз publishes it by hand
-- and marks it done, so nothing is repeated in a group. safir_grp_cfg: the pauses, the countries, what we advertise.
-- The server (api/_safir_groups.js) writes with the push secret; the owner reads and marks.
-- People who came: visits.utm = safir_groups.label (the mark in the links of the group).

create table if not exists public.safir_groups (
  id bigserial primary key,
  created timestamptz not null default now(),
  plat text not null check (plat in ('fb', 'tg')),
  k text not null unique,                           -- fb:<slug or id> | tg:<name>
  url text not null default '',
  name text not null default '',
  country text not null default '',                 -- ISO code, '' = no country
  city text not null default '',
  lang text not null default 'ru' check (lang in ('ru', 'en')),
  people int,
  people_by text not null default '',               -- tg = read by Сафир, me = by hand, web = from the search
  people_at timestamptz,
  about text not null default '',                   -- who is there, one line
  status text not null default 'new' check (status in ('new', 'in', 'no', 'off')),  -- off = not for us, Сафир decided
  ads text not null default 'ask' check (ads in ('ask', 'wait', 'ok', 'no')),
  ads_why text not null default '',
  asked_at timestamptz,
  remind_at timestamptz,
  ru_ok boolean,                                    -- a Russian group without a country: his yes / no
  fit jsonb not null default '{}'::jsonb,           -- {best:[service], no:[service]}
  label text not null default '',
  letter text not null default '',
  letter_ru text not null default '',
  rank int not null default 0,
  note text not null default ''
);
create unique index if not exists safir_groups_label on public.safir_groups (label) where label <> '';
create index if not exists safir_groups_status on public.safir_groups (status, id desc);
alter table public.safir_groups enable row level security;
revoke all on public.safir_groups from anon, authenticated;

create table if not exists public.safir_grp_posts (
  id bigserial primary key,
  created timestamptz not null default now(),
  gid bigint not null references public.safir_groups(id) on delete cascade,
  svc text not null,
  lang text not null default 'ru',
  day date,                                         -- shown in «Сегодня» from this day
  text text not null default '',
  ru text not null default '',                      -- the translation of an English post
  why text not null default '',
  link text not null default '',
  shot text not null default '',
  status text not null default 'draft' check (status in ('draft', 'done', 'skip')),
  done_at timestamptz,
  cost numeric not null default 0
);
create index if not exists safir_grp_posts_gid on public.safir_grp_posts (gid, status, done_at desc);
-- one draft at a time in a group
create unique index if not exists safir_grp_posts_draft on public.safir_grp_posts (gid) where status = 'draft';
alter table public.safir_grp_posts enable row level security;
revoke all on public.safir_grp_posts from anon, authenticated;

create table if not exists public.safir_grp_cfg (id int primary key default 1 check (id = 1), cfg jsonb not null default '{}'::jsonb, st jsonb not null default '{}'::jsonb);
insert into public.safir_grp_cfg(id) values (1) on conflict do nothing;
alter table public.safir_grp_cfg enable row level security;
revoke all on public.safir_grp_cfg from anon, authenticated;

-- the posts with the people who came between this post and the next one of the same group
create or replace function public._lm_grp_posts() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('clicks', case when p.status = 'done' then (
      select count(distinct v.vid) from visits v
      where v.utm = g.label and g.label <> '' and v.day >= (p.done_at at time zone 'utc')::date
        and v.day < coalesce((select min((n.done_at at time zone 'utc')::date) from safir_grp_posts n
          where n.gid = p.gid and n.status = 'done' and n.done_at > p.done_at), 'infinity'::date)) else 0 end) order by p.id desc), '[]'::jsonb)
  from safir_grp_posts p join safir_groups g on g.id = p.gid
  where p.status <> 'skip';
$$;
revoke all on function public._lm_grp_posts() from public, anon, authenticated;

-- ---------- for the server, with the push secret ----------
create or replace function public.lm_safir_grp_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from safir_grp_cfg where id = 1),
    'st', (select st from safir_grp_cfg where id = 1),
    'groups', (select coalesce(jsonb_agg(to_jsonb(g) order by g.id), '[]'::jsonb) from safir_groups g where g.status <> 'off'),
    'off', (select coalesce(jsonb_agg(g.k), '[]'::jsonb) from safir_groups g where g.status = 'off'),
    'posts', _lm_grp_posts());
end $$;

-- p: {groups: [new rows], posts: [new rows], gupd: [{id, …}], pupd: [{id, …}], st: {…}}. Answers with the new ids.
create or replace function public.lm_safir_grp_srv(p_secret text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; nid bigint; gids jsonb := '[]'; pids jsonb := '[]';
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p->'groups', '[]')) loop
    nid := null;
    insert into safir_groups(plat, k, url, name, country, city, lang, people, people_by, people_at, about, status, ads, ads_why, fit, label, rank)
    values (x->>'plat', left(x->>'k', 120), left(coalesce(x->>'url', ''), 300), left(coalesce(x->>'name', ''), 160), left(coalesce(x->>'country', ''), 2), left(coalesce(x->>'city', ''), 60),
      case when x->>'lang' = 'en' then 'en' else 'ru' end, (x->>'people')::int, coalesce(x->>'people_by', ''), case when x->>'people' is not null then now() end,
      left(coalesce(x->>'about', ''), 300), case when x->>'status' in ('new', 'in', 'no', 'off') then x->>'status' else 'new' end,
      case when x->>'ads' = 'no' then 'no' else 'ask' end, left(coalesce(x->>'ads_why', ''), 300), coalesce(x->'fit', '{}'), left(coalesce(x->>'label', ''), 60), coalesce((x->>'rank')::int, 0))
    on conflict do nothing returning id into nid;
    if nid is not null then gids := gids || to_jsonb(nid); end if;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'gupd', '[]')) loop
    update safir_groups set
      name = coalesce(left(x->>'name', 160), name), about = coalesce(left(x->>'about', 300), about),
      people = case when x ? 'people' then (x->>'people')::int else people end, people_by = coalesce(x->>'people_by', people_by),
      people_at = case when x ? 'people' then now() else people_at end,
      letter = coalesce(left(x->>'letter', 3000), letter), letter_ru = coalesce(left(x->>'letter_ru', 3000), letter_ru)
    where id = (x->>'id')::bigint;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'posts', '[]')) loop
    nid := null;
    -- a new draft takes the place of the old one of the group
    delete from safir_grp_posts where gid = (x->>'gid')::bigint and status = 'draft';
    insert into safir_grp_posts(gid, svc, lang, day, text, ru, why, link, shot, cost)
    values ((x->>'gid')::bigint, left(x->>'svc', 30), case when x->>'lang' = 'en' then 'en' else 'ru' end, coalesce((x->>'day')::date, (now() at time zone 'Europe/Amsterdam')::date),
      left(coalesce(x->>'text', ''), 6000), left(coalesce(x->>'ru', ''), 6000), left(coalesce(x->>'why', ''), 600), left(coalesce(x->>'link', ''), 300), left(coalesce(x->>'shot', ''), 500), coalesce((x->>'cost')::numeric, 0))
    returning id into nid;
    pids := pids || to_jsonb(nid);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'pupd', '[]')) loop
    update safir_grp_posts set text = coalesce(left(x->>'text', 6000), text), ru = coalesce(left(x->>'ru', 6000), ru), cost = cost + coalesce((x->>'add_cost')::numeric, 0)
    where id = (x->>'id')::bigint and status = 'draft';
  end loop;
  if p ? 'st' then update safir_grp_cfg set st = st || (p->'st') where id = 1; end if;
  return jsonb_build_object('groups', gids, 'posts', pids);
end $$;

-- ---------- for the owner ----------
create or replace function public.lm_safir_grp_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 date := (now() at time zone 'utc')::date - 29;
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from safir_grp_cfg where id = 1),
    'st', (select st from safir_grp_cfg where id = 1),
    'groups', (select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object(
        'clicks', (select count(distinct v.vid) from visits v where g.label <> '' and v.utm = g.label and v.day >= d0),
        -- of them: opened the app itself (one of its main tabs), not only the page of the service
        'opened', (select count(distinct v.vid) from visits v where g.label <> '' and v.utm = g.label and v.day >= d0
          and exists (select 1 from usage u where u.vid = v.vid and u.day >= v.day and u.act = 'open' and u.sec in ('today', 'practice', 'services', 'circle', 'goals', 'profile')))) order by g.id desc), '[]'::jsonb)
      from safir_groups g where g.status in ('new', 'in')),
    'posts', _lm_grp_posts());
end $$;

-- «Берём» / «Нет», the answer of the admin, the fields he fills by hand
create or replace function public.lm_safir_grp_set(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  update safir_groups set
    status = case when x->>'status' in ('new', 'in', 'no') then x->>'status' else status end,
    name = case when nullif(trim(x->>'name'), '') is not null then left(trim(x->>'name'), 160) else name end,
    country = case when x->>'country' ~ '^([A-Z]{2})?$' then x->>'country' else country end,
    city = case when x ? 'city' then left(trim(coalesce(x->>'city', '')), 60) else city end,
    lang = case when x->>'lang' in ('ru', 'en') then x->>'lang' else lang end,
    people = case when x ? 'people' then case when x->>'people' ~ '^\d{1,8}$' then (x->>'people')::int end else people end,
    people_by = case when x ? 'people' then 'me' else people_by end,
    ads = case when x->>'ads' in ('ask', 'wait', 'ok', 'no') then x->>'ads' else ads end,
    ads_why = case when x ? 'ads' then left(coalesce(x->>'ads_why', ''), 300) else ads_why end,
    asked_at = case when x->>'ads' = 'wait' then case when ads = 'wait' then coalesce(asked_at, now()) else now() end else asked_at end,
    remind_at = case when x->>'ads' = 'wait' then now() + interval '5 days' when x ? 'ads' then null else remind_at end,
    ru_ok = case when x ? 'ru_ok' then (x->>'ru_ok')::boolean else ru_ok end,
    fit = case when jsonb_typeof(x->'fit') = 'object' then x->'fit' else fit end,
    letter = case when x ? 'letter' then left(coalesce(x->>'letter', ''), 3000) else letter end,
    note = case when x ? 'note' then left(coalesce(x->>'note', ''), 300) else note end
  where id = p_id and status <> 'off';
  -- a refused or removed group keeps no draft
  delete from safir_grp_posts p using safir_groups g where p.gid = p_id and g.id = p_id and p.status = 'draft' and (g.status <> 'in' or g.ads = 'no' or (g.country = 'RU' and g.plat = 'tg'));
  return (select to_jsonb(g) from safir_groups g where g.id = p_id);
end $$;

-- «Опубликовал» (done), «Вернуть» (back), «Не сегодня» (later: tomorrow), «Убрать» (skip), the text by hand (text)
create or replace function public.lm_safir_grp_post(p_id bigint, p_act text, p_text text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r safir_grp_posts;
begin
  if not _lm_is_admin() then return null; end if;
  select * into r from safir_grp_posts where id = p_id for update;
  if r.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'done' and r.status = 'draft' then update safir_grp_posts set status = 'done', done_at = now() where id = p_id;
  elsif p_act = 'back' and r.status = 'done' then
    if exists (select 1 from safir_grp_posts where gid = r.gid and status = 'draft') then return jsonb_build_object('r', 'busy'); end if;
    update safir_grp_posts set status = 'draft', done_at = null, day = (now() at time zone 'Europe/Amsterdam')::date where id = p_id;
  elsif p_act = 'later' and r.status = 'draft' then update safir_grp_posts set day = (now() at time zone 'Europe/Amsterdam')::date + 1 where id = p_id;
  elsif p_act = 'skip' and r.status = 'draft' then update safir_grp_posts set status = 'skip' where id = p_id;
  elsif p_act = 'text' and r.status = 'draft' and nullif(trim(p_text), '') is not null then update safir_grp_posts set text = left(p_text, 6000), ru = '' where id = p_id;
  else return jsonb_build_object('r', 'state'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

create or replace function public.lm_safir_grp_cfg(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_cfg, '{}'::jsonb); c jsonb := '{}'; k text;
begin
  if not _lm_is_admin() then return null; end if;
  foreach k in array array['pause', 'again', 'day_max'] loop
    if x->>k ~ '^\d{1,3}$' then c := c || jsonb_build_object(k, greatest(1, least((x->>k)::int, case k when 'day_max' then 10 when 'pause' then 90 else 365 end))); end if;
  end loop;
  if jsonb_typeof(x->'cc') = 'array' then c := c || jsonb_build_object('cc', (select coalesce(jsonb_agg(v), '[]') from (select v from jsonb_array_elements_text(x->'cc') v where v ~ '^[A-Z]{2}$' limit 40) q)); end if;
  if jsonb_typeof(x->'svc') = 'object' then c := c || jsonb_build_object('svc', coalesce((select cfg->'svc' from safir_grp_cfg where id = 1), '{}') || (x->'svc')); end if;
  update safir_grp_cfg set cfg = cfg || c where id = 1;
  return (select cfg from safir_grp_cfg where id = 1);
end $$;

revoke all on function public.lm_safir_grp_data(text), public.lm_safir_grp_srv(text, jsonb), public.lm_safir_grp_state(),
  public.lm_safir_grp_set(bigint, jsonb), public.lm_safir_grp_post(bigint, text, text), public.lm_safir_grp_cfg(jsonb) from public;
grant execute on function public.lm_safir_grp_data(text), public.lm_safir_grp_srv(text, jsonb) to anon, authenticated;
grant execute on function public.lm_safir_grp_state(), public.lm_safir_grp_set(bigint, jsonb), public.lm_safir_grp_post(bigint, text, text),
  public.lm_safir_grp_cfg(jsonb) to authenticated;

select 'safir-groups ready' as status;
