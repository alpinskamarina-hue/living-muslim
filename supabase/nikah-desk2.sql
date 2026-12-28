-- «Никах: Карина работает с Мухтасибом, Ильгиз наблюдает» (26.12.2026, макет /mnt/project-files/karina-hq/nikah/mockup.png утверждён).
-- 1) the list of profiles and an open profile for the owner and for a person with the right «nikahdesk»; every opening is journaled;
-- 2) profiles that are stuck, ready reminders, the cases of the morning;
-- 3) pairs: Мухтасиб finds them and tells the sister (and her wali) through her own assistant; the brother learns only when
--    she pressed «Интересен» (the usual lm_nikah_like). The team does not propose pairs (Ильгиз 26.12);
-- 4) questions of people; the report and «кто решает» for the owner.
-- Never given to the team: the name, the nick, the contact, the wali's name, the messages of the rooms.
-- Paste into Supabase → SQL Editor and press Run, after karina-hq.sql. Safe to run again. RUN IT AGAIN after karina-hq.sql.

-- ===== tables =====

-- The number of a profile («П-12»): the team never sees the uid.
create table if not exists public.nk_nums (
  no bigserial primary key,
  uid uuid not null unique references public.nikah_profiles(uid) on delete cascade
);
insert into public.nk_nums(uid) select p.uid from public.nikah_profiles p order by p.created on conflict (uid) do nothing;
create or replace function public._lm_nk_num() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into nk_nums(uid) values (new.uid) on conflict (uid) do nothing; return null; end $$;
revoke all on function public._lm_nk_num() from public, anon, authenticated;
drop trigger if exists nk_num on public.nikah_profiles;
create trigger nk_num after insert on public.nikah_profiles for each row execute function public._lm_nk_num();

-- team_ok: not used since 26.12.2026 (the team does not read profiles at all, _lm_nk_lock).
-- pair_off: «не подсказывать подходящих».
create table if not exists public.nk_prefs (
  uid uuid primary key references public.users(uid) on delete cascade,
  team_ok timestamptz,
  pair_off boolean not null default false
);
-- Марьям told the team about this profile.
alter table public.nk_nums add column if not exists told timestamptz;

-- Reminders that were sent.
create table if not exists public.nk_helps (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  kind text not null,
  by text not null default 'muhtasib',      -- the e-mail of the person of the team, or Мухтасиб himself
  created timestamptz not null default now()
);
create index if not exists nk_helps_uid on public.nk_helps (uid, kind, created desc);

-- Pairs Мухтасиб found. told: the sister was told; no: not for her; liked: she pressed «Интересен»; yes / away: his answer;
-- him: he was first to press «Интересна»; old: no answer for 10 days.
create table if not exists public.nk_pairs (
  id bigserial primary key,
  f_uid uuid not null references public.users(uid) on delete cascade,
  m_uid uuid not null references public.users(uid) on delete cascade,
  fm jsonb not null,                        -- {n, of, hits}: his profile by her wishes
  mf jsonb not null,                        -- her profile by his wishes
  st text not null default 'told' check (st in ('told', 'no', 'liked', 'yes', 'away', 'him', 'old')),
  opened timestamptz,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  unique (f_uid, m_uid)
);
create index if not exists nk_pairs_m on public.nk_pairs (m_uid, st);

-- Questions people ask from Никах.
create table if not exists public.nk_quests (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  lang text not null default 'ru',
  kind text not null default '' check (kind in ('', 'app', 'fiqh', 'owner')),   -- '' = Мухтасиб has not read it yet
  draft text not null default '',
  note text not null default '',
  st text not null default 'wait' check (st in ('wait', 'done', 'skip')),
  ans text not null default '',
  ans_by text not null default '',
  ans_at timestamptz,
  seen timestamptz,
  created timestamptz not null default now()
);
create index if not exists nk_quests_uid on public.nk_quests (uid, id desc);
create index if not exists nk_quests_st on public.nk_quests (st, id);

alter table public.nk_nums enable row level security;
alter table public.nk_prefs enable row level security;
alter table public.nk_helps enable row level security;
alter table public.nk_pairs enable row level security;
alter table public.nk_quests enable row level security;
revoke all on public.nk_nums, public.nk_prefs, public.nk_helps, public.nk_pairs, public.nk_quests from public, anon, authenticated;
revoke all on sequence public.nk_nums_no_seq, public.nk_helps_id_seq, public.nk_pairs_id_seq, public.nk_quests_id_seq from public, anon, authenticated;

-- ===== who decides what =====
-- cfg.nk_who = {clean, contact, doubt, remind, quest, fiqh, pair}: self (Мухтасиб), desk (the person of the team), me (the owner), off.

create or replace function public._lm_nk_who(p_k text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select cfg->'nk_who'->>p_k from mh_cfg where id = 1),
    case when p_k in ('clean', 'contact') and (select cfg->>'nk_mode' = 'ask' or cfg#>>'{auto,nikah}' = 'false' from mh_cfg where id = 1) then 'me'
      when p_k in ('clean', 'contact', 'pair') then 'self' when p_k = 'fiqh' then 'me' else 'desk' end);
$$;
-- May the signed-in person do it: the owner always, a person of the team when it is not «Ко мне».
create or replace function public._lm_nk_may(p_k text) returns boolean language sql stable security definer set search_path = public as $$
  select _lm_is_admin() or (_lm_sec('nikahdesk') and _lm_nk_who(p_k) <> 'me');
$$;
-- Is there a person of the team who works with Никах now.
create or replace function public._lm_nk_deskon() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from lm_team t where t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do');
$$;
-- The same as in karina-hq.sql, plus the cases the owner keeps for himself (ctx.who = 'me').
create or replace function public._lm_nk_own(i mh_items) returns boolean language sql immutable as $$
  select i.sev = 'urgent' or i.label in ('fake', 'child', 'danger', 'scam', 'sexual') or i.propose in ('fake', 'ban', 'ban_del', 'del', 'mute7') or coalesce(i.ctx->>'who', '') = 'me';
$$;

-- ===== the state of a profile =====

create or replace function public._lm_nk_days(t timestamptz) returns int language sql stable as $$ select greatest(0, floor(extract(epoch from now() - t) / 86400))::int; $$;
create or replace function public._lm_nk_ru(n int, a text, b text, c text) returns text language sql immutable as $$
  select n || ' ' || case when n % 10 = 1 and n % 100 <> 11 then a when n % 10 between 2 and 4 and n % 100 not between 12 and 14 then b else c end;
$$;

-- st: own | doubt | fake | fix | done | off | new | wali | place | circles | room | shown. k: why it is stuck (null = not stuck).
create or replace function public._lm_nk_state(p nikah_profiles) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i mh_items; r nikah_rooms; st text; ln text; k text; d int; n int; m int; t timestamptz;
begin
  select * into i from mh_items where src = 'nikah' and who = p.uid order by id desc limit 1;
  if i.status = 'wait' and _lm_nk_own(i) then st := 'own'; ln := 'решает Ильгиз';
  elsif i.status = 'wait' and split_part(i.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2) then st := 'doubt'; ln := 'Мухтасиб сомневается, нужно решение';
  elsif i.decision = 'fake' and not p.mh_ok then st := 'fake'; ln := 'не показываем: похоже на фейк';
  elsif p.mh_hold then
    if split_part(i.ref, ':', 2) is distinct from split_part(_lm_nk_ver(p), ':', 2) then st := 'new'; ln := 'исправлена, Мухтасиб читает снова';
    else
      d := _lm_nk_days(coalesce(i.decided, i.created)); st := 'fix';
      ln := 'на правке ' || case when d = 0 then 'с сегодняшнего дня' else _lm_nk_ru(d, 'день', 'дня', 'дней') end || case i.label when 'contact' then ': контакты в тексте' when 'photo' then ': фото' else '' end;
      if d >= 3 then k := 'fix'; end if;
    end if;
  elsif not p.active then
    if exists (select 1 from nikah_rooms x where x.status = 'done' and (x.m_uid = p.uid or x.f_uid = p.uid)) then st := 'done'; ln := 'заключён никах';
    else st := 'off'; ln := case when p.gender = 'f' then 'скрыла анкету сама' else 'скрыл анкету сам' end; end if;
  elsif not p.mh_ok then st := 'new'; ln := 'Мухтасиб читает, обычно несколько минут';
  elsif p.gender = 'f' and not p.wali_ok and not p.self_wali then
    d := _lm_nk_days(coalesce(p.mh_ok_at, p.updated)); st := 'wali';
    ln := case when p.wali is null then 'вали не выбран ' else 'ждёт вали ' end || case when d = 0 then 'с сегодняшнего дня' else _lm_nk_ru(d, 'день', 'дня', 'дней') end || ', поэтому её никто не видит';
    if d >= 3 then k := case when p.wali is null then 'nowali' else 'wali' end; end if;
  elsif not p.open then st := 'circles'; ln := case when p.gender = 'f' then 'показана только своим кругам: так выбрала она' else 'показана только своим кругам: так выбрал он' end;
  elsif p.lat is null or p.lng is null then
    d := _lm_nk_days(coalesce(p.mh_ok_at, p.updated)); st := 'place'; ln := 'не выбран город, поэтому рядом её не видят';
    if d >= 1 then k := 'place'; end if;
  else
    select * into r from nikah_rooms x where x.status = 'open' and (x.m_uid = p.uid or x.f_uid = p.uid) order by x.last_at limit 1;
    select count(*), min(created) into n, t from nikah_likes l where l.to_uid = p.uid and l.status = 'new' and not _lm_blocked(l.to_uid, l.from_uid);
    if r.id is not null then
      d := _lm_nk_days(r.last_at); st := 'room';
      ln := 'знакомится: ' || case r.stage when 'talk' then 'вопросы' when 'meet' then 'встреча семей' when 'istikhara' then 'истихара' else 'никах' end
        || case when d >= 2 then ', тихо ' || _lm_nk_ru(d, 'день', 'дня', 'дней') else '' end;
      if d >= 5 then k := 'room'; end if;
    else
      d := _lm_nk_days(coalesce(p.mh_ok_at, p.updated)); st := 'shown';
      select count(*) into m from nikah_likes l where l.from_uid = p.uid;
      ln := 'показана ' || case when d = 0 then 'с сегодняшнего дня' else _lm_nk_ru(d, 'день', 'дня', 'дней') end
        || case when n > 0 then ' · ' || _lm_nk_ru(n, 'интерес', 'интереса', 'интересов') || ' без ответа'
          when m = 0 and d >= 7 then ' · ' || case when p.gender = 'f' then 'сама никому не нажала «Интересен»' else 'сам никому не нажал «Интересна»' end else '' end;
      if n > 0 and t < now() - interval '3 days' then k := 'answer'; d := _lm_nk_days(t); end if;
    end if;
  end if;
  return jsonb_build_object('st', st, 'line', ln, 'days', d, 'k', k,
    -- a reminder: once in 3 days, at most two for the same thing in a month
    'due', k is not null and not exists (select 1 from nk_helps h where h.uid = p.uid and h.kind = k and h.created > now() - interval '3 days')
      and (select count(*) from nk_helps h where h.uid = p.uid and h.kind = k and h.created > now() - interval '30 days') < 2,
    'last', (select max(h.created) from nk_helps h where h.uid = p.uid));
end $$;

-- The ready reminder.
create or replace function public._lm_nk_text(p nikah_profiles, p_k text, p_en boolean) returns text
language sql stable security definer set search_path = public as $$
  select case when p_en then 'Assalamu alaikum! ' else 'Ассаляму алейкум! ' end || case p_k
    when 'wali' then case when p_en then 'Your profile is checked, only your wali''s confirmation is left. Send him the link again: Nikah, «My nikah», «Wali». If you decide yourself, you can choose that in the profile.'
      else 'Твоя анкета проверена, осталось подтверждение вали. Отправь ему ссылку ещё раз: Никах, «Мой никах», «Вали». Если решаешь сама, это можно выбрать в анкете.' end
    when 'nowali' then case when p_en then 'Your profile is checked, but nobody sees it yet: no wali is chosen. Invite him with a link, or choose «I decide myself» in the last step of the profile.'
      else 'Твоя анкета проверена, но её пока не видят: не выбран вали. Позови его по ссылке или выбери «Решаю сама» в последнем шаге анкеты.' end
    when 'fix' then case when p_en then 'One small change is left in your profile. ' else 'В анкете осталось поправить совсем немного. ' end
      || coalesce((select case when p_en then coalesce(nullif(i.ctx->>'fix_en', ''), i.fix) else i.fix end from mh_items i where i.src = 'nikah' and i.who = p.uid and i.fix <> '' order by i.id desc limit 1), '')
      || case when p_en then ' Then press «Save», and we will check it again.' else ' Потом нажми «Сохранить», и мы проверим её снова.' end
    when 'place' then case when p_en then 'Your profile is checked, but people nearby do not see it: no city is chosen. Choose the city in «Prayer times», then open the profile and press «Save».'
      else 'Твоя анкета проверена, но рядом её не видят: не выбран город. Выбери город в «Время намаза», потом открой анкету и нажми «Сохранить».' end
    when 'answer' then case when p_en then 'Someone is interested in your profile and waits for an answer. Open Nikah: you can answer «yes» or «respectfully, no». It does not bind you to anything.'
      else 'Твоей анкетой заинтересовались и ждут ответа. Загляни в Никах: можно ответить «да» или «с уважением, нет». Это ни к чему не обязывает.' end
    when 'room' then case when p_en then 'It has been quiet in your room for several days. If you are interested, answer the question there. If it did not work out, you can close it kindly.'
      else 'В вашем знакомстве несколько дней тихо. Если интерес есть, ответь в комнате. Если не сложилось, его можно по-доброму завершить.' end
    else '' end;
$$;

-- Sends it (a sheet in the app and a push, like the other words of Мухтасиб). A quiet room: both are told.
create or replace function public._lm_nk_send(p nikah_profiles, p_k text, p_text text, p_by text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare u uuid; us uuid[] := array[p.uid];
begin
  if p_k = 'room' then
    select array[x.m_uid, x.f_uid] into us from nikah_rooms x where x.status = 'open' and (x.m_uid = p.uid or x.f_uid = p.uid) order by x.last_at limit 1;
  end if;
  foreach u in array coalesce(us, array[p.uid]) loop
    perform _lm_mh_note(u, 'nikah_help', coalesce(p_text, _lm_nk_text(p, p_k, false)), coalesce(p_text, _lm_nk_text(p, p_k, true)), null, false);
    insert into nk_helps(uid, kind, by) values (u, p_k, p_by);
  end loop;
end $$;

-- ===== the list and an open profile =====

-- Only the owner reads a profile. A person of the team sees that it exists and on what step it is (Ильгиз 26.12.2026:
-- «она пускай будет, но внутри она не может читать»), whatever the person of the profile agreed to.
create or replace function public._lm_nk_lock(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not _lm_is_admin();
$$;
create or replace function public._lm_nk_row(p nikah_profiles, p_s jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('no', (select no from nk_nums where uid = p.uid), 'g', p.gender, 'age', left(p.data->>'age', 3), 'country', p.data->>'country',
    'city', case when _lm_nk_lock(p.uid) then null else _lm_nk_clean(p.data->>'city', '') end, 'lock', _lm_nk_lock(p.uid), 'created', p.created) || p_s;
$$;

create or replace function public.lm_nk_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l jsonb;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select coalesce(jsonb_agg(_lm_nk_row(p, _lm_nk_state(p)) order by p.created desc), '[]'::jsonb) into l from (select * from nikah_profiles order by created desc limit 400) p;
  return jsonb_build_object('list', l, 'total', (select count(*) from nikah_profiles),
    'who', (select jsonb_object_agg(k, _lm_nk_who(k)) from unnest(array['clean', 'contact', 'doubt', 'remind', 'quest', 'fiqh', 'pair']) k), 'desk', _lm_nk_deskon());
end $$;

create or replace function public._lm_nk_by_no(p_no bigint) returns nikah_profiles language sql stable security definer set search_path = public as $$
  select p from nk_nums n join nikah_profiles p on p.uid = n.uid where n.no = p_no;
$$;

create or replace function public.lm_nk_open(p_no bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p nikah_profiles; s jsonb; i mh_items; nm text; tg text; r jsonb;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  p := _lm_nk_by_no(p_no);
  if p.uid is null then return jsonb_build_object('error', 'gone'); end if;
  s := _lm_nk_state(p); nm := p.data->>'name';
  select * into i from mh_items where src = 'nikah' and who = p.uid order by id desc limit 1;
  r := _lm_nk_row(p, s) || jsonb_build_object('case', case when i.status = 'wait' then i.id end, 'own', coalesce(i.status = 'wait' and _lm_nk_own(i), false),
    'may', jsonb_build_object('remind', _lm_nk_may('remind'), 'doubt', _lm_nk_may('doubt')),
    'help', case when s->>'k' is not null then _lm_nk_text(p, s->>'k', false) end);
  if _lm_nk_lock(p.uid) then return r; end if;
  tg := 'П-' || p_no || case when p.gender = 'f' then ' сестра' else ' брат' end || coalesce(', ' || left(p.data->>'age', 3), '');
  if not exists (select 1 from lm_team_log l where l.actor = _lm_me() and l.kind = 'nikah' and l.what = 'открыта анкета' and l.target = tg and l.at > now() - interval '10 minutes') then
    perform _lm_team_log('nikah', 'открыта анкета', tg);
  end if;
  return r || jsonb_build_object(
    'data', (select coalesce(jsonb_object_agg(e.key, case when e.key in ('city', 'origin', 'edu', 'work') then to_jsonb(_lm_nk_clean(e.value #>> '{}', '')) else e.value end), '{}'::jsonb)
      from jsonb_each(p.data) e where e.key in ('age', 'height', 'marital', 'have', 'country', 'city', 'origin', 'langs', 'prayer', 'quran', 'madhab', 'dress', 'edu', 'work', 'move', 'traits',
        'wAgeFrom', 'wAgeTo', 'wDist', 'wValues', 'kids', 'wWork', 'wPoly', 'wChild')),
    'about', _lm_nk_clean(p.about, nm),
    'photo', p.photo, 'pic', case p.photo when 'open' then p.pic when 'blur' then p.pic_blur end, 'selfie', p.selfie_ok,
    'wali', case when p.gender <> 'f' then null when p.self_wali then 'self' when p.wali is null then 'none' when p.wali_ok then 'ok' else 'wait' end,
    'checks', coalesce((select jsonb_agg(jsonb_build_object('ok', c->>'ok', 't', _lm_nk_clean(c->>'t', nm))) from jsonb_array_elements(case when jsonb_typeof(i.ctx->'checks') = 'array' then i.ctx->'checks' else '[]'::jsonb end) c), '[]'::jsonb),
    'note', _lm_nk_clean(i.note, nm), 'fix', _lm_nk_clean(i.fix, nm),
    'fixes', (select count(*) from mh_items x where x.src = 'nikah' and x.who = p.uid and (x.did = 'held' or x.decision = 'fix')),
    'likes_in', (select count(*) from nikah_likes l where l.to_uid = p.uid), 'likes_out', (select count(*) from nikah_likes l where l.from_uid = p.uid),
    'rooms', (select count(*) from nikah_rooms x where x.m_uid = p.uid or x.f_uid = p.uid),
    'helps', (select coalesce(jsonb_agg(jsonb_build_object('kind', h.kind, 'at', h.created, 'auto', h.by = 'muhtasib') order by h.id desc), '[]'::jsonb) from (select * from nk_helps where uid = p.uid order by id desc limit 5) h));
end $$;

-- ===== reminders =====

create or replace function public.lm_nk_remind(p_no bigint, p_text text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p nikah_profiles; s jsonb; t text := nullif(left(trim(coalesce(p_text, '')), 600), '');
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if not _lm_nk_may('remind') then return jsonb_build_object('error', 'own'); end if;
  p := _lm_nk_by_no(p_no);
  if p.uid is null then return jsonb_build_object('error', 'gone'); end if;
  perform pg_advisory_xact_lock(hashtext('nk_help'), hashtext(p.uid::text));
  s := _lm_nk_state(p);
  if s->>'k' is null then return jsonb_build_object('error', 'moved'); end if;
  if not (s->>'due')::boolean then return jsonb_build_object('error', 'soon'); end if;
  if t is not null and t <> _lm_nk_text(p, s->>'k', false) then
    if _lm_nk_has_contact(t) then return jsonb_build_object('error', 'contact'); end if;
  else t := null; end if;
  perform _lm_nk_send(p, s->>'k', t, _lm_me());
  if _lm_is_member() then perform _lm_team_log('nikah', 'напоминание: ' || case s->>'k' when 'fix' then 'правка' when 'place' then 'город' when 'answer' then 'ответ на интерес' when 'room' then 'тихая комната' else 'вали' end, 'П-' || p_no); end if;
  return jsonb_build_object('ok', true);
end $$;

-- The numbers of all whose reminder is ready now. A quiet room is counted once, from the sister's side.
create or replace function public._lm_nk_due() returns setof bigint language sql stable security definer set search_path = public as $$
  select n.no from nikah_profiles p join nk_nums n on n.uid = p.uid cross join lateral (select _lm_nk_state(p) s) x
  where (x.s->>'due')::boolean and not (x.s->>'k' = 'room' and p.gender = 'm') order by n.no limit 100;
$$;
create or replace function public.lm_nk_remind_all() returns int
language plpgsql volatile security definer set search_path = public as $$
declare x bigint; n int := 0;
begin
  if not _lm_nk_may('remind') then return 0; end if;
  for x in select * from _lm_nk_due() limit 40 loop
    if lm_nk_remind(x)->>'ok' = 'true' then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ===== «Вернуть на правку» from an open profile, and the owner's «Отменить» =====

create or replace function public.lm_nk_return(p_no bigint, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p nikah_profiles; i mh_items; nid bigint; rf text; r jsonb; t text := left(trim(coalesce(p_note, '')), 400);
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  if not _lm_nk_may('doubt') then return jsonb_build_object('error', 'own'); end if;
  if t = '' then return jsonb_build_object('error', 'empty'); end if;
  p := _lm_nk_by_no(p_no);
  if p.uid is null then return jsonb_build_object('error', 'gone'); end if;
  if _lm_nk_lock(p.uid) then return jsonb_build_object('error', 'lock'); end if;
  perform 1 from nikah_profiles where uid = p.uid for update;
  if p.mh_hold or not p.active then return jsonb_build_object('error', 'moved'); end if;
  select * into i from mh_items where src = 'nikah' and who = p.uid and status = 'wait' order by id desc limit 1;
  if i.id is not null and _lm_nk_own(i) and not _lm_is_admin() then return jsonb_build_object('error', 'own'); end if;
  nid := i.id;
  if nid is null then
    rf := _lm_nk_ver(p);
    if exists (select 1 from mh_items where src = 'nikah' and ref = rf) then rf := rf || ':d' || floor(extract(epoch from clock_timestamp()))::bigint; end if;
    insert into mh_items(src, ref, who, label, sev, status, note, propose, ctx) values ('nikah', rf, p.uid, 'other', 'wait', 'wait', 'Возвращена на правку из открытой анкеты', 'fix',
      jsonb_build_object('t', left(p.about, 300), 'g', p.gender, 'data', jsonb_build_object('age', p.data->>'age', 'country', p.data->>'country'))) returning id into nid;
  end if;
  r := _lm_mh_decide_desk(nid, 'fix', t);
  if r->>'ok' = 'true' and _lm_is_member() then perform _lm_team_log('nikah', 'анкета возвращена на правку', '#' || nid); end if;
  return r;
end $$;

-- Only profiles: «на правку» → shown again; «одобрена» → hidden and back to the owner's queue.
create or replace function public.lm_nk_undo(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i mh_items; r jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  select * into i from mh_items where id = p_id for update;
  if i.id is null or i.src <> 'nikah' or i.status <> 'done' or i.decision not in ('ok', 'fix') or i.ctx ? 'undone' then return jsonb_build_object('error', 'gone'); end if;
  if not exists (select 1 from nikah_profiles p where p.uid = i.who and split_part(i.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2)) then return jsonb_build_object('error', 'changed'); end if;
  if i.decision = 'fix' then
    r := _lm_mh_decide_desk(p_id, 'ok', '');
    if r->>'ok' is distinct from 'true' then return r; end if;
    update mh_notices set seen = coalesce(seen, now()), pushed = true where item = p_id and kind = 'nikah_fix';
    update mh_items set ctx = ctx || jsonb_build_object('undone', now()) where id = p_id;
  else
    update nikah_profiles set mh_ok = false where uid = i.who;
    update mh_notices set seen = coalesce(seen, now()), pushed = true where item = p_id and kind = 'nikah_ok';
    update mh_items set status = 'wait', decision = null, decided = null, ctx = ctx || jsonb_build_object('undone', now(), 'who', 'me') where id = p_id;
  end if;
  perform _lm_team_log('nikah', 'решение по анкете отменено', '#' || p_id);
  return jsonb_build_object('ok', true);
end $$;

-- ===== questions =====

create or replace function public.lm_nikah_ask(p_uid uuid, p_token text, p_text text, p_lang text default 'ru') returns text
language plpgsql volatile security definer set search_path = public as $$
declare b text := left(trim(coalesce(p_text, '')), 500);
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  if length(b) < 5 then return 'empty'; end if;
  if (select count(*) from nk_quests where uid = p_uid and created > now() - interval '1 day') >= 3 then return 'limit'; end if;
  insert into nk_quests(uid, body, lang) values (p_uid, b, case when p_lang = 'en' then 'en' else 'ru' end);
  return 'ok';
end $$;

create or replace function public._lm_nk_q_may(p_kind text) returns boolean language sql stable security definer set search_path = public as $$
  select case p_kind when 'owner' then _lm_is_admin() when 'fiqh' then _lm_nk_may('fiqh') else _lm_nk_may('quest') end;
$$;
create or replace function public.lm_nk_quests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 't', _lm_nk_clean(q.body, coalesce(p.data->>'name', '')), 'lang', q.lang, 'kind', q.kind, 'draft', q.draft, 'note', q.note, 'st', q.st,
      'ans', q.ans, 'auto', q.ans_by = 'muhtasib', 'ans_at', q.ans_at, 'created', q.created, 'may', _lm_nk_q_may(q.kind),
      'g', coalesce(p.gender, u.gender), 'age', left(p.data->>'age', 3), 'country', p.data->>'country') order by q.st <> 'wait', case when q.st = 'wait' then q.id else -q.id end), '[]'::jsonb)
    from (select * from nk_quests where st = 'wait' or ans_at > now() - interval '14 days' order by st <> 'wait', id desc limit 100) q
    join users u on u.uid = q.uid left join nikah_profiles p on p.uid = q.uid);
end $$;

create or replace function public._lm_nk_answer(p_id bigint, p_text text, p_by text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare u uuid;
begin
  update nk_quests set st = 'done', ans = left(trim(p_text), 1500), ans_by = p_by, ans_at = now() where id = p_id and st = 'wait' returning uid into u;
  if u is null then return false; end if;
  perform _lm_nk_note(u, 'answer', null, null);
  return true;
end $$;
-- p_text null: the question is put aside without an answer.
create or replace function public.lm_nk_answer(p_id bigint, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare q nk_quests;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select * into q from nk_quests where id = p_id for update;
  if q.id is null or q.st <> 'wait' then return jsonb_build_object('error', 'gone'); end if;
  if not _lm_nk_q_may(q.kind) then return jsonb_build_object('error', 'own'); end if;
  if p_text is null then update nk_quests set st = 'skip', ans_by = _lm_me(), ans_at = now() where id = p_id;
  elsif length(trim(p_text)) < 2 then return jsonb_build_object('error', 'empty');
  else perform _lm_nk_answer(p_id, p_text, _lm_me()); end if;
  if _lm_is_member() then perform _lm_team_log('nikah', case when p_text is null then 'вопрос закрыт без ответа' else 'ответ на вопрос' end, 'вопрос ' || p_id); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== «Сегодня» =====

create or replace function public.lm_nk_day() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return jsonb_build_object(
    'ok24', (select count(*) from mh_items where src = 'nikah' and did = 'approved' and status = 'auto' and created > now() - interval '24 hours'),
    'fix24', (select count(*) from mh_items where src = 'nikah' and did = 'held' and status = 'auto' and created > now() - interval '24 hours'),
    'nos', (select coalesce(jsonb_object_agg(i.id, n.no), '{}'::jsonb) from mh_items i join nk_nums n on n.uid = i.who where i.status = 'wait' and i.src in ('nikah', 'nikah_rep')),
    'helps', case when _lm_nk_may('remind') and _lm_nk_who('remind') <> 'self' then
      (select coalesce(jsonb_agg(_lm_nk_row(p, _lm_nk_state(p)) || jsonb_build_object('help', _lm_nk_text(p, _lm_nk_state(p)->>'k', false)) order by p.updated), '[]'::jsonb)
        from _lm_nk_due() d join nk_nums n on n.no = d join nikah_profiles p on p.uid = n.uid) else '[]'::jsonb end,
    'quests', (select count(*) from nk_quests q where q.st = 'wait' and _lm_nk_q_may(q.kind)),
    -- what Марьям writes: new profiles of three days, then who is stuck
    'notes', (select coalesce(jsonb_agg(x.r order by x.fresh desc, x.at desc), '[]'::jsonb) from (
      select _lm_nk_row(p, s.s) || jsonb_build_object('fresh', p.created > now() - interval '3 days') r, p.created > now() - interval '3 days' fresh, p.created at
      from nikah_profiles p cross join lateral (select _lm_nk_state(p) s) s
      where p.active and (p.created > now() - interval '3 days' or s.s->>'k' is not null) order by 2 desc, 3 desc limit 8) x),
    'remind', _lm_nk_who('remind'));
end $$;

-- ===== the owner's report =====

create or replace function public.lm_nk_report(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => least(90, greatest(1, coalesce(p_days, 7))));
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'funnel', (select jsonb_build_object('made', count(*), 'passed', count(*) filter (where p.mh_ok), 'shown', count(*) filter (where _lm_nk_shown(p)),
        'liked', count(*) filter (where _lm_nk_shown(p) and exists (select 1 from nikah_likes l where p.uid in (l.from_uid, l.to_uid))),
        'rooms', count(*) filter (where exists (select 1 from nikah_rooms r where p.uid in (r.m_uid, r.f_uid)))) from nikah_profiles p where p.created > d0),
    'stuck', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select _lm_nk_state(p)->>'k' k, count(*) n from nikah_profiles p group by 1) x where k is not null),
    'meets', (select count(*) from nikah_rooms where status = 'open' and stage <> 'talk'), 'done', (select count(*) from nikah_rooms where status = 'done' and done_at > d0),
    'pairs', (select jsonb_build_object('told', count(*), 'liked', count(*) filter (where st in ('liked', 'yes', 'away')), 'yes', count(*) filter (where st = 'yes'), 'no', count(*) filter (where st = 'no')) from nk_pairs where created > d0),
    'helps', (select jsonb_build_object('team', count(*) filter (where by <> 'muhtasib'), 'self', count(*) filter (where by = 'muhtasib')) from nk_helps where created > d0),
    'quests', (select jsonb_build_object('done', count(*) filter (where st = 'done'), 'wait', count(*) filter (where st = 'wait')) from nk_quests where created > d0 or st = 'wait'),
    'opened', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(t.name, x.actor), 'n', x.n) order by x.n desc), '[]'::jsonb)
      from (select actor, count(*) n from lm_team_log where kind = 'nikah' and what = 'открыта анкета' and at > d0 group by actor) x left join lm_team t on t.email = x.actor),
    'desk', (select coalesce(jsonb_agg(jsonb_build_object('email', t.email, 'name', t.name)), '[]'::jsonb) from lm_team t where t.active and t.role <> 'super' and t.perms->>'nikahdesk' = 'do'),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'who', coalesce(t.name, l.actor), 'what', l.what, 'target', l.target, 'item', i.id,
        'undo', i.id is not null and i.src = 'nikah' and i.status = 'done' and i.decision in ('ok', 'fix') and not i.ctx ? 'undone' and l.what in ('анкета одобрена', 'анкета возвращена на правку')
          and exists (select 1 from nikah_profiles p where p.uid = i.who and split_part(i.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2)),
        'undone', coalesce(i.ctx ? 'undone', false)) order by l.id desc), '[]'::jsonb)
      from (select * from lm_team_log where kind = 'nikah' and at > d0 and what not in ('открыта анкета', 'решение по анкете отменено') order by id desc limit 60) l
      left join lm_team t on t.email = l.actor left join mh_items i on i.id = nullif(substring(l.target from '^#(\d+)$'), '')::bigint
      where coalesce(t.role, '') <> 'super'));
end $$;

-- ===== pairs =====

create or replace function public._lm_nk_num0(p text) returns numeric language sql immutable as $$
  select case when trim(coalesce(p, '')) ~ '^\d{1,4}$' then trim(p)::numeric else 0 end;
$$;
-- The same counting as match() of src/nikahOpen.ts (tests/nikah-desk2.sql.cjs compares them): the wishes of me against the answers of o.
create or replace function public._lm_nk_match(me jsonb, o jsonb, km int, g text) returns jsonb
language plpgsql immutable as $$
declare n int := 0; f int := 0; hits text[] := '{}'; r record; age numeric := _lm_nk_num0(o->>'age'); lo numeric := _lm_nk_num0(me->>'wAgeFrom'); hi numeric := _lm_nk_num0(me->>'wAgeTo');
  sec boolean := case when g = 'm' then me->>'wPoly' = 'second' else o->>'wPoly' = 'second' end; her text := case when g = 'm' then o->>'wPoly' else me->>'wPoly' end;
  want text[] := string_to_array(coalesce(me->>'wValues', ''), ','); tr text[] := array_remove(string_to_array(coalesce(o->>'traits', ''), ','), '');
begin
  for r in select * from (values
    ('age', case when age > 0 and (lo > 0 or hi > 0) then (lo = 0 or age >= lo) and (hi = 0 or age <= hi) end),
    ('dist', case when coalesce(me->>'wDist', '') <> '' then me->>'wDist' = 'world' or coalesce(km, 0) = 0 or km <= case me->>'wDist' when 'city' then 30 when 'country' then 800 else 100 end end),
    ('prayer', case when coalesce(me->>'prayer', '') <> '' and coalesce(o->>'prayer', '') <> '' then o->>'prayer' = me->>'prayer' or o->>'prayer' = 'five' end),
    ('madhab', case when coalesce(me->>'madhab', '') <> '' and coalesce(o->>'madhab', '') <> '' then 'any' in (me->>'madhab', o->>'madhab') or me->>'madhab' = o->>'madhab' end),
    ('kids', case when coalesce(me->>'kids', '') <> '' and coalesce(o->>'kids', '') <> '' then 'discuss' in (me->>'kids', o->>'kids') or me->>'kids' = o->>'kids' end),
    ('work', case when coalesce(me->>'wWork', '') <> '' and coalesce(o->>'wWork', '') <> '' then 'discuss' in (me->>'wWork', o->>'wWork') or me->>'wWork' = o->>'wWork' end),
    ('poly', case when coalesce(me->>'wPoly', '') <> '' and coalesce(o->>'wPoly', '') <> '' then not sec or her <> 'no' end),
    ('child', case when coalesce(o->>'have', '') <> '' then o->>'have' = 'none' or coalesce(me->>'wChild', '') <> 'no' end),
    ('move', case when coalesce(me->>'move', '') <> '' and coalesce(o->>'move', '') <> '' then coalesce(km, 0) <= 30 or me->>'move' <> 'no' or o->>'move' <> 'no' end),
    ('values', case when 'prayer' = any(want) and coalesce(o->>'prayer', '') <> '' then o->>'prayer' <> 'start' when 'humor' = any(want) and cardinality(tr) > 0 then 'humor' = any(tr) end)
  ) v(k, ok) where ok is not null loop
    f := f + 1; if r.ok then n := n + 1; hits := hits || r.k; end if;
  end loop;
  return jsonb_build_object('n', n, 'of', f, 'hits', to_jsonb(hits),
    -- what must fit for a suggestion: the age, the distance, a second wife
    'hard', not exists (select 1 from unnest(array['age', 'dist', 'poly']) h where h <> all(hits)
      and case h when 'age' then age > 0 and (lo > 0 or hi > 0) when 'dist' then coalesce(me->>'wDist', '') <> '' else coalesce(me->>'wPoly', '') <> '' and coalesce(o->>'wPoly', '') <> '' end));
end $$;

-- May this profile take part now: listed, agreed to the rules, 18+, not switched off, a free place for a room.
create or replace function public._lm_nk_pairable(p nikah_profiles) returns boolean language sql stable security definer set search_path = public as $$
  select _lm_nk_listed(p) and p.consent is not null and _lm_nk_num0(p.data->>'age') >= 18 and _lm_nk_open_rooms(p.uid) < _lm_nk_cap(p.uid)
    and not exists (select 1 from nk_prefs x where x.uid = p.uid and x.pair_off);
$$;
-- Daytime where the person is (10–20), by the phone that gets the pushes.
create or replace function public._lm_nk_awake(u uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  select s.prefs->>'tz' into tz from push_subs s where s.uid = u and s.prefs->>'tz' <> '' limit 1;
  begin return extract(hour from now() at time zone coalesce(tz, 'Europe/Amsterdam')) between 10 and 19;
  exception when others then return extract(hour from now() at time zone 'Europe/Amsterdam') between 10 and 19; end;
end $$;

-- One sister gets at most one suggestion in 3 days, and none while the last one waits for her.
create or replace function public._lm_nk_find(p_max int default 20) returns int
language plpgsql volatile security definer set search_path = public as $$
declare f nikah_profiles; b record; n int := 0;
begin
  update nk_pairs set st = 'old', updated = now() where st = 'told' and created < now() - interval '10 days';
  for f in select p.* from nikah_profiles p where p.gender = 'f' and _lm_nk_pairable(p) and _lm_nk_awake(p.uid)
      and not exists (select 1 from nk_pairs x where x.f_uid = p.uid and (x.st = 'told' or x.created > now() - interval '3 days'))
      order by (select max(x.created) from nk_pairs x where x.f_uid = p.uid) nulls first, p.created limit 200 loop
    exit when n >= p_max;
    select c.uid, c.a, c.z into b from (
      select m.uid, _lm_nk_match(f.data, m.data, k.km, 'f') a, _lm_nk_match(m.data, f.data, k.km, 'm') z, k.km
      from (select q.* from nikah_profiles q where q.gender = 'm' and _lm_nk_pairable(q) order by _lm_nk_km(f.lat, f.lng, q.lat, q.lng) limit 400) m
      cross join lateral (select _lm_nk_about_km(_lm_nk_km(f.lat, f.lng, m.lat, m.lng)) km) k
      where not _lm_blocked(f.uid, m.uid)
        and not exists (select 1 from nikah_hidden h where (h.viewer = f.uid and h.target = m.uid) or (h.viewer = m.uid and h.target = f.uid))
        and not exists (select 1 from nikah_likes l where (l.from_uid = f.uid and l.to_uid = m.uid) or (l.from_uid = m.uid and l.to_uid = f.uid))
        and not exists (select 1 from nikah_rooms r where r.f_uid = f.uid and r.m_uid = m.uid)
        and not exists (select 1 from nk_pairs x where x.f_uid = f.uid and x.m_uid = m.uid)
        -- the wali himself is not a match
        and f.wali is distinct from m.uid
        -- one brother is not suggested to everyone at once
        and (select count(*) from nk_pairs x where x.m_uid = m.uid and x.st in ('told', 'liked')) < 2) c
    where (c.a->>'hard')::boolean and (c.z->>'hard')::boolean and (c.a->>'of')::int >= 5 and (c.z->>'of')::int >= 5
      and (c.a->>'n')::int * 4 >= (c.a->>'of')::int * 3 and (c.z->>'n')::int * 4 >= (c.z->>'of')::int * 3
    order by least((c.a->>'n')::numeric / (c.a->>'of')::int, (c.z->>'n')::numeric / (c.z->>'of')::int) desc, c.km limit 1;
    if not found then continue; end if;
    insert into nk_pairs(f_uid, m_uid, fm, mf) values (f.uid, b.uid, b.a - 'hard', b.z - 'hard') on conflict do nothing;
    perform _lm_nk_note(f.uid, 'pair', null, null);
    if not f.self_wali and f.wali_ok then perform _lm_nk_note(f.wali, 'pair_w', null, null); end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- What happens with the pair later follows from the usual «Интересен» and «да».
create or replace function public._lm_nk_pair_like() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update nk_pairs set st = 'liked', updated = now() where f_uid = new.from_uid and m_uid = new.to_uid and st in ('told', 'old', 'no');
    update nk_pairs set st = 'him', updated = now() where m_uid = new.from_uid and f_uid = new.to_uid and st = 'told';
  elsif new.status is distinct from old.status then
    update nk_pairs set st = case new.status when 'yes' then 'yes' when 'no' then 'away' else st end, updated = now() where f_uid = new.from_uid and m_uid = new.to_uid and st in ('liked', 'yes', 'away');
  end if;
  return null;
end $$;
drop trigger if exists nk_pair_like on public.nikah_likes;
create trigger nk_pair_like after insert or update of status on public.nikah_likes for each row execute function public._lm_nk_pair_like();

-- Everything the assistant shows in Никах: the pair, a sister's «да» from a pair, the ward's pair, my questions, the consent.
create or replace function public.lm_nikah_help(p_uid uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me nikah_profiles; x nk_pairs; o nikah_profiles; pr jsonb;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into me from nikah_profiles where uid = p_uid;
  if me.uid is not null then
    if me.gender = 'f' then select * into x from nk_pairs where f_uid = p_uid and st = 'told' order by id desc limit 1;
    else select k.* into x from nk_pairs k join nikah_likes l on l.from_uid = k.f_uid and l.to_uid = k.m_uid and l.status = 'new' where k.m_uid = p_uid and k.st = 'liked' order by k.updated desc limit 1; end if;
    if x.id is not null then
      select * into o from nikah_profiles where uid = case when me.gender = 'f' then x.m_uid else x.f_uid end;
      if _lm_nk_listed(o) and not _lm_blocked(p_uid, o.uid) and not exists (select 1 from nikah_hidden h where (h.viewer = p_uid and h.target = o.uid) or (h.viewer = o.uid and h.target = p_uid)) then
        pr := jsonb_build_object('id', x.id, 'm', case when me.gender = 'f' then x.fm else x.mf end, 'card', _lm_nk_open_card(o, me));
      end if;
    end if;
  end if;
  return jsonb_build_object('pair', pr,
    'off', coalesce((select pair_off from nk_prefs where uid = p_uid), false), 'on', _lm_nk_who('pair') <> 'off',
    'team', true, -- the older app asks for a consent when this is false; nobody is asked now
    'wards', (select coalesce(jsonb_agg(jsonb_build_object('name', split_part(trim(u.name), ' ', 1), 'm', k.fm, 'age', m.data->>'age', 'country', m.data->>'country', 'city', m.data->>'city')), '[]'::jsonb)
      from nikah_profiles f join nk_pairs k on k.f_uid = f.uid and k.st = 'told' join nikah_profiles m on m.uid = k.m_uid join users u on u.uid = f.uid
      where f.wali = p_uid and f.wali_ok and not f.self_wali and _lm_nk_listed(m)),
    'quests', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 't', q.body, 'st', q.st, 'ans', q.ans, 'at', q.ans_at, 'seen', q.seen is not null, 'created', q.created) order by q.id desc), '[]'::jsonb)
      from (select * from nk_quests where uid = p_uid order by id desc limit 10) q));
end $$;

-- open (she looks at him: then «Интересен» works), no, off, on (suggestions), team, team_no (the consent, taken back), read (answers).
create or replace function public.lm_nikah_help_act(p_uid uuid, p_token text, p_act text, p_id bigint default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare k nk_pairs;
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if p_act in ('open', 'no') then
    select * into k from nk_pairs where id = p_id and f_uid = p_uid and st = 'told';
    if k.id is null then return false; end if;
    if p_act = 'no' then update nk_pairs set st = 'no', updated = now() where id = p_id; return true; end if;
    update nk_pairs set opened = coalesce(opened, now()) where id = p_id;
    -- yesterday: a suggestion does not take one of the 10 profiles of the day
    insert into nikah_views(viewer, target, first_day) values (p_uid, k.m_uid, current_date - 1) on conflict do nothing;
  elsif p_act in ('on', 'off') then
    insert into nk_prefs(uid, pair_off) values (p_uid, p_act = 'off') on conflict (uid) do update set pair_off = excluded.pair_off;
    if p_act = 'off' then update nk_pairs set st = 'no', updated = now() where f_uid = p_uid and st = 'told'; end if;
  elsif p_act = 'team' then
    insert into nk_prefs(uid, team_ok) values (p_uid, now()) on conflict (uid) do update set team_ok = coalesce(nk_prefs.team_ok, now());
  elsif p_act = 'team_no' then update nk_prefs set team_ok = null where uid = p_uid;
  elsif p_act = 'read' then update nk_quests set seen = now() where uid = p_uid and st = 'done' and seen is null;
  else return false; end if;
  return true;
end $$;

-- ===== the round of Мухтасиб (api/_nkdesk.js) =====

-- Every 5 minutes: who decides, questions to read; p_hour (once an hour): his own reminders, pairs.
create or replace function public.lm_nk_round(p_secret text, p_hour boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x bigint; p nikah_profiles; h int := 0; f int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_hour then
    if _lm_nk_who('remind') = 'self' then
      for x in select * from _lm_nk_due() limit 30 loop
        p := _lm_nk_by_no(x);
        if _lm_nk_awake(p.uid) then perform _lm_nk_send(p, _lm_nk_state(p)->>'k', null, 'muhtasib'); h := h + 1; end if;
      end loop;
    end if;
    if _lm_nk_who('pair') = 'self' then f := _lm_nk_find(20); end if;
  end if;
  return jsonb_build_object('desk', _lm_nk_deskon(), 'helps', h, 'pairs', f,
    'who', (select jsonb_object_agg(k, _lm_nk_who(k)) from unnest(array['clean', 'contact', 'doubt', 'remind', 'quest', 'fiqh', 'pair']) k),
    'quests', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 't', q.body, 'lang', q.lang, 'g', coalesce((select gender from nikah_profiles where uid = q.uid), (select gender from users where uid = q.uid)))), '[]'::jsonb)
      from (select * from nk_quests where st = 'wait' and kind = '' order by id limit 10) q));
end $$;

-- What he read: [{id, kind, draft, note, send}]. send: he answers himself (only a question about the app, only when the owner allowed it).
create or replace function public.lm_nk_quest_put(p_secret text, p_items jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; q nk_quests; n int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 20 loop
    if coalesce(x->>'kind', '') not in ('app', 'fiqh', 'owner') then continue; end if;
    update nk_quests set kind = x->>'kind', draft = case when x->>'kind' = 'app' then left(coalesce(x->>'draft', ''), 1500) else '' end, note = left(coalesce(x->>'note', ''), 300)
      where id = (x->>'id')::bigint and st = 'wait' and kind = '' returning * into q;
    if q.id is null then continue; end if;
    n := n + 1;
    if q.kind = 'app' and (x->>'send')::boolean and q.draft <> '' and _lm_nk_who('quest') = 'self' then perform _lm_nk_answer(q.id, q.draft, 'muhtasib'); end if;
  end loop;
  return n;
end $$;

-- Once an hour, 9:00 to 20:59 in Amsterdam: checked profiles Марьям has not told the team about yet; they are marked as told.
create or replace function public.lm_nk_fresh(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare l jsonb; m jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if extract(hour from now() at time zone 'Europe/Amsterdam') not between 9 and 20 then return null; end if;
  select jsonb_agg(t.email) into m from lm_team t where t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do';
  if m is null then return null; end if;
  with x as (update nk_nums n set told = now() from nikah_profiles p where p.uid = n.uid and n.told is null and p.mh_ok and p.active returning n.no, p.gender g, left(p.data->>'age', 3) age)
  select jsonb_agg(jsonb_build_object('no', x.no, 'g', x.g, 'age', x.age) order by x.no) into l from x;
  return case when l is null then null else jsonb_build_object('members', m, 'list', l) end;
end $$;

-- 9:00: how much waits for each person of the team.
create or replace function public.lm_nk_morning(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c int; h int; q int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select count(*) into c from mh_items i where i.status = 'wait' and i.src in ('nikah', 'nikah_rep') and not _lm_nk_own(i);
  select case when _lm_nk_who('remind') = 'desk' then count(*) else 0 end into h from _lm_nk_due();
  select count(*) into q from nk_quests where st = 'wait' and kind <> 'owner' and (kind <> 'fiqh' or _lm_nk_who('fiqh') <> 'me') and _lm_nk_who('quest') <> 'me';
  return (select coalesce(jsonb_agg(jsonb_build_object('member', t.email, 'cases', c, 'helps', h, 'quests', q)), '[]'::jsonb) from lm_team t
    where c + h + q > 0 and t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do');
end $$;

-- ===== rights =====
do $$
declare s text;
begin
  for s in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in (
      '_lm_nk_who', '_lm_nk_may', '_lm_nk_deskon', '_lm_nk_own', '_lm_nk_days', '_lm_nk_ru', '_lm_nk_state', '_lm_nk_text', '_lm_nk_send', '_lm_nk_lock', '_lm_nk_row', '_lm_nk_by_no', '_lm_nk_due',
      '_lm_nk_q_may', '_lm_nk_answer', '_lm_nk_num0', '_lm_nk_match', '_lm_nk_pairable', '_lm_nk_awake', '_lm_nk_find', '_lm_nk_pair_like',
      'lm_nk_list', 'lm_nk_open', 'lm_nk_remind', 'lm_nk_remind_all', 'lm_nk_return', 'lm_nk_undo', 'lm_nk_quests', 'lm_nk_answer', 'lm_nk_day', 'lm_nk_report',
      'lm_nikah_ask', 'lm_nikah_help', 'lm_nikah_help_act', 'lm_nk_round', 'lm_nk_quest_put', 'lm_nk_fresh', 'lm_nk_morning') loop
    execute format('revoke all on function %s from public, anon, authenticated', s);
  end loop;
end $$;
grant execute on function public.lm_nk_list(), public.lm_nk_open(bigint), public.lm_nk_remind(bigint, text), public.lm_nk_remind_all(), public.lm_nk_return(bigint, text), public.lm_nk_undo(bigint),
  public.lm_nk_quests(), public.lm_nk_answer(bigint, text), public.lm_nk_day(), public.lm_nk_report(int) to authenticated;
grant execute on function public.lm_nikah_ask(uuid, text, text, text), public.lm_nikah_help(uuid, text), public.lm_nikah_help_act(uuid, text, text, bigint),
  public.lm_nk_round(text, boolean), public.lm_nk_quest_put(text, jsonb), public.lm_nk_fresh(text), public.lm_nk_morning(text) to anon, authenticated;

select 'nikah-desk2 ready' as status, (select count(*) from public.nikah_profiles) as profiles;
