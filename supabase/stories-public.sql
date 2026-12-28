-- Living Muslim: «Общий сторис», like the main stories of Instagram (25.12.2026, mockup stories-public approved by Ильгиз).
-- Run after stories.sql, stories-video.sql and video-storage.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
--
-- A new story has a first tick «В общий сторис» (on by default): then everybody in Living Muslim sees it, and the chosen
-- circles too. A circle is no longer a must: a story can go to the common one only.
--   · A sister's common story is seen only by sisters (pub = 'f'); a brother's by everyone (pub = 'all').
--   · Somebody not in my circles may only give the quick answers (Амин, МашаАллах, БаракАллах): no text, no private messages.
--   · One complaint takes a story out of the common one at once, until Мухтасиб or the owner looks; «Вернуть» brings it back.
--   · The author can take it out of the common one («Убрать из общего»); a story with no circle left then goes.
--   · Old stories stay as they were: only in their circles.

alter table public.stories add column if not exists pub text check (pub in ('all', 'f'));
alter table public.stories add column if not exists pub_hidden boolean not null default false;
create index if not exists stories_pub on public.stories (created) where pub is not null;

-- Leaving a circle takes your stories out of it; a story that is also in the common one stays.
create or replace function public._lm_story_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update stories set circles = array_remove(circles, old.code) where uid = old.uid and old.code = any(circles);
  delete from stories where uid = old.uid and cardinality(circles) = 0 and pub is null;
  return old;
end $$;

-- May I see this story? Mine; or a circle we share; or the common one (not hidden, no block, and a sister's only for sisters).
create or replace function public._lm_story_sees(p_uid uuid, s public.stories) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or s.id is null then return false; end if;
  if s.uid = p_uid then return true; end if;
  if _lm_blocked(p_uid, s.uid) then return false; end if;
  if cardinality(_lm_story_in(p_uid, s)) > 0 then return true; end if;
  if s.pub is null or s.pub_hidden then return false; end if;
  return s.pub = 'all' or (s.pub = 'f' and (select gender from users where uid = p_uid) = 'f');
end $$;
revoke all on function public._lm_story_sees(uuid, public.stories) from public, anon, authenticated;

-- ---------- reading ----------
-- My circles' stories and the common ones. 'pub': it is in the common one; an empty 'in' = not from my circles (only quick answers).
create or replace function public.lm_story_feed(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare g text;
begin
  if p_uid is null then return null; end if; -- probe from the app: the function exists
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select gender into g from users where uid = p_uid;
  return coalesce((
    select json_agg(json_build_object('id', s.id, 'uid', s.uid, 'kind', s.kind, 'body', s.body, 'card', s.card,
      'w', s.w, 'h', s.h, 'thumb', s.thumb, 'at', s.created, 'in', x.inn,
      'pub', s.pub is not null, 'pub_hidden', case when s.uid = p_uid then s.pub_hidden end,
      'photo', exists (select 1 from story_photos p where p.id = s.id),
      'seen', s.uid = p_uid or exists (select 1 from story_views v where v.story = s.id and v.uid = p_uid),
      'react', (select v.react from story_views v where v.story = s.id and v.uid = p_uid),
      'views', case when s.uid = p_uid then (select count(*) from story_views v where v.story = s.id) end,
      'answers', (select count(*) from story_views v where v.story = s.id and v.react is not null),
      'name', u.name, 'color', u.color, 'avatar', u.avatar, 'pic', case when u.show_photo then u.photo else '' end, 'gender', u.gender)
      order by s.id)
    from (
      select * from stories s0
      where s0.created > now() - interval '24 hours'
        and (s0.uid = p_uid or s0.circles && (select coalesce(array_agg(code), '{}') from members where uid = p_uid)
          or (s0.pub is not null and not s0.pub_hidden and (s0.pub = 'all' or g = 'f')))
      order by s0.id desc limit 400
    ) s
    join users u on u.uid = s.uid
    cross join lateral (select case when s.uid = p_uid then s.circles else _lm_story_in(p_uid, s) end inn) x
    where (s.uid = p_uid or cardinality(x.inn) > 0 or (s.pub is not null and not s.pub_hidden and (s.pub = 'all' or g = 'f')))
      and (s.uid = p_uid or not _lm_blocked(p_uid, s.uid))
  ), '[]'::json);
end $$;

create or replace function public.lm_story_photo(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id and created > now() - interval '24 hours';
  if s.id is null or not _lm_ok(p_uid, p_token) or not _lm_story_sees(p_uid, s) then return null; end if;
  return (select case when path is not null then json_build_object('mime', mime, 'path', path)
    else json_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) end from story_photos where id = p_id);
end $$;

-- ---------- writing ----------
-- p_card.pub = true: also in the common story (the same arguments as before, so older files and phones keep working).
-- Then the circles may be empty.
create or replace function public.lm_story_add(p_uid uuid, p_token text, p_kind text, p_body text, p_card jsonb, p_circles jsonb,
  p_mime text default null, p_b64 text default null, p_w int default null, p_h int default null, p_thumb text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare cs text[]; s stories; raw bytea; pb text;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if p_kind not in ('ach', 'photo', 'video', 'text', 'ayah') then return json_build_object('error', 'kind'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c where exists (select 1 from members where code = c and uid = p_uid);
  pb := case when coalesce(p_card->>'pub', '') = 'true' then case when (select gender from users where uid = p_uid) = 'f' then 'f' else 'all' end end;
  if cardinality(cs) = 0 and pb is null then return json_build_object('error', 'circles'); end if;
  if (select count(*) from stories where uid = p_uid and created > now() - interval '24 hours') >= 10 then return json_build_object('error', 'day'); end if;
  if p_card is null or jsonb_typeof(p_card) <> 'object' or length(p_card::text) > 1500 then p_card := '{}'::jsonb; end if;
  p_card := p_card - 'pub';
  if p_kind = 'photo' then
    if coalesce(p_mime, '') !~ '^image/(jpeg|png|webp)$' then return json_build_object('error', 'mime'); end if;
    if length(coalesce(p_b64, '')) > 2100000 then return json_build_object('error', 'big'); end if;
    raw := decode(p_b64, 'base64');
    if length(raw) < 100 then return json_build_object('error', 'empty'); end if;
  elsif p_kind = 'video' then
    if coalesce(p_mime, '') !~ '^video/(mp4|webm|quicktime)$' then return json_build_object('error', 'mime'); end if;
    if length(coalesce(p_b64, '')) > 7000000 then return json_build_object('error', 'big'); end if;
    raw := decode(p_b64, 'base64');
    if length(raw) < 1000 then return json_build_object('error', 'empty'); end if;
    if (select coalesce(sum(length(f.data)), 0) from story_photos f join stories x on x.id = f.id where x.uid = p_uid and x.created > now() - interval '24 hours') + length(raw) > 40000000 then
      return json_build_object('error', 'day');
    end if;
    p_card := jsonb_build_object('sec', least(30, greatest(1, case when coalesce(p_card->>'sec', '') ~ '^[0-9]{1,3}$' then (p_card->>'sec')::int else 0 end)));
  elsif trim(coalesce(p_body, '')) = '' and coalesce(p_card->>'t', '') = '' then
    return json_build_object('error', 'empty');
  end if;
  if length(coalesce(p_thumb, '')) > 30000 or coalesce(p_thumb, '') !~ '^data:image/(jpeg|png|webp);base64,' then p_thumb := null; end if;
  insert into stories(uid, kind, body, card, circles, w, h, thumb, pub)
  values (p_uid, p_kind, left(trim(coalesce(p_body, '')), 500), p_card, cs,
    case when p_w between 1 and 20000 then p_w end, case when p_h between 1 and 20000 then p_h end, p_thumb, pb)
  returning * into s;
  if raw is not null then insert into story_photos(id, mime, data) values (s.id, p_mime, raw); end if;
  return json_build_object('id', s.id, 'in', s.circles, 'pub', s.pub is not null);
end $$;

create or replace function public.lm_story_video(p_uid uuid, p_token text, p_path text, p_body text, p_card jsonb, p_circles jsonb,
  p_w int default null, p_h int default null, p_thumb text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare cs text[]; s stories; f media; pb text;
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return json_build_object('error', 'auth'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c where exists (select 1 from members where code = c and uid = p_uid);
  pb := case when coalesce(p_card->>'pub', '') = 'true' then case when (select gender from users where uid = p_uid) = 'f' then 'f' else 'all' end end;
  if cardinality(cs) = 0 and pb is null then return json_build_object('error', 'circles'); end if;
  if (select count(*) from stories where uid = p_uid and created > now() - interval '24 hours') >= 10 then return json_build_object('error', 'day'); end if;
  if length(coalesce(p_thumb, '')) > 30000 or coalesce(p_thumb, '') !~ '^data:image/(jpeg|png|webp);base64,' then p_thumb := null; end if;
  f := _lm_media_take(p_uid, p_path);
  if f.path is null then return json_build_object('error', 'file'); end if;
  insert into stories(uid, kind, body, card, circles, w, h, thumb, pub)
  values (p_uid, 'video', left(trim(coalesce(p_body, '')), 500),
    jsonb_build_object('sec', least(30, greatest(1, case when coalesce(p_card ->> 'sec', '') ~ '^[0-9]{1,3}$' then (p_card ->> 'sec')::int else 0 end))), cs,
    case when p_w between 1 and 20000 then p_w end, case when p_h between 1 and 20000 then p_h end, p_thumb, pb)
  returning * into s;
  insert into story_photos(id, mime, data, path) values (s.id, f.mime, ''::bytea, f.path);
  return json_build_object('id', s.id, 'in', s.circles, 'pub', s.pub is not null);
end $$;

-- I saw it; with p_react the quick answer too (the same answer again takes it off). Works for the common story as well.
create or replace function public.lm_story_seen(p_uid uuid, p_token text, p_id bigint, p_react text default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id;
  if s.id is null or not _lm_ok(p_uid, p_token) or s.uid = p_uid then return false; end if;
  if not _lm_story_sees(p_uid, s) then return false; end if;
  insert into story_views(story, uid, react) values (p_id, p_uid, nullif(left(coalesce(p_react, ''), 24), ''))
  on conflict (story, uid) do update set react = case
    when p_react is null then story_views.react
    when story_views.react = p_react then null
    else left(p_react, 24) end;
  return true;
end $$;

-- My story: who saw it and what they answered; 'circle' = from my circles (else a new person, who can be called into a circle).
create or replace function public.lm_story_viewers(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id and uid = p_uid;
  if not _lm_ok(p_uid, p_token) or s.id is null then return null; end if;
  return coalesce((select json_agg(json_build_object('uid', v.uid, 'name', u.name, 'color', u.color, 'avatar', u.avatar,
      'pic', case when u.show_photo then u.photo else '' end, 'react', v.react, 'at', v.at,
      'circle', exists (select 1 from members a join members b on b.code = a.code and b.uid = v.uid where a.uid = p_uid)) order by v.at desc)
    from story_views v join users u on u.uid = v.uid where v.story = p_id), '[]'::json);
end $$;

-- The author takes it out of the common story (it stays in its circles; with no circle it goes).
create or replace function public.lm_story_unpub(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update stories set pub = null where id = p_id and uid = p_uid;
  if not found then return false; end if;
  delete from stories where id = p_id and cardinality(circles) = 0;
  return true;
end $$;

-- The author deletes; a circle owner takes it out of their circle (a common story stays in the common one).
create or replace function public.lm_story_delete(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id;
  if s.id is null or not _lm_ok(p_uid, p_token) then return false; end if;
  if s.uid = p_uid then delete from stories where id = p_id; return true; end if;
  if not exists (select 1 from circles where code = any(s.circles) and owner = p_uid) then return false; end if;
  update stories set circles = (select coalesce(array_agg(c), '{}') from unnest(circles) c where not exists (select 1 from circles where code = c and owner = p_uid))
  where id = p_id;
  delete from stories where id = p_id and cardinality(circles) = 0 and pub is null;
  return true;
end $$;

-- A complaint goes to Мухтасиб and the owner; a common story leaves the common one at once until they look.
create or replace function public.lm_story_report(p_uid uuid, p_token text, p_id bigint, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id;
  if s.id is null or not _lm_ok(p_uid, p_token) or s.uid = p_uid or not _lm_story_sees(p_uid, s) then return false; end if;
  if s.pub is not null then update stories set pub_hidden = true where id = p_id; end if;
  if exists (select 1 from story_reports where story = p_id and by_uid = p_uid) then return true; end if;
  insert into story_reports(story, author, by_uid, reason, body)
  values (p_id, s.uid, p_uid, left(coalesce(p_reason, ''), 200), left(trim(concat_ws(' · ', s.card->>'t', nullif(s.body, ''),
    case when s.kind = 'photo' then '[фото]' when s.kind = 'video' then '[видео]' end,
    case when s.pub is not null then '[общий сторис]' end)), 600));
  return true;
end $$;

-- «Вернуть» / «Жалоба ложная» on a story case in Мухтасиб, or his own «всё по правилам», puts the story back into the common one.
do $$ begin
  if to_regclass('public.mh_items') is not null then
    create or replace function public._lm_story_mh_back() returns trigger
    language plpgsql security definer set search_path = public as $f$
    begin
      -- the owner's «Вернуть» / «ложная», or Мухтасиб found it clean by himself
      if new.src = 'story' and ((new.decision in ('restore', 'false', 'ok') and (tg_op = 'INSERT' or new.decision is distinct from old.decision))
          or (new.status = 'auto' and new.label = 'ok')) then
        update stories set pub_hidden = false
        where id = coalesce(nullif(new.ctx->>'story', '')::bigint, (select r.story from story_reports r where r.id::text = new.ref));
      end if;
      return new;
    exception when others then return new;
    end $f$;
    drop trigger if exists lm_story_mh_back on public.mh_items;
    create trigger lm_story_mh_back after insert or update of decision, status on public.mh_items for each row execute function public._lm_story_mh_back();
  end if;
end $$;

grant execute on function
  public.lm_story_feed(uuid, text), public.lm_story_photo(uuid, text, bigint),
  public.lm_story_add(uuid, text, text, text, jsonb, jsonb, text, text, int, int, text),
  public.lm_story_seen(uuid, text, bigint, text), public.lm_story_viewers(uuid, text, bigint),
  public.lm_story_delete(uuid, text, bigint), public.lm_story_report(uuid, text, bigint, text),
  public.lm_story_unpub(uuid, text, bigint)
  to anon, authenticated;
revoke all on function public.lm_story_video(uuid, text, text, text, jsonb, jsonb, int, int, text) from public;
grant execute on function public.lm_story_video(uuid, text, text, text, jsonb, jsonb, int, int, text) to anon, authenticated;

select 'common stories ready' as status;
