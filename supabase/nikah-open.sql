-- Living Muslim: Никах v2 (макет утверждён 05.12.2026).
-- 1) A sister decides herself whether she searches with a wali («Со мной вали / Решаю сама»).
-- 2) A deeper profile (5 steps) and «Кого ищу».
-- 3) «Рядом с тобой»: a person who switched on «показывать поблизости» is seen by the other gender nearby, only by
--    people with a filled profile who agreed to the rules (GDPR consent). Distance by city, never the exact place.
--    10 new profiles a day. Nobody writes to anyone: «Интересна/Интересен» goes to the person (and her wali, if any);
--    contacts open after «да». Hide and report on every profile; reports go to the owner.
-- 4) A photo by the person's choice: none / blurred until they open it to one person / seen by everyone.
-- Run once in Supabase SQL Editor after nikah.sql, nikah-country.sql, nikah-wali-link.sql and admin.sql. Safe to run again.

alter table public.nikah_profiles add column if not exists self_wali boolean not null default false;
alter table public.nikah_profiles add column if not exists open boolean not null default false;
alter table public.nikah_profiles add column if not exists lat real;
alter table public.nikah_profiles add column if not exists lng real;
alter table public.nikah_profiles add column if not exists photo text not null default 'none';
alter table public.nikah_profiles add column if not exists pic text;
alter table public.nikah_profiles add column if not exists pic_blur text;
alter table public.nikah_profiles add column if not exists contact text not null default '';
alter table public.nikah_profiles add column if not exists consent timestamptz;
do $$ begin
  alter table public.nikah_profiles add constraint nikah_photo_ok check (photo in ('none', 'blur', 'open'));
exception when duplicate_object then null; end $$;

create table if not exists public.nikah_views (
  viewer uuid not null references public.users(uid) on delete cascade,
  target uuid not null references public.nikah_profiles(uid) on delete cascade,
  first_day date not null default current_date,
  primary key (viewer, target)
);
create table if not exists public.nikah_hidden (
  viewer uuid not null references public.users(uid) on delete cascade,
  target uuid not null references public.users(uid) on delete cascade,
  primary key (viewer, target)
);
create table if not exists public.nikah_likes (
  id uuid primary key default gen_random_uuid(),
  from_uid uuid not null references public.nikah_profiles(uid) on delete cascade,
  to_uid uuid not null references public.nikah_profiles(uid) on delete cascade,
  status text not null default 'new' check (status in ('new', 'yes', 'no')),
  photo_ok boolean not null default false,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  unique (from_uid, to_uid)
);
create index if not exists nikah_likes_to on public.nikah_likes (to_uid, status);
create table if not exists public.nikah_reports (
  id uuid primary key default gen_random_uuid(),
  from_uid uuid not null references public.users(uid) on delete cascade,
  target uuid not null references public.users(uid) on delete cascade,
  reason text not null default '' check (length(reason) <= 300),
  status text not null default 'new' check (status in ('new', 'done')),
  created timestamptz not null default now()
);
alter table public.nikah_views enable row level security;
alter table public.nikah_hidden enable row level security;
alter table public.nikah_likes enable row level security;
alter table public.nikah_reports enable row level security;
revoke all on public.nikah_views, public.nikah_hidden, public.nikah_likes, public.nikah_reports from anon, authenticated;

-- The profile's fields: short texts only, never more than the form offers.
create or replace function public._lm_nk_data(p jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, left(trim(p->>k), 80)) filter (where p ? k and coalesce(p->>k, '') <> ''), '{}'::jsonb)
  from unnest(array['age', 'country', 'city', 'prayer', 'madhab', 'kids', 'move', 'work',
    'height', 'marital', 'have', 'origin', 'langs', 'quran', 'dress', 'edu', 'traits',
    'wAgeFrom', 'wAgeTo', 'wDist', 'wValues', 'wKids', 'wWork', 'wPoly', 'wChild']) k;
$$;

-- Can v see the profile of o (circles, trusted people, the wali)? A sister without a confirmed wali only if she decides herself.
create or replace function public._lm_nk_sees(v uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from nikah_profiles p where p.uid = o and p.active and (p.gender = 'm' or p.wali_ok or p.self_wali) and v <> o
      and not _lm_blocked(v, o)
      and (v = any(p.shared) or v = p.wali
        or exists (select 1 from members a join members b on b.code = a.code and b.uid = v where a.uid = o and a.code = any(p.circles)))
  );
$$;
revoke all on function public._lm_nk_sees(uuid, uuid) from public, anon, authenticated;

-- Shown in the catalogue: open, active, seen-able (a sister: wali confirmed or decides herself), with a place.
create or replace function public._lm_nk_listed(p nikah_profiles) returns boolean
language sql stable as $$
  select p.open and p.active and (p.gender = 'm' or p.wali_ok or p.self_wali) and p.lat is not null and p.lng is not null;
$$;

create or replace function public._lm_nk_km(a1 real, o1 real, a2 real, o2 real) returns int
language sql immutable as $$
  select round(2 * 6371 * asin(sqrt(power(sin(radians(a2 - a1) / 2), 2) + cos(radians(a1)) * cos(radians(a2)) * power(sin(radians(o2 - o1) / 2), 2))))::int;
$$;
-- «≈ 5 км»: rounded so the place can't be worked out.
create or replace function public._lm_nk_about_km(k int) returns int
language sql immutable as $$ select case when k < 10 then greatest(1, k) when k < 100 then (round(k / 5.0) * 5)::int else (round(k / 10.0) * 10)::int end; $$;

-- p: gender, data, about, circles, shared, wali, wali_rel, active, self_wali, open, lat, lng, photo, contact
create or replace function public.lm_nikah_save(p_uid uuid, p_token text, p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare g text := p->>'gender'; w uuid := nullif(p->>'wali', '')::uuid; cs text[]; sh uuid[];
  ph text := coalesce(nullif(p->>'photo', ''), 'none'); la real := round(((p->>'lat')::numeric), 2); lo real := round(((p->>'lng')::numeric), 2);
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if g not in ('m', 'f') then return 'gender'; end if;
  if ph not in ('none', 'blur', 'open') then ph := 'none'; end if;
  if w = p_uid then return 'wali_self'; end if;
  if w is not null and not exists (select 1 from users where uid = w) then return 'wali_none'; end if;
  if la is not null and (la < -90 or la > 90 or lo is null or lo < -180 or lo > 180) then la := null; lo := null; end if;
  select coalesce(array_agg(c), '{}') into cs from jsonb_array_elements_text(coalesce(p->'circles', '[]'::jsonb)) c
    where exists (select 1 from members where code = c and uid = p_uid);
  select coalesce(array_agg(distinct s::uuid), '{}') into sh from (select s from jsonb_array_elements_text(coalesce(p->'shared', '[]'::jsonb)) s limit 5) q
    where exists (select 1 from users where uid = s::uuid) and s::uuid <> p_uid;
  insert into nikah_profiles (uid, gender, data, about, circles, shared, wali, wali_rel, wali_ok, active, self_wali, open, lat, lng, photo, contact)
  values (p_uid, g, _lm_nk_data(p->'data'), left(trim(coalesce(p->>'about', '')), 300), cs, sh, w, left(trim(coalesce(p->>'wali_rel', '')), 20), false,
    coalesce((p->>'active')::boolean, true), g = 'f' and coalesce((p->>'self_wali')::boolean, false), coalesce((p->>'open')::boolean, false), la, lo, ph,
    left(trim(coalesce(p->>'contact', '')), 120))
  on conflict (uid) do update set gender = excluded.gender, data = excluded.data, about = excluded.about, circles = excluded.circles,
    shared = excluded.shared, wali = excluded.wali, wali_rel = excluded.wali_rel, active = excluded.active, self_wali = excluded.self_wali,
    open = excluded.open, lat = coalesce(excluded.lat, nikah_profiles.lat), lng = coalesce(excluded.lng, nikah_profiles.lng), photo = excluded.photo,
    contact = excluded.contact, updated = now(),
    wali_ok = case when nikah_profiles.wali is not distinct from excluded.wali then nikah_profiles.wali_ok else false end;
  return 'ok';
end $$;

-- The about line may now be up to 300 letters.
do $$ begin
  alter table public.nikah_profiles drop constraint if exists nikah_profiles_about_check;
  alter table public.nikah_profiles add constraint nikah_profiles_about_check check (length(about) <= 300);
exception when others then null; end $$;

-- My photo: a small full picture and a tiny blurred one (both made on the phone); null removes it.
create or replace function public.lm_nikah_pic(p_uid uuid, p_token text, p_full text, p_blur text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p_full is not null and (length(p_full) > 160000 or p_full not like 'data:image/jpeg;base64,%') then return 'size'; end if;
  if p_blur is not null and (length(p_blur) > 8000 or p_blur not like 'data:image/jpeg;base64,%') then return 'size'; end if;
  update nikah_profiles set pic = p_full, pic_blur = case when p_full is null then null else p_blur end,
    photo = case when p_full is null then 'none' else photo end, updated = now() where uid = p_uid;
  return case when found then 'ok' else 'none' end;
end $$;

-- My own extra fields (the rest comes from lm_nikah_me).
create or replace function public.lm_nikah_mine2(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('self_wali', p.self_wali, 'open', p.open, 'photo', p.photo, 'pic', p.pic, 'contact', p.contact,
    'consent', p.consent is not null, 'place', p.lat is not null, 'listed', _lm_nk_listed(p))
    from nikah_profiles p where p.uid = p_uid);
end $$;

create or replace function public.lm_nikah_consent(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update nikah_profiles set consent = now() where uid = p_uid;
  return found;
end $$;

-- A card of o for v: the profile, ≈ km, and the photo as o allows it to v.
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
    'contact', case when exists (select 1 from nikah_likes l where l.status = 'yes' and ((l.from_uid = v.uid and l.to_uid = p.uid) or (l.from_uid = p.uid and l.to_uid = v.uid))) then p.contact else '' end);
$$;
revoke all on function public._lm_nk_open_card(nikah_profiles, nikah_profiles) from public, anon, authenticated;

-- «Рядом с тобой»: the profiles already opened before, plus up to 10 new ones a day, nearest first.
create or replace function public.lm_nikah_near(p_uid uuid, p_token text, p_km int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; left_n int; r json;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('state', 'auth'); end if;
  select * into me from nikah_profiles where uid = p_uid;
  if me.uid is null or coalesce(me.data->>'age', '') = '' or coalesce(me.data->>'city', '') = '' or coalesce(me.data->>'prayer', '') = '' then return json_build_object('state', 'profile'); end if;
  if me.lat is null then return json_build_object('state', 'place'); end if;
  if me.consent is null then return json_build_object('state', 'consent'); end if;
  left_n := greatest(0, 10 - (select count(*) from nikah_views where viewer = p_uid and first_day = current_date));
  with c as (
    select p, _lm_nk_km(me.lat, me.lng, p.lat, p.lng) as km, exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p.uid) as seen
    from nikah_profiles p
    where p.uid <> p_uid and p.gender <> me.gender and _lm_nk_listed(p) and not _lm_blocked(p_uid, p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p_uid and h.target = p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p.uid and h.target = p_uid)
      -- a brother looking for a second wife never sees a sister who answered «not ready to be a second wife», and back
      and not (coalesce(me.data->>'wPoly', '') = 'second' and coalesce(p.data->>'wPoly', '') = 'no')
      and not (coalesce(p.data->>'wPoly', '') = 'second' and coalesce(me.data->>'wPoly', '') = 'no')
  ), pick as (
    select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and seen
    union all
    (select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and not seen order by km limit left_n)
  ), ins as (
    insert into nikah_views (viewer, target) select p_uid, (pick.p).uid from pick where not pick.seen on conflict do nothing returning 1
  )
  select json_build_object('state', 'ok', 'left', greatest(0, left_n - (select count(*) from ins)),
    'list', coalesce(json_agg(_lm_nk_open_card(pick.p, me) order by pick.km), '[]'::json)) into r from pick;
  return r;
end $$;

-- «Интересна / Интересен».
create or replace function public.lm_nikah_like(p_uid uuid, p_token text, p_to uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; t nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into me from nikah_profiles where uid = p_uid;
  select * into t from nikah_profiles where uid = p_to;
  if me.uid is null or t.uid is null or me.gender = t.gender or _lm_blocked(p_uid, p_to) then return 'closed'; end if;
  if not ((_lm_nk_listed(t) and exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p_to)) or _lm_nk_sees(p_uid, p_to)) then return 'closed'; end if;
  if (select count(*) from nikah_likes where from_uid = p_uid and created > now() - interval '1 day') >= 10 then return 'limit'; end if;
  insert into nikah_likes (from_uid, to_uid) values (p_uid, p_to) on conflict (from_uid, to_uid) do nothing;
  return 'ok';
end $$;

-- The person (or her confirmed wali) answers: yes (contacts open both ways), no, or photo (open my photo to him).
create or replace function public.lm_nikah_like_answer(p_uid uuid, p_token text, p_id uuid, p_act text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare l nikah_likes; t nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into l from nikah_likes where id = p_id;
  if l.id is null then return 'none'; end if;
  select * into t from nikah_profiles where uid = l.to_uid;
  if not (l.to_uid = p_uid or (t.wali = p_uid and t.wali_ok)) then return 'none'; end if;
  if p_act = 'yes' then update nikah_likes set status = 'yes', photo_ok = true, updated = now() where id = p_id;
  elsif p_act = 'no' then update nikah_likes set status = 'no', updated = now() where id = p_id;
  elsif p_act = 'photo' then update nikah_likes set photo_ok = true, updated = now() where id = p_id;
  else return 'act'; end if;
  return 'ok';
end $$;

-- Interest to me (or to the one I am a confirmed wali for) and what I sent.
create or replace function public.lm_nikah_likes(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare me nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into me from nikah_profiles where uid = p_uid;
  return json_build_object(
    'in', (select coalesce(json_agg(json_build_object('id', l.id, 'status', l.status, 'photo_ok', l.photo_ok, 'created', l.created,
        'for', case when l.to_uid = p_uid then '' else (select split_part(trim(name), ' ', 1) from users where uid = l.to_uid) end,
        'card', _lm_nk_open_card(f, t)) order by l.created desc), '[]'::json)
      from nikah_likes l join nikah_profiles f on f.uid = l.from_uid join nikah_profiles t on t.uid = l.to_uid
      where (l.to_uid = p_uid or (t.wali = p_uid and t.wali_ok)) and l.status <> 'no' and not _lm_blocked(l.to_uid, l.from_uid)),
    'out', (select coalesce(json_agg(json_build_object('id', l.id, 'status', case when l.status = 'no' then 'new' else l.status end, 'created', l.created,
        'card', _lm_nk_open_card(t, f)) order by l.created desc), '[]'::json)
      from nikah_likes l join nikah_profiles t on t.uid = l.to_uid join nikah_profiles f on f.uid = l.from_uid
      where l.from_uid = p_uid and l.created > now() - interval '120 days'));
end $$;

create or replace function public.lm_nikah_hide(p_uid uuid, p_token text, p_other uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  insert into nikah_hidden (viewer, target) values (p_uid, p_other) on conflict do nothing;
  return true;
end $$;

create or replace function public.lm_nikah_report(p_uid uuid, p_token text, p_other uuid, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if (select count(*) from nikah_reports where from_uid = p_uid and created > now() - interval '1 day') >= 10 then return false; end if;
  insert into nikah_reports (from_uid, target, reason) values (p_uid, p_other, left(trim(coalesce(p_reason, '')), 300));
  insert into nikah_hidden (viewer, target) values (p_uid, p_other) on conflict do nothing;
  return true;
end $$;

-- «Для владельца» → Никах: numbers and the reports.
create or replace function public.lm_admin_nikah() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'profiles', (select count(*) from nikah_profiles),
    'listed', (select count(*) from nikah_profiles p where _lm_nk_listed(p)),
    'sisters', (select count(*) from nikah_profiles p where _lm_nk_listed(p) and p.gender = 'f'),
    'likes7', (select count(*) from nikah_likes where created > now() - interval '7 days'),
    'yes7', (select count(*) from nikah_likes where status = 'yes' and updated > now() - interval '7 days'),
    'reports', (select coalesce(json_agg(json_build_object('id', r.id, 'reason', r.reason, 'created', r.created,
        'target', r.target, 'name', u.name, 'gender', p.gender, 'data', p.data, 'about', p.about, 'open', coalesce(p.open, false),
        'count', (select count(*) from nikah_reports x where x.target = r.target)) order by r.created desc), '[]'::json)
      from nikah_reports r join users u on u.uid = r.target left join nikah_profiles p on p.uid = r.target where r.status = 'new'));
end $$;

-- 'done' closes a report; 'hide' also takes the profile out of the catalogue and hides it.
create or replace function public.lm_admin_nikah_act(p_id uuid, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t uuid;
begin
  if not _lm_is_admin() then return false; end if;
  select target into t from nikah_reports where id = p_id;
  if t is null then return false; end if;
  if p_act = 'hide' then update nikah_profiles set open = false, active = false, updated = now() where uid = t; end if;
  update nikah_reports set status = 'done' where target = t and (p_act = 'hide' or id = p_id);
  return true;
end $$;

revoke all on function public.lm_nikah_save(uuid, text, jsonb), public.lm_nikah_pic(uuid, text, text, text), public.lm_nikah_mine2(uuid, text),
  public.lm_nikah_consent(uuid, text), public.lm_nikah_near(uuid, text, int), public.lm_nikah_like(uuid, text, uuid),
  public.lm_nikah_like_answer(uuid, text, uuid, text), public.lm_nikah_likes(uuid, text), public.lm_nikah_hide(uuid, text, uuid),
  public.lm_nikah_report(uuid, text, uuid, text), public.lm_admin_nikah(), public.lm_admin_nikah_act(uuid, text) from public;
grant execute on function public.lm_nikah_save(uuid, text, jsonb), public.lm_nikah_pic(uuid, text, text, text), public.lm_nikah_mine2(uuid, text),
  public.lm_nikah_consent(uuid, text), public.lm_nikah_near(uuid, text, int), public.lm_nikah_like(uuid, text, uuid),
  public.lm_nikah_like_answer(uuid, text, uuid, text), public.lm_nikah_likes(uuid, text), public.lm_nikah_hide(uuid, text, uuid),
  public.lm_nikah_report(uuid, text, uuid, text) to anon, authenticated;
grant execute on function public.lm_admin_nikah(), public.lm_admin_nikah_act(uuid, text) to authenticated;

-- Check: profiles and how many are in the catalogue.
select count(*) as profiles, count(*) filter (where open) as listed from public.nikah_profiles;
