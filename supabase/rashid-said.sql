-- Living Muslim: полный ответ ИИ-поисковиков на вопрос из проверки Рашида («Стратегия», пункт 6.2, 30.12.2026).
-- Run once in Supabase → SQL Editor, after rashid.sql. Safe to run again. Adds one function that only reads; no data changes.
--
-- The whole answers are saved by api/_rashid.js into rashid_kv 'said:<day>:<n>'. The screen asks for one of them when
-- Ильгиз opens a question, so Штаб does not load them all every time. Only the owner, only rows 'said:…'.

create or replace function public.lm_rashid_said(p_k text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if coalesce(p_k, '') not like 'said:%' then return null; end if;
  return (select v from rashid_kv where k = p_k);
end $$;

revoke all on function public.lm_rashid_said(text) from public, anon;
grant execute on function public.lm_rashid_said(text) to authenticated;

select 'rashid-said ready' as ok;
