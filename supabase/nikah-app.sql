-- Living Muslim: Никах как мини-приложение «от анкеты до никаха» (Ильгиз 13.12.2026, макет утверждён).
-- Rooms (знакомство внутри приложения, 10 вопросов по очереди, контакты только по обоюдному «Обменяться»),
-- the stages of a pair (знакомство → встреча семей → истихара → никах → «мы заключили никах»), «ручаюсь»,
-- a selfie check of the photo, «кто смотрел», «поднять», the catalogue with filters, pushes and the 14-day silence rule.
-- Paid (svc_grants: nikah / all / family / allm): no daily limit of profiles, all filters, 3 rooms at once, «кто смотрел», «поднять».
-- Free: profile, 10 profiles a day, 1 room at once. Run once after nikah-mh.sql and store-pay.sql. Safe to run again.

alter table public.nikah_profiles add column if not exists selfie_ok boolean not null default false;   -- the photo was confirmed by a selfie
alter table public.nikah_profiles add column if not exists boost_at timestamptz;                        -- «поднять анкету» (paid, once a day)

create table if not exists public.nikah_rooms (
  id uuid primary key default gen_random_uuid(),
  m_uid uuid not null references public.users(uid) on delete cascade,
  f_uid uuid not null references public.users(uid) on delete cascade,
  like_id uuid unique references public.nikah_likes(id) on delete set null,
  wali uuid references public.users(uid) on delete set null,       -- the sister's confirmed wali reads and writes too
  status text not null default 'open' check (status in ('open', 'closed', 'done')),
  stage text not null default 'talk' check (stage in ('talk', 'meet', 'istikhara', 'nikah')),
  q_idx int not null default 0,                                     -- 0..9 the question on the table, 10 = free talk
  q_turn int not null default 0,                                    -- 0 = the brother answers, 1 = the sister answers
  meet jsonb not null default '{}'::jsonb,                          -- {when, place, by, ok_m, ok_f, ok_w}
  c_m boolean not null default false,                               -- «Обменяться контактами» pressed by him / by her
  c_f boolean not null default false,
  created timestamptz not null default now(),
  last_at timestamptz not null default now(),
  closed_at timestamptz, closed_by uuid, closed_why text not null default '',
  done_at timestamptz
);
create index if not exists nikah_rooms_m on public.nikah_rooms (m_uid);
create index if not exists nikah_rooms_f on public.nikah_rooms (f_uid);
create index if not exists nikah_rooms_w on public.nikah_rooms (wali);

create table if not exists public.nikah_msgs (
  id bigserial primary key,
  room uuid not null references public.nikah_rooms(id) on delete cascade,
  uid uuid,                                                         -- null = the system line
  kind text not null default 'text' check (kind in ('text', 'sys')),
  body text not null check (length(body) <= 700),
  q int,                                                            -- the question this message answers
  created timestamptz not null default now()
);
create index if not exists nikah_msgs_room on public.nikah_msgs (room, id);

create table if not exists public.nikah_reads (
  room uuid not null references public.nikah_rooms(id) on delete cascade,
  uid uuid not null,
  last bigint not null default 0,
  primary key (room, uid)
);

create table if not exists public.nikah_vouch (
  voucher uuid not null references public.users(uid) on delete cascade,
  target uuid not null references public.users(uid) on delete cascade,
  created timestamptz not null default now(),
  primary key (voucher, target)
);

-- What to push: likes, «да», a message in a room, a wali's word, a meeting, a closed room.
create table if not exists public.nikah_notes (
  id bigserial primary key,
  to_uid uuid not null,
  kind text not null,
  from_uid uuid,
  room uuid,
  pushed boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists nikah_notes_push on public.nikah_notes (pushed, created);

alter table public.nikah_rooms enable row level security;
alter table public.nikah_msgs enable row level security;
alter table public.nikah_reads enable row level security;
alter table public.nikah_vouch enable row level security;
alter table public.nikah_notes enable row level security;
revoke all on public.nikah_rooms, public.nikah_msgs, public.nikah_reads, public.nikah_vouch, public.nikah_notes from anon, authenticated;

-- ---------- helpers ----------
create or replace function public._lm_nk_paid(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from svc_grants g where g.uid = u and g.svc in ('nikah', 'all', 'family', 'allm') and g.until > now());
$$;
create or replace function public._lm_nk_cap(u uuid) returns int
language sql stable security definer set search_path = public as $$ select case when _lm_nk_paid(u) then 3 else 1 end; $$;
create or replace function public._lm_nk_open_rooms(u uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from nikah_rooms r where r.status = 'open' and (r.m_uid = u or r.f_uid = u);
$$;
-- The room as the member (or the wali) sees it. Null when the person is not in it.
create or replace function public._lm_nk_room_of(p_id uuid, u uuid) returns nikah_rooms
language sql stable security definer set search_path = public as $$
  select r from nikah_rooms r where r.id = p_id and (r.m_uid = u or r.f_uid = u or r.wali = u);
$$;
create or replace function public._lm_nk_note(p_to uuid, p_kind text, p_from uuid, p_room uuid) returns void
language sql volatile security definer set search_path = public as $$
  insert into nikah_notes (to_uid, kind, from_uid, room) select p_to, p_kind, p_from, p_room where p_to is not null and p_to is distinct from p_from;
$$;
create or replace function public._lm_nk_sys(p_room uuid, p_body text) returns void
language sql volatile security definer set search_path = public as $$
  insert into nikah_msgs (room, uid, kind, body) values (p_room, null, 'sys', left(p_body, 700));
  update nikah_rooms set last_at = now() where id = p_room;
$$;
-- A phone, a link, an e-mail or a @handle in a room message: contacts go only through «Обменяться».
create or replace function public._lm_nk_has_contact(t text) returns boolean
language sql immutable as $$
  select t ~* '(\+?\d[\d\s().-]{7,}\d)|(https?://|www\.|\.com|\.ru|\.net|\.app|t\.me|wa\.me)|([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})|(@[a-z0-9_]{4,})|(\b(telegram|whatsapp|ватсап|телеграм|инста|instagram|viber|вайбер)\b)';
$$;
revoke all on function public._lm_nk_paid(uuid), public._lm_nk_cap(uuid), public._lm_nk_open_rooms(uuid), public._lm_nk_room_of(uuid, uuid),
  public._lm_nk_note(uuid, text, uuid, uuid), public._lm_nk_sys(uuid, text), public._lm_nk_has_contact(text) from public, anon, authenticated;

-- ---------- the card: + trust badges, the room with this person ----------
create or replace function public._lm_nk_open_card(p nikah_profiles, v nikah_profiles) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('uid', p.uid, 'gender', p.gender, 'data', p.data, 'about', p.about,
    'km', _lm_nk_about_km(_lm_nk_km(v.lat, v.lng, p.lat, p.lng)), 'wali', case when p.gender = 'f' and not p.self_wali then true else false end,
    'photo', p.photo,
    'pic', case when p.pic is null then null when p.photo = 'open' then p.pic
      when p.photo = 'blur' and exists (select 1 from nikah_likes l where (l.from_uid = v.uid and l.to_uid = p.uid and l.photo_ok)
        or (l.status = 'yes' and l.from_uid = p.uid and l.to_uid = v.uid)) then p.pic else null end,
    'blur', case when p.photo = 'blur' then p.pic_blur else null end,
    'like', (select l.status from nikah_likes l where l.from_uid = v.uid and l.to_uid = p.uid),
    'contact', case when exists (select 1 from nikah_rooms r where r.status in ('open', 'done') and r.c_m and r.c_f
        and ((r.m_uid = v.uid and r.f_uid = p.uid) or (r.f_uid = v.uid and r.m_uid = p.uid))) then p.contact else '' end,
    'selfie', p.selfie_ok,
    'vouch', (select count(*) from nikah_vouch x where x.target = p.uid),
    'wali_on', p.gender = 'f' and not p.self_wali and p.wali_ok,
    'fresh', p.created > now() - interval '7 days',
    'room', (select r.id from nikah_rooms r where r.status = 'open' and ((r.m_uid = v.uid and r.f_uid = p.uid) or (r.f_uid = v.uid and r.m_uid = p.uid)) limit 1));
$$;
revoke all on function public._lm_nk_open_card(nikah_profiles, nikah_profiles) from public, anon, authenticated;

-- ---------- «Анкеты»: filters, sort, the daily 10 for free, no limit when paid ----------
-- p_f: {age_lo, age_hi, country, madhab, have ('yes' = with children), poly ('ok' = agrees to be a second wife / looks for one)}
-- p_sort: match (by the answers), km, new. Boosted profiles (paid «поднять», last 24 h) come first within the sort.
create or replace function public.lm_nikah_near2(p_uid uuid, p_token text, p_km int, p_f jsonb default '{}'::jsonb, p_sort text default 'match') returns json
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; paid boolean; left_n int; r json; alo int; ahi int;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('state', 'auth'); end if;
  select * into me from nikah_profiles where uid = p_uid;
  if me.uid is null or coalesce(me.data->>'age', '') = '' or coalesce(me.data->>'city', '') = '' or coalesce(me.data->>'prayer', '') = '' then return json_build_object('state', 'profile'); end if;
  if me.lat is null then return json_build_object('state', 'place'); end if;
  if me.consent is null then return json_build_object('state', 'consent'); end if;
  paid := _lm_nk_paid(p_uid);
  left_n := case when paid then 1000 else greatest(0, 10 - (select count(*) from nikah_views where viewer = p_uid and first_day = current_date)) end;
  alo := nullif(p_f->>'age_lo', '')::int; ahi := nullif(p_f->>'age_hi', '')::int;
  with c as (
    select p, _lm_nk_km(me.lat, me.lng, p.lat, p.lng) as km, exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p.uid) as seen,
      (p.boost_at > now() - interval '1 day') as boosted
    from nikah_profiles p
    where p.uid <> p_uid and p.gender <> me.gender and _lm_nk_listed(p) and not _lm_blocked(p_uid, p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p_uid and h.target = p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p.uid and h.target = p_uid)
      and not (coalesce(me.data->>'wPoly', '') = 'second' and coalesce(p.data->>'wPoly', '') = 'no')
      and not (coalesce(p.data->>'wPoly', '') = 'second' and coalesce(me.data->>'wPoly', '') = 'no')
      -- the free filters: age and distance
      and (alo is null or nullif(regexp_replace(coalesce(p.data->>'age', ''), '\D', '', 'g'), '')::int >= alo)
      and (ahi is null or nullif(regexp_replace(coalesce(p.data->>'age', ''), '\D', '', 'g'), '')::int <= ahi)
      -- the paid filters
      and (not paid or coalesce(p_f->>'country', '') = '' or p.data->>'country' = p_f->>'country')
      and (not paid or coalesce(p_f->>'madhab', '') = '' or p.data->>'madhab' = p_f->>'madhab')
      and (not paid or coalesce(p_f->>'have', '') = '' or (case when p_f->>'have' = 'yes' then coalesce(p.data->>'have', '') not in ('', 'no') else coalesce(p.data->>'have', '') in ('', 'no') end))
      and (not paid or coalesce(p_f->>'poly', '') = '' or coalesce(p.data->>'wPoly', '') in ('second', 'ok', 'yes'))
      and (not paid or coalesce(p_f->>'selfie', '') = '' or p.selfie_ok)
  ), pick as (
    select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and seen
    union all
    (select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and not seen order by boosted desc, km limit left_n)
  ), ins as (
    insert into nikah_views (viewer, target) select p_uid, (pick.p).uid from pick where not pick.seen on conflict do nothing returning 1
  )
  select json_build_object('state', 'ok', 'paid', paid, 'left', case when paid then -1 else greatest(0, left_n - (select count(*) from ins)) end,
    'list', coalesce(json_agg(_lm_nk_open_card(pick.p, me) order by pick.boosted desc,
      case when p_sort = 'new' then extract(epoch from now() - (pick.p).created) else pick.km end), '[]'::json)) into r from pick;
  return r;
end $$;

-- ---------- «Интересна / Интересен»: + the room cap, 30 a day when paid ----------
create or replace function public.lm_nikah_like(p_uid uuid, p_token text, p_to uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; t nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into me from nikah_profiles where uid = p_uid;
  select * into t from nikah_profiles where uid = p_to;
  if me.uid is null or t.uid is null or me.gender = t.gender or _lm_blocked(p_uid, p_to) then return 'closed'; end if;
  if not me.mh_ok then return 'check'; end if;
  if not ((_lm_nk_listed(t) and exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p_to)) or _lm_nk_sees(p_uid, p_to)) then return 'closed'; end if;
  if _lm_nk_open_rooms(p_uid) >= _lm_nk_cap(p_uid) then return 'rooms'; end if;
  if (select count(*) from nikah_likes where from_uid = p_uid and created > now() - interval '1 day') >= (case when _lm_nk_paid(p_uid) then 30 else 10 end) then return 'limit'; end if;
  insert into nikah_likes (from_uid, to_uid) values (p_uid, p_to) on conflict (from_uid, to_uid) do nothing;
  if found then
    perform _lm_nk_note(p_to, 'like', p_uid, null);
    if t.gender = 'f' and not t.self_wali and t.wali_ok then perform _lm_nk_note(t.wali, 'like', p_uid, null); end if;
  end if;
  return 'ok';
end $$;

-- «Да» opens a room (знакомство inside the app); «нет»; «photo» opens my photo to him. The sister's confirmed wali may answer for her.
create or replace function public.lm_nikah_like_answer(p_uid uuid, p_token text, p_id uuid, p_act text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare l nikah_likes; t nikah_profiles; f nikah_profiles; rid uuid; mu uuid; fu uuid;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into l from nikah_likes where id = p_id;
  if l.id is null then return 'none'; end if;
  select * into t from nikah_profiles where uid = l.to_uid;
  select * into f from nikah_profiles where uid = l.from_uid;
  if not (l.to_uid = p_uid or (t.wali = p_uid and t.wali_ok)) then return 'none'; end if;
  if p_act = 'yes' then
    if exists (select 1 from nikah_rooms r where r.like_id = p_id) then return 'ok'; end if;
    if _lm_nk_open_rooms(l.to_uid) >= _lm_nk_cap(l.to_uid) then return 'rooms'; end if;
    update nikah_likes set status = 'yes', photo_ok = true, updated = now() where id = p_id;
    mu := case when t.gender = 'm' then t.uid else f.uid end; fu := case when t.gender = 'f' then t.uid else f.uid end;
    insert into nikah_rooms (m_uid, f_uid, like_id, wali)
      values (mu, fu, p_id, (select case when p.gender = 'f' and not p.self_wali and p.wali_ok then p.wali end from nikah_profiles p where p.uid = fu))
      returning id into rid;
    perform _lm_nk_sys(rid, 'Знакомство открыто. 10 вопросов по очереди, первым отвечает брат. Контакты — только через «Обменяться контактами».');
    perform _lm_nk_note(l.from_uid, 'yes', l.to_uid, rid);
    if p_uid <> l.to_uid then perform _lm_nk_note(l.to_uid, 'yes', p_uid, rid); end if;
  elsif p_act = 'no' then update nikah_likes set status = 'no', updated = now() where id = p_id;
  elsif p_act = 'photo' then update nikah_likes set photo_ok = true, updated = now() where id = p_id;
  else return 'act'; end if;
  return 'ok';
end $$;

-- ---------- rooms ----------
create or replace function public._lm_nk_room_json(r nikah_rooms, u uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', r.id, 'status', r.status, 'stage', r.stage, 'q_idx', r.q_idx, 'q_turn', r.q_turn, 'meet', r.meet,
    'role', case when r.wali = u then 'wali' when r.m_uid = u then 'm' when r.f_uid = u then 'f' end,
    'c_me', case when r.m_uid = u then r.c_m when r.f_uid = u then r.c_f else false end, 'c_n', r.c_m::int + r.c_f::int,
    'contacts', case when r.c_m and r.c_f then json_build_object('m', (select contact from nikah_profiles where uid = r.m_uid), 'f', (select contact from nikah_profiles where uid = r.f_uid)) end,
    'wali_on', r.wali is not null,
    'wali_name', (select split_part(trim(name), ' ', 1) from users where uid = r.wali),
    'wali_read', (select x.last from nikah_reads x where x.room = r.id and x.uid = r.wali),
    'created', r.created, 'last_at', r.last_at, 'closed_at', r.closed_at, 'closed_why', r.closed_why, 'done_at', r.done_at,
    'closed_me', r.closed_by = u,
    'unread', (select count(*) from nikah_msgs m where m.room = r.id and m.id > coalesce((select x.last from nikah_reads x where x.room = r.id and x.uid = u), 0) and m.uid is distinct from u),
    'last', (select json_build_object('body', m.body, 'kind', m.kind, 'me', m.uid = u, 'at', m.created) from nikah_msgs m where m.room = r.id order by m.id desc limit 1),
    'other', (select _lm_nk_open_card(o, me) from nikah_profiles o, nikah_profiles me
        where o.uid = case when r.m_uid = u then r.f_uid when r.f_uid = u then r.m_uid else r.m_uid end and me.uid = case when r.wali = u then r.f_uid else u end),
    'ward', case when r.wali = u then (select json_build_object('uid', p.uid, 'name', split_part(trim(us.name), ' ', 1), 'data', p.data) from nikah_profiles p join users us on us.uid = p.uid where p.uid = r.f_uid) end);
$$;
revoke all on function public._lm_nk_room_json(nikah_rooms, uuid) from public, anon, authenticated;

-- «Знакомства»: my rooms (open first), and the rooms I read as a wali.
create or replace function public.lm_nikah_rooms(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return json_build_object('cap', _lm_nk_cap(p_uid), 'open', _lm_nk_open_rooms(p_uid), 'paid', _lm_nk_paid(p_uid),
    'list', (select coalesce(json_agg(_lm_nk_room_json(r, p_uid) order by (r.status = 'open') desc, r.last_at desc), '[]'::json)
      from nikah_rooms r where (r.m_uid = p_uid or r.f_uid = p_uid or r.wali = p_uid) and r.created > now() - interval '180 days'));
end $$;

-- One room with its messages after p_after (0 = all), and it marks them read.
create or replace function public.lm_nikah_room(p_uid uuid, p_token text, p_id uuid, p_after bigint default 0) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms; msgs json; mx bigint;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null then return null; end if;
  select coalesce(json_agg(json_build_object('id', m.id, 'uid', m.uid, 'kind', m.kind, 'body', m.body, 'q', m.q, 'at', m.created,
      'me', m.uid = p_uid, 'who', case when m.uid is null then '' when m.uid = r.wali then 'wali' when m.uid = r.m_uid then 'm' else 'f' end) order by m.id), '[]'::json), max(m.id)
    into msgs, mx from nikah_msgs m where m.room = p_id and m.id > coalesce(p_after, 0);
  if mx is not null then
    insert into nikah_reads (room, uid, last) values (p_id, p_uid, mx) on conflict (room, uid) do update set last = greatest(nikah_reads.last, excluded.last);
  end if;
  return json_build_object('room', _lm_nk_room_json(r, p_uid), 'msgs', msgs,
    'reads', (select coalesce(json_object_agg(x.uid, x.last), '{}'::json) from nikah_reads x where x.room = p_id));
end $$;

-- A message. The one whose turn it is answers the question on the table; the others may write too.
create or replace function public.lm_nikah_say(p_uid uuid, p_token text, p_id uuid, p_body text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms; b text; q int; turn_uid uuid; o uuid;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null then return 'none'; end if;
  if r.status <> 'open' then return 'closed'; end if;
  b := left(trim(coalesce(p_body, '')), 700);
  if b = '' then return 'empty'; end if;
  if _lm_nk_has_contact(b) and not (r.c_m and r.c_f) then return 'contact'; end if;
  if (select count(*) from nikah_msgs m where m.room = p_id and m.uid = p_uid and m.created > now() - interval '1 day') >= 60 then return 'limit'; end if;
  turn_uid := case when r.q_turn = 0 then r.m_uid else r.f_uid end;
  if r.q_idx < 10 and p_uid = turn_uid then
    q := r.q_idx;
    if r.q_turn = 0 then update nikah_rooms set q_turn = 1 where id = p_id; else update nikah_rooms set q_turn = 0, q_idx = q_idx + 1 where id = p_id; end if;
  end if;
  insert into nikah_msgs (room, uid, body, q) values (p_id, p_uid, b, q);
  update nikah_rooms set last_at = now() where id = p_id;
  o := case when p_uid = r.m_uid then r.f_uid else r.m_uid end;
  if p_uid = r.wali then perform _lm_nk_note(r.m_uid, 'wali', p_uid, p_id); perform _lm_nk_note(r.f_uid, 'wali', p_uid, p_id);
  else perform _lm_nk_note(o, 'msg', p_uid, p_id); if r.wali is not null and p_uid <> r.wali then perform _lm_nk_note(r.wali, 'msg', p_uid, p_id); end if; end if;
  return 'ok';
end $$;

-- «Обменяться контактами»: pressed by both → the contacts open in the room.
create or replace function public.lm_nikah_contact(p_uid uuid, p_token text, p_id uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null or r.status <> 'open' or r.wali = p_uid then return null; end if;
  if (select contact from nikah_profiles where uid = p_uid) = '' then return json_build_object('state', 'nocontact'); end if;
  if p_uid = r.m_uid then update nikah_rooms set c_m = true where id = p_id; else update nikah_rooms set c_f = true where id = p_id; end if;
  select * into r from nikah_rooms where id = p_id;
  if r.c_m and r.c_f then
    perform _lm_nk_sys(p_id, 'Вы обоюдно решили обменяться контактами. Они теперь видны здесь.');
    perform _lm_nk_note(r.m_uid, 'contact', p_uid, p_id); perform _lm_nk_note(r.f_uid, 'contact', p_uid, p_id);
  else
    perform _lm_nk_note(case when p_uid = r.m_uid then r.f_uid else r.m_uid end, 'contact_ask', p_uid, p_id);
  end if;
  return json_build_object('state', 'ok', 'c_n', r.c_m::int + r.c_f::int, 'room', _lm_nk_room_json(r, p_uid));
end $$;

-- The stage of the pair: talk → meet → istikhara → nikah → done («Мы заключили никах»: both profiles close, other rooms close).
create or replace function public.lm_nikah_stage(p_uid uuid, p_token text, p_id uuid, p_stage text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms; x record;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null or r.status <> 'open' then return 'none'; end if;
  if p_stage = 'done' then
    update nikah_rooms set status = 'done', done_at = now(), last_at = now() where id = p_id;
    update nikah_profiles set active = false, open = false, updated = now() where uid in (r.m_uid, r.f_uid);
    for x in select id from nikah_rooms where status = 'open' and id <> p_id and (m_uid in (r.m_uid, r.f_uid) or f_uid in (r.m_uid, r.f_uid)) loop
      update nikah_rooms set status = 'closed', closed_at = now(), closed_why = 'nikah' where id = x.id;
      perform _lm_nk_sys(x.id, 'Знакомство закрыто: один из вас заключил никах. Пусть Аллах даст вам благо в другом.');
    end loop;
    perform _lm_nk_sys(p_id, 'Баракаллаху лякума ва барака алейкума ва джамаа байнакума фи хайр. Вы заключили никах!');
    perform _lm_nk_note(r.m_uid, 'done', p_uid, p_id); perform _lm_nk_note(r.f_uid, 'done', p_uid, p_id);
    if r.wali is not null then perform _lm_nk_note(r.wali, 'done', p_uid, p_id); end if;
    return 'ok';
  end if;
  if p_stage not in ('talk', 'meet', 'istikhara', 'nikah') then return 'act'; end if;
  update nikah_rooms set stage = p_stage, last_at = now() where id = p_id;
  perform _lm_nk_sys(p_id, case p_stage when 'meet' then 'Этап: встреча семей.' when 'istikhara' then 'Этап: истихара. Оба делают намаз-истихару и слушают сердце.'
    when 'nikah' then 'Этап: никах. Чек-лист — в «Этапах».' else 'Этап: знакомство.' end);
  perform _lm_nk_note(case when p_uid = r.m_uid then r.f_uid else r.m_uid end, 'stage', p_uid, p_id);
  if r.wali is not null and p_uid <> r.wali then perform _lm_nk_note(r.wali, 'stage', p_uid, p_id); end if;
  return 'ok';
end $$;

-- The meeting of the families: 'set' (a date and a place; the others confirm), 'ok' (I agree; the wali's «Одобряю встречу»).
create or replace function public.lm_nikah_meet(p_uid uuid, p_token text, p_id uuid, p_act text, p_when text default '', p_place text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms; m jsonb; k text;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null or r.status <> 'open' then return null; end if;
  k := case when p_uid = r.wali then 'ok_w' when p_uid = r.m_uid then 'ok_m' else 'ok_f' end;
  if p_act = 'set' then
    m := jsonb_build_object('when', left(trim(coalesce(p_when, '')), 60), 'place', left(trim(coalesce(p_place, '')), 120), 'by', p_uid, 'ok_m', false, 'ok_f', false, 'ok_w', false) || jsonb_build_object(k, true);
    update nikah_rooms set meet = m, stage = case when stage = 'talk' then 'meet' else stage end, last_at = now() where id = p_id;
    perform _lm_nk_sys(p_id, 'Предложена встреча семей: ' || (m->>'when') || case when m->>'place' <> '' then ', ' || (m->>'place') else '' end);
  elsif p_act = 'ok' then
    update nikah_rooms set meet = meet || jsonb_build_object(k, true), last_at = now() where id = p_id;
    perform _lm_nk_sys(p_id, case when p_uid = r.wali then 'Вали одобрил встречу.' else 'Встреча подтверждена.' end);
  else return null; end if;
  perform _lm_nk_note(r.m_uid, 'meet', p_uid, p_id); perform _lm_nk_note(r.f_uid, 'meet', p_uid, p_id);
  if r.wali is not null then perform _lm_nk_note(r.wali, 'meet', p_uid, p_id); end if;
  select * into r from nikah_rooms where id = p_id;
  return _lm_nk_room_json(r, p_uid);
end $$;

-- «Не сложилось»: the room closes with a kind line; the other side learns only that.
create or replace function public.lm_nikah_close(p_uid uuid, p_token text, p_id uuid, p_why text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare r nikah_rooms;
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  r := _lm_nk_room_of(p_id, p_uid);
  if r.id is null or r.status <> 'open' then return false; end if;
  update nikah_rooms set status = 'closed', closed_at = now(), closed_by = p_uid, closed_why = left(trim(coalesce(p_why, '')), 40), last_at = now() where id = p_id;
  perform _lm_nk_sys(p_id, 'Знакомство завершено. Пусть Аллах даст каждому из вас лучшее.');
  perform _lm_nk_note(case when p_uid = r.m_uid then r.f_uid else r.m_uid end, 'close', p_uid, p_id);
  if r.wali is not null and p_uid <> r.wali then perform _lm_nk_note(r.wali, 'close', p_uid, p_id); end if;
  return true;
end $$;

-- ---------- «Ручаюсь»: a person from a shared circle vouches ----------
create or replace function public.lm_nikah_vouch(p_uid uuid, p_token text, p_target uuid, p_on boolean default true) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return -1; end if;
  if p_target = p_uid then return -1; end if;
  if p_on then
    if cardinality(_lm_shared(p_uid, p_target)) = 0 then return -2; end if;
    insert into nikah_vouch (voucher, target) values (p_uid, p_target) on conflict do nothing;
  else delete from nikah_vouch where voucher = p_uid and target = p_target; end if;
  return (select count(*) from nikah_vouch where target = p_target);
end $$;

-- ---------- «Кто смотрел» (7 days; the list when paid), «Поднять» ----------
create or replace function public.lm_nikah_views_me(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into me from nikah_profiles where uid = p_uid;
  return json_build_object('n', (select count(*) from nikah_views v where v.target = p_uid and v.first_day > current_date - 7),
    'paid', _lm_nk_paid(p_uid),
    'list', case when _lm_nk_paid(p_uid) then (select coalesce(json_agg(_lm_nk_open_card(p, me) order by v.first_day desc), '[]'::json)
      from nikah_views v join nikah_profiles p on p.uid = v.viewer where v.target = p_uid and v.first_day > current_date - 7 and _lm_nk_shown(p) and not _lm_blocked(p_uid, p.uid)) else '[]'::json end);
end $$;

create or replace function public.lm_nikah_boost(p_uid uuid, p_token text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if not _lm_nk_paid(p_uid) then return 'paid'; end if;
  if exists (select 1 from nikah_profiles where uid = p_uid and boost_at > now() - interval '1 day') then return 'wait'; end if;
  update nikah_profiles set boost_at = now() where uid = p_uid;
  return 'ok';
end $$;

-- The 3 free days of the tariff live on the server too (the limits are checked here): once per person.
create or replace function public.lm_nikah_trial(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  insert into svc_grants (uid, svc, until, source) values (p_uid, 'nikah', now() + interval '3 days', 'trial') on conflict (uid, source) do nothing;
  return found;
end $$;

-- ---------- «Сегодня» in one call ----------
create or replace function public.lm_nikah_today(p_uid uuid, p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; r json;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into me from nikah_profiles where uid = p_uid;
  return json_build_object(
    'has', me.uid is not null,
    'paid', _lm_nk_paid(p_uid),
    'likes_new', (select count(*) from nikah_likes l join nikah_profiles t on t.uid = l.to_uid where (l.to_uid = p_uid or (t.wali = p_uid and t.wali_ok)) and l.status = 'new' and not _lm_blocked(l.to_uid, l.from_uid)),
    'yes_new', (select count(*) from nikah_likes l where l.from_uid = p_uid and l.status = 'yes' and l.updated > now() - interval '3 days'),
    'unread', (select count(*) from nikah_msgs m join nikah_rooms rr on rr.id = m.room where rr.status = 'open' and (rr.m_uid = p_uid or rr.f_uid = p_uid or rr.wali = p_uid)
        and m.uid is distinct from p_uid and m.id > coalesce((select x.last from nikah_reads x where x.room = rr.id and x.uid = p_uid), 0)),
    'rooms', (select coalesce(json_agg(_lm_nk_room_json(rr, p_uid) order by rr.last_at desc), '[]'::json) from nikah_rooms rr where rr.status = 'open' and (rr.m_uid = p_uid or rr.f_uid = p_uid or rr.wali = p_uid)),
    'views7', (select count(*) from nikah_views v where v.target = p_uid and v.first_day > current_date - 7),
    'pairs', (select count(*) from nikah_rooms where status = 'done'),
    'listed', (select count(*) from nikah_profiles p where _lm_nk_listed(p)),
    'wards', (select count(*) from nikah_profiles p where p.wali = p_uid and p.wali_ok),
    'left', case when _lm_nk_paid(p_uid) then -1 else greatest(0, 10 - (select count(*) from nikah_views where viewer = p_uid and first_day = current_date)) end,
    'new_cards', case when me.uid is null or me.lat is null or me.consent is null then '[]'::json else
      (select coalesce(json_agg(_lm_nk_open_card(p, me) order by (p.boost_at > now() - interval '1 day') desc, _lm_nk_km(me.lat, me.lng, p.lat, p.lng)), '[]'::json) from (
        select p.* from nikah_profiles p where p.uid <> p_uid and p.gender <> me.gender and _lm_nk_listed(p) and not _lm_blocked(p_uid, p.uid)
          and exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p.uid)
          and not exists (select 1 from nikah_hidden h where (h.viewer = p_uid and h.target = p.uid) or (h.viewer = p.uid and h.target = p_uid))
          and not exists (select 1 from nikah_likes l where l.from_uid = p_uid and l.to_uid = p.uid)
        order by p.created desc limit 3) p) end);
end $$;

-- Anonymous numbers for the landing: pairs and profiles.
create or replace function public.lm_nikah_stats() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('pairs', (select count(*) from nikah_rooms where status = 'done'), 'listed', (select count(*) from nikah_profiles p where _lm_nk_listed(p)));
$$;

-- lm_nikah_mine2 (nikah-mh.sql) + 'selfie'.
create or replace function public.lm_nikah_mine2(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('self_wali', p.self_wali, 'open', p.open, 'photo', p.photo, 'pic', p.pic, 'contact', p.contact,
    'consent', p.consent is not null, 'place', p.lat is not null, 'listed', _lm_nk_listed(p), 'selfie', p.selfie_ok,
    'mh', case when p.mh_ok then 'ok'
      when (select i.decision from mh_items i where i.src = 'nikah' and i.who = p.uid order by i.id desc limit 1) = 'fake' then 'fake'
      when p.mh_hold and exists (select 1 from mh_items i where i.src = 'nikah' and i.ref in (_lm_nk_ver(p), _lm_nk_ver(p) || ':r') and i.status <> 'wait') then 'hold' else 'wait' end,
    'mh_fix', case when not p.mh_ok and p.mh_hold then (select i.fix from mh_items i where i.src = 'nikah' and i.who = p.uid and i.fix <> '' order by i.id desc limit 1) end,
    'mh_at', p.updated)
    from nikah_profiles p where p.uid = p_uid);
end $$;

-- ---------- the selfie check (api/ask.js op=nkselfie): the server reads the profile photo and writes the verdict ----------
create or replace function public.lm_nikah_selfie_pic(p_uid uuid, p_token text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select pic from nikah_profiles where uid = p_uid);
end $$;
create or replace function public.lm_nikah_selfie_set(p_uid uuid, p_token text, p_secret text, p_ok boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not _lm_secret_ok(p_secret) then return false; end if;
  update nikah_profiles set selfie_ok = p_ok where uid = p_uid;
  return found;
end $$;
-- A new photo drops the confirmation.
create or replace function public._lm_nk_selfie_reset() returns trigger
language plpgsql as $$
begin
  if new.pic is distinct from old.pic then new.selfie_ok := false; end if;
  return new;
end $$;
drop trigger if exists nk_selfie_reset on public.nikah_profiles;
create trigger nk_selfie_reset before update of pic on public.nikah_profiles for each row execute function public._lm_nk_selfie_reset();

-- ---------- pushes (api/push-tick.js) and the 14-day silence ----------
create or replace function public.lm_nikah_push(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare out json;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  -- one line per person and kind: «3 новых сообщения» rather than three pushes
  with n as (
    select to_uid, kind, count(*) as n, max(room::text) as room, max(id) as mid from nikah_notes
    where not pushed and created > now() - interval '1 day' group by to_uid, kind
  )
  select coalesce(json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs, 'k', n.kind, 'n', n.n, 'room', n.room,
      'gender', (select gender from nikah_profiles where uid = n.to_uid))), '[]'::json) into out
  from n join push_subs s on s.uid = n.to_uid;
  update nikah_notes set pushed = true where not pushed;
  return out;
end $$;

-- Rooms silent for 14 days close by themselves; a reminder goes 2 days before.
create or replace function public.lm_nikah_tick(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare n_closed int := 0; n_warn int := 0; r record;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for r in select id, m_uid, f_uid from nikah_rooms where status = 'open' and last_at < now() - interval '14 days' limit 50 loop
    update nikah_rooms set status = 'closed', closed_at = now(), closed_why = 'silence', last_at = now() where id = r.id;
    perform _lm_nk_sys(r.id, 'Знакомство закрыто: 14 дней тишины.');
    perform _lm_nk_note(r.m_uid, 'close', null, r.id); perform _lm_nk_note(r.f_uid, 'close', null, r.id);
    n_closed := n_closed + 1;
  end loop;
  for r in select id, m_uid, f_uid from nikah_rooms rr where status = 'open' and last_at < now() - interval '12 days'
      and not exists (select 1 from nikah_notes x where x.room = rr.id and x.kind = 'silence' and x.created > rr.last_at) limit 50 loop
    perform _lm_nk_note(r.m_uid, 'silence', null, r.id); perform _lm_nk_note(r.f_uid, 'silence', null, r.id);
    n_warn := n_warn + 1;
  end loop;
  return json_build_object('closed', n_closed, 'warned', n_warn);
end $$;

-- ---------- Мухтасиб / владелец: the numbers ----------
create or replace function public.lm_admin_nikah_rooms() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object('open', (select count(*) from nikah_rooms where status = 'open'), 'closed', (select count(*) from nikah_rooms where status = 'closed'),
    'done', (select count(*) from nikah_rooms where status = 'done'), 'msgs7', (select count(*) from nikah_msgs where created > now() - interval '7 days'),
    'paid', (select count(distinct uid) from svc_grants where svc in ('nikah', 'all', 'family', 'allm') and until > now()));
end $$;

revoke all on function public.lm_nikah_near2(uuid, text, int, jsonb, text), public.lm_nikah_like(uuid, text, uuid), public.lm_nikah_like_answer(uuid, text, uuid, text),
  public.lm_nikah_rooms(uuid, text), public.lm_nikah_room(uuid, text, uuid, bigint), public.lm_nikah_say(uuid, text, uuid, text), public.lm_nikah_contact(uuid, text, uuid),
  public.lm_nikah_stage(uuid, text, uuid, text), public.lm_nikah_meet(uuid, text, uuid, text, text, text), public.lm_nikah_close(uuid, text, uuid, text),
  public.lm_nikah_vouch(uuid, text, uuid, boolean), public.lm_nikah_views_me(uuid, text), public.lm_nikah_boost(uuid, text), public.lm_nikah_today(uuid, text),
  public.lm_nikah_stats(), public.lm_nikah_selfie_pic(uuid, text), public.lm_nikah_selfie_set(uuid, text, text, boolean), public.lm_nikah_push(text), public.lm_nikah_tick(text),
  public.lm_nikah_trial(uuid, text), public.lm_admin_nikah_rooms() from public;
grant execute on function public.lm_nikah_near2(uuid, text, int, jsonb, text), public.lm_nikah_like(uuid, text, uuid), public.lm_nikah_like_answer(uuid, text, uuid, text),
  public.lm_nikah_rooms(uuid, text), public.lm_nikah_room(uuid, text, uuid, bigint), public.lm_nikah_say(uuid, text, uuid, text), public.lm_nikah_contact(uuid, text, uuid),
  public.lm_nikah_stage(uuid, text, uuid, text), public.lm_nikah_meet(uuid, text, uuid, text, text, text), public.lm_nikah_close(uuid, text, uuid, text),
  public.lm_nikah_vouch(uuid, text, uuid, boolean), public.lm_nikah_views_me(uuid, text), public.lm_nikah_boost(uuid, text), public.lm_nikah_today(uuid, text),
  public.lm_nikah_stats(), public.lm_nikah_selfie_pic(uuid, text), public.lm_nikah_selfie_set(uuid, text, text, boolean), public.lm_nikah_push(text), public.lm_nikah_tick(text),
  public.lm_nikah_trial(uuid, text) to anon, authenticated;
grant execute on function public.lm_admin_nikah_rooms() to authenticated;

select 'nikah-app ready' as status, (select count(*) from public.nikah_rooms) as rooms, (select count(*) from public.nikah_profiles p where _lm_nk_listed(p)) as listed;
