-- Living Muslim: «@ник» in the chats of circles, as in WhatsApp and Telegram (28.12.2026).
-- Run after chat.sql, chat-files.sql, nicks.sql, dm.sql and chat-forward.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Adds one table, a trigger on new messages and one function, and renews lm_chat_push: the same list as in dm.sql with the
-- message that calls the person in it. Nothing is deleted. If dm.sql or chat-files.sql is run again, run this after it.

create table if not exists public.chat_men (
  uid uuid not null references public.users(uid) on delete cascade,   -- who was called
  id bigint not null references public.chat_msgs(id) on delete cascade,
  code text not null,
  primary key (uid, id)
);
create index if not exists chat_men_id on public.chat_men (id);
alter table public.chat_men enable row level security;
revoke all on public.chat_men from anon, authenticated;

-- Who is called: members of this circle by nick; without a nick by name, and only with the beginning of the id in ref.mn.
create or replace function public._lm_men_add() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from dms where code = new.code) then return null; end if;
  insert into chat_men(uid, id, code)
  select u.uid, new.id, new.code from members m join users u on u.uid = m.uid
  where m.code = new.code and u.uid <> new.uid and not _lm_blocked(new.uid, u.uid) and (
    (coalesce(u.nick, '') <> '' and lower(u.nick) in (
      select rtrim(lower(x[2]), '._') from regexp_matches(new.body, '(^|[^[:alnum:]_.@])@([A-Za-z0-9_.]+)', 'g') x))
    or (coalesce(u.nick, '') = '' and btrim(u.name) <> '' and position('@' || btrim(u.name) in new.body) > 0
      and jsonb_typeof(new.ref -> 'mn') = 'array' and (new.ref -> 'mn') ? left(u.uid::text, 8)))
  limit 30
  on conflict do nothing;
  return null;
exception when others then return null; -- a message is never lost because of this
end $$;
revoke all on function public._lm_men_add() from public, anon, authenticated;
drop trigger if exists chat_men_add on public.chat_msgs;
create trigger chat_men_add after insert on public.chat_msgs for each row
  when (new.fwd = 0 and new.kind in ('text', 'photo', 'file') and position('@' in new.body) > 0)
  execute function public._lm_men_add();

-- Messages that call me and that I have not read: {code: [ids, oldest first]}. A trip's own chat (ref.tr) is not counted.
create or replace function public.lm_chat_men(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) then return null; end if;
  return coalesce((
    select json_object_agg(x.code, x.ids) from (
      select c.code, json_agg(c.id order by c.id) ids
      from chat_men c join members me on me.uid = c.uid and me.code = c.code join chat_msgs m on m.id = c.id
      where c.uid = p_uid and not m.deleted and not coalesce(m.ref ? 'tr', false)
        and m.created > now() - interval '30 days'
        and m.id > coalesce((select last_id from chat_seen s where s.code = c.code and s.uid = p_uid), 0)
        and not exists (select 1 from blocks b where b.uid = p_uid and b.other = m.uid)
      group by c.code
    ) x
  ), '{}'::json);
end $$;
revoke all on function public.lm_chat_men(uuid, text) from public;
grant execute on function public.lm_chat_men(uuid, text) to anon, authenticated;

-- dm.sql + 'men': the newest message among the new ones that calls this person.
create or replace function public.lm_chat_push(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  return coalesce((
    select json_agg(json_build_object('endpoint', s.endpoint, 'code', x.code, 'title', x.title, 'n', x.n, 'last', x.last_id,
      'from', x.from_name, 'body', x.body, 'kind', x.kind,
      'men', (select json_build_object('from', u.name, 'body', m.body) from chat_msgs m join users u on u.uid = m.uid where m.id = x.men_id)))
    from push_subs s
    join lateral (
      select me.code, me.title,
        count(m.id) n, max(m.id) last_id,
        max(m.id) filter (where exists (select 1 from chat_men c where c.uid = s.uid and c.id = m.id)) men_id,
        (array_agg(u.name order by m.id desc))[1] from_name,
        (array_agg(case when m.kind = 'file' then coalesce(m.file->>'name', '') else m.body end order by m.id desc))[1] body,
        (array_agg(m.kind order by m.id desc))[1] kind
      from members me
      join chat_msgs m on m.code = me.code and m.uid <> s.uid and not m.deleted
        and m.created > now() - interval '6 hours'
        and m.id > greatest(coalesce((select last_id from chat_seen c where c.code = me.code and c.uid = s.uid), 0), coalesce((s.chat_sent->>me.code)::bigint, 0))
        and not exists (select 1 from blocks b where b.uid = s.uid and b.other = m.uid)
      join users u on u.uid = m.uid
      where me.uid = s.uid
        and not exists (select 1 from dm_prefs dp where dp.uid = s.uid and dp.code = me.code and dp.muted)
      group by me.code, me.title
    ) x on true
    where s.uid is not null and coalesce((s.prefs->>'chat')::boolean, true)
  ), '[]'::json);
end $$;
revoke all on function public.lm_chat_push(text) from public;
grant execute on function public.lm_chat_push(text) to anon, authenticated;

select 'chat mentions ready' as status;
