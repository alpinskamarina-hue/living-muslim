-- Living Muslim: a person corrects their own message in a circle or a private chat (31.12.2026, Ильгиз).
-- Run after chat-forward.sql, chat-mentions.sql, open-circles.sql and dm-free.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. It only adds: until it is run, the app does not show «Изменить».
-- If chat.sql, chat-files.sql or chat-forward.sql is run again, run this after it: they hold an older _lm_msg_json.
--
-- One's own words within 24 hours: a text, or the words under a photo, a video or a file. Everyone sees «изменено» on it.
-- Nobody is notified again. A forwarded message, a voice message and a card are not changed.

alter table public.chat_msgs add column if not exists edited timestamptz;

-- chat-forward.sql + 'ed'
create or replace function public._lm_msg_json(m public.chat_msgs) returns json
language sql stable as $$
  select json_build_object('id', m.id, 'uid', m.uid, 'kind', m.kind,
    'body', case when m.deleted then '' else m.body end, 'ref', m.ref, 'sec', m.sec, 'bars', m.bars,
    'reacts', m.reacts, 'deleted', m.deleted, 'at', m.created, 'fwd', m.fwd, 'ed', m.edited,
    'voice', (m.kind = 'voice' and not m.deleted and exists (select 1 from public.chat_voice v where v.id = m.id)),
    'file', case when m.deleted or m.kind not in ('photo', 'file') then null
      else (coalesce(m.file, '{}'::jsonb) || jsonb_build_object('ok', exists (select 1 from public.chat_files f where f.id = m.id)))::json end);
$$;
revoke all on function public._lm_msg_json(public.chat_msgs) from public, anon;

-- The rules for a new message hold for a corrected one: no links before the first answer, nothing to someone who blocked me.
drop trigger if exists lm_dm_guard_edit on public.chat_msgs;
create trigger lm_dm_guard_edit before update of body on public.chat_msgs for each row
  when (new.edited is distinct from old.edited) execute function public._lm_dm_guard();
drop trigger if exists lm_open_guard_edit on public.chat_msgs;
create trigger lm_open_guard_edit before update of body on public.chat_msgs for each row
  when (new.edited is distinct from old.edited) execute function public._lm_open_guard();
-- «@ник» written or corrected afterwards is marked for that person (lm_chat_edit takes the old marks away first).
drop trigger if exists chat_men_edit on public.chat_msgs;
create trigger chat_men_edit after update of body on public.chat_msgs for each row
  when (new.edited is distinct from old.edited and position('@' in new.body) > 0) execute function public._lm_men_add();

-- p_mn: the people without a nick called in the new words (ref.mn). The message as it is now, or {"error": why}.
create or replace function public.lm_chat_edit(p_uid uuid, p_token text, p_id bigint, p_body text, p_mn jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m chat_msgs; b text := btrim(coalesce(p_body, '')); r jsonb;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('error', 'auth'); end if;
  select * into m from chat_msgs where id = p_id for update;
  if m.id is null or m.deleted then return json_build_object('error', 'gone'); end if;
  if m.uid <> p_uid or not _lm_member(p_uid, m.code) then return json_build_object('error', 'auth'); end if;
  if m.kind not in ('text', 'photo', 'file') or m.fwd > 0 or coalesce(m.ref ->> 't', '') not in ('', 'dua', 'st') then return json_build_object('error', 'kind'); end if;
  if m.created < now() - interval '24 hours' then return json_build_object('error', 'late'); end if;
  b := btrim(left(b, case when m.kind = 'text' then 2000 else 1000 end));
  if b = '' and m.kind = 'text' then return json_build_object('error', 'empty'); end if;
  if b = m.body then return _lm_msg_json(m); end if;
  if (select count(*) from chat_msgs where uid = p_uid and edited > now() - interval '1 minute') >= 20 then return json_build_object('error', 'slow'); end if;
  r := coalesce(m.ref, '{}'::jsonb) - 'mn';
  if jsonb_typeof(p_mn) = 'array' and length(p_mn::text) <= 120 then r := r || jsonb_build_object('mn', p_mn); end if;
  delete from chat_men where id = p_id;
  update chat_msgs set body = b, ref = nullif(r, '{}'::jsonb), edited = clock_timestamp() where id = p_id returning * into m;
  return _lm_msg_json(m);
end $$;
revoke all on function public.lm_chat_edit(uuid, text, bigint, text, jsonb) from public;
grant execute on function public.lm_chat_edit(uuid, text, bigint, text, jsonb) to anon, authenticated;

select 'chat edit ready' as status;
