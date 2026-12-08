-- Хабар → Рашид → сам (08.12.2026, макет /mnt/project-files/khabar-rashid/mockup.png утверждён Ильгизом).
-- At the trust level «После Рашида» every news draft first goes to Рашид (SEO/GEO, AI). He approves it (with small
-- fixes of his own) or sends it back with notes; Хабар fixes it and gives it again. Approved drafts go out by
-- themselves (api/_trust.js). This is the server's way to write Рашид's verdict and the fixes on a draft
-- (only a draft; body, en, mean, mean_en and meta, nothing else). Run once after khabar.sql and team-boost.sql. Safe to run again.
create or replace function public.lm_khabar_rv(p_secret text, p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d khabar_items; x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into d from khabar_items where id = p_id;
  if d.id is null or d.status <> 'draft' or d.kind <> 'news' then return null; end if;
  update khabar_items set
    body = case when x ? 'body' and length(trim(x->>'body')) >= 10 then left(x->>'body', 2400) else body end,
    en = case when x ? 'en' and length(trim(x->>'en')) >= 10 then left(x->>'en', 2400) else en end,
    mean = case when x ? 'mean' then left(coalesce(x->>'mean', ''), 600) else mean end,
    mean_en = case when x ? 'mean_en' then left(coalesce(x->>'mean_en', ''), 600) else mean_en end,
    meta = case when jsonb_typeof(x->'meta') = 'object' then coalesce(meta, '{}'::jsonb) || (x->'meta') else meta end
  where id = d.id returning * into d;
  return jsonb_build_object('id', d.id, 'meta', d.meta);
end $$;
revoke all on function public.lm_khabar_rv(text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.lm_khabar_rv(text, bigint, jsonb) to anon;

-- The drafts the trust cron looks at now carry mean_en too (Хабар's fix rewrites both languages).
create or replace function public.lm_khabar_trust_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from khabar_cfg where id = 1),
    'drafts', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'tag', tag, 'body', body, 'en', en, 'mean', mean, 'mean_en', mean_en, 'srcs', srcs,
        'official', official, 'link', link, 'u', u, 'created', created, 'at', at, 'meta', meta) order by id), '[]'::jsonb)
      from khabar_items where status = 'draft' and created > now() - interval '24 hours'),
    'published', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tag', tag, 'u', u, 't', split_part(body, E'\n', 1), 'at', at)), '[]'::jsonb)
      from khabar_items where kind = 'news' and status = 'published' and at > now() - interval '3 hours'));
end $$;
revoke all on function public.lm_khabar_trust_data(text) from public, anon, authenticated;
grant execute on function public.lm_khabar_trust_data(text) to anon;

select 'khabar-rashid ready' as ok;
