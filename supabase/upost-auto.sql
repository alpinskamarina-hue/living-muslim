-- «Мухтасиб проверяет посты «для всех» сам, за секунды» (10.12.2026). Run after user-posts.sql and muhtasib.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
--
-- Before: a post «Все в Living Muslim» waited until the owner pressed «Опубликовать» in «Штаб» → «Решить»
-- (even the owner's own post waited for himself). People saw «⏳ На проверке у команды» for hours.
-- Now:
--   · the owner's own posts are for everyone at once;
--   · right after a post is sent the app asks Мухтасиб (api/_upostAuto.js); he reads the text (and the photo) by the
--     rules of the Feed: clean → for everyone at once; doubtful → stays «На проверке», his note goes to the owner in «Решить»;
--   · a post the app could not hand over is picked up by the minute round (api/push-tick.js), so nothing waits for long.
--   · an edit of a post for everyone sends it to Мухтасиб again.

alter table public.user_posts add column if not exists mh_at timestamptz;     -- when Мухтасиб read this version
alter table public.user_posts add column if not exists mh_tries int not null default 0;

-- Is this person (by uid) the owner: an active super-admin of the team, or (before team.sql) listed in lm_admins.
create or replace function public._lm_uid_owner(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with e as (select lower(coalesce(a.email, '')) m from users u join auth.users a on a.id = u.auth_id where u.uid = p_uid)
  select coalesce((select case when exists (select 1 from lm_team where role = 'super')
      then exists (select 1 from lm_team t, e where t.email = e.m and e.m <> '' and t.role = 'super' and t.active and (t.until is null or t.until > now()))
      else exists (select 1 from lm_admins l, e where l.email = e.m and e.m <> '') end), false);
$$;
revoke all on function public._lm_uid_owner(uuid) from public, anon, authenticated;

-- ---------- writing (as in user-posts.sql; the owner's post for everyone is shown at once) ----------
create or replace function public.lm_upost_add(p_uid uuid, p_token text, p_body text, p_circles jsonb, p_all boolean, p_mime text, p_b64 text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, ''));
  cs text[]; ph bytea; pid bigint; st text; g text; w text := 'all'; own boolean;
begin
  if me is null then return json_build_object('r', 'auth'); end if;
  own := _lm_uid_owner(me);
  if length(b) < 2 and coalesce(p_b64, '') = '' then return json_build_object('r', 'empty'); end if;
  if length(b) > 1000 then return json_build_object('r', 'long'); end if;
  if not own and (select count(*) from user_posts where uid = me and created > now() - interval '1 day') >= 3 then return json_build_object('r', 'often'); end if;
  select coalesce(array_agg(distinct c), '{}') into cs from jsonb_array_elements_text(case when jsonb_typeof(p_circles) = 'array' then p_circles else '[]'::jsonb end) c
  where exists (select 1 from members where code = c and uid = me);
  if cardinality(cs) = 0 and not coalesce(p_all, false) then return json_build_object('r', 'circles'); end if;
  if coalesce(p_all, false) and not own and b ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})' then return json_build_object('r', 'link'); end if;
  if coalesce(p_b64, '') <> '' then
    if coalesce(p_mime, '') !~ '^image/(jpeg|png|webp)$' then return json_build_object('r', 'photo'); end if;
    ph := decode(p_b64, 'base64');
    if length(ph) > 900000 or length(ph) < 100 then return json_build_object('r', 'photo'); end if;
  end if;
  select gender into g from users where uid = me;
  if coalesce(p_all, false) and g = 'f' and ph is not null then w := 'sisters'; end if;
  st := case when not coalesce(p_all, false) then 'live' when own then 'ok' else 'review' end;
  insert into user_posts(uid, body, photo, circles, aud, status, who, decided, mh_at)
  values (me, b, ph is not null, cs, case when coalesce(p_all, false) then 'all' else 'circles' end, st, w,
    case when st = 'ok' then now() end, case when st = 'ok' then now() end)
  returning id into pid;
  if ph is not null then insert into user_post_photo(id, mime, data) values (pid, p_mime, ph); end if;
  return json_build_object('r', 'ok', 'id', pid, 'status', st);
end $$;

-- My own post: 'edit' (a post for everyone goes to Мухтасиб again; the owner's stays) or 'del'.
create or replace function public.lm_upost_set(p_uid uuid, p_token text, p_id bigint, p_act text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; p user_posts; b text := trim(coalesce(p_body, '')); own boolean;
begin
  select * into p from user_posts where id = p_id;
  if p.id is null or me is null or p.uid <> me then return false; end if;
  if p_act = 'del' then delete from user_posts where id = p.id; return true; end if;
  if p_act = 'edit' and length(b) between 2 and 1000 then
    own := _lm_uid_owner(me);
    if p.aud = 'all' and not own and b ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})' then return false; end if;
    update user_posts set body = b, edited = now(), ai = null,
      status = case when aud = 'all' and status = 'ok' and not own then 'review' else status end,
      mh_at = case when own then mh_at else null end, mh_tries = case when own then mh_tries else 0 end
    where id = p.id;
    return true;
  end if;
  return false;
end $$;

-- ---------- Мухтасиб (server only, by the push secret) ----------
-- Posts for everyone waiting for his reading: one (p_id) or the oldest few. With the photo, the author's gender and
-- whether Мухтасиб is paused (then posts wait for the owner as before).
create or replace function public.lm_upost_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare cfg jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'who', p.who,
        'g', (select u.gender from users u where u.uid = p.uid),
        'pic', (select 'data:' || f.mime || ';base64,' || encode(f.data, 'base64') from user_post_photo f where f.id = p.id)) order by p.created)
      from (select * from user_posts x where x.status = 'review' and x.aud = 'all' and not x.hidden and x.mh_at is null and x.mh_tries < 3
              and (p_id is null or x.id = p_id) order by x.created limit 4) p), '[]'::jsonb));
end $$;

-- His verdict: 'ok' = for everyone now; 'owner' = stays waiting, the note goes to the owner; 'fail' = try again later.
create or replace function public.lm_upost_auto_set(p_secret text, p_id bigint, p_act text, p_note text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_act = 'ok' then
    update user_posts set status = 'ok', decided = now(), mh_at = now(), ai = left('⚖ Мухтасиб показал всем: ' || trim(coalesce(p_note, '')), 300)
    where id = p_id and status = 'review' and mh_at is null;
  elsif p_act = 'owner' then
    update user_posts set mh_at = now(), ai = left('⚖ Мухтасиб: ' || trim(coalesce(p_note, '')), 300) where id = p_id and status = 'review' and mh_at is null;
  elsif p_act = 'fail' then
    update user_posts set mh_tries = mh_tries + 1 where id = p_id and status = 'review' and mh_at is null;
  else return false; end if;
  return found;
end $$;

revoke all on function public.lm_upost_auto_due(text, bigint), public.lm_upost_auto_set(text, bigint, text, text) from public;
grant execute on function public.lm_upost_auto_due(text, bigint), public.lm_upost_auto_set(text, bigint, text, text) to anon, authenticated;

-- The owner's posts that wait for himself now: for everyone.
update user_posts set status = 'ok', decided = now(), mh_at = now() where status = 'review' and _lm_uid_owner(uid);

select 'upost auto ready' as status;
