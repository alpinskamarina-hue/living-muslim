-- «Сафир»: the networks are connected and disconnected by the owner only (26.12.2026, Ильгиз).
-- A person of the team with the right «safir» publishes and changes the other settings as before.
-- A trigger, not a change in lm_safir_cfg_set: it holds also when a later safir*.sql defines the functions anew.
-- Run once in Supabase → SQL Editor after karina-hq.sql. Safe to run again.
create or replace function public._lm_safir_places() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if _lm_is_member() and (new.tok is distinct from old.tok
    or coalesce(new.cfg->'apps', '{}'::jsonb) is distinct from coalesce(old.cfg->'apps', '{}'::jsonb)
    or new.cfg->'tg_chat' is distinct from old.cfg->'tg_chat') then
    raise exception 'networks are connected by the owner only' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public._lm_safir_places() from public, anon, authenticated;
drop trigger if exists safir_cfg_places on public.safir_cfg;
create trigger safir_cfg_places before update of cfg, tok on public.safir_cfg for each row execute function public._lm_safir_places();

select 'safir-places ready' as status;
