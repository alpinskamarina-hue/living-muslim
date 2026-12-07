-- Living Muslim: Штаб → «Аналитика» и «Пользователи» (07.12.2026, макет /mnt/project-files/hq-analytics/mockup.png утверждён).
-- Run once in Supabase → SQL Editor, after team.sql, admin.sql, visits-clean.sql, usage.sql, mail.sql, consent.sql. Safe to run again.
-- Nothing existing is changed or deleted by running this file.
--
-- «Аналитика»  lm_hq_stats: numbers only, no emails, nicks or names. Super-admin, and people of the team with the
--              section «stats» (marketer, country admin…). A country admin gets only their countries; numbers under 5
--              come back as -1 (the page shows «<5») so nobody can be recognised by a count.
-- «Пользователи» lm_hq_users / lm_hq_user / lm_hq_user_block / lm_hq_user_delete / lm_hq_news_emails: the super-admin only,
--              signed in with a code (_lm_super_hq). Opening a person's card, blocking, deleting and exporting emails
--              are written to the journal lm_team_log (kind 'users'). The journal never keeps the email.
--              Data about faith (prayer and Quran marks, habits, nikah profile, «Мой цикл», messages) is never returned.

-- A small helper: hide counts under 5 from everybody but the super-admin.
create or replace function public._lm_k(n bigint, sup boolean) returns bigint language sql immutable as $$
  select case when sup or n = 0 or n >= 5 then n else -1 end;
$$;
revoke all on function public._lm_k(bigint, boolean) from public, anon, authenticated;

-- ===== «Аналитика» =====
create or replace function public.lm_hq_stats(p_days int default 7, p_cc text default null) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare
  nd int := greatest(1, least(coalesce(p_days, 7), 365));
  today date := (now() at time zone 'utc')::date;
  d0 date := today - nd + 1;
  p0 date := today - 2 * nd + 1;              -- the period before, for «▲ / ▼»
  sup boolean := _lm_super_hq();
  r lm_team;
  ccs text[];                                 -- null = all countries
  res json;
begin
  if sup then
    ccs := case when coalesce(p_cc, '') ~ '^[A-Za-z]{2}$' then array[upper(p_cc)] end;
  else
    if not _lm_hq_fresh() or not _lm_can('stats', 'view') then return null; end if;
    select * into r from lm_team where email = _lm_me() and active and (until is null or until > now());
    if cardinality(r.countries) > 0 then
      ccs := case when upper(coalesce(p_cc, '')) = any (r.countries) then array[upper(p_cc)] else r.countries end;
    else
      ccs := case when coalesce(p_cc, '') ~ '^[A-Za-z]{2}$' then array[upper(p_cc)] end;
    end if;
  end if;

  with v as (select * from visits where day >= p0 and (ccs is null or country = any (ccs))),
       cur as (select * from v where day >= d0),
       prev as (select * from v where day < d0),
       vids as (select distinct vid from cur)
  select json_build_object(
    'from', d0, 'days', nd, 'ccs', ccs, 'super', sup,
    'mine', case when sup then null else r.countries end,
    'visitors', _lm_k((select count(distinct vid) from cur), sup),
    'visitors_prev', _lm_k((select count(distinct vid) from prev), sup),
    'app', _lm_k((select count(distinct vid) from cur where page = 'app'), sup),
    'new_visitors', _lm_k((select count(*) from (select vid from visits where (ccs is null or country = any (ccs)) group by vid having min(day) >= d0) x), sup),
    'returning', _lm_k((select count(*) from (select vid from cur group by vid having count(distinct day) > 1) x), sup),
    'active7', _lm_k((select count(distinct vid) from visits where day >= today - 6 and page = 'app' and (ccs is null or country = any (ccs))), sup),
    -- Accounts and emails are not tied to a country, so they are given only for «all countries».
    'accounts', case when ccs is null then (select count(*) from auth.users where created_at >= d0) end,
    'accounts_prev', case when ccs is null then (select count(*) from auth.users where created_at >= p0 and created_at < d0) end,
    'accounts_total', case when ccs is null then (select count(*) from auth.users) end,
    'mails', case when ccs is null then (select count(*) from (select lower(email) e from signups where created >= d0 union select email from mail_prefs where created >= d0) x) end,
    'guests_total', case when ccs is null then (select count(*) from users where auth_id is null) end,
    'news_total', case when ccs is null then (select count(*) from mail_prefs where news and auth_id is not null) end,
    'series', (select coalesce(json_agg(json_build_object('d', g.d, 'v', _lm_k(coalesce(a.n, 0), sup), 's', s.n) order by g.d), '[]')
               from (select t::date d from generate_series(d0::timestamp, today::timestamp, interval '1 day') t) g
               left join (select day, count(distinct vid) n from cur group by day) a on a.day = g.d
               left join (select created_at::date d, count(*) n from auth.users where ccs is null and created_at >= d0 group by 1) s on s.d = g.d),
    'countries', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(country, ''), '?') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc limit 15) x),
    'cities', (select coalesce(json_agg(x), '[]') from (select city || ', ' || country k, _lm_k(count(distinct vid), sup) n from cur where city <> '' group by 1 order by count(distinct vid) desc limit 12) x),
    'refs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(ref, ''), 'direct') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc limit 10) x),
    'devices', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(device, ''), '?') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc) x),
    'langs', (select coalesce(json_agg(x), '[]') from (select coalesce(nullif(lang, ''), '?') k, _lm_k(count(distinct vid), sup) n from cur group by 1 order by count(distinct vid) desc limit 6) x),
    -- Sections and service pages from the anonymous counter (usage). In a country: only devices seen in that country.
    'sections', (select coalesce(json_agg(x), '[]') from (select u.sec k, _lm_k(count(distinct u.vid), sup) n from usage u
                  where u.day >= d0 and u.sec <> 'cycle' and (ccs is null or u.vid in (select vid from vids))
                  group by 1 order by count(distinct u.vid) desc limit 20) x),
    'services', (select coalesce(json_agg(x), '[]') from (select u.sec k, _lm_k(count(distinct u.vid), sup) n from usage u
                  where u.day >= d0 and u.act = 'page' and (ccs is null or u.vid in (select vid from vids))
                  group by 1 order by count(distinct u.vid) desc limit 15) x),
    'ga', case when ccs is null then (select coalesce(json_agg(json_build_object('week', g.week, 'data', g.data, 'partial', g.partial) order by g.week desc), '[]')
                                      from (select * from ga_weekly order by week desc limit 4) g) end
  ) into res;
  return res;
end $$;
revoke all on function public.lm_hq_stats(int, text) from public;
grant execute on function public.lm_hq_stats(int, text) to authenticated;

-- ===== «Пользователи» (super-admin only) =====
-- One row per person: an account (signed in by code, password or Google) with its profile, or a guest profile that has
-- a nick but never signed in. key = 'a:<auth id>' or 'u:<profile id>'.
create or replace function public._lm_people() returns table (
  key text, auth_id uuid, uid uuid, email text, nick text, name text, city text, gender text, provider text, pw boolean,
  created timestamptz, last_in timestamptz, seen timestamptz, news boolean, banned timestamptz
) language sql stable security definer set search_path = public, auth as $$
  with p as (select distinct on (auth_id) * from users where auth_id is not null order by auth_id, created desc)
  select 'a:' || a.id, a.id, p.uid, lower(a.email), nullif(p.nick, ''), coalesce(p.name, ''), coalesce(p.city, ''), coalesce(p.gender, ''),
         case when coalesce(a.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google' then 'google' else 'email' end,
         coalesce(a.encrypted_password, '') <> '',
         a.created_at, a.last_sign_in_at,
         greatest(a.last_sign_in_at, (select b.updated_at from lm_backup b where b.user_id = a.id), (select max(d.updated) from docs d where d.key = p.uid)),
         coalesce((select m.news from mail_prefs m where m.email = lower(a.email)), false),
         case when a.banned_until > now() then a.banned_until end
  from auth.users a left join p on p.auth_id = a.id
  union all
  select 'u:' || u.uid, null, u.uid, null, u.nick, u.name, u.city, u.gender, 'guest', false, u.created, null,
         (select max(d.updated) from docs d where d.key = u.uid), false, null
  from users u where u.auth_id is null and coalesce(u.nick, '') <> '';
$$;
revoke all on function public._lm_people() from public, anon, authenticated;

-- The list. p_filter: all | new | google | email | news | blocked | guests. Emails come back whole (the page shortens them).
create or replace function public.lm_hq_users(p_q text default '', p_filter text default 'all', p_limit int default 50, p_offset int default 0) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare q text := '%' || lower(trim(coalesce(p_q, ''))) || '%';
begin
  if not _lm_super_hq() then return null; end if;
  return (
    with all_p as (select * from _lm_people()),
    f as (select * from all_p x where
           (q = '%%' or lower(coalesce(x.email, '')) like q or lower(coalesce(x.nick, '')) like q or lower(x.name) like q or lower(x.city) like q)
           and case coalesce(p_filter, 'all')
             when 'new' then x.created >= now() - interval '7 days' and x.provider <> 'guest'
             when 'google' then x.provider = 'google'
             when 'email' then x.provider = 'email'
             when 'news' then x.news
             when 'blocked' then x.banned is not null
             when 'guests' then x.provider = 'guest'
             else x.provider <> 'guest' end)
    select json_build_object(
      'total', (select count(*) from f),
      'counts', (select json_build_object(
          'all', count(*) filter (where provider <> 'guest'),
          'new', count(*) filter (where provider <> 'guest' and created >= now() - interval '7 days'),
          'google', count(*) filter (where provider = 'google'),
          'email', count(*) filter (where provider = 'email'),
          'news', count(*) filter (where news),
          'blocked', count(*) filter (where banned is not null),
          'guests', count(*) filter (where provider = 'guest')) from all_p),
      'rows', (select coalesce(json_agg(json_build_object('key', key, 'email', email, 'nick', nick, 'name', name, 'city', city, 'gender', gender,
                 'provider', provider, 'created', created, 'seen', coalesce(seen, last_in, created), 'news', news, 'banned', banned)), '[]')
               from (select * from f order by created desc nulls last limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(0, coalesce(p_offset, 0))) y)
    ));
end $$;
revoke all on function public.lm_hq_users(text, text, int, int) from public;
grant execute on function public.lm_hq_users(text, text, int, int) to authenticated;

-- How a person shows in the journal: the nick, never the email.
create or replace function public._lm_people_tag(p_nick text, p_name text) returns text language sql immutable as $$
  select coalesce('@' || nullif(p_nick, ''), nullif(p_name, ''), 'без ника');
$$;
revoke all on function public._lm_people_tag(text, text) from public, anon, authenticated;

-- One person's card. Every opening goes to the journal.
create or replace function public.lm_hq_user(p_key text) returns json
language plpgsql volatile security definer set search_path = public, auth as $$
declare x record; uids uuid[]; res json;
begin
  if not _lm_super_hq() then return null; end if;
  select * into x from _lm_people() p where p.key = p_key;
  if x.key is null then return null; end if;
  uids := case when x.auth_id is not null then array(select u.uid from users u where u.auth_id = x.auth_id) else array[x.uid] end;
  perform _lm_team_log('users', 'открыл карточку человека', _lm_people_tag(x.nick, x.name));
  select json_build_object(
    'key', x.key, 'email', x.email, 'nick', x.nick, 'name', x.name, 'city', x.city, 'gender', x.gender, 'provider', x.provider, 'pw', x.pw,
    'created', x.created, 'last_in', x.last_in, 'seen', x.seen, 'banned', x.banned,
    'lang', (select a.raw_user_meta_data ->> 'lang' from auth.users a where a.id = x.auth_id),
    'mail', (select json_build_object('news', m.news, 'news_at', m.news_at, 'why', m.why) from mail_prefs m where m.email = x.email),
    'consent', (select json_build_object('ver', c.ver, 'faith', c.faith, 'at', c.at) from lm_consent c where c.user_id = x.auth_id order by c.at desc limit 1),
    'circles', (select coalesce(json_agg(json_build_object('code', m.code, 'kind', coalesce(nullif(m.kind, ''), ''), 'title', coalesce(o.title, ''),
                  'owner', c.owner = any (uids), 'n', (select count(*) from members mm where mm.code = m.code), 'joined', m.joined) order by m.joined), '[]')
                from members m join circles c on c.code = m.code left join circle_open o on o.code = m.code where m.uid = any (uids)),
    'reports', json_build_object(
      'dm', (select count(*) from dm_reports d where d.who = any (uids)),
      'chat', (select count(*) from chat_reports cr join chat_msgs cm on cm.id = cr.msg_id where cm.uid = any (uids)),
      'posts', (select count(*) from user_post_reports pr join user_posts up on up.id = pr.post_id where up.uid = any (uids)),
      'stories', (select count(*) from story_reports s where s.author = any (uids)))
  ) into res;
  return res;
end $$;
revoke all on function public.lm_hq_user(text) from public;
grant execute on function public.lm_hq_user(text) to authenticated;

-- Block an account: p_days > 0 for that many days, -1 for good, 0 = lift the block. Sign-in stops working
-- (Supabase Auth refuses a banned account); a session already open ends within the hour.
create or replace function public.lm_hq_user_block(p_key text, p_days int, p_reason text default '') returns json
language plpgsql volatile security definer set search_path = public, auth as $$
declare x record; till timestamptz;
begin
  if not _lm_super_hq() then return json_build_object('error', 'auth'); end if;
  select * into x from _lm_people() p where p.key = p_key;
  if x.key is null then return json_build_object('error', 'none'); end if;
  if x.auth_id is null then return json_build_object('error', 'guest'); end if;
  if exists (select 1 from lm_team t where t.email = x.email and t.role = 'super') then return json_build_object('error', 'super'); end if;
  till := case when coalesce(p_days, 0) = 0 then null when p_days < 0 then now() + interval '100 years' else now() + make_interval(days => least(p_days, 3650)) end;
  update auth.users set banned_until = till where id = x.auth_id;
  perform _lm_team_log('users', case when till is null then 'снял блок' when p_days < 0 then 'заблокировал навсегда' else 'заблокировал на ' || p_days || ' дн.' end
    || case when coalesce(p_reason, '') <> '' then ' · ' || left(p_reason, 120) else '' end, _lm_people_tag(x.nick, x.name));
  return json_build_object('ok', true, 'banned', till);
exception when others then
  return json_build_object('error', 'db', 'msg', sqlerrm);
end $$;
revoke all on function public.lm_hq_user_block(text, int, text) from public;
grant execute on function public.lm_hq_user_block(text, int, text) to authenticated;

-- Delete a person for good (GDPR request, rules, robot). p_confirm must be the nick (without @) or, without a nick,
-- the part of the email before @. Circles the person owns go to the member who joined next; a circle with nobody
-- else is deleted. Everything is one transaction: if any step fails, nothing is deleted.
create or replace function public.lm_hq_user_delete(p_key text, p_reason text, p_confirm text) returns json
language plpgsql volatile security definer set search_path = public, auth as $$
declare x record; uids uuid[]; c record; nxt uuid; want text; tag text;
begin
  if not _lm_super_hq() then return json_build_object('error', 'auth'); end if;
  if coalesce(p_reason, '') not in ('gdpr', 'rules', 'robot') then return json_build_object('error', 'reason'); end if;
  select * into x from _lm_people() p where p.key = p_key;
  if x.key is null then return json_build_object('error', 'none'); end if;
  if x.email is not null and exists (select 1 from lm_team t where t.email = x.email) then return json_build_object('error', 'team'); end if;
  want := lower(coalesce(x.nick, split_part(coalesce(x.email, ''), '@', 1)));
  if want = '' or lower(trim(both '@ ' from coalesce(p_confirm, ''))) <> want then return json_build_object('error', 'confirm'); end if;
  tag := _lm_people_tag(x.nick, x.name);
  uids := case when x.auth_id is not null then array(select u.uid from users u where u.auth_id = x.auth_id) else array[x.uid] end;

  for c in select code from circles where owner = any (uids) loop
    select m.uid into nxt from members m where m.code = c.code and not (m.uid = any (uids)) order by m.joined limit 1;
    if nxt is not null then
      update circles set owner = nxt where code = c.code;
      update circle_open set owner = nxt where code = c.code;
    end if;
  end loop;
  if x.email is not null then
    delete from mail_prefs where email = x.email;
    delete from signups where lower(email) = x.email;
  end if;
  delete from users where uid = any (uids);           -- profiles: members, docs, messages, posts, nikah… go with them (on delete cascade)
  if x.auth_id is not null then delete from auth.users where id = x.auth_id; end if;   -- consents, cloud copy… (on delete cascade)

  perform _lm_team_log('users', 'удалил аккаунт · ' || case p_reason when 'gdpr' then 'просьба человека (GDPR)' when 'rules' then 'нарушение правил' else 'робот / спам' end, tag);
  return json_build_object('ok', true);
exception when others then
  return json_build_object('error', 'db', 'msg', sqlerrm);
end $$;
revoke all on function public.lm_hq_user_delete(text, text, text) from public;
grant execute on function public.lm_hq_user_delete(text, text, text) to authenticated;

-- Emails for the newsletter: only confirmed emails (signed in by code) that said yes to «Полезное раз в месяц».
create or replace function public.lm_hq_news_emails() returns json
language plpgsql volatile security definer set search_path = public, auth as $$
declare res json; n int;
begin
  if not _lm_super_hq() then return null; end if;
  select coalesce(json_agg(json_build_object('email', m.email, 'since', m.news_at, 'nick', nullif(u.nick, ''), 'name', coalesce(u.name, '')) order by m.news_at), '[]'), count(*)
    into res, n
  from mail_prefs m left join lateral (select nick, name from users where auth_id = m.auth_id order by created desc limit 1) u on true
  where m.news and m.auth_id is not null;
  perform _lm_team_log('users', 'выгрузил почты для рассылки: ' || n, '');
  return res;
end $$;
revoke all on function public.lm_hq_news_emails() from public;
grant execute on function public.lm_hq_news_emails() to authenticated;

select 'hq-users ready' as status;
