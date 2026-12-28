-- Living Muslim: videos of posts, stories and chats live in file storage, not in the database (25.12.2026).
-- Run after post-parts.sql, stories-video.sql and chat-files.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. It only adds: videos sent before stay where they are and open as before.
-- Why: the database gives a request 3 seconds, so a video sent through it broke off, and it had to come down whole before playing.
--
-- How it is kept private. The bucket is closed. The app has its own identity (uid + token), which the storage does not know, so:
--   1. lm_media_open checks the person and gives a random name (122 bits); the storage takes one file under that name, once.
--   2. The name is told only to those who may see the post, story or chat (lm_upost_file, lm_story_photo, lm_chat_file).
--   3. Who knows the name can get a link for a few hours. Lists of files, reading without a link and replacing a file are closed.
--   4. When the post, story or message goes, the file is marked dead: no new links, and api/push-tick.js removes it within minutes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 5242880, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.media (
  path text primary key,
  uid uuid not null,
  mime text not null,
  size int not null,
  state text not null default 'open' check (state in ('open', 'used', 'dead')), -- open: waiting for its post; dead: to be removed
  created timestamptz not null default now()
);
create index if not exists media_uid on public.media (uid, created);
create index if not exists media_state on public.media (state, created) where state <> 'used';
alter table public.media enable row level security;
revoke all on public.media from anon, authenticated;

alter table public.story_photos add column if not exists path text;
alter table public.user_post_files add column if not exists path text;
alter table public.chat_files add column if not exists path text;

-- ---------- who may do what in the bucket ----------
create or replace function public._lm_media_may(p_path text, p_do text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from media m where m.path = p_path and case p_do
    when 'up' then m.state = 'open' and m.created > now() - interval '1 day'
    when 'see' then (m.state = 'used' and o.op = 'object.sign') or (m.state = 'dead' and o.op in ('object.delete', 'object.delete_many'))
    when 'del' then m.state = 'dead'
    else false end)
  from (select regexp_replace(coalesce(current_setting('storage.operation', true), ''), '^storage\.', '') op) o;
$$;
revoke all on function public._lm_media_may(text, text) from public;
grant execute on function public._lm_media_may(text, text) to anon, authenticated;

drop policy if exists "lm media up" on storage.objects;
create policy "lm media up" on storage.objects for insert to anon, authenticated with check (bucket_id = 'media' and public._lm_media_may(name, 'up'));
drop policy if exists "lm media see" on storage.objects;
create policy "lm media see" on storage.objects for select to anon, authenticated using (bucket_id = 'media' and public._lm_media_may(name, 'see'));
drop policy if exists "lm media del" on storage.objects;
create policy "lm media del" on storage.objects for delete to anon, authenticated using (bucket_id = 'media' and public._lm_media_may(name, 'del'));

-- ---------- sending ----------
-- A place for one video. {r: 'ok', path} or {r: 'auth' | 'file' | 'size' | 'often'}
create or replace function public.lm_media_open(p_uid uuid, p_token text, p_mime text, p_size int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p text;
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('r', 'auth'); end if;
  if coalesce(p_mime, '') !~ '^video/(mp4|webm|quicktime)$' then return json_build_object('r', 'file'); end if;
  if p_size is null or p_size < 1000 or p_size > 5242880 then return json_build_object('r', 'size'); end if;
  if (select count(*) >= 60 or coalesce(sum(size), 0) + p_size > 150000000 from media where uid = p_uid and created > now() - interval '1 day') then return json_build_object('r', 'often'); end if;
  p := replace(gen_random_uuid()::text, '-', '') || case p_mime when 'video/mp4' then '.mp4' when 'video/webm' then '.webm' else '.mov' end;
  insert into media(path, uid, mime, size) values (p, p_uid, p_mime, p_size);
  return json_build_object('r', 'ok', 'path', p);
end $$;

-- I changed my mind before publishing: the file goes.
create or replace function public.lm_media_drop(p_uid uuid, p_token text, p_path text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return false; end if;
  update media set state = 'dead' where path = p_path and uid = p_uid and state = 'open';
  return found;
end $$;

-- My uploaded video becomes part of something, once. Null when it is not mine, already used, or has not arrived whole.
create or replace function public._lm_media_take(p_uid uuid, p_path text) returns public.media
language plpgsql volatile security definer set search_path = public as $$
declare m media;
begin
  update media set state = 'used' where path = p_path and uid = p_uid and state = 'open'
    and exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p_path and (o.metadata ->> 'size')::bigint = media.size)
  returning * into m;
  return m;
end $$;
revoke all on function public._lm_media_take(uuid, text) from public, anon, authenticated;

-- A story (up to 30 seconds). As lm_story_add in stories-video.sql, the file is already in the storage.
create or replace function public.lm_story_video(p_uid uuid, p_token text, p_path text, p_body text, p_card jsonb, p_circles jsonb,
  p_w int default null, p_h int default null, p_thumb text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare cs text[]; s stories; f media;
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('error', 'auth'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c where exists (select 1 from members where code = c and uid = p_uid);
  if cardinality(cs) = 0 then return json_build_object('error', 'circles'); end if;
  if (select count(*) from stories where uid = p_uid and created > now() - interval '24 hours') >= 10 then return json_build_object('error', 'day'); end if;
  if length(coalesce(p_thumb, '')) > 30000 or coalesce(p_thumb, '') !~ '^data:image/(jpeg|png|webp);base64,' then p_thumb := null; end if;
  f := _lm_media_take(p_uid, p_path);
  if f.path is null then return json_build_object('error', 'file'); end if;
  insert into stories(uid, kind, body, card, circles, w, h, thumb)
  values (p_uid, 'video', left(trim(coalesce(p_body, '')), 500),
    jsonb_build_object('sec', least(30, greatest(1, case when coalesce(p_card ->> 'sec', '') ~ '^[0-9]{1,3}$' then (p_card ->> 'sec')::int else 0 end))), cs,
    case when p_w between 1 and 20000 then p_w end, case when p_h between 1 and 20000 then p_h end, p_thumb)
  returning * into s;
  insert into story_photos(id, mime, data, path) values (s.id, f.mime, ''::bytea, f.path);
  return json_build_object('id', s.id, 'in', s.circles);
end $$;

-- An attachment of a post: {r: 'ok', id} for lm_upost_new, or {r: 'auth' | 'often' | 'file'}
create or replace function public.lm_upost_video(p_uid uuid, p_token text, p_path text, p_meta jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare f media; i bigint; th text := p_meta ->> 'thumb';
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('r', 'auth'); end if;
  delete from user_post_files where uid = p_uid and post_id is null and created < now() - interval '1 day';
  if (select count(*) from user_post_files where uid = p_uid and created > now() - interval '1 day') >= 60 then return json_build_object('r', 'often'); end if;
  f := _lm_media_take(p_uid, p_path);
  if f.path is null then return json_build_object('r', 'file'); end if;
  insert into user_post_files(uid, kind, mime, name, size, meta, data, path)
  values (p_uid, 'video', f.mime, left(regexp_replace(coalesce(p_meta ->> 'name', ''), '[\x00-\x1f/\\<>]', '', 'g'), 120), f.size, jsonb_strip_nulls(jsonb_build_object(
    'sec', case when jsonb_typeof(p_meta -> 'sec') = 'number' then least(greatest(round((p_meta ->> 'sec')::numeric), 1), 181) end,
    'w', case when jsonb_typeof(p_meta -> 'w') = 'number' then least(greatest(round((p_meta ->> 'w')::numeric), 1), 9999) end,
    'h', case when jsonb_typeof(p_meta -> 'h') = 'number' then least(greatest(round((p_meta ->> 'h')::numeric), 1), 9999) end,
    'thumb', case when length(th) < 20000 and th ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then th end)), ''::bytea, f.path) returning id into i;
  return json_build_object('r', 'ok', 'id', i);
end $$;

-- A message in a circle or a personal chat. As lm_chat_file_send in chat-files.sql.
create or replace function public.lm_chat_video(p_uid uuid, p_token text, p_code text, p_path text, p_meta jsonb, p_body text default '', p_ref jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m chat_msgs; f media; nm text := left(regexp_replace(coalesce(p_meta ->> 'name', ''), '[\x00-\x1f/\\<>]', '', 'g'), 120);
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) or not coalesce(_lm_member(p_uid, p_code), false) then return json_build_object('error', 'auth'); end if;
  if (select count(*) from chat_msgs where uid = p_uid and created > now() - interval '1 minute') >= 20 then return json_build_object('error', 'slow'); end if;
  if length(coalesce(p_meta ->> 'thumb', '')) > 30000 or coalesce(p_meta ->> 'thumb', '') !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then p_meta := p_meta - 'thumb'; end if;
  if p_ref is not null and length(p_ref::text) > 300 then p_ref := null; end if;
  f := _lm_media_take(p_uid, p_path);
  if f.path is null then return json_build_object('error', 'file'); end if;
  insert into chat_msgs(code, uid, kind, body, ref, file)
  values (p_code, p_uid, 'file', left(trim(coalesce(p_body, '')), 1000), p_ref,
    jsonb_strip_nulls(jsonb_build_object('name', case when nm ~* '\.(mp4|m4v|mov|webm)$' then nm else 'video.mp4' end, 'size', f.size, 'mime', f.mime, 'thumb', p_meta ->> 'thumb',
      'w', case when (p_meta ->> 'w') ~ '^\d{1,5}$' then (p_meta ->> 'w')::int end, 'h', case when (p_meta ->> 'h') ~ '^\d{1,5}$' then (p_meta ->> 'h')::int end)))
  returning * into m;
  insert into chat_files(id, mime, data, path) values (m.id, f.mime, ''::bytea, f.path);
  insert into chat_seen(code, uid, last_id) values (p_code, p_uid, m.id)
  on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
  return _lm_msg_json(m);
end $$;

-- ---------- opening: the same checks as before; a video in the storage answers {mime, path} instead of its bytes ----------
create or replace function public.lm_story_photo(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id and created > now() - interval '24 hours';
  if s.id is null or not _lm_ok(p_uid, p_token) then return null; end if;
  if s.uid <> p_uid and cardinality(_lm_story_in(p_uid, s)) = 0 then return null; end if;
  return (select case when path is not null then json_build_object('mime', mime, 'path', path)
    else json_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) end from story_photos where id = p_id);
end $$;

create or replace function public.lm_chat_file(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  select code into c from chat_msgs where id = p_id and not deleted;
  if c is null or not _lm_ok(p_uid, p_token) or not _lm_member(p_uid, c) then return null; end if;
  return (select case when path is not null then json_build_object('mime', mime, 'path', path)
    else json_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) end from chat_files where id = p_id);
end $$;

create or replace function public.lm_upost_file(p_uid uuid, p_token text, p_id bigint, p_gender text) returns json
language plpgsql stable security definer set search_path = public as $$
declare f user_post_files; me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  select * into f from user_post_files where id = p_id;
  if f.id is null or f.post_id is null or not (_lm_soc_sees('u', f.post_id, me, _lm_gender(p_uid, p_token, p_gender)) or _lm_is_admin()) then return null; end if;
  if f.path is not null then return json_build_object('mime', f.mime, 'name', f.name, 'path', f.path); end if;
  if f.meta ? 'parts' then return json_build_object('mime', f.mime, 'name', f.name, 'parts', (f.meta ->> 'parts')::int); end if;
  return json_build_object('mime', f.mime, 'name', f.name, 'b64', translate(encode(f.data, 'base64'), E'\n', ''));
end $$;

create or replace function public.lm_soc_file(p_secret text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select case when path is not null then jsonb_build_object('mime', mime, 'name', name, 'path', path)
    when meta ? 'parts' then jsonb_build_object('mime', mime, 'name', name, 'parts', meta -> 'parts')
    else jsonb_build_object('mime', mime, 'name', name, 'b64', translate(encode(data, 'base64'), E'\n', '')) end from user_post_files where id = p_id);
end $$;

-- ---------- removing ----------
-- However the story, post or message goes (its author, the owner of the circle, the hourly cleanup, a deleted account), its file goes too.
create or replace function public._lm_media_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.path is not null then update media set state = 'dead' where path = old.path; end if;
  return null;
end $$;
revoke all on function public._lm_media_gone() from public, anon, authenticated;
drop trigger if exists lm_media_gone on public.story_photos;
create trigger lm_media_gone after delete on public.story_photos for each row execute function public._lm_media_gone();
drop trigger if exists lm_media_gone on public.user_post_files;
create trigger lm_media_gone after delete on public.user_post_files for each row execute function public._lm_media_gone();
drop trigger if exists lm_media_gone on public.chat_files;
create trigger lm_media_gone after delete on public.chat_files for each row execute function public._lm_media_gone();

-- For the server's minute round: what to remove from the storage (abandoned uploads after a day too)…
create or replace function public.lm_media_dead(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update media set state = 'dead' where state = 'open' and created < now() - interval '25 hours';
  delete from user_post_files where path is not null and post_id is null and created < now() - interval '1 day'; -- the post was never published
  -- what is no longer in the storage is forgotten; a day's grace keeps the daily limit honest
  delete from media m where state = 'dead' and created < now() - interval '1 day' and not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = m.path);
  return coalesce((select json_agg(x.path) from (select m.path from media m where m.state = 'dead' and exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = m.path) order by m.created limit 100) x), '[]'::json);
end $$;

revoke all on function public.lm_media_open(uuid, text, text, int), public.lm_media_drop(uuid, text, text), public.lm_story_video(uuid, text, text, text, jsonb, jsonb, int, int, text),
  public.lm_upost_video(uuid, text, text, jsonb), public.lm_chat_video(uuid, text, text, text, jsonb, text, jsonb), public.lm_media_dead(text) from public;
grant execute on function public.lm_media_open(uuid, text, text, int), public.lm_media_drop(uuid, text, text), public.lm_story_video(uuid, text, text, text, jsonb, jsonb, int, int, text),
  public.lm_upost_video(uuid, text, text, jsonb), public.lm_chat_video(uuid, text, text, text, jsonb, text, jsonb), public.lm_media_dead(text),
  public.lm_story_photo(uuid, text, bigint), public.lm_chat_file(uuid, text, bigint), public.lm_upost_file(uuid, text, bigint, text), public.lm_soc_file(text, bigint) to anon, authenticated;

select 'video storage ready' as status;
