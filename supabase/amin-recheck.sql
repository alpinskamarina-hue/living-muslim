-- Living Muslim: Амин сам убирает карточки, по которым работа уже сделана (14.12.2026, просьба Ильгиза: карточка
-- «Product Hunt просит подтвердить e-mail» висела 5 дней после того, как почта была подтверждена).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs amin.sql.
--
-- Every round (api/_amin.js aminRecheck) Amin looks again at the open cards (status wait/later) and closes one when:
--   mail     the owner answered the person himself from Zoho (a letter in «Отправленные» to that address)
--   repeat   the same service sent the same request again (the newest card stays)
--   amin     a later letter shows it is done (verified, paid, accepted…) or a link-only request got old (5+ days)
--   claude   Claude closed it from a project thread (by hand in the SQL Editor, see the comment at the bottom)
-- A closed card goes to «Убрал сам» in his room with the reason and «Вернуть» (lm_amin_act 'back').

alter table public.amin_mail add column if not exists closed_by text not null default '';
alter table public.amin_mail add column if not exists closed_note text not null default '';
alter table public.amin_mail add column if not exists checked timestamptz;

create or replace function public._lm_amin_row(m public.amin_mail, p_full boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'at', m.at, 'from_name', m.from_name, 'from_addr', m.from_addr, 'to_addr', m.to_addr,
    'subject', m.subject, 'cat', m.cat, 'tag', m.tag, 'gist', m.gist, 'why', m.why, 'susp', m.susp, 'act', m.act, 'svc', m.svc,
    'lang', m.lang, 'status', m.status, 'draft', m.draft, 'draft_v', m.draft_v, 'later_at', m.later_at, 'decided', m.decided,
    'moved', m.moved, 'fb_id', m.fb_id, 'closed_by', m.closed_by, 'closed_note', m.closed_note,
    'body', case when p_full then m.body else left(m.body, 600) end);
$$;
revoke all on function public._lm_amin_row(public.amin_mail, boolean) from public, anon, authenticated;

-- The owner's buttons: as in amin.sql, plus «Вернуть» clears the reason of an automatic close.
create or replace function public.lm_amin_act(p_id bigint, p_act text, p_text text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m amin_mail;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into m from amin_mail where id = p_id;
  if m.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'skip' and m.status in ('wait', 'later') then update amin_mail set status = 'skip', decided = now() where id = m.id;
  elsif p_act = 'later' and m.status in ('wait', 'later') then update amin_mail set status = 'later', later_at = now() + interval '20 hours', reminded = null where id = m.id;
  elsif p_act = 'back' and m.status in ('skip', 'later', 'done') then
    -- checked = now(): Amin does not close it again by the same old reason; only a newer letter can.
    update amin_mail set status = 'wait', later_at = null, decided = null, closed_by = 'back', closed_note = '', checked = now() where id = m.id;
  elsif p_act = 'done' and m.status in ('wait', 'later') then update amin_mail set status = 'done', decided = now(), closed_by = '', closed_note = '' where id = m.id;
  elsif p_act = 'owner' and m.status not in ('sent') then update amin_mail set cat = 'owner', status = 'wait', decided = null where id = m.id;
  elsif p_act = 'draft' and m.status in ('wait', 'later') and length(trim(coalesce(p_text, ''))) >= 2 then
    update amin_mail set draft = left(p_text, 6000), draft_v = draft_v + 1 where id = m.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- ---------- for the server (api/_amin.js), with the push secret ----------

-- Open cards with the letters that came after each one from the same sender, domain or service.
create or replace function public.lm_amin_open(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'at', m.at, 'cat', m.cat, 'act', m.act, 'svc', m.svc, 'tag', m.tag, 'from_addr', m.from_addr, 'from_name', m.from_name,
      'subject', m.subject, 'gist', m.gist, 'body', left(m.body, 1500), 'checked', m.checked, 'back', m.closed_by = 'back',
      'later', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'cat', l.cat, 'from_addr', l.from_addr, 'subject', l.subject,
                 'gist', l.gist, 'body', left(l.body, 700)) order by l.at), '[]'::jsonb)
               from (select * from amin_mail l where l.id <> m.id and l.at > m.at and (
                   l.from_addr = m.from_addr
                   or (m.from_addr like '%@%' and split_part(l.from_addr, '@', 2) = split_part(m.from_addr, '@', 2)
                       and split_part(m.from_addr, '@', 2) not in ('gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'mail.ru', 'yandex.ru', 'proton.me', 'protonmail.com', 'zoho.eu', 'zohomail.eu'))
                   or (m.svc <> '' and lower(l.svc) = lower(m.svc)))
                 order by l.at limit 8) l)
    ) order by m.at), '[]'::jsonb)
    from amin_mail m where m.status in ('wait', 'later') and m.cat in ('service', 'owner', 'user'));
end $$;

-- Close one open card by Amin (p_by: mail | repeat | amin | claude) with a short reason for the owner.
create or replace function public.lm_amin_autoclose(p_secret text, p_id bigint, p_by text, p_note text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update amin_mail set status = 'done', decided = now(), checked = now(),
    closed_by = case when p_by in ('mail', 'repeat', 'amin', 'claude') then p_by else 'amin' end, closed_note = left(coalesce(p_note, ''), 300)
  where id = p_id and status in ('wait', 'later');
  return found;
end $$;

create or replace function public.lm_amin_checked(p_secret text, p_ids jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update amin_mail set checked = now() where id in (select (jsonb_array_elements_text(coalesce(p_ids, '[]'::jsonb)))::bigint);
  return true;
end $$;

revoke all on function public.lm_amin_open(text), public.lm_amin_autoclose(text, bigint, text, text), public.lm_amin_checked(text, jsonb),
  public.lm_amin_act(bigint, text, text) from public;
grant execute on function public.lm_amin_open(text), public.lm_amin_autoclose(text, bigint, text, text), public.lm_amin_checked(text, jsonb) to anon, authenticated;
grant execute on function public.lm_amin_act(bigint, text, text) to authenticated;

-- Claude closes a card that a project thread already did (in this SQL Editor):
--   update amin_mail set status = 'done', decided = now(), checked = now(), closed_by = 'claude',
--     closed_note = 'Claude: почта на Product Hunt подтверждена 08.12' where id = <id> and status in ('wait', 'later');

select 'amin recheck ready' as status;
