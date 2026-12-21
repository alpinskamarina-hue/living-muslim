-- «Башир · маркетолог», a team assistant of «Штаб» (06.12.2026, mockup /mnt/project-files/bashir approved).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql and push.sql (_lm_secret_ok).
--
-- Twice a day (api/push-tick.js → api/_bashir.js) Башир looks through Treg for places where people ask about namaz,
-- Ramadan, Umrah, halal and first steps in Islam (Reddit, X, YouTube comments, Telegram channels, blogs and forums)
-- and writes a helpful reply in Ильгиз's voice. He NEVER posts: the find waits in «Штаб» → «Решить», the owner copies
-- the reply, posts it from his own account and presses «Я ответил». A link to the app goes only where it fits, with a
-- short code (?src=b<code>) so the room can count who came from which reply (visits.utm).

create table if not exists public.bashir_items (
  id bigserial primary key,
  created timestamptz not null default now(),
  plat text not null,                                                    -- reddit | x | youtube | telegram | web
  topic text not null default '',                                        -- new | namaz | ramadan | umrah | halal | habits
  url text not null,                                                     -- the post (or the comment) to answer
  k text not null,                                                       -- the same place twice is not brought again
  place text not null default '',                                        -- r/reverts, @user, video title, channel, site
  author text not null default '',
  title text not null default '',
  body text not null default '',                                         -- what the person wrote (a snippet)
  stats jsonb not null default '{}'::jsonb,                              -- {"score", "comments", "likes"}
  posted timestamptz,
  lang text not null default 'ru',                                       -- the language of the reply
  why text not null default '',                                          -- why it is worth answering
  rules text not null default '',                                        -- the place's rules about links/self-promotion
  link_ok boolean not null default true,                                 -- false: the place removes links
  reply text not null default '',                                        -- the reply without a link
  link_line text not null default '',                                    -- one sentence with the link, put at the end if he wants
  code text not null default '',                                         -- ?src=b<code>
  mode text not null default 'none' check (mode in ('none', 'end', 'profile')),
  status text not null default 'draft' check (status in ('draft', 'done', 'skipped')),
  done_at timestamptz,
  edited timestamptz
);
create unique index if not exists bashir_items_k on public.bashir_items (k);
create index if not exists bashir_items_created on public.bashir_items (created desc);

create table if not exists public.bashir_seen (
  k text primary key,
  v text not null default 'off',                                         -- pick | off | old | promo | dispute | answered
  at timestamptz not null default now()
);
create table if not exists public.bashir_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,                                -- hired, off, topics, plats, tg, at, max, per_plat, link_every, honest, push, voice
  st jsonb not null default '{}'::jsonb                                  -- last run, read, errors, spent ($ of Treg this week), error
);
insert into public.bashir_cfg(id) values (1) on conflict do nothing;
alter table public.bashir_items enable row level security;
alter table public.bashir_seen enable row level security;
alter table public.bashir_cfg enable row level security;
revoke all on public.bashir_items, public.bashir_seen, public.bashir_cfg from anon, authenticated;

-- ---------- for the cron (api/push-tick.js), with the push secret ----------
create or replace function public.lm_bashir_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from bashir_cfg where id = 1),
    'st', (select st from bashir_cfg where id = 1),
    'seen', (select coalesce(jsonb_agg(k), '[]'::jsonb) from bashir_seen where at > now() - interval '21 days'),
    -- what waits already, by place (he does not bring more than the owner can answer)
    'waiting', (select coalesce(jsonb_object_agg(plat, n), '{}'::jsonb) from (select plat, count(*) n from bashir_items where status = 'draft' and created > now() - interval '3 days' group by plat) x),
    -- his own replies, the newest first: the model learns the voice from them
    'examples', (select coalesce(jsonb_agg(jsonb_build_object('plat', plat, 'title', left(title, 120), 'reply', reply) order by done_at desc), '[]'::jsonb)
                 from (select plat, title, reply, done_at from bashir_items where status = 'done' order by done_at desc limit 6) x));
end $$;

-- Save one round: p_items (the finds with their replies), p_seen ([{"k","v"}]), p_st (merged into st).
create or replace function public.lm_bashir_save(p_secret text, p_items jsonb, p_seen jsonb, p_st jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0; nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return -1; end if;
  insert into bashir_seen(k, v) select left(s->>'k', 400), left(coalesce(s->>'v', 'off'), 12)
    from jsonb_array_elements(coalesce(p_seen, '[]'::jsonb)) s where coalesce(s->>'k', '') <> '' on conflict (k) do nothing;
  delete from bashir_seen where at < now() - interval '30 days';
  for x in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 20 loop
    nid := null;
    insert into bashir_items(plat, topic, url, k, place, author, title, body, stats, posted, lang, why, rules, link_ok, reply, link_line, code)
    values (left(coalesce(x->>'plat', 'web'), 12), left(coalesce(x->>'topic', ''), 12), left(coalesce(x->>'url', ''), 600), left(x->>'k', 400),
      left(coalesce(x->>'place', ''), 160), left(coalesce(x->>'author', ''), 80), left(coalesce(x->>'title', ''), 300), left(coalesce(x->>'body', ''), 1500),
      coalesce(x->'stats', '{}'::jsonb), nullif(x->>'posted', '')::timestamptz, left(coalesce(x->>'lang', 'ru'), 5), left(coalesce(x->>'why', ''), 300),
      left(coalesce(x->>'rules', ''), 300), coalesce((x->>'link_ok')::boolean, true), left(coalesce(x->>'reply', ''), 2000), left(coalesce(x->>'link_line', ''), 400),
      left(coalesce(x->>'code', ''), 12))
    on conflict do nothing returning id into nid;
    if nid is not null then n := n + 1; end if;
  end loop;
  update bashir_cfg set st = st || coalesce(p_st, '{}'::jsonb) where id = 1;
  return n;
end $$;

-- ---------- for the owner («Штаб» → Башир), checked by the signed-in email ----------
create or replace function public.lm_bashir_state(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(least(coalesce(p_days, 7), 30), 1));
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from bashir_cfg where id = 1),
    'st', (select st from bashir_cfg where id = 1),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object(
        'clicks', (select count(distinct v.vid) from visits v where i.code <> '' and v.utm = 'b' || i.code)) order by i.id desc), '[]'::jsonb)
      from bashir_items i where i.created > d0 or i.status = 'draft'),
    'week', jsonb_build_object(
      'found', (select count(*) from bashir_seen where at > now() - interval '7 days'),
      'brought', (select count(*) from bashir_items where created > now() - interval '7 days'),
      'done', (select count(*) from bashir_items where status = 'done' and done_at > now() - interval '7 days'),
      'links', (select count(*) from bashir_items where status = 'done' and mode = 'end' and done_at > now() - interval '7 days'),
      -- people who came by a link of his replies, and of them who opened the app (the same browser id)
      'clicks', (select count(distinct vid) from visits where day >= current_date - 7 and utm like 'b%' and utm ~ '^b[a-z0-9]{5,8}$'),
      'app', (select count(distinct v.vid) from visits v where v.day >= current_date - 7 and v.utm ~ '^b[a-z0-9]{5,8}$'
                and exists (select 1 from visits a where a.vid = v.vid and a.page = 'app')),
      'by', (select coalesce(jsonb_object_agg(plat, jsonb_build_object('done', d, 'clicks', c)), '{}'::jsonb) from (
               select i.plat, count(*) filter (where i.status = 'done') d,
                 coalesce(sum((select count(distinct v.vid) from visits v where i.code <> '' and v.utm = 'b' || i.code)), 0) c
               from bashir_items i where i.created > now() - interval '7 days' group by i.plat) x),
      'off', (select coalesce(jsonb_object_agg(v, n), '{}'::jsonb) from (select v, count(*) n from bashir_seen where at > now() - interval '7 days' and v <> 'pick' group by v) x)),
    'today', (select coalesce(jsonb_object_agg(plat, n), '{}'::jsonb) from (select plat, count(*) n from bashir_items where status = 'done' and done_at > now() - interval '20 hours' group by plat) x),
    'examples', (select count(*) from bashir_items where status = 'done'));
end $$;

-- 'done' («Я ответил», p_mode = how he posted it), 'skip' («Пропустить»), 'back' (to «Решить» again).
create or replace function public.lm_bashir_act(p_id bigint, p_act text, p_mode text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d bashir_items;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into d from bashir_items where id = p_id;
  if d.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'done' and d.status = 'draft' then
    update bashir_items set status = 'done', done_at = now(),
      mode = case when p_mode in ('none', 'end', 'profile') then p_mode else mode end where id = d.id;
    update bashir_seen set v = 'pick' where k = d.k;
  elsif p_act = 'skip' and d.status = 'draft' then update bashir_items set status = 'skipped' where id = d.id;
  elsif p_act = 'back' and d.status in ('done', 'skipped') then update bashir_items set status = 'draft', done_at = null where id = d.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- Change a reply that is not out yet: reply, link_line, mode, lang.
create or replace function public.lm_bashir_edit(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d bashir_items; x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  select * into d from bashir_items where id = p_id;
  if d.id is null or d.status <> 'draft' then return null; end if;
  update bashir_items set
    reply = case when x ? 'reply' and length(trim(x->>'reply')) >= 2 then left(x->>'reply', 2000) else reply end,
    link_line = case when x ? 'link_line' then left(coalesce(x->>'link_line', ''), 400) else link_line end,
    mode = case when x->>'mode' in ('none', 'end', 'profile') then x->>'mode' else mode end,
    lang = case when x ? 'lang' then left(x->>'lang', 5) else lang end,
    edited = now()
  where id = d.id returning * into d;
  return to_jsonb(d);
end $$;

-- «Нанять», topics, places, Telegram channels, limits, the voice rules, pause.
create or replace function public.lm_bashir_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update bashir_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from bashir_cfg where id = 1);
end $$;

-- ---------- access ----------
revoke all on function public.lm_bashir_data(text), public.lm_bashir_save(text, jsonb, jsonb, jsonb), public.lm_bashir_state(int),
  public.lm_bashir_act(bigint, text, text), public.lm_bashir_edit(bigint, jsonb), public.lm_bashir_cfg_set(jsonb) from public;
grant execute on function public.lm_bashir_data(text), public.lm_bashir_save(text, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.lm_bashir_state(int), public.lm_bashir_act(bigint, text, text), public.lm_bashir_edit(bigint, jsonb),
  public.lm_bashir_cfg_set(jsonb) to authenticated;

select 'bashir ready' as status;
