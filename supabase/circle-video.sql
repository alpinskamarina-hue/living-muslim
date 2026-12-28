-- Living Muslim: camera and screen sharing in the conversations of closed circles, up to 6 people (28.12.2026).
-- Run after circle-calls.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- No existing data is changed or deleted. Every circle stays with voice only until its owner switches «Камера и показ экрана» on.
-- The picture never comes here: like the voice, it goes from phone to phone. The server only knows whose camera is on and who
-- shows the screen, and lets one person at a time show it.

alter table public.circle_talk add column if not exists video boolean not null default false;
alter table public.circle_talk add column if not exists screen text not null default 'all';   -- who may show the screen
alter table public.circle_talk drop constraint if exists circle_talk_screen_check;
alter table public.circle_talk add constraint circle_talk_screen_check check (screen in ('all', 'owner'));
-- The entry (room_seats.dev) whose camera or screen is on. A new entry gets a new dev, so it always begins with both off.
alter table public.room_seats add column if not exists cam_dev text;
alter table public.room_seats add column if not exists scr_dev text;

-- The same function as in circle-calls.sql, plus video, screen, owner and, for every seat, cam and scr.
create or replace function public._lm_room_json(p_room uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'code', r.code, 'starter', r.starter, 'over', r.ended is not null, 'at', r.created,
    'sec', extract(epoch from coalesce(r.ended, now()) - r.created)::int,
    'video', coalesce(t.video, false), 'screen', coalesce(t.screen, 'all'), 'owner', (select owner from circles where code = r.code),
    'seats', coalesce((select jsonb_agg(jsonb_build_object('uid', s.uid, 'dev', s.dev, 'ord', s.ord, 'muted', s.muted,
        'cam', coalesce(t.video and s.cam_dev = s.dev, false), 'scr', coalesce(t.video and s.scr_dev = s.dev, false),
        'name', u.name, 'color', u.color, 'avatar', u.avatar, 'photo', case when u.show_photo then u.photo else '' end) order by s.ord)
      from room_seats s join users u on u.uid = s.uid where s.room = r.id and s.gone is null), '[]'::jsonb))
  from circle_rooms r left join circle_talk t on t.code = r.code where r.id = p_room;
$$;

-- The same function as in circle-calls.sql, plus video and screen.
create or replace function public.lm_room_look(p_uid uuid, p_token text, p_code text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare i uuid; m text; t circle_talk;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  m := _lm_room_may(p_uid, p_code);
  if m = 'closed' then return json_build_object('may', m); end if;
  select id into i from circle_rooms where code = p_code and ended is null;
  if i is not null and not _lm_room_tidy(i) then i := null; end if;
  select * into t from circle_talk where code = p_code;
  return json_build_object('may', m, 'who', coalesce(t.who, 'all'), 'video', coalesce(t.video, false), 'screen', coalesce(t.screen, 'all'),
    'boss', exists (select 1 from circles where code = p_code and owner = p_uid), 'room', case when i is null then null else _lm_room_json(i) end);
end $$;

-- «Созвоны» in the circle's settings: the owner switches the camera and the screen on or off and says who may show the screen.
create or replace function public.lm_room_video_set(p_uid uuid, p_token text, p_code text, p_video boolean, p_screen text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare i uuid;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) or p_video is null or p_screen is null or p_screen not in ('all', 'owner')
    or not exists (select 1 from circles where code = p_code and owner = p_uid) then return false; end if;
  insert into circle_talk(code, video, screen) values (p_code, p_video, p_screen)
    on conflict (code) do update set video = excluded.video, screen = excluded.screen;
  -- a conversation going on right now follows at once
  select id into i from circle_rooms where code = p_code and ended is null for update;
  if i is not null then
    if not p_video then update room_seats set cam_dev = null, scr_dev = null where room = i;
    elsif p_screen = 'owner' then update room_seats set scr_dev = null where room = i and uid <> p_uid; end if;
    perform _lm_room_bell(i);
  end if;
  return true;
end $$;

-- From inside: my camera and my screen are on or off. 'ok'; 'off': not allowed in this circle; 'owner': only the owner shows the
-- screen; 'busy': somebody else is showing his; 'out': this phone is not inside.
create or replace function public.lm_room_show(p_uid uuid, p_token text, p_room uuid, p_dev text, p_cam boolean, p_scr boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
declare r circle_rooms; t circle_talk;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return 'out'; end if;
  select * into r from circle_rooms where id = p_room and ended is null for update; -- two people cannot begin in the same moment
  if r.id is null or not exists (select 1 from members where code = r.code and uid = p_uid)
    or not exists (select 1 from room_seats where room = r.id and uid = p_uid and dev = p_dev and gone is null) then return 'out'; end if;
  if coalesce(p_cam, false) or coalesce(p_scr, false) then
    select * into t from circle_talk where code = r.code;
    if not coalesce(t.video, false) then return 'off'; end if;
  end if;
  if coalesce(p_scr, false) then
    if t.screen = 'owner' and not exists (select 1 from circles where code = r.code and owner = p_uid) then return 'owner'; end if;
    if exists (select 1 from room_seats where room = r.id and uid <> p_uid and gone is null and scr_dev = dev
        and beat > now() - interval '35 seconds') then return 'busy'; end if;
  end if;
  update room_seats set cam_dev = case when p_cam then dev end, scr_dev = case when p_scr then dev end where room = r.id and uid = p_uid;
  -- the card in the chat says who shows the screen, so the whole circle hears about it; the camera matters only inside
  perform _lm_room_bell(r.id, not coalesce(p_scr, false));
  return 'ok';
end $$;

revoke all on function public._lm_room_json(uuid) from public, anon, authenticated;
revoke all on function public.lm_room_look(uuid, text, text), public.lm_room_video_set(uuid, text, text, boolean, text),
  public.lm_room_show(uuid, text, uuid, text, boolean, boolean) from public;
grant execute on function public.lm_room_look(uuid, text, text), public.lm_room_video_set(uuid, text, text, boolean, text),
  public.lm_room_show(uuid, text, uuid, text, boolean, boolean) to anon, authenticated;

select 'circle video ready' as status;
