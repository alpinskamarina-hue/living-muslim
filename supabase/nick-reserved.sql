-- Living Muslim: nicks that belong to the project (27.12.2026, asked by Ильгиз). Nobody can take them; to the app they look taken.
-- Run once in Supabase SQL Editor after nicks.sql. Safe to run again. Whoever holds such a nick already keeps it;
-- the last query lists them.
-- To give one to an official account: update lm_nick_reserved set for_uid = '<uid>' where nick = 'support';

create table if not exists public.lm_nick_reserved (
  nick text primary key,           -- folded by _lm_nick_fold: no dots or underscores, look-alike characters made equal
  kind text not null,              -- brand: anywhere inside a nick; word: also with digits after it; name: the exact name
  shown text not null,             -- as people write it
  for_uid uuid references public.users(uid) on delete set null
);
alter table public.lm_nick_reserved enable row level security;
revoke all on public.lm_nick_reserved from public, anon, authenticated;

-- l, 1 and i look alike, so do 0 and o, 3 and e, 4 and a, 5 and s, 7 and t: «adm1n», «l1ving.mus1im» are caught too.
create or replace function public._lm_nick_fold(p text) returns text
language sql immutable as $$
  select translate(regexp_replace(lower(coalesce(p, '')), '[._]', '', 'g'), 'l103457', 'iioeast');
$$;
revoke all on function public._lm_nick_fold(text) from public, anon, authenticated;

insert into public.lm_nick_reserved(nick, kind, shown)
select distinct on (public._lm_nick_fold(w)) public._lm_nick_fold(w), k, w from (
  select 'brand' k, unnest(string_to_array('livingmuslim livingmuslem livemuslim', ' ')) w
  union all
  select 'word', unnest(string_to_array(
    'admin admins administrator administration administrator_lm admin_lm lm_admin moderator moderators mod moder root system sysadmin owner founder ceo director '
    || 'support supports support_lm lm_support help helpdesk helpme service services official officials team staff security verify verified '
    || 'info contact hello mail email noreply no_reply news press media blog bot robot assistant pomoshnik pomosh podderzhka podderjka administraciya administratsiya admin_ru moderaciya '
    || 'pay payment payments billing bank donate donation premium pro ultra shop store refund login password account '
    || 'app api web lm lmapp lm_app lm_news lm_bot lm_team lm_official shtab '
    || 'nikah halal haram umrah umra hajj hadj quran koran zakat zakyat sadaqa sadaka ramadan azan adhan sira safar dua namaz salah hutba khutba '
    || 'allah rasul rasulullah prophet', ' '))
  union all
  select 'name', unnest(string_to_array(
    'khadija khadijah hadija hadidzha maryam mariam yusuf hakim khakim katiba maryam_katiba amin khabar habar bashir safir kutubi muallim rashid muhtasib mukhtasib khazin hazin', ' '))
) x order by public._lm_nick_fold(w), k
on conflict (nick) do update set kind = excluded.kind, shown = excluded.shown;

-- p_uid: who asks (null: nobody yet). An official account may take the nick kept for it.
create or replace function public._lm_nick_kept(p_nick text, p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with n as (select _lm_nick_fold(p_nick) f, _lm_nick_fold(regexp_replace(lower(p_nick), '[0-9._]+$', '')) w)
  select exists (select 1 from lm_nick_reserved r, n where r.for_uid is distinct from coalesce(p_uid, '00000000-0000-0000-0000-000000000000'::uuid) and (
    r.nick = n.f
    or (r.kind = 'brand' and position(r.nick in n.f) > 0)
    or (r.kind = 'word' and r.nick = n.w)
    -- «yusuf_lm», «khadija.bot», «lm_rashid» would pass for our assistants
    or (r.kind = 'name' and n.f in (select _lm_nick_fold(r.nick || t) from unnest(array['lm','ai','bot','help','support','admin','official']) t
                                    union all select _lm_nick_fold(t || r.nick) from unnest(array['lm','ai','bot','admin','official']) t))));
$$;
revoke all on function public._lm_nick_kept(text, uuid) from public, anon, authenticated;

create or replace function public._lm_nick_ok(p text) returns boolean
language sql immutable as $$
  select p ~ '^[a-z0-9_.]{3,20}$' and p !~ '^[._]|[._]$';
$$;

create or replace function public.lm_nick_free(p_uid uuid, p_nick text) returns text
language plpgsql stable security definer set search_path = public as $$
declare n text := lower(trim(coalesce(p_nick,'')));
begin
  if not _lm_nick_ok(n) then return 'bad'; end if;
  if exists (select 1 from users where lower(nick) = n and uid = p_uid) then return 'ok'; end if;
  if _lm_nick_kept(n, p_uid) or exists (select 1 from users where lower(nick) = n) then return 'taken'; end if;
  return 'ok';
end $$;

-- As in nicks.sql, plus the kept nicks.
create or replace function public.lm_profile_set(p_uid uuid, p_token text, p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare n text;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if p ? 'nick' then
    n := nullif(lower(trim(coalesce(p->>'nick',''))), '');
    if n is not null then
      if not _lm_nick_ok(n) then return 'nick_bad'; end if;
      -- a nick kept for the project looks taken; whoever holds it already may save the profile with it
      if exists (select 1 from users where lower(nick) = n and uid <> p_uid)
         or (_lm_nick_kept(n, p_uid) and not exists (select 1 from users where uid = p_uid and lower(nick) = n)) then return 'nick_taken'; end if;
    end if;
    update users set nick = n where uid = p_uid;
  end if;
  if p ? 'photo' and length(coalesce(p->>'photo','')) > 120000 then return 'photo_big'; end if;
  if p ? 'photo' and coalesce(p->>'photo','') <> '' and p->>'photo' !~ '^data:image/(jpeg|png|webp);base64,' then return 'photo_bad'; end if;
  update users set
    name = case when p ? 'name' then left(trim(coalesce(p->>'name','')), 40) else name end,
    bio = case when p ? 'bio' then left(trim(coalesce(p->>'bio','')), 80) else bio end,
    avatar = case when p ? 'avatar' and jsonb_typeof(p->'avatar') = 'object' and length((p->'avatar')::text) < 200 then p->'avatar' else avatar end,
    photo = case when p ? 'photo' then coalesce(p->>'photo','') else photo end,
    findable = case when p ? 'findable' then coalesce((p->>'findable')::boolean, findable) else findable end,
    invite_from = case when p->>'invite_from' in ('all','circles','none') then p->>'invite_from' else invite_from end,
    gender = case when p->>'gender' in ('m','f','') then p->>'gender' else gender end,
    sisters_only = case when p ? 'sisters_only' then coalesce((p->>'sisters_only')::boolean, sisters_only) else sisters_only end,
    show_photo = case when p ? 'show_photo' then coalesce((p->>'show_photo')::boolean, show_photo) else show_photo end
  where uid = p_uid;
  return 'ok';
end $$;

-- Who holds a kept nick already (they keep it).
select u.nick, u.name, u.uid from public.users u where u.nick is not null and public._lm_nick_kept(u.nick, u.uid) order by 1;
