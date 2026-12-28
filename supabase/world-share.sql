-- Living Muslim: «Всему миру» (26.12.2026, Ильгиз). Run after post-social.sql, post-parts.sql and video-storage.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. After running post-social.sql again, run this file again.
-- It only adds: the site of before 26.12.2026 works with it as well.
--
--   · ♥ is a simple like, apart from the word («Амин», «ИншаАллах, буду»…): a person may give both.
--     A heart is kept in reacts under the key "<uid>:h", so the counters of the team go on working.
--   · «Кто ответил»: the author of a post sees the people and their words.
--   · An article of one's own: a title, a cover (the first photo), text up to 10 000. x = {t, art: true}.
--   · The author's country at the time of the post, x.cc (two letters; from the place of prayer times).
--   · Sharing news and articles has its own limit: 10 a day, besides 3 posts of one's own.
--   · «Мир»: posts for everyone, the lively ones higher (lm_world_feed); who saw a post is counted for its author.
--   · Translations of posts are kept, so one post is translated once for a language (server only).

create table if not exists public.user_post_seen (
  post_id bigint not null references public.user_posts(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  created timestamptz not null default now(),
  primary key (post_id, uid)
);
create table if not exists public.user_post_tr (
  post_id bigint not null references public.user_posts(id) on delete cascade,
  lang text not null,                          -- 'en', or 'en:head' = the title and the beginning of an article
  d jsonb not null,                            -- {lang, same, t, b}
  created timestamptz not null default now(),
  primary key (post_id, lang)
);
alter table public.user_post_seen enable row level security;
alter table public.user_post_tr enable row level security;
revoke all on public.user_post_seen, public.user_post_tr from anon, authenticated;

-- The same article or post shared by several people: one key.
create or replace function public._lm_sh_key(sh jsonb) returns text language sql immutable as $$
  select case when sh is null or jsonb_typeof(sh) <> 'object' then null when sh ->> 'k' = 'b' then 'b' || (sh ->> 'u') else (sh ->> 'k') || (sh ->> 'id') end; $$;
create index if not exists user_posts_sh on public.user_posts (public._lm_sh_key(x -> 'sh')) where x ? 'sh';
create index if not exists user_posts_world on public.user_posts (created desc) where aud = 'all' and status = 'ok';
create index if not exists chat_msgs_upost on public.chat_msgs ((ref ->> 'u')) where ref ->> 't' = 'upost';

-- ---------- ♥ apart from the word ----------
-- Hearts given before: from the person's only place to "<uid>:h".
update user_posts p set reacts = (select jsonb_object_agg(case when value = '♥' and key !~ ':h$' then key || ':h' else key end, value) from jsonb_each_text(p.reacts))
where exists (select 1 from jsonb_each_text(p.reacts) where value = '♥' and key !~ ':h$');
update circle_posts p set reacts = (select jsonb_object_agg(case when value = '♥' and key !~ ':h$' then key || ':h' else key end, value) from jsonb_each_text(p.reacts))
where exists (select 1 from jsonb_each_text(p.reacts) where value = '♥' and key !~ ':h$');
do $$ begin
  if (select array_length(conkey, 1) from pg_constraint where conrelid = 'public.blog_likes'::regclass and contype = 'p') = 2 then
    alter table public.blog_likes drop constraint blog_likes_pkey;
    alter table public.blog_likes add primary key (u, uid, e);
  end if;
end $$;

-- One tap: the same again takes it back; ♥ and the word do not touch each other.
create or replace function public._lm_rx_put(r jsonb, me uuid, e text) returns jsonb language sql immutable as $$
  select case when r ->> k = e then r - k else r || jsonb_build_object(k, e) end from (select me::text || case when e = '♥' then ':h' else '' end k) x; $$;
-- For the reader: my = what the site of before shows, w = my word, hm = my heart.
create or replace function public._lm_rx_my(r jsonb, me uuid) returns jsonb language sql immutable as $$
  select jsonb_build_object('my', case when me is null then null else coalesce(r ->> me::text, r ->> (me::text || ':h')) end,
    'w', case when me is null then null else r ->> me::text end, 'hm', me is not null and r ? (me::text || ':h')); $$;
-- Different people who gave a heart or a word.
create or replace function public._lm_rx_uids(r jsonb) returns setof uuid language sql immutable as $$
  select distinct split_part(k, ':', 1)::uuid from jsonb_object_keys(r) k; $$;

-- ---------- what a post shows ----------
create or replace function public._lm_upost_json(p public.user_posts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'uid', p.uid, 'body', p.body, 'photo', p.photo, 'aud', p.aud, 'status', p.status, 'who', p.who,
    'at', p.created, 'edited', p.edited is not null, 'hidden', p.hidden, 'mine', me is not null and p.uid = me,
    'by', (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid),
    'color', (select u.color from users u where u.uid = p.uid),
    'avatar', (select u.avatar from users u where u.uid = p.uid),
    'pic', (select case when u.show_photo then u.photo else '' end from users u where u.uid = p.uid),
    'in', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'title', coalesce((select m.title from members m where m.code = c and m.uid = me), ''))), '[]'::jsonb)
           from unnest(_lm_upost_in(p, me)) c),
    'circles', case when me is not null and p.uid = me then to_jsonb(p.circles) else null end,
    'rx', coalesce((select jsonb_object_agg(e, n) from (select value e, count(*) n from jsonb_each_text(p.reacts) group by value) x), '{}'::jsonb),
    'cmn', _lm_soc_n('u', p.id), 'cm', coalesce((p.x ->> 'cm')::boolean, true),
    'lk', case when me is not null and p.uid = me then (select coalesce(jsonb_agg(n), '[]'::jsonb) from (
        select _lm_name(r.i) n from _lm_rx_uids(p.reacts) r(i) left join soc_notes s on s.kind = 'like' and s.k = 'u' and s.ref = p.id and s.from_uid = r.i
        where r.i <> me and coalesce(_lm_name(r.i), '') <> '' order by s.created desc nulls last limit 2) l) end)
  || _lm_rx_my(p.reacts, me)
  || jsonb_build_object('t', p.x ->> 't', 'art', p.x ? 'art', 'cc', p.x ->> 'cc', 'len', length(p.body),
    'ans', case when me is not null and p.uid = me then (select count(*) from (select i from _lm_rx_uids(p.reacts) i union select c.uid from soc_comments c where c.k = 'u' and c.ref = p.id and c.status = 'ok' and not c.hidden) a where i <> me) end,
    'rn', case when me is not null and p.uid = me then (select count(*) from _lm_rx_uids(p.reacts) i where i <> me) end,
    'views', case when me is not null and p.uid = me then (select count(*) from user_post_seen v where v.post_id = p.id) end,
    'shn', case when p.x ? 'sh' then (select greatest(count(distinct s.uid) - 1, 0) from user_posts s where s.x ? 'sh' and _lm_sh_key(s.x -> 'sh') = _lm_sh_key(p.x -> 'sh') and s.aud = 'all' and s.status = 'ok' and not s.hidden) end)
  || jsonb_build_object(
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) || f.meta order by f.n, f.id), '[]'::jsonb)
              from user_post_files f where f.post_id = p.id),
    'link', p.x -> 'link', 'sh', _lm_soc_card(p.x -> 'sh', me),
    'poll', case when p.x ? 'poll' then (select jsonb_build_object('o', p.x -> 'poll', 'my', v.my, 'tot', v.tot,
        'n', case when v.my is not null or p.uid = me then (select jsonb_agg((select count(*) from user_post_votes w where w.post_id = p.id and w.o = i) order by i)
             from generate_series(0, jsonb_array_length(p.x -> 'poll') - 1) i) end)
      from (select (select o from user_post_votes where post_id = p.id and uid = me) my, (select count(*) from user_post_votes where post_id = p.id) tot) v) end);
$$;

create or replace function public._lm_post_json(p public.circle_posts, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'code', p.code, 'body', p.body, 'link', p.link, 'photo', p.photo, 'vis', p.vis, 'who', p.who,
    'pinned', p.pinned, 'at', p.at, 'edited', p.edited is not null, 'hidden', p.hidden, 'later', p.at > now(), 'push', p.push,
    'uid', p.uid,
    'by', case when p.code is null then null else (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid) end,
    'role', case when p.code is null then 'team' when p.uid = (select owner from circles where code = p.code) then 'owner' else 'helper' end,
    'rx', coalesce((select jsonb_object_agg(e, n) from (select value e, count(*) n from jsonb_each_text(p.reacts) group by value) x), '{}'::jsonb),
    'mine', me is not null and p.uid = me,
    'en', p.en, 'card', p.card, 'byk', p.by_k, 'views', p.views, 'opens', p.opens, 'cmn', _lm_soc_n('p', p.id),
    'nid', case when p.by_k = 'khabar' then (select i.id from khabar_items i where i.post_id = p.id and i.status = 'published' and i.kind = 'news' limit 1) end)
  || _lm_rx_my(p.reacts, me);
$$;

create or replace function public._lm_soc_card(sh jsonb, me uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g text := coalesce((select gender from users where uid = me), ''); u user_posts; c circle_posts;
begin
  if sh is null then return null; end if;
  if sh ->> 'k' = 'b' then return sh; end if;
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

create or replace function public.lm_post_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p circle_posts; had boolean;
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) then return null; end if;
  select * into p from circle_posts where id = p_id;
  if p.id is null or not _lm_post_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  if p.code is not null and not exists (select 1 from members where code = p.code and uid = p_uid) then return null; end if;
  had := p.reacts ?| array[p_uid::text, p_uid::text || ':h'];
  update circle_posts set reacts = _lm_rx_put(reacts, p_uid, p_emoji)
  where id = p_id returning * into p;
  if p.code is not null and p.uid is not null and p.uid <> p_uid then
    if not had then insert into soc_notes(to_uid, from_uid, kind, k, ref) values (p.uid, p_uid, 'like', 'p', p_id) on conflict do nothing;
    elsif not p.reacts ?| array[p_uid::text, p_uid::text || ':h'] then delete from soc_notes where kind = 'like' and k = 'p' and ref = p_id and from_uid = p_uid and pushed_at is null; end if;
  end if;
  return _lm_post_json(p, p_uid);
end $$;

create or replace function public.lm_upost_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts; had boolean;
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  had := p.reacts ?| array[p_uid::text, p_uid::text || ':h'];
  update user_posts set reacts = _lm_rx_put(reacts, p_uid, p_emoji)
  where id = p_id returning * into p;
  if p.uid <> p_uid then
    if not had then insert into soc_notes(to_uid, from_uid, kind, k, ref) values (p.uid, p_uid, 'like', 'u', p_id) on conflict do nothing;
    elsif not p.reacts ?| array[p_uid::text, p_uid::text || ':h'] then delete from soc_notes where kind = 'like' and k = 'u' and ref = p_id and from_uid = p_uid and pushed_at is null; end if;
  end if;
  return _lm_upost_json(p, p_uid);
end $$;

create or replace function public._lm_blog_soc(p_u text, me uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rx', coalesce((select jsonb_object_agg(e, n) from (select e, count(*) n from blog_likes where u = p_u group by e) x), '{}'::jsonb),
    'my', (select e from blog_likes where u = p_u and uid = me order by e = '♥' limit 1),
    'w', (select e from blog_likes where u = p_u and uid = me and e <> '♥' limit 1), 'hm', exists (select 1 from blog_likes where u = p_u and uid = me and e = '♥'),
    'shn', (select count(distinct s.uid) from user_posts s where s.x ? 'sh' and _lm_sh_key(s.x -> 'sh') = 'b' || p_u and s.aud = 'all' and s.status = 'ok' and not s.hidden),
    'cmn', (select count(*) from blog_comments where status = 'ok' and slug = split_part(regexp_replace(p_u, '^/en', ''), '/', 3) and lang = case when p_u like '/en/%' then 'en' else 'ru' end));
$$;

create or replace function public.lm_blog_react(p_uid uuid, p_token text, p_u text, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or not coalesce(_lm_rx_ok(p_emoji), false) or coalesce(p_u, '') !~ '^/(en/)?blog/[a-z0-9-]{1,80}/$' then return null; end if;
  delete from blog_likes where u = p_u and uid = p_uid and e = p_emoji;
  if not found then
    if p_emoji <> '♥' then delete from blog_likes where u = p_u and uid = p_uid and e <> '♥'; end if;
    insert into blog_likes(u, uid, e) values (p_u, p_uid, p_emoji) on conflict do nothing;
  end if;
  return _lm_blog_soc(p_u, p_uid);
end $$;

-- «Кто ответил»: only for the author. w = the word, h = a heart too; where = a circle we share, else the country of their last post for the world.
create or replace function public.lm_soc_who(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare p user_posts;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or p.uid <> p_uid then return null; end if;
  return coalesce((select json_agg(json_build_object('uid', i, 'by', _lm_name(i), 'color', u.color, 'avatar', u.avatar, 'pic', case when u.show_photo then u.photo else '' end,
      'w', p.reacts ->> i::text, 'h', p.reacts ? (i::text || ':h'),
      'in', (select m.title from members m where m.uid = p_uid and m.code = any(p.circles) and exists (select 1 from members n where n.code = m.code and n.uid = i) limit 1),
      'cc', (select q.x ->> 'cc' from user_posts q where q.uid = i and q.aud = 'all' and q.status = 'ok' and q.x ? 'cc' order by q.id desc limit 1))
      order by p.reacts ->> i::text is null, _lm_name(i))
    from (select i from _lm_rx_uids(p.reacts) i where i <> p_uid and not _lm_blocked(p_uid, i) limit 300) a join users u on u.uid = a.i), '[]'::json);
end $$;

-- ---------- a new post, an article of one's own ----------
-- p_x as in post-social.sql and {art: true, t: the title, cc: 'nl'}; one more answer: 'article' (no title or under 50 letters).
create or replace function public.lm_upost_new(p_uid uuid, p_token text, p_body text, p_circles jsonb, p_all boolean, p_files jsonb, p_x jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; b text := trim(coalesce(p_body, '')); al boolean := coalesce(p_all, false);
  cs text[]; fs bigint[]; pid bigint; st text; w text := 'all'; own boolean; xx jsonb := '{}'::jsonb; po jsonb; li jsonb := p_x -> 'link'; sh jsonb := p_x -> 'sh'; n int; pb boolean; ti text := nullif(left(trim(regexp_replace(coalesce(p_x ->> 't', ''), '\s+', ' ', 'g')), 160), ''); ar boolean := coalesce(p_x ->> 'art', '') = 'true';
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
      else pb := exists (select 1 from circle_posts where id = (sh ->> 'id')::bigint and code is null and not hidden and at <= now()); end if;
      if not pb or not _lm_soc_sees(sh ->> 'k', (sh ->> 'id')::bigint, me, _lm_gender(p_uid, p_token, '')) then return json_build_object('r', 'share'); end if;
      xx := xx || jsonb_build_object('sh', jsonb_build_object('k', sh ->> 'k', 'id', (sh ->> 'id')::bigint));
    else return json_build_object('r', 'share'); end if;
  end if;
  if length(b) < 2 and n = 0 and xx = '{}'::jsonb then return json_build_object('r', 'empty'); end if;
  if ar then xx := xx || jsonb_build_object('art', true, 't', ti); end if;
  if p_x ->> 'cc' ~ '^[a-z]{2}$' then xx := xx || jsonb_build_object('cc', p_x ->> 'cc'); end if;
  if p_x ->> 'cm' = 'false' then xx := xx || '{"cm": false}'::jsonb; end if;
  -- a sister's photo, video or voice for everyone goes to sisters
  if al and (select gender from users where uid = me) = 'f' and exists (select 1 from user_post_files where id = any(fs) and kind in ('photo', 'video', 'voice')) then w := 'sisters'; end if;
  st := case when not al then 'live' when own then 'ok' else 'review' end;
  insert into user_posts(uid, body, photo, circles, aud, status, who, decided, mh_at, x)
  values (me, b, false, cs, case when al then 'all' else 'circles' end, st, w, case when st = 'ok' then now() end, case when st = 'ok' then now() end, xx)
  returning id into pid;
  update user_post_files f set post_id = pid, n = array_position(fs, f.id) where f.id = any(fs) and f.uid = me and f.post_id is null;
  return json_build_object('r', 'ok', 'id', pid, 'status', st);
end $$;

create or replace function public.lm_upost_set(p_uid uuid, p_token text, p_id bigint, p_act text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; p user_posts; b text := trim(coalesce(p_body, '')); own boolean;
begin
  select * into p from user_posts where id = p_id;
  if p.id is null or me is null or p.uid <> me then return false; end if;
  if p_act = 'del' then delete from user_posts where id = p.id; return true; end if;
  if p_act = 'edit' and length(b) between (case when p.x ? 'art' then 50 else 2 end) and (case when p.x ? 'art' then 10000 else 1000 end) then
    own := _lm_uid_owner(me);
    if p.aud = 'all' and not own and b ~* '(https?://|www\.|t\.me/|wa\.me/|@[a-z0-9_]{4,})' then return false; end if;
    update user_posts set body = b, edited = now(), ai = null,
      status = case when aud = 'all' and status = 'ok' and not own then 'review' else status end,
      mh_at = case when own then mh_at else null end, mh_tries = case when own then mh_tries else 0 end
    where id = p.id;
    delete from user_post_tr where post_id = p.id;
    return true;
  end if;
  return false;
end $$;

-- An article: the title and the text together.
create or replace function public.lm_upost_article(p_uid uuid, p_token text, p_id bigint, p_title text, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare ti text := left(trim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), 160);
begin
  if ti = '' or not exists (select 1 from user_posts where id = p_id and uid = p_uid and x ? 'art' and (aud <> 'all' or _lm_uid_owner(p_uid) or not _lm_has_link(ti))) then return false; end if;
  if not lm_upost_set(p_uid, p_token, p_id, 'edit', p_body) then return false; end if;
  update user_posts set x = x || jsonb_build_object('t', ti) where id = p_id;
  return true;
end $$;

-- ---------- «Мир» ----------
-- How lively a post is: different people, not taps, and never the author. ♥ 1, a word 2, a comment 4, a share 6.
create or replace function public._lm_upost_pts(p public.user_posts) returns numeric
language sql stable security definer set search_path = public as $$
  select (select count(*) from jsonb_object_keys(p.reacts) k where k like '%:h' and k <> p.uid::text || ':h')
    + 2 * (select count(*) from jsonb_object_keys(p.reacts) k where k not like '%:h' and k <> p.uid::text)
    + 4 * (select count(distinct c.uid) from soc_comments c where c.k = 'u' and c.ref = p.id and c.status = 'ok' and not c.hidden and c.uid <> p.uid)
    + 6 * (select count(*) from (select s.uid from user_posts s where s.x ? 'sh' and _lm_sh_key(s.x -> 'sh') = 'u' || p.id and not s.hidden
        union select m.uid from chat_msgs m where m.ref ->> 't' = 'upost' and m.ref ->> 'u' = 'u' || p.id and not m.deleted) z where z.uid <> p.uid);
$$;
-- The place in «Мир»: the weight halves every day; a new post stands high for its first hours; reports and begging for likes lower it.
create or replace function public._lm_upost_rank(p public.user_posts) returns numeric
language sql stable security definer set search_path = public as $$
  select (8 + _lm_upost_pts(p)) * power(0.5, a / 24) * power(0.5, p.reports) * case when p.x ? 'bait' then 0.2 else 1 end
    + case when p.x ? 'bait' or p.reports > 0 then 0 else 12 * greatest(0, 1 - a / 6) end
  from (select extract(epoch from now() - coalesce(p.decided, p.created)) / 3600 a) t;
$$;
-- p_sort: 'top' = lively first, 'new' = by time. An article comes with its beginning only (cut), the whole text by lm_soc_open.
create or replace function public.lm_world_feed(p_uid uuid, p_token text, p_gender text, p_sort text, p_limit int default 40) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; g text := _lm_gender(p_uid, p_token, p_gender); n int := least(greatest(coalesce(p_limit, 40), 1), 80);
begin
  if me is null then return json_build_object('posts', '[]'::json); end if; -- also the probe: the function exists
  return json_build_object('posts', coalesce((
    with c as (select p.id, p.uid, p.created cr, case when p_sort = 'new' then 0 else _lm_upost_rank(p) end r from user_posts p
        where p.aud = 'all' and p.status = 'ok' and not p.hidden and p.created > now() - interval '60 days' and _lm_upost_sees(p, me, g)
        order by p.created desc limit 400),
      -- the second post of one author stands lower than the first
      o as (select id, cr, case when p_sort = 'new' then 0 else r * power(0.6, row_number() over (partition by uid order by r desc, cr desc) - 1) end r from c),
      t as (select * from o order by r desc, cr desc limit n)
    select json_agg(_lm_upost_json(p, me) || case when p.x ? 'art' then jsonb_build_object('body', left(p.body, 500), 'cut', length(p.body) > 500) else '{}'::jsonb end order by t.r desc, t.cr desc)
    from t join user_posts p on p.id = t.id), '[]'::json));
end $$;
-- The feed of before: the same posts by time, articles with their beginning.
create or replace function public.lm_upost_feed(p_uid uuid, p_token text, p_gender text, p_limit int default 40) returns json
language plpgsql stable security definer set search_path = public as $$
declare me uuid := case when _lm_ok(p_uid, p_token) then p_uid else null end; g text := _lm_gender(p_uid, p_token, p_gender);
  n int := least(greatest(coalesce(p_limit, 40), 1), 80);
begin
  if p_uid is null then return json_build_object('posts', '[]'::json); end if; -- probe: the function exists
  return json_build_object('posts', coalesce((
    select json_agg(_lm_upost_json(p, me) || case when p.x ? 'art' then jsonb_build_object('body', left(p.body, 500), 'cut', length(p.body) > 500) else '{}'::jsonb end order by p.created desc) from (
      select * from user_posts p
      where p.created > now() - interval '60 days' and _lm_upost_sees(p, me, g)
      order by p.created desc limit n) p
  ), '[]'::json));
end $$;
-- Posts of others that were on my screen, up to 40 at once. Only the number is ever shown, and only to the author.
create or replace function public.lm_upost_seen(p_uid uuid, p_token text, p_ids jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) or jsonb_typeof(p_ids) is distinct from 'array' then return false; end if;
  insert into user_post_seen(post_id, uid)
  select p.id, p_uid from (select distinct (e #>> '{}')::bigint i from (select e from jsonb_array_elements(p_ids) e limit 40) z where e #>> '{}' ~ '^\d{1,15}$') w
    join user_posts p on p.id = w.i where p.uid <> p_uid and _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) on conflict do nothing;
  return true;
end $$;

-- ---------- translations (server only, by the push secret; api/translate.js) ----------
-- p_set null = the kept one or null; otherwise keeps it. The server has checked with lm_soc_open that the reader may see the post.
create or replace function public.lm_upost_tr(p_secret text, p_id bigint, p_lang text, p_set jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) or p_lang !~ '^[a-z]{2}(:head)?$' then return null; end if;
  if p_set is null then return (select d from user_post_tr where post_id = p_id and lang = p_lang); end if;
  insert into user_post_tr(post_id, lang, d) select p_id, p_lang, p_set where exists (select 1 from user_posts where id = p_id)
  on conflict (post_id, lang) do update set d = excluded.d, created = now();
  return p_set;
end $$;

-- ---------- Мухтасиб ----------
-- Articles go under 'arts': the server code of before reads only the first 1 000 letters and must not pass them.

create or replace function public.lm_upost_auto_due(p_secret text, p_id bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare cfg jsonb; ps jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select m.cfg into cfg from mh_cfg m where m.id = 1;
  ps := coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'who', p.who, 'x', p.x,
        'g', (select u.gender from users u where u.uid = p.uid),
        'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) order by f.n), '[]'::jsonb) from user_post_files f where f.post_id = p.id),
        'pic', (select 'data:' || f.mime || ';base64,' || encode(f.data, 'base64') from user_post_photo f where f.id = p.id)) order by p.created)
      from (select * from user_posts x where x.status = 'review' and x.aud = 'all' and not x.hidden and x.mh_at is null and x.mh_tries < 3
              and (p_id is null or x.id = p_id) order by x.created limit 4) p), '[]'::jsonb);
  return jsonb_build_object('off', coalesce((cfg ->> 'off')::boolean, false), 'rules', coalesce(cfg -> 'rules', '[]'::jsonb),
    -- 'rich': posts with attachments. The server code before 24.12.2026 reads only 'posts' and would pass them without looking at the files.
    'posts', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(ps) p where (p -> 'files') = '[]'::jsonb and (p -> 'x') - array['cm', 'cc'] = '{}'::jsonb),
    'rich', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(ps) p where not (p -> 'x' ? 'art') and not ((p -> 'files') = '[]'::jsonb and (p -> 'x') - array['cm', 'cc'] = '{}'::jsonb)),
    'arts', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements(ps) p where p -> 'x' ? 'art'));
end $$;

create or replace function public.lm_upost_auto_set(p_secret text, p_id bigint, p_act text, p_note text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  if p_act in ('ok', 'bait') then
    -- 'bait': fine, but it begs for likes («поставь лайк, напиши +»), so it stands lower in «Мир»
    update user_posts set x = case when p_act = 'bait' then x || '{"bait": true}'::jsonb else x - 'bait' end, status = 'ok', decided = now(), mh_at = now(), ai = left('⚖ Мухтасиб показал всем: ' || trim(coalesce(p_note, '')), 300)
    where id = p_id and status = 'review' and mh_at is null;
  elsif p_act = 'owner' then
    update user_posts set mh_at = now(), ai = left('⚖ Мухтасиб: ' || trim(coalesce(p_note, '')), 300) where id = p_id and status = 'review' and mh_at is null;
  elsif p_act = 'fail' then
    update user_posts set mh_tries = mh_tries + 1 where id = p_id and status = 'review' and mh_at is null;
  else return false; end if;
  return found;
end $$;

create or replace function public.lm_admin_uposts() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select json_agg(json_build_object('id', p.id, 'uid', p.uid, 'body', p.body, 't', p.x ->> 't', 'photo', p.photo, 'status', p.status, 'aud', p.aud,
      'who', p.who, 'ai', p.ai, 'reports', p.reports, 'hidden', p.hidden, 'at', p.created, 'link', p.x -> 'link', 'poll', p.x -> 'poll', 'sh', _lm_soc_card(p.x -> 'sh', p.uid),
      'files', (select coalesce(json_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'mime', f.mime, 'name', f.name, 'size', f.size) || f.meta order by f.n), '[]'::json) from user_post_files f where f.post_id = p.id),
      'by', (select coalesce(nullif(u.name, ''), u.nick, '') from users u where u.uid = p.uid),
      'color', (select u.color from users u where u.uid = p.uid),
      'n', (select count(*) from user_posts x where x.uid = p.uid)) order by p.created)
    from user_posts p where p.status = 'review' or p.reports > 0), '[]'::json);
end $$;

-- ---------- access ----------
revoke all on function public._lm_sh_key(jsonb), public._lm_rx_put(jsonb, uuid, text), public._lm_rx_my(jsonb, uuid), public._lm_rx_uids(jsonb),
  public._lm_upost_pts(public.user_posts), public._lm_upost_rank(public.user_posts) from public, anon, authenticated;
revoke all on function public.lm_soc_who(uuid, text, bigint), public.lm_upost_article(uuid, text, bigint, text, text), public.lm_world_feed(uuid, text, text, text, int),
  public.lm_upost_seen(uuid, text, jsonb), public.lm_upost_tr(text, bigint, text, jsonb) from public;
grant execute on function public.lm_soc_who(uuid, text, bigint), public.lm_upost_article(uuid, text, bigint, text, text), public.lm_world_feed(uuid, text, text, text, int),
  public.lm_upost_seen(uuid, text, jsonb), public.lm_upost_tr(text, bigint, text, jsonb) to anon, authenticated;

select 'world share ready' as status;
