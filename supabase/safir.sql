-- «Сафир · соцсети», a team assistant of «Штаб» (08.12.2026, mockup /mnt/project-files/safir approved).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql, push.sql (_lm_secret_ok), khabar.sql.
--
-- Сафир runs the Living Muslim accounts: Instagram (Reels), YouTube Shorts and the Telegram channel.
-- Every Sunday he proposes the plan of the week (api/_safir.js). The owner approves the plan (no money spent yet), Сафир
-- writes the script and draws the frames (cents), the owner presses «Снимать» (the video is paid then), checks the
-- ready video and presses «Опубликовать»; at the planned time it goes to the chosen places. Nothing goes out without him.
-- Tokens of YouTube and Instagram live in safir_cfg.tok and are never shown to the browser.

create table if not exists public.safir_items (
  id bigserial primary key,
  created timestamptz not null default now(),
  week date,                                                              -- Monday of the plan's week (Amsterdam)
  at timestamptz,                                                         -- when it goes out
  kind text not null default 'reel' check (kind in ('reel', 'tg')),       -- reel: a vertical video for IG + Shorts (+ TG); tg: a channel post
  plats text[] not null default '{}',                                     -- ig | yt | tg
  topic text not null default '',                                         -- short title in Russian
  idea text not null default '',                                          -- what it is about, one or two lines
  src text not null default '',                                           -- khabar | blog | svc | ayah | hadith | day
  link text not null default '',                                          -- the section of the app it leads to (/prayer…)
  model text not null default '',                                         -- video model (reel)
  dur int not null default 0,                                             -- seconds (reel)
  est numeric not null default 0,                                         -- $ estimate before shooting
  cost numeric not null default 0,                                        -- $ spent on it (frames + video)
  status text not null default 'plan' check (status in ('plan', 'todo', 'script', 'shoot', 'ready', 'sched', 'out', 'skip', 'fail')),
  script jsonb not null default '{}'::jsonb,                              -- {title, hook, caption, caption_en, tags, frames:[{t, d, prompt, img}], video_prompt, text}
  media jsonb not null default '{}'::jsonb,                               -- {video, cover, img, job:{model, op, at}}
  pub jsonb not null default '{}'::jsonb,                                 -- {tg:{id,url,at}, yt:{id,url,at}, ig:{id,url,at,container}, err:{…}}
  err text not null default '',
  edited timestamptz
);
create index if not exists safir_items_at on public.safir_items (at desc);
create index if not exists safir_items_status on public.safir_items (status);

create table if not exists public.safir_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,                                 -- hired, off, budget, tg_chat, plan_dow, plan_hh, reels, tgs, model, dur, tg_auto, voice, apps:{yt:{id,secret}, ig:{id,secret}}
  tok jsonb not null default '{}'::jsonb,                                 -- yt:{refresh, access, exp, channel, title}, ig:{token, exp, user, name}
  st jsonb not null default '{}'::jsonb,                                  -- last plan, errors, month:{m, usd}, tg:{ok, title, err}
  oauth_state text not null default '',
  oauth_at timestamptz
);
insert into public.safir_cfg(id) values (1) on conflict do nothing;
alter table public.safir_items enable row level security;
alter table public.safir_cfg enable row level security;
revoke all on public.safir_items, public.safir_cfg from anon, authenticated;

-- ---------- for the server (api/_safir.js), with the push secret ----------
create or replace function public.lm_safir_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from safir_cfg where id = 1),
    'tok', (select tok from safir_cfg where id = 1),
    'st', (select st from safir_cfg where id = 1),
    'oauth_state', (select oauth_state from safir_cfg where id = 1),
    'oauth_at', (select oauth_at from safir_cfg where id = 1),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.at nulls last, i.id), '[]'::jsonb) from safir_items i
              where i.status in ('plan', 'todo', 'script', 'shoot', 'ready', 'sched') or (i.status = 'out' and i.at > now() - interval '2 days')),
    'past', (select coalesce(jsonb_agg(jsonb_build_object('topic', topic, 'kind', kind, 'at', at) order by at desc), '[]'::jsonb)
             from (select topic, kind, at from safir_items where status in ('out', 'sched') and at > now() - interval '28 days' order by at desc limit 40) x),
    'month', (select coalesce(sum(cost), 0) from safir_items where created >= date_trunc('month', now())),
    -- the news Хабар published lately: material for posts
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tag', tag, 'body', left(body, 400)) order by id desc), '[]'::jsonb)
             from (select id, tag, body from khabar_items where kind = 'news' and status = 'published' and created > now() - interval '8 days' order by id desc limit 15) x));
end $$;

-- One call for everything the server writes: p_new (new items), p_upd ([{id, patch}]: status, at, script, media, pub, err, cost, est),
-- p_st (merged into st), p_tok (merged into tok, a key set to null removes it), p_oauth (the new state, '' clears).
create or replace function public.lm_safir_srv(p_secret text, p_new jsonb default null, p_upd jsonb default null, p_st jsonb default null, p_tok jsonb default null, p_oauth text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; ids jsonb := '[]'::jsonb; nid bigint; p jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) limit 40 loop
    insert into safir_items(week, at, kind, plats, topic, idea, src, link, model, dur, est, status, script)
    values (nullif(x->>'week', '')::date, nullif(x->>'at', '')::timestamptz, case when x->>'kind' = 'tg' then 'tg' else 'reel' end,
      coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(x->'plats', '[]'::jsonb)) v where v in ('ig', 'yt', 'tg')), '{}'),
      left(coalesce(x->>'topic', ''), 160), left(coalesce(x->>'idea', ''), 600), left(coalesce(x->>'src', ''), 12), left(coalesce(x->>'link', ''), 80),
      left(coalesce(x->>'model', ''), 60), coalesce((x->>'dur')::int, 0), coalesce((x->>'est')::numeric, 0),
      case when x->>'status' in ('plan', 'todo', 'script') then x->>'status' else 'plan' end, coalesce(x->'script', '{}'::jsonb))
    returning id into nid;
    ids := ids || to_jsonb(nid);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_upd, '[]'::jsonb)) limit 60 loop
    p := coalesce(x->'patch', '{}'::jsonb);
    update safir_items set
      status = case when p->>'status' in ('plan', 'todo', 'script', 'shoot', 'ready', 'sched', 'out', 'skip', 'fail') then p->>'status' else status end,
      at = case when p ? 'at' then nullif(p->>'at', '')::timestamptz else at end,
      script = case when p ? 'script' then script || (p->'script') else script end,
      media = case when p ? 'media' then media || (p->'media') else media end,
      pub = case when p ? 'pub' then pub || (p->'pub') else pub end,
      err = case when p ? 'err' then left(coalesce(p->>'err', ''), 400) else err end,
      cost = case when p ? 'add_cost' then cost + coalesce((p->>'add_cost')::numeric, 0) else cost end,
      est = case when p ? 'est' then coalesce((p->>'est')::numeric, est) else est end,
      model = case when p ? 'model' then left(p->>'model', 60) else model end,
      dur = case when p ? 'dur' then coalesce((p->>'dur')::int, dur) else dur end
    where id = (x->>'id')::bigint;
  end loop;
  if p_st is not null then update safir_cfg set st = st || p_st where id = 1; end if;
  if p_tok is not null then update safir_cfg set tok = jsonb_strip_nulls(tok || p_tok) where id = 1; end if;
  if p_oauth is not null then update safir_cfg set oauth_state = p_oauth, oauth_at = now() where id = 1; end if;
  return jsonb_build_object('ids', ids);
end $$;

-- ---------- for the owner («Штаб» → Сафир), checked by the signed-in email ----------
create or replace function public.lm_safir_state(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c jsonb; t jsonb; d0 timestamptz := now() - make_interval(days => greatest(least(coalesce(p_days, 14), 60), 1));
begin
  if not _lm_is_admin() then return null; end if;
  select cfg, tok into c, t from safir_cfg where id = 1;
  return jsonb_build_object(
    -- the app secrets never leave the base: only whether they are set
    'cfg', (c - 'apps') || jsonb_build_object('apps', jsonb_build_object(
      'yt', jsonb_build_object('id', coalesce(c#>>'{apps,yt,id}', ''), 'secret', coalesce(c#>>'{apps,yt,secret}', '') <> ''),
      'ig', jsonb_build_object('id', coalesce(c#>>'{apps,ig,id}', ''), 'secret', coalesce(c#>>'{apps,ig,secret}', '') <> ''))),
    'conn', jsonb_build_object(
      'yt', jsonb_build_object('ok', coalesce(t#>>'{yt,refresh}', '') <> '', 'name', coalesce(t#>>'{yt,title}', '')),
      'ig', jsonb_build_object('ok', coalesce(t#>>'{ig,token}', '') <> '', 'name', coalesce(t#>>'{ig,name}', ''), 'exp', t#>>'{ig,exp}')),
    'st', (select st from safir_cfg where id = 1),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.at nulls last, i.id), '[]'::jsonb) from safir_items i
              where i.status in ('plan', 'todo', 'script', 'shoot', 'ready', 'sched') or i.created > d0 or i.at > d0),
    'month', jsonb_build_object(
      'usd', (select coalesce(sum(cost), 0) from safir_items where created >= date_trunc('month', now())),
      'video', (select coalesce(sum(cost), 0) from safir_items where kind = 'reel' and created >= date_trunc('month', now())),
      'out', (select count(*) from safir_items where status = 'out' and at >= date_trunc('month', now())),
      'reels', (select count(*) from safir_items where status = 'out' and kind = 'reel' and at >= date_trunc('month', now())),
      'tg', (select count(*) from safir_items where status = 'out' and kind = 'tg' and at >= date_trunc('month', now()))),
    -- people who came by a link of his posts (?src=s<id>), and of them who opened the app
    'clicks', (select count(distinct vid) from visits where day >= current_date - 30 and utm ~ '^s[0-9]+$'),
    'app', (select count(distinct v.vid) from visits v where v.day >= current_date - 30 and v.utm ~ '^s[0-9]+$'
              and exists (select 1 from visits a where a.vid = v.vid and a.page = 'app')),
    'by', (select coalesce(jsonb_object_agg(utm, n), '{}'::jsonb) from (select utm, count(distinct vid) n from visits where day >= current_date - 30 and utm ~ '^s[0-9]+$' group by utm) x));
end $$;

-- plan_ok (one item, or the whole plan when p_id is null) → todo; go → sched (at p_at or its time); skip; back (sched → ready/script, skip → plan).
create or replace function public.lm_safir_act(p_id bigint, p_act text, p_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d safir_items; n int;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  if p_act = 'plan_ok' and p_id is null then
    update safir_items set status = 'todo' where status = 'plan';
    get diagnostics n = row_count;
    return jsonb_build_object('r', 'ok', 'n', n);
  end if;
  select * into d from safir_items where id = p_id;
  if d.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'plan_ok' and d.status = 'plan' then update safir_items set status = 'todo' where id = d.id;
  elsif p_act = 'go' and (d.status = 'ready' or (d.status = 'script' and d.kind = 'tg')) then
    update safir_items set status = 'sched', at = greatest(coalesce(p_at, d.at, now()), now()), err = '' where id = d.id;
  elsif p_act = 'skip' and d.status not in ('out', 'shoot') then update safir_items set status = 'skip' where id = d.id;
  elsif p_act = 'back' and d.status = 'sched' then update safir_items set status = case when d.kind = 'tg' then 'script' else 'ready' end where id = d.id;
  elsif p_act = 'back' and d.status in ('skip', 'fail') then
    update safir_items set status = case when d.media ? 'video' then 'ready' when d.script ? 'title' then 'script' else 'plan' end, err = '' where id = d.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- Change what is not out yet: at, plats, topic, idea, model, dur, and the texts of the script (caption, caption_en, tags, text, title).
create or replace function public.lm_safir_edit(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d safir_items; x jsonb := coalesce(p_patch, '{}'::jsonb); s jsonb := '{}'::jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  select * into d from safir_items where id = p_id;
  if d.id is null or d.status in ('out', 'shoot') then return null; end if;
  if x ? 'caption' then s := s || jsonb_build_object('caption', left(x->>'caption', 2200)); end if;
  if x ? 'caption_en' then s := s || jsonb_build_object('caption_en', left(x->>'caption_en', 2200)); end if;
  if x ? 'text' then s := s || jsonb_build_object('text', left(x->>'text', 4000)); end if;
  if x ? 'title' then s := s || jsonb_build_object('title', left(x->>'title', 100)); end if;
  if x ? 'tags' then s := s || jsonb_build_object('tags', x->'tags'); end if;
  update safir_items set
    at = case when x ? 'at' then nullif(x->>'at', '')::timestamptz else at end,
    plats = case when x ? 'plats' then coalesce((select array_agg(v) from jsonb_array_elements_text(x->'plats') v where v in ('ig', 'yt', 'tg')), '{}') else plats end,
    topic = case when x ? 'topic' then left(x->>'topic', 160) else topic end,
    idea = case when x ? 'idea' then left(x->>'idea', 600) else idea end,
    model = case when x ? 'model' then left(x->>'model', 60) else model end,
    dur = case when x ? 'dur' then coalesce((x->>'dur')::int, dur) else dur end,
    est = case when x ? 'est' then coalesce((x->>'est')::numeric, est) else est end,
    script = script || s,
    edited = now()
  where id = d.id returning * into d;
  return to_jsonb(d);
end $$;

-- «Нанять», places, the Telegram channel, budget, the plan's rhythm, the voice rules, the app keys of YouTube/Instagram, pause.
-- p_cfg.apps.yt / apps.ig: {id, secret} (secret '' keeps the old one). p_cfg.disc = 'yt' | 'ig' forgets that connection.
create or replace function public.lm_safir_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_cfg, '{}'::jsonb); c jsonb; a jsonb; k text;
begin
  if not _lm_is_admin() then return null; end if;
  select cfg into c from safir_cfg where id = 1;
  a := coalesce(c->'apps', '{}'::jsonb);
  foreach k in array array['yt', 'ig'] loop
    if x->'apps' ? k then
      a := a || jsonb_build_object(k, jsonb_build_object('id', left(coalesce(x#>>array['apps', k, 'id'], ''), 200),
        'secret', case when coalesce(x#>>array['apps', k, 'secret'], '') <> '' then left(x#>>array['apps', k, 'secret'], 300) else coalesce(a#>>array[k, 'secret'], '') end));
    end if;
  end loop;
  if x->>'disc' in ('yt', 'ig') then update safir_cfg set tok = tok - (x->>'disc') where id = 1; end if;
  update safir_cfg set cfg = (cfg || (x - 'apps' - 'disc')) || jsonb_build_object('apps', a) where id = 1;
  return (select (cfg - 'apps') from safir_cfg where id = 1);
end $$;

-- ---------- access ----------
revoke all on function public.lm_safir_data(text), public.lm_safir_srv(text, jsonb, jsonb, jsonb, jsonb, text), public.lm_safir_state(int),
  public.lm_safir_act(bigint, text, timestamptz), public.lm_safir_edit(bigint, jsonb), public.lm_safir_cfg_set(jsonb) from public;
grant execute on function public.lm_safir_data(text), public.lm_safir_srv(text, jsonb, jsonb, jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.lm_safir_state(int), public.lm_safir_act(bigint, text, timestamptz), public.lm_safir_edit(bigint, jsonb),
  public.lm_safir_cfg_set(jsonb) to authenticated;

select 'safir ready' as status;
