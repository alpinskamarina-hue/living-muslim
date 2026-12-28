-- Living Muslim: «Круг создан», who is still awaited, reminders, and «Омар принял приглашение».
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Needs schema.sql, nicks.sql, circle-kick.sql, chat.sql, dm.sql, open-circles.sql, umrah-open.sql (all already run).
-- Nothing existing is deleted. Undo: drop trigger lm_member_in on public.members; the new columns can stay.

-- ---------- columns ----------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'invites' and column_name = 'pushed') then
    alter table public.invites add column pushed timestamptz;
    update public.invites set pushed = now(); -- invitations sent before today do not ring now
  end if;
end $$;
alter table public.invites add column if not exists reminded timestamptz;
alter table public.invites add column if not exists reminds int not null default 0;
alter table public.members add column if not exists how text not null default ''; -- 'made' | 'link' | 'nick' | 'open'

-- ---------- a line in the chat when someone joins ----------
-- Every way in goes through «insert into members», so the line is written here once.
create or replace function public._lm_member_in() returns trigger
language plpgsql security definer set search_path = public as $$
declare w text := coalesce(nullif(current_setting('lm.how', true), ''), ''); g text; host uuid; inviter uuid;
begin
  -- a chat of two is not a circle
  if exists (select 1 from dms where code = new.code) then return null; end if;
  select owner into host from circles where code = new.code;
  select gender into g from users where uid = new.uid;
  if host = new.uid and not exists (select 1 from members where code = new.code and uid <> new.uid) then
    w := 'made';
  else
    select from_uid into inviter from invites where code = new.code and to_uid = new.uid and status = 'pending' order by created desc limit 1;
    if w = '' then w := case when exists (select 1 from circle_open where code = new.code) then 'open' else 'link' end; end if;
    -- joined by a link while an invitation was waiting: it is answered too
    update invites set status = 'accepted' where code = new.code and to_uid = new.uid and status in ('pending', 'declined');
  end if;
  update members set how = w where code = new.code and uid = new.uid;
  insert into chat_msgs(code, uid, kind, body, ref) values (new.code, new.uid, 'event',
    case when w = 'made' then case g when 'f' then 'создала круг' when 'm' then 'создал круг' else 'создаёт круг' end
      else case g when 'f' then 'вступила в круг' when 'm' then 'вступил в круг' else 'теперь в круге' end end,
    jsonb_strip_nulls(jsonb_build_object('t', 'join', 'k', w, 'g', nullif(g, ''), 'to', inviter)));
  return null;
exception when others then
  return null; -- joining matters more than the line about it
end $$;
drop trigger if exists lm_member_in on public.members;
create trigger lm_member_in after insert on public.members for each row execute function public._lm_member_in();

-- the same as in nicks.sql, plus «how» for the line above
create or replace function public.lm_answer(p_uid uuid, p_token text, p_id uuid, p_accept boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
declare i invites;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into i from invites where id = p_id and to_uid = p_uid and status = 'pending';
  if i.id is null then return null; end if;
  if not p_accept then
    update invites set status = 'declined' where id = p_id;
    return json_build_object('ok', true);
  end if;
  if (select count(*) from members where code = i.code) >= 50 then return json_build_object('ok', false, 'err', 'full'); end if;
  perform set_config('lm.how', 'nick', true);
  insert into members(code, uid, title, kind) values (i.code, p_uid, i.title, i.kind) on conflict do nothing;
  perform set_config('lm.how', '', true);
  update invites set status = 'accepted' where id = p_id;
  return json_build_object('ok', true, 'code', i.code, 'title', i.title, 'kind', i.kind);
end $$;

-- ---------- who is in the circle and who is awaited ----------
-- «wait»: my invitations, for the owner everybody's. A refusal is never shown: it looks like «ждём» and leaves the list after 14 days.
create or replace function public.lm_circle_people(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare own boolean;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) or not _lm_member(p_uid, p_code) then return null; end if;
  own := (select owner = p_uid from circles where code = p_code);
  return json_build_object(
    'in', coalesce((select json_agg(json_build_object('uid', m.uid, 'how', m.how, 'at', m.joined) order by m.joined) from members m where m.code = p_code), '[]'::json),
    'wait', coalesce((select json_agg(json_build_object('id', x.id, 'uid', u.uid, 'name', u.name, 'nick', u.nick, 'avatar', u.avatar, 'color', u.color,
        'photo', case when u.show_photo and cardinality(_lm_shared(p_uid, u.uid)) > 0 then u.photo else '' end,
        'at', x.created, 'last', greatest(x.created, x.reminded), 'mine', x.from_uid = p_uid,
        'by', case when x.from_uid <> p_uid then (select f.name from users f where f.uid = x.from_uid) end,
        'can', x.from_uid = p_uid and x.reminds < 3 and greatest(x.created, x.reminded) < now() - interval '20 hours') order by x.created desc)
      from (select distinct on (to_uid) * from invites
            where code = p_code and status in ('pending', 'declined') and created > now() - interval '14 days' and (own or from_uid = p_uid)
            order by to_uid, created desc) x
      join users u on u.uid = x.to_uid
      where not exists (select 1 from members m where m.code = p_code and m.uid = x.to_uid)), '[]'::json));
end $$;

-- «Напомнить»: at most once in 20 hours and three times. 'ok' also after a refusal, so the refusal stays private; nothing is sent then.
create or replace function public.lm_invite_remind(p_uid uuid, p_token text, p_id uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare i invites;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into i from invites where id = p_id and from_uid = p_uid and status in ('pending', 'declined') for update;
  if i.id is null then return 'gone'; end if;
  if i.reminds >= 3 or greatest(i.created, i.reminded) > now() - interval '20 hours' then return 'early'; end if;
  update invites set reminded = now(), reminds = reminds + 1, pushed = case when status = 'pending' then null else pushed end where id = p_id;
  return 'ok';
end $$;

create or replace function public.lm_invite_cancel(p_uid uuid, p_token text, p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare i invites;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  select * into i from invites where id = p_id;
  if i.id is null or not (i.from_uid = p_uid or p_uid = (select owner from circles where code = i.code)) then return false; end if;
  -- every open or refused one to this person, so an older one does not come up instead
  update invites set status = 'cancelled' where code = i.code and to_uid = i.to_uid and status in ('pending', 'declined')
    and (from_uid = p_uid or p_uid = (select owner from circles where code = i.code));
  return true;
end $$;

-- The page of an invitation link: how many people are inside. Null for a chat of two or an unknown code.
create or replace function public.lm_circle_size(p_code text) returns int
language sql stable security definer set search_path = public as $$
  select nullif((select count(*)::int from members where code = lower(trim(p_code))), 0)
  where not exists (select 1 from dms where code = lower(trim(p_code)));
$$;

-- ---------- notifications ----------
create or replace function public.lm_invite_push(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  return coalesce((select json_agg(json_build_object('id', i.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs,
      'who', coalesce(nullif(f.name, ''), f.nick, ''), 'title', i.title, 'again', i.reminds > 0))
    from invites i join users f on f.uid = i.from_uid join push_subs s on s.uid = i.to_uid
    where i.status = 'pending' and i.pushed is null and greatest(i.created, i.reminded) > now() - interval '12 hours'
      and coalesce((s.prefs->>'chat')::boolean, true) and not _lm_blocked(i.to_uid, i.from_uid)
      -- called again right after a refusal: the card is in the app, the phone does not ring
      and (i.reminds > 0 or not exists (select 1 from invites o where o.code = i.code and o.to_uid = i.to_uid and o.id <> i.id and o.pushed > now() - interval '20 hours'))
      -- «Тебя приняли» of an umrah group already rings (umrah-open.sql)
      and not exists (select 1 from umrah_asks a where a.uid = i.to_uid and a.status = 'accepted' and a.answered between i.created - interval '1 minute' and i.created + interval '1 minute')
  ), '[]'::json);
end $$;

create or replace function public.lm_invite_push_mark(p_secret text, p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return false; end if;
  update invites set pushed = now() where id = p_id;
  return found;
end $$;

revoke all on function public._lm_member_in() from public, anon, authenticated;
grant execute on function public.lm_answer(uuid, text, uuid, boolean), public.lm_circle_people(uuid, text, text), public.lm_invite_remind(uuid, text, uuid),
  public.lm_invite_cancel(uuid, text, uuid), public.lm_circle_size(text), public.lm_invite_push(text), public.lm_invite_push_mark(text, uuid) to anon, authenticated;

select 'circle invite ready' as status;
