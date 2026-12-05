-- QR-плакаты для мечетей (05.12.2026, step 5 of the services' growth, mockup approved, /mnt/project-files/services-qr/).
-- Anyone makes a poster for a mosque; the QR leads to living-muslim.app/m/<code>: that mosque's prayer times.
-- One code per mosque (Google place or OSM id), shared by everyone who prints it. Counted: devices that opened,
-- added to calendar, made it their mosque. Never who. Run once in Supabase → SQL Editor. Safe to run again.
-- Needs schema.sql (users, _lm_ok) and admin.sql (_lm_is_admin).
create table if not exists public.lm_posters (
  code text primary key,
  place text not null unique,
  name text not null,
  addr text,
  lat double precision not null,
  lng double precision not null,
  tz text,
  created timestamptz not null default now()
);
create table if not exists public.lm_poster_makers (
  code text not null references public.lm_posters(code) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  kinds text[] not null default '{}',
  at timestamptz not null default now(),
  primary key (code, uid)
);
create table if not exists public.lm_poster_hits (
  code text not null references public.lm_posters(code) on delete cascade,
  vid text not null,
  kind text not null,
  act text not null,
  at timestamptz not null default now(),
  primary key (code, vid, kind, act)
);
create index if not exists lm_poster_hits_code on public.lm_poster_hits (code, at);
create index if not exists lm_poster_hits_vid on public.lm_poster_hits (vid, at);
alter table public.lm_posters enable row level security;
alter table public.lm_poster_makers enable row level security;
alter table public.lm_poster_hits enable row level security;
revoke all on public.lm_posters, public.lm_poster_makers, public.lm_poster_hits from anon, authenticated;

-- The code of a mosque (made once). p_slug is a latin hint from the name ("rahma"); taken → "rahma-2", …
-- Without sign-in too; signed in, the poster is listed under «Твои плакаты».
create or replace function public.lm_poster_make(p_place text, p_name text, p_addr text, p_lat double precision, p_lng double precision,
  p_tz text, p_slug text, p_kind text, p_uid uuid, p_token text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare c text; base text; i int := 1;
begin
  if p_place is null or length(p_place) not between 3 and 300 or length(trim(coalesce(p_name, ''))) not between 2 and 120
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'bad'; end if;
  select code into c from lm_posters where place = p_place;
  if c is null then
    -- at most 300 new mosques an hour in all (robots)
    if (select count(*) from lm_posters where created > now() - interval '1 hour') >= 300 then raise exception 'busy'; end if;
    base := lower(coalesce(p_slug, ''));
    if base !~ '^[a-z0-9-]{3,24}$' then base := 'masjid'; end if;
    c := base;
    loop
      begin
        insert into lm_posters(code, place, name, addr, lat, lng, tz) values (c, p_place, left(trim(p_name), 120), left(p_addr, 200), p_lat, p_lng, left(p_tz, 40));
        exit;
      exception when unique_violation then
        select code into c from lm_posters where place = p_place;
        if c is not null then exit; end if;
        i := i + 1; c := base || '-' || i;
      end;
    end loop;
  end if;
  if p_uid is not null and _lm_ok(p_uid, p_token) then
    insert into lm_poster_makers(code, uid, kinds) values (c, p_uid, array[coalesce(p_kind, 'prayer')])
    on conflict (code, uid) do update set kinds = (select array_agg(distinct k) from unnest(lm_poster_makers.kinds || excluded.kinds) k);
  end if;
  return c;
end $$;

-- The mosque behind a code, for the page and the poster.
create or replace function public.lm_poster_get(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('code', code, 'place', place, 'name', name, 'addr', addr, 'lat', lat, 'lng', lng, 'tz', tz)
  from lm_posters where code = lower(trim(p_code));
$$;

-- A device opened the poster's page, added it to calendar, or made the mosque its own. Once each.
create or replace function public.lm_poster_hit(p_code text, p_vid text, p_kind text, p_act text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_kind not in ('prayer', 'ramadan', 'khutba') or p_act not in ('open', 'cal', 'mine') or p_vid !~ '^[A-Za-z0-9_-]{8,64}$' then return false; end if;
  if not exists (select 1 from lm_posters where code = lower(trim(p_code))) then return false; end if;
  if (select count(*) from lm_poster_hits where vid = p_vid and at > now() - interval '1 day') >= 30 then return false; end if;
  insert into lm_poster_hits(code, vid, kind, act) values (lower(trim(p_code)), p_vid, p_kind, p_act) on conflict do nothing;
  return true;
end $$;

-- «Твои плакаты»: the mosques I made posters for, with the last p_days days' numbers.
create or replace function public.lm_poster_mine(p_uid uuid, p_token text, p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return coalesce((select json_agg(json_build_object('code', p.code, 'name', p.name, 'kinds', m.kinds,
      'open', (select count(distinct vid) from lm_poster_hits h where h.code = p.code and act = 'open' and at >= d0),
      'cal', (select count(distinct vid) from lm_poster_hits h where h.code = p.code and act = 'cal' and at >= d0),
      'mine', (select count(distinct vid) from lm_poster_hits h where h.code = p.code and act = 'mine' and at >= d0),
      'khutba', (select count(distinct vid) from lm_poster_hits h where h.code = p.code and kind = 'khutba' and act = 'open' and at >= d0)
    ) order by m.at desc)
    from lm_poster_makers m join lm_posters p on p.code = m.code where m.uid = p_uid), '[]'::json);
end $$;

-- «Для владельца»: all mosques with a poster.
create or replace function public.lm_admin_posters(p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  if not _lm_is_admin() then return null; end if;
  return json_build_object(
    'mosques', (select count(*) from lm_posters),
    'open', (select count(distinct (code, vid)) from lm_poster_hits where act = 'open' and at >= d0),
    'top', coalesce((select json_agg(x) from (
      select p.code, p.name, p.addr, count(distinct h.vid) filter (where h.act = 'open') as opens,
             count(distinct h.vid) filter (where h.act = 'cal') as cals, count(distinct h.vid) filter (where h.act = 'mine') as mines
      from lm_posters p left join lm_poster_hits h on h.code = p.code and h.at >= d0
      group by p.code, p.name, p.addr order by 4 desc, p.created desc limit 20) x), '[]'::json)
  );
end $$;

revoke all on function public.lm_poster_make(text,text,text,double precision,double precision,text,text,text,uuid,text),
  public.lm_poster_get(text), public.lm_poster_hit(text,text,text,text), public.lm_poster_mine(uuid,text,int), public.lm_admin_posters(int) from public;
grant execute on function public.lm_poster_make(text,text,text,double precision,double precision,text,text,text,uuid,text),
  public.lm_poster_get(text), public.lm_poster_hit(text,text,text,text), public.lm_poster_mine(uuid,text,int) to anon, authenticated;
grant execute on function public.lm_admin_posters(int) to authenticated;
