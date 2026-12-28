-- Личная ссылка (05.12.2026, step 2 of the services' growth, mockup approved): every «Поделиться» can carry a short
-- code of the person who shares (?f=CODE). The friend sees «Тебе это прислал <имя>»; the person sees only numbers:
-- how many opened, how many started on their own (came back another day or signed in), how many joined a circle by
-- their link. Never who: no names, emails or anything the friend did. Device ids stay in this table only.
-- Run once in Supabase → SQL Editor. Safe to run again. Needs schema.sql (users, _lm_ok).
create table if not exists public.lm_refs (
  code text primary key,
  uid uuid not null unique references public.users(uid) on delete cascade,
  created timestamptz not null default now()
);
create table if not exists public.lm_ref_hits (
  code text not null references public.lm_refs(code) on delete cascade,
  vid text not null,
  sec text not null,
  act text not null,
  at timestamptz not null default now(),
  primary key (code, vid, sec, act)
);
create index if not exists lm_ref_hits_code on public.lm_ref_hits (code, at);
alter table public.lm_refs enable row level security;
alter table public.lm_ref_hits enable row level security;
revoke all on public.lm_refs, public.lm_ref_hits from anon, authenticated;

-- My code (made once, then always the same).
create or replace function public.lm_ref_code(p_uid uuid, p_token text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare c text; abc text := 'abcdefghjkmnpqrstuvwxyz23456789'; i int;
begin
  if not _lm_ok(p_uid, p_token) then raise exception 'auth'; end if;
  select code into c from lm_refs where uid = p_uid;
  if c is not null then return c; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(abc, 1 + (get_byte(gen_random_bytes(1), 0) % length(abc)), 1); end loop;
    begin
      insert into lm_refs(code, uid) values (c, p_uid);
      return c;
    exception when unique_violation then
      select code into c from lm_refs where uid = p_uid;
      if c is not null then return c; end if;
    end;
  end loop;
end $$;

-- The first name behind a code, for «Тебе это прислал …» and the link preview.
create or replace function public.lm_ref_name(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select split_part(trim(u.name), ' ', 1) from lm_refs r join users u on u.uid = r.uid
  where r.code = lower(trim(p_code)) and length(trim(p_code)) between 4 and 10;
$$;

-- A friend's device: opened a service by the link, started on their own, or joined a circle by it. Once each.
create or replace function public.lm_ref_hit(p_code text, p_vid text, p_sec text, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_act not in ('open', 'start', 'circle') or p_vid !~ '^[A-Za-z0-9_-]{8,64}$' or p_sec !~ '^[a-z0-9_-]{2,24}$' then return false; end if;
  if not exists (select 1 from lm_refs where code = lower(trim(p_code))) then return false; end if;
  -- a device counts for at most 30 hits a day across all codes (robots, reloads)
  if (select count(*) from lm_ref_hits where vid = p_vid and at > now() - interval '1 day') >= 30 then return false; end if;
  insert into lm_ref_hits(code, vid, sec, act) values (lower(trim(p_code)), p_vid, p_sec, p_act) on conflict do nothing;
  return true;
end $$;

-- My numbers for the last p_days days: people (devices) per act, opens per service, and opens since p_since.
create or replace function public.lm_ref_stats(p_uid uuid, p_token text, p_days int, p_since timestamptz) returns json
language plpgsql stable security definer set search_path = public as $$
declare c text; d0 timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select code into c from lm_refs where uid = p_uid;
  if c is null then return json_build_object('open', 0, 'start', 0, 'circle', 0, 'by', '[]'::json, 'new', 0, 'newsec', null); end if;
  return json_build_object(
    'open', (select count(distinct vid) from lm_ref_hits where code = c and act = 'open' and at >= d0),
    'start', (select count(distinct vid) from lm_ref_hits where code = c and act = 'start' and at >= d0),
    'circle', (select count(distinct vid) from lm_ref_hits where code = c and act = 'circle' and at >= d0),
    'by', coalesce((select json_agg(json_build_object('sec', sec, 'n', n) order by n desc) from (
      select sec, count(distinct vid) n from lm_ref_hits where code = c and act = 'open' and at >= d0 group by sec) x), '[]'::json),
    'new', (select count(distinct vid) from lm_ref_hits where code = c and act = 'open' and at > coalesce(p_since, now())),
    'newsec', (select sec from lm_ref_hits where code = c and act = 'open' and at > coalesce(p_since, now()) group by sec order by count(*) desc limit 1)
  );
end $$;

revoke all on function public.lm_ref_code(uuid,text), public.lm_ref_name(text), public.lm_ref_hit(text,text,text,text), public.lm_ref_stats(uuid,text,int,timestamptz) from public;
grant execute on function public.lm_ref_code(uuid,text), public.lm_ref_name(text), public.lm_ref_hit(text,text,text,text), public.lm_ref_stats(uuid,text,int,timestamptz) to anon, authenticated;

-- 05.12 fix: the name behind a code is the one the person typed in «Профиль» (sent by the app),
-- not the Google or e-mail account name. Safe to run again.
alter table public.lm_refs add column if not exists name text;
create or replace function public.lm_ref_setname(p_uid uuid, p_token text, p_name text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then raise exception 'auth'; end if;
  update lm_refs set name = nullif(left(split_part(trim(coalesce(p_name, '')), ' ', 1), 30), '') where uid = p_uid;
  return found;
end $$;
create or replace function public.lm_ref_name(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(r.name, ''), split_part(trim(u.name), ' ', 1)) from lm_refs r join users u on u.uid = r.uid
  where r.code = lower(trim(p_code)) and length(trim(p_code)) between 4 and 10;
$$;
revoke all on function public.lm_ref_setname(uuid,text,text) from public;
grant execute on function public.lm_ref_setname(uuid,text,text) to anon, authenticated;
