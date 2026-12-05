-- Living Muslim: имя в анкете никаха по желанию (Nasim 05.12.2026). Without it the profile stays «Сестра, 31».
-- data.name is kept like the other fields (trimmed, up to 80 letters; the app limits it to 30) and is shown wherever the profile is shown,
-- also by the share link. Run once after nikah-share.sql. Safe to run again.

create or replace function public._lm_nk_data(p jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, left(trim(p->>k), case when k = 'name' then 30 else 80 end)) filter (where p ? k and coalesce(p->>k, '') <> ''), '{}'::jsonb)
  from unnest(array['name', 'age', 'country', 'city', 'prayer', 'madhab', 'kids', 'move', 'work',
    'height', 'marital', 'have', 'origin', 'langs', 'quran', 'dress', 'edu', 'traits',
    'wAgeFrom', 'wAgeTo', 'wDist', 'wValues', 'wKids', 'wWork', 'wPoly', 'wChild']) k;
$$;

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
    'data', (select coalesce(jsonb_object_agg(k, p.data->k), '{}'::jsonb) from unnest(array['name', 'age', 'country', 'city', 'prayer', 'madhab', 'marital', 'have', 'quran', 'dress', 'edu', 'work', 'move', 'traits', 'kids', 'wPoly', 'langs']) k where p.data ? k),
    'about', p.about, 'wali', p.gender = 'f' and not p.self_wali, 'pic', case when p.photo = 'open' then p.pic else null end);
end $$;


select public._lm_nk_data('{"name":"  Аиша ","age":"26","x":"y"}'::jsonb) as check_data;
