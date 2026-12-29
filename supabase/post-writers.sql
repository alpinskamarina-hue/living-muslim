-- Living Muslim: the amir lets others write posts in his circle (29.12.2026, Ильгиз).
-- Run after posts.sql, post-social.sql and world-share.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Adds one table and two functions and widens four: lm_posts, lm_post_add, lm_post_set, _lm_post_json. No data is changed or
-- deleted. Until an amir chooses, his circle stays as it was: the owner and his helpers write.
--   · mode 'boss' (or no row): the owner and helpers; 'some': also the people in uids; 'all': every member.
--   · Such a writer posts for members only, does not pin, and changes or deletes only his own posts.
--   · 3 posts a day per person (it was 3 per circle).
--   · In an open circle a newcomer keeps the rules of the chat: nothing in the first 24 hours, no links or photos for 3 days.

create table if not exists public.circle_writers (
  code text primary key references public.circles(code) on delete cascade,
  mode text not null default 'boss' check (mode in ('boss', 'some', 'all')),
  uids uuid[] not null default '{}',
  changed timestamptz not null default now()
);
alter table public.circle_writers enable row level security;
revoke all on public.circle_writers from public, anon, authenticated;

-- May this person write a post here?
create or replace function public._lm_post_writer(me uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(_lm_post_boss(me, p_code), false) or (me is not null and p_code is not null
    and exists (select 1 from members where code = p_code and uid = me)
    and exists (select 1 from circle_writers w where w.code = p_code and (w.mode = 'all' or (w.mode = 'some' and me = any(w.uids)))));
$$;
revoke all on function public._lm_post_writer(uuid, text) from public, anon, authenticated;

-- For the owner only: {mode, uids, members: [{uid, name, color, helper}]}; null for everybody else.
create or replace function public.lm_post_writers(p_uid uuid, p_token text, p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare w circle_writers;
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) or p_uid is distinct from (select owner from circles where code = p_code) then return null; end if;
  select * into w from circle_writers where code = p_code;
  return json_build_object('mode', coalesce(w.mode, 'boss'),
    'uids', (select coalesce(json_agg(m.uid), '[]'::json) from members m where m.code = p_code and m.uid = any(coalesce(w.uids, '{}'))),
    'members', (select coalesce(json_agg(json_build_object('uid', u.uid, 'name', coalesce(nullif(u.name, ''), u.nick, ''), 'color', u.color,
        'helper', _lm_open_boss(u.uid, p_code)) order by m.joined, u.uid), '[]'::json)
      from members m join users u on u.uid = m.uid where m.code = p_code and m.uid <> p_uid));
end $$;

create or replace function public.lm_post_writers_set(p_uid uuid, p_token text, p_code text, p_mode text, p_uids uuid[]) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not coalesce(_lm_ok(p_uid, p_token), false) or p_uid is distinct from (select owner from circles where code = p_code)
    or coalesce(p_mode, '') not in ('boss', 'some', 'all') then return null; end if;
  insert into circle_writers(code, mode, uids)
  values (p_code, p_mode, coalesce((select array_agg(m.uid) from members m where m.code = p_code and m.uid <> p_uid and m.uid = any(p_uids)), '{}'))
  on conflict (code) do update set mode = excluded.mode, uids = excluded.uids, changed = now();
  return lm_post_writers(p_uid, p_token, p_code);
end $$;

-- As in world-share.sql, plus the role 'member'.
create or replace function public._lm_post_json(p public.circle_posts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'code', p.code, 'body', p.body, 'link', p.link, 'photo', p.photo, 'vis', p.vis, 'who', p.who,
    'pinned', p.pinned, 'at', p.at, 'edited', p.edited is not null, 'hidden', p.hidden, 'later', p.at > now(), 'push', p.push,
    'uid', p.uid,
    'by', case when p.code is null then null else (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid) end,
    'role', case when p.code is null then 'team' when p.uid = (select owner from circles where code = p.code) then 'owner' when _lm_open_boss(p.uid, p.code) then 'helper' else 'member' end,
    'rx', coalesce((select jsonb_object_agg(e, n) from (select value e, count(*) n from jsonb_each_text(p.reacts) group by value) x), '{}'::jsonb),
    'mine', me is not null and p.uid = me,
    'en', p.en, 'card', p.card, 'byk', p.by_k, 'views', p.views, 'opens', p.opens, 'cmn', _lm_soc_n('p', p.id),
    'nid', case when p.by_k = 'khabar' then (select i.id from khabar_items i where i.post_id = p.id and i.status = 'published' and i.kind = 'news' limit 1) end)
  || _lm_rx_my(p.reacts, me);
$$;

-- As in posts.sql, plus 'write' (may I write a post) and 'owner' (may I choose who writes).
create or replace function public.lm_posts(p_uid uuid, p_token text, p_code text, p_open uuid, p_gender text, p_limit int default 30) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end;
  g text := _lm_gender(p_uid, p_token, p_gender); c text := p_code; boss boolean; n int := least(greatest(coalesce(p_limit, 30), 1), 60);
begin
  if p_open is not null then
    select code into c from circle_open where id = p_open;
    if c is null then return json_build_object('can', false, 'posts', '[]'::json); end if;
    if me is not null and exists (select 1 from members where code = c and uid = me) then null; else
      return json_build_object('can', false, 'posts', coalesce((
        select json_agg(_lm_post_json(p, me) order by p.pinned desc, p.at desc) from (
          select * from circle_posts p where p.code = c and p.vis = 'public' and _lm_post_sees(p, me, g) order by p.pinned desc, p.at desc limit least(n, 3)) p
      ), '[]'::json));
    end if;
  elsif c is not null and (me is null or not exists (select 1 from members where code = c and uid = me)) then
    return null;
  end if;
  boss := _lm_post_boss(me, c);
  return json_build_object('can', boss, 'write', _lm_post_writer(me, c),
    'owner', c is not null and me is not distinct from (select owner from circles where code = c), 'posts', coalesce((
    select json_agg(_lm_post_json(p, me) order by p.pinned desc, p.at desc) from (
      select * from circle_posts p
      where p.code is not distinct from c
        and (_lm_post_sees(p, me, g) or (boss and c is null))   -- the team also sees scheduled and hidden ones
        and (me is null or p.uid is null or not _lm_blocked(me, p.uid))
      order by p.pinned desc, p.at desc limit n) p
  ), '[]'::json));
end $$;

-- As in posts.sql, for every writer; 3 a day per person.
create or replace function public.lm_post_add(p_uid uuid, p_token text, p_code text, p_body text, p_link jsonb, p_vis text, p_who text,
  p_pin boolean, p_push boolean, p_at timestamptz, p_mime text, p_b64 text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := left(trim(coalesce(p_body, '')), 2000);
  o circle_open; v text := 'members'; ph bytea; lk jsonb; u text; pid bigint; v_at timestamptz := now(); pu boolean := false;
  boss boolean := coalesce(_lm_post_boss(me, p_code), false); j timestamptz;
begin
  if not boss and not _lm_post_writer(me, p_code) then return json_build_object('r', 'auth'); end if;
  if length(b) < 2 then return json_build_object('r', 'empty'); end if;
  if p_link is not null and coalesce(trim(p_link->>'u'), '') <> '' then
    u := left(trim(p_link->>'u'), 300);
    if u !~ '^(/app/|https://)' then return json_build_object('r', 'link'); end if;
    lk := jsonb_build_object('l', left(coalesce(nullif(trim(p_link->>'l'), ''), case when u like '/app/%' then 'Открыть' else 'Перейти' end), 40), 'u', u);
  end if;
  if p_b64 is not null and p_b64 <> '' then
    if coalesce(p_mime, '') !~ '^image/(jpeg|png|webp)$' then return json_build_object('r', 'photo'); end if;
    ph := decode(p_b64, 'base64');
    if length(ph) > 600000 then return json_build_object('r', 'photo'); end if;
  end if;
  if p_code is not null then
    if (select count(*) from circle_posts where code = p_code and uid = me and created > now() - interval '1 day') >= 3 then return json_build_object('r', 'often'); end if;
    select * into o from circle_open where code = p_code;
    if not boss and o.code is not null then
      select joined into j from members where code = p_code and uid = me;
      if now() < j + interval '24 hours' then return json_build_object('r', 'new'); end if;
      if now() < j + interval '3 days' and (ph is not null or lk is not null or b ~* '(https?://|www\.|t\.me/|wa\.me/|\m[a-z0-9-]+\.(com|ru|net|org|io|me|app|link)\M)') then return json_build_object('r', 'new3'); end if;
    end if;
    if boss and p_vis = 'public' and o.code is not null then v := 'public'; end if;
    if v = 'public' and not coalesce(o.verified, false) and (b ~* '(https?://|www\.|t\.me/|wa\.me/)' or u like 'https://%') then return json_build_object('r', 'link'); end if;
    if ph is not null and o.code is not null and o.who = 'all' and o.verified then return json_build_object('r', 'text'); end if;
  else
    v := 'public';
    if p_at is not null and p_at > now() then
      if p_at > now() + interval '30 days' then return json_build_object('r', 'later'); end if;
      v_at := p_at;
    end if;
    -- one push to everyone a day, so people do not switch the app off
    pu := coalesce(p_push, false) and not exists (select 1 from circle_posts x where x.code is null and x.push and x.at > v_at - interval '20 hours' and x.at < v_at + interval '20 hours');
  end if;
  if boss and coalesce(p_pin, false) then update circle_posts set pinned = false where code is not distinct from p_code and pinned; end if;
  insert into circle_posts(code, uid, body, link, photo, vis, who, pinned, push, at)
  values (p_code, case when p_code is null then null else me end, b, lk, ph is not null, v,
    case when p_code is null and p_who in ('brothers', 'sisters') then p_who else 'all' end, boss and coalesce(p_pin, false), pu, v_at)
  returning id into pid;
  if ph is not null then insert into circle_post_photo(id, mime, data) values (pid, p_mime, ph); end if;
  -- members see a small «📣 Новый пост» card in the chat (it also brings the usual chat push)
  if p_code is not null then
    insert into chat_msgs(code, uid, kind, body, ref) values (p_code, me, 'event', left(b, 140), jsonb_build_object('t', 'post', 'p', pid));
  end if;
  return json_build_object('r', 'ok', 'id', pid, 'push', pu);
end $$;

-- As in posts.sql, plus the author of a post.
create or replace function public.lm_post_set(p_uid uuid, p_token text, p_id bigint, p_act text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; p circle_posts; b text := left(trim(coalesce(p_body, '')), 2000);
begin
  select * into p from circle_posts where id = p_id;
  if p.id is null or me is null and p.code is not null then return false; end if;
  if not coalesce(_lm_post_boss(me, p.code), false) then   -- my own post in a circle I am in: change the text or delete
    if p.code is null or p.uid is distinct from me or coalesce(p_act, '') not in ('edit', 'del')
      or not exists (select 1 from members where code = p.code and uid = me) then return false; end if;
    if p_act = 'edit' and exists (select 1 from circle_open where code = p.code) and now() < (select joined from members where code = p.code and uid = me) + interval '3 days'
      and b ~* '(https?://|www\.|t\.me/|wa\.me/|\m[a-z0-9-]+\.(com|ru|net|org|io|me|app|link)\M)' then return false; end if;
  end if;
  if p_act = 'del' then
    delete from chat_msgs where code = p.code and kind = 'event' and ref->>'t' = 'post' and ref->>'p' = p.id::text;
    delete from circle_posts where id = p.id;
  elsif p_act = 'pin' then
    update circle_posts set pinned = false where code is not distinct from p.code and pinned;
    update circle_posts set pinned = true where id = p.id;
  elsif p_act = 'unpin' then update circle_posts set pinned = false where id = p.id;
  elsif p_act = 'edit' and length(b) >= 2 then
    if p.code is not null and p.vis = 'public' and not coalesce((select verified from circle_open where code = p.code), false)
      and b ~* '(https?://|www\.|t\.me/|wa\.me/)' then return false; end if;
    update circle_posts set body = b, edited = now() where id = p.id;
  else return false; end if;
  return true;
end $$;

revoke all on function public._lm_post_json(public.circle_posts, uuid) from public, anon, authenticated;
revoke all on function public.lm_post_writers(uuid,text,text), public.lm_post_writers_set(uuid,text,text,text,uuid[]) from public;
grant execute on function public.lm_post_writers(uuid,text,text), public.lm_post_writers_set(uuid,text,text,text,uuid[]) to anon, authenticated;

select 'post writers ready' as status;
