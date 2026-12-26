-- Сафир · «Статистика» (26.12.2026, mockup /mnt/project-files/safir-own-post). Two new functions, nothing old is changed.
-- Repeatable. Without it the page still works from lm_safir_state (60 days, no split of «на сайт» by network).

-- What went out in the last p_days (up to 200), without the long texts, and the people who came by its links with the
-- place they came from (visits.ref: public/hit.js puts the network of the link there, ?src=s12&n=tg).
create or replace function public.lm_safir_stats(p_days int default 90) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(least(coalesce(p_days, 90), 200), 1);
begin
  if not _lm_sec('safir') then return null; end if;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'kind', kind, 'plats', plats, 'topic', topic, 'src', src, 'link', link, 'dur', dur, 'pub', pub, 'status', status,
        'media', jsonb_build_object('img', media->'img', 'cover', media->'cover'),
        'script', jsonb_strip_nulls(jsonb_build_object('own', script->'own', 'only', script->'only', 'story', script->'story', 'fmt', script->'fmt'))) order by at desc), '[]'::jsonb)
      from safir_items where status = 'out' and at > now() - make_interval(days => d)),
    'clicks', (select coalesce(jsonb_agg(jsonb_build_object('u', utm, 'r', ref, 'n', n) order by n desc), '[]'::jsonb)
      from (select utm, ref, count(distinct vid) n from visits where day >= current_date - d and utm ~ '^s[0-9]+$' group by utm, ref) x),
    'an', (select st->'an' from safir_cfg where id = 1));
end $$;
revoke all on function public.lm_safir_stats(int) from public, anon;
grant execute on function public.lm_safir_stats(int) to authenticated;

-- For the server at night: what went out in the last 40 days (lm_safir_data gives only 7).
create or replace function public.lm_safir_out(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'at', at, 'kind', kind, 'plats', plats, 'pub', pub, 'status', status, 'topic', topic,
      'script', jsonb_strip_nulls(jsonb_build_object('own', script->'own', 'only', script->'only', 'story', script->'story')))  order by at desc), '[]'::jsonb)
    from safir_items where status = 'out' and at > now() - interval '40 days');
end $$;
revoke all on function public.lm_safir_out(text) from public;
grant execute on function public.lm_safir_out(text) to anon, authenticated;
select 'safir-stats ready' as r;
