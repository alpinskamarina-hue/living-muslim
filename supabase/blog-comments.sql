-- Living Muslim: comments under blog articles (/blog, /en/blog). Paste into Supabase → SQL Editor and press Run.
-- Needs admin.sql (lm_admins, _lm_is_admin). Safe to run again.
-- People comment with their Living Muslim account (email or Google sign-in, the same as in the app).
-- A new comment is shown only after an admin approves it; comments from admins appear at once.

create table if not exists public.blog_comments (
  id bigserial primary key,
  slug text not null,                       -- article address without language, e.g. 'ramadan-2027'
  lang text not null check (lang in ('ru', 'en')),
  uid uuid not null,                        -- auth.users id
  name text not null default '',
  body text not null,
  parent bigint references public.blog_comments(id) on delete cascade,
  status text not null default 'wait' check (status in ('wait', 'ok', 'no')),
  team boolean not null default false,      -- written by an admin: shown with a «Living Muslim» badge
  likes jsonb not null default '[]'::jsonb, -- uids who pressed 🤲
  created timestamptz not null default now()
);
create index if not exists blog_comments_page on public.blog_comments (slug, lang, status, id);
create index if not exists blog_comments_uid on public.blog_comments (uid, created);
alter table public.blog_comments enable row level security;
revoke all on public.blog_comments from anon, authenticated;

-- Approved comments of one article, oldest first. Anyone can read them.
create or replace function public.lm_blog_comments(p_slug text, p_lang text) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', id, 'parent', parent, 'name', name, 'body', body, 'team', team,
    'likes', jsonb_array_length(likes), 'liked', coalesce(auth.uid()::text, '') <> '' and likes ? auth.uid()::text,
    'at', created) order by id), '[]'::json)
  from blog_comments where slug = p_slug and lang = p_lang and status = 'ok';
$$;

-- Add a comment. Returns {id, status} or {error}.
create or replace function public.lm_blog_comment_add(p_slug text, p_lang text, p_name text, p_body text, p_parent bigint default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); b text := left(trim(coalesce(p_body, '')), 2000); n text := left(trim(coalesce(p_name, '')), 40);
  adm boolean := _lm_is_admin(); r blog_comments;
begin
  if me is null then return json_build_object('error', 'auth'); end if;
  if p_slug !~ '^[a-z0-9-]{1,80}$' or p_lang not in ('ru', 'en') then return json_build_object('error', 'page'); end if;
  if length(b) < 2 then return json_build_object('error', 'empty'); end if;
  if n = '' then n := case when p_lang = 'ru' then 'Читатель' else 'Reader' end; end if;
  if not adm and (select count(*) from blog_comments where uid = me and created > now() - interval '10 minutes') >= 5 then
    return json_build_object('error', 'slow'); end if;
  if p_parent is not null and not exists (select 1 from blog_comments where id = p_parent and slug = p_slug and lang = p_lang and status = 'ok') then
    p_parent := null; end if;
  insert into blog_comments(slug, lang, uid, name, body, parent, status, team)
  values (p_slug, p_lang, me, n, b, p_parent, case when adm then 'ok' else 'wait' end, adm) returning * into r;
  return json_build_object('id', r.id, 'status', r.status);
end $$;

-- 🤲 on a comment, press again to take it back.
create or replace function public.lm_blog_comment_like(p_id bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me text := auth.uid()::text; l jsonb;
begin
  if me is null then return json_build_object('error', 'auth'); end if;
  update blog_comments set likes = case when likes ? me then likes - me else likes || to_jsonb(me) end
  where id = p_id and status = 'ok' returning likes into l;
  return json_build_object('likes', coalesce(jsonb_array_length(l), 0), 'liked', coalesce(l ? me, false));
end $$;

-- Admin: comments waiting for a decision (and the last 50 decided ones).
create or replace function public.lm_blog_comments_admin() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(json_agg(x order by (x->>'status') <> 'wait', (x->>'id')::bigint desc), '[]'::json) from (
    select json_build_object('id', id, 'slug', slug, 'lang', lang, 'name', name, 'body', body, 'parent', parent, 'status', status, 'at', created) x
    from blog_comments where status = 'wait'
    union all
    select * from (select json_build_object('id', id, 'slug', slug, 'lang', lang, 'name', name, 'body', body, 'parent', parent, 'status', status, 'at', created)
      from blog_comments where status <> 'wait' order by id desc limit 50) d) t);
end $$;

-- Admin: approve ('ok'), hide ('no') or delete ('del') a comment.
create or replace function public.lm_blog_comment_set(p_id bigint, p_status text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  if p_status = 'del' then delete from blog_comments where id = p_id; return found; end if;
  if p_status not in ('ok', 'no') then return false; end if;
  update blog_comments set status = p_status where id = p_id;
  return found;
end $$;

revoke all on function public.lm_blog_comments(text, text), public.lm_blog_comment_add(text, text, text, text, bigint),
  public.lm_blog_comment_like(bigint), public.lm_blog_comments_admin(), public.lm_blog_comment_set(bigint, text) from public;
grant execute on function public.lm_blog_comments(text, text) to anon, authenticated;
grant execute on function public.lm_blog_comment_add(text, text, text, text, bigint), public.lm_blog_comment_like(bigint),
  public.lm_blog_comments_admin(), public.lm_blog_comment_set(bigint, text) to authenticated;
