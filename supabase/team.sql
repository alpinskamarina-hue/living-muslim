-- Living Muslim: «Штаб» команды (07.12.2026, макет /mnt/project-files/hq-roles/mockup.png утверждён).
-- One table of people in the team, their role, countries and rights per section; a journal of every change
-- that nobody can erase; the super-admin is a row here, not an email in the code, so it can move to a new address.
-- Run once in Supabase → SQL Editor after admin.sql. Safe to run again.
--
-- Rights are checked HERE, on the server: every function asks _lm_can(section, level[, country]).
-- Levels: none < view < ask (does it, but it goes out only after the super-admin's «утверждаю») < do.
-- Never for any role but super: money, roles, deleting people's data, the working database and keys.

create table if not exists public.lm_team (
  email text primary key check (email = lower(email)),
  name text not null default '',
  role text not null check (role in ('super', 'country', 'mod', 'journalist', 'marketer', 'dev', 'custom')),
  countries text[] not null default '{}',          -- ISO codes, empty = all countries
  perms jsonb not null default '{}'::jsonb,        -- {"reports":"do","news":"ask",…}
  active boolean not null default true,
  until timestamptz,                                -- access ends (null = no end)
  invited_by text not null default '',
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  seen_at timestamptz,
  note text not null default ''
);
alter table public.lm_team enable row level security;
revoke all on public.lm_team from anon, authenticated;

create table if not exists public.lm_team_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text not null default '',
  kind text not null,                               -- team | enter | security | transfer | <section>
  what text not null,
  target text not null default '',
  country text not null default '',
  before jsonb,                                     -- the team row before the change (undo puts it back)
  undone_at timestamptz,
  undone_by text
);
create index if not exists lm_team_log_at on public.lm_team_log (at desc);
create index if not exists lm_team_log_actor on public.lm_team_log (actor, at desc);
alter table public.lm_team_log enable row level security;
revoke all on public.lm_team_log from anon, authenticated;

-- The journal cannot be erased or rewritten, by anybody: only the «undone» mark may be set, once.
create or replace function public._lm_team_log_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.at > now() - interval '2 years' then raise exception 'journal is kept 2 years'; end if;
    return old;
  end if;
  if new.id <> old.id or new.at <> old.at or new.actor <> old.actor or new.kind <> old.kind or new.what <> old.what
     or new.target <> old.target or old.undone_at is not null then
    raise exception 'journal cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists lm_team_log_guard on public.lm_team_log;
create trigger lm_team_log_guard before update or delete on public.lm_team_log for each row execute function public._lm_team_log_guard();

create table if not exists public.lm_team_move (
  id int primary key default 1 check (id = 1),
  from_email text not null,
  to_email text not null,
  at timestamptz not null default now()
);
alter table public.lm_team_move enable row level security;
revoke all on public.lm_team_move from anon, authenticated;

-- Today's owners become super-admins (their email from lm_admins). Nothing changes for the app.
insert into public.lm_team (email, name, role, invited_by, joined_at)
select lower(email), 'Ильгиз', 'super', 'start', now() from public.lm_admins
on conflict (email) do nothing;

create or replace function public._lm_me() returns text language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

-- Signed in with a code from the email in the last 30 days. A password alone (or Google) is not enough for the Штаб.
create or replace function public._lm_hq_fresh() returns boolean language sql stable as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' in ('otp', 'magiclink')
      and coalesce((a ->> 'timestamp')::bigint, 0) > extract(epoch from now() - interval '30 days')
  );
$$;

create or replace function public._lm_team_row() returns public.lm_team language sql stable security definer set search_path = public as $$
  select * from lm_team where email = _lm_me() and active and (until is null or until > now());
$$;
revoke all on function public._lm_team_row() from public, anon, authenticated;

-- The owner check every old admin function already uses: now = an active super-admin row.
-- lm_admins stays as it was (fallback until team.sql is run; ignored afterwards).
create or replace function public._lm_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from lm_team where role = 'super')
    then exists (select 1 from lm_team where email = _lm_me() and role = 'super' and active and (until is null or until > now()))
    else exists (select 1 from lm_admins where email = _lm_me()) end;
$$;
revoke all on function public._lm_is_admin() from public, anon, authenticated;

create or replace function public._lm_lvl(p text) returns int language sql immutable as $$
  select case p when 'view' then 1 when 'ask' then 2 when 'do' then 3 else 0 end;
$$;

-- Can the signed-in person do p_need ('view'|'ask'|'do') in p_section, in country p_cc (null = any)?
create or replace function public._lm_can(p_section text, p_need text default 'view', p_cc text default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r lm_team;
begin
  if _lm_is_admin() then return true; end if;
  if p_section in ('money', 'roles', 'delete', 'base') then return false; end if;
  select * into r from lm_team where email = _lm_me() and active and (until is null or until > now());
  if r.email is null then return false; end if;
  if _lm_lvl(r.perms ->> p_section) < _lm_lvl(p_need) then return false; end if;
  if p_cc is not null and cardinality(r.countries) > 0 and not (upper(p_cc) = any (r.countries)) then return false; end if;
  return true;
end $$;
revoke all on function public._lm_can(text, text, text) from public, anon, authenticated;

create or replace function public._lm_team_log(p_kind text, p_what text, p_target text default '', p_before jsonb default null, p_cc text default '') returns void
language sql volatile security definer set search_path = public as $$
  insert into lm_team_log (actor, kind, what, target, before, country) values (_lm_me(), p_kind, left(p_what, 300), left(coalesce(p_target, ''), 120), p_before, coalesce(p_cc, ''));
$$;
revoke all on function public._lm_team_log(text, text, text, jsonb, text) from public, anon, authenticated;

-- Who am I in the Штаб. null = not in the team (the page shows nothing). Notes the visit once per 12 hours.
create or replace function public.lm_team_me(p_dev text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare r lm_team; me text := _lm_me();
begin
  select * into r from lm_team where email = me and active and (until is null or until > now());
  if r.email is null then
    -- the new address of a super-admin move: let it in to accept
    if exists (select 1 from lm_team_move where to_email = me and at > now() - interval '24 hours') then
      return json_build_object('move', true, 'fresh', _lm_hq_fresh());
    end if;
    return null;
  end if;
  if not _lm_hq_fresh() then return json_build_object('fresh', false); end if;
  update lm_team set seen_at = now(), joined_at = coalesce(joined_at, now()) where email = me;
  if not exists (select 1 from lm_team_log where actor = me and kind = 'enter' and at > now() - interval '12 hours' and target = left(coalesce(p_dev, ''), 120)) then
    perform _lm_team_log('enter', 'вошёл в Штаб', left(coalesce(p_dev, ''), 120));
  end if;
  return json_build_object('fresh', true, 'email', r.email, 'name', r.name, 'role', r.role, 'countries', r.countries, 'perms', r.perms, 'until', r.until,
    'move', (select json_build_object('to', to_email, 'at', at) from lm_team_move where from_email = me and at > now() - interval '24 hours'));
end $$;
revoke all on function public.lm_team_me(text) from public;
grant execute on function public.lm_team_me(text) to authenticated;

-- Everything below: super-admin only, signed in with a code.
create or replace function public._lm_super_hq() returns boolean language sql stable security definer set search_path = public as $$
  select _lm_is_admin() and _lm_hq_fresh();
$$;
revoke all on function public._lm_super_hq() from public, anon, authenticated;

create or replace function public.lm_team_list() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_super_hq() then return null; end if;
  return coalesce((select json_agg(json_build_object('email', t.email, 'name', t.name, 'role', t.role, 'countries', t.countries, 'perms', t.perms,
      'active', t.active, 'until', t.until, 'invited_at', t.invited_at, 'joined_at', t.joined_at, 'seen_at', t.seen_at, 'note', t.note,
      'nick', (select u.nick from users u join auth.users a on a.id = u.auth_id where lower(a.email) = t.email limit 1))
    order by (t.role = 'super') desc, t.active desc, t.invited_at) from lm_team t), '[]'::json);
end $$;
revoke all on function public.lm_team_list() from public;
grant execute on function public.lm_team_list() to authenticated;

-- Invite or change a person. p_who = email or @nick. Returns the email, or an error word.
create or replace function public.lm_team_put(p_who text, p_name text, p_role text, p_countries text[], p_perms jsonb, p_days int, p_note text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare em text; old lm_team; k text; v text; perms jsonb := '{}'::jsonb; cc text[];
begin
  if not _lm_super_hq() then return json_build_object('error', 'auth'); end if;
  if p_role not in ('country', 'mod', 'journalist', 'marketer', 'dev', 'custom') then return json_build_object('error', 'role'); end if;
  em := lower(trim(coalesce(p_who, '')));
  if em like '@%' or em !~ '@' then
    select lower(a.email) into em from users u join auth.users a on a.id = u.auth_id where lower(u.nick) = ltrim(em, '@') limit 1;
    if em is null then return json_build_object('error', 'nick'); end if;
  end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(em) > 120 then return json_build_object('error', 'email'); end if;
  if em = _lm_me() then return json_build_object('error', 'self'); end if;
  select * into old from lm_team where email = em;
  if old.role = 'super' then return json_build_object('error', 'super'); end if;
  for k, v in select * from jsonb_each_text(coalesce(p_perms, '{}'::jsonb)) loop
    if k ~ '^[a-z]{2,12}$' and k not in ('money', 'roles', 'delete', 'base') and v in ('view', 'ask', 'do') then perms := perms || jsonb_build_object(k, v); end if;
  end loop;
  select coalesce(array_agg(distinct upper(c)), '{}') into cc from unnest(coalesce(p_countries, '{}')) c where c ~* '^[a-z]{2}$';
  insert into lm_team (email, name, role, countries, perms, active, until, invited_by, note)
  values (em, left(trim(coalesce(p_name, '')), 40), p_role, cc, perms, true, case when coalesce(p_days, 0) > 0 then now() + make_interval(days => least(p_days, 3650)) end, _lm_me(), left(coalesce(p_note, ''), 200))
  on conflict (email) do update set name = excluded.name, role = excluded.role, countries = excluded.countries, perms = excluded.perms,
    active = true, until = excluded.until, note = excluded.note;
  perform _lm_team_log('team', case when old.email is null then 'пригласил: ' else 'изменил права: ' end || p_role || case when cardinality(cc) > 0 then ' · ' || array_to_string(cc, ', ') else '' end,
    em, coalesce(to_jsonb(old), jsonb_build_object('email', em, 'new', true)), coalesce(cc[1], ''));
  return json_build_object('email', em, 'new', old.email is null);
end $$;
revoke all on function public.lm_team_put(text, text, text, text[], jsonb, int, text) from public;
grant execute on function public.lm_team_put(text, text, text, text[], jsonb, int, text) to authenticated;

-- On / off in one tap. Off = the next request finds no rights (the Штаб closes on every device).
create or replace function public.lm_team_switch(p_email text, p_on boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare old lm_team;
begin
  if not _lm_super_hq() then return false; end if;
  select * into old from lm_team where email = lower(p_email);
  if old.email is null or old.role = 'super' then return false; end if;
  update lm_team set active = p_on where email = old.email;
  perform _lm_team_log('team', case when p_on then 'включил доступ' else 'выключил доступ' end, old.email, to_jsonb(old));
  return true;
end $$;
revoke all on function public.lm_team_switch(text, boolean) from public;
grant execute on function public.lm_team_switch(text, boolean) to authenticated;

-- ⛔ Emergency: everybody but the super-admins is switched off.
create or replace function public.lm_team_freeze() returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not _lm_super_hq() then return -1; end if;
  update lm_team set active = false where role <> 'super' and active;
  get diagnostics n = row_count;
  perform _lm_team_log('security', 'аварийно выключил всех людей команды (' || n || ')');
  return n;
end $$;
revoke all on function public.lm_team_freeze() from public;
grant execute on function public.lm_team_freeze() to authenticated;

-- The journal. The super-admin sees everything; others see only what they did themselves.
create or replace function public.lm_team_journal(p_limit int default 100, p_kind text default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare me text := _lm_me(); sup boolean := _lm_super_hq();
begin
  if not sup and (select r.email from _lm_team_row() r) is null then return null; end if;
  return coalesce((select json_agg(x order by x.at desc) from (
    select l.id, l.at, l.actor, l.kind, l.what, l.target, l.country, l.undone_at, l.undone_by,
      (sup and l.undone_at is null and l.kind = 'team' and l.before is not null and l.at > now() - interval '90 days') as can_undo,
      coalesce((select t.name from lm_team t where t.email = l.actor), '') as actor_name
    from lm_team_log l
    where (sup or l.actor = me) and (p_kind is null or l.kind = p_kind)
    order by l.at desc limit greatest(1, least(coalesce(p_limit, 100), 500))) x), '[]'::json);
end $$;
revoke all on function public.lm_team_journal(int, text) from public;
grant execute on function public.lm_team_journal(int, text) to authenticated;

-- Undo a change of the team (the row goes back to how it was). Changes in sections are undone by their own screens.
create or replace function public.lm_team_undo(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare l lm_team_log; b jsonb;
begin
  if not _lm_super_hq() then return false; end if;
  select * into l from lm_team_log where id = p_id;
  if l.id is null or l.undone_at is not null or l.kind <> 'team' or l.before is null then return false; end if;
  b := l.before;
  if (select role from lm_team where email = l.target) = 'super' then return false; end if;
  if b ? 'new' then
    delete from lm_team where email = l.target;
  else
    update lm_team set name = b ->> 'name', role = b ->> 'role', countries = array(select jsonb_array_elements_text(b -> 'countries')),
      perms = b -> 'perms', active = (b ->> 'active')::boolean, until = (b ->> 'until')::timestamptz, note = coalesce(b ->> 'note', '')
    where email = l.target;
  end if;
  update lm_team_log set undone_at = now(), undone_by = _lm_me() where id = p_id;
  perform _lm_team_log('team', 'отменил: ' || l.what, l.target);
  return true;
end $$;
revoke all on function public.lm_team_undo(bigint) from public;
grant execute on function public.lm_team_undo(bigint) to authenticated;

-- Move the super-admin to a new email: 1) start here (signed in with a code from the old email),
-- 2) sign in at /hq with a code from the new email and accept, 3) the old one stays super for 24 hours, then
-- becomes an ordinary account. The habits and data of the app belong to the accounts and are not touched.
create or replace function public.lm_team_move_start(p_to text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare em text := lower(trim(coalesce(p_to, '')));
begin
  if not _lm_super_hq() then return json_build_object('error', 'auth'); end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or em = _lm_me() then return json_build_object('error', 'email'); end if;
  insert into lm_team_move (id, from_email, to_email, at) values (1, _lm_me(), em, now())
  on conflict (id) do update set from_email = excluded.from_email, to_email = excluded.to_email, at = now();
  perform _lm_team_log('transfer', 'начал перенос роли супер-админа', em);
  return json_build_object('ok', true);
end $$;
revoke all on function public.lm_team_move_start(text) from public;
grant execute on function public.lm_team_move_start(text) to authenticated;

create or replace function public.lm_team_move_cancel() returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_super_hq() then return false; end if;
  delete from lm_team_move;
  perform _lm_team_log('transfer', 'отменил перенос роли супер-админа');
  return true;
end $$;
revoke all on function public.lm_team_move_cancel() from public;
grant execute on function public.lm_team_move_cancel() to authenticated;

create or replace function public.lm_team_move_accept() returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare m lm_team_move; me text := _lm_me(); nm text;
begin
  if not _lm_hq_fresh() then return false; end if;
  select * into m from lm_team_move where to_email = me and at > now() - interval '24 hours';
  if m.to_email is null then return false; end if;
  select name into nm from lm_team where email = m.from_email;
  insert into lm_team (email, name, role, invited_by, joined_at) values (me, coalesce(nm, ''), 'super', m.from_email, now())
  on conflict (email) do update set role = 'super', active = true, until = null, countries = '{}', perms = '{}';
  update lm_team set until = now() + interval '24 hours' where email = m.from_email;
  delete from lm_team_move;
  perform _lm_team_log('transfer', 'принял роль супер-админа от ' || m.from_email || '; старая почта — супер-админ ещё 24 часа', me);
  return true;
end $$;
revoke all on function public.lm_team_move_accept() from public;
grant execute on function public.lm_team_move_accept() to authenticated;

-- For the invitation letter (api/invest.js op=teaminvite): only right after the super-admin invited this email.
create or replace function public.lm_team_invite_info(p_email text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_super_hq() then return null; end if;
  return (select json_build_object('email', t.email, 'name', t.name, 'role', t.role, 'countries', t.countries, 'perms', t.perms, 'until', t.until)
    from lm_team t where t.email = lower(p_email) and t.role <> 'super' and t.active
      and exists (select 1 from lm_team_log l where l.target = t.email and l.kind = 'team' and l.at > now() - interval '10 minutes'));
end $$;
revoke all on function public.lm_team_invite_info(text) from public;
grant execute on function public.lm_team_invite_info(text) to authenticated;

select 'team ready' as status, (select count(*) from public.lm_team where role = 'super') as super_admins;
