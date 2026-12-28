-- Шаг 6 «Счётчик пользы связей» (20.12.2026, макет /mnt/project-files/team-links/mockup.png, «Утверждаю» Ильгиза).
-- Катиба по задаче соседа (Хабар, Кутуби) кладёт пост в свои черновики сама, а не отвечает текстом «вставь его сам».
-- The server answers such a task without the owner (api/_task_run.js, every 15 minutes), so it needs a way in with the
-- push secret. Only a draft (status 'draft', src 'link'): it goes out by the owner's «Опубликовать» or his own rule «авто».
-- Needs hakim.sql (_lm_secret_ok), katiba.sql (katiba_drafts). Run once; safe to run again.
create or replace function public.lm_katiba_add_srv(p_secret text, p_d jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare v_at timestamptz := coalesce((p_d->>'at')::timestamptz, now() + interval '2 hours'); nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if length(trim(coalesce(p_d->>'body', ''))) < 20 then return null; end if;
  -- the same text twice in 7 days is not added again
  select id into nid from katiba_drafts where body = left(p_d->>'body', 2000) and created > now() - interval '7 days' limit 1;
  if nid is not null then return nid; end if;
  insert into katiba_drafts(day, at, kind, body, en, link, card, who, push, topic, src)
  values ((v_at at time zone 'Europe/Amsterdam')::date, v_at, coalesce(nullif(p_d->>'kind', ''), 'new'), left(p_d->>'body', 2000), left(coalesce(p_d->>'en', ''), 2000),
    p_d->'link', null, 'all', false, left(coalesce(p_d->>'topic', ''), 200), 'link')
  returning katiba_drafts.id into nid;
  return nid;
end $$;
revoke all on function public.lm_katiba_add_srv(text, jsonb) from public;
grant execute on function public.lm_katiba_add_srv(text, jsonb) to anon, authenticated;

-- Башир: 3 лучших в день (api/_bashir.js). His week: how many of his replies the owner posted, skipped or left; 7 days
-- without a single «ответил» → he asks once whether to search less or elsewhere.
create or replace function public.lm_bashir_week(p_secret text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else jsonb_build_object(
    'done', (select count(*) from bashir_items where status = 'done' and done_at > now() - interval '7 days'),
    'skipped', (select count(*) from bashir_items where status = 'skipped' and created > now() - interval '7 days'),
    'drafts', (select count(*) from bashir_items where status = 'draft' and created > now() - interval '7 days')) end;
$$;
revoke all on function public.lm_bashir_week(text) from public;
grant execute on function public.lm_bashir_week(text) to anon, authenticated;

select 'team-links ready' as ok;
