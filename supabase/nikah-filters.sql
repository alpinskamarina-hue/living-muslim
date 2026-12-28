-- Никах: every filter of «Анкеты» is free (26.12.2026, Ильгиз: «Открой фильтры»). Run after nikah-app.sql.
-- Only the filters change: the daily 10 and the rooms stay as they were. Safe to run again; grants are kept by «or replace».
create or replace function public.lm_nikah_near2(p_uid uuid, p_token text, p_km int, p_f jsonb default '{}'::jsonb, p_sort text default 'match') returns json
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; paid boolean; left_n int; r json; alo int; ahi int;
begin
  if not _lm_ok(p_uid, p_token) then return json_build_object('state', 'auth'); end if;
  select * into me from nikah_profiles where uid = p_uid;
  if me.uid is null or coalesce(me.data->>'age', '') = '' or coalesce(me.data->>'city', '') = '' or coalesce(me.data->>'prayer', '') = '' then return json_build_object('state', 'profile'); end if;
  if me.lat is null then return json_build_object('state', 'place'); end if;
  if me.consent is null then return json_build_object('state', 'consent'); end if;
  paid := _lm_nk_paid(p_uid);
  left_n := case when paid then 1000 else greatest(0, 10 - (select count(*) from nikah_views where viewer = p_uid and first_day = current_date)) end;
  alo := nullif(p_f->>'age_lo', '')::int; ahi := nullif(p_f->>'age_hi', '')::int;
  with c as (
    select p, _lm_nk_km(me.lat, me.lng, p.lat, p.lng) as km, exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p.uid) as seen,
      (p.boost_at > now() - interval '1 day') as boosted
    from nikah_profiles p
    where p.uid <> p_uid and p.gender <> me.gender and _lm_nk_listed(p) and not _lm_blocked(p_uid, p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p_uid and h.target = p.uid)
      and not exists (select 1 from nikah_hidden h where h.viewer = p.uid and h.target = p_uid)
      and not (coalesce(me.data->>'wPoly', '') = 'second' and coalesce(p.data->>'wPoly', '') = 'no')
      and not (coalesce(p.data->>'wPoly', '') = 'second' and coalesce(me.data->>'wPoly', '') = 'no')
      -- the filters, free for everyone since 26.12.2026
      and (alo is null or nullif(regexp_replace(coalesce(p.data->>'age', ''), '\D', '', 'g'), '')::int >= alo)
      and (ahi is null or nullif(regexp_replace(coalesce(p.data->>'age', ''), '\D', '', 'g'), '')::int <= ahi)
      and (coalesce(p_f->>'country', '') = '' or p.data->>'country' = p_f->>'country')
      and (coalesce(p_f->>'madhab', '') = '' or p.data->>'madhab' = p_f->>'madhab')
      and (coalesce(p_f->>'have', '') = '' or (case when p_f->>'have' = 'yes' then coalesce(p.data->>'have', '') not in ('', 'no') else coalesce(p.data->>'have', '') in ('', 'no') end))
      and (coalesce(p_f->>'poly', '') = '' or coalesce(p.data->>'wPoly', '') in ('second', 'ok', 'yes'))
      and (coalesce(p_f->>'selfie', '') = '' or p.selfie_ok)
  ), pick as (
    select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and seen
    union all
    (select * from c where (coalesce(p_km, 0) = 0 or km <= p_km) and not seen order by boosted desc, km limit left_n)
  ), ins as (
    insert into nikah_views (viewer, target) select p_uid, (pick.p).uid from pick where not pick.seen on conflict do nothing returning 1
  )
  select json_build_object('state', 'ok', 'paid', paid, 'left', case when paid then -1 else greatest(0, left_n - (select count(*) from ins)) end,
    'list', coalesce(json_agg(_lm_nk_open_card(pick.p, me) order by pick.boosted desc,
      case when p_sort = 'new' then extract(epoch from now() - (pick.p).created) else pick.km end), '[]'::json)) into r from pick;
  return r;
end $$;
select 'nikah-filters ready' as r;
