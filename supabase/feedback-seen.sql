-- Living Muslim: «Обращения» — человек прочитал ответ и поставил реакцию (24.12.2026, макет feedback-seen утверждён).
-- Run once in Supabase → SQL Editor, after feedback.sql. Only adds: five columns and three functions; no rows are changed.
--   told_at     the assistant put the news into the person's chat (it was only a yes/no «delivered» before)
--   seen_at     the person opened that chat
--   react       jazak | like | miss, one tap, can be changed; react_text: what is not right (only for miss)
alter table public.lm_feedback add column if not exists told_at timestamptz;
alter table public.lm_feedback add column if not exists seen_at timestamptz;
alter table public.lm_feedback add column if not exists react text not null default '';
alter table public.lm_feedback add column if not exists react_text text not null default '';
alter table public.lm_feedback add column if not exists react_at timestamptz;

-- The person's phone put the news into the chat (same call as before). New news starts from an empty mark.
create or replace function public.lm_fb_seen(p_ids jsonb)
returns void language sql volatile security definer set search_path = public as $$
  update lm_feedback set delivered = true, told_at = now(), seen_at = null, react = '', react_text = '', react_at = null
  where auth.uid() is not null and uid = auth.uid() and not delivered
    and id in (select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x where jsonb_typeof(x) = 'number');
$$;
revoke all on function public.lm_fb_seen(jsonb) from public;
grant execute on function public.lm_fb_seen(jsonb) to authenticated;

-- The person opened the chat with the news. Only their own messages.
create or replace function public.lm_fb_read(p_ids jsonb)
returns void language sql volatile security definer set search_path = public as $$
  update lm_feedback set seen_at = now()
  where auth.uid() is not null and uid = auth.uid() and delivered and seen_at is null
    and id in (select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x where jsonb_typeof(x) = 'number');
$$;
revoke all on function public.lm_fb_read(jsonb) from public, anon;
grant execute on function public.lm_fb_read(jsonb) to authenticated;

-- The person's reaction under the news. Only their own message, already told.
create or replace function public.lm_fb_react(p_id bigint, p_react text, p_text text default '')
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(p_react, '') not in ('jazak', 'like', 'miss') then return false; end if;
  update lm_feedback set react = p_react, react_at = now(), seen_at = coalesce(seen_at, now()),
    react_text = case when p_react = 'miss' then left(trim(coalesce(p_text, '')), 500) else '' end
  where id = p_id and uid = auth.uid() and delivered;
  return found;
end $$;
revoke all on function public.lm_fb_react(bigint, text, text) from public, anon;
grant execute on function public.lm_fb_react(bigint, text, text) to authenticated;

-- The owner: the marks of «Обращения» by message id.
create or replace function public.lm_fb_marks(p_days int default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() then (
    select coalesce(jsonb_object_agg(id::text, jsonb_build_object('told', told_at, 'seen', seen_at, 'react', react, 'text', react_text)), '{}'::jsonb)
    from lm_feedback where delivered and kind <> 'mood' and at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 180)))) end;
$$;
revoke all on function public.lm_fb_marks(int) from public, anon;
grant execute on function public.lm_fb_marks(int) to authenticated;

select 'feedback-seen ready' as ok;
