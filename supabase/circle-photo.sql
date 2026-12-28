-- Living Muslim: a picture of the circle (from the collection in the app, one's own photo, or drawn for its name).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Needs schema.sql, nicks.sql, open-circles.sql, rate-guard.sql, circle-leave.sql (all already run).
-- Only adds two new tables and functions, nothing existing is changed. Undo: drop the five functions lm_circle_pic*; the app then shows the icons as before.

-- pic: 'lib:<name>' (a file of the app, public/app/circle-pics) or a small square picture as a data URL (256 px, up to 60 KB).
create table if not exists public.circle_pics (
  code text primary key references public.circles(code) on delete cascade,
  pic text not null,
  at timestamptz not null default clock_timestamp()
);
-- «Нарисовать под название» costs money: how many times a person asked today.
create table if not exists public.circle_pic_draws (
  uid uuid not null references public.users(uid) on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (uid, day)
);
create index if not exists circle_pic_draws_day on public.circle_pic_draws(day);
alter table public.circle_pics enable row level security;
alter table public.circle_pic_draws enable row level security;
revoke all on public.circle_pics, public.circle_pic_draws from public, anon, authenticated;

-- Only the owner of the circle. '' brings the icon back. 'ok' | 'auth' | 'bad'
create or replace function public.lm_circle_pic_set(p_uid uuid, p_token text, p_code text, p_pic text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if not exists (select 1 from circles where code = p_code and owner = p_uid)
    or exists (select 1 from dms where code = p_code) or exists (select 1 from circle_trash where code = p_code) then return 'auth'; end if;
  if coalesce(p_pic, '') = '' then delete from circle_pics where code = p_code; return 'ok'; end if;
  if length(p_pic) > 82000 or not (p_pic ~ '^lib:[a-z0-9]{2,20}$' or p_pic ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$') then return 'bad'; end if;
  insert into circle_pics(code, pic) values (p_code, p_pic)
    on conflict (code) do update set pic = excluded.pic, at = clock_timestamp();
  return 'ok';
end $$;

-- The pictures of my circles: {code: {v, pic}}. p_have = {code: v} is what the phone already has: for those only v comes back.
create or replace function public.lm_circle_pics(p_uid uuid, p_token text, p_have jsonb default '{}'::jsonb) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  return coalesce((select json_object_agg(x.code, case when p_have->>x.code = x.v then json_build_object('v', x.v) else json_build_object('v', x.v, 'pic', x.pic) end)
    from (select c.code, c.pic, (extract(epoch from c.at) * 1000)::bigint::text v from circle_pics c join members m on m.code = c.code and m.uid = p_uid) x), '{}'::json);
end $$;

-- The page of an invitation: whoever holds the code sees the picture. An open circle's code is not a secret between friends,
-- so there only pictures of the collection are shown to those who are not inside.
create or replace function public.lm_circle_pic_face(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select pic from circle_pics p where p.code = lower(trim(p_code))
    and not exists (select 1 from circle_trash t where t.code = p.code)
    and (p.pic like 'lib:%' or not exists (select 1 from circle_open o where o.code = p.code));
$$;

-- «Найти круг»: pictures of the collection for these open circles, {id: pic}.
create or replace function public.lm_circle_pics_open(p_ids uuid[]) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(o.id, p.pic), '{}'::json) from circle_open o join circle_pics p on p.code = o.code
    where o.id = any(p_ids[1:200]) and p.pic like 'lib:%';
$$;

-- Asked by our server (api/_circlepic.js) before it draws. 3 a day for a person, 200 a day for everybody.
-- p_undo: nothing was drawn, the attempt does not count. 'ok' | 'auth' | 'limit' | 'busy'
create or replace function public.lm_circle_pic_draw(p_secret text, p_uid uuid, p_token text, p_undo boolean default false) returns text
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  if not coalesce(_lm_secret_ok(p_secret), false) or p_uid is null or not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p_undo then update circle_pic_draws set n = greatest(n - 1, 0) where uid = p_uid and day = current_date; return 'ok'; end if;
  delete from circle_pic_draws where day < current_date - 7;
  if (select coalesce(sum(n), 0) from circle_pic_draws where day = current_date) >= 200 then return 'busy'; end if;
  insert into circle_pic_draws(uid, n) values (p_uid, 1)
    on conflict (uid, day) do update set n = circle_pic_draws.n + 1 where circle_pic_draws.n < 3 returning n into c;
  return case when c is null then 'limit' else 'ok' end;
end $$;

revoke all on function public.lm_circle_pic_set(uuid, text, text, text), public.lm_circle_pics(uuid, text, jsonb), public.lm_circle_pic_face(text),
  public.lm_circle_pics_open(uuid[]), public.lm_circle_pic_draw(text, uuid, text, boolean) from public;
grant execute on function public.lm_circle_pic_set(uuid, text, text, text), public.lm_circle_pics(uuid, text, jsonb), public.lm_circle_pic_face(text),
  public.lm_circle_pics_open(uuid[]), public.lm_circle_pic_draw(text, uuid, text, boolean) to anon, authenticated;

select 'circle photo ready' as status;
