-- Living Muslim: «Для владельца» → «Сервисы» (04.12.2026; 05.12: cal = added to a calendar, icon = put the icon / opened from it). Run once in Supabase → SQL Editor, after usage.sql.
-- For every service page (living-muslim.app/prayer, /halal, /quran …): visits, «Поделиться» sent, people who came by a
-- friend's link, and how many of those signed in later. Counted from the anonymous section counter (table usage):
-- act 'page' = the page opened, 'share_*' = sent (share_open only opened the sheet), 'from_friend' = came by a shared
-- link (once per device), 'friend_signin' = that device signed in afterwards. No names, emails or content.
create or replace function public.lm_admin_services(p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  nd int := greatest(1, least(coalesce(p_days, 7), 365));
  d0 date := (now() at time zone 'utc')::date - nd + 1;
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'from', d0,
    'days', nd,
    'rows', (select coalesce(json_agg(x order by x.views desc), '[]') from (
      select sec k,
             coalesce(sum(n) filter (where act = 'page'), 0) views,
             count(distinct vid) filter (where act = 'page') people,
             coalesce(sum(n) filter (where act like 'share\_%' and act <> 'share_open'), 0) shares,
             count(distinct vid) filter (where act = 'from_friend') friends,
             count(distinct vid) filter (where act = 'friend_signin') signed,
             count(distinct vid) filter (where act = 'signin_done') signins,
             count(distinct vid) filter (where act like 'rt\_cal\_%') cal,
             count(distinct vid) filter (where act in ('rt_icon', 'rt_icon_ios', 'pwa_open')) icon
      from usage
      where day >= d0 and sec in (select sec from usage where day >= d0 and act in ('page', 'from_friend') group by sec)
      group by sec) x
      where x.views > 0 or x.friends > 0),
    'series', (select coalesce(json_agg(json_build_object('d', g.d, 'v', coalesce(a.n, 0), 'f', coalesce(a.f, 0)) order by g.d), '[]')
       from (select t::date d from generate_series(d0::timestamp, (now() at time zone 'utc')::date::timestamp, interval '1 day') t) g
       left join (select day, sum(n) filter (where act = 'page') n, count(distinct vid) filter (where act = 'from_friend') f from usage where day >= d0 group by day) a on a.day = g.d)
  );
end $$;
revoke all on function public.lm_admin_services(int) from public;
grant execute on function public.lm_admin_services(int) to authenticated;
