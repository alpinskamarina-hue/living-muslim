-- Living Muslim: «Поделиться анкетой никаха» (макет утверждён 05.12.2026).
-- One link per profile: living-muslim.app/nikah/a/<code>. Without signing in it shows a short card without name, photo
-- (unless the person chose «Видно») or contact. «Интересна/Интересен» by the link needs signing in and one's own
-- profile. The owner sees how many opened the link, filled a profile after it and sent interest; the link can be closed.
-- Run once after nikah-open.sql. Safe to run again.

create table if not exists public.nikah_share (
  code text primary key,
  owner uuid not null references public.nikah_profiles(uid) on delete cascade,
  created timestamptz not null default now(),
  closed boolean not null default false,
  opens int not null default 0,
  likes int not null default 0
);
create index if not exists nikah_share_owner on public.nikah_share (owner) where not closed;
create table if not exists public.nikah_share_joins (
  code text not null references public.nikah_share(code) on delete cascade,
  uid uuid not null references public.users(uid) on delete cascade,
  created timestamptz not null default now(),
  primary key (code, uid)
);
alter table public.nikah_share enable row level security;
alter table public.nikah_share_joins enable row level security;
revoke all on public.nikah_share, public.nikah_share_joins from anon, authenticated;

-- Shown to others at all? (active; a sister with a confirmed wali or deciding herself)
create or replace function public._lm_nk_shown(p nikah_profiles) returns boolean
language sql stable as $$ select p.active and (p.gender = 'm' or p.wali_ok or p.self_wali); $$;

-- My link (the open one, or a new one).
create or replace function public.lm_nikah_share_link(p_uid uuid, p_token text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare c text;
begin
  if not _lm_ok(p_uid, p_token) then return ''; end if;
  if not exists (select 1 from nikah_profiles where uid = p_uid) then return ''; end if;
  select code into c from nikah_share where owner = p_uid and not closed order by created desc limit 1;
  if c is not null then return c; end if;
  if (select count(*) from nikah_share where owner = p_uid and created > now() - interval '1 day') >= 5 then return ''; end if;
  loop
    c := lower(substr(translate(encode(gen_random_bytes(9), 'base64'), '+/=lIO0', ''), 1, 8));
    exit when length(c) = 8 and not exists (select 1 from nikah_share where code = c);
  end loop;
  insert into nikah_share (code, owner) values (c, p_uid);
  return c;
end $$;

create or replace function public.lm_nikah_share_close(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update nikah_share set closed = true where owner = p_uid and not closed;
  return true;
end $$;

-- Numbers of my open link (null when there is none).
create or replace function public.lm_nikah_share_stats(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('code', s.code, 'opens', s.opens, 'likes', s.likes,
      'joins', (select count(*) from nikah_share_joins j where j.code = s.code))
    from nikah_share s where s.owner = p_uid and not s.closed order by s.created desc limit 1);
end $$;

-- The card by the link, for anyone: no name, no contact, the photo only if «Видно». p_count: a person opened it (not a preview bot).
create or replace function public.lm_nikah_share_peek(p_code text, p_count boolean default false) returns json
language plpgsql volatile security definer set search_path = public as $$
declare s nikah_share; p nikah_profiles;
begin
  select * into s from nikah_share where code = lower(left(coalesce(p_code, ''), 12));
  if s.code is null then return json_build_object('state', 'none'); end if;
  select * into p from nikah_profiles where uid = s.owner;
  if s.closed or p.uid is null or not _lm_nk_shown(p) then return json_build_object('state', 'closed'); end if;
  if p_count then update nikah_share set opens = opens + 1 where code = s.code; end if;
  return json_build_object('state', 'ok', 'uid', p.uid, 'gender', p.gender,
    'data', (select coalesce(jsonb_object_agg(k, p.data->k), '{}'::jsonb) from unnest(array['age', 'country', 'city', 'prayer', 'madhab', 'marital', 'have', 'quran', 'dress', 'edu', 'work', 'move', 'traits', 'kids', 'wPoly', 'langs']) k where p.data ? k),
    'about', p.about, 'wali', p.gender = 'f' and not p.self_wali, 'pic', case when p.photo = 'open' then p.pic else null end);
end $$;

-- «Интересна» by the link: I must have my own profile, of the other gender.
create or replace function public.lm_nikah_share_like(p_uid uuid, p_token text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare s nikah_share; me nikah_profiles; t nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into s from nikah_share where code = lower(left(coalesce(p_code, ''), 12));
  select * into t from nikah_profiles where uid = s.owner;
  if s.code is null or s.closed or t.uid is null or not _lm_nk_shown(t) then return 'closed'; end if;
  select * into me from nikah_profiles where uid = p_uid;
  if me.uid is null or coalesce(me.data->>'age', '') = '' then return 'profile'; end if;
  if me.gender = t.gender or me.uid = t.uid or _lm_blocked(p_uid, t.uid) then return 'closed'; end if;
  if exists (select 1 from nikah_hidden h where h.viewer = t.uid and h.target = p_uid) then return 'closed'; end if;
  if (coalesce(me.data->>'wPoly', '') = 'second' and coalesce(t.data->>'wPoly', '') = 'no')
    or (coalesce(t.data->>'wPoly', '') = 'second' and coalesce(me.data->>'wPoly', '') = 'no') then return 'poly'; end if;
  if (select count(*) from nikah_likes where from_uid = p_uid and created > now() - interval '1 day') >= 10 then return 'limit'; end if;
  insert into nikah_likes (from_uid, to_uid) values (p_uid, t.uid) on conflict (from_uid, to_uid) do nothing;
  if found then update nikah_share set likes = likes + 1 where code = s.code; end if;
  return 'ok';
end $$;

-- Someone filled a profile after opening the link (counted once per person).
create or replace function public.lm_nikah_share_join(p_uid uuid, p_token text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if not exists (select 1 from nikah_profiles where uid = p_uid) then return false; end if;
  insert into nikah_share_joins (code, uid) select s.code, p_uid from nikah_share s where s.code = lower(left(coalesce(p_code, ''), 12)) and s.owner <> p_uid
    on conflict do nothing;
  return found;
end $$;

revoke all on function public.lm_nikah_share_link(uuid, text), public.lm_nikah_share_close(uuid, text), public.lm_nikah_share_stats(uuid, text),
  public.lm_nikah_share_peek(text, boolean), public.lm_nikah_share_like(uuid, text, text), public.lm_nikah_share_join(uuid, text, text) from public;
grant execute on function public.lm_nikah_share_link(uuid, text), public.lm_nikah_share_close(uuid, text), public.lm_nikah_share_stats(uuid, text),
  public.lm_nikah_share_peek(text, boolean), public.lm_nikah_share_like(uuid, text, text), public.lm_nikah_share_join(uuid, text, text) to anon, authenticated;

select count(*) as links from public.nikah_share;
