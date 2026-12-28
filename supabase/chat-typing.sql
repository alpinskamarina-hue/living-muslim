-- Living Muslim: «печатает…» and «записывает голосовое…» in circles and chats of two (27.12.2026).
-- Run after chat.sql, nicks.sql and dm-calls.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Only adds: one table and one function, nothing existing is changed or deleted. Until it is run, the app shows nothing new.
-- No words are sent and nothing is kept about who typed when: only «this person types here now» goes to the live channels
-- (the ones from dm-calls.sql) of those members who have a chat or the list of chats open at this moment.

create table if not exists public.chat_here (
  uid uuid primary key references public.users(uid) on delete cascade,
  at timestamptz not null default now(),                 -- the last sign that chats are on this person's screen
  sent timestamptz not null default '-infinity',         -- the last signal of theirs, against floods
  kind text not null default ''
);
create index if not exists chat_here_at on public.chat_here (at);
alter table public.chat_here enable row level security;
revoke all on public.chat_here from anon, authenticated;

-- p_code null: «chats are on my screen», once a minute. Otherwise a signal for that chat:
-- p_kind 't' types, 'v' records a voice message, '' stopped or sent. p_topic: the umrah trip whose chat it is.
-- Returns how many people were told, or null when it was not accepted.
create or replace function public.lm_chat_typing(p_uid uuid, p_token text, p_code text default null, p_kind text default '', p_topic text default null) returns int
language plpgsql volatile security definer set search_path = public, extensions as $$
declare who text; r record; n int := 0;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if p_code is null then
    insert into chat_here(uid) values (p_uid) on conflict (uid) do update set at = now();
    return 0;
  end if;
  if coalesce(p_kind, 'x') not in ('t', 'v', '') or length(coalesce(p_topic, '')) > 60 or not _lm_member(p_uid, p_code) then return null; end if;
  -- not more often than every 0.3 s; only «stopped» right after «types» always goes, or the sign would hang there
  insert into chat_here as h (uid, sent, kind) values (p_uid, now(), p_kind)
    on conflict (uid) do update set at = now(), sent = now(), kind = excluded.kind
    where h.sent < now() - interval '300 milliseconds' or (p_kind = '' and h.kind <> '');
  if not found then return null; end if;
  select left(split_part(btrim(name), ' ', 1), 30) into who from users where uid = p_uid;
  for r in
    select p.bell from members m join chat_here h on h.uid = m.uid join call_prefs p on p.uid = m.uid
    where m.code = p_code and m.uid <> p_uid and h.at > now() - interval '100 seconds' and not _lm_blocked(p_uid, m.uid)
    order by h.at desc limit 60
  loop
    begin
      perform realtime.send(jsonb_build_object('c', p_code, 'u', p_uid, 'n', who, 'k', p_kind, 'tr', p_topic), 'typing', 'lmc-' || r.bell, false);
      n := n + 1;
    exception when others then null;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.lm_chat_typing(uuid, text, text, text, text) from public;
grant execute on function public.lm_chat_typing(uuid, text, text, text, text) to anon, authenticated;

select 'typing ready' as status;
