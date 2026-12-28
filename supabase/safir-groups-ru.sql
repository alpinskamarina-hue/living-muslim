-- Russia is not on pause any more (Ильгиз 23.12.2026): a ready post of a Facebook group of Russia is no longer deleted when the group is changed.
-- One function, the same as in safir-groups.sql. No data is changed. May be run again.
create or replace function public.lm_safir_grp_set(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  update safir_groups set
    status = case when x->>'status' in ('new', 'in', 'no') then x->>'status' else status end,
    name = case when nullif(trim(x->>'name'), '') is not null then left(trim(x->>'name'), 160) else name end,
    country = case when x->>'country' ~ '^([A-Z]{2})?$' then x->>'country' else country end,
    city = case when x ? 'city' then left(trim(coalesce(x->>'city', '')), 60) else city end,
    lang = case when x->>'lang' in ('ru', 'en') then x->>'lang' else lang end,
    people = case when x ? 'people' then case when x->>'people' ~ '^\d{1,8}$' then (x->>'people')::int end else people end,
    people_by = case when x ? 'people' then 'me' else people_by end,
    ads = case when x->>'ads' in ('ask', 'wait', 'ok', 'no') then x->>'ads' else ads end,
    ads_why = case when x ? 'ads' then left(coalesce(x->>'ads_why', ''), 300) else ads_why end,
    asked_at = case when x->>'ads' = 'wait' then case when ads = 'wait' then coalesce(asked_at, now()) else now() end else asked_at end,
    remind_at = case when x->>'ads' = 'wait' then now() + interval '5 days' when x ? 'ads' then null else remind_at end,
    ru_ok = case when x ? 'ru_ok' then (x->>'ru_ok')::boolean else ru_ok end,
    fit = case when jsonb_typeof(x->'fit') = 'object' then x->'fit' else fit end,
    letter = case when x ? 'letter' then left(coalesce(x->>'letter', ''), 3000) else letter end,
    note = case when x ? 'note' then left(coalesce(x->>'note', ''), 300) else note end
  where id = p_id and status <> 'off';
  -- a refused or removed group keeps no draft
  delete from safir_grp_posts p using safir_groups g where p.gid = p_id and g.id = p_id and p.status = 'draft' and (g.status <> 'in' or g.ads = 'no' or (g.country = 'RU' and g.plat = 'tg'));
  return (select to_jsonb(g) from safir_groups g where g.id = p_id);
end $$;
