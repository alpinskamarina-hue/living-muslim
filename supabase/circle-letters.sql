-- «Тебя ждут в круге» (30.12.2026): how many messages wait in the circles of a person who turned the letters on.
-- Run once in Supabase → SQL Editor, after mail-letters.sql. Safe to run again. Only reads, only for the sender.
-- Returns {"<key of the letters>": number}: no address, no circle, no name, no words.
-- Counted: written by people (not the assistant, not «вступил в круг»), after the person joined, unread, of the last 7 days,
-- when the oldest of them waits for more than a day. Not counted: open circles, personal chats, blocked people.
create or replace function public.lm_mail_circles(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(json_object_agg(z.tok, z.n), '{}'::json) from (
    select p.tok, count(*) n
    from mail_prefs p
    join auth.users a on lower(a.email) = p.email and a.email_confirmed_at is not null
    join users u on u.auth_id = a.id
    join members me on me.uid = u.uid
    join chat_msgs m on m.code = me.code and m.uid <> u.uid and not m.deleted and m.kind not in ('event', 'ai')
      and m.created > now() - interval '7 days' and m.created >= me.joined
      and m.id > coalesce((select s.last_id from chat_seen s where s.code = me.code and s.uid = u.uid), 0)
    where p.remind and p.back and not p.other and p.seen < current_date
      and not exists (select 1 from circle_open o where o.code = me.code)
      and not exists (select 1 from dms d where d.code = me.code)
      and not exists (select 1 from blocks b where b.uid = u.uid and b.other = m.uid)
    group by p.tok
    having min(m.created) < now() - interval '1 day') z);
end $$;
revoke all on function public.lm_mail_circles(text) from public;
grant execute on function public.lm_mail_circles(text) to anon;

select 'circle-letters ready' as r;
