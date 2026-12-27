-- Living Muslim: «Ищут» v2 in the Circle feed (mockup approved 10.12.2026, /mnt/project-files/seekers-v2/mockup.png).
-- 27.12.2026: after this file run dm-free.sql again (the newest rules of who may write to whom live there).
-- A request has a side (ищу / могу помочь), a reach (мои круги / мой город / все братья или сёстры), a length,
-- new topics (жильё, попутчик, совет, помощь), «Подсказать» (a tip to a person), «Нашёл ✓» with thanks to those who helped,
-- counters «нашли через Living Muslim», and Мухтасиб checks requests that go beyond one's circles.
-- Run once in Supabase SQL Editor after intents.sql, profile-path.sql, dm.sql, muhtasib.sql and nikah-mh.sql. Safe to run again.
-- Note: lm_mh_scan is wrapped here (the old body is kept as _lm_mh_scan_base). If muhtasib.sql or nikah-mh.sql is run again
-- later, run this file again after it, so that Мухтасиб sees the «Ищут» requests again.

-- ---------- intents: new topics, side, reach, length, Мухтасиб ----------
alter table public.intents drop constraint if exists intents_kind_check;
alter table public.intents add constraint intents_kind_check check (kind in ('umrah', 'nikah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help'));
alter table public.intents add column if not exists side text not null default 'seek' check (side in ('seek', 'help'));
alter table public.intents add column if not exists scope text not null default 'circles' check (scope in ('circles', 'city', 'all'));
alter table public.intents add column if not exists hidden boolean not null default false;
alter table public.intents add column if not exists mh_ok boolean not null default false;
alter table public.intents add column if not exists created timestamptz not null default now();
alter table public.intents add column if not exists published timestamptz not null default now();
update public.intents set scope = 'all' where vis = 'all' and scope = 'circles';

alter table public.person_asks drop constraint if exists person_asks_kind_check;
alter table public.person_asks add constraint person_asks_kind_check
  check (kind in ('hi', 'umrah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help', 'meet', 'question', 'learn', 'dua', 'other'));

-- who saw a request (one row per viewer, so «увидели» is people, not refreshes)
create table if not exists public.seek_views (
  uid uuid not null, kind text not null, viewer uuid not null, at timestamptz not null default now(),
  primary key (uid, kind, viewer)
);
-- tips («Подсказать») and thanks («Нашёл ✓»): a card for the person they are addressed to
create table if not exists public.seek_notes (
  id bigserial primary key,
  kind text not null check (kind in ('tip', 'thanks')),
  to_uid uuid not null references public.users(uid) on delete cascade,
  from_uid uuid not null references public.users(uid) on delete cascade,
  owner uuid not null references public.users(uid) on delete cascade,   -- whose request: the seeker (tip) or the one who found (thanks)
  ikind text not null,                                                   -- the topic of that request
  title text not null default '',
  seen boolean not null default false,
  pushed boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists seek_notes_to on public.seek_notes (to_uid, seen, created desc);
create unique index if not exists seek_notes_tip_once on public.seek_notes (kind, to_uid, from_uid, owner, ikind) where kind = 'tip';
-- what was found through Living Muslim, and who helped
create table if not exists public.seek_found (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  kind text not null, side text not null default 'seek', mode text not null default '', title text not null default '',
  helpers uuid[] not null default '{}',
  at timestamptz not null default now()
);
create index if not exists seek_found_helpers on public.seek_found using gin (helpers);
alter table public.seek_views enable row level security;
alter table public.seek_notes enable row level security;
alter table public.seek_found enable row level security;
revoke all on public.seek_views, public.seek_notes, public.seek_found from anon, authenticated;

-- ---------- who sees what ----------
-- outside one's circles a request is shown to the same gender; a brother's work or business also to sisters (without photo);
-- it waits for Мухтасиб, but not more than 10 minutes, so a paused Мухтасиб blocks nobody
create or replace function public._lm_seek_reach(v users, o users, i intents) returns boolean
language sql immutable as $$
  select i.scope <> 'circles' and i.kind <> 'nikah' and (i.mh_ok or i.published < now() - interval '10 minutes')
    and v.gender in ('m', 'f') and o.gender in ('m', 'f')
    and (v.gender = o.gender or (o.gender = 'm' and v.gender = 'f' and i.kind in ('job', 'biz')))
    and not (o.sisters_only and v.gender <> 'f')
    and (i.scope = 'all' or (i.scope = 'city' and v.city <> '' and lower(trim(v.city)) = lower(trim(o.city))));
$$;

create or replace function public._lm_in_sees(v uuid, i intents) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare uv users; uo users;
begin
  if v = i.uid or i.until < current_date or i.hidden or _lm_blocked(v, i.uid) then return false; end if;
  if i.kind = 'nikah' then return _lm_nk_sees(v, i.uid); end if;
  if cardinality(_lm_shared(v, i.uid)) > 0 then return true; end if;
  if i.scope = 'circles' and i.vis <> 'all' then return false; end if;
  select * into uv from users where uid = v;
  select * into uo from users where uid = i.uid;
  if uv.uid is null or uo.uid is null then return false; end if;
  if i.vis = 'all' and i.scope = 'circles' then return true; end if;   -- the old «все, кто найдёт по нику»
  return _lm_seek_reach(uv, uo, i);
end $$;
revoke all on function public._lm_in_sees(uuid, intents) from public, anon, authenticated;

-- may a send a message request of kind k to b? 'ok' or why not (profile-path.sql + the new topics)
create or replace function public._lm_can_ask(a uuid, b uuid, k text) returns text
language plpgsql stable security definer set search_path = public as $$
declare ua users; ub users; sh int;
begin
  if a = b then return 'self'; end if;
  if _lm_blocked(a, b) then return 'closed'; end if;
  select * into ua from users where uid = a;
  select * into ub from users where uid = b;
  if ub.uid is null then return 'closed'; end if;
  sh := cardinality(_lm_shared(a, b));
  if ub.gender = 'f' and ua.gender <> 'f' then return 'sister'; end if;
  if ub.sisters_only and ua.gender <> 'f' then return 'sister'; end if;
  if ua.gender = 'f' and ub.gender = 'm' and k not in ('job', 'biz') then return 'closed'; end if;
  if k in ('umrah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help')
    and exists (select 1 from intents i where i.uid = b and i.kind = k and _lm_in_sees(a, i)) then return 'ok'; end if;
  if exists (select 1 from person_asks where from_uid = a and to_uid = b and status = 'no' and coalesce(answered, created) > now() - interval '30 days') then return 'later'; end if;
  if ub.ask_from = 'none' or ub.invite_from = 'none' then return 'closed'; end if;
  if ub.ask_from = 'circles' and sh = 0 then return 'circles'; end if;
  return 'ok';
end $$;
revoke all on function public._lm_can_ask(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.lm_ask(p_uid uuid, p_token text, p_to uuid, p_kind text, p_note text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare why text; n text := left(trim(coalesce(p_note, '')), 300);
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p_kind not in ('hi', 'umrah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help', 'meet', 'question', 'learn', 'dua', 'other') then return 'kind'; end if;
  if length(n) < 10 then return 'short'; end if;
  why := _lm_can_ask(p_uid, p_to, p_kind);
  if why <> 'ok' then return why; end if;
  if exists (select 1 from person_asks where from_uid = p_uid and to_uid = p_to and status = 'new') then return 'already'; end if;
  if (select count(*) from person_asks where from_uid = p_uid and created > now() - interval '1 day') >= 5 then return 'slow'; end if;
  insert into person_asks(from_uid, to_uid, kind, note) values (p_uid, p_to, p_kind, n);
  return 'ok';
end $$;

create or replace function public._lm_in_json(i intents) returns json
language sql stable as $$
  select json_build_object('kind', i.kind, 'mode', i.mode, 'title', i.title, 'note', i.note, 'vis', i.vis, 'updated', i.updated, 'until', i.until,
    'side', i.side, 'scope', i.scope, 'hidden', i.hidden, 'checked', i.mh_ok or i.published < now() - interval '10 minutes');
$$;

-- p: {mode, title, note, vis, side, scope, days}; null removes. 'young': city/all need 3 days in the app; 'many': 3 such requests at most
create or replace function public.lm_intent_set(p_uid uuid, p_token text, p_kind text, p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare sc text; sd text; d int; old intents; me users; changed boolean;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p_kind not in ('umrah', 'nikah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help') then return 'kind'; end if;
  if p is null then delete from intents where uid = p_uid and kind = p_kind; return 'ok'; end if;
  select * into me from users where uid = p_uid;
  select * into old from intents where uid = p_uid and kind = p_kind;
  sc := case when p_kind = 'nikah' then 'circles' when p->>'scope' in ('city', 'all') then p->>'scope' when p->>'vis' = 'all' then 'all' else 'circles' end;
  sd := case when p->>'side' = 'help' and p_kind <> 'nikah' then 'help' else 'seek' end;
  d := case when (p->>'days')::int in (7, 30, 60) then (p->>'days')::int else 60 end;
  if sc <> 'circles' then
    if me.created > now() - interval '3 days' then return 'young'; end if;
    if (select count(*) from intents i where i.uid = p_uid and i.scope <> 'circles' and i.kind <> p_kind and i.until >= current_date) >= 3 then return 'many'; end if;
  end if;
  changed := old.uid is null or old.title is distinct from left(trim(coalesce(p->>'title', '')), 80) or old.note is distinct from left(trim(coalesce(p->>'note', '')), 140) or old.scope = 'circles';
  insert into intents(uid, kind, mode, title, note, vis, updated, until, side, scope, hidden, mh_ok, published)
  values (p_uid, p_kind, left(coalesce(p->>'mode', ''), 20), left(trim(coalesce(p->>'title', '')), 80), left(trim(coalesce(p->>'note', '')), 140),
    case when sc = 'all' then 'all' else 'circles' end, now(), current_date + d, sd, sc, false, false, now())
  on conflict (uid, kind) do update set mode = excluded.mode, title = excluded.title, note = excluded.note, vis = excluded.vis,
    updated = now(), until = current_date + d, side = excluded.side, scope = excluded.scope,
    hidden = case when changed then false else intents.hidden end,
    mh_ok = case when changed then false else intents.mh_ok end,
    published = case when changed then now() else intents.published end;
  return 'ok';
end $$;

-- ---------- the board ----------
-- the «Ищут» board as I see it for one reach; `mine` lists my requests with their numbers; `notes` are tips and thanks addressed to me
create or replace function public.lm_seek_feed(p_uid uuid, p_token text, p_scope text default 'circles') returns json
language plpgsql volatile security definer set search_path = public as $$
declare me users; items json; sc text := case when p_scope in ('city', 'all') then p_scope else 'circles' end;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into me from users where uid = p_uid;
  select coalesce(json_agg(x order by (x->>'match')::boolean desc, (x->>'updated') desc), '[]'::json) into items from (
    select json_build_object('uid', u.uid, 'name', u.name, 'nick', u.nick, 'color', u.color, 'avatar', u.avatar, 'gender', u.gender, 'city', u.city,
      'photo', case when u.show_photo and (cardinality(_lm_shared(p_uid, u.uid)) > 0 or u.gender = me.gender) then u.photo else '' end,
      'code', (_lm_shared(p_uid, u.uid))[1], 'kind', i.kind, 'mode', i.mode, 'title', i.title, 'note', i.note, 'updated', i.updated,
      'side', i.side, 'scope', i.scope,
      'resp', (select count(*) from person_asks a where a.to_uid = i.uid and a.kind = i.kind and a.created >= i.created),
      'tips', (select count(*) from seek_notes n where n.kind = 'tip' and n.owner = i.uid and n.ikind = i.kind and n.created >= i.created),
      'match', exists (select 1 from intents m where m.uid = p_uid and m.kind = i.kind and m.side <> i.side and m.until >= current_date),
      'asked', exists (select 1 from person_asks a where a.from_uid = p_uid and a.to_uid = i.uid and a.status = 'new')) x
    from intents i join users u on u.uid = i.uid
    where i.uid <> p_uid and _lm_in_sees(p_uid, i)
      and case sc
        when 'circles' then cardinality(_lm_shared(p_uid, i.uid)) > 0
        when 'city' then cardinality(_lm_shared(p_uid, i.uid)) > 0 or (me.city <> '' and lower(trim(u.city)) = lower(trim(me.city)))
        else true end
    order by i.updated desc limit 150) s;
  insert into seek_views(uid, kind, viewer)
    select (x->>'uid')::uuid, x->>'kind', p_uid from json_array_elements(items) x on conflict do nothing;
  return json_build_object('scope', sc, 'city', me.city, 'gender', me.gender,
    'young', me.created > now() - interval '3 days',
    'items', items,
    'mine', (select coalesce(json_agg(_lm_in_json(i) order by i.updated desc), '[]'::json) from intents i where i.uid = p_uid and i.kind <> 'nikah'),
    'notes', (select coalesce(json_agg(json_build_object('id', n.id, 'kind', n.kind, 'ikind', n.ikind, 'title', n.title, 'created', n.created,
        'from', json_build_object('uid', f.uid, 'name', f.name, 'color', f.color, 'avatar', f.avatar, 'photo', case when f.show_photo then f.photo else '' end),
        'owner', json_build_object('uid', o.uid, 'name', o.name, 'color', o.color, 'avatar', o.avatar, 'photo', case when o.show_photo and cardinality(_lm_shared(p_uid, o.uid)) > 0 then o.photo else '' end),
        'req', (select json_build_object('mode', i.mode, 'title', i.title, 'note', i.note, 'side', i.side) from intents i where i.uid = n.owner and i.kind = n.ikind)) order by n.created desc), '[]'::json)
      from seek_notes n join users f on f.uid = n.from_uid join users o on o.uid = n.owner
      where n.to_uid = p_uid and not n.seen and n.created > now() - interval '30 days' and not _lm_blocked(p_uid, n.from_uid)),
    'stats', _lm_seek_stats());
end $$;

-- «Через Living Muslim нашли»: how many, by topic (everyone who is signed in sees the same numbers)
create or replace function public._lm_seek_stats() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(*)::int n from seek_found group by kind) s;
$$;
revoke all on function public._lm_seek_stats() from public, anon, authenticated;

-- my requests with the numbers: who saw, who wrote (asks), who tipped; and who may be thanked
create or replace function public.lm_seek_mine(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return coalesce((select json_agg(json_build_object(
      'kind', i.kind, 'mode', i.mode, 'title', i.title, 'note', i.note, 'side', i.side, 'scope', i.scope, 'until', i.until, 'updated', i.updated,
      'hidden', i.hidden, 'checked', i.mh_ok or i.published < now() - interval '10 minutes',
      'views', (select count(*) from seek_views v where v.uid = i.uid and v.kind = i.kind and v.at >= i.created),
      'people', (select coalesce(json_agg(json_build_object('uid', p.uid, 'name', p.name, 'color', p.color, 'avatar', p.avatar, 'how', p.how, 'via', p.via) order by p.at desc), '[]'::json) from (
          select f.uid, f.name, f.color, f.avatar, 'ask' how, null::text via, a.created at
            from person_asks a join users f on f.uid = a.from_uid where a.to_uid = i.uid and a.kind = i.kind and a.created >= i.created and a.status <> 'no'
          union all
          select f.uid, f.name, f.color, f.avatar, 'tip' how, (select split_part(t.name, ' ', 1) from users t where t.uid = n.to_uid) via, n.created at
            from seek_notes n join users f on f.uid = n.from_uid where n.kind = 'tip' and n.owner = i.uid and n.ikind = i.kind and n.created >= i.created
        ) p)) order by i.updated desc)
    from intents i where i.uid = p_uid and i.kind <> 'nikah'), '[]'::json);
end $$;

-- «Подсказать»: a card for p_to about the request of p_owner (p_kind). The person I tip must be in my circles. 10 a day.
create or replace function public.lm_seek_tip(p_uid uuid, p_token text, p_owner uuid, p_kind text, p_to uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare i intents; t users; o users;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p_to = p_uid or p_to = p_owner then return 'self'; end if;
  select * into i from intents where uid = p_owner and kind = p_kind;
  if i.uid is null or not _lm_in_sees(p_uid, i) then return 'closed'; end if;
  if cardinality(_lm_shared(p_uid, p_to)) = 0 or _lm_blocked(p_to, p_uid) or _lm_blocked(p_to, p_owner) then return 'circles'; end if;
  select * into t from users where uid = p_to;
  select * into o from users where uid = p_owner;
  -- a sister's request is tipped only to sisters; a brother's to brothers (work and business also to sisters)
  if o.gender = 'f' and t.gender <> 'f' then return 'sister'; end if;
  if o.gender = 'm' and t.gender = 'f' and i.kind not in ('job', 'biz') then return 'closed'; end if;
  if (select count(*) from seek_notes where from_uid = p_uid and kind = 'tip' and created > now() - interval '1 day') >= 10 then return 'slow'; end if;
  insert into seek_notes(kind, to_uid, from_uid, owner, ikind, title) values ('tip', p_to, p_uid, p_owner, p_kind, left(i.title, 80))
    on conflict do nothing;
  return case when found then 'ok' else 'already' end;
end $$;

create or replace function public.lm_seek_note_seen(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update seek_notes set seen = true where id = p_id and to_uid = p_uid;
  return found;
end $$;

-- «Нашёл ✓»: the request closes, the helpers (people who wrote or tipped) get thanks and a badge «Помог найти»
drop function if exists public.lm_seek_found(uuid, text, text, uuid[]);
create or replace function public.lm_seek_found(p_uid uuid, p_token text, p_kind text, p_helpers jsonb default '[]') returns json
language plpgsql volatile security definer set search_path = public as $$
declare i intents; h uuid; ok uuid[] := '{}';
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into i from intents where uid = p_uid and kind = p_kind;
  if i.uid is null then return json_build_object('error', 'gone'); end if;
  for h in select (x#>>'{}')::uuid from jsonb_array_elements(coalesce(p_helpers, '[]'::jsonb)) x where jsonb_typeof(x) = 'string' limit 20 loop
    if h <> p_uid and (exists (select 1 from person_asks a where a.from_uid = h and a.to_uid = p_uid and a.kind = p_kind and a.created >= i.created)
        or exists (select 1 from seek_notes n where n.kind = 'tip' and n.owner = p_uid and n.ikind = p_kind and (n.from_uid = h or n.to_uid = h) and n.created >= i.created)) then
      ok := array_append(ok, h);
    end if;
  end loop;
  insert into seek_found(uid, kind, side, mode, title, helpers) values (p_uid, p_kind, i.side, i.mode, i.title, ok);
  foreach h in array ok loop
    insert into seek_notes(kind, to_uid, from_uid, owner, ikind, title) values ('thanks', h, p_uid, p_uid, p_kind, left(i.title, 80));
  end loop;
  delete from intents where uid = p_uid and kind = p_kind;
  return json_build_object('ok', true, 'thanked', cardinality(ok), 'stats', _lm_seek_stats());
end $$;

-- pushes: «Тебя подсказали» and «Спасибо» (api/push-tick.js seekPush), once each
create or replace function public.lm_seek_push(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare out json;
begin
  if p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  select coalesce(json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs,
      'k', n.kind, 'ikind', n.ikind, 'who', split_part(f.name, ' ', 1), 'owner', split_part(o.name, ' ', 1), 'title', n.title)), '[]'::json) into out
  from seek_notes n join users f on f.uid = n.from_uid join users o on o.uid = n.owner join push_subs s on s.uid = n.to_uid
  where not n.pushed and n.created > now() - interval '1 day' and not _lm_blocked(n.to_uid, n.from_uid);
  update seek_notes set pushed = true where not pushed;
  return out;
end $$;

-- the profile: the badge «Помог найти · N» and the new fields of «Сейчас»
create or replace function public.lm_person(p_uid uuid, p_token text, p_other uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare u users; me users; sh text[];
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into u from users where uid = p_other;
  select * into me from users where uid = p_uid;
  if u.uid is null or _lm_blocked(p_uid, p_other) then return null; end if;
  sh := _lm_shared(p_uid, p_other);
  if p_other <> p_uid and cardinality(sh) = 0 and (not u.findable or u.nick is null)
    and not exists (select 1 from intents i where i.uid = p_other and _lm_in_sees(p_uid, i)) then return null; end if;
  if p_other <> p_uid and u.sisters_only and me.gender <> 'f' and cardinality(sh) = 0 then return null; end if;
  return json_build_object('uid', u.uid, 'name', u.name, 'nick', u.nick, 'bio', u.bio, 'avatar', u.avatar, 'color', u.color,
    'gender', u.gender, 'city', u.city, 'since', u.created,
    'photo', case when u.show_photo and (cardinality(sh) > 0 or p_other = p_uid or u.gender = me.gender) then u.photo else '' end,
    'shared', to_json(sh),
    'intents', coalesce((select json_agg(_lm_in_json(i) order by i.updated desc) from intents i where i.uid = p_other
      and (p_other = p_uid or _lm_in_sees(p_uid, i))), '[]'::json),
    'can', json_build_object('hi', _lm_can_ask(p_uid, p_other, 'hi'), 'umrah', _lm_can_ask(p_uid, p_other, 'umrah'),
      'job', _lm_can_ask(p_uid, p_other, 'job'), 'biz', _lm_can_ask(p_uid, p_other, 'biz'), 'study', _lm_can_ask(p_uid, p_other, 'study'),
      'home', _lm_can_ask(p_uid, p_other, 'home'), 'ride', _lm_can_ask(p_uid, p_other, 'ride'), 'advice', _lm_can_ask(p_uid, p_other, 'advice'), 'help', _lm_can_ask(p_uid, p_other, 'help')),
    'asked', exists (select 1 from person_asks where from_uid = p_uid and to_uid = p_other and status = 'new'),
    'helped', (select count(*) from seek_found f where f.helpers @> array[p_other]),
    'chat', (select a.code from person_asks a where a.status = 'yes' and a.code <> ''
      and ((a.from_uid = p_uid and a.to_uid = p_other) or (a.from_uid = p_other and a.to_uid = p_uid))
      and exists (select 1 from members m where m.code = a.code and m.uid = p_uid) order by a.created desc limit 1));
end $$;

-- ---------- Мухтасиб ----------
-- requests that reach beyond one's circles are checked once each (ref = uid:kind:published)
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '_lm_mh_scan_base') then
    alter function public.lm_mh_scan(text) rename to _lm_mh_scan_base;
  end if;
end $$;
revoke all on function public._lm_mh_scan_base(text) from public, anon, authenticated;

create or replace function public._lm_seek_ref(i intents) returns text
language sql immutable as $$ select i.uid::text || ':' || i.kind || ':' || floor(extract(epoch from i.published))::bigint::text $$;

create or replace function public.lm_mh_scan(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  r := _lm_mh_scan_base(p_secret);
  if r is null then return null; end if;
  return r || jsonb_build_object('seek', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select _lm_seek_ref(i) ref, i.uid who, i.kind, i.side, i.scope, i.mode, i.title, i.note, u.gender, u.city, i.published
    from intents i join users u on u.uid = i.uid
    where i.scope <> 'circles' and not i.mh_ok and not i.hidden and i.until >= current_date
      and not exists (select 1 from mh_items m where m.src = 'seek' and m.ref = _lm_seek_ref(i))
    order by i.published limit 50) x));
end $$;
revoke all on function public.lm_mh_scan(text) from public, anon, authenticated;
grant execute on function public.lm_mh_scan(text) to anon, authenticated;

-- what Мухтасиб decided reaches the request: ok/false → shown; hidden/warn/mute/ban → hidden
create or replace function public._lm_seek_mh() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; k text;
begin
  if new.src <> 'seek' then return new; end if;
  u := split_part(new.ref, ':', 1)::uuid; k := split_part(new.ref, ':', 2);
  if new.decision in ('ok', 'false', 'none') or (new.status = 'auto' and new.label in ('ok', 'false') and coalesce(new.decision, '') = '') then
    update intents set mh_ok = true, hidden = false where uid = u and kind = k and _lm_seek_ref(intents) = new.ref;
  elsif new.did = 'hidden' or new.decision in ('warn', 'mute7', 'ban', 'ban_del', 'fix', 'hide') then
    update intents set hidden = true where uid = u and kind = k and _lm_seek_ref(intents) = new.ref;
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists lm_seek_mh on public.mh_items;
create trigger lm_seek_mh after insert or update on public.mh_items for each row execute function public._lm_seek_mh();

-- hide / show a request from the queue
create or replace function public._lm_mh_hide(p_id bigint, p_hide boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare it mh_items; m chat_msgs; pid bigint;
begin
  select * into it from mh_items where id = p_id;
  if it.id is null then return false; end if;
  if it.src = 'seek' then
    update intents set hidden = p_hide, mh_ok = not p_hide where uid = split_part(it.ref, ':', 1)::uuid and kind = split_part(it.ref, ':', 2);
    return found;
  end if;
  if it.src = 'chat' then
    select * into m from chat_msgs where id = (it.ctx->>'msg')::bigint;
    if m.id is null then return false; end if;
    if p_hide then
      if m.kind <> 'text' or m.deleted then return false; end if;
      update mh_items set backup = jsonb_build_object('body', m.body, 'reacts', m.reacts) where id = p_id;
      update chat_msgs set deleted = true, body = '' where id = m.id;
    elsif it.backup is not null then
      update chat_msgs set deleted = false, body = coalesce(it.backup->>'body', ''), reacts = coalesce(it.backup->'reacts', '{}'::jsonb) where id = m.id;
      update mh_items set backup = null where id = p_id;
    end if;
    return true;
  end if;
  pid := nullif(regexp_replace(it.ref, '^[a-z]:', ''), '')::bigint;
  if it.src = 'cpost' or (it.src = 'post' and it.ref like 'c:%') then update circle_posts set hidden = p_hide where id = pid; return found; end if;
  if it.src = 'upost' or (it.src = 'post' and it.ref like 'u:%') then update user_posts set hidden = p_hide where id = pid; return found; end if;
  if it.src = 'dua' or (it.src = 'post' and it.ref like 'd:%') then update common_dua set hidden = p_hide where id = pid; return found; end if;
  return false;
exception when others then return false;
end $$;

create or replace function public._lm_mh_where(p_src text, p_ctx jsonb, p_en boolean) returns text
language sql immutable as $$
  select case p_src
    when 'chat' then case when coalesce(p_ctx->>'circle', '') <> '' then (case when p_en then 'in the circle «' else 'в круге «' end) || (p_ctx->>'circle') || '»' else case when p_en then 'in a circle' else 'в круге' end end
    when 'dm' then case when p_en then 'in private messages' else 'в личных сообщениях' end
    when 'story' then case when p_en then 'in a story' else 'в сторис' end
    when 'cpost' then case when p_en then 'in a circle post' else 'в посте круга' end
    when 'upost' then case when p_en then 'in the Feed' else 'в Ленте' end
    when 'post' then case when p_en then 'in a post' else 'в посте' end
    when 'dua' then case when p_en then 'in the common dua' else 'в общих дуа' end
    when 'seek' then case when p_en then 'in «Looking for»' else 'в «Ищут»' end
    when 'nikah_rep' then case when p_en then 'in your nikah profile' else 'в анкете никаха' end
    when 'nikah' then case when p_en then 'in your nikah profile' else 'в анкете никаха' end
    when 'guide_rep' then case when p_en then 'in your guide profile' else 'в анкете гида' end
    else '' end;
$$;

-- ---------- rights ----------
revoke all on function public.lm_seek_feed(uuid, text, text), public.lm_seek_mine(uuid, text), public.lm_seek_tip(uuid, text, uuid, text, uuid),
  public.lm_seek_note_seen(uuid, text, bigint), public.lm_seek_found(uuid, text, text, jsonb), public.lm_seek_push(text),
  public._lm_seek_reach(users, users, intents), public._lm_seek_ref(intents), public._lm_seek_mh() from public;
grant execute on function public.lm_seek_feed(uuid, text, text), public.lm_seek_mine(uuid, text), public.lm_seek_tip(uuid, text, uuid, text, uuid),
  public.lm_seek_note_seen(uuid, text, bigint), public.lm_seek_found(uuid, text, text, jsonb), public.lm_seek_push(text) to anon, authenticated;
select 'seek ready' as status;
