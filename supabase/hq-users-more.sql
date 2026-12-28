-- Living Muslim: Штаб → «Пользователи», more about people (28.12.2026, макет /mnt/project-files/hq-users-more/mockup.png утверждён).
-- Run once in Supabase → SQL Editor, after hq-users.sql, nudges.sql, usage.sql, visits-live.sql and bashir.sql.
-- Safe to run again. It adds a table and functions; nothing existing is changed or deleted, the page on the site keeps working.
--
-- lm_acct: a few facts about an account, sent by the person's own phone once a day (src/acctFacts.ts) and described in
-- /privacy: country (never the city), where the person came from (only the kind: a friend, search, Threads…), phone or
-- computer, installed or not, language, brother or sister, reminders on or off, the last day. The device id is used in
-- the moment to look up the country and the kind of source, and is NOT stored here. Sections a person opens, prayer,
-- Quran, nikah, «Мой цикл» and messages are never here. Deleted together with the account.

create table if not exists public.lm_acct (
  user_id uuid primary key references auth.users(id) on delete cascade,
  country text not null default '',           -- two letters; by the phone's clock, else by the network
  src text not null default '',               -- '' = not known; else a kind as in lm_admin_funnel
  device text not null default '',            -- ios | android | desktop
  installed boolean,                          -- null = a computer (nothing to install)
  lang text not null default '',
  gender text not null default '',            -- m | f, when the person said it
  remind boolean not null default false,
  day date not null default (now() at time zone 'utc')::date,
  at timestamptz not null default now()
);
alter table public.lm_acct enable row level security;
revoke all on public.lm_acct from anon, authenticated;

-- The kind of source of a browser: its first mark, else a friend's link, the blog, the first outside site (as in funnel.sql).
create or replace function public._lm_src_kind(p_vid text) returns text language sql stable security definer set search_path = public as $$
  with v as (select * from visits where vid = p_vid),
  m as (select lower(utm) m from v where utm <> '' and utm !~* '^blog:'
          and (utm !~* '^mail' or (hits = 1 and first_at = (select min(first_at) from v))) order by first_at limit 1),
  s as (select lower(ref) r from v where ref <> '' and ref !~* '^living-muslim\.' and ref !~* '-habibi9\.vercel\.app$'
          and lower(ref) not in ('accounts.google.com', 'webmaster.yandex.ru', 'search.google.com') order by first_at limit 1),
  f as (select page from v order by first_at limit 1)
  select case
    when not exists (select 1 from v) then ''
    when m.m is not null then case
      when m.m ~ '^fb-' then 'fb' when m.m ~ '^tg-' then 'tg' when m.m ~ '^s[0-9]+$' then 'safir'
      when exists (select 1 from bashir_items b where b.code <> '' and m.m in (lower(b.code), 'b' || lower(b.code))) then 'bashir'
      when m.m = 'share' then 'friends' when m.m ~ '^threads' then 'threads' when m.m ~ '^mail' then 'mail'
      when m.m ~ '^(ig|instagram|facebook|fb|telegram|tg|youtube|yt|tiktok|x|twitter)$' then 'social' else 'mark' end
    when exists (select 1 from usage u where u.vid = p_vid and u.act = 'from_friend') then 'friends'
    when f.page = 'blog' then 'blog'
    when s.r is not null then case
      when s.r ~ '(^|\.)threads\.(net|com)$' then 'threads'
      when s.r ~ '(^|\.)(google|bing|yandex|duckduckgo|ecosia|yahoo|baidu|brave|startpage|qwant)\.' or s.r ~ 'googlequicksearchbox' then 'search'
      when s.r ~ '(^|\.)(facebook|instagram|youtube|tiktok|twitter|vk|linkedin|reddit|pinterest|whatsapp)\.com$'
        or s.r in ('t.me', 'x.com', 't.co', 'vk.ru', 'youtu.be', 'wa.me') or s.r ~ '^org\.telegram' then 'social' else 'site' end
    else 'none' end
  from (select 1) z left join m on true left join s on true left join f on true;
$$;
revoke all on function public._lm_src_kind(text) from public, anon, authenticated;

-- The person's own phone writes about its own account only.
create or replace function public.lm_acct_put(p_vid text, p_device text default '', p_installed boolean default null, p_lang text default '',
  p_gender text default '', p_remind boolean default false) returns boolean
language plpgsql volatile security definer set search_path = public, auth as $$
declare a uuid := auth.uid(); v text := case when p_vid ~ '^[a-z0-9]{8,40}$' then p_vid else '' end; cc text; k text := ''; born timestamptz;
begin
  if a is null then return false; end if;
  select created_at into born from auth.users where id = a;
  if born is null then return false; end if;
  select x.c into cc from (
    select nullif(tzc, '') c, last_at, 1 o from visits where vid = v
    union all select nullif(country, ''), last_at, 2 from visits where vid = v
    union all select nullif(country, ''), last_at, 3 from visits_other where vid = v) x
  where x.c ~ '^[A-Z]{2}$' order by x.o, x.last_at desc limit 1;
  -- Where from: only when this browser was here before the account (or on its first day). A new phone of an old account
  -- says nothing about how the person found us.
  if (select min(first_at) from visits where vid = v) <= born + interval '1 day' then k := _lm_src_kind(v); end if;
  insert into lm_acct as t (user_id, country, src, device, installed, lang, gender, remind)
  values (a, coalesce(cc, ''), coalesce(k, ''), case when p_device in ('ios', 'android', 'desktop') then p_device else '' end, p_installed,
          case when p_lang ~ '^[a-z]{2}$' then p_lang else '' end, case when p_gender in ('m', 'f') then p_gender else '' end, coalesce(p_remind, false))
  on conflict (user_id) do update set
    -- the phone counts more than a computer of the same person (country, device, reminders)
    country = case when excluded.country = '' or (t.country <> '' and excluded.device = 'desktop' and t.device in ('ios', 'android')) then t.country else excluded.country end,
    src = coalesce(nullif(t.src, ''), excluded.src),                 -- the first source stays
    device = case when excluded.device = '' or (excluded.device = 'desktop' and t.device in ('ios', 'android')) then t.device else excluded.device end,
    installed = case when t.installed then true else coalesce(excluded.installed, t.installed) end,
    lang = coalesce(nullif(excluded.lang, ''), t.lang), gender = coalesce(nullif(excluded.gender, ''), t.gender),
    remind = excluded.remind or (t.remind and excluded.device = 'desktop' and t.device in ('ios', 'android')), day = (now() at time zone 'utc')::date, at = now();
  return true;
end $$;
revoke all on function public.lm_acct_put(text, text, boolean, text, text, boolean) from public, anon;
grant execute on function public.lm_acct_put(text, text, boolean, text, text, boolean) to authenticated;

-- _lm_people() with the facts. step = the first thing not done: code | nick | circle | install | remind | done; '' = not known.
-- seen is honest here: empty for a person who never signed in.
create or replace function public._lm_people2() returns table (
  key text, auth_id uuid, uid uuid, email text, nick text, name text, gender text, provider text, created timestamptz, seen timestamptz,
  news boolean, banned timestamptz, inn boolean, country text, src text, device text, installed boolean, lang text, remind boolean, circle boolean, step text
) language sql stable security definer set search_path = public, auth as $$
  with b as (
    select p.*, p.provider = 'guest' or p.last_in is not null inn, t.user_id is not null known, coalesce(t.country, '') cc, coalesce(t.src, '') sr, coalesce(t.device, '') dv, t.installed ins,
      coalesce(nullif(t.lang, ''), (select left(a.raw_user_meta_data ->> 'lang', 2) from auth.users a where a.id = p.auth_id), '') lg,
      case when lower(p.gender) in ('m', 'brother') then 'm' when lower(p.gender) in ('f', 'sister') then 'f' else coalesce(t.gender, '') end g,
      coalesce(t.remind, false) rm, greatest(p.seen, t.at) sn,
      exists (select 1 from users u join members m on m.uid = u.uid where u.uid = p.uid or (p.auth_id is not null and u.auth_id = p.auth_id)) ci
    from _lm_people() p left join lm_acct t on t.user_id = p.auth_id)
  select key, auth_id, uid, email, nick, name, g, provider, created, sn, news, banned, inn, cc, sr, dv, ins, lg, rm, ci,
    case when not inn then 'code' when nick is null then 'nick' when not ci then 'circle' when not known then ''
         when ins = false then 'install' when not rm then 'remind' else 'done' end
  from b;
$$;
revoke all on function public._lm_people2() from public, anon, authenticated;

-- The list. p_filter: all | in | nocode | new | nonick | nocircle | away | sis | bro | google | email | news | blocked | guests.
create or replace function public.lm_hq_people(p_q text default '', p_filter text default 'all', p_cc text default '', p_src text default '',
  p_limit int default 50, p_offset int default 0) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare q text := lower(trim(both ' @' from coalesce(p_q, '')));
begin
  if not _lm_super_hq() then return null; end if;
  return (
    with all_p as materialized (select * from _lm_people2()),
    t as materialized (select x.*, array_remove(array[
        case when provider <> 'guest' then 'all' else 'guests' end,
        case when provider <> 'guest' and inn then 'in' end, case when not inn then 'nocode' end,
        case when provider <> 'guest' and created >= now() - interval '7 days' then 'new' end,
        case when provider <> 'guest' and inn and nick is null then 'nonick' end, case when provider <> 'guest' and inn and not circle then 'nocircle' end,
        case when provider <> 'guest' and inn and coalesce(seen, created) < now() - interval '14 days' then 'away' end,
        case when provider <> 'guest' and gender = 'f' then 'sis' end, case when provider <> 'guest' and gender = 'm' then 'bro' end,
        case when provider in ('google', 'email') then provider end,
        case when news then 'news' end, case when banned is not null then 'blocked' end], null) tags from all_p x),
    f as (select * from t where (q = '' or strpos(lower(concat_ws(' ', email, nick, name)), q) > 0)
      and coalesce(nullif(p_filter, ''), 'all') = any (tags)
      and (coalesce(p_cc, '') = '' or country = case p_cc when '?' then '' else p_cc end)
      and (coalesce(p_src, '') = '' or case when src = '' then 'none' else src end = p_src)),
    acc as (select * from t where provider <> 'guest')
    select json_build_object(
      'total', (select count(*) from f),
      'counts', (select coalesce(json_object_agg(k, n), '{}') from (select unnest(tags) k, count(*) n from t group by 1) c),
      'tiles', (select json_build_object('all', count(*), 'inn', count(*) filter (where inn), 'nocode', count(*) filter (where not inn),
          'week', count(*) filter (where inn and seen >= now() - interval '7 days'),
          'old', count(*) filter (where inn and created < now() - interval '7 days'),
          'back', count(*) filter (where inn and created < now() - interval '7 days' and seen >= created + interval '7 days')) from acc),
      'ccs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(country, ''), '?') k, count(*) n from acc group by 1 order by max(country) = '', 2 desc, 1) x),
      'srcs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(src, ''), 'none') k, count(*) n from acc group by 1 order by max(src) = '', 2 desc, 1) x),
      'rows', (select coalesce(json_agg(json_build_object('key', key, 'email', email, 'nick', nick, 'name', name, 'gender', gender, 'provider', provider,
          'created', created, 'seen', seen, 'news', news, 'banned', banned, 'inn', inn, 'country', country, 'src', src, 'lang', lang, 'step', step) order by created desc nulls last), '[]')
        from (select * from f order by created desc nulls last limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(0, coalesce(p_offset, 0))) y)));
end $$;
revoke all on function public.lm_hq_people(text, text, text, text, int, int) from public, anon;
grant execute on function public.lm_hq_people(text, text, text, text, int, int) to authenticated;

-- The card: everything lm_hq_user gives (it checks the rights and writes to the journal) and the facts.
create or replace function public.lm_hq_person(p_key text) returns jsonb
language plpgsql volatile security definer set search_path = public, auth as $$
declare c jsonb := lm_hq_user(p_key)::jsonb;
begin
  if c is null or jsonb_typeof(c) <> 'object' then return null; end if;
  return c || (select jsonb_build_object('more', true, 'gender', p.gender, 'lang', p.lang, 'seen', p.seen, 'inn', p.inn, 'country', p.country, 'src', p.src,
    'device', p.device, 'installed', p.installed, 'remind', p.remind, 'known', exists (select 1 from lm_acct t where t.user_id = p.auth_id), 'step', p.step)
    from _lm_people2() p where p.key = p_key);
end $$;
revoke all on function public.lm_hq_person(text) from public, anon;
grant execute on function public.lm_hq_person(text) to authenticated;

-- «Портрет аудитории»: numbers only, no names, nicks or emails.
create or replace function public.lm_hq_portrait() returns json
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not _lm_super_hq() then return null; end if;
  return (
    with a as materialized (select * from _lm_people2() where provider <> 'guest'), i as (select * from a where inn)
    select json_build_object('n', (select count(*) from i),
      'src', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(src, ''), 'none') k, count(*) n from i group by 1 order by max(src) = '', 2 desc, 1) x),
      'cc', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(country, ''), '?') k, count(*) n from i group by 1 order by max(country) = '', 2 desc, 1) x),
      'sex', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(gender, ''), '?') k, count(*) n from i group by 1 order by max(gender) = '', 2 desc, 1) x),
      'lang', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(lang, ''), '?') k, count(*) n from i group by 1 order by max(lang) = '', 2 desc, 1) x),
      'way', (select json_build_object('mail', count(*), 'code', count(*) filter (where inn), 'nick', count(*) filter (where inn and nick is not null),
        'circle', count(*) filter (where inn and circle), 'old', count(*) filter (where inn and created < now() - interval '7 days'),
        'back', count(*) filter (where inn and created < now() - interval '7 days' and seen >= created + interval '7 days')) from a)));
end $$;
revoke all on function public.lm_hq_portrait() from public, anon;
grant execute on function public.lm_hq_portrait() to authenticated;

select 'hq-users-more ready' as status;
