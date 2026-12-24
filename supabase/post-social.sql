-- Living Muslim: likes, comments, sharing and attachments of posts in «Круг» → «Лента» (24.12.2026, Ильгиз).
-- Run after user-posts.sql, upost-auto.sql, reactions8.sql, katiba.sql, khabar.sql, blog-comments.sql and muhtasib.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
--
--   · ♥ like on every post, news item and article (one reaction per person: ♥ or one of the 8); on my own post too.
--   · Comments under posts of people, the team, news and circles, with answers, likes and reports. Article comments stay
--     in blog_comments (blog-comments.sql); here is only their number.
--   · A post of a person may carry up to 10 photos, a video, a voice message, documents, a link with a picture, a poll,
--     a shared article or post; the author may turn comments off.
--   · What everyone can see (posts «для всех», comments under public posts) is read by Мухтасиб first (api/_upostAuto.js).
--   · A comment tells the author at once, likes come together in one notification (api/push-tick.js).
-- k: 'u' = a post of a person (user_posts), 'p' = a post of the team, a news item or a post in a circle (circle_posts).

alter table public.user_posts add column if not exists x jsonb not null default '{}'::jsonb; -- {link:{u,t,s}, poll:[…], cm:false, sh:{k,id|u,h}}

create table if not exists public.user_post_files (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  post_id bigint references public.user_posts(id) on delete cascade,   -- null = sent up, the post is not published yet
  kind text not null check (kind in ('photo', 'video', 'voice', 'doc', 'link')),
  mime text not null,
  name text not null default '',
  size int not null,
  meta jsonb not null default '{}'::jsonb,     -- {sec, bars, w, h, thumb}
  n int not null default 0,
  data bytea not null,
  created timestamptz not null default now()
);
create index if not exists user_post_files_post on public.user_post_files (post_id, n);
create index if not exists user_post_files_uid on public.user_post_files (uid, created);

create table if not exists public.user_post_votes (
  post_id bigint not null references public.user_posts(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  o int not null,
  primary key (post_id, uid)
);

create table if not exists public.soc_comments (
  id bigserial primary key,
  k text not null check (k in ('u', 'p')),
  ref bigint not null,
  uid uuid not null references public.users(uid) on delete cascade,
  parent bigint references public.soc_comments(id) on delete cascade,  -- the comment this thread hangs on (one level)
  to_uid uuid references public.users(uid) on delete set null,          -- whom it answers
  body text not null,
  status text not null default 'ok' check (status in ('ok', 'review', 'del')),
  likes jsonb not null default '{}'::jsonb,    -- {"<uid>": 1}
  reports int not null default 0,
  hidden boolean not null default false,
  ai text,
  mh_at timestamptz,
  mh_tries int not null default 0,
  created timestamptz not null default now()
);
create index if not exists soc_comments_ref on public.soc_comments (k, ref, id);
create index if not exists soc_comments_uid on public.soc_comments (uid, created);
create index if not exists soc_comments_wait on public.soc_comments (created) where status = 'review';

create table if not exists public.soc_reports (
  cm bigint not null references public.soc_comments(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  primary key (cm, uid)
);

create table if not exists public.soc_notes (
  id bigserial primary key,
  to_uid uuid not null references public.users(uid) on delete cascade,
  from_uid uuid not null references public.users(uid) on delete cascade,
  kind text not null check (kind in ('like', 'cm', 're')),
  k text not null,
  ref bigint not null,
  cm bigint references public.soc_comments(id) on delete cascade,
  created timestamptz not null default now(),
  pushed_at timestamptz
);
create unique index if not exists soc_notes_like_once on public.soc_notes (k, ref, from_uid) where kind = 'like';
create index if not exists soc_notes_wait on public.soc_notes (created) where pushed_at is null;

create table if not exists public.blog_likes (
  u text not null,                             -- the page: /blog/<slug>/ or /en/blog/<slug>/
  uid uuid not null references public.users(uid) on delete cascade,
  e text not null,
  created timestamptz not null default now(),
  primary key (u, uid)
);

alter table public.user_post_files enable row level security;
alter table public.user_post_votes enable row level security;
alter table public.soc_comments enable row level security;
alter table public.soc_reports enable row level security;
alter table public.soc_notes enable row level security;
alter table public.blog_likes enable row level security;
revoke all on public.user_post_files, public.user_post_votes, public.soc_comments, public.soc_reports, public.soc_notes, public.blog_likes from anon, authenticated;

-- Muted people do not comment (muhtasib.sql); a deleted post takes its comments and notes along.
drop trigger if exists mh_muted on public.soc_comments;
create trigger mh_muted before insert on public.soc_comments for each row execute function public._lm_mh_muted();
create or replace function public._lm_soc_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from soc_comments where k = TG_ARGV[0] and ref = old.id;
  delete from soc_notes where k = TG_ARGV[0] and ref = old.id;
  return old;
end $$;
drop trigger if exists soc_gone on public.user_posts;
create trigger soc_gone after delete on public.user_posts for each row execute function public._lm_soc_gone('u');
drop trigger if exists soc_gone on public.circle_posts;
create trigger soc_gone after delete on public.circle_posts for each row execute function public._lm_soc_gone('p');

-- ---------- helpers ----------
create or replace function public._lm_rx_ok(e text) returns boolean language sql immutable as $$
  select e in ('♥', '🤲', '✨', '💚', '❤', '📿', '🕊', '🌿', '👍'); $$;
create or replace function public._lm_has_link(t text) returns boolean language sql immutable as $$
  select coalesce(t, '') ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})'; $$;
create or replace function public._lm_is_muted(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from mh_mutes where uid = p_uid and until > now()); $$;
create or replace function public._lm_name(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(name, ''), nick, '') from users where uid = p_uid; $$;

-- How many comments a post has (shown ones only).
create or replace function public._lm_soc_n(p_k text, p_ref bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from soc_comments where k = p_k and ref = p_ref and status = 'ok' and not hidden; $$;

-- Can I see the post?
create or replace function public._lm_soc_sees(p_k text, p_ref bigint, me uuid, g text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare u user_posts; c circle_posts;
begin
  if p_k = 'u' then
    select * into u from user_posts where id = p_ref;
    return u.id is not null and _lm_upost_sees(u, me, g);
  end if;
  select * into c from circle_posts where id = p_ref;
  return c.id is not null and _lm_post_sees(c, me, g);
end $$;

-- Is it read by people outside my circles (then comments are checked first)?
create or replace function public._lm_soc_pub(p_k text, p_ref bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_k = 'u' then exists (select 1 from user_posts where id = p_ref and aud = 'all' and status in ('ok', 'review'))
    else exists (select 1 from circle_posts where id = p_ref and (code is null or vis = 'public')) end; $$;

-- Who wrote it (nobody for the team's posts and news).
create or replace function public._lm_soc_author(p_k text, p_ref bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select case when p_k = 'u' then (select uid from user_posts where id = p_ref) else (select uid from circle_posts where id = p_ref and code is not null) end; $$;

-- A shared article or post inside a post: what I may see of the original.
create or replace function public._lm_soc_card(sh jsonb, me uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g text := coalesce((select gender from users where uid = me), ''); u user_posts; c circle_posts;
begin
  if sh is null then return null; end if;
  if sh ->> 'k' = 'b' then return sh; end if;
  if sh ->> 'k' = 'u' then
    select * into u from user_posts where id = (sh ->> 'id')::bigint;
    if u.id is null or not _lm_upost_sees(u, me, g) then return jsonb_build_object('k', 'u', 'gone', true); end if;
    return jsonb_build_object('k', 'u', 'id', u.id, 'h', left(u.body, 200), 'by', _lm_name(u.uid), 'photo', u.photo,
      'file', (select f.id from user_post_files f where f.post_id = u.id and f.kind = 'photo' order by f.n, f.id limit 1));
  end if;
  select * into c from circle_posts where id = (sh ->> 'id')::bigint;
  if c.id is null or not _lm_post_sees(c, me, g) then return jsonb_build_object('k', 'p', 'gone', true); end if;
  return jsonb_build_object('k', 'p', 'id', c.id, 'h', coalesce(c.card -> 'news' ->> 't', left(c.body, 200)), 'h_en', coalesce(c.card -> 'news' ->> 't_en', left(c.en, 200)),
    'byk', c.by_k, 'photo', c.photo);
end $$;

-- A post of a person (as in user-posts.sql) with everything new.
create or replace function public._lm_upost_json(p public.user_posts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'uid', p.uid, 'body', p.body, 'photo', p.photo, 'aud', p.aud, 'status', p.status, 'who', p.who,
    'at', p.created, 'edited', p.edited is not null, 'hidden', p.hidden, 'mine', me is not null and p.uid = me,
    'by', (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid),
    'color', (select u.color from users u where u.uid = p.uid),
    'avatar', (select u.avatar from users u where u.uid = p.uid),
    'pic', (select case when u.show_photo then u.photo else '' end from users u where u.uid = p.uid),
    'in', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'title', coalesce((select m.title from members m where m.code = c and m.uid = me), ''))), '[]'::jsonb)
           from unnest(_lm_upost_in(p, me)) c),
    'circles', case when me is not null and p.uid = me then to_jsonb(p.circles) else null end,
    'rx', coalesce((select jsonb_object_agg(e, n) from (select value e, count(*) n from jsonb_each_text(p.reacts) group by value) x), '{}'::jsonb),
    'my', case when me is null then null else p.reacts ->> me::text end,
    'cmn', _lm_soc_n('u', p.id), 'cm', coalesce((p.x ->> 'cm')::boolean, true),
    'lk', case when me is not null and p.uid = me then (select coalesce(jsonb_agg(n), '[]'::jsonb) from (
        select _lm_name(r.key::uuid) n from jsonb_each_text(p.reacts) r left join soc_notes s on s.kind = 'like' and s.k = 'u' and s.ref = p.id and s.from_uid = r.key::uuid
        where r.key <> me::text and coalesce(_lm_name(r.key::uuid), '') <> '' order by s.created desc nulls last limit 2) l) end)
  || jsonb_build_object(
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) || f.meta order by f.n, f.id), '[]'::jsonb)
              from user_post_files f where f.post_id = p.id),
    'link', p.x -> 'link', 'sh', _lm_soc_card(p.x -> 'sh', me),
    'poll', case when p.x ? 'poll' then (select jsonb_build_object('o', p.x -> 'poll', 'my', v.my, 'tot', v.tot,
        'n', case when v.my is not null or p.uid = me then (select jsonb_agg((select count(*) from user_post_votes w where w.post_id = p.id and w.o = i) order by i)
             from generate_series(0, jsonb_array_length(p.x -> 'poll') - 1) i) end)
      from (select (select o from user_post_votes where post_id = p.id and uid = me) my, (select count(*) from user_post_votes where post_id = p.id) tot) v) end);
$$;

-- A post of the team, a news item or a post in a circle (as in katiba.sql) with the number of comments and,
-- for a news item, its number on the open site (/news/<nid>).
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
    'en', p.en, 'card', p.card, 'byk', p.by_k, 'views', p.views, 'opens', p.opens, 'cmn', _lm_soc_n('p', p.id),
    'nid', case when p.by_k = 'khabar' then (select i.id from khabar_items i where i.post_id = p.id and i.status = 'published' and i.kind = 'news' limit 1) end);
$$;

create or replace function public._lm_soc_json(c public.soc_comments, me uuid, boss boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when c.status = 'del' then jsonb_build_object('id', c.id, 'parent', c.parent, 'at', c.created, 'del', true)
  else jsonb_build_object('id', c.id, 'parent', c.parent, 'at', c.created, 'uid', c.uid, 'body', c.body, 'wait', c.status = 'review',
    'by', coalesce(nullif(u.name, ''), u.nick, ''), 'color', u.color, 'avatar', u.avatar, 'pic', case when u.show_photo then u.photo else '' end,
    'to', _lm_name(c.to_uid), 'mine', me is not null and c.uid = me, 'can', me is not null and (c.uid = me or boss),
    'n', (select count(*) from jsonb_object_keys(c.likes)), 'my', me is not null and c.likes ? me::text) end
  from (select 1) one left join users u on u.uid = c.uid;
$$;

-- May I remove other people's comments here: the author of the post, the owner and helpers of the circle, the team.
create or replace function public._lm_soc_boss(p_k text, p_ref bigint, me uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if _lm_is_admin() then return true; end if;
  if me is null then return false; end if;
  if _lm_soc_author(p_k, p_ref) = me then return true; end if;
  return p_k = 'p' and exists (select 1 from circle_posts where id = p_ref and code is not null and _lm_post_boss(me, code));
end $$;

-- A shown comment tells the person it answers, or the author of the post.
create or replace function public._lm_soc_tell(c public.soc_comments) returns void
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := _lm_soc_author(c.k, c.ref);
begin
  if c.to_uid is not null and c.to_uid <> c.uid and not _lm_blocked(c.to_uid, c.uid) then
    insert into soc_notes(to_uid, from_uid, kind, k, ref, cm) values (c.to_uid, c.uid, 're', c.k, c.ref, c.id);
  end if;
  if a is not null and a <> c.uid and a is distinct from c.to_uid and not _lm_blocked(a, c.uid) then
    insert into soc_notes(to_uid, from_uid, kind, k, ref, cm) values (a, c.uid, 'cm', c.k, c.ref, c.id);
  end if;
end $$;

revoke all on function public._lm_rx_ok(text), public._lm_has_link(text), public._lm_is_muted(uuid), public._lm_name(uuid), public._lm_soc_n(text, bigint),
  public._lm_soc_sees(text, bigint, uuid, text), public._lm_soc_pub(text, bigint), public._lm_soc_author(text, bigint), public._lm_soc_card(jsonb, uuid),
  public._lm_upost_json(public.user_posts, uuid), public._lm_post_json(public.circle_posts, uuid), public._lm_soc_json(public.soc_comments, uuid, boolean),
  public._lm_soc_boss(text, bigint, uuid), public._lm_soc_tell(public.soc_comments), public._lm_soc_gone() from public, anon, authenticated;

-- ---------- one post with its comments ----------
-- {post, cms: [...], can} | null (gone or not for me). Called with nulls it only says that this file was run.
create or replace function public.lm_soc_open(p_uid uuid, p_token text, p_k text, p_id bigint, p_gender text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; g text := _lm_gender(p_uid, p_token, p_gender); boss boolean; pj jsonb; onc boolean := true;
begin
  if p_k is null or p_k not in ('u', 'p') or not _lm_soc_sees(p_k, p_id, me, g) then return null; end if;
  boss := _lm_soc_boss(p_k, p_id, me);
  if p_k = 'u' then select _lm_upost_json(p, me), coalesce((p.x ->> 'cm')::boolean, true) into pj, onc from user_posts p where id = p_id;
  else select _lm_post_json(p, me), p.code is null or exists (select 1 from members m where m.code = p.code and m.uid = me) into pj, onc from circle_posts p where id = p_id; end if;
  return json_build_object('post', pj, 'can', onc, 'boss', boss, 'cms', coalesce((
    select json_agg(_lm_soc_json(c, me, boss) order by c.id) from (
      select * from soc_comments c where c.k = p_k and c.ref = p_id and (not c.hidden or c.uid = me)
        and (c.status = 'ok' or (c.status = 'review' and c.uid = me) or (c.status = 'del' and exists (select 1 from soc_comments x where x.parent = c.id and x.status = 'ok' and not x.hidden)))
        and (me is null or not _lm_blocked(me, c.uid))
      order by c.id desc limit 300) c), '[]'::json));
end $$;

-- {r: 'ok', id, status} | {r: 'auth' | 'empty' | 'long' | 'often' | 'link' | 'off' | 'gone' | 'muted'}
create or replace function public.lm_soc_add(p_uid uuid, p_token text, p_k text, p_id bigint, p_body text, p_parent bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, '')); own boolean; pub boolean; q soc_comments; c soc_comments;
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  if length(b) < 1 then return json_build_object('r', 'empty'); end if;
  if length(b) > 1000 then return json_build_object('r', 'long'); end if;
  if p_k is null or p_k not in ('u', 'p') or not _lm_soc_sees(p_k, p_id, me, _lm_gender(p_uid, p_token, '')) then return json_build_object('r', 'gone'); end if;
  if p_k = 'u' and exists (select 1 from user_posts where id = p_id and x ->> 'cm' = 'false') then return json_build_object('r', 'off'); end if;
  if p_k = 'p' and exists (select 1 from circle_posts p where p.id = p_id and p.code is not null and not exists (select 1 from members m where m.code = p.code and m.uid = me)) then
    return json_build_object('r', 'off'); end if;
  if _lm_is_muted(me) then return json_build_object('r', 'muted'); end if;
  own := _lm_uid_owner(me); pub := _lm_soc_pub(p_k, p_id);
  if not own and (select count(*) from soc_comments where uid = me and created > now() - interval '1 hour') >= 40 then return json_build_object('r', 'often'); end if;
  if pub and not own and _lm_has_link(b) then return json_build_object('r', 'link'); end if;
  if p_parent is not null then
    select * into q from soc_comments where id = p_parent and k = p_k and ref = p_id and status = 'ok' and not hidden;
    if q.id is not null and _lm_blocked(me, q.uid) then return json_build_object('r', 'gone'); end if;
  end if;
  insert into soc_comments(k, ref, uid, parent, to_uid, body, status, mh_at)
  values (p_k, p_id, me, coalesce(q.parent, q.id), q.uid, b, case when pub and not own then 'review' else 'ok' end, case when pub and not own then null else now() end)
  returning * into c;
  if c.status = 'ok' then perform _lm_soc_tell(c); end if;
  return json_build_object('r', 'ok', 'id', c.id, 'status', c.status);
end $$;

-- 'like' (again takes it back), 'del' (mine, or under my post), 'report' (three hide it until the owner looks).
create or replace function public.lm_soc_set(p_uid uuid, p_token text, p_id bigint, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; c soc_comments;
begin
  select * into c from soc_comments where id = p_id;
  if me is null or c.id is null or c.status = 'del' or not _lm_soc_sees(c.k, c.ref, me, _lm_gender(p_uid, p_token, '')) then return false; end if;
  if p_act = 'del' then
    if c.uid <> me and not _lm_soc_boss(c.k, c.ref, me) then return false; end if;
    if exists (select 1 from soc_comments where parent = c.id and status <> 'del') then
      update soc_comments set status = 'del', body = '', likes = '{}'::jsonb, ai = null where id = c.id;
      delete from soc_notes where cm = c.id;
    else delete from soc_comments where id = c.id; end if;
    return true;
  end if;
  if c.status <> 'ok' or c.hidden then return false; end if;
  if p_act = 'like' then
    update soc_comments set likes = case when likes ? me::text then likes - me::text else likes || jsonb_build_object(me::text, 1) end where id = c.id;
    return true;
  end if;
  if p_act = 'report' and c.uid <> me then
    insert into soc_reports(cm, uid) values (c.id, me) on conflict do nothing;
    if found then update soc_comments set reports = reports + 1, hidden = hidden or reports + 1 >= 3 where id = c.id; end if;
    return true;
  end if;
  return false;
end $$;

-- ---------- likes ----------
create or replace function public.lm_post_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p circle_posts; had boolean;
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) then return null; end if;
  select * into p from circle_posts where id = p_id;
  if p.id is null or not _lm_post_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  if p.code is not null and not exists (select 1 from members where code = p.code and uid = p_uid) then return null; end if;
  had := p.reacts ? p_uid::text;
  update circle_posts set reacts = case when reacts ->> p_uid::text = p_emoji then reacts - p_uid::text else reacts || jsonb_build_object(p_uid::text, p_emoji) end
  where id = p_id returning * into p;
  if p.code is not null and p.uid is not null and p.uid <> p_uid then
    if not had then insert into soc_notes(to_uid, from_uid, kind, k, ref) values (p.uid, p_uid, 'like', 'p', p_id) on conflict do nothing;
    elsif not p.reacts ? p_uid::text then delete from soc_notes where kind = 'like' and k = 'p' and ref = p_id and from_uid = p_uid and pushed_at is null; end if;
  end if;
  return _lm_post_json(p, p_uid);
end $$;

create or replace function public.lm_upost_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts; had boolean;
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  had := p.reacts ? p_uid::text;
  update user_posts set reacts = case when reacts ->> p_uid::text = p_emoji then reacts - p_uid::text else reacts || jsonb_build_object(p_uid::text, p_emoji) end
  where id = p_id returning * into p;
  if p.uid <> p_uid then
    if not had then insert into soc_notes(to_uid, from_uid, kind, k, ref) values (p.uid, p_uid, 'like', 'u', p_id) on conflict do nothing;
    elsif not p.reacts ? p_uid::text then delete from soc_notes where kind = 'like' and k = 'u' and ref = p_id and from_uid = p_uid and pushed_at is null; end if;
  end if;
  return _lm_upost_json(p, p_uid);
end $$;

-- Articles: reactions and the number of comments. {"/blog/x/": {rx, my, cmn}}
create or replace function public._lm_blog_soc(p_u text, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rx', coalesce((select jsonb_object_agg(e, n) from (select e, count(*) n from blog_likes where u = p_u group by e) x), '{}'::jsonb),
    'my', (select e from blog_likes where u = p_u and uid = me),
    'cmn', (select count(*) from blog_comments where status = 'ok' and slug = split_part(regexp_replace(p_u, '^/en', ''), '/', 3) and lang = case when p_u like '/en/%' then 'en' else 'ru' end));
$$;
revoke all on function public._lm_blog_soc(text, uuid) from public, anon, authenticated;
create or replace function public.lm_blog_soc(p_uid uuid, p_token text, p_us jsonb) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  if jsonb_typeof(p_us) is distinct from 'array' then return '{}'::json; end if;
  return coalesce((select json_object_agg(u, _lm_blog_soc(u, me)) from (select distinct u from jsonb_array_elements_text(p_us) u where u ~ '^/(en/)?blog/[a-z0-9-]{1,80}/$' limit 120) x), '{}'::json);
end $$;
create or replace function public.lm_blog_react(p_uid uuid, p_token text, p_u text, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) or coalesce(p_u, '') !~ '^/(en/)?blog/[a-z0-9-]{1,80}/$' then return null; end if;
  delete from blog_likes where u = p_u and uid = p_uid and e = p_emoji;
  if not found then insert into blog_likes(u, uid, e) values (p_u, p_uid, p_emoji) on conflict (u, uid) do update set e = excluded.e, created = now(); end if;
  return _lm_blog_soc(p_u, p_uid);
end $$;

-- ---------- a new post with attachments ----------
-- Each file goes up on its own, then lm_upost_new puts them into the post. {r: 'ok', id} | {r: 'auth' | 'often' | 'file' | 'size'}
create or replace function public.lm_upost_file_up(p_uid uuid, p_token text, p_meta jsonb, p_b64 text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; k text := p_meta ->> 'kind'; mt text := lower(coalesce(p_meta ->> 'mime', '')); d bytea; mx int; i bigint; th text := p_meta ->> 'thumb'; m jsonb;
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  delete from user_post_files where uid = me and post_id is null and created < now() - interval '1 day';
  if (select count(*) from user_post_files where uid = me and created > now() - interval '1 day') >= 60 then return json_build_object('r', 'often'); end if;
  mx := case k when 'photo' then 900000 when 'link' then 400000 when 'video' then 5242880 when 'voice' then 2000000 when 'doc' then 5242880 end;
  if mx is null then return json_build_object('r', 'file'); end if;
  if not (case k when 'photo' then mt ~ '^image/(jpeg|png|webp)$' when 'link' then mt ~ '^image/(jpeg|png|webp)$' when 'video' then mt ~ '^video/(mp4|webm|quicktime)$'
      when 'voice' then mt ~ '^audio/(webm|ogg|mp4|mpeg|aac|wav)' else mt in ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') end) then
    return json_build_object('r', 'file'); end if;
  if length(coalesce(p_b64, '')) > mx * 1.4 then return json_build_object('r', 'size'); end if;
  d := decode(p_b64, 'base64');
  if length(d) > mx or length(d) < 100 then return json_build_object('r', 'size'); end if;
  -- a document must be what it says it is
  if k = 'doc' and not (case mt when 'application/pdf' then position('%PDF'::bytea in substring(d from 1 for 1024)) > 0 when 'application/msword' then substring(d from 1 for 4) = '\xd0cf11e0'::bytea
      else substring(d from 1 for 2) = 'PK'::bytea end) then return json_build_object('r', 'file'); end if;
  m := jsonb_strip_nulls(jsonb_build_object(
    'sec', case when jsonb_typeof(p_meta -> 'sec') = 'number' then least(greatest(round((p_meta ->> 'sec')::numeric), 1), 181) end,
    'w', case when jsonb_typeof(p_meta -> 'w') = 'number' then least(greatest(round((p_meta ->> 'w')::numeric), 1), 9999) end,
    'h', case when jsonb_typeof(p_meta -> 'h') = 'number' then least(greatest(round((p_meta ->> 'h')::numeric), 1), 9999) end,
    'bars', case when k = 'voice' and jsonb_typeof(p_meta -> 'bars') = 'array' and length(p_meta ->> 'bars') < 400 then p_meta -> 'bars' end,
    'thumb', case when length(th) < 20000 and th ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then th end));
  insert into user_post_files(uid, kind, mime, name, size, meta, data)
  values (me, k, mt, left(regexp_replace(coalesce(p_meta ->> 'name', ''), '[\x00-\x1f/\\<>]', '', 'g'), 120), length(d), m, d) returning id into i;
  return json_build_object('r', 'ok', 'id', i);
end $$;

-- p_x: {link:{u,t,s}, poll:[…], cm:false, sh:{k:'b'|'u'|'p', u|id, h}}.
-- {r: 'ok', id, status} | {r: 'auth' | 'empty' | 'long' | 'often' | 'link' | 'circles' | 'file' | 'poll' | 'share' | 'muted'}
create or replace function public.lm_upost_new(p_uid uuid, p_token text, p_body text, p_circles jsonb, p_all boolean, p_files jsonb, p_x jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, '')); al boolean := coalesce(p_all, false);
  cs text[]; fs bigint[]; pid bigint; st text; w text := 'all'; own boolean; xx jsonb := '{}'::jsonb; po jsonb; li jsonb := p_x -> 'link'; sh jsonb := p_x -> 'sh'; n int; pb boolean;
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  if _lm_is_muted(me) then return json_build_object('r', 'muted'); end if;
  own := _lm_uid_owner(me);
  if length(b) > 1000 then return json_build_object('r', 'long'); end if;
  if not own and (select count(*) from user_posts where uid = me and created > now() - interval '1 day') >= 3 then return json_build_object('r', 'often'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c
  where exists (select 1 from members where code = c and uid = me);
  if cardinality(cs) = 0 and not al then return json_build_object('r', 'circles'); end if;
  -- files: mine, sent up a moment ago, not used yet
  select coalesce(array_agg((f #>> '{}')::bigint order by o), '{}') into fs
  from jsonb_array_elements(case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end) with ordinality t(f, o) where (f #>> '{}') ~ '^\d{1,15}$';
  n := cardinality(fs);
  if n > 16 or n <> (select count(*) from user_post_files where id = any(fs) and uid = me and post_id is null)
    or exists (select 1 from user_post_files where id = any(fs) group by kind having count(*) > (case kind when 'photo' then 10 when 'doc' then 3 else 1 end)) then
    return json_build_object('r', 'file'); end if;
  -- a poll: 2–6 answers, the question is the text
  if jsonb_typeof(p_x -> 'poll') = 'array' then
    select jsonb_agg(t order by o) into po from (select left(trim(e), 80) t, o from jsonb_array_elements_text(p_x -> 'poll') with ordinality y(e, o) where trim(e) <> '') z;
    if coalesce(jsonb_array_length(po), 0) not between 2 and 6 or length(b) < 2 then return json_build_object('r', 'poll'); end if;
    xx := xx || jsonb_build_object('poll', po);
  end if;
  if al and not own and (_lm_has_link(b) or _lm_has_link(po::text)) then return json_build_object('r', 'link'); end if;
  if jsonb_typeof(li) = 'object' then
    if coalesce(li ->> 'u', '') !~* '^https?://[^\s<>"]{4,}$' or length(li ->> 'u') > 510 then return json_build_object('r', 'link'); end if;
    xx := xx || jsonb_build_object('link', jsonb_build_object('u', li ->> 'u', 't', left(trim(coalesce(li ->> 't', '')), 160), 's', left(trim(coalesce(li ->> 's', '')), 240)));
  end if;
  -- a shared article or post: only what may leave its place
  if jsonb_typeof(sh) = 'object' then
    if sh ->> 'k' = 'b' and sh ->> 'u' ~ '^/(en/)?blog/[a-z0-9-]{1,80}/$' then
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', 'b', 'u', sh ->> 'u', 'h', left(coalesce(sh ->> 'h', ''), 160)));
    elsif sh ->> 'k' in ('u', 'p') and sh ->> 'id' ~ '^\d{1,15}$' then
      if sh ->> 'k' = 'u' then pb := exists (select 1 from user_posts where id = (sh ->> 'id')::bigint and aud = 'all' and status = 'ok' and not hidden);
      else pb := exists (select 1 from circle_posts where id = (sh ->> 'id')::bigint and code is null and not hidden and at <= now()); end if;
      if not pb or not _lm_soc_sees(sh ->> 'k', (sh ->> 'id')::bigint, me, _lm_gender(p_uid, p_token, '')) then return json_build_object('r', 'share'); end if;
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', sh ->> 'k', 'id', (sh ->> 'id')::bigint));
    else return json_build_object('r', 'share'); end if;
  end if;
  if length(b) < 2 and n = 0 and xx = '{}'::jsonb then return json_build_object('r', 'empty'); end if;
  if p_x ->> 'cm' = 'false' then xx := xx || '{"cm": false}'::jsonb; end if;
  -- a sister's photo, video or voice for everyone goes to sisters
  if al and (select gender from users where uid = me) = 'f' and exists (select 1 from user_post_files where id = any(fs) and kind in ('photo', 'video', 'voice')) then w := 'sisters'; end if;
  st := case when not al then 'live' when own then 'ok' else 'review' end;
  insert into user_posts(uid, body, photo, circles, aud, status, who, decided, mh_at, x)
  values (me, b, false, cs, case when al then 'all' else 'circles' end, st, w, case when st = 'ok' then now() end, case when st = 'ok' then now() end, xx)
  returning id into pid;
  update user_post_files f set post_id = pid, n = array_position(fs, f.id) where f.id = any(fs) and f.uid = me and f.post_id is null;
  return json_build_object('r', 'ok', 'id', pid, 'status', st);
end $$;

-- One attachment. Null when the post is not for me.
create or replace function public.lm_upost_file(p_uid uuid, p_token text, p_id bigint, p_gender text) returns json
language plpgsql stable security definer set search_path = public as $$
declare f user_post_files; me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  select * into f from user_post_files where id = p_id;
  if f.id is null or f.post_id is null or not (_lm_soc_sees('u', f.post_id, me, _lm_gender(p_uid, p_token, p_gender)) or _lm_is_admin()) then return null; end if;
  return json_build_object('mime', f.mime, 'name', f.name, 'b64', translate(encode(f.data, 'base64'), E'\n', ''));
end $$;

-- My answer in a poll; another one changes it, the same again takes it back. Returns the post.
create or replace function public.lm_upost_vote(p_uid uuid, p_token text, p_id bigint, p_o int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or not p.x ? 'poll' or p_o is null or p_o < 0 or p_o >= jsonb_array_length(p.x -> 'poll') or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  delete from user_post_votes where post_id = p_id and uid = p_uid and o = p_o;
  if not found then insert into user_post_votes(post_id, uid, o) values (p_id, p_uid, p_o) on conflict (post_id, uid) do update set o = excluded.o; end if;
  return _lm_upost_json(p, p_uid);
end $$;

-- ---------- Мухтасиб (server only, by the push secret) ----------
-- Posts waiting for his reading (as in upost-auto.sql) with their attachments; the files themselves by lm_soc_file.
create or replace function public.lm_upost_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare cfg jsonb; ps jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  ps := coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'who', p.who, 'x', p.x,
        'g', (select u.gender from users u where u.uid = p.uid),
        'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) order by f.n), '[]'::jsonb) from user_post_files f where f.post_id = p.id),
        'pic', (select 'data:' || f.mime || ';base64,' || encode(f.data, 'base64') from user_post_photo f where f.id = p.id)) order by p.created)
      from (select * from user_posts x where x.status = 'review' and x.aud = 'all' and not x.hidden and x.mh_at is null and x.mh_tries < 3
              and (p_id is null or x.id = p_id) order by x.created limit 4) p), '[]'::jsonb);
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    -- 'rich': posts with attachments. The server code before 24.12.2026 reads only 'posts' and would pass them without looking at the files.
    'posts', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(ps) p where (p -> 'files') = '[]'::jsonb and (p -> 'x') - 'cm'::text = '{}'::jsonb),
    'rich', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(ps) p where not ((p -> 'files') = '[]'::jsonb and (p -> 'x') - 'cm'::text = '{}'::jsonb)));
end $$;
create or replace function public.lm_soc_file(p_secret text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select jsonb_build_object('mime', mime, 'name', name, 'b64', translate(encode(data, 'base64'), E'\n', '')) from user_post_files where id = p_id);
end $$;

-- Comments waiting for his reading: one or the oldest few, with the post they stand under.
create or replace function public.lm_soc_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    'cms', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body,
        'post', left(case when c.k = 'u' then (select body from user_posts where id = c.ref) else (select body from circle_posts where id = c.ref) end, 400),
        're', (select left(q.body, 200) from soc_comments q where q.id = c.parent)) order by c.id)
      from (select * from soc_comments where status = 'review' and not hidden and mh_at is null and mh_tries < 3 and (p_id is null or id = p_id) order by id limit 12) c), '[]'::jsonb));
end $$;
create or replace function public.lm_soc_auto_set(p_secret text, p_id bigint, p_act text, p_note text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c soc_comments;
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_act = 'ok' then
    update soc_comments set status = 'ok', mh_at = now() where id = p_id and status = 'review' and mh_at is null returning * into c;
    if c.id is null then return false; end if;
    perform _lm_soc_tell(c); return true;
  elsif p_act = 'owner' then update soc_comments set mh_at = now(), ai = left('⚖ Мухтасиб: ' || trim(coalesce(p_note, '')), 300) where id = p_id and status = 'review' and mh_at is null;
  elsif p_act = 'fail' then update soc_comments set mh_tries = mh_tries + 1 where id = p_id and status = 'review' and mh_at is null;
  else return false; end if;
  return found;
end $$;

-- ---------- notifications ----------
-- Comments at once; likes together: the first ones after 10 minutes, then at most once in 6 hours for one post.
create or replace function public.lm_soc_push(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare out json; ids bigint[];
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  with l as (
    select n.to_uid, n.k, n.ref, array_agg(n.id) ids, count(*) n, (array_agg(n.from_uid order by n.created desc))[1] f from soc_notes n
    where n.kind = 'like' and n.pushed_at is null and n.created > now() - interval '3 days' and not _lm_blocked(n.to_uid, n.from_uid)
    group by n.to_uid, n.k, n.ref
    having min(n.created) < now() - interval '10 minutes'
      and not exists (select 1 from soc_notes o where o.kind = 'like' and o.k = n.k and o.ref = n.ref and o.to_uid = n.to_uid and o.pushed_at > now() - interval '6 hours')
  ), a as (
    select l.to_uid, 'like' kind, l.k, l.ref, l.f, l.n, null::text body, l.ids from l
    union all
    select n.to_uid, n.kind, n.k, n.ref, n.from_uid, 1, left(c.body, 160), array[n.id] from soc_notes n join soc_comments c on c.id = n.cm
    where n.kind <> 'like' and n.pushed_at is null and n.created > now() - interval '1 day' and c.status = 'ok' and not c.hidden and not _lm_blocked(n.to_uid, n.from_uid)
  )
  select (select coalesce(json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs,
      'kind', a.kind, 'k', a.k, 'id', a.ref, 'who', split_part(_lm_name(a.f), ' ', 1), 'n', a.n, 'body', a.body)), '[]'::json) from a join push_subs s on s.uid = a.to_uid),
    (select array_agg(i) from a, unnest(a.ids) i) into out, ids;
  update soc_notes set pushed_at = now() where id = any(coalesce(ids, '{}'));
  return out;
end $$;

-- ---------- the owner («Штаб» → «Решить») ----------
create or replace function public.lm_admin_uposts() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(json_build_object('id', p.id, 'uid', p.uid, 'body', p.body, 'photo', p.photo, 'status', p.status, 'aud', p.aud,
      'who', p.who, 'ai', p.ai, 'reports', p.reports, 'hidden', p.hidden, 'at', p.created, 'link', p.x -> 'link', 'poll', p.x -> 'poll', 'sh', _lm_soc_card(p.x -> 'sh', p.uid),
      'files', (select coalesce(json_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) || f.meta order by f.n), '[]'::json) from user_post_files f where f.post_id = p.id),
      'by', (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid),
      'color', (select u.color from users u where u.uid = p.uid),
      'n', (select count(*) from user_posts x where x.uid = p.uid)) order by p.created)
    from user_posts p where p.status = 'review' or p.reports > 0), '[]'::json);
end $$;

-- Comments Мухтасиб left for the owner (or could not read for 5 minutes) and reported ones.
create or replace function public.lm_admin_soc() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(json_build_object('id', c.id, 'body', c.body, 'status', c.status, 'ai', c.ai, 'reports', c.reports, 'hidden', c.hidden, 'at', c.created,
      'by', _lm_name(c.uid), 'color', (select color from users where uid = c.uid),
      'post', left(case when c.k = 'u' then (select body from user_posts where id = c.ref) else (select body from circle_posts where id = c.ref) end, 160)) order by c.id)
    from soc_comments c where (c.status = 'review' and (c.mh_at is not null or c.mh_tries >= 3 or c.created < now() - interval '5 minutes')) or (c.status = 'ok' and c.reports > 0)), '[]'::json);
end $$;
-- 'ok' = show, 'del' = remove, 'show' = back after reports.
create or replace function public.lm_admin_soc_set(p_id bigint, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c soc_comments;
begin
  if not _lm_is_admin() then return false; end if;
  if p_act = 'del' then delete from soc_comments where id = p_id; return found; end if;
  if p_act = 'ok' then
    update soc_comments set status = 'ok', mh_at = now() where id = p_id and status = 'review' returning * into c;
    if c.id is null then return false; end if;
    perform _lm_soc_tell(c); return true;
  end if;
  if p_act = 'show' then
    update soc_comments set hidden = false, reports = 0 where id = p_id;
    delete from soc_reports where cm = p_id; return true;
  end if;
  return false;
end $$;

-- ---------- access ----------
revoke all on function public.lm_soc_open(uuid, text, text, bigint, text), public.lm_soc_add(uuid, text, text, bigint, text, bigint), public.lm_soc_set(uuid, text, bigint, text),
  public.lm_blog_soc(uuid, text, jsonb), public.lm_blog_react(uuid, text, text, text), public.lm_upost_file_up(uuid, text, jsonb, text),
  public.lm_upost_new(uuid, text, text, jsonb, boolean, jsonb, jsonb), public.lm_upost_file(uuid, text, bigint, text), public.lm_upost_vote(uuid, text, bigint, int),
  public.lm_soc_file(text, bigint), public.lm_soc_auto_due(text, bigint), public.lm_soc_auto_set(text, bigint, text, text), public.lm_soc_push(text),
  public.lm_admin_soc(), public.lm_admin_soc_set(bigint, text) from public, anon, authenticated;
grant execute on function public.lm_soc_open(uuid, text, text, bigint, text), public.lm_soc_add(uuid, text, text, bigint, text, bigint), public.lm_soc_set(uuid, text, bigint, text),
  public.lm_blog_soc(uuid, text, jsonb), public.lm_blog_react(uuid, text, text, text), public.lm_upost_file_up(uuid, text, jsonb, text),
  public.lm_upost_new(uuid, text, text, jsonb, boolean, jsonb, jsonb), public.lm_upost_file(uuid, text, bigint, text), public.lm_upost_vote(uuid, text, bigint, int),
  public.lm_soc_file(text, bigint), public.lm_soc_auto_due(text, bigint), public.lm_soc_auto_set(text, bigint, text, text), public.lm_soc_push(text) to anon, authenticated;
grant execute on function public.lm_admin_soc(), public.lm_admin_soc_set(bigint, text) to authenticated;

select 'post social ready' as status;
