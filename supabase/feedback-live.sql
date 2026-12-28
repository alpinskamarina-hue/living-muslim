-- Living Muslim: «Обращения» закрываются сами, когда исправление на сайте (27.12.2026, просьба Ильгиза).
-- Run once in Supabase → SQL Editor, after feedback.sql and feedback-work.sql. Only adds: one column and one function
-- for the server cron (api/_fb_live.js). Running it changes no message.
--   ship_pr   the newest pull request on the site that fixed this message. The same (or an older) pull request never
--             closes the message again, so «Вернуть» of the owner stays.
alter table public.lm_feedback add column if not exists ship_pr int;

-- p_items: [{ "id": message, "pr": pull request }]. p_go false: which of them are still to be handled (nothing is
-- changed). p_go true: they are on the site; open ones become «Починили ✓» and the person's assistant tells them once
-- (lm_fb_news, as with the button). Returns the items to handle / the closed ones.
create or replace function public.lm_fb_live(p_secret text, p_items jsonb, p_go boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if not coalesce(p_go, false) then
    select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'pr', i.pr) order by f.id), '[]'::jsonb) into r
    from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) i(id bigint, pr int)
    join lm_feedback f on f.id = i.id
    where i.pr > coalesce(f.ship_pr, 0) and f.kind in ('bug', 'question', 'idea');
    return r;
  end if;
  with i as (
    select id, max(pr) pr from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) x(id bigint, pr int) group by id
  ), old as (
    select f.id, f.status, i.pr from lm_feedback f join i on i.id = f.id
    where i.pr > coalesce(f.ship_pr, 0) and f.kind in ('bug', 'question', 'idea') for update of f
  ), marked as (
    update lm_feedback f set
      ship_pr = old.pr,
      status = case when old.status in ('new', 'plan', 'later') then 'done' else f.status end,
      done_at = case when old.status in ('new', 'plan', 'later') then now() else f.done_at end,
      delivered = case when old.status in ('new', 'plan', 'later') then false else f.delivered end
    from old where f.id = old.id
    returning f.id, old.pr, old.status was
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'pr', pr) order by id), '[]'::jsonb) into r
  from marked where was in ('new', 'plan', 'later');
  return r;
end $$;
revoke all on function public.lm_fb_live(text, jsonb, boolean) from public, authenticated;
grant execute on function public.lm_fb_live(text, jsonb, boolean) to anon;

notify pgrst, 'reload schema';
select 'feedback-live ready' as ok;
