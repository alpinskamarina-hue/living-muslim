-- Living Muslim: the number of new comments under the posts of my circles (28.12.2026, Ильгиз).
-- Run after posts.sql, post-social.sql and dm.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Adds one table and two functions; nothing that exists is changed or deleted.
-- Only posts of circles are counted: the common circle and posts of people in «Лента» are not.

create table if not exists public.soc_seen (
  uid uuid not null references public.users(uid) on delete cascade,
  post_id bigint not null references public.circle_posts(id) on delete cascade,
  last_id bigint not null default 0,                    -- the newest comment that was on the screen
  primary key (uid, post_id)
);
create index if not exists soc_seen_post on public.soc_seen (post_id);
alter table public.soc_seen enable row level security;
revoke all on public.soc_seen from public, anon, authenticated;

-- {code: {post id: number of new comments}}. New = written by others in the last 30 days, later than what I have seen and than
-- my own last comment there. Only the 30 posts the circle's «Посты» shows (lm_posts), so every number can be opened.
create or replace function public.lm_cm_new(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) then return null; end if;
  return coalesce((
    select json_object_agg(x.code, x.posts) from (
      select me.code, json_object_agg(p.id, c.n) posts
      from members me
      cross join lateral (
        select q.id from circle_posts q
        where q.code = me.code and _lm_post_sees(q, p_uid, '') and (q.uid is null or not _lm_blocked(p_uid, q.uid))
        order by q.pinned desc, q.at desc limit 30) p
      cross join lateral (
        select count(*)::int n from soc_comments s
        where s.k = 'p' and s.ref = p.id and s.uid <> p_uid and s.status = 'ok' and not s.hidden and s.created > now() - interval '30 days'
          and s.id > greatest(coalesce((select last_id from soc_seen e where e.uid = p_uid and e.post_id = p.id), 0),
            coalesce((select max(m.id) from soc_comments m where m.k = 'p' and m.ref = p.id and m.uid = p_uid), 0))
          and not _lm_blocked(p_uid, s.uid)) c
      where me.uid = p_uid and c.n > 0
      group by me.code
    ) x
  ), '{}'::json);
end $$;

-- I have the comments of this post on the screen, up to p_last.
create or replace function public.lm_cm_seen(p_uid uuid, p_token text, p_id bigint, p_last bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or p_last is null or not coalesce(_lm_ok(p_uid, p_token), false) then return false; end if;
  if not exists (select 1 from circle_posts p join members m on m.code = p.code and m.uid = p_uid where p.id = p_id) then return false; end if;
  insert into soc_seen(uid, post_id, last_id)
  values (p_uid, p_id, least(p_last, coalesce((select max(id) from soc_comments where k = 'p' and ref = p_id), 0)))
  on conflict (uid, post_id) do update set last_id = greatest(soc_seen.last_id, excluded.last_id);
  return true;
end $$;

revoke all on function public.lm_cm_new(uuid, text), public.lm_cm_seen(uuid, text, bigint, bigint) from public;
grant execute on function public.lm_cm_new(uuid, text), public.lm_cm_seen(uuid, text, bigint, bigint) to anon, authenticated;

select 'comments new ready' as status;
