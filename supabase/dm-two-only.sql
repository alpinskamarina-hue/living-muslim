-- Living Muslim: a chat of two holds only its two people. Run after dm.sql, nicks.sql and circle-kick.sql.
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- 24.12.2026: «В круг» in a profile sent an invite into the chat that was open, so a third person joined a chat of two
-- and could read it. The app no longer offers that; here the server refuses it too, whatever path is used.

create or replace function public._lm_dm_two_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from dms d where d.code = new.code and new.uid not in (d.a, d.b)) then return null; end if;
  return new;
end $$;
revoke all on function public._lm_dm_two_only() from public, anon, authenticated;
drop trigger if exists lm_dm_two_only on public.members;
create trigger lm_dm_two_only before insert on public.members for each row execute function public._lm_dm_two_only();

create or replace function public._lm_dm_no_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from dms d where d.code = new.code) then raise exception 'dm_invite'; end if;
  return new;
end $$;
revoke all on function public._lm_dm_no_invite() from public, anon, authenticated;
drop trigger if exists lm_dm_no_invite on public.invites;
create trigger lm_dm_no_invite before insert on public.invites for each row execute function public._lm_dm_no_invite();

-- Third people already inside are taken out the way the owner's «Убрать» does it (their messages in that chat go too).
insert into circle_bans(code, uid)
  select m.code, m.uid from members m join dms d on d.code = m.code where m.uid not in (d.a, d.b) on conflict do nothing;
delete from docs x using dms d where x.code = d.code and x.key not in (d.a, d.b)
  and exists (select 1 from members m where m.code = d.code and m.uid = x.key);
update invites i set status = 'declined' from dms d where d.code = i.code and i.status = 'pending';
delete from members m using dms d where d.code = m.code and m.uid not in (d.a, d.b);

select 'dm two only ready' as status, (select count(*) from members m join dms d on d.code = m.code where m.uid not in (d.a, d.b)) as third_people;
