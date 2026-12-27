-- «Сира» (27.12.2026): the closed section living-muslim.app/sira. Only the owner and the people he adds by email see it.
-- The episodes lie on the site encrypted (public/sira-data); their keys are here and are given only to those people.
-- Run once in Supabase → SQL Editor. Safe to run again. The keys themselves are added by a separate short insert that is
-- NOT in the repository (it is public).

create table if not exists public.lm_sira_access (
  email text primary key check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' and length(email) <= 120),
  name text not null default '' check (length(name) <= 60),
  added_at timestamptz not null default now(),
  seen_at timestamptz
);
create table if not exists public.lm_sira_keys (
  ep int primary key,
  key text not null check (length(key) = 44)
);
alter table public.lm_sira_access enable row level security;
alter table public.lm_sira_keys enable row level security;
revoke all on public.lm_sira_access, public.lm_sira_keys from public, anon, authenticated;

-- May I enter? The keys come only with a yes.
create or replace function public.lm_sira_me() returns json
language plpgsql security definer set search_path = public as $$
declare own boolean := _lm_is_admin();
begin
  if not own then
    update lm_sira_access set seen_at = now() where email = _lm_me();
    if not found then return json_build_object('ok', false); end if;
  end if;
  return json_build_object('ok', true, 'owner', own,
    'keys', (select coalesce(json_object_agg(ep::text, key), '{}'::json) from lm_sira_keys));
end $$;

-- The people with access: only the owner sees and changes the list.
create or replace function public.lm_sira_list() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(json_agg(json_build_object('email', email, 'name', name, 'added', added_at, 'seen', seen_at) order by added_at desc), '[]'::json) from lm_sira_access);
end $$;

create or replace function public.lm_sira_add(p_email text, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  if not _lm_is_admin() then return 'no'; end if;
  if e !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(e) > 120 then return 'email'; end if;
  if (select count(*) from lm_sira_access) >= 500 then return 'full'; end if;
  insert into lm_sira_access(email, name) values (e, left(btrim(coalesce(p_name, '')), 60))
    on conflict (email) do update set name = case when excluded.name = '' then lm_sira_access.name else excluded.name end;
  return 'ok';
end $$;

create or replace function public.lm_sira_remove(p_email text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return 'no'; end if;
  delete from lm_sira_access where email = lower(btrim(p_email));
  return 'ok';
end $$;

revoke all on function public.lm_sira_me(), public.lm_sira_list(), public.lm_sira_add(text, text), public.lm_sira_remove(text) from public, anon;
grant execute on function public.lm_sira_me(), public.lm_sira_list(), public.lm_sira_add(text, text), public.lm_sira_remove(text) to authenticated;

select 'sira ready' as status;
