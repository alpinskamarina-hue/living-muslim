-- «Собрать бесплатные из YouTube» Муаллима (13.12.2026, макет /mnt/project-files/courses-demand, экраны 5–6
-- «Утверждаю» Ильгиза). Paste into Supabase → SQL Editor and press Run. Safe to run again. Only adds.
-- Needs muallim.sql (_lm_secret_ok, lm_courses with plan).
--
-- Муаллим puts a YouTube playlist into lm_courses as a free course (kind 'list', hidden until the owner publishes),
-- with the page he wrote in plan (plan.by = 'muallim'). He never changes a course the owner added himself:
-- only rows whose plan.by is 'muallim' (or new rows) are written.

create or replace function public.lm_muallim_list_put(p_secret text, p_rows jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0; mine boolean;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    if coalesce(x->>'yt', '') !~ '^[A-Za-z0-9_-]{10,64}$' then continue; end if;
    select coalesce(c.plan->>'by', '') = 'muallim' into mine from lm_courses c where c.yt = x->>'yt';
    if mine is false then continue; end if; -- the owner's own course: never touched
    if x ? 'hidden' and not x ? 'title' then
      update lm_courses set hidden = (x->>'hidden')::boolean, updated = now() where yt = x->>'yt';
    elsif x ? 'checked' and not x ? 'title' then
      update lm_courses set plan = jsonb_set(coalesce(plan, '{}'::jsonb), '{checked}', to_jsonb((x->>'checked')::boolean)), updated = now() where yt = x->>'yt';
    else
      insert into lm_courses (kind, yt, cat, title, channel, lang, note, pos, hidden, plan)
      values ('list', x->>'yt', coalesce(x->>'cat', 'faith'), left(trim(x->>'title'), 120), left(nullif(trim(coalesce(x->>'channel', '')), ''), 80),
              case when x->>'lang' = 'en' then 'en' else 'ru' end, left(nullif(trim(coalesce(x->>'note', '')), ''), 300), 0,
              true, jsonb_set(coalesce(x->'plan', '{}'::jsonb), '{by}', '"muallim"'))
      on conflict (yt) do update set cat = excluded.cat, title = excluded.title, channel = excluded.channel, lang = excluded.lang,
        note = excluded.note, plan = excluded.plan, updated = now();
    end if;
    n := n + 1;
    mine := null;
  end loop;
  return n;
end $$;
revoke all on function public.lm_muallim_list_put(text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_muallim_list_put(text, jsonb) to anon, authenticated;

-- Check
select 'muallim-yt ready' as ok;
