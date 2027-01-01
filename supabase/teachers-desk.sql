-- Living Muslim: teachers and guides at Мухтасиб's (02.01.2027, Ильгиз). Paste into Supabase → SQL Editor and press Run.
-- Needs sisters-circles.sql, guides2-legal.sql, muhtasib.sql. Safe to run again.
--
-- 1. An application sent again is a new case (before: the date stayed old, and Мухтасиб never saw the second one).
-- 2. lm_mh_fresh: applications he has not looked at yet, so «Решить» shows them in the same minute.
-- 3. lm_mh_kept: everything decided in one queue, kept inside its tile.
-- 4. A teacher hears that she is checked. When «Учителя» or Мухтасиб makes an application «проверена», the person gets a notice in the app (MhNotice.tsx) and a
-- push (api/_muhtasib.js pushPeople): teach_ok with «Создать круг для учениц», or teach_on when she already has an open circle.

-- ---------- 1. a new application, a closed case ----------
create or replace function public._lm_teacher_case() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update mh_items set status = 'done', decision = 'gone', decided = now() where src = 'teach' and who = old.uid and status = 'wait';
    return old;
  end if;
  if new.status = 'pending' then
    new.created := now(); -- the case is uid:created (lm_mh_scan)
    update mh_items set status = 'done', decision = 'again', decided = now() where src = 'teach' and who = new.uid and status = 'wait';
  elsif old.status = 'pending' then -- decided outside the card; lm_mh_decide writes its own words over this
    update mh_items set status = 'done', decision = case new.status when 'ok' then 'verify' else 'reject' end, decided = now()
      where src = 'teach' and who = new.uid and status = 'wait';
  end if;
  return new;
end $$;
revoke all on function public._lm_teacher_case() from public, anon, authenticated;
drop trigger if exists teacher_case on public.teachers;
create trigger teacher_case before update or delete on public.teachers for each row execute function public._lm_teacher_case();

-- ---------- 2. not looked at yet ----------
create or replace function public.lm_mh_fresh() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_agg(x order by x.created desc), '[]'::jsonb) from (
    select 'teach' src, t.uid, u.name, u.nick, u.gender g, t.created, t.subjects, t.ref <> '' has_ref
    from teachers t join users u on u.uid = t.uid where t.status = 'pending'
      and not exists (select 1 from mh_items i where i.src = 'teach' and i.ref = t.uid::text || ':' || floor(extract(epoch from t.created))::bigint::text)
    union all
    select 'guide', g.uid, g.name, u.nick, u.gender, g.updated, '{}'::text[], g.imam <> ''
    from umrah_guides g join users u on u.uid = g.uid where g.status = 'pending'
      and not exists (select 1 from mh_items i where i.src = 'guide' and i.ref = g.uid::text || ':' || floor(extract(epoch from g.updated))::bigint::text)
  ) x);
end $$;

-- ---------- 3. kept inside the tile: decided cases (they live 180 days) and all guides ----------
create or replace function public.lm_mh_kept(p_srcs text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'src', i.src, 'label', i.label, 'status', i.status, 'did', i.did, 'note', left(i.note, 300),
        'decision', i.decision, 'decided', i.decided, 'created', i.created, 't', left(coalesce(i.ctx->>'t', ''), 140),
        'name', coalesce(nullif(i.ctx->>'name', ''), ''), 'nick', (select nick from users where uid = i.who)) order by coalesce(i.decided, i.created) desc), '[]'::jsonb)
      from (select * from mh_items where src = any(p_srcs) and status <> 'wait' order by coalesce(decided, created) desc limit 200) i),
    'guides', case when 'guide' = any(p_srcs) then (select coalesce(jsonb_agg(jsonb_build_object('uid', g.uid, 'name', g.name, 'nick', u.nick, 'kind', g.kind, 'place', g.place,
        'status', g.status, 'paused', g.paused, 'lic_until', g.lic_until, 'decided', g.decided, 'created', g.created) order by g.updated desc), '[]'::jsonb)
      from umrah_guides g join users u on u.uid = g.uid) else '[]'::jsonb end);
end $$;
revoke all on function public.lm_mh_fresh(), public.lm_mh_kept(text[]) from public, anon;
grant execute on function public.lm_mh_fresh(), public.lm_mh_kept(text[]) to authenticated;

-- ---------- 4. «Ты проверенная учительница» ----------
create or replace function public._lm_teacher_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare has boolean;
begin
  if new.status <> 'ok' or old.status = 'ok' then return new; end if;
  has := exists (select 1 from circle_open where owner = new.uid);
  -- one at a time: an older unread one goes away
  update mh_notices set seen = now(), pushed = true where uid = new.uid and kind in ('teach_ok', 'teach_on') and seen is null;
  if has then
    perform _lm_mh_note(new.uid, 'teach_on',
      'Поздравляем! Мы проверили твой документ. Значок «проверенная учительница» уже стоит на твоём открытом круге, сёстры видят его в «Найти круг». Пусть Аллах примет твой труд.',
      'Congratulations! We have checked your document. The “verified teacher” badge is already on your open circle, sisters see it in “Find a circle”. May Allah accept your work.', null, false);
  else
    perform _lm_mh_note(new.uid, 'teach_ok',
      'Поздравляем! Мы проверили твой документ. Остался один шаг: создай круг для учениц. Сёстры увидят его в «Найти круг» со значком «проверенная учительница» и попросятся к тебе. В круге есть план, домашка и сдача голосом.',
      'Congratulations! We have checked your document. One step is left: create a circle for your students. Sisters will see it in “Find a circle” with the “verified teacher” badge and ask to join. The circle has a plan, homework and reciting by voice.', null, false);
  end if;
  return new;
end $$;
revoke all on function public._lm_teacher_note() from public, anon, authenticated;
drop trigger if exists teacher_note on public.teachers;
create trigger teacher_note after update of status on public.teachers for each row execute function public._lm_teacher_note();

-- Those approved before this file and still without an open circle hear it once too.
select count(public._lm_mh_note(t.uid, 'teach_ok',
  'Поздравляем! Мы проверили твой документ. Остался один шаг: создай круг для учениц. Сёстры увидят его в «Найти круг» со значком «проверенная учительница» и попросятся к тебе. В круге есть план, домашка и сдача голосом.',
  'Congratulations! We have checked your document. One step is left: create a circle for your students. Sisters will see it in “Find a circle” with the “verified teacher” badge and ask to join. The circle has a plan, homework and reciting by voice.', null, false)) as n
from public.teachers t
where t.status = 'ok' and not exists (select 1 from public.circle_open o where o.owner = t.uid)
  and not exists (select 1 from public.mh_notices n where n.uid = t.uid and n.kind in ('teach_ok', 'teach_on'));

select 'teachers-desk ready' as ok, (select count(*) from public.mh_notices where kind = 'teach_ok') as told;
