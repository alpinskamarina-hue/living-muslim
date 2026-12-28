-- Living Muslim: ratings and reviews of the services in «Сервисы» (28.12.2026, mockup services-reviews approved).
-- One row per person and service. Stars count at once; a text is shown after Мухтасиб read it (api/_svcReviews.js).
-- Only people signed in by email may rate; a text needs a nick, because everyone sees it with the nick.
-- The average is told only from 5 ratings on. A review is hidden for abuse, ads or other people's data, never for low stars.
-- Run after nicks.sql, admin.sql, muhtasib.sql and upost-auto.sql. Safe to run more than once.

create table if not exists public.lm_svc_reviews (
  id bigint generated always as identity primary key,
  svc text not null check (svc ~ '^[a-z]{2,20}$'),
  uid uuid not null references public.users(uid) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text not null default '' check (length(body) <= 600),
  -- ok = shown; review = Мухтасиб has not read it yet; doubt = he is not sure or people complained; hid = hidden by the owner
  status text not null default 'ok' check (status in ('ok', 'review', 'doubt', 'hid')),
  note text not null default '',
  why text not null default '' check (why in ('', 'abuse', 'ads', 'private')),
  draft text not null default '',
  answer text not null default '' check (length(answer) <= 600),
  answer_at timestamptz,
  ver int not null default 1,          -- grows with every new text, so a late verdict never lands on another text
  tries smallint not null default 0,
  reports int not null default 0,
  created timestamptz not null default now(),
  at timestamptz not null default now(),
  unique (svc, uid)
);
create index if not exists lm_svc_reviews_svc on public.lm_svc_reviews (svc, at desc);
create index if not exists lm_svc_reviews_wait on public.lm_svc_reviews (id) where status = 'review';
create table if not exists public.lm_svc_review_reports (
  id bigint not null references public.lm_svc_reviews(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  at timestamptz not null default now(),
  primary key (id, uid)
);
alter table public.lm_svc_reviews enable row level security;
alter table public.lm_svc_review_reports enable row level security;
revoke all on public.lm_svc_reviews, public.lm_svc_review_reports from anon, authenticated;

-- ---------- people ----------
-- {svc: {n, avg, s: [ones … fives]}}; avg and s are null below 5 ratings.
create or replace function public.lm_svc_stats() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(svc, json_build_object('n', n, 'avg', case when n >= 5 then avg end, 's', case when n >= 5 then s end)), '{}'::json) from (
    select svc, count(*)::int n, round(avg(stars), 1) avg,
      json_build_array(count(*) filter (where stars = 1), count(*) filter (where stars = 2), count(*) filter (where stars = 3), count(*) filter (where stars = 4), count(*) filter (where stars = 5)) s
    from lm_svc_reviews where status <> 'hid' group by svc) t;
$$;

-- The page of a service: my own review (whatever its state) and the texts of others, newest first.
create or replace function public.lm_svc_reviews_of(p_uid uuid, p_token text, p_svc text, p_off int default 0) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid end;
begin
  return json_build_object(
    'mine', (select json_build_object('id', id, 'stars', stars, 'body', body, 'status', status, 'why', why, 'at', at, 'answer', answer) from lm_svc_reviews where svc = p_svc and uid = me),
    'can', me is not null and exists (select 1 from users where uid = me and auth_id is not null),
    'n', (select count(*) from lm_svc_reviews r join users u on u.uid = r.uid where r.svc = p_svc and r.status = 'ok' and r.body <> '' and coalesce(u.nick, '') <> ''),
    'list', coalesce((select json_agg(x) from (
      select r.id, u.nick as who, r.stars, r.body, r.at, r.answer, (r.uid = me) is true as my,
        exists (select 1 from lm_svc_review_reports p where p.id = r.id and p.uid = me) as rep
      from lm_svc_reviews r join users u on u.uid = r.uid
      where r.svc = p_svc and r.status = 'ok' and r.body <> '' and coalesce(u.nick, '') <> ''
      order by r.at desc, r.id desc limit 20 offset greatest(coalesce(p_off, 0), 0)) x), '[]'::json));
end $$;

-- r: 'ok' | 'auth' (sign in by email) | 'nick' (a text needs a nick) | 'bad' | 'many'.
create or replace function public.lm_svc_rate(p_uid uuid, p_token text, p_svc text, p_stars int, p_body text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare b text := trim(coalesce(p_body, '')); u users; o lm_svc_reviews; r lm_svc_reviews;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('r', 'auth'); end if;
  select * into u from users where uid = p_uid;
  if u.auth_id is null then return json_build_object('r', 'auth'); end if;
  if p_stars is null or p_stars not between 1 and 5 or p_svc is null or p_svc !~ '^[a-z]{2,20}$' or length(b) > 600 then return json_build_object('r', 'bad'); end if;
  if b <> '' and coalesce(u.nick, '') = '' then return json_build_object('r', 'nick'); end if;
  select * into o from lm_svc_reviews where svc = p_svc and uid = p_uid for update;
  if o.id is null then
    if (select count(*) from lm_svc_reviews where uid = p_uid and created > now() - interval '1 day') >= 40 then return json_build_object('r', 'many'); end if;
    insert into lm_svc_reviews (svc, uid, stars, body, status) values (p_svc, p_uid, p_stars, b, case when b = '' then 'ok' else 'review' end) returning * into r;
  elsif b = o.body then
    -- only the stars changed: the text keeps its state, a hidden one stays hidden
    update lm_svc_reviews set stars = p_stars, at = now() where id = o.id returning * into r;
  else
    if o.ver >= 50 then return json_build_object('r', 'many'); end if;
    update lm_svc_reviews set stars = p_stars, body = b, status = case when b = '' then 'ok' else 'review' end, note = '', why = '', draft = '', ver = ver + 1, tries = 0, reports = 0, at = now()
      where id = o.id returning * into r;
    delete from lm_svc_review_reports where id = o.id;
  end if;
  return json_build_object('r', 'ok', 'id', r.id, 'status', r.status);
end $$;

create or replace function public.lm_svc_review_del(p_uid uuid, p_token text, p_svc text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  delete from lm_svc_reviews where svc = p_svc and uid = p_uid;
  return found;
end $$;

-- Three complaints of different people: hidden until the owner looks.
create or replace function public.lm_svc_review_report(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not exists (select 1 from users where uid = p_uid and auth_id is not null) then return false; end if;
  if not exists (select 1 from lm_svc_reviews where id = p_id and status = 'ok' and body <> '' and uid <> p_uid) then return false; end if;
  insert into lm_svc_review_reports (id, uid) values (p_id, p_uid) on conflict do nothing;
  if found then
    update lm_svc_reviews set reports = reports + 1, status = case when reports + 1 >= 3 then 'doubt' else status end,
      note = case when reports + 1 >= 3 then 'Жалобы от трёх человек' else note end where id = p_id;
  end if;
  return true;
end $$;

-- ---------- Мухтасиб (api/_svcReviews.js, with the secret of the minute round) ----------
create or replace function public.lm_svc_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'ver', ver, 'svc', svc, 'stars', stars, 'body', body) order by id)
      from (select * from lm_svc_reviews where status = 'review' and tries < 3 and (p_id is null or id = p_id) order by id limit 12) c), '[]'::jsonb));
end $$;

create or replace function public.lm_svc_auto_set(p_secret text, p_id bigint, p_ver int, p_act text, p_note text, p_draft text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_act in ('ok', 'doubt') then
    update lm_svc_reviews set status = p_act, note = left(trim(coalesce(p_note, '')), 300), draft = case when p_act = 'ok' then left(trim(coalesce(p_draft, '')), 600) else '' end
      where id = p_id and ver = p_ver and status = 'review';
  elsif p_act = 'fail' then
    update lm_svc_reviews set tries = tries + 1 where id = p_id and ver = p_ver and status = 'review';
  else return false; end if;
  return found;
end $$;

-- ---------- the owner («Штаб» → «Отзывы») ----------
create or replace function public.lm_admin_svc_reviews() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(x) from (
    select r.id, r.svc, coalesce(u.nick, '') as who, r.stars, r.body, r.note, r.why, r.draft, r.answer, r.reports, r.at,
      -- one he could not read (three times, or longer than 5 minutes: he is on a pause) waits for the owner too
      case when r.status = 'review' and (r.tries >= 3 or r.at < now() - interval '5 minutes') then 'doubt' else r.status end as status
    from lm_svc_reviews r join users u on u.uid = r.uid
    order by (r.status in ('doubt', 'review') or r.draft <> '') desc, r.at desc limit 400) x), '[]'::json);
end $$;

-- 'show' | 'hide' (p_text = abuse, ads or private) | 'answer' (p_text; '' takes the answer away) | 'skip' (no answer needed)
create or replace function public.lm_admin_svc_review_set(p_id bigint, p_act text, p_text text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t text := trim(coalesce(p_text, ''));
begin
  if not _lm_is_admin() then return false; end if;
  if p_act = 'show' then
    update lm_svc_reviews set status = 'ok', note = 'owner' /* who let it through: he, not Мухтасиб */, why = '', reports = 0 where id = p_id;
    if not found then return false; end if;
    delete from lm_svc_review_reports where id = p_id; return true;
  elsif p_act = 'hide' then
    if t not in ('abuse', 'ads', 'private') then return false; end if;
    update lm_svc_reviews set status = 'hid', why = t, draft = '' where id = p_id;
  elsif p_act = 'answer' then
    if length(t) > 600 then return false; end if;
    update lm_svc_reviews set answer = t, answer_at = case when t <> '' then now() end, draft = '' where id = p_id;
  elsif p_act = 'skip' then update lm_svc_reviews set draft = '' where id = p_id;
  else return false; end if;
  return found;
end $$;

-- ---------- access ----------
revoke all on function public.lm_svc_stats(), public.lm_svc_reviews_of(uuid, text, text, int), public.lm_svc_rate(uuid, text, text, int, text), public.lm_svc_review_del(uuid, text, text),
  public.lm_svc_review_report(uuid, text, bigint), public.lm_svc_auto_due(text, bigint), public.lm_svc_auto_set(text, bigint, int, text, text, text),
  public.lm_admin_svc_reviews(), public.lm_admin_svc_review_set(bigint, text, text) from public, anon, authenticated;
grant execute on function public.lm_svc_stats(), public.lm_svc_reviews_of(uuid, text, text, int), public.lm_svc_rate(uuid, text, text, int, text), public.lm_svc_review_del(uuid, text, text),
  public.lm_svc_review_report(uuid, text, bigint), public.lm_svc_auto_due(text, bigint), public.lm_svc_auto_set(text, bigint, int, text, text, text) to anon, authenticated;
grant execute on function public.lm_admin_svc_reviews(), public.lm_admin_svc_review_set(bigint, text, text) to authenticated;

select 'service reviews ready' as status;
