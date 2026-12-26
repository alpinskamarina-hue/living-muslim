-- «Рост Никаха» (Ильгиз 26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён): the goal of the week,
-- where profiles come from, partners with their own links, online meetings for sisters, stories of pairs, letters about
-- interest, whom I vouched for. The desk is for the owner and a person of the team with the right «nikahdesk».
-- Nobody of the team reads a profile here: only numbers. Partners are not paid and see only how many profiles came.
-- Paste into Supabase → SQL Editor and press Run, after karina-hq.sql and nikah-desk2.sql. Only adds; safe to run again.

-- ===== tables =====

-- Where a person came from when the profile was made. Older profiles have no row.
create table if not exists public.nk_src (
  uid uuid primary key references public.nikah_profiles(uid) on delete cascade,
  src text not null check (length(src) between 1 and 60),
  created timestamptz not null default now()
);
create index if not exists nk_src_src on public.nk_src (src);

create table if not exists public.nk_goals (
  week date primary key,                                   -- Monday (Amsterdam)
  n int not null check (n between 1 and 1000),
  who text not null default 'f' check (who in ('f', 'm', 'any')),
  country text not null default '',                        -- '' = every country
  author text not null default '',
  at timestamptz not null default now()
);

create table if not exists public.nk_partners (
  id bigserial primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,30}$'),                      -- /nikah?p=<slug>
  key text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), -- /nikah/p/<key>: the partner's own page
  name text not null check (length(name) between 1 and 60),
  kind text not null default '' check (length(kind) <= 60),
  city text not null default '' check (length(city) <= 60),
  note text not null default '' check (length(note) <= 600),
  st text not null default 'new' check (st in ('new', 'wait', 'reply', 'date', 'help', 'off')),
  remind date,
  touched timestamptz not null default now(),              -- the last change of the step
  created timestamptz not null default now()
);

create table if not exists public.nk_meets (
  id bigserial primary key,
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), -- /nikah/m/<code>
  title text not null check (length(title) between 3 and 100),
  about text not null default '' check (length(about) <= 600),
  host text not null default '' check (length(host) <= 60),
  guest text not null default '' check (length(guest) <= 80),
  at timestamptz not null,
  tz text not null default 'Europe/Amsterdam' check (tz ~ '^[A-Za-z0-9_+/-]{2,40}$'),
  dur int not null default 60 check (dur between 15 and 240),
  url text not null default '' check (url = '' or (length(url) <= 400 and url ~ '^https://[^\s"<>]{4,}$')),
  came int check (came between 0 and 10000),
  result text not null default '' check (length(result) <= 1000),
  done_at timestamptz,                                     -- the result is written
  off_at timestamptz,                                      -- cancelled
  created timestamptz not null default now()
);
create index if not exists nk_meets_at on public.nk_meets (at);
create table if not exists public.nk_meet_signs (
  meet bigint not null references public.nk_meets(id) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  lang text not null default 'ru',
  tz text not null default '',
  asked int not null default 0,                            -- how many questions, not which ones
  came timestamptz,                                        -- opened the broadcast
  day_at timestamptz, hour_at timestamptz,                 -- the reminders already sent
  tell text not null default '' check (tell in ('', 'moved', 'off')),
  tok text not null default replace(gen_random_uuid()::text, '-', ''),
  created timestamptz not null default now(),
  primary key (meet, uid)
);
-- Questions before a meeting: nothing here says who asked.
create table if not exists public.nk_meet_qs (
  id uuid primary key default gen_random_uuid(),
  meet bigint not null references public.nk_meets(id) on delete cascade,
  t text not null check (length(t) between 3 and 400),
  st text not null default 'new' check (st in ('new', 'plan', 'imam', 'drop')),
  day date not null default current_date
);

-- One story for one pair that wrote «Мы заключили никах». Nothing is asked twice.
create table if not exists public.nk_stories (
  id bigserial primary key,
  room uuid not null unique references public.nikah_rooms(id) on delete cascade,
  yes_m boolean, yes_f boolean,                            -- «Можно рассказать?»; null = no answer yet
  words_m text not null default '' check (length(words_m) <= 600),
  words_f text not null default '' check (length(words_f) <= 600),
  t text not null default '' check (length(t) <= 1200),
  ok_m boolean not null default false, ok_f boolean not null default false,  -- read this very text and agreed
  st text not null default 'ask' check (st in ('ask', 'draft', 'read', 'out', 'off')),
  site boolean not null default true, soc boolean not null default true,
  fixed text not null default '' check (fixed in ('', 'pair')),              -- the last text is the pair's own
  out_at timestamptz, off_at timestamptz,
  touched timestamptz not null default now(),
  created timestamptz not null default now()
);

-- Letters about interest: off by one tap, one a day.
create table if not exists public.nk_mail (
  uid uuid primary key references public.users(uid) on delete cascade,
  off boolean not null default false,
  tok text not null unique default replace(gen_random_uuid()::text, '-', ''),
  last_at timestamptz
);

alter table public.nk_src enable row level security;
alter table public.nk_goals enable row level security;
alter table public.nk_partners enable row level security;
alter table public.nk_meets enable row level security;
alter table public.nk_meet_signs enable row level security;
alter table public.nk_meet_qs enable row level security;
alter table public.nk_stories enable row level security;
alter table public.nk_mail enable row level security;
revoke all on public.nk_src, public.nk_goals, public.nk_partners, public.nk_meets, public.nk_meet_signs, public.nk_meet_qs, public.nk_stories, public.nk_mail from public, anon, authenticated;

-- ===== where from =====

create or replace function public._lm_ng_week(p timestamptz default now()) returns date language sql stable as $$
  select date_trunc('week', p at time zone 'Europe/Amsterdam')::date;
$$;
create or replace function public._lm_ng_t0(p_week date) returns timestamptz language sql stable as $$
  select p_week::timestamp at time zone 'Europe/Amsterdam';
$$;

-- One name for one source: p:<partner>, m:<meeting>, s<post>, tg, net:<network>, find, a (a shared profile), mail, app, '' = not known.
create or replace function public._lm_ng_key(p_utm text, p_ref text default '') returns text language sql immutable as $$
  select case when u ~ '^(p:[a-z0-9-]{2,30}|m:[a-z0-9]{6,12}|s\d{1,9}|a|app)$' then u
    when u ~ '^mail' then 'mail'
    when r ~ '(^|\.)(t\.me|telegram\.org|telegram\.me)$' then 'tg'
    when r ~ '(^|\.)(instagram\.com|facebook\.com|threads\.(com|net)|youtube\.com|tiktok\.com|vk\.com|x\.com|t\.co)$' then 'net:' || substring(r from '([a-z0-9-]+\.[a-z]+)$')
    when r ~ '(^|\.)(google|yandex|bing|duckduckgo|mail)\.' then 'find' else '' end
  from (select lower(coalesce(p_utm, '')) u, lower(case when p_utm ~* '^r:' then substr(p_utm, 3) else coalesce(p_ref, '') end) r) x;
$$;

-- From the phone, right after the first saving of the profile.
create or replace function public.lm_nikah_src(p_uid uuid, p_token text, p_src text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare k text := _lm_ng_key(left(coalesce(p_src, ''), 80));
begin
  if not _lm_ok(p_uid, p_token) or k = '' then return false; end if;
  insert into nk_src(uid, src) select p.uid, k from nikah_profiles p where p.uid = p_uid and p.created > now() - interval '2 days' on conflict do nothing;
  return found;
end $$;

-- ===== the goal, the numbers, what needs attention =====

create or replace function public._lm_ng_goal(p_week date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w date := coalesce(p_week, _lm_ng_week()); g nk_goals; l nk_goals;
begin
  select * into g from nk_goals where week = w;
  if g.week is null then
    select * into l from nk_goals where week < w order by week desc limit 1;
    return jsonb_build_object('week', w, 'set', false, 'last', case when l.week is not null then jsonb_build_object('n', l.n, 'who', l.who, 'country', l.country) end);
  end if;
  return jsonb_build_object('week', w, 'set', true, 'n', g.n, 'who', g.who, 'country', g.country,
    'by', coalesce((select case when role = 'super' then 'Ильгиз' else name end from lm_team where email = g.author), ''),
    'got', (select count(*) from nikah_profiles p where p.created >= _lm_ng_t0(w) and p.created < _lm_ng_t0(w + 7)
      and (g.who = 'any' or p.gender = g.who) and (g.country = '' or lower(p.data->>'country') = lower(g.country))));
end $$;

-- What waits. tag work = known, being done; the rest is counted in the red number.
create or replace function public._lm_ng_attn() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g jsonb := _lm_ng_goal(); f int; m int; out jsonb := '[]'::jsonb; r record;
begin
  if not (g->>'set')::boolean then out := out || jsonb_build_object('k', 'goal', 't', 'Цель на неделю не поставлена', 's', 'без неё не видно, получается ли', 'go', 'goal'); end if;
  select count(*) filter (where gender = 'f'), count(*) filter (where gender = 'm') into f, m from nikah_profiles where active;
  if m - f >= 3 and m > f * 1.3 then
    out := out || jsonb_build_object('k', 'bro', 't', 'Братьев больше, чем сестёр', 's', case when g->>'who' = 'f' then 'цель недели уже про сестёр' else 'на этой неделе лучше звать только сестёр' end, 'go', 'goal', 'work', g->>'who' is not distinct from 'f');
  elsif f - m >= 3 and f > m * 1.3 then
    out := out || jsonb_build_object('k', 'sis', 't', 'Сестёр больше, чем братьев', 's', case when g->>'who' = 'm' then 'цель недели уже про братьев' else 'на этой неделе лучше звать братьев' end, 'go', 'goal', 'work', g->>'who' is not distinct from 'm');
  end if;
  for r in select * from nk_partners where st <> 'off' and ((st = 'reply' and touched < now() - interval '1 day') or remind <= (now() at time zone 'Europe/Amsterdam')::date or (st = 'wait' and remind is null and touched < now() - interval '4 days')) order by st <> 'reply', touched limit 6 loop
    out := out || jsonb_build_object('k', 'partner', 'id', r.id, 't', case when r.st = 'reply' then r.name || ' ждёт ответа' else r.name || ': пора напомнить о себе' end,
      's', case when r.st = 'reply' then _lm_nk_ru(_lm_nk_days(r.touched), 'день', 'дня', 'дней') || ', партнёр может остыть' else 'последний шаг ' || to_char(r.touched at time zone 'Europe/Amsterdam', 'DD.MM') end, 'go', 'part');
  end loop;
  for r in select x.*, (select count(*) from nk_meet_qs q where q.meet = x.id and q.st = 'new') qs from nk_meets x where off_at is null and done_at is null loop
    if r.at + make_interval(mins => r.dur) < now() then out := out || jsonb_build_object('k', 'meet', 'id', r.id, 't', 'Нужен итог встречи', 's', '«' || r.title || '»', 'go', 'meet');
    elsif r.url = '' and r.at < now() + interval '3 days' then out := out || jsonb_build_object('k', 'meet', 'id', r.id, 't', 'У встречи нет ссылки на эфир', 's', '«' || r.title || '», ' || to_char(r.at at time zone r.tz, 'DD.MM в HH24:MI'), 'go', 'meet');
    elsif r.qs > 0 then out := out || jsonb_build_object('k', 'meet', 'id', r.id, 't', 'Вопросы к встрече: ' || r.qs, 's', '«' || r.title || '»', 'go', 'meet'); end if;
  end loop;
  for r in select * from nk_stories where st = 'draft' loop
    out := out || jsonb_build_object('k', 'story', 'id', r.id, 't', 'Пара согласна рассказать историю', 's', 'нужен текст, история № ' || r.id, 'go', 'story');
  end loop;
  return out;
end $$;
create or replace function public._lm_ng_n(p jsonb) returns int language sql immutable as $$ select count(*)::int from jsonb_array_elements(p) x where not coalesce((x->>'work')::boolean, false); $$;

-- The number in the menu.
create or replace function public.lm_ng_n() returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return _lm_ng_n(_lm_ng_attn());
end $$;

create or replace function public._lm_ng_srcs(p_from timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (select _lm_ng_key(utm, ref) k, count(distinct vid) n from visits where page = 'nikah' and day >= (p_from at time zone 'utc')::date group by 1),
  m as (select coalesce(s.src, '') k, count(*) n, count(*) filter (where p.gender = 'f') f from nikah_profiles p left join nk_src s on s.uid = p.uid where p.created >= p_from group by 1),
  a as (select coalesce(o.k, m.k) k, coalesce(o.n, 0) opens, coalesce(m.n, 0) made, coalesce(m.f, 0) f from o full join m on m.k = o.k)
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'opens', x.opens, 'made', x.made, 'f', x.f, 't', case
      when x.k like 'p:%' then coalesce((select concat_ws(', ', name, nullif(kind, '')) from nk_partners where slug = substr(x.k, 3)), 'ссылка удалена')
      when x.k like 'm:%' then coalesce((select title from nk_meets where code = substr(x.k, 3)), '')
      when x.k ~ '^s\d' then coalesce((select nullif(topic, '') from safir_items where id = substr(x.k, 2)::bigint), 'пост ' || x.k) else '' end) order by x.made desc, x.opens desc), '[]'::jsonb)
  from (select * from a where opens + made > 0 order by made desc, opens desc limit 14) x;
$$;

create or replace function public.lm_ng() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w date := _lm_ng_week(); nx nk_meets;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select * into nx from nk_meets where off_at is null and at + make_interval(mins => dur) > now() order by at limit 1;
  return jsonb_build_object('goal', _lm_ng_goal(),
    'f', (select count(*) from nikah_profiles where active and gender = 'f'), 'm', (select count(*) from nikah_profiles where active and gender = 'm'),
    'rooms', (select count(*) from nikah_rooms where created >= _lm_ng_t0(w)), 'rooms_prev', (select count(*) from nikah_rooms where created >= _lm_ng_t0(w - 7) and created < _lm_ng_t0(w)),
    'done', (select count(*) from nikah_rooms where status = 'done'),
    'src', _lm_ng_srcs(now() - interval '7 days'),
    'weeks', (select jsonb_agg(jsonb_build_object('week', d.d, 'f', (select count(*) from nikah_profiles p where p.gender = 'f' and p.created >= _lm_ng_t0(d.d) and p.created < _lm_ng_t0(d.d + 7)),
        'm', (select count(*) from nikah_profiles p where p.gender = 'm' and p.created >= _lm_ng_t0(d.d) and p.created < _lm_ng_t0(d.d + 7))) order by d.d) from (select w - 7 * i d from generate_series(0, 3) i) d),
    'team', jsonb_build_object('partners', (select count(*) from nk_partners where st <> 'off'), 'fresh', (select count(*) from nk_partners where st <> 'off' and created > now() - interval '7 days'),
      'help', (select count(*) from nk_partners where st = 'help'),
      'meet', case when nx.id is not null then jsonb_build_object('at', nx.at, 'tz', nx.tz, 'n', (select count(*) from nk_meet_signs where meet = nx.id)) end,
      'stories', (select count(*) from nk_stories where st in ('draft', 'read')), 'asks', (select count(*) from nk_stories where st = 'ask'), 'out', (select count(*) from nk_stories where st = 'out')),
    'attn', _lm_ng_attn(),
    'desk', (select coalesce(jsonb_agg(jsonb_build_object('email', t.email, 'name', t.name)), '[]'::jsonb) from lm_team t where t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do'));
end $$;

create or replace function public.lm_ng_goal(p_n int, p_who text, p_country text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c text := lower(trim(coalesce(p_country, '')));
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if p_n is null or p_n not between 1 and 1000 or p_who is null or p_who not in ('f', 'm', 'any') or c !~ '^([a-z]{2})?$' then return jsonb_build_object('error', 'bad'); end if;
  insert into nk_goals(week, n, who, country, author) values (_lm_ng_week(), p_n, p_who, c, _lm_me())
    on conflict (week) do update set n = excluded.n, who = excluded.who, country = excluded.country, author = excluded.author, at = now();
  perform _lm_team_log('nkgrow', 'цель недели: ' || p_n || case p_who when 'f' then ' новых сестёр' when 'm' then ' новых братьев' else ' новых анкет' end, upper(c));
  return jsonb_build_object('ok', true);
end $$;

-- ===== partners =====

create or replace function public._lm_ng_partner(r nk_partners) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(r) || jsonb_build_object('days', _lm_nk_days(r.touched),
    'due', r.remind is not null and r.remind <= (now() at time zone 'Europe/Amsterdam')::date or (r.st = 'wait' and r.remind is null and r.touched < now() - interval '4 days'),
    'opens', (select count(distinct vid) from visits where page = 'nikah' and utm = 'p:' || r.slug),
    'made', (select count(*) from nk_src s where s.src = 'p:' || r.slug),
    'f', (select count(*) from nk_src s join nikah_profiles p on p.uid = s.uid where s.src = 'p:' || r.slug and p.gender = 'f'),
    'rooms', (select count(*) from nikah_rooms x where exists (select 1 from nk_src s where s.src = 'p:' || r.slug and s.uid in (x.m_uid, x.f_uid))));
$$;
create or replace function public.lm_ng_partners() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return (select coalesce(jsonb_agg(_lm_ng_partner(r) order by array_position(array['reply', 'date', 'wait', 'new', 'help', 'off'], r.st), r.touched), '[]'::jsonb) from nk_partners r);
end $$;

-- p: name, kind, city, note, slug (only when new; an old link must go on working).
create or replace function public.lm_ng_partner(p_id bigint, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare nm text := left(trim(coalesce(p->>'name', '')), 60); s text := lower(trim(coalesce(p->>'slug', ''))); base text; i int := 1; nid bigint;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if nm = '' then return jsonb_build_object('error', 'name'); end if;
  if p_id is not null then
    update nk_partners set name = nm, kind = left(trim(coalesce(p->>'kind', '')), 60), city = left(trim(coalesce(p->>'city', '')), 60), note = left(trim(coalesce(p->>'note', '')), 600) where id = p_id returning id into nid;
    if nid is null then return jsonb_build_object('error', 'gone'); end if;
    perform _lm_team_log('nkgrow', 'партнёр изменён', nm);
    return jsonb_build_object('id', nid);
  end if;
  if (select count(*) from nk_partners) >= 500 then return jsonb_build_object('error', 'many'); end if;
  s := left(trim(both '-' from regexp_replace(s, '[^a-z0-9-]+', '-', 'g')), 24);
  if length(s) < 2 then s := 'p' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6); end if;
  base := s;
  while exists (select 1 from nk_partners where slug = s) loop i := i + 1; s := base || '-' || i; end loop;
  insert into nk_partners(slug, name, kind, city, note) values (s, nm, left(trim(coalesce(p->>'kind', '')), 60), left(trim(coalesce(p->>'city', '')), 60), left(trim(coalesce(p->>'note', '')), 600)) returning id into nid;
  perform _lm_team_log('nkgrow', 'новый партнёр', nm);
  return jsonb_build_object('id', nid);
end $$;

-- p_act: a step (new | wait | reply | date | help | off), or later: remind me in p_days days.
create or replace function public.lm_ng_partner_act(p_id bigint, p_act text, p_days int default 3) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r nk_partners;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if p_act = 'later' then
    update nk_partners set remind = (now() at time zone 'Europe/Amsterdam')::date + least(90, greatest(1, coalesce(p_days, 3))) where id = p_id returning * into r;
  elsif p_act in ('new', 'wait', 'reply', 'date', 'help', 'off') then
    update nk_partners set st = p_act, touched = now(), remind = null where id = p_id returning * into r;
  end if;
  if r.id is null then return jsonb_build_object('error', 'gone'); end if;
  perform _lm_team_log('nkgrow', case p_act when 'later' then 'напомнить о партнёре ' || to_char(r.remind, 'DD.MM') when 'new' then 'партнёр: написать' when 'wait' then 'партнёр: ждём ответа' when 'reply' then 'партнёр: нужно ответить'
    when 'date' then 'партнёр: назначить дату' when 'help' then 'партнёр помогает' else 'партнёр убран' end, r.name);
  return jsonb_build_object('ok', true);
end $$;

-- The partner's own page: only the numbers of the link.
create or replace function public.lm_nikah_partner(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', r.name, 'slug', r.slug, 'opens', (_lm_ng_partner(r)->>'opens')::int, 'made', (_lm_ng_partner(r)->>'made')::int)
  from nk_partners r where r.key = p_key and r.st <> 'off';
$$;

-- ===== meetings for sisters =====

create or replace function public._lm_ng_over(m nk_meets) returns boolean language sql stable as $$ select m.at + make_interval(mins => m.dur) < now(); $$;

create or replace function public.lm_ng_meets() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('over', _lm_ng_over(m),
      'n', (select count(*) from nk_meet_signs s where s.meet = m.id), 'came_auto', (select count(*) from nk_meet_signs s where s.meet = m.id and s.came is not null),
      -- the profile appeared after the meeting: its sisters, or those who came by the link of the meeting
      'made', (select count(*) from nikah_profiles p where (p.created > m.at and exists (select 1 from nk_meet_signs s where s.meet = m.id and s.uid = p.uid)) or exists (select 1 from nk_src x where x.uid = p.uid and x.src = 'm:' || m.code)),
      'qs', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 't', q.t, 'st', q.st) order by q.st <> 'new', q.day, q.id), '[]'::jsonb) from nk_meet_qs q where q.meet = m.id and q.st <> 'drop')) order by m.at desc), '[]'::jsonb)
    from (select * from nk_meets where off_at is null order by at desc limit 60) m);
end $$;

create or replace function public.lm_ng_meet(p_id bigint, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m nk_meets; v_at timestamptz; nid bigint; u text := trim(coalesce(p->>'url', '')); z text := coalesce(p->>'tz', ''); d int;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if length(trim(coalesce(p->>'title', ''))) < 3 then return jsonb_build_object('error', 'title'); end if;
  if u <> '' and (length(u) > 400 or u !~ '^https://[^\s"<>]{4,}$') then return jsonb_build_object('error', 'url'); end if;
  begin v_at := (p->>'at')::timestamptz; d := coalesce(nullif(p->>'dur', '')::int, 60); perform now() at time zone z; exception when others then return jsonb_build_object('error', 'at'); end;
  if v_at is null or d not between 15 and 240 then return jsonb_build_object('error', 'at'); end if;
  if p_id is null then
    if v_at < now() then return jsonb_build_object('error', 'past'); end if;
    insert into nk_meets(title, about, host, guest, at, tz, dur, url) values (left(trim(p->>'title'), 100), left(trim(coalesce(p->>'about', '')), 600), left(trim(coalesce(p->>'host', '')), 60), left(trim(coalesce(p->>'guest', '')), 80), v_at, z, d, u) returning id into nid;
    perform _lm_team_log('nkgrow', 'новая встреча', left(trim(p->>'title'), 100));
    return jsonb_build_object('id', nid);
  end if;
  select * into m from nk_meets where id = p_id and off_at is null for update;
  if m.id is null then return jsonb_build_object('error', 'gone'); end if;
  if v_at <> m.at and v_at < now() then return jsonb_build_object('error', 'past'); end if;
  update nk_meets set title = left(trim(p->>'title'), 100), about = left(trim(coalesce(p->>'about', '')), 600), host = left(trim(coalesce(p->>'host', '')), 60), guest = left(trim(coalesce(p->>'guest', '')), 80), at = v_at, tz = z, dur = d, url = u where id = p_id;
  if v_at <> m.at then update nk_meet_signs set tell = 'moved', day_at = null, hour_at = null where meet = p_id; end if; -- everybody who signed up is told
  perform _lm_team_log('nkgrow', case when v_at <> m.at then 'встреча перенесена' else 'встреча изменена' end, left(trim(p->>'title'), 100));
  return jsonb_build_object('id', p_id);
end $$;

-- off: cancel (those who signed up get a letter); done: the result.
create or replace function public.lm_ng_meet_act(p_id bigint, p_act text, p_came int default null, p_t text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m nk_meets;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select * into m from nk_meets where id = p_id and off_at is null for update;
  if m.id is null then return jsonb_build_object('error', 'gone'); end if;
  if p_act = 'off' then
    if _lm_ng_over(m) then return jsonb_build_object('error', 'over'); end if;
    update nk_meets set off_at = now() where id = p_id; update nk_meet_signs set tell = 'off' where meet = p_id;
    perform _lm_team_log('nkgrow', 'встреча отменена', m.title);
  elsif p_act = 'done' then
    if not _lm_ng_over(m) then return jsonb_build_object('error', 'early'); end if;
    update nk_meets set done_at = now(), came = least(10000, greatest(0, p_came)), result = left(trim(coalesce(p_t, '')), 1000) where id = p_id;
    perform _lm_team_log('nkgrow', 'итог встречи', m.title);
  else return jsonb_build_object('error', 'bad'); end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.lm_ng_meet_q(p_id uuid, p_st text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') or p_st is null or p_st not in ('new', 'plan', 'imam', 'drop') then return false; end if;
  update nk_meet_qs set st = p_st where id = p_id;
  return found;
end $$;

-- The page of a meeting. The link of the broadcast is never here: only lm_nikah_meet_go gives it.
create or replace function public.lm_nikah_meet_page(p_code text, p_uid uuid default null, p_token text default '') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m nk_meets; me boolean;
begin
  select * into m from nk_meets where code = lower(left(coalesce(p_code, ''), 12));
  if m.id is null then return jsonb_build_object('state', 'none'); end if;
  if m.off_at is not null then return jsonb_build_object('state', 'off', 'title', m.title); end if;
  me := p_uid is not null and _lm_ok(p_uid, p_token) and exists (select 1 from nk_meet_signs where meet = m.id and uid = p_uid);
  return jsonb_build_object('state', case when _lm_ng_over(m) then 'over' else 'ok' end, 'title', m.title, 'about', m.about, 'host', m.host, 'guest', m.guest, 'at', m.at, 'tz', m.tz, 'dur', m.dur, 'mine', me,
    'open', me and m.url <> '' and now() > m.at - interval '1 hour' and not _lm_ng_over(m));
end $$;

create or replace function public.lm_nikah_meet_sign(p_uid uuid, p_token text, p_code text, p_q text default '', p_lang text default 'ru', p_tz text default '') returns text
language plpgsql volatile security definer set search_path = public as $$
declare m nk_meets; q text := left(trim(coalesce(p_q, '')), 400); n int;
begin
  if not _lm_ok(p_uid, p_token) or not exists (select 1 from users u join auth.users a on a.id = u.auth_id where u.uid = p_uid and a.email_confirmed_at is not null) then return 'auth'; end if;
  select * into m from nk_meets where code = lower(left(coalesce(p_code, ''), 12)) and off_at is null;
  if m.id is null or _lm_ng_over(m) then return 'over'; end if;
  if exists (select 1 from users where uid = p_uid and gender = 'm') or exists (select 1 from nikah_profiles where uid = p_uid and gender = 'm') then return 'sisters'; end if;
  if q <> '' and _lm_nk_has_contact(q) then return 'contact'; end if;
  insert into nk_meet_signs(meet, uid, lang, tz) values (m.id, p_uid, case when p_lang = 'en' then 'en' else 'ru' end, case when p_tz ~ '^[A-Za-z0-9_+/-]{2,40}$' then p_tz else '' end) on conflict do nothing;
  if length(q) >= 3 then
    update nk_meet_signs set asked = asked + 1 where meet = m.id and uid = p_uid and asked < 3;
    get diagnostics n = row_count;
    if n = 0 then return 'many'; end if;
    insert into nk_meet_qs(meet, t) values (m.id, q);
  end if;
  return 'ok';
end $$;
create or replace function public.lm_nikah_meet_leave(p_uid uuid, p_token text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  delete from nk_meet_signs s using nk_meets m where m.id = s.meet and m.code = p_code and s.uid = p_uid;
  return found;
end $$;
-- An hour before the start and until the end, only for those who signed up.
create or replace function public.lm_nikah_meet_go(p_uid uuid, p_token text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare m nk_meets;
begin
  if not _lm_ok(p_uid, p_token) then return ''; end if;
  select * into m from nk_meets where code = p_code and off_at is null;
  if m.id is null or m.url = '' or now() < m.at - interval '1 hour' or _lm_ng_over(m) then return ''; end if;
  update nk_meet_signs set came = coalesce(came, now()) where meet = m.id and uid = p_uid;
  return case when found then m.url else '' end;
end $$;

-- For the server, every few minutes: whom to write now. Each row is taken once.
create or replace function public.lm_ng_meet_due(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  with d as (select s.meet, s.uid, case when s.tell <> '' then s.tell when s.hour_at is null and m.at < now() + interval '61 minutes' then 'hour'
        when s.day_at is null and m.at < now() + interval '24 hours' and m.at > now() + interval '3 hours' and s.created < m.at - interval '26 hours' then 'day' end k
      from nk_meet_signs s join nk_meets m on m.id = s.meet where m.at > now() and (m.off_at is null or s.tell = 'off')),
  t as (update nk_meet_signs s set tell = '', day_at = case when d.k in ('day', 'hour') then now() else s.day_at end, hour_at = case when d.k = 'hour' then now() else s.hour_at end
      from (select * from d where k is not null limit 40) d where s.meet = d.meet and s.uid = d.uid returning s.*, d.k)
  select coalesce(jsonb_agg(jsonb_build_object('k', t.k, 'code', m.code, 'title', m.title, 'at', m.at, 'tz', coalesce(nullif(t.tz, ''), m.tz), 'lang', t.lang, 'email', a.email, 'tok', t.tok,
      'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'quiet', coalesce(p.prefs->>'quiet', '') = 'true')), '[]'::jsonb) from push_subs p where p.uid = t.uid))), '[]'::jsonb) into out
    from t join nk_meets m on m.id = t.meet join users u on u.uid = t.uid left join auth.users a on a.id = u.auth_id and a.email_confirmed_at is not null;
  return out;
end $$;

-- ===== stories of pairs =====

-- «Мы заключили никах»: both are asked once whether the story may be told.
create or replace function public._lm_ng_story_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into nk_stories(room) values (new.id) on conflict do nothing;
  if found then perform _lm_nk_note(new.m_uid, 'story', null, null); perform _lm_nk_note(new.f_uid, 'story', null, null); end if;
  return new;
end $$;
drop trigger if exists ng_story_new on public.nikah_rooms;
create trigger ng_story_new after update of status on public.nikah_rooms for each row when (new.status = 'done' and old.status <> 'done') execute function public._lm_ng_story_new();

-- A published story goes away: the people of the team get a task to take the posts down.
create or replace function public._lm_ng_story_gone(p_id bigint) returns void
language sql volatile security definer set search_path = public as $$
  insert into lm_desk_tasks(member, own, t, due) select t.email, true, 'Пара отозвала историю № ' || p_id || '. Сними посты с ней в соцсетях. С сайта она уже убрана.', (now() at time zone 'Europe/Amsterdam')::date
    from lm_team t where t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do';
$$;
create or replace function public._lm_ng_story_del() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.st = 'out' then perform _lm_ng_story_gone(old.id); end if;
  return old;
end $$;
drop trigger if exists ng_story_del on public.nk_stories;
create trigger ng_story_del after delete on public.nk_stories for each row execute function public._lm_ng_story_del();

create or replace function public._lm_ng_story_me(p_uid uuid) returns nk_stories
language sql stable security definer set search_path = public as $$
  select s.* from nk_stories s join nikah_rooms r on r.id = s.room where p_uid in (r.m_uid, r.f_uid) order by s.id desc limit 1;
$$;

-- What one of the pair sees. The other side's «нет» is never shown as such.
create or replace function public.lm_nikah_story(p_uid uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s nk_stories; man boolean;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  s := _lm_ng_story_me(p_uid);
  if s.id is null or s.st = 'off' then return null; end if;
  man := exists (select 1 from nikah_rooms where id = s.room and m_uid = p_uid);
  return jsonb_build_object('id', s.id, 'st', s.st, 'yes', case when man then s.yes_m else s.yes_f end, 'ok', case when man then s.ok_m else s.ok_f end,
    't', case when s.st in ('read', 'out') then s.t else '' end, 'mine', s.fixed = 'pair');
end $$;

-- yes (p_t: a few own words) | no | ok | edit (p_t: my text; the other reads it again) | off
create or replace function public.lm_nikah_story_act(p_uid uuid, p_token text, p_act text, p_t text default '') returns text
language plpgsql volatile security definer set search_path = public as $$
declare s nk_stories; man boolean; b text := trim(coalesce(p_t, '')); r nikah_rooms;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  s := _lm_ng_story_me(p_uid);
  select * into s from nk_stories where id = s.id for update;
  if s.id is null or s.st = 'off' then return 'none'; end if;
  select * into r from nikah_rooms where id = s.room; man := r.m_uid = p_uid;
  if p_act in ('yes', 'edit') and b <> '' and _lm_nk_has_contact(b) then return 'contact'; end if;
  if p_act = 'yes' and s.st = 'ask' then
    if man then update nk_stories set yes_m = true, words_m = left(b, 600), touched = now() where id = s.id; else update nk_stories set yes_f = true, words_f = left(b, 600), touched = now() where id = s.id; end if;
    update nk_stories set st = 'draft' where id = s.id and yes_m and yes_f;
  elsif p_act = 'ok' and s.st = 'read' then
    if man then update nk_stories set ok_m = true, touched = now() where id = s.id; else update nk_stories set ok_f = true, touched = now() where id = s.id; end if;
    update nk_stories set st = 'out', out_at = now() where id = s.id and ok_m and ok_f;
  elsif p_act = 'edit' and s.st = 'read' and length(b) between 40 and 1200 then
    update nk_stories set t = b, fixed = 'pair', ok_m = man, ok_f = not man, touched = now() where id = s.id;
    perform _lm_nk_note(case when man then r.f_uid else r.m_uid end, 'story_read', null, null);
  elsif p_act in ('no', 'off') then
    if s.st = 'out' then perform _lm_ng_story_gone(s.id); end if;
    update nk_stories set st = 'off', off_at = now(), t = '', words_m = '', words_f = '', touched = now() where id = s.id;
  else return 'act'; end if;
  return 'ok';
end $$;

-- The desk. Until both said «да» only the step is here.
create or replace function public.lm_ng_stories() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'st', s.st, 'created', s.created, 'touched', s.touched, 'one', s.st = 'ask' and (coalesce(s.yes_m, false) or coalesce(s.yes_f, false)), 'site', s.site, 'soc', s.soc, 'out_at', s.out_at, 'fixed', s.fixed)
      || case when s.st in ('draft', 'read', 'out') then jsonb_build_object('t', s.t, 'words', to_jsonb(array_remove(array[nullif(_lm_nk_clean(s.words_f), ''), nullif(_lm_nk_clean(s.words_m), '')], null)), 'oks', s.ok_m::int + s.ok_f::int) else '{}'::jsonb end order by s.id desc), '[]'::jsonb)
    from (select * from nk_stories where st <> 'off' or (out_at is not null and off_at > now() - interval '30 days') order by id desc limit 60) s);
end $$;
create or replace function public.lm_ng_story(p_id bigint, p_t text, p_send boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare b text := trim(coalesce(p_t, '')); s nk_stories; r nikah_rooms;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select * into s from nk_stories where id = p_id and st in ('draft', 'read') for update;
  if s.id is null then return jsonb_build_object('error', 'gone'); end if;
  if length(b) > 1200 or (p_send and length(b) < 40) then return jsonb_build_object('error', 'len'); end if;
  if _lm_nk_has_contact(b) then return jsonb_build_object('error', 'contact'); end if;
  update nk_stories set t = b, ok_m = false, ok_f = false, fixed = '', touched = now(), st = case when p_send then 'read' else 'draft' end where id = p_id;
  if p_send then
    select * into r from nikah_rooms where id = s.room;
    perform _lm_nk_note(r.m_uid, 'story_read', null, null); perform _lm_nk_note(r.f_uid, 'story_read', null, null);
    perform _lm_team_log('nkgrow', 'текст истории отправлен паре', 'история № ' || p_id);
  end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.lm_ng_story_where(p_id bigint, p_site boolean, p_soc boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return false; end if;
  update nk_stories set site = coalesce(p_site, site), soc = coalesce(p_soc, soc) where id = p_id and st <> 'off';
  if not found then return false; end if;
  perform _lm_team_log('nkgrow', 'где показать историю: ' || concat_ws(', ', case when p_site then 'сайт' end, case when p_soc then 'соцсети' end), 'история № ' || p_id);
  return true;
end $$;
-- The block «Истории пар» on the page of Никах.
create or replace function public.lm_nikah_stories() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('t', s.t) order by s.out_at desc), '[]'::jsonb) from (select * from nk_stories where st = 'out' and site order by out_at desc limit 6) s;
$$;

-- ===== letters about interest =====

-- One letter in 24 hours, 15 minutes after the tap, only while it waits for an answer. No name of the other side leaves the base.
create or replace function public.lm_ng_mail(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  perform pg_advisory_xact_lock(hashtext('lm_ng_mail'));
  if (select count(*) from nk_mail where last_at >= date_trunc('day', now())) >= 60 then return '[]'::jsonb; end if;
  with d as (select distinct l.to_uid uid from nikah_likes l join nikah_profiles t on t.uid = l.to_uid and t.active join nikah_profiles f on f.uid = l.from_uid and f.active left join nk_mail x on x.uid = l.to_uid
      where l.status = 'new' and l.created < now() - interval '15 minutes' and l.created > now() - interval '2 days' and not coalesce(x.off, false) and not _lm_blocked(l.to_uid, l.from_uid)
        and (x.last_at is null or (x.last_at < now() - interval '24 hours' and l.created > x.last_at))
        and exists (select 1 from users u join auth.users a on a.id = u.auth_id and a.email_confirmed_at is not null left join mail_prefs m on m.email = lower(a.email) where u.uid = l.to_uid and m.stopped_at is null) limit 20),
  w as (insert into nk_mail(uid, last_at) select uid, now() from d on conflict (uid) do update set last_at = now() returning uid, tok)
  select coalesce(jsonb_agg(jsonb_build_object('email', a.email, 'tok', w.tok, 'g', p.gender, 'lang', coalesce(nullif(m.lang, ''), (select c.lang from lm_consent c where c.user_id = a.id and c.lang <> '' order by c.at desc limit 1), 'ru'))), '[]'::jsonb) into out
    from w join users u on u.uid = w.uid join auth.users a on a.id = u.auth_id join nikah_profiles p on p.uid = w.uid left join mail_prefs m on m.email = lower(a.email);
  return out;
end $$;
-- «Отключить» in a letter: of interest (nk_mail) or of one meeting (nk_meet_signs).
create or replace function public.lm_ng_mail_off(p_tok text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_tok !~ '^[0-9a-f]{32}$' then return false; end if;
  update nk_mail set off = true where tok = p_tok;
  if found then return true; end if;
  delete from nk_meet_signs where tok = p_tok;
  return found;
end $$;

-- ===== «Ручаюсь» =====

create or replace function public.lm_nikah_vouched(p_uid uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('uid', v.target, 'n', (select count(*) from nikah_vouch x where x.target = v.target), 'me', v.voucher = p_uid)), '[]'::jsonb)
    from (select distinct on (x.target) x.target, x.voucher from nikah_vouch x where cardinality(_lm_shared(p_uid, x.target)) > 0 order by x.target, x.voucher <> p_uid) v);
end $$;

-- ===== the Friday lines for Хадиджа =====

create or replace function public.lm_ng_week(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w date := _lm_ng_week(); a jsonb := _lm_ng_attn();
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object('goal', _lm_ng_goal(), 'best', (select x from jsonb_array_elements(_lm_ng_srcs(_lm_ng_t0(w))) x where x->>'k' <> '' and (x->>'made')::int > 0 limit 1),
    'made', (select count(*) from nikah_profiles where created >= _lm_ng_t0(w)), 'rooms', (select count(*) from nikah_rooms where created >= _lm_ng_t0(w)),
    'block', (select x from jsonb_array_elements(a) x order by coalesce((x->>'work')::boolean, false) limit 1), 'n', _lm_ng_n(a));
end $$;

-- ===== rights =====
do $$
declare s text;
begin
  for s in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~ '^_?lm_ng(_|$)' or p.proname in ('lm_nikah_src', 'lm_nikah_partner',
      'lm_nikah_meet_page', 'lm_nikah_meet_sign', 'lm_nikah_meet_leave', 'lm_nikah_meet_go', 'lm_nikah_story', 'lm_nikah_story_act', 'lm_nikah_stories', 'lm_nikah_vouched')) loop
    execute format('revoke all on function %s from public, anon, authenticated', s);
  end loop;
end $$;
grant execute on function public.lm_ng(), public.lm_ng_n(), public.lm_ng_goal(int, text, text), public.lm_ng_partners(), public.lm_ng_partner(bigint, jsonb), public.lm_ng_partner_act(bigint, text, int),
  public.lm_ng_meets(), public.lm_ng_meet(bigint, jsonb), public.lm_ng_meet_act(bigint, text, int, text), public.lm_ng_meet_q(uuid, text), public.lm_ng_stories(), public.lm_ng_story(bigint, text, boolean),
  public.lm_ng_story_where(bigint, boolean, boolean) to authenticated;
grant execute on function public.lm_nikah_src(uuid, text, text), public.lm_nikah_partner(text), public.lm_nikah_meet_page(text, uuid, text), public.lm_nikah_meet_sign(uuid, text, text, text, text, text),
  public.lm_nikah_meet_leave(uuid, text, text), public.lm_nikah_meet_go(uuid, text, text), public.lm_nikah_story(uuid, text), public.lm_nikah_story_act(uuid, text, text, text), public.lm_nikah_stories(),
  public.lm_nikah_vouched(uuid, text), public.lm_ng_meet_due(text), public.lm_ng_mail(text), public.lm_ng_mail_off(text), public.lm_ng_week(text) to anon, authenticated;
notify pgrst, 'reload schema';

select 'nikah-grow ready' as status, (select count(*) from public.nikah_profiles) as profiles;
