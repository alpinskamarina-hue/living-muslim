-- Living Muslim: «Позвать вали по ссылке» (сервис Никах /nikah, 05.12.2026).
-- Before, a wali had to be in one of the seeker's circles. Now the seeker makes a link (/nikah/wali/<code>) and sends it
-- to their father or brother. The link works for 7 days and for one person. Without signing in it shows only the first
-- name and the relation; after signing in, «claim» makes that person the wali (not yet confirmed), and they confirm
-- with the profile in front of them, as before (lm_nikah_wali).
-- Run once in Supabase SQL Editor after nikah.sql. Safe to run again.

create table if not exists public.nikah_wali_links (
  code text primary key,
  owner uuid not null references public.nikah_profiles(uid) on delete cascade,
  rel text not null default '' check (length(rel) <= 20),
  created timestamptz not null default now(),
  used_by uuid references public.users(uid) on delete set null,
  used_at timestamptz
);
create index if not exists nikah_wali_links_owner on public.nikah_wali_links (owner, created);
alter table public.nikah_wali_links enable row level security;
revoke all on public.nikah_wali_links from anon, authenticated;

-- A new link (the old unused ones of this person stop working). Returns the code, or '' when not allowed.
create or replace function public.lm_nikah_wali_link(p_uid uuid, p_token text, p_rel text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare c text; abc text := 'abcdefghjkmnpqrstuvwxyz23456789'; n int;
begin
  if not _lm_ok(p_uid, p_token) then return ''; end if;
  if not exists (select 1 from nikah_profiles where uid = p_uid) then return ''; end if;
  if (select count(*) from nikah_wali_links where owner = p_uid and created > now() - interval '1 day') >= 5 then return ''; end if;
  delete from nikah_wali_links where owner = p_uid and used_by is null;
  loop
    c := '';
    for n in 1..8 loop c := c || substr(abc, 1 + (get_byte(gen_random_bytes(1), 0) % length(abc)), 1); end loop;
    exit when not exists (select 1 from nikah_wali_links where code = c);
  end loop;
  insert into nikah_wali_links (code, owner, rel) values (c, p_uid, left(trim(coalesce(p_rel, '')), 20));
  return c;
end $$;

-- What the link shows before signing in: only the first name and the relation, never the profile.
create or replace function public.lm_nikah_wali_peek(p_code text) returns json
language plpgsql stable security definer set search_path = public as $$
declare l nikah_wali_links; nm text; g text;
begin
  select * into l from nikah_wali_links where code = lower(trim(coalesce(p_code, '')));
  if l.code is null then return json_build_object('state', 'none'); end if;
  if l.used_by is not null then return json_build_object('state', 'used'); end if;
  if l.created < now() - interval '7 days' then return json_build_object('state', 'old'); end if;
  select split_part(trim(u.name), ' ', 1), p.gender into nm, g from users u join nikah_profiles p on p.uid = u.uid where u.uid = l.owner;
  return json_build_object('state', 'ok', 'name', left(coalesce(nm, ''), 30), 'rel', l.rel, 'gender', g);
end $$;

-- The person who opened the link (signed in) becomes the wali, still to confirm. 'ok' | 'self' | 'used' | 'old' | 'none' | 'auth'
create or replace function public.lm_nikah_wali_claim(p_uid uuid, p_token text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare l nikah_wali_links;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into l from nikah_wali_links where code = lower(trim(coalesce(p_code, ''))) for update;
  if l.code is null then return 'none'; end if;
  if l.used_by = p_uid then return 'ok'; end if;
  if l.used_by is not null then return 'used'; end if;
  if l.created < now() - interval '7 days' then return 'old'; end if;
  if l.owner = p_uid then return 'self'; end if;
  update nikah_profiles set wali = p_uid, wali_rel = l.rel, wali_ok = false, updated = now() where uid = l.owner;
  update nikah_wali_links set used_by = p_uid, used_at = now() where code = l.code;
  return 'ok';
end $$;

revoke all on function public.lm_nikah_wali_link(uuid, text, text), public.lm_nikah_wali_peek(text), public.lm_nikah_wali_claim(uuid, text, text) from public;
grant execute on function public.lm_nikah_wali_link(uuid, text, text), public.lm_nikah_wali_peek(text), public.lm_nikah_wali_claim(uuid, text, text) to anon, authenticated;

-- Check: should show 0 links.
select count(*) as nikah_wali_links from public.nikah_wali_links;
