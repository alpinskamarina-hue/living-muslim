-- «Муаллим · учитель», a team assistant of «Штаб» (13.12.2026, mockups /mnt/project-files/courses-paid and
-- /mnt/project-files/courses-muallim approved by Ильгиз: «Да, давай, утверждаю»).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Only adds.
-- Needs admin.sql (_lm_is_admin), hakim.sql (_lm_secret_ok), courses.sql + course-plan.sql (lm_courses), learn.sql, kutubi.sql.
--
-- Муаллим makes our own short courses with video: the owner gives a topic (and sources: books from «Обучение» or the
-- shelf of Кутуби, expert videos from YouTube), Муаллим writes the lessons, makes a video for each lesson (the voice of
-- the narrator, pictures, a live scene, captions), puts the course into «Курсы» hidden and brings it to «Решить».
-- Only the owner publishes. A course about faith is published only after «Проверено».
-- The course itself is a row of lm_courses with kind 'lm' (yt = 'lm-<job>-<lang>'), its content in plan.lm.

-- ---------- our own courses in lm_courses ----------
alter table public.lm_courses drop constraint if exists lm_courses_kind_check;
alter table public.lm_courses add constraint lm_courses_kind_check check (kind in ('list', 'video', 'lm'));
-- the channel of our courses is longer («Living Muslim · по книге …»)
alter table public.lm_courses drop constraint if exists lm_courses_channel_check;
alter table public.lm_courses add constraint lm_courses_channel_check check (channel is null or length(channel) <= 160);

-- ---------- the jobs ----------
create table if not exists public.muallim_jobs (
  id bigserial primary key,
  created timestamptz not null default now(),
  topic text not null default '',
  who text not null default '',                         -- for whom (the owner's words)
  kind text not null default 'skill' check (kind in ('faith', 'skill')),   -- faith: free; skill: €1
  n int not null default 6 check (n between 3 and 8),   -- lessons
  langs text[] not null default '{ru}',
  voice text not null default 'm' check (voice in ('m', 'f')),
  src jsonb not null default '{}'::jsonb,               -- {docs: [learn doc ids], books: [kutubi ids], yt: [links], text}
  status text not null default 'new' check (status in ('new', 'write', 'media', 'review', 'live', 'fail', 'off')),
  step text not null default '',                        -- what he does now, in Russian
  prog int not null default 0,                          -- 0..100
  cost numeric not null default 0,                      -- $ spent on this course
  est numeric not null default 0,                       -- $ expected
  course jsonb not null default '{}'::jsonb,            -- {ru: {...}, en: {...}}: the written course
  media jsonb not null default '{}'::jsonb,             -- pictures, voice, clips, video parts and the final videos
  redo jsonb not null default '[]'::jsonb,              -- the owner's fixes that wait: [{l, s, note, at}]
  checked boolean not null default false,               -- faith: the owner (or the imam) checked it
  err text not null default '',
  edited timestamptz,
  published timestamptz
);
create index if not exists muallim_jobs_created on public.muallim_jobs (created desc);
create index if not exists muallim_jobs_status on public.muallim_jobs (status);

create table if not exists public.muallim_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,   -- hired, off, publish 'ask', limit_course, limit_week, ideas 'mon'|'day'|'off'
  st jsonb not null default '{}'::jsonb     -- ideas [{t, why}], ideas_at, last run, errors
);
insert into public.muallim_cfg(id) values (1) on conflict do nothing;
alter table public.muallim_jobs enable row level security;
alter table public.muallim_cfg enable row level security;
revoke all on public.muallim_jobs, public.muallim_cfg from anon, authenticated;

-- ---------- for the server (api/_muallim.js), with the push secret ----------
create or replace function public.lm_muallim_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from muallim_cfg where id = 1),
    'st', (select st from muallim_cfg where id = 1),
    'week', (select coalesce(sum(cost), 0) from muallim_jobs where created > now() - interval '7 days'),
    'jobs', (select coalesce(jsonb_agg(to_jsonb(j) order by j.id desc), '[]'::jsonb)
             from (select * from muallim_jobs where status <> 'off' or created > now() - interval '30 days' order by id desc limit 40) j));
end $$;

-- New jobs, patches of jobs (top-level keys; course and media are replaced whole), cfg and st (merged).
create or replace function public.lm_muallim_srv(p_secret text, p_new jsonb, p_upd jsonb, p_cfg jsonb, p_st jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; p jsonb; ids jsonb := '[]'::jsonb; nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) loop
    insert into muallim_jobs(topic, who, kind, n, langs, voice, src, status, step, est)
    values (left(coalesce(x->>'topic', ''), 200), left(coalesce(x->>'who', ''), 300),
            case when x->>'kind' = 'faith' then 'faith' else 'skill' end,
            least(greatest(coalesce((x->>'n')::int, 6), 3), 8),
            coalesce((select array_agg(l) from jsonb_array_elements_text(x->'langs') l where l in ('ru', 'en')), '{ru}'),
            case when x->>'voice' = 'f' then 'f' else 'm' end,
            coalesce(x->'src', '{}'::jsonb), 'new', 'Жду своей очереди', coalesce((x->>'est')::numeric, 0))
    returning id into nid;
    ids := ids || to_jsonb(nid);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_upd, '[]'::jsonb)) loop
    p := x->'patch';
    update muallim_jobs set
      status = coalesce(p->>'status', status),
      step = coalesce(left(p->>'step', 200), step),
      prog = coalesce((p->>'prog')::int, prog),
      cost = cost + coalesce((p->>'add_cost')::numeric, 0),
      est = coalesce((p->>'est')::numeric, est),
      course = coalesce(p->'course', course),
      media = coalesce(p->'media', media),
      redo = coalesce(p->'redo', redo),
      checked = coalesce((p->>'checked')::boolean, checked),
      err = coalesce(left(p->>'err', 600), err),
      edited = case when p ? 'edited' then now() else edited end,
      published = case when p->>'status' = 'live' then coalesce(published, now()) else published end
    where id = (x->>'id')::bigint;
  end loop;
  if p_cfg is not null then update muallim_cfg set cfg = cfg || p_cfg where id = 1; end if;
  if p_st is not null then update muallim_cfg set st = st || p_st where id = 1; end if;
  return jsonb_build_object('ok', true, 'ids', ids);
end $$;

-- Our course into «Курсы»: rows of lm_courses (kind lm). Hidden until the owner publishes.
create or replace function public.lm_muallim_course_put(p_secret text, p_rows jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    if coalesce(x->>'yt', '') !~ '^lm-[0-9]+-(ru|en)$' then continue; end if;
    if x ? 'hidden' and not x ? 'title' then
      update lm_courses set hidden = (x->>'hidden')::boolean, updated = now() where yt = x->>'yt';
    else
      insert into lm_courses (kind, yt, cat, title, channel, lang, note, pos, hidden, plan)
      values ('lm', x->>'yt', coalesce(x->>'cat', 'mind'), left(trim(x->>'title'), 120), left(nullif(trim(coalesce(x->>'channel', '')), ''), 160),
              case when x->>'lang' = 'en' then 'en' else 'ru' end, left(nullif(trim(coalesce(x->>'note', '')), ''), 300), -1,
              coalesce((x->>'hidden')::boolean, true), x->'plan')
      on conflict (yt) do update set kind = 'lm', cat = excluded.cat, title = excluded.title, channel = excluded.channel, lang = excluded.lang,
        note = excluded.note, plan = excluded.plan, hidden = case when x ? 'hidden' then excluded.hidden else lm_courses.hidden end, updated = now();
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Sources the owner can pick: materials of «Обучение» (Муаллим's own shelf and the shared folder) and the books of Кутуби.
create or replace function public.lm_muallim_sources(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'docs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'kind', kind, 'agent', agent, 'pages', pages, 'chars', chars) order by id desc), '[]'::jsonb)
             from (select * from learn_docs where status = 'ready' and kind in ('file', 'link', 'text') order by id desc limit 80) d),
    'books', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'author', author, 'kind', file->>'kind', 'url', file->>'url', 'topic', topic) order by id desc), '[]'::jsonb)
             from (select * from kutubi_books where status = 'ok' and coalesce(file->>'url', '') <> '' order by id desc limit 120) b));
end $$;

-- The text of chosen materials of «Обучение» (pieces in order), at most p_max characters per material.
create or replace function public.lm_muallim_doc_text(p_secret text, p_ids jsonb, p_max int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'src', d.src,
    'body', case when d.body <> '' then left(d.body, greatest(p_max, 2000)) else
      (select string_agg(c.body, E'\n' order by c.n) from (select n, body, sum(length(body)) over (order by n) s from learn_chunks where doc_id = d.id) c where c.s <= greatest(p_max, 2000)) end)), '[]'::jsonb)
    from learn_docs d where d.id in (select (v #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) v));
end $$;

revoke all on function public.lm_muallim_data(text) from public, anon, authenticated;
revoke all on function public.lm_muallim_srv(text, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.lm_muallim_course_put(text, jsonb) from public, anon, authenticated;
revoke all on function public.lm_muallim_sources(text) from public, anon, authenticated;
revoke all on function public.lm_muallim_doc_text(text, jsonb, int) from public, anon, authenticated;
-- the server calls them with the publishable key and the secret (like every assistant)
grant execute on function public.lm_muallim_data(text) to anon, authenticated;
grant execute on function public.lm_muallim_srv(text, jsonb, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.lm_muallim_course_put(text, jsonb) to anon, authenticated;
grant execute on function public.lm_muallim_sources(text) to anon, authenticated;
grant execute on function public.lm_muallim_doc_text(text, jsonb, int) to anon, authenticated;

-- ---------- «Обучение» knows Муаллим ----------
create or replace function public._lm_learn_agent(p text) returns boolean language sql immutable as $$
  select p in ('khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'muallim', 'all') $$;

-- ---------- the wallet: top up €5, a paid course costs €1 from it (13.12.2026, Ильгиз) ----------
-- A crypto payment of kind 'svc' with plan 'wallet:5' adds €5. lm_course_buy takes €1 and opens the course for good.
-- «Всё включено» (svc_grants all / family / allm) opens every paid course without the wallet.
create table if not exists public.lm_wallet_tx (
  id bigserial primary key,
  uid uuid not null,
  cents int not null,                 -- +500 a top-up, -100 a course
  what text not null default '',      -- 'top:crypto:<payment id>' or 'course:<course id>'
  created timestamptz not null default now(),
  unique (uid, what)
);
create index if not exists lm_wallet_tx_uid on public.lm_wallet_tx (uid, created desc);
alter table public.lm_wallet_tx enable row level security;
revoke all on public.lm_wallet_tx from anon, authenticated;

create or replace function public.lm_wallet_mine(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return json_build_object(
    'cents', (select coalesce(sum(cents), 0) from lm_wallet_tx where uid = p_uid),
    'own', (select coalesce(json_agg(substr(what, 8)), '[]'::json) from lm_wallet_tx where uid = p_uid and what like 'course:%'));
end $$;

create or replace function public.lm_course_buy(p_uid uuid, p_token text, p_course text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare bal int; c lm_courses;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into c from lm_courses where yt = p_course and kind = 'lm' and not hidden;
  if c.id is null then return json_build_object('error', 'course'); end if;
  if coalesce(c.plan->'lm'->>'price', 'free') <> 'eur1' then return json_build_object('ok', true, 'free', true); end if;
  if exists (select 1 from lm_wallet_tx where uid = p_uid and what = 'course:' || p_course) then return json_build_object('ok', true, 'had', true); end if;
  perform pg_advisory_xact_lock(hashtext(p_uid::text));
  select coalesce(sum(cents), 0) into bal from lm_wallet_tx where uid = p_uid;
  if bal < 100 then return json_build_object('error', 'low', 'cents', bal); end if;
  insert into lm_wallet_tx(uid, cents, what) values (p_uid, -100, 'course:' || p_course);
  return json_build_object('ok', true, 'cents', bal - 100);
end $$;
revoke all on function public.lm_wallet_mine(uuid, text) from public;
revoke all on function public.lm_course_buy(uuid, text, text) from public;
grant execute on function public.lm_wallet_mine(uuid, text) to anon, authenticated;
grant execute on function public.lm_course_buy(uuid, text, text) to anon, authenticated;

-- The price of a top-up (the same as api/_crypto.js STORE 'wallet:5'), next to the services of store-pay.sql.
create or replace function public._lm_store_eur(p_svc text, p_plan text) returns numeric
language sql immutable as $$
  select case p_svc || ':' || p_plan
    when 'all:m' then 9.99 when 'all:y' then 79.99
    when 'family:m' then 14.99
    when 'nikah:m' then 1.99 when 'nikah:q' then 4.99
    when 'arabic:m' then 2.99 when 'arabic:y' then 23.99
    when 'english:m' then 2.99 when 'english:y' then 23.99
    when 'food:m' then 2.99 when 'food:y' then 23.99
    when 'books:m' then 1.99 when 'books:y' then 15.99
    when 'workout:m' then 1.99 when 'workout:y' then 15.99
    when 'mentor:m' then 9.99 when 'allm:m' then 16.99
    when 'wallet:5' then 5
  end $$;
revoke all on function public._lm_store_eur(text, text) from public, anon, authenticated;

-- The wallet's top-up is given once per payment, before the services (store-pay.sql keeps the rest as it was).
create or replace function public._lm_wallet_give(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; bal int;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null or p.kind <> 'svc' or p.plan <> 'wallet:5' then return null; end if;
  insert into lm_wallet_tx(uid, cents, what) values (p.uid, 500, 'top:crypto:' || p.id) on conflict (uid, what) do nothing;
  if p.paid is null then update crypto_pay set paid = now() where id = p.id returning * into p; end if;
  select coalesce(sum(cents), 0) into bal from lm_wallet_tx where uid = p.uid;
  return _lm_crypto_json(p)::jsonb || jsonb_build_object('svc', 'wallet', 'wallet_cents', bal);
end $$;
revoke all on function public._lm_wallet_give(uuid) from public, anon, authenticated;

-- The same as store-pay.sql, with the wallet first (a top-up is not a service).
create or replace function public._lm_crypto_give(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p crypto_pay; s crypto_sub; u timestamptz; base timestamptz; g json; extra jsonb := '{}'::jsonb; sv text; pl text;
begin
  select * into p from crypto_pay where id = p_id for update;
  if p.id is null then return null; end if;
  if p.sub is not null then select * into s from crypto_sub where id = p.sub for update; end if;
  if p.kind = 'svc' and p.plan = 'wallet:5' then return _lm_wallet_give(p.id); end if;
  if p.kind = 'svc' then
    sv := split_part(p.plan, ':', 1); pl := split_part(p.plan, ':', 2);
    if p.paid is not null then
      return _lm_crypto_json(p)::jsonb || jsonb_build_object('svc', sv, 'svc_until', (select max(until) from svc_grants where uid = p.uid and svc = sv));
    end if;
    u := greatest(now(), coalesce((select max(until) from svc_grants where uid = p.uid and svc = sv), now()))
      + case pl when 'y' then interval '365 days' when 'q' then interval '3 months' else interval '1 month' end;
    insert into svc_grants(uid, svc, until, source) values (p.uid, sv, u, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    update crypto_pay set paid = now() where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('svc', sv, 'svc_until', u);
  end if;
  if p.kind = 'founder' then
    g := _lm_founder_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), 'paid');
    update crypto_pay set paid = coalesce(paid, now()) where id = p.id returning * into p;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('founder', g);
  elsif p.kind = 'sadaqa' then
    if p.paid is not null then return _lm_crypto_json(p)::jsonb; end if;
    g := _lm_sadaqa_grant(p.ref, 'crypto:' || coalesce(p.np_id, p.id::text), null, 'paid');
    update crypto_pay set paid = now() where id = p.id returning * into p;
    if s.id is not null then
      -- On time (or up to 10 days late): the next due date is a month after the last one; later: a month from today.
      u := case when s.next_due is null or s.next_due < now() - interval '10 days' then now() else s.next_due end + interval '1 month';
      update crypto_sub set status = case when status = 'stopped' then 'stopped' else 'active' end, next_due = u, last_paid = now(),
        months = months + 1, reminded = 0, reminded_at = null where id = s.id returning * into s;
      extra := jsonb_build_object('sub', _lm_sub_json(s));
    end if;
    return _lm_crypto_json(p)::jsonb || jsonb_build_object('sadaqa', g) || extra;
  end if;
  if p.until is null then
    if s.id is not null then
      base := greatest(now(), coalesce(s.next_due, (select max(until) from pro_grants where uid = p.uid and not forever), now()));
      if s.next_due is not null and s.next_due < now() - interval '10 days' then base := now(); end if;
      u := base + interval '1 month';
      insert into pro_grants(uid, until, forever, source) values (p.uid, u + interval '3 days', false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
      update crypto_sub set status = case when status = 'stopped' then 'stopped' else 'active' end, next_due = u, last_paid = now(),
        months = months + 1, reminded = 0, reminded_at = null where id = s.id returning * into s;
      extra := jsonb_build_object('sub', _lm_sub_json(s));
    else
      u := greatest(now(), coalesce((select max(until) from pro_grants where uid = p.uid and not forever), now()))
        + case when p.plan = 'month' then interval '1 month' else interval '365 days' end;
      insert into pro_grants(uid, until, forever, source) values (p.uid, u, false, 'crypto:' || p.id) on conflict (uid, source) do nothing;
    end if;
    update crypto_pay set paid = coalesce(paid, now()), until = u where id = p.id returning * into p;
  end if;
  return _lm_crypto_json(p)::jsonb || extra;
end $$;
revoke all on function public._lm_crypto_give(uuid) from public, anon, authenticated;

-- The owner's short view of Муаллим (no lesson texts): for «Спросить», Хадиджа and Хаким. Only the owner.
create or replace function public.lm_muallim_state(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from muallim_cfg where id = 1),
    'week_cost', (select coalesce(sum(cost), 0) from muallim_jobs where created > now() - interval '7 days'),
    'ideas', (select st->'ideas' from muallim_cfg where id = 1),
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'topic', topic, 'title', course->'ru'->>'title', 'kind', kind,
        'lessons', n, 'langs', langs, 'status', status, 'step', step, 'prog', prog, 'cost', cost, 'checked', checked, 'err', err,
        'created', created, 'published', published) order by id desc), '[]'::jsonb)
      from muallim_jobs where created > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))));
end $$;
revoke all on function public.lm_muallim_state(int) from public, anon;
grant execute on function public.lm_muallim_state(int) to authenticated;

-- «Спросить» and the tasks of the team read lm_muallim_state from the server as the owner: the same list as
-- team-owner-call-2.sql with lm_muallim_state added.
create or replace function public.lm_team_owner_call(p_secret text, p_fn text, p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare em text; uid uuid; names text[]; types text[]; parts text[] := '{}'; i int; r jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_fn not in ('lm_is_admin', 'lm_rashid_state', 'lm_rashid_kv_set', 'lm_admin_hakim_stats', 'lm_kh_state', 'lm_katiba_list',
      'lm_amin_state', 'lm_khazin_state', 'lm_khabar_state', 'lm_bashir_state', 'lm_fb_admin', 'lm_mh_state',
      'lm_safir_state', 'lm_kutubi_state', 'lm_muallim_state',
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
grant execute on function public.lm_team_owner_call(text, text, jsonb) to anon;

-- Хадиджа counts what waits from every assistant: the same as team-structure.sql + Муаллим.
create or replace function public._lm_kh_wait() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w jsonb := '{}'::jsonb; n int;
begin
  begin select count(*) into n from katiba_drafts where status = 'draft' and day >= current_date; w := w || jsonb_build_object('katiba', n); exception when others then null; end;
  begin select count(*) into n from khabar_items where status in ('draft', 'held') and day >= current_date - 1; w := w || jsonb_build_object('khabar', n); exception when others then null; end;
  begin execute 'select count(*) from bashir_items where status = ''draft''' into n; w := w || jsonb_build_object('bashir', n); exception when others then null; end;
  begin execute 'select count(*) from amin_mail where status = ''wait''' into n; w := w || jsonb_build_object('amin', n); exception when others then null; end;
  begin execute 'select count(*) from lm_feedback where status = ''new''' into n; w := w || jsonb_build_object('fb', n); exception when others then null; end;
  -- Сафир: the weekly plan, a ready video, a Telegram post with its text (they wait for «Утвердить» / «Опубликовать»).
  begin execute 'select count(*) from safir_items where status in (''plan'', ''ready'') or (status = ''script'' and kind = ''tg'')' into n; w := w || jsonb_build_object('safir', n); exception when others then null; end;
  -- Кутуби: books that wait for the owner's shelf choice.
  begin execute 'select count(*) from kutubi_books where status = ''wait''' into n; w := w || jsonb_build_object('kutubi', n); exception when others then null; end;
  -- Муаллим: courses assembled and waiting for «Опубликовать».
  begin execute 'select count(*) from muallim_jobs where status = ''review'' and prog >= 100' into n; w := w || jsonb_build_object('muallim', n); exception when others then null; end;
  -- Мухтасиб: cases that wait for the owner's decision.
  begin execute 'select count(*) from mh_items where status = ''wait''' into n; w := w || jsonb_build_object('muhtasib', n); exception when others then null; end;
  -- Рашид: task drafts that wait for «Отправить» (only while he is hired).
  begin execute $q$select count(*) from rashid_kv k, rashid_cfg c, jsonb_array_elements(coalesce(k.v->'list', '[]'::jsonb)) x
                   where k.k = 'tasks' and c.id = 1 and coalesce((c.cfg->>'hired')::boolean, false) and x->>'st' = 'new'$q$ into n;
        w := w || jsonb_build_object('rashid', n); exception when others then null; end;
  -- Хазин: underpayments that wait for the owner.
  begin execute 'select count(*) from crypto_pay where status = ''partially_paid'' and kz_act is null and until is null' into n; w := w || jsonb_build_object('khazin', n); exception when others then null; end;
  -- Хаким: open red incidents (something is broken now).
  begin execute 'select count(*) from hakim_incidents where closed is null and level = ''red''' into n; w := w || jsonb_build_object('hakim', n); exception when others then null; end;
  return w;
end $$;
revoke all on function public._lm_kh_wait() from public, anon, authenticated;


-- Муаллим's own minute: the long work (pictures, voice, video) runs in its own call of the site, so the main
-- minute of reminders never waits for a video. The secret is the one push.sql keeps in lm_config.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('lm-muallim') where exists (select 1 from cron.job where jobname = 'lm-muallim');
select cron.schedule('lm-muallim', '* * * * *', $$
  select net.http_post(
    url := 'https://living-muslim.vercel.app/api/push-tick?muallim=1',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', (select val from lm_config where key = 'push_secret')),
    body := '{}'::jsonb
  );
$$);

-- Check
select 'muallim ready' as ok, (select count(*) from muallim_jobs) as jobs, _lm_store_eur('wallet', '5') as top_up;
