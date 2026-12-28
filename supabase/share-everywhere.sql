-- Living Muslim: «Поделиться» everywhere in «Круг» (26.12.2026, Ильгиз): first the world, then the circles.
-- Run after world-share.sql and stories-public.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- After running world-share.sql again, run this file again. It only adds: the site of before works with it as well.
--
--   · A story can be shared: a post in «Мир» with its card, and cards in circles and personal chats. The card lives as long as the story.
--   · My own story that only circles saw goes to the common ones when I tell the world, and to the circles and chats I send it to.
--     Somebody else's story of a circle goes nowhere: only a common one can be shared, a sister's common one only among sisters.
--   · My own post that only circles saw can be shown to the world later (Мухтасиб reads it first) and to more of my circles.
--     Not when people of the circle have already written comments under it: those were not meant for everyone.
--   · A post of a circle marked «видят все» can be shared by everyone who sees it.

create or replace function public._lm_soc_card(sh jsonb, me uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g text := coalesce((select gender from users where uid = me), ''); u user_posts; c circle_posts; s stories;
begin
  if sh is null then return null; end if;
  if sh ->> 'k' = 'b' then return sh; end if;
  if sh ->> 'k' = 's' then
    select * into s from stories where id = (sh ->> 'id')::bigint and created > now() - interval '24 hours';
    if s.id is null or not coalesce(_lm_story_sees(me, s), false) then return jsonb_build_object('k', 's', 'gone', true); end if;
    return jsonb_build_object('k', 's', 'id', s.id, 'h', left(coalesce(nullif(s.body, ''), s.card ->> 't', ''), 200), 'by', _lm_name(s.uid), 'sk', s.kind);
  end if;
  if sh ->> 'k' = 'u' then
    select * into u from user_posts where id = (sh ->> 'id')::bigint;
    if u.id is null or not _lm_upost_sees(u, me, g) then return jsonb_build_object('k', 'u', 'gone', true); end if;
    return jsonb_build_object('k', 'u', 'id', u.id, 'h', coalesce(u.x ->> 't', left(u.body, 200)), 'art', u.x ? 'art', 'by', _lm_name(u.uid), 'photo', u.photo,
      'file', (select f.id from user_post_files f where f.post_id = u.id and f.kind = 'photo' order by f.n, f.id limit 1));
  end if;
  select * into c from circle_posts where id = (sh ->> 'id')::bigint;
  if c.id is null or not _lm_post_sees(c, me, g) then return jsonb_build_object('k', 'p', 'gone', true); end if;
  return jsonb_build_object('k', 'p', 'id', c.id, 'h', coalesce(c.card -> 'news' ->> 't', left(c.body, 200)), 'h_en', coalesce(c.card -> 'news' ->> 't_en', left(c.en, 200)),
    'byk', c.by_k, 'photo', c.photo);
end $$;

create or replace function public.lm_upost_new(p_uid uuid, p_token text, p_body text, p_circles jsonb, p_all boolean, p_files jsonb, p_x jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, '')); al boolean := coalesce(p_all, false);
  cs text[]; fs bigint[]; pid bigint; st text; w text := 'all'; own boolean; xx jsonb := '{}'::jsonb; po jsonb; li jsonb := p_x -> 'link'; sh jsonb := p_x -> 'sh'; n int; pb boolean; ti text := nullif(left(trim(regexp_replace(coalesce(p_x ->> 't', ''), '\s+', ' ', 'g')), 160), ''); ar boolean := coalesce(p_x ->> 'art', '') = 'true'; sr stories; cw text;
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  if _lm_is_muted(me) then return json_build_object('r', 'muted'); end if;
  own := _lm_uid_owner(me);
  if ar and (ti is null or length(b) < 50) then return json_build_object('r', 'article'); end if;
  if length(b) > (case when ar then 10000 else 1000 end) then return json_build_object('r', 'long'); end if;
  if not own and (select count(*) from user_posts where uid = me and created > now() - interval '1 day' and (x ? 'sh') = (jsonb_typeof(sh) is not distinct from 'object')) >= (case when jsonb_typeof(sh) = 'object' then 10 else 3 end) then return json_build_object('r', 'often'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c
  where exists (select 1 from members where code = c and uid = me);
  if cardinality(cs) = 0 and not al then return json_build_object('r', 'circles'); end if;
  -- files: mine, sent up a moment ago, not used yet
  select coalesce(array_agg((f #>> '{}')::bigint order by o), '{}') into fs
  from jsonb_array_elements(case when jsonb_typeof(p_files) = 'array' then p_files else '[]'::jsonb end) with ordinality t(f, o) where (f #>> '{}') ~ '^\d{1,15}$';
  n := cardinality(fs);
  if n > 16 or n <> (select count(*) from user_post_files where id = any(fs) and uid = me and post_id is null)
    or exists (select 1 from user_post_files where id = any(fs) group by kind having count(*) > (case kind when 'photo' then 10 when 'doc' then 3 else 1 end)) then
    return json_build_object('r', 'file'); end if;
  -- a poll: 2–6 answers, the question is the text
  if jsonb_typeof(p_x -> 'poll') = 'array' then
    select jsonb_agg(t order by o) into po from (select left(trim(e), 80) t, o from jsonb_array_elements_text(p_x -> 'poll') with ordinality y(e, o) where trim(e) <> '') z;
    if coalesce(jsonb_array_length(po), 0) not between 2 and 6 or length(b) < 2 then return json_build_object('r', 'poll'); end if;
    xx := xx || jsonb_build_object('poll', po);
  end if;
  if al and not own and (_lm_has_link(b) or _lm_has_link(po::text) or (ar and _lm_has_link(ti))) then return json_build_object('r', 'link'); end if;
  if jsonb_typeof(li) = 'object' then
    if coalesce(li ->> 'u', '') !~* '^https?://[^\s<>"]{4,}$' or length(li ->> 'u') > 510 then return json_build_object('r', 'link'); end if;
    xx := xx || jsonb_build_object('link', jsonb_build_object('u', li ->> 'u', 't', left(trim(coalesce(li ->> 't', '')), 160), 's', left(trim(coalesce(li ->> 's', '')), 240)));
  end if;
  -- a shared article or post: only what may leave its place
  if jsonb_typeof(sh) = 'object' then
    if sh ->> 'k' = 'b' and sh ->> 'u' ~ '^/(en/)?blog/[a-z0-9-]{1,80}/$' then
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', 'b', 'u', sh ->> 'u', 'h', left(coalesce(sh ->> 'h', ''), 160)));
    elsif sh ->> 'k' in ('u', 'p') and sh ->> 'id' ~ '^\d{1,15}$' then
      if sh ->> 'k' = 'u' then pb := exists (select 1 from user_posts where id = (sh ->> 'id')::bigint and aud = 'all' and status = 'ok' and not hidden);
      else pb := exists (select 1 from circle_posts where id = (sh ->> 'id')::bigint and (code is null or vis = 'public') and not hidden and at <= now());
        -- a public post of a brothers' or a sisters' circle: the same people see the card
        select o.who into cw from circle_posts c join circle_open o on o.code = c.code where c.id = (sh ->> 'id')::bigint and c.code is not null; end if;
      if not pb or not _lm_soc_sees(sh ->> 'k', (sh ->> 'id')::bigint, me, _lm_gender(p_uid, p_token, '')) then return json_build_object('r', 'share'); end if;
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', sh ->> 'k', 'id', (sh ->> 'id')::bigint));
    elsif sh ->> 'k' = 's' and sh ->> 'id' ~ '^\d{1,15}$' then
      -- a story from the common ones, while it is live
      select * into sr from stories where id = (sh ->> 'id')::bigint and created > now() - interval '24 hours' and pub is not null and not pub_hidden;
      if sr.id is null or not _lm_story_sees(me, sr) then return json_build_object('r', 'share'); end if;
      cw := case when sr.pub = 'f' then 'sisters' end;
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', 's', 'id', sr.id));
    else return json_build_object('r', 'share'); end if;
  end if;
  if length(b) < 2 and n = 0 and xx = '{}'::jsonb then return json_build_object('r', 'empty'); end if;
  if ar then xx := xx || jsonb_build_object('art', true, 't', ti); end if;
  if p_x ->> 'cc' ~ '^[a-z]{2}$' then xx := xx || jsonb_build_object('cc', p_x ->> 'cc'); end if;
  if p_x ->> 'cm' = 'false' then xx := xx || '{"cm": false}'::jsonb; end if;
  -- a sister's photo, video or voice for everyone goes to sisters
  if al and (select gender from users where uid = me) = 'f' and exists (select 1 from user_post_files where id = any(fs) and kind in ('photo', 'video', 'voice')) then w := 'sisters'; end if;
  if cw in ('sisters', 'brothers') then w := cw; end if;
  st := case when not al then 'live' when own then 'ok' else 'review' end;
  insert into user_posts(uid, body, photo, circles, aud, status, who, decided, mh_at, x)
  values (me, b, false, cs, case when al then 'all' else 'circles' end, st, w, case when st = 'ok' then now() end, case when st = 'ok' then now() end, xx)
  returning id into pid;
  update user_post_files f set post_id = pid, n = array_position(fs, f.id) where f.id = any(fs) and f.uid = me and f.post_id is null;
  return json_build_object('r', 'ok', 'id', pid, 'status', st);
end $$;

-- My story goes further: p_pub = into the common ones, p_circles = also to these circles and personal chats of mine.
-- 'ok' | 'gone' | 'hidden' (it was taken out of the common ones after a complaint).
create or replace function public.lm_story_open(p_uid uuid, p_token text, p_id bigint, p_pub boolean, p_circles jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare s stories; cs text[];
begin
  if not coalesce(_lm_ok(p_uid, p_token), false) then return 'auth'; end if;
  select * into s from stories where id = p_id and uid = p_uid and created > now() - interval '24 hours' for update;
  if s.id is null then return 'gone'; end if;
  if coalesce(p_pub, false) and s.pub_hidden then return 'hidden'; end if;
  select coalesce(array_agg(distinct c), '{}') into cs from (select unnest(s.circles) c
    union select e from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) e where exists (select 1 from members where code = e and uid = p_uid)) z;
  update stories set circles = cs, pub = case when coalesce(p_pub, false) and pub is null then case when (select gender from users where uid = p_uid) = 'f' then 'f' else 'all' end else pub end
  where id = s.id;
  return 'ok';
end $$;

-- My post that only circles saw: for the world (checked like a new one, 3 of one's own a day) and for more of my circles.
create or replace function public.lm_upost_open(p_uid uuid, p_token text, p_id bigint, p_all boolean, p_circles jsonb, p_cc text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; p user_posts; cs text[]; own boolean; al boolean := coalesce(p_all, false);
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  if _lm_is_muted(me) then return json_build_object('r', 'muted'); end if;
  select * into p from user_posts where id = p_id and uid = me for update;
  if p.id is null or p.hidden then return json_build_object('r', 'gone'); end if;
  own := _lm_uid_owner(me);
  select coalesce(array_agg(distinct c), '{}') into cs from (select unnest(p.circles) c
    union select e from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) e where exists (select 1 from members where code = e and uid = me)) z;
  if al and p.aud <> 'all' then
    -- the answers under it were written for the circle only: they must not become public
    if exists (select 1 from soc_comments c where c.k = 'u' and c.ref = p.id and c.uid <> me) then return json_build_object('r', 'talk'); end if;
    if not own and (select count(*) from user_posts where uid = me and aud = 'all' and not x ? 'sh' and created > now() - interval '1 day') >= 3 then return json_build_object('r', 'often'); end if;
    if not own and (_lm_has_link(p.body) or _lm_has_link(p.x ->> 't') or _lm_has_link((p.x -> 'poll')::text)) then return json_build_object('r', 'link'); end if;
    -- created stays: it is the same post. decided = when the world got it, so it does not start low in «Мир»
    update user_posts set circles = cs, aud = 'all', status = case when own then 'ok' else 'review' end, decided = case when own then now() end,
      mh_at = case when own then now() end, mh_tries = 0, ai = null,
      who = case when (select gender from users where uid = me) = 'f' and (photo or exists (select 1 from user_post_files f where f.post_id = p.id and f.kind in ('photo', 'video', 'voice'))) then 'sisters' else 'all' end,
      x = case when p_cc ~ '^[a-z]{2}$' then x || jsonb_build_object('cc', p_cc) else x end
    where id = p.id returning * into p;
  else
    update user_posts set circles = cs where id = p.id returning * into p;
  end if;
  return json_build_object('r', 'ok', 'id', p.id, 'status', p.status);
end $$;

-- A story is gone or no longer common: the posts of the world about it go too.
create or replace function public._lm_story_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and not (old.pub is not null and new.pub is null) then return null; end if;
  delete from user_posts where x ? 'sh' and _lm_sh_key(x -> 'sh') = 's' || old.id;
  return null;
end $$;
drop trigger if exists lm_story_gone on public.stories;
create trigger lm_story_gone after delete or update of pub on public.stories for each row execute function public._lm_story_gone();

revoke all on function public._lm_story_gone(), public._lm_soc_card(jsonb, uuid) from public, anon, authenticated;
revoke all on function public.lm_story_open(uuid, text, bigint, boolean, jsonb), public.lm_upost_open(uuid, text, bigint, boolean, jsonb, text) from public;
grant execute on function public.lm_story_open(uuid, text, bigint, boolean, jsonb), public.lm_upost_open(uuid, text, bigint, boolean, jsonb, text),
  public.lm_upost_new(uuid, text, text, jsonb, boolean, jsonb, jsonb) to anon, authenticated;

select 'share everywhere ready' as status;
