-- Living Muslim: «Обращения» → «заявка принята, уже чиним» (27.12.2026, просьба Ильгиза).
-- Run once in Supabase → SQL Editor, after feedback.sql and feedback-seen.sql. Only adds: two columns, a trigger and
-- two functions; lm_fb_marks also returns «work». No message is changed and nobody is told about older ones: only what
-- is taken to work after this run. The news «мы это починили» (delivered) does not depend on it.
--   work_at     when the message was taken to work (status plan), whoever did it: a button, Марьям / Хадиджа or a task
--   work_told   the assistant told the person about it, once; taken again after «сделано» it is told again
alter table public.lm_feedback add column if not exists work_at timestamptz;
alter table public.lm_feedback add column if not exists work_told timestamptz;

create or replace function public._lm_fb_work_mark()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'done' then new.work_at := null; new.work_told := null;
  elsif new.status = 'plan' then new.work_at := coalesce(new.work_at, now()); end if;
  return new;
end $$;
revoke all on function public._lm_fb_work_mark() from public, anon, authenticated;
drop trigger if exists lm_fb_work_mark on public.lm_feedback;
create trigger lm_fb_work_mark before update of status on public.lm_feedback
  for each row when (old.status is distinct from new.status) execute function public._lm_fb_work_mark();

-- The person's phone: my messages that are in work and I was not told yet.
create or replace function public.lm_fb_work()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'at', work_at) order by id), '[]'::jsonb)
  from lm_feedback
  where auth.uid() is not null and uid = auth.uid() and status = 'plan' and notify
    and work_at is not null and work_told is null and kind in ('bug', 'idea', 'question');
$$;
revoke all on function public.lm_fb_work() from public, anon;
grant execute on function public.lm_fb_work() to authenticated;

-- … and it is in the chat now.
create or replace function public.lm_fb_work_told(p_ids jsonb)
returns void language sql volatile security definer set search_path = public as $$
  update lm_feedback set work_told = now()
  where auth.uid() is not null and uid = auth.uid() and work_at is not null and work_told is null
    and id in (select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x where jsonb_typeof(x) = 'number');
$$;
revoke all on function public.lm_fb_work_told(jsonb) from public, anon;
grant execute on function public.lm_fb_work_told(jsonb) to authenticated;

-- The owner: the marks of «Обращения» by message id, now with «work» (told that it is in work).
create or replace function public.lm_fb_marks(p_days int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() then (
    select coalesce(jsonb_object_agg(id::text, jsonb_build_object('told', told_at, 'seen', seen_at, 'react', react, 'text', react_text, 'work', work_told)), '{}'::jsonb)
    from lm_feedback where (delivered or work_told is not null) and kind <> 'mood' and at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 180)))) end;
$$;
revoke all on function public.lm_fb_marks(int) from public, anon;
grant execute on function public.lm_fb_marks(int) to authenticated;

notify pgrst, 'reload schema';
select 'feedback-work ready' as ok;
