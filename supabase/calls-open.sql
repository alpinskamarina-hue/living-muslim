-- Living Muslim: calls between a brother and a sister are on by default (24.12.2026).
-- Run after dm-calls.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again: the switch is turned on
-- for everybody only the first time, so a sister who turns it off later stays off.

do $$ begin
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'call_prefs' and column_name = 'bro') = 'false' then
    update public.call_prefs set bro = true where not bro;
    alter table public.call_prefs alter column bro set default true;
  end if;
end $$;

-- May a call b in this chat? 'ok' or why not.
create or replace function public._lm_call_may(p_a uuid, p_b uuid, p_code text) returns text
language plpgsql stable security definer set search_path = public as $$
declare ga text; gb text; lk boolean; w text;
begin
  if _lm_blocked(p_a, p_b) then return 'closed'; end if;
  if (select count(*) from members where code = p_code and uid in (p_a, p_b)) < 2 then return 'closed'; end if;
  select gender, dm_locked into ga, lk from users where uid = p_a;
  select gender into gb from users where uid = p_b;
  if lk then return 'locked'; end if;
  if not exists (select 1 from chat_msgs where code = p_code and uid = p_a and kind <> 'event')
    or not exists (select 1 from chat_msgs where code = p_code and uid = p_b and kind <> 'event') then return 'first'; end if;
  -- a sister may switch off calls with everyone who is not a sister; on until she does (24.12.2026)
  if ga = 'f' and gb is distinct from 'f' and not coalesce((select bro from call_prefs where uid = p_a), true) then return 'sister_me'; end if;
  if gb = 'f' and ga is distinct from 'f' and not coalesce((select bro from call_prefs where uid = p_b), true) then return 'sister'; end if;
  w := coalesce((select who from call_prefs where uid = p_b), 'chats');
  if w = 'none' then return 'closed'; end if;
  if w = 'pinned' and not exists (select 1 from dm_prefs where uid = p_b and code = p_code and pinned) then return 'closed'; end if;
  return 'ok';
end $$;
revoke all on function public._lm_call_may(uuid, uuid, text) from public, anon, authenticated;

select 'calls open' as result;
