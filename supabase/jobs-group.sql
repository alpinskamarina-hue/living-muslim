-- «Работа по миру» as an open group (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs-circle/member/mockup.png):
-- who joined (only the number is ever shown), the common chat «Общение», the number of what is new.
-- A message is a comment of kind 'j' (soc_comments, ref 0), so Мухтасиб reads it first, complaints, «Решить» and the blocks are the same.
-- Links, mail addresses and phone numbers do not pass: that is how people who look for work are cheated.
-- Run after jobs-circle.sql, post-social.sql and muhtasib.sql. Safe to run again. Deletes nothing.

create table if not exists public.jobs_members (
  uid uuid primary key references public.users(uid) on delete cascade,
  joined timestamptz not null default now(),
  mute boolean not null default false,          -- «Без звука»: no notifications about answers to me
  seen bigint not null default 0                -- the newest message that was on the screen
);
alter table public.jobs_members enable row level security;
revoke all on public.jobs_members from public, anon, authenticated;

alter table public.soc_comments drop constraint if exists soc_comments_k_check;
alter table public.soc_comments add constraint soc_comments_k_check check (k in ('u', 'p', 'j'));

create or replace function public._lm_jobs_in(me uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from jobs_members where uid = me); $$;

-- A phone number: 9 digits or more in a row, or 8 after a plus. Pay from–to, dates and hours are not phones.
create or replace function public._lm_has_phone(t text) returns boolean language sql immutable as $$
  select x ~ '\+\s?\d([\s().-]*\d){7,}' or x ~ '\d([\s().-]*\d){8,}' from (select regexp_replace(regexp_replace(coalesce(t, ''),
    '\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{1,2}:\d{2}', '|', 'g'),
    '\d{1,3}[ .\u00a0]?\d?\d00\s*[-–—]\s*\d{1,3}[ .\u00a0]?\d?\d00\M', '|', 'g') x) y; $$;
create or replace function public._lm_has_site(t text) returns boolean language sql immutable as $$
  select coalesce(t, '') ~* '(https?:|www\.|t\.me|wa\.me|\S@\S|@[a-z0-9_]{4,}|[a-z0-9-]{2,}\.(com|ru|net|org|io|me|cz|lv|de|eu|info|app|online|site|shop|store|link|kz|uz|ua|bg|pl|nl|co|biz|xyz|gg|ly)\M)'; $$;

-- ---------- the comments of post-social.sql learn the kind 'j' ----------
create or replace function public._lm_soc_sees(p_k text, p_ref bigint, me uuid, g text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare u user_posts; c circle_posts;
begin
  if p_k = 'j' then return _lm_jobs_in(me); end if;
  if p_k = 'u' then
    select * into u from user_posts where id = p_ref;
    return u.id is not null and _lm_upost_sees(u, me, g);
  end if;
  select * into c from circle_posts where id = p_ref;
  return c.id is not null and _lm_post_sees(c, me, g);
end $$;
create or replace function public._lm_soc_tell(c public.soc_comments) returns void
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := case when c.k = 'j' then null else _lm_soc_author(c.k, c.ref) end;
begin
  if c.to_uid is not null and c.to_uid <> c.uid and not _lm_blocked(c.to_uid, c.uid)
    and (c.k <> 'j' or exists (select 1 from jobs_members where uid = c.to_uid and not mute)) then
    insert into soc_notes(to_uid, from_uid, kind, k, ref, cm) values (c.to_uid, c.uid, 're', c.k, c.ref, c.id);
  end if;
  if a is not null and a <> c.uid and a is distinct from c.to_uid and not _lm_blocked(a, c.uid) then
    insert into soc_notes(to_uid, from_uid, kind, k, ref, cm) values (a, c.uid, 'cm', c.k, c.ref, c.id);
  end if;
end $$;
create or replace function public.lm_soc_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    'cms', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'k', c.k, 'body', c.body,
        'post', left(case c.k when 'j' then '' when 'u' then (select body from user_posts where id = c.ref) else (select body from circle_posts where id = c.ref) end, 400),
        're', (select left(q.body, 200) from soc_comments q where q.id = c.parent)) order by c.id)
      from (select * from soc_comments where status = 'review' and not hidden and mh_at is null and mh_tries < 3 and (p_id is null or id = p_id) order by id limit 12) c), '[]'::jsonb));
end $$;
create or replace function public.lm_admin_soc() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(json_build_object('id', c.id, 'body', c.body, 'status', c.status, 'ai', c.ai, 'reports', c.reports, 'hidden', c.hidden, 'at', c.created,
      'by', _lm_name(c.uid), 'color', (select color from users where uid = c.uid),
      'post', left(case c.k when 'j' then 'Круг «Работа по миру» · Общение' when 'u' then (select body from user_posts where id = c.ref) else (select body from circle_posts where id = c.ref) end, 160)) order by c.id)
    from soc_comments c where (c.status = 'review' and (c.mh_at is not null or c.mh_tries >= 3 or c.created < now() - interval '5 minutes')) or (c.status = 'ok' and c.reports > 0)), '[]'::json);
end $$;

-- ---------- the group ----------
-- {n: how many are in, in: am I, mute, new, last: {by, body, at, mine}}. The chat is read only by those who joined.
create or replace function public.lm_jobs_group(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; m jobs_members; l soc_comments;
begin
  select * into m from jobs_members where uid = me;
  if m.uid is not null then
    select * into l from soc_comments c where c.k = 'j' and c.status = 'ok' and not c.hidden and not _lm_blocked(me, c.uid) order by c.id desc limit 1;
  end if;
  return json_build_object('n', (select count(*) from jobs_members), 'in', m.uid is not null, 'mute', coalesce(m.mute, false),
    'new', case when m.uid is null then 0 else (select count(*) from (select 1 from soc_comments c where c.k = 'j' and c.ref = 0 and c.id > m.seen and c.uid <> me and c.status = 'ok' and not c.hidden
      and not _lm_blocked(me, c.uid) limit 100) x) end,
    'last', case when l.id is not null then json_build_object('by', split_part(_lm_name(l.uid), ' ', 1), 'body', left(l.body, 120), 'at', l.created, 'mine', l.uid = me) end);
end $$;

create or replace function public.lm_jobs_join(p_uid uuid, p_token text, p_on boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if p_on then insert into jobs_members(uid, seen) values (p_uid, coalesce((select max(id) from soc_comments where k = 'j'), 0)) on conflict do nothing;
  else delete from jobs_members where uid = p_uid; end if;
  return lm_jobs_group(p_uid, p_token);
end $$;
create or replace function public.lm_jobs_mute(p_uid uuid, p_token text, p_mute boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update jobs_members set mute = coalesce(p_mute, false) where uid = p_uid;
  return found;
end $$;

-- The last messages, oldest first; p_before: those above this one. re: what it answers. Mine that wait for Мухтасиб are seen by me alone.
create or replace function public.lm_jobs_talk(p_uid uuid, p_token text, p_before bigint default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; boss boolean := coalesce(_lm_is_admin(), false);
begin
  if not boss and not _lm_jobs_in(me) then return null; end if;
  return json_build_object('msgs', coalesce((select json_agg(_lm_soc_json(c, me, boss) || jsonb_build_object('re',
      (select jsonb_build_object('by', _lm_name(q.uid), 'body', left(q.body, 90)) from soc_comments q where q.id = c.parent and q.status = 'ok' and not q.hidden and (me is null or not _lm_blocked(me, q.uid)))) order by c.id)
    from (select * from soc_comments c where c.k = 'j' and c.ref = 0 and (p_before is null or c.id < p_before) and (not c.hidden or c.uid = me)
      and (c.status = 'ok' or (c.status = 'review' and c.uid = me)) and (me is null or not _lm_blocked(me, c.uid)) order by c.id desc limit 50) c), '[]'::json));
end $$;

-- {r: 'ok', id, status} | {r: 'auth' | 'out' | 'empty' | 'long' | 'often' | 'link' | 'phone' | 'muted'}
create or replace function public.lm_jobs_say(p_uid uuid, p_token text, p_body text, p_re bigint default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare b text := trim(coalesce(p_body, '')); own boolean; q soc_comments; c soc_comments;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('r', 'auth'); end if;
  if not _lm_jobs_in(p_uid) then return json_build_object('r', 'out'); end if;
  if length(b) < 1 then return json_build_object('r', 'empty'); end if;
  if length(b) > 1000 then return json_build_object('r', 'long'); end if;
  if _lm_is_muted(p_uid) then return json_build_object('r', 'muted'); end if;
  own := _lm_uid_owner(p_uid);
  if not own and (_lm_has_link(b) or _lm_has_site(b)) then return json_build_object('r', 'link'); end if;
  if not own and _lm_has_phone(b) then return json_build_object('r', 'phone'); end if;
  if not own and (select count(*) from soc_comments where uid = p_uid and created > now() - interval '1 hour') >= 40 then return json_build_object('r', 'often'); end if;
  if p_re is not null then select * into q from soc_comments where id = p_re and k = 'j' and status = 'ok' and not hidden and not _lm_blocked(p_uid, uid); end if;
  insert into soc_comments(k, ref, uid, parent, to_uid, body, status, mh_at) values ('j', 0, p_uid, q.id, q.uid, b, case when own then 'ok' else 'review' end, case when own then now() end) returning * into c;
  if c.status = 'ok' then perform _lm_soc_tell(c); end if;
  return json_build_object('r', 'ok', 'id', c.id, 'status', c.status);
end $$;
create or replace function public.lm_jobs_seen(p_uid uuid, p_token text, p_last bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_last is null or not _lm_ok(p_uid, p_token) then return false; end if;
  update jobs_members set seen = least(p_last, coalesce((select max(id) from soc_comments where k = 'j'), 0)) where uid = p_uid and seen < p_last;
  return true;
end $$;

revoke all on function public._lm_jobs_in(uuid), public._lm_has_phone(text), public._lm_has_site(text), public._lm_soc_sees(text, bigint, uuid, text), public._lm_soc_tell(public.soc_comments) from public, anon, authenticated;
revoke all on function public.lm_jobs_group(uuid, text), public.lm_jobs_join(uuid, text, boolean), public.lm_jobs_mute(uuid, text, boolean), public.lm_jobs_talk(uuid, text, bigint),
  public.lm_jobs_say(uuid, text, text, bigint), public.lm_jobs_seen(uuid, text, bigint), public.lm_admin_soc() from public, anon, authenticated;
grant execute on function public.lm_jobs_group(uuid, text), public.lm_jobs_join(uuid, text, boolean), public.lm_jobs_mute(uuid, text, boolean), public.lm_jobs_talk(uuid, text, bigint),
  public.lm_jobs_say(uuid, text, text, bigint), public.lm_jobs_seen(uuid, text, bigint) to anon, authenticated;
grant execute on function public.lm_admin_soc() to authenticated;
select 'jobs-group ready' as status, (select count(*) from public.jobs_members) as members;
