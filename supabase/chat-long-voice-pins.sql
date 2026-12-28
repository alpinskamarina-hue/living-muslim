-- Living Muslim: voice messages up to 20 minutes and pinned messages in chats (24.12.2026).
-- Run after chat.sql, chat-transcribe.sql and open-circles.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Nothing is deleted. Until it is run, the app keeps voice messages to a minute and does not show «Закрепить».

-- ---------- long voice messages ----------
-- Android records about 165 KB a minute, iPhone up to 375 KB: 20 minutes fit in 9 MB (12 MB of base64).
create or replace function public.lm_chat_voice_send(p_uid uuid, p_token text, p_code text, p_mime text, p_b64 text, p_sec int, p_bars jsonb, p_ref jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m chat_msgs; raw bytea;
begin
  if not _lm_ok(p_uid, p_token) or not _lm_member(p_uid, p_code) then return json_build_object('error', 'auth'); end if;
  if not (select chat_voice from circles where code = p_code) then return json_build_object('error', 'voice_off'); end if;
  if p_mime !~ '^audio/[a-z0-9.+-]+(;.*)?$' then return json_build_object('error', 'mime'); end if;
  if length(coalesce(p_b64, '')) > 12000000 then return json_build_object('error', 'big'); end if;
  if (select count(*) from chat_msgs where uid = p_uid and created > now() - interval '1 minute') >= 20 then return json_build_object('error', 'slow'); end if;
  if (select coalesce(sum(length(v.data)), 0) from chat_voice v join chat_msgs x on x.id = v.id where x.uid = p_uid and x.created > now() - interval '1 day') > 60000000 then return json_build_object('error', 'day'); end if;
  raw := decode(p_b64, 'base64');
  if length(raw) < 200 then return json_build_object('error', 'empty'); end if;
  if p_bars is not null and (jsonb_typeof(p_bars) <> 'array' or jsonb_array_length(p_bars) > 32) then p_bars := null; end if;
  if p_ref is not null and length(p_ref::text) > 300 then p_ref := null; end if;
  insert into chat_msgs(code, uid, kind, body, ref, sec, bars) values (p_code, p_uid, 'voice', '', p_ref, least(greatest(coalesce(p_sec, 1), 1), 1200), p_bars) returning * into m;
  insert into chat_voice(id, mime, data) values (m.id, left(p_mime, 60), raw);
  insert into chat_seen(code, uid, last_id) values (p_code, p_uid, m.id)
  on conflict (code, uid) do update set last_id = greatest(chat_seen.last_id, excluded.last_id);
  return _lm_msg_json(m);
end $$;

-- 20 minutes of speech are about 15 000 characters; before this the text was cut at 3000.
create or replace function public.lm_chat_tr_save(p_secret text, p_id bigint, p_text text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare m chat_msgs; t text := left(btrim(coalesce(p_text, '')), 24000);
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  if t = '' then t := '…'; end if;
  update chat_msgs set body = t where id = p_id and kind = 'voice' and not deleted and body = '' returning * into m;
  if m.id is null then select * into m from chat_msgs where id = p_id; end if;
  return _lm_msg_json(m);
end $$;

-- ---------- pinned messages ----------
create table if not exists public.chat_pins (
  msg_id bigint primary key references public.chat_msgs(id) on delete cascade,
  code text not null references public.circles(code) on delete cascade,
  by_uid uuid references public.users(uid) on delete set null,
  at timestamptz not null default clock_timestamp()
);
create index if not exists chat_pins_code on public.chat_pins (code, at desc);
alter table public.chat_pins enable row level security;
revoke all on public.chat_pins from anon, authenticated;

-- Everyone in a chat of two or in a closed circle may pin; in an open circle, where strangers come, only its owner.
create or replace function public._lm_can_pin(p_uid uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select _lm_member(p_uid, p_code) and (not exists (select 1 from circle_open where code = p_code) or exists (select 1 from circles where code = p_code and owner = p_uid));
$$;
revoke all on function public._lm_can_pin(uuid, text) from public, anon, authenticated;

create or replace function public.lm_chat_pins(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) or not _lm_member(p_uid, p_code) then return null; end if;
  return json_build_object('can', _lm_can_pin(p_uid, p_code), 'pins', coalesce((
    select json_agg(_lm_msg_json(m) order by p.at desc) from chat_pins p join chat_msgs m on m.id = p.msg_id
    where p.code = p_code and not m.deleted
      and not exists (select 1 from blocks b where b.uid = p_uid and b.other = m.uid)), '[]'::json));
end $$;

-- On or off; returns the new list. At most 5 in a chat: the oldest pin gives way.
create or replace function public.lm_chat_pin(p_uid uuid, p_token text, p_id bigint, p_on boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c text;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select code into c from chat_msgs where id = p_id and (not deleted or not p_on);
  if c is null or not _lm_can_pin(p_uid, c) then return null; end if;
  if p_on then
    insert into chat_pins(msg_id, code, by_uid) values (p_id, c, p_uid) on conflict (msg_id) do update set at = clock_timestamp(), by_uid = excluded.by_uid;
    delete from chat_pins where code = c and msg_id not in (select p.msg_id from chat_pins p join chat_msgs m on m.id = p.msg_id where p.code = c and not m.deleted order by p.at desc limit 5);
  else
    delete from chat_pins where msg_id = p_id;
  end if;
  return lm_chat_pins(p_uid, p_token, c);
end $$;
revoke all on function public.lm_chat_pins(uuid, text, text), public.lm_chat_pin(uuid, text, bigint, boolean) from public;
grant execute on function public.lm_chat_pins(uuid, text, text), public.lm_chat_pin(uuid, text, bigint, boolean) to anon, authenticated;

select 'long voice and pins ready' as status;
