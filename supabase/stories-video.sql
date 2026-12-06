-- Living Muslim: video stories up to 30 seconds (06.12.2026). Run after stories.sql. Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. The video is kept like a story photo (story_photos) and goes away with the story after 24 hours.
-- Up to ~5 MB a video (the phone records ~1 Mbit/s, so 30 s ≈ 3.5 MB); up to 40 MB of story media a day per person.

alter table public.stories drop constraint if exists stories_kind_check;
alter table public.stories add constraint stories_kind_check check (kind in ('ach', 'photo', 'video', 'text', 'ayah'));

create or replace function public.lm_story_add(p_uid uuid, p_token text, p_kind text, p_body text, p_card jsonb, p_circles jsonb,
  p_mime text default null, p_b64 text default null, p_w int default null, p_h int default null, p_thumb text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare cs text[]; s stories; raw bytea;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if p_kind not in ('ach', 'photo', 'video', 'text', 'ayah') then return json_build_object('error', 'kind'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c where exists (select 1 from members where code = c and uid = p_uid);
  if cardinality(cs) = 0 then return json_build_object('error', 'circles'); end if;
  if (select count(*) from stories where uid = p_uid and created > now() - interval '24 hours') >= 10 then return json_build_object('error', 'day'); end if;
  if p_card is null or jsonb_typeof(p_card) <> 'object' or length(p_card::text) > 1500 then p_card := '{}'::jsonb; end if;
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
    -- keep only the length in the card (seconds, 1..30)
    p_card := jsonb_build_object('sec', least(30, greatest(1, case when coalesce(p_card->>'sec', '') ~ '^[0-9]{1,3}$' then (p_card->>'sec')::int else 0 end)));
  elsif trim(coalesce(p_body, '')) = '' and coalesce(p_card->>'t', '') = '' then
    return json_build_object('error', 'empty');
  end if;
  if length(coalesce(p_thumb, '')) > 30000 or coalesce(p_thumb, '') !~ '^data:image/(jpeg|png|webp);base64,' then p_thumb := null; end if;
  insert into stories(uid, kind, body, card, circles, w, h, thumb)
  values (p_uid, p_kind, left(trim(coalesce(p_body, '')), 500), p_card, cs,
    case when p_w between 1 and 20000 then p_w end, case when p_h between 1 and 20000 then p_h end, p_thumb)
  returning * into s;
  if raw is not null then insert into story_photos(id, mime, data) values (s.id, p_mime, raw); end if;
  return json_build_object('id', s.id, 'in', s.circles);
end $$;

create or replace function public.lm_story_report(p_uid uuid, p_token text, p_id bigint, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare s stories;
begin
  select * into s from stories where id = p_id;
  if s.id is null or not _lm_ok(p_uid, p_token) or s.uid = p_uid or cardinality(_lm_story_in(p_uid, s)) = 0 then return false; end if;
  if exists (select 1 from story_reports where story = p_id and by_uid = p_uid) then return true; end if;
  insert into story_reports(story, author, by_uid, reason, body)
  values (p_id, s.uid, p_uid, left(coalesce(p_reason, ''), 200), left(trim(concat_ws(' · ', s.card->>'t', nullif(s.body, ''),
    case when s.kind = 'photo' then '[фото]' when s.kind = 'video' then '[видео]' end)), 600));
  return true;
end $$;

grant execute on function
  public.lm_story_add(uuid, text, text, text, jsonb, jsonb, text, text, int, int, text),
  public.lm_story_report(uuid, text, bigint, text)
  to anon, authenticated;
