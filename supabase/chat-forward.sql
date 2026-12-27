-- Living Muslim: forwarding messages between circles and personal chats, as in WhatsApp (27.12.2026).
-- Run after chat-long-voice-pins.sql, video-storage.sql, post-social.sql and stories-public.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. It only adds: until it is run, the app does not show «Переслать».
--
-- The copy is made inside the database, so a photo or a voice message is not uploaded again. The author is never told to the app:
-- people see «Переслано» and nothing else. chat_msgs.src remembers the author only for the sisters' switches below.

alter table public.chat_msgs add column if not exists fwd int not null default 0;  -- how many times it was passed on in a row
alter table public.chat_msgs add column if not exists src uuid;                    -- who wrote it first
-- A sister may ask that what she wrote is not passed on to brothers. Off by default.
alter table public.users add column if not exists fwd_hide_media boolean not null default false; -- photos, videos, files
alter table public.users add column if not exists fwd_hide_voice boolean not null default false;
alter table public.users add column if not exists fwd_hide_text boolean not null default false;  -- words, places on the map
create index if not exists chat_files_path on public.chat_files (path) where path is not null;

create or replace function public._lm_msg_json(m public.chat_msgs) returns json
language sql stable as $$
  select json_build_object('id', m.id, 'uid', m.uid, 'kind', m.kind,
    'body', case when m.deleted then '' else m.body end, 'ref', m.ref, 'sec', m.sec, 'bars', m.bars,
    'reacts', m.reacts, 'deleted', m.deleted, 'at', m.created, 'fwd', m.fwd,
    'voice', (m.kind = 'voice' and not m.deleted and exists (select 1 from public.chat_voice v where v.id = m.id)),
    'file', case when m.deleted or m.kind not in ('photo', 'file') then null
      else (coalesce(m.file, '{}'::jsonb) || jsonb_build_object('ok', exists (select 1 from public.chat_files f where f.id = m.id)))::json end);
$$;
revoke all on function public._lm_msg_json(public.chat_msgs) from public, anon;

-- One video in the storage may now belong to several messages: it goes when the last of them goes.
create or replace function public._lm_media_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.path is null then return null; end if;
  perform 1 from media where path = old.path for update;
  if tg_table_name = 'chat_files' and exists (select 1 from chat_files where path = old.path) then return null; end if;
  update media set state = 'dead' where path = old.path;
  return null;
end $$;
revoke all on function public._lm_media_gone() from public, anon, authenticated;

-- What was forwarded does not eat up the «20 messages a minute» of what I write myself.
do $do$
declare f record; d text;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lm_chat_send', 'lm_chat_voice_send', 'lm_chat_file_send', 'lm_chat_video') loop
    d := pg_get_functiondef(f.oid);
    if position('from chat_msgs where uid = p_uid and created >' in d) > 0 then
      execute replace(d, 'from chat_msgs where uid = p_uid and created >', 'from chat_msgs where uid = p_uid and fwd = 0 and created >');
    end if;
  end loop;
end $do$;

-- Is there anyone but me in this chat who is not known to be a sister?
create or replace function public._lm_fwd_bro(p_uid uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members mb join users u on u.uid = mb.uid where mb.code = p_code and mb.uid <> p_uid and u.gender is distinct from 'f');
$$;
revoke all on function public._lm_fwd_bro(uuid, text) from public, anon, authenticated;

-- p_ids: up to 30 messages of my chats, p_codes: up to 5 chats of mine, p_words: my own words after them.
-- {"done": [codes], "bad": {code: why}} or {"error": why}. A chat gets all of the messages or none.
create or replace function public.lm_chat_forward(p_uid uuid, p_token text, p_ids jsonb, p_codes jsonb, p_words text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  ids bigint[]; cs text[]; c text; i bigint; s chat_msgs; m chat_msgs; r jsonb; a uuid; hid users; bro boolean; open_ boolean; top bigint;
  done text[] := '{}'; bad jsonb := '{}'; w text := left(btrim(coalesce(p_words, '')), 1000); vol bigint; vday bigint; voi bigint;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('error', 'auth'); end if;
  if jsonb_typeof(p_ids) is distinct from 'array' or jsonb_typeof(p_codes) is distinct from 'array' then return json_build_object('error', 'empty'); end if;
  select array_agg(distinct x::bigint order by x::bigint) into ids from jsonb_array_elements_text(p_ids) x where x ~ '^[0-9]{1,18}$';
  select array_agg(distinct x) into cs from jsonb_array_elements_text(p_codes) x;
  if ids is null or cs is null then return json_build_object('error', 'empty'); end if;
  if cardinality(ids) > 30 or cardinality(cs) > 5 then return json_build_object('error', 'much'); end if;
  if (select count(*) from chat_msgs where id = any(ids) and not deleted and _lm_member(p_uid, code)
      and not exists (select 1 from blocks b where b.uid = p_uid and b.other = chat_msgs.uid)) < cardinality(ids) then return json_build_object('error', 'gone'); end if;
  if exists (select 1 from chat_msgs where id = any(ids) and (kind = 'event' or (ref ->> 't' = 'loc' and ref ? 'lv'))) then return json_build_object('error', 'kind'); end if;
  if cardinality(cs) > 1 and exists (select 1 from chat_msgs where id = any(ids) and fwd >= 5) then return json_build_object('error', 'many'); end if;
  if exists (select 1 from chat_msgs x where x.id = any(ids) and ((x.kind = 'voice' and not exists (select 1 from chat_voice v where v.id = x.id))
      or (x.kind in ('photo', 'file') and not exists (select 1 from chat_files f where f.id = x.id)))) then return json_build_object('error', 'old'); end if;
  if (select count(*) from chat_msgs where uid = p_uid and fwd > 0 and created > now() - interval '1 minute') + cardinality(ids) * cardinality(cs) > 150
    or (select count(*) from chat_msgs where uid = p_uid and fwd > 0 and created > now() - interval '1 day') > 1000 then return json_build_object('error', 'slow'); end if;
  -- the same daily sizes as for sending
  select coalesce(sum(length(data)), 0) into vol from chat_files where id = any(ids);
  select coalesce(sum(length(data)), 0) into voi from chat_voice where id = any(ids);
  if (vol + voi) * cardinality(cs) > 25000000 then return json_build_object('error', 'big'); end if;
  if vol > 0 then
    select coalesce(sum(length(f.data)), 0) into vday from chat_files f join chat_msgs x on x.id = f.id where x.uid = p_uid and f.created > now() - interval '1 day';
    if vday + vol * cardinality(cs) > 50000000 then return json_build_object('error', 'day'); end if;
  end if;
  if voi > 0 then
    select coalesce(sum(length(v.data)), 0) into vday from chat_voice v join chat_msgs x on x.id = v.id where x.uid = p_uid and x.created > now() - interval '1 day';
    if vday + voi * cardinality(cs) > 60000000 then return json_build_object('error', 'day'); end if;
  end if;

  foreach c in array cs loop
    begin
      if not coalesce(_lm_member(p_uid, c), false) then raise exception 'auth'; end if;
      bro := _lm_fwd_bro(p_uid, c);
      foreach i in array ids loop
        select * into s from chat_msgs where id = i;
        a := coalesce(s.src, s.uid);
        open_ := false; r := null;
        if s.ref ->> 't' in ('blog', 'upost', 'story') then
          -- what was shown only to a circle does not leave it as a card either
          open_ := case s.ref ->> 't' when 'blog' then true
            when 'story' then s.ref ->> 'u' ~ '^[0-9]{1,15}$' and exists (select 1 from stories where id = (s.ref ->> 'u')::bigint and pub is not null and not pub_hidden)
            else s.ref ->> 'u' ~ '^[up][0-9]{1,15}$' and _lm_soc_pub(left(s.ref ->> 'u', 1), substr(s.ref ->> 'u', 2)::bigint) end;
          if not coalesce(open_, false) then raise exception 'closed'; end if;
          r := s.ref - 'r' - 'tr';
        elsif s.ref ->> 't' = 'loc' then r := jsonb_build_object('t', 'loc', 'la', s.ref -> 'la', 'lo', s.ref -> 'lo') || jsonb_strip_nulls(jsonb_build_object('a', s.ref -> 'a', 'm', s.ref -> 'm', 'mk', s.ref -> 'mk'));
        elsif s.ref ? 'tl' then r := jsonb_strip_nulls(jsonb_build_object('tl', s.ref -> 'tl', 'tt', s.ref -> 'tt')); -- «переведено с…»
        end if;
        if bro and not open_ and s.kind <> 'ai' then
          select * into hid from users where uid = a;
          if hid.gender = 'f' and ((s.kind in ('photo', 'file') and hid.fwd_hide_media) or (s.kind = 'voice' and hid.fwd_hide_voice)
            or (s.kind <> 'voice' and s.body <> '' and hid.fwd_hide_text)) then
            raise exception '%', case when a = p_uid then 'sister_me' else 'sister' end;
          end if;
        end if;
        if s.kind = 'voice' and not (select chat_voice from circles where code = c) then raise exception 'voice_off'; end if;
        insert into chat_msgs(code, uid, kind, body, ref, sec, bars, file, fwd, src, created)
        values (c, p_uid, case when s.kind = 'ai' then 'text' else s.kind end, s.body, r, s.sec, s.bars, s.file, s.fwd + 1, a, clock_timestamp()) returning * into m;
        if s.kind = 'voice' then insert into chat_voice(id, mime, data) select m.id, mime, data from chat_voice where id = i;
        elsif s.kind in ('photo', 'file') then
          perform 1 from media where path = (select path from chat_files where id = i) for update;
          insert into chat_files(id, mime, data, path) select m.id, mime, data, path from chat_files where id = i;
        end if;
        top := m.id;
      end loop;
      if w <> '' then insert into chat_msgs(code, uid, kind, body, created) values (c, p_uid, 'text', w, clock_timestamp()) returning id into top; end if;
      insert into chat_seen(code, uid, last_id) values (c, p_uid, top) on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
      done := done || c;
    exception when raise_exception then
      bad := bad || jsonb_build_object(c, sqlerrm);
    end;
  end loop;
  return json_build_object('done', to_json(done), 'bad', bad);
end $$;

-- The sisters' switches. p null: only read. Null for a wrong token.
create or replace function public.lm_fwd_hide(p_uid uuid, p_token text, p jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) then return null; end if;
  if jsonb_typeof(p) = 'object' then
    update users set fwd_hide_media = coalesce((p ->> 'media')::boolean, fwd_hide_media),
      fwd_hide_voice = coalesce((p ->> 'voice')::boolean, fwd_hide_voice),
      fwd_hide_text = coalesce((p ->> 'text')::boolean, fwd_hide_text) where uid = p_uid;
  end if;
  return (select json_build_object('sister', gender = 'f', 'media', fwd_hide_media, 'voice', fwd_hide_voice, 'text', fwd_hide_text) from users where uid = p_uid);
end $$;

revoke all on function public.lm_chat_forward(uuid, text, jsonb, jsonb, text), public.lm_fwd_hide(uuid, text, jsonb) from public;
grant execute on function public.lm_chat_forward(uuid, text, jsonb, jsonb, text), public.lm_fwd_hide(uuid, text, jsonb) to anon, authenticated;

select 'chat forward ready' as status;
