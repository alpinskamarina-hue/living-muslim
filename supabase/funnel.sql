-- Living Muslim: Штаб → «Аналитика» → «Источники и сервисы» (23.12.2026, макет /mnt/project-files/analytics утверждён Ильгизом).
-- The whole way of a person, by where they came from and by service: came → opened a service → has an account → started
-- the free days → paid. Only numbers go out: no emails, nicks or device ids.
-- Who is counted: browsers of the visit counter (visits) in the period, without robots and the owner's phone.
-- Where from: the first mark (?src=, utm_source, ref) this browser ever came with; no mark: a friend's link, then the
-- blog when the first page was an article (also from Google), then the first outside site; else unknown. The mark of a letter
-- (mail-…) is a source only when it was the very first visit: letters go to people who already came. The rest is «mail».
-- Account: usage acct/has (src/auth.ts, once per device) or signin_done, or a phone known as signed in (lm_nudge_steps).
-- Paid: usage store/paid_<service> (src/svcStore.ts) or a paid crypto_pay of the account seen on this phone.
-- Run once in Supabase → SQL Editor, after usage.sql, visits-clean.sql, nudges.sql, store-pay.sql, safir-groups.sql,
-- safir.sql and bashir.sql. Safe to run again. It only adds one function that reads: no data changes.

create or replace function public.lm_admin_funnel(p_days int default 30) returns json
language plpgsql stable security definer set search_path = public as $$
declare d0 date := case when coalesce(p_days, 30) <= 0 then date '2000-01-01' else (now() at time zone 'utc')::date - least(p_days, 3650) + 1 end;
begin
  if not _lm_is_admin() then return null; end if;
  return (with
  p as materialized (
    select distinct v.vid from visits v where v.day >= d0 and not exists (select 1 from visits_other o where o.vid = v.vid and o.why = 'me')),
  u as materialized (select u.vid, u.day, u.sec, u.act from usage u join p using (vid)),
  mark as (select distinct on (v.vid) v.vid, lower(v.utm) m from visits v join p using (vid) where v.utm <> '' and v.utm !~* '^blog:'
    and (v.utm !~* '^mail' or (v.hits = 1 and not exists (select 1 from visits e where e.vid = v.vid and e.first_at < v.first_at))) order by v.vid, v.first_at),
  -- the first article (public/hit.js marks it blog:<address>)
  art as (select distinct on (v.vid) v.vid, lower(substr(v.utm, 6)) a from visits v join p using (vid) where v.utm ~* '^blog:' order by v.vid, v.first_at),
  -- our own addresses, the return from the Google sign-in and the webmaster tools are not a source
  site as (select distinct on (v.vid) v.vid, lower(v.ref) r from visits v join p using (vid)
    where v.ref <> '' and v.ref !~* '^living-muslim\.' and v.ref !~* '-habibi9\.vercel\.app$' and lower(v.ref) not in ('accounts.google.com', 'webmaster.yandex.ru', 'search.google.com') order by v.vid, v.first_at),
  page1 as (select distinct on (v.vid) v.vid, v.page from visits v join p using (vid) order by v.vid, v.first_at),
  src as materialized (
    select p.vid, k.kind, case k.kind when 'none' then '' when 'friends' then '' when 'blog' then coalesce(r.a, '') when 'threads' then coalesce(m.m, '')
        when 'search' then s.r when 'social' then (select case when x ~ '^(fb|(.+\.)?facebook(\.com)?)$' then 'Facebook' when x ~ '^(ig|(.+\.)?instagram(\.com)?)$' then 'Instagram'
          when x ~ '^(tg|telegram|t\.me|org\.telegram.*)$' then 'Telegram' when x ~ '^(yt|youtu\.be|(.+\.)?youtube(\.com)?)$' then 'YouTube' when x in ('x', 'twitter', 'twitter.com', 'x.com', 't.co') then 'X' else x end
          from (select coalesce(m.m, s.r) x) z) when 'site' then s.r else m.m end key
    from p left join mark m using (vid) left join site s using (vid) left join page1 f using (vid) left join art r using (vid)
    cross join lateral (select case
      when m.m is not null then case
        when m.m ~ '^fb-' then 'fb' when m.m ~ '^tg-' then 'tg'
        when m.m ~ '^s[0-9]+$' then 'safir'
        when exists (select 1 from bashir_items b where b.code <> '' and m.m in (lower(b.code), 'b' || lower(b.code))) then 'bashir'
        when m.m = 'share' then 'friends' when m.m ~ '^threads' then 'threads' when m.m ~ '^mail' then 'mail'
        when m.m ~ '^(ig|instagram|facebook|fb|telegram|tg|youtube|yt|tiktok|x|twitter)$' then 'social'
        else 'mark' end
      when exists (select 1 from u where u.vid = p.vid and u.act = 'from_friend') then 'friends'
      when f.page = 'blog' then 'blog'
      when s.r is not null then case
        when s.r ~ '(^|\.)threads\.(net|com)$' then 'threads'
        when s.r ~ '(^|\.)(google|bing|yandex|duckduckgo|ecosia|yahoo|baidu|brave|startpage|qwant)\.' or s.r ~ 'googlequicksearchbox' then 'search'
        when s.r ~ '(^|\.)(facebook|instagram|youtube|tiktok|twitter|vk|linkedin|reddit|pinterest|whatsapp)\.com$' or s.r in ('t.me', 'x.com', 't.co', 'vk.ru', 'youtu.be', 'wa.me') or s.r ~ '^org\.telegram' then 'social'
        else 'site' end
      else 'none' end kind) k),
  acc as materialized (
    select vid from u where (sec = 'acct' and act = 'has') or act in ('signin_done', 'friend_signin')
    union select n.vid from lm_nudge_steps n join p using (vid) where n.uid is not null or n.steps ->> 'acct' = '1'),
  tri as materialized (select distinct vid, substr(act, 7) svc from u where sec = 'store' and act like 'trial\_%' and day >= d0),
  pay as materialized (
    select distinct vid, substr(act, 6) svc from u where sec = 'store' and act like 'paid\_%' and day >= d0
    union select n.vid, case when c.kind = 'svc' then split_part(c.plan, ':', 1) else 'all' end
      from lm_nudge_steps n join p using (vid) join crypto_pay c on c.uid = n.uid
      where c.kind in ('svc', 'pro') and c.paid is not null and (c.paid at time zone 'utc')::date >= d0),
  -- the services of the store: page of the visit counter, sections of the section counter
  svc(id, pages, secs) as (values
    ('prayer', array['prayer'], array['prayer']), ('qibla', array['qibla'], array['qibla']), ('mosques', array['mosques'], array['mosques']),
    ('azkar', array['azkar'], array['azkar']), ('tasbih', array[]::text[], array['tasbih']), ('quran', array['quran'], array['quran']),
    ('zakat', array['zakat'], array[]::text[]), ('ramadan', array['ramadan'], array['ramadan']), ('new', array['new'], array['newpath']),
    ('sadaqa', array[]::text[], array[]::text[]), ('tests', array['test-hard', 'test-salah', 'test-umrah'], array['tests', 'test-salah', 'test-umrah']),
    ('halal', array['halal'], array['halal']), ('basket', array['basket'], array['basket']), ('safar', array[]::text[], array['safar']),
    ('quit', array[]::text[], array['quit']), ('focus', array[]::text[], array['focus']), ('videos', array['courses', 'course'], array['videos']),
    ('khutba', array['khutba'], array['khutba']), ('mentor', array[]::text[], array['mentor']), ('arabic', array['arabic'], array['arabic', 'course-ar']),
    ('english', array['english'], array['english', 'course']), ('umrah', array['umrah'], array['umrah']), ('nikah', array['nikah'], array['nikah']),
    ('books', array['books'], array['books']), ('workout', array['workout'], array['workout', 'health']), ('food', array['food'], array['food'])),
  op as materialized (
    select distinct s.id, u.vid from svc s join u on u.day >= d0 and (u.sec = any (s.secs) or (u.sec = 'services' and u.act = 'open_' || s.id)
      -- «Закят» and «Садака» share one section: the page of its own is the zakat calculator
      or (u.sec = 'sadaqa' and s.id = case when u.act = 'page' then 'zakat' else 'sadaqa' end))
    union select svc, vid from tri union select svc, vid from pay where svc in (select id from svc)),
  ca as materialized (select id, vid from op union select s.id, v.vid from svc s join visits v on v.day >= d0 and v.page = any (s.pages) join p on p.vid = v.vid),
  opened as materialized (select vid from visits join p using (vid) where day >= d0 and page = 'app' union select vid from op union select vid from tri union select vid from pay),
  who as materialized (
    select s.vid, s.kind, s.key, (o.vid is not null)::int o, (a.vid is not null or y.vid is not null)::int a, (t.vid is not null)::int t, (y.vid is not null)::int y
    from src s left join opened o using (vid) left join acc a using (vid)
      left join (select distinct vid from tri) t using (vid) left join (select distinct vid from pay) y using (vid)),
  whs as materialized (
    select c.id, w.kind, (o.vid is not null)::int o, (o.vid is not null and w.a = 1)::int a, (t.vid is not null)::int t, (y.vid is not null)::int y
    from ca c join who w using (vid) left join op o using (id, vid) left join tri t on t.svc = c.id and t.vid = c.vid
      left join pay y on y.svc = c.id and y.vid = c.vid)
  select json_build_object(
    'from', case when coalesce(p_days, 30) <= 0 then (select min(day) from visits) else d0 end,
    'all', (select json_build_object('c', count(*), 'o', coalesce(sum(o), 0), 'a', coalesce(sum(a), 0), 't', coalesce(sum(t), 0), 'y', coalesce(sum(y), 0)) from who),
    'src', (select coalesce(json_agg(x order by x.c desc, x.kind, x.key), '[]') from (
      select w.kind, w.key, count(*) c, sum(o) o, sum(a) a, sum(t) t, sum(y) y,
        case w.kind when 'fb' then max(g.name) when 'tg' then max(g.name) when 'safir' then max(i.topic) when 'bashir' then max(b.place) end name,
        max(g.posts) posts
      from who w
        left join lateral (select g.name, (select count(*) from safir_grp_posts q where q.gid = g.id and q.status = 'done') posts from safir_groups g where w.kind in ('fb', 'tg') and lower(g.label) = w.key order by g.id limit 1) g on true
        left join safir_items i on w.kind = 'safir' and i.id::text = left(substr(w.key, 2), 18)
        left join lateral (select b.place from bashir_items b where w.kind = 'bashir' and b.code <> '' and w.key in (lower(b.code), 'b' || lower(b.code)) order by b.id limit 1) b on true
      group by w.kind, w.key) x),
    'svc', (select coalesce(json_agg(x order by x.c desc, x.id), '[]') from (
      select id, count(*) c, sum(o) o, sum(a) a, sum(t) t, sum(y) y from whs group by id) x),
    'cross', (select coalesce(json_agg(x order by x.c desc), '[]') from (
      select id, kind, count(*) c, sum(o) o, sum(a) a, sum(t) t, sum(y) y from whs group by id, kind) x),
    -- people who came back by a letter, whatever their source is
    'mail', (select coalesce(json_agg(x order by x.c desc, x.key), '[]') from (
      select lower(v.utm) key, count(distinct v.vid) c from visits v join p using (vid) where v.day >= d0 and v.utm ~* '^mail' group by 1) x),
    'groups', (select coalesce(json_object_agg(plat, n), '{}') from (select plat, count(*) n from safir_groups where status = 'in' group by plat) x),
    -- all payments of the period, also those whose phone is not known
    'paid', (select count(distinct uid) from crypto_pay where kind in ('svc', 'pro') and paid is not null and (paid at time zone 'utc')::date >= d0)
  ));
end $$;
revoke all on function public.lm_admin_funnel(int) from public, anon;
grant execute on function public.lm_admin_funnel(int) to authenticated;

select 'funnel ready' as result;
