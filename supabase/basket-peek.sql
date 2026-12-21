-- Services, wave 3 (04.12.2026): the family list's own page living-muslim.app/basket/CODE.
-- Whoever has the link sees the list (who made it, its lines, what is bought) before signing in; joining and
-- ticking still need an account (lm_basket_join / lm_basket_sync). The code is 6 letters and only travels in the link.
-- Run once in Supabase → SQL Editor. Safe to run again. Needs basket.sql.
create or replace function public.lm_basket_peek(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', coalesce((select m.name from lm_basket_members m where m.list_id = l.id order by (m.user_id = l.owner) desc, m.joined_at limit 1), ''),
    'members', (select count(*) from lm_basket_members m where m.list_id = l.id),
    'items', coalesce((select json_agg(json_build_object('id', i.data->>'id', 'name', i.data->>'name', 'qty', i.data->'qty', 'got', i.data->'got', 'by', i.data->>'by') order by i.updated_at) from lm_basket_items i where i.list_id = l.id), '[]'::json)
  )
  from lm_basket_lists l
  where l.code = upper(trim(p_code)) and length(trim(p_code)) between 4 and 12;
$$;
revoke all on function public.lm_basket_peek(text) from public;
grant execute on function public.lm_basket_peek(text) to anon, authenticated;
