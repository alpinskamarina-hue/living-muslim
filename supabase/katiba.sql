-- Living Muslim: «Марьям Катиба» leads the main circle (Общий круг Living Muslim). Paste into Supabase → SQL Editor
-- and press Run. Safe to run again. Needs posts.sql, admin.sql and hakim.sql (already run).
--
-- Every morning (api/push-tick.js → api/_katiba.js) Katiba writes 2–3 draft posts from yesterday's changes on the
-- site, the service of the day and the life of the project, in Russian and English. The owner sees them in
-- «Для владельца» → Катиба and presses «Опубликовать», «Поправить» or «Не надо». Nothing goes out without him,
-- unless he switches on «Если не ответил до 12:00 → сама».
-- Her posts are ordinary posts of the common circle (circle_posts, code null) with by_k = 'katiba', an English text,
-- a picture card and a button. People see their own language. Views and button presses are counted per device.

-- ---------- posts get an English text, a picture card, an author mark and counters ----------
alter table public.circle_posts add column if not exists en text;          -- the English text (people with the app in English see it)
alter table public.circle_posts add column if not exists card jsonb;       -- {"t","s","t_en","s_en","ic","tone"}: a picture block drawn in the app
alter table public.circle_posts add column if not exists by_k text;        -- 'katiba': written by Марьям Катиба
alter table public.circle_posts add column if not exists views int not null default 0;
alter table public.circle_posts add column if not exists opens int not null default 0;

create table if not exists public.circle_post_hits (
  post_id bigint not null references public.circle_posts(id) on delete cascade,
  k text not null,                                                       -- a device: uid or a random id kept on the phone
  kind text not null check (kind in ('v', 'o')),                         -- v: saw it, o: pressed its button
  at timestamptz not null default now(),
  primary key (post_id, k, kind)
);
alter table public.circle_post_hits enable row level security;
revoke all on public.circle_post_hits from anon, authenticated;

-- ---------- drafts and settings ----------
create table if not exists public.katiba_drafts (
  id bigserial primary key,
  day date not null,                                                     -- Amsterdam day it is meant for
  at timestamptz not null,                                               -- when it goes out
  kind text not null default 'new',                                      -- new | svc | life | ayah | day | own
  body text not null default '',                                         -- first line = title
  en text not null default '',
  link jsonb,                                                            -- {"l","l_en","u"}
  card jsonb,
  who text not null default 'all' check (who in ('all', 'brothers', 'sisters')),
  push boolean not null default false,
  pin boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'skipped')),
  post_id bigint references public.circle_posts(id) on delete set null,
  src text not null default 'auto',                                      -- auto (morning) | owner (asked by the owner)
  topic text not null default '',                                        -- what it is about: a service key, a commit, the owner's words
  created timestamptz not null default now(),
  edited timestamptz
);
create index if not exists katiba_drafts_day on public.katiba_drafts (day desc, at);
create table if not exists public.katiba_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb
);
insert into public.katiba_cfg(id) values (1) on conflict do nothing;
alter table public.katiba_drafts enable row level security;
alter table public.katiba_cfg enable row level security;
revoke all on public.katiba_drafts, public.katiba_cfg from anon, authenticated;

-- ---------- a post as the app sees it (posts.sql + the new fields) ----------
create or replace function public._lm_post_json(p public.circle_posts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'code', p.code, 'body', p.body, 'link', p.link, 'photo', p.photo, 'vis', p.vis, 'who', p.who,
    'pinned', p.pinned, 'at', p.at, 'edited', p.edited is not null, 'hidden', p.hidden, 'later', p.at > now(), 'push', p.push,
    'uid', p.uid,
    'by', case when p.code is null then null else (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid) end,
    'role', case when p.code is null then 'team' when p.uid = (select owner from circles where code = p.code) then 'owner' else 'helper' end,
    'rx', coalesce((select jsonb_object_agg(e, n) from (select value e, count(*) n from jsonb_each_text(p.reacts) group by value) x), '{}'::jsonb),
    'my', case when me is null then null else p.reacts ->> me::text end,
    'mine', me is not null and p.uid = me,
    'en', p.en, 'card', p.card, 'byk', p.by_k, 'views', p.views, 'opens', p.opens);
$$;
revoke all on function public._lm_post_json(public.circle_posts, uuid) from public, anon, authenticated;

-- «Видели» and «Открыли» for posts of the common circle. p_k: the device (uid or a random id). Once per device.
create or replace function public.lm_post_hit(p_ids jsonb, p_k text, p_kind text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; i bigint;
begin
  if p_kind not in ('v', 'o') or coalesce(length(p_k), 0) not between 6 and 64 or jsonb_typeof(p_ids) is distinct from 'array' then return 0; end if;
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

-- ---------- publishing ----------
-- Turn a draft into a post of the common circle. p_now: right away, else at its time (or now if that has passed).
create or replace function public._lm_katiba_post(p_id bigint, p_now boolean) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare d katiba_drafts; v_at timestamptz; pu boolean; pid bigint;
begin
  select * into d from katiba_drafts where id = p_id for update;
  if d.id is null or d.status = 'published' or length(trim(d.body)) < 2 then return null; end if;
  v_at := case when p_now or d.at <= now() then now() else d.at end;
  -- one push to everyone a day, so people do not switch the app off (the same rule as posts.sql)
  pu := d.push and not exists (select 1 from circle_posts x where x.code is null and x.push and x.at > v_at - interval '20 hours' and x.at < v_at + interval '20 hours');
  if d.pin then update circle_posts set pinned = false where code is null and pinned; end if;
  insert into circle_posts(code, uid, body, en, link, card, by_k, vis, who, pinned, push, at)
  values (null, null, left(d.body, 2000), nullif(left(d.en, 2000), ''), d.link, d.card, 'katiba', 'public', d.who, d.pin, pu, v_at)
  returning id into pid;
  update katiba_drafts set status = 'published', post_id = pid, at = v_at where id = d.id;
  return pid;
end $$;
revoke all on function public._lm_katiba_post(bigint, boolean) from public, anon, authenticated;

-- What Katiba needs to write: settings, what she wrote lately (not to repeat), simple numbers of the project.
create or replace function public._lm_katiba_ctx() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cfg', (select cfg from katiba_cfg where id = 1),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'status', status, 'topic', topic, 'title', split_part(body, E'\n', 1)) order by day desc, at), '[]'::jsonb)
               from katiba_drafts where day > current_date - 21),
    'team_posts', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'title', left(split_part(body, E'\n', 1), 100)) order by at desc), '[]'::jsonb)
               from (select at, body from circle_posts where code is null and at > now() - interval '21 days' order by at desc limit 30) x),
    'life', jsonb_build_object(
      'people_7d', (select count(distinct vid) from visits where day > current_date - 7),
      'people_prev_7d', (select count(distinct vid) from visits where day > current_date - 14 and day <= current_date - 7),
      'countries_7d', (select count(distinct country) from visits where day > current_date - 7 and coalesce(country, '') not in ('', '?')),
      'top_countries_7d', (select coalesce(jsonb_agg(k), '[]'::jsonb) from (select country k from visits where day > current_date - 7 and coalesce(country, '') not in ('', '?') group by 1 order by count(distinct vid) desc limit 6) x),
      'new_accounts_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'accounts_total', (select count(*) from auth.users),
      'common_circle_reactions_7d', (select coalesce(sum((select count(*) from jsonb_object_keys(reacts))), 0) from circle_posts where code is null and at > now() - interval '7 days')));
$$;
revoke all on function public._lm_katiba_ctx() from public, anon, authenticated;

-- ---------- for the minute cron (api/push-tick.js), with the push secret ----------
create or replace function public.lm_katiba_data(p_secret text, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_katiba_ctx() || jsonb_build_object('have', (select count(*) from katiba_drafts where day = p_day and src = 'auto'));
end $$;

-- Save the morning drafts of a day (once: if the day already has morning drafts, nothing is added).
create or replace function public.lm_katiba_save(p_secret text, p_day date, p_list jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  if exists (select 1 from katiba_drafts where day = p_day and src = 'auto') then return 0; end if;
  for x in select * from jsonb_array_elements(coalesce(p_list, '[]'::jsonb)) limit 3 loop
    insert into katiba_drafts(day, at, kind, body, en, link, card, who, push, topic, src)
    values (p_day, (x->>'at')::timestamptz, coalesce(x->>'kind', 'new'), left(coalesce(x->>'body', ''), 2000), left(coalesce(x->>'en', ''), 2000),
      x->'link', x->'card', 'all', coalesce((x->>'push')::boolean, false), left(coalesce(x->>'topic', ''), 200), 'auto');
    n := n + 1;
  end loop;
  return n;
end $$;

-- «Если не ответил до 12:00 → сама»: put today's open drafts out at their times. Returns how many.
create or replace function public.lm_katiba_auto(p_secret text, p_day date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare d record; n int := 0;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  if coalesce((select (cfg->>'auto')::boolean from katiba_cfg where id = 1), false) is not true then return 0; end if;
  for d in select id from katiba_drafts where day = p_day and status = 'draft' order by at loop
    if _lm_katiba_post(d.id, false) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---------- for the owner («Для владельца» → Катиба and his Марьям), checked by the signed-in email ----------
create or replace function public.lm_katiba_list(p_days int default 3) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from katiba_cfg where id = 1),
    'drafts', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'day', d.day, 'at', d.at, 'kind', d.kind, 'body', d.body, 'en', d.en, 'link', d.link,
        'card', d.card, 'who', d.who, 'push', d.push, 'pin', d.pin, 'status', d.status, 'src', d.src, 'topic', d.topic, 'post_id', d.post_id,
        'post', (select jsonb_build_object('at', p.at, 'views', p.views, 'opens', p.opens, 'pushed', p.push,
            'rx', (select count(*) from jsonb_object_keys(p.reacts))) from circle_posts p where p.id = d.post_id))
        order by d.day desc, d.at), '[]'::jsonb)
      from katiba_drafts d where d.day >= current_date - greatest(least(coalesce(p_days, 3), 30), 1)),
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.at, 'title', left(split_part(p.body, E'\n', 1), 120), 'views', p.views, 'opens', p.opens,
        'rx', (select count(*) from jsonb_object_keys(p.reacts)), 'byk', p.by_k) order by p.at desc), '[]'::jsonb)
      from (select * from circle_posts where code is null and at <= now() and at > now() - interval '30 days' order by at desc limit 40) p),
    'ctx', _lm_katiba_ctx());
end $$;

-- 'publish' (at its time), 'now', 'skip' («Не надо»), 'back' (an skipped one back to drafts), 'unpublish' (take the post down).
create or replace function public.lm_katiba_act(p_id bigint, p_act text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d katiba_drafts; pid bigint;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into d from katiba_drafts where id = p_id;
  if d.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act in ('publish', 'now') then
    pid := _lm_katiba_post(d.id, p_act = 'now');
    if pid is null then return jsonb_build_object('r', 'none'); end if;
    return jsonb_build_object('r', 'ok', 'post_id', pid, 'push', (select push from circle_posts where id = pid));
  elsif p_act = 'skip' and d.status = 'draft' then update katiba_drafts set status = 'skipped' where id = d.id;
  elsif p_act = 'back' and d.status = 'skipped' then update katiba_drafts set status = 'draft' where id = d.id;
  elsif p_act = 'unpublish' and d.status = 'published' then
    delete from circle_posts where id = d.post_id;
    update katiba_drafts set status = 'draft', post_id = null where id = d.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- Change a draft (not a published one): any of body, en, link, card, at, who, push, pin.
create or replace function public.lm_katiba_edit(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d katiba_drafts; x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  select * into d from katiba_drafts where id = p_id;
  if d.id is null or d.status = 'published' then return null; end if;
  update katiba_drafts set
    body = case when x ? 'body' and length(trim(x->>'body')) >= 2 then left(x->>'body', 2000) else body end,
    en = case when x ? 'en' then left(coalesce(x->>'en', ''), 2000) else en end,
    link = case when x ? 'link' then nullif(x->'link', 'null'::jsonb) else link end,
    card = case when x ? 'card' then nullif(x->'card', 'null'::jsonb) else card end,
    at = case when x ? 'at' and (x->>'at') is not null then (x->>'at')::timestamptz else at end,
    day = case when x ? 'at' and (x->>'at') is not null then ((x->>'at')::timestamptz at time zone 'Europe/Amsterdam')::date else day end,
    who = case when x->>'who' in ('all', 'brothers', 'sisters') then x->>'who' else who end,
    push = case when x ? 'push' then coalesce((x->>'push')::boolean, false) else push end,
    pin = case when x ? 'pin' then coalesce((x->>'pin')::boolean, false) else pin end,
    edited = now()
  where id = d.id returning * into d;
  return to_jsonb(d);
end $$;

-- A new draft the owner asked for (his Марьям or «Написать пост»).
create or replace function public.lm_katiba_add(p_d jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare v_at timestamptz := coalesce((p_d->>'at')::timestamptz, now() + interval '1 hour'); nid bigint;
begin
  if not _lm_is_admin() then return null; end if;
  if length(trim(coalesce(p_d->>'body', ''))) < 2 then return null; end if;
  insert into katiba_drafts(day, at, kind, body, en, link, card, who, push, topic, src)
  values ((v_at at time zone 'Europe/Amsterdam')::date, v_at, coalesce(p_d->>'kind', 'own'), left(p_d->>'body', 2000), left(coalesce(p_d->>'en', ''), 2000),
    p_d->'link', p_d->'card', case when p_d->>'who' in ('brothers', 'sisters') then p_d->>'who' else 'all' end,
    coalesce((p_d->>'push')::boolean, false), left(coalesce(p_d->>'topic', ''), 200), 'owner')
  returning katiba_drafts.id into nid;
  return nid;
end $$;

create or replace function public.lm_katiba_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update katiba_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from katiba_cfg where id = 1);
end $$;

-- ---------- pushes of the team's posts now carry the English text too (posts.sql + en) ----------
create or replace function public.lm_post_push(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare out json;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  select coalesce(json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'id', p.id, 'body', p.body, 'en', p.en, 'byk', p.by_k)), '[]'::json)
  into out
  from circle_posts p
  join push_subs s on s.uid is not null
  left join users u on u.uid = s.uid
  where p.code is null and p.push and not p.pushed and not p.hidden and p.at <= now() and p.at > now() - interval '1 day'
    and (p.who = 'all' or (p.who = 'brothers' and u.gender = 'm') or (p.who = 'sisters' and u.gender = 'f'));
  update circle_posts set pushed = true where code is null and push and not pushed and at <= now();
  return out;
end $$;

-- ---------- access ----------
revoke all on function public.lm_post_hit(jsonb, text, text), public.lm_katiba_data(text, date), public.lm_katiba_save(text, date, jsonb),
  public.lm_katiba_auto(text, date), public.lm_katiba_list(int), public.lm_katiba_act(bigint, text), public.lm_katiba_edit(bigint, jsonb),
  public.lm_katiba_add(jsonb), public.lm_katiba_cfg_set(jsonb), public.lm_post_push(text) from public;
grant execute on function public.lm_post_hit(jsonb, text, text), public.lm_katiba_data(text, date), public.lm_katiba_save(text, date, jsonb),
  public.lm_katiba_auto(text, date), public.lm_post_push(text) to anon, authenticated;
grant execute on function public.lm_katiba_list(int), public.lm_katiba_act(bigint, text), public.lm_katiba_edit(bigint, jsonb),
  public.lm_katiba_add(jsonb), public.lm_katiba_cfg_set(jsonb) to authenticated;

select 'katiba ready' as status;
