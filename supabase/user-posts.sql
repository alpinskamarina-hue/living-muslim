-- Living Muslim: posts from every person in «Круг» → «Лента» (06.12.2026). Run after posts.sql, stories.sql and dm.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
--
-- A person writes a post (text up to 1000, one photo) and picks who sees it:
--   · «Мои круги» (aud = 'circles'): the members of the chosen circles see it at once.
--   · «Все в Living Muslim» (aud = 'all'): the circles see it at once; everyone else only after the owner says
--     «Опубликовать» in «Штаб» → «Решить» (status review → ok). «Только его кругам» = status 'circles', «Убрать» = deleted.
-- Up to 3 posts a day. Links only in posts for one's own circles. No likes: 🤲 Амин, ✨ МашаАллах, 🤍 БаракАллах.
-- Three reports hide a post until the owner looks. A sister's post for everyone goes to sisters only when it has a photo.

create table if not exists public.user_posts (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  body text not null default '',
  photo boolean not null default false,
  circles text[] not null default '{}',
  aud text not null default 'circles' check (aud in ('circles', 'all')),
  status text not null default 'live' check (status in ('live', 'review', 'ok', 'circles')),
  who text not null default 'all' check (who in ('all', 'brothers', 'sisters')),
  ai text,                                      -- the model's note for the owner («похоже на рекламу…»)
  reacts jsonb not null default '{}'::jsonb,    -- {"<uid>": "🤲"}
  reports int not null default 0,
  hidden boolean not null default false,
  created timestamptz not null default now(),
  edited timestamptz,
  decided timestamptz
);
create index if not exists user_posts_created on public.user_posts (created desc);
create index if not exists user_posts_uid on public.user_posts (uid, created desc);
create index if not exists user_posts_circles on public.user_posts using gin (circles);
create index if not exists user_posts_review on public.user_posts (created) where status = 'review';

create table if not exists public.user_post_photo (
  id bigint primary key references public.user_posts(id) on delete cascade,
  mime text not null,
  data bytea not null
);
create table if not exists public.user_post_reports (
  post_id bigint not null references public.user_posts(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  created timestamptz not null default now(),
  primary key (post_id, uid)
);
alter table public.user_posts enable row level security;
alter table public.user_post_photo enable row level security;
alter table public.user_post_reports enable row level security;
revoke all on public.user_posts, public.user_post_photo, public.user_post_reports from anon, authenticated;

-- ---------- helpers ----------
-- The circles of a post that I see it in: I and the author are both members.
create or replace function public._lm_upost_in(p public.user_posts, me uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c), '{}') from unnest(p.circles) c
  where me is not null and exists (select 1 from members where code = c and uid = me)
    and exists (select 1 from members where code = c and uid = p.uid);
$$;

-- Can I see it? Mine always; else not hidden, not blocked, and a shared circle or approved for everyone (and my gender fits).
create or replace function public._lm_upost_sees(p public.user_posts, me uuid, g text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if me is not null and p.uid = me then return true; end if;
  if p.hidden then return false; end if;
  if me is not null and _lm_blocked(me, p.uid) then return false; end if;
  if cardinality(_lm_upost_in(p, me)) > 0 then return true; end if;
  return p.aud = 'all' and p.status = 'ok' and (p.who = 'all' or (p.who = 'brothers' and g = 'm') or (p.who = 'sisters' and g = 'f'));
end $$;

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
    'my', case when me is null then null else p.reacts ->> me::text end);
$$;
revoke all on function public._lm_upost_in(public.user_posts, uuid), public._lm_upost_sees(public.user_posts, uuid, text),
  public._lm_upost_json(public.user_posts, uuid) from public, anon, authenticated;

-- ---------- reading ----------
-- The posts of people I may see, newest first (my own included). {posts: [...]}
create or replace function public.lm_upost_feed(p_uid uuid, p_token text, p_gender text, p_limit int default 40) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; g text := _lm_gender(p_uid, p_token, p_gender);
  n int := least(greatest(coalesce(p_limit, 40), 1), 80);
begin
  if p_uid is null then return json_build_object('posts', '[]'::json); end if; -- probe: the function exists
  return json_build_object('posts', coalesce((
    select json_agg(_lm_upost_json(p, me) order by p.created desc) from (
      select * from user_posts p
      where p.created > now() - interval '60 days' and _lm_upost_sees(p, me, g)
      order by p.created desc limit n) p
  ), '[]'::json));
end $$;

create or replace function public.lm_upost_photo(p_uid uuid, p_token text, p_id bigint, p_gender text) returns json
language plpgsql stable security definer set search_path = public as $$
declare p user_posts; me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  select * into p from user_posts where id = p_id;
  if p.id is null or not (_lm_upost_sees(p, me, _lm_gender(p_uid, p_token, p_gender)) or _lm_is_admin()) then return null; end if;
  return (select json_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) from user_post_photo where id = p_id);
end $$;

-- ---------- writing ----------
-- {r: 'ok', id, status} | {r: 'auth' | 'empty' | 'long' | 'often' | 'link' | 'circles' | 'photo'}
create or replace function public.lm_upost_add(p_uid uuid, p_token text, p_body text, p_circles jsonb, p_all boolean, p_mime text, p_b64 text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, ''));
  cs text[]; ph bytea; pid bigint; st text; g text; w text := 'all';
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  if length(b) < 2 and coalesce(p_b64, '') = '' then return json_build_object('r', 'empty'); end if;
  if length(b) > 1000 then return json_build_object('r', 'long'); end if;
  if (select count(*) from user_posts where uid = me and created > now() - interval '1 day') >= 3 then return json_build_object('r', 'often'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c
  where exists (select 1 from members where code = c and uid = me);
  if cardinality(cs) = 0 and not coalesce(p_all, false) then return json_build_object('r', 'circles'); end if;
  if coalesce(p_all, false) and b ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})' then return json_build_object('r', 'link'); end if;
  if coalesce(p_b64, '') <> '' then
    if coalesce(p_mime, '') !~ '^image/(jpeg|png|webp)$' then return json_build_object('r', 'photo'); end if;
    ph := decode(p_b64, 'base64');
    if length(ph) > 900000 or length(ph) < 100 then return json_build_object('r', 'photo'); end if;
  end if;
  select gender into g from users where uid = me;
  if coalesce(p_all, false) and g = 'f' and ph is not null then w := 'sisters'; end if;
  st := case when coalesce(p_all, false) then 'review' else 'live' end;
  insert into user_posts(uid, body, photo, circles, aud, status, who)
  values (me, b, ph is not null, cs, case when coalesce(p_all, false) then 'all' else 'circles' end, st, w)
  returning id into pid;
  if ph is not null then insert into user_post_photo(id, mime, data) values (pid, p_mime, ph); end if;
  return json_build_object('r', 'ok', 'id', pid, 'status', st);
end $$;

-- My own post: 'edit' (new p_body; a post for everyone goes back to review) or 'del'.
create or replace function public.lm_upost_set(p_uid uuid, p_token text, p_id bigint, p_act text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; p user_posts; b text := trim(coalesce(p_body, ''));
begin
  select * into p from user_posts where id = p_id;
  if p.id is null or me is null or p.uid <> me then return false; end if;
  if p_act = 'del' then delete from user_posts where id = p.id; return true; end if;
  if p_act = 'edit' and length(b) between 2 and 1000 then
    if p.aud = 'all' and b ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})' then return false; end if;
    update user_posts set body = b, edited = now(), ai = null,
      status = case when aud = 'all' and status = 'ok' then 'review' else status end where id = p.id;
    return true;
  end if;
  return false;
end $$;

-- 🤲 ✨ 🤍: the same again takes it back. Returns the post.
create or replace function public.lm_upost_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts;
begin
  if not _lm_ok(p_uid, p_token) or p_emoji not in ('🤲', '✨', '🤍') then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  update user_posts set reacts = case when reacts ->> p_uid::text = p_emoji then reacts - p_uid::text else reacts || jsonb_build_object(p_uid::text, p_emoji) end
  where id = p_id returning * into p;
  return _lm_upost_json(p, p_uid);
end $$;

-- ⚑ A report. Three hide the post until the owner looks.
create or replace function public.lm_upost_report(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts;
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or p.uid = p_uid or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return false; end if;
  insert into user_post_reports(post_id, uid) values (p_id, p_uid) on conflict do nothing;
  if found then update user_posts set reports = reports + 1, hidden = hidden or reports + 1 >= 3 where id = p_id; end if;
  return true;
end $$;

-- ---------- the owner («Штаб» → «Решить») ----------
-- Posts waiting for «Опубликовать» and posts with reports.
create or replace function public.lm_admin_uposts() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(json_build_object('id', p.id, 'uid', p.uid, 'body', p.body, 'photo', p.photo, 'status', p.status, 'aud', p.aud,
      'who', p.who, 'ai', p.ai, 'reports', p.reports, 'hidden', p.hidden, 'at', p.created,
      'by', (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid),
      'color', (select u.color from users u where u.uid = p.uid),
      'n', (select count(*) from user_posts x where x.uid = p.uid)) order by p.created)
    from user_posts p where p.status = 'review' or p.reports > 0), '[]'::json);
end $$;

-- 'ok' = for everyone, 'circles' = only his circles, 'del' = remove, 'show' = back after reports.
create or replace function public.lm_admin_upost(p_id bigint, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  if p_act = 'del' then delete from user_posts where id = p_id; return found; end if;
  if p_act = 'ok' then update user_posts set status = 'ok', decided = now() where id = p_id and aud = 'all';
  elsif p_act = 'circles' then update user_posts set status = 'circles', decided = now() where id = p_id;
  elsif p_act = 'show' then
    update user_posts set hidden = false, reports = 0 where id = p_id;
    delete from user_post_reports where post_id = p_id;
  else return false; end if;
  return found;
end $$;

-- The model's note on a post (api/_upost.js); only for posts still waiting.
create or replace function public.lm_admin_upost_note(p_id bigint, p_note text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  update user_posts set ai = left(trim(coalesce(p_note, '')), 300) where id = p_id;
  return found;
end $$;

-- ---------- access ----------
revoke all on function public.lm_upost_feed(uuid, text, text, int), public.lm_upost_photo(uuid, text, bigint, text),
  public.lm_upost_add(uuid, text, text, jsonb, boolean, text, text), public.lm_upost_set(uuid, text, bigint, text, text),
  public.lm_upost_react(uuid, text, bigint, text), public.lm_upost_report(uuid, text, bigint),
  public.lm_admin_uposts(), public.lm_admin_upost(bigint, text), public.lm_admin_upost_note(bigint, text) from public;
grant execute on function public.lm_upost_feed(uuid, text, text, int), public.lm_upost_photo(uuid, text, bigint, text),
  public.lm_upost_add(uuid, text, text, jsonb, boolean, text, text), public.lm_upost_set(uuid, text, bigint, text, text),
  public.lm_upost_react(uuid, text, bigint, text), public.lm_upost_report(uuid, text, bigint) to anon, authenticated;
grant execute on function public.lm_admin_uposts(), public.lm_admin_upost(bigint, text), public.lm_admin_upost_note(bigint, text) to authenticated;

select 'user posts ready' as status;
