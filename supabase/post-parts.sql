-- Living Muslim: big attachments of posts go up and come down in parts (25.12.2026). Run after post-social.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. It only adds; files sent before stay as they are.
-- Why: one request of 5 MB takes the database longer than the 3 seconds it allows, and a video never got through.

create table if not exists public.user_post_parts (
  file_id bigint not null references public.user_post_files(id) on delete cascade,
  n int not null check (n between 0 and 15),
  data bytea not null,
  primary key (file_id, n)
);
alter table public.user_post_parts alter column data set storage external; -- videos do not compress: no time lost on trying
alter table public.user_post_parts enable row level security;
revoke all on public.user_post_parts from anon, authenticated;

-- A new file of p_size bytes that will come in parts of 393216 bytes (the last one is shorter). {r: 'ok', id} or {r: 'auth' | 'often' | 'file' | 'size'}
create or replace function public.lm_upost_file_open(p_uid uuid, p_token text, p_meta jsonb, p_size int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare k text := p_meta ->> 'kind'; mt text := lower(coalesce(p_meta ->> 'mime', '')); mx int; i bigint; th text := p_meta ->> 'thumb'; m jsonb;
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('r', 'auth'); end if;
  delete from user_post_files where uid = p_uid and post_id is null and created < now() - interval '1 day';
  if (select count(*) from user_post_files where uid = p_uid and created > now() - interval '1 day') >= 60 then return json_build_object('r', 'often'); end if;
  mx := case k when 'photo' then 900000 when 'video' then 5242880 when 'voice' then 2000000 when 'doc' then 5242880 end;
  if mx is null or not (case k when 'photo' then mt ~ '^image/(jpeg|png|webp)$' when 'video' then mt ~ '^video/(mp4|webm|quicktime)$' when 'voice' then mt ~ '^audio/(webm|ogg|mp4|mpeg|aac|wav)'
      else mt in ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') end) then return json_build_object('r', 'file'); end if;
  if p_size is null or p_size > mx or p_size < 100 then return json_build_object('r', 'size'); end if;
  m := jsonb_strip_nulls(jsonb_build_object(
    'parts', ceil(p_size / 393216.0)::int,
    'sec', case when jsonb_typeof(p_meta -> 'sec') = 'number' then least(greatest(round((p_meta ->> 'sec')::numeric), 1), 181) end,
    'w', case when jsonb_typeof(p_meta -> 'w') = 'number' then least(greatest(round((p_meta ->> 'w')::numeric), 1), 9999) end,
    'h', case when jsonb_typeof(p_meta -> 'h') = 'number' then least(greatest(round((p_meta ->> 'h')::numeric), 1), 9999) end,
    'bars', case when k = 'voice' and jsonb_typeof(p_meta -> 'bars') = 'array' and length(p_meta ->> 'bars') < 400 then p_meta -> 'bars' end,
    'thumb', case when length(th) < 20000 and th ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then th end));
  insert into user_post_files(uid, kind, mime, name, size, meta, data)
  values (p_uid, k, mt, left(regexp_replace(coalesce(p_meta ->> 'name', ''), '[\x00-\x1f/\\<>]', '', 'g'), 120), p_size, m, ''::bytea) returning id into i;
  return json_build_object('r', 'ok', 'id', i);
end $$;

-- One part, only before the post is published. The same part again changes nothing (the phone repeats what got no answer).
create or replace function public.lm_upost_file_add(p_uid uuid, p_token text, p_id bigint, p_n int, p_b64 text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare f record; d bytea; cnt int;
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('r', 'auth'); end if;
  select kind, mime, size, (meta ->> 'parts')::int parts into f from user_post_files where id = p_id and uid = p_uid and post_id is null;
  if f.parts is null or p_n is null or p_n < 0 or p_n >= f.parts then return json_build_object('r', 'file'); end if;
  if length(coalesce(p_b64, '')) > 600000 then return json_build_object('r', 'size'); end if;
  d := decode(p_b64, 'base64');
  if length(d) <> least(393216, f.size - p_n * 393216) then return json_build_object('r', 'size'); end if;
  -- a document must be what it says it is
  if f.kind = 'doc' and p_n = 0 and not (case f.mime when 'application/pdf' then position('%PDF'::bytea in substring(d from 1 for 1024)) > 0 when 'application/msword' then substring(d from 1 for 4) = '\xd0cf11e0'::bytea
      else substring(d from 1 for 2) = 'PK'::bytea end) then return json_build_object('r', 'file'); end if;
  insert into user_post_parts(file_id, n, data) values (p_id, p_n, d) on conflict (file_id, n) do nothing;
  return json_build_object('r', 'ok');
end $$;

-- As in post-social.sql; a file in parts answers {mime, name, parts} and the parts come one by one.
create or replace function public.lm_upost_file(p_uid uuid, p_token text, p_id bigint, p_gender text) returns json
language plpgsql stable security definer set search_path = public as $$
declare f user_post_files; me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  select * into f from user_post_files where id = p_id;
  if f.id is null or f.post_id is null or not (_lm_soc_sees('u', f.post_id, me, _lm_gender(p_uid, p_token, p_gender)) or _lm_is_admin()) then return null; end if;
  if f.meta ? 'parts' then return json_build_object('mime', f.mime, 'name', f.name, 'parts', (f.meta ->> 'parts')::int); end if;
  return json_build_object('mime', f.mime, 'name', f.name, 'b64', translate(encode(f.data, 'base64'), E'\n', ''));
end $$;
create or replace function public.lm_upost_file_part(p_uid uuid, p_token text, p_id bigint, p_gender text, p_n int) returns text
language plpgsql stable security definer set search_path = public as $$
declare pid bigint; me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
begin
  select post_id into pid from user_post_files where id = p_id;
  if pid is null or not (_lm_soc_sees('u', pid, me, _lm_gender(p_uid, p_token, p_gender)) or _lm_is_admin()) then return null; end if;
  return (select translate(encode(data, 'base64'), E'\n', '') from user_post_parts where file_id = p_id and n = p_n);
end $$;

-- The same for Мухтасиб (server only, by the push secret).
create or replace function public.lm_soc_file(p_secret text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select case when meta ? 'parts' then jsonb_build_object('mime', mime, 'name', name, 'parts', meta -> 'parts')
    else jsonb_build_object('mime', mime, 'name', name, 'b64', translate(encode(data, 'base64'), E'\n', '')) end from user_post_files where id = p_id);
end $$;
create or replace function public.lm_soc_file_part(p_secret text, p_id bigint, p_n int) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select translate(encode(data, 'base64'), E'\n', '') from user_post_parts where file_id = p_id and n = p_n);
end $$;

revoke all on function public.lm_upost_file_open(uuid, text, jsonb, int), public.lm_upost_file_add(uuid, text, bigint, int, text), public.lm_upost_file(uuid, text, bigint, text),
  public.lm_upost_file_part(uuid, text, bigint, text, int), public.lm_soc_file(text, bigint), public.lm_soc_file_part(text, bigint, int) from public;
grant execute on function public.lm_upost_file_open(uuid, text, jsonb, int), public.lm_upost_file_add(uuid, text, bigint, int, text), public.lm_upost_file(uuid, text, bigint, text),
  public.lm_upost_file_part(uuid, text, bigint, text, int), public.lm_soc_file(text, bigint), public.lm_soc_file_part(text, bigint, int) to anon, authenticated;

select 'post parts ready' as status;
