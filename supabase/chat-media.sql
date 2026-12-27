-- Living Muslim: «Медиа, ссылки и файлы» of a personal chat, as in WhatsApp (27.12.2026).
-- Run after chat-forward.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. It only adds one reading function: until it is run, the app does not show «Медиа и файлы».

-- How many links there are in a text. The same rule as LINK_RE in src/chatMedia.ts: change both together.
create or replace function public._lm_links(p text) returns int
language sql immutable parallel safe as $$
  select case when position('.' in coalesce(p, '')) = 0 then 0 else (select count(*)::int from regexp_matches(p,
    '(^|[\s(<«"„:,])((?:https?://|www\.)[^\s<>"«»]+|[a-zа-яё0-9][a-zа-яё0-9-]*(?:\.[a-zа-яё0-9-]+)*\.(?:com|net|org|ru|рф|su|app|io|ai|tv|me|info|edu|gov|eu|de|nl|fr|uk|tr|bg|be|es|pl|ua|kz|uz|kg|tj|az|by|ge|ae|sa|eg|qa|kw|pk|ca|co|ly|online|site|shop|store|link|page|dev|blog|club|pro|biz)(?:[/?#][^\s<>"«»]*)?(?![a-zа-яё0-9@-]|\.[a-zа-яё0-9]))', 'gi')) end;
$$;
revoke all on function public._lm_links(text) from public, anon, authenticated;

-- p_kind: media (photos and videos), links, files. p_before: older than this message (0 = the newest). p_q: words to look for.
-- {"n": {media, links, files}, "rows": [messages, the newest first], "more": bool, "found": how many messages the words are in}
-- A photo older than 90 days stays in the list with its tiny preview, file.ok = false.
create or replace function public.lm_chat_media(p_uid uuid, p_token text, p_code text, p_kind text default 'media', p_before bigint default 0, p_q text default '') returns json
language plpgsql stable security definer set search_path = public as $$
declare
  lim constant int := 60; res json; q text := btrim(left(coalesce(p_q, ''), 60));
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not coalesce(_lm_ok(p_uid, p_token), false) or not coalesce(_lm_member(p_uid, p_code), false) then return null; end if;
  if q <> '' then q := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;
  with a as materialized (
    select m.id, m.body, m.file ->> 'name' nm, m.ref ->> 'h' h, m.ref ->> 'u' u,
      case when m.kind = 'photo' or (m.kind = 'file' and m.file ->> 'mime' like 'video/%') then 'media' when m.kind = 'file' then 'files' end k,
      case when m.kind in ('event', 'voice') then 0 when m.ref ->> 't' = 'blog' then 1 else _lm_links(m.body) end l
    from chat_msgs m
    where m.code = p_code and not m.deleted
      and not exists (select 1 from blocks b where b.uid = p_uid and b.other = m.uid)
  ), f as (
    select id from a
    where case when p_kind = 'links' then l > 0 else k = p_kind end
      and (q = '' or concat_ws(' ', body, nm, h, u) ilike q)
  ), pg as (
    select id from f where coalesce(p_before, 0) = 0 or id < p_before order by id desc limit lim + 1
  ), top as (
    select id from pg order by id desc limit lim
  )
  select json_build_object(
    'n', json_build_object('media', (select count(*) from a where k = 'media'), 'links', (select coalesce(sum(l), 0) from a), 'files', (select count(*) from a where k = 'files')),
    'rows', coalesce((select json_agg(_lm_msg_json(m) order by m.id desc) from top join chat_msgs m on m.id = top.id), '[]'::json),
    'more', (select count(*) from pg) > lim,
    'found', (select count(*) from f)) into res;
  return res;
end $$;
revoke all on function public.lm_chat_media(uuid, text, text, text, bigint, text) from public;
grant execute on function public.lm_chat_media(uuid, text, text, text, bigint, text) to anon, authenticated;

select 'chat media ready' as status;
