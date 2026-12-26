-- «Никах: проверка возраста 18+ по живому селфи» (26.12.2026, mockup /mnt/project-files/nikah-age approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs nikah-mh.sql, nikah-app.sql, nikah-desk2.sql.
-- After any repeated run of nikah-mh.sql, nikah-share.sql, nikah-app.sql or nikah-desk2.sql run this file again.
--
-- Nothing changes for people until the owner switches the check on (Штаб → Мухтасиб → Анкеты → «Возраст»): lm_nk_age_on.
-- Then a profile is shown only with the mark 18+. Profiles that were shown at that moment get 14 days.
-- Kept: the mark, the date, the way (selfie or call), the consent. Never kept here: the selfie, the estimated age, the document.
-- The phone for a call is removed as soon as the call has a result.

create table if not exists public.nikah_age (
  uid uuid primary key references public.users(uid) on delete cascade,
  ok boolean not null default false,
  via text not null default '' check (via in ('', 'selfie', 'call')),
  ok_at timestamptz,
  consent timestamptz,                         -- agreed that the selfie is checked by AI
  st text not null default '' check (st in ('', 'second', 'call', 'desk_ok', 'desk_no', 'no')),
  why text not null default '' check (why in ('', 'young', 'mismatch', 'bad', 'fake', 'choice')),
  tasks text[],                                -- what the person must do before the camera, chosen here
  tasks_at timestamptz,
  bad int not null default 0,                  -- pictures in a row that could not be read
  slot timestamptz,
  contact text not null default '',
  told boolean not null default false,         -- who calls got a push about this call
  soon boolean not null default false,         -- and one more just before it
  due timestamptz,                             -- shown before the check was switched on: may stay until then
  updated timestamptz not null default now()
);
alter table public.nikah_age enable row level security;
revoke all on public.nikah_age from public, anon, authenticated;

-- ===== settings: mh_cfg.cfg.nk_age = {on, th, times} =====
create or replace function public._lm_nk_age_cfg() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', coalesce((cfg->'nk_age'->>'on')::boolean, false),
    'th', case when cfg->'nk_age'->>'th' in ('21', '23', '25') then (cfg->'nk_age'->>'th')::int else 25 end,
    'times', case when jsonb_typeof(cfg->'nk_age'->'times') = 'array' and jsonb_array_length(cfg->'nk_age'->'times') > 0 then cfg->'nk_age'->'times' else '["11:00", "19:00"]'::jsonb end)
  from mh_cfg where id = 1;
$$;

-- May this profile be shown as far as the age goes. Someone who turned out to be under 18: never.
create or replace function public._lm_nk_age_pass(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case when a.st = 'no' then false when a.ok then true when not coalesce((_lm_nk_age_cfg()->>'on')::boolean, false) then true else coalesce(a.due > now(), false) end
  from (select 1) x left join nikah_age a on a.uid = u;
$$;
create or replace function public._lm_nk_age_ok(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from nikah_age where uid = u and ok);
$$;

-- ===== the places that decide who is seen: the live functions get one more condition =====
do $$
declare
  j jsonb := jsonb_build_array(
    jsonb_build_array('_lm_nk_listed', 'p.mh_ok and', 'p.mh_ok and _lm_nk_age_pass(p.uid) and'),
    jsonb_build_array('_lm_nk_shown', 'p.mh_ok and', 'p.mh_ok and _lm_nk_age_pass(p.uid) and'),
    jsonb_build_array('_lm_nk_sees', '(p.mh_ok or v = p.wali)', '((p.mh_ok and _lm_nk_age_pass(p.uid)) or v = p.wali)'),
    jsonb_build_array('lm_nikah_like', 'if not me.mh_ok then', 'if me.mh_ok and not _lm_nk_age_pass(me.uid) then return ''age''; end if;' || chr(10) || '  if not me.mh_ok then'),
    jsonb_build_array('lm_nikah_share_like', 'if not me.mh_ok then', 'if me.mh_ok and not _lm_nk_age_pass(me.uid) then return ''age''; end if;' || chr(10) || '  if not me.mh_ok then'),
    jsonb_build_array('lm_nikah_like_answer', 'if p_act = ''yes'' then', 'if p_act = ''yes'' and not (_lm_nk_age_pass(l.to_uid) and _lm_nk_age_pass(l.from_uid)) then return ''age''; end if;' || chr(10) || '  if p_act = ''yes'' then'),
    jsonb_build_array('_lm_nk_open_card', '''selfie'', p.selfie_ok,', '''selfie'', p.selfie_ok, ''a18'', _lm_nk_age_ok(p.uid),'),
    jsonb_build_array('_lm_nk_row', '''created'', p.created)', '''created'', p.created, ''a18'', _lm_nk_age_ok(p.uid))'),
    jsonb_build_array('_lm_nk_state', 't timestamptz;', 't timestamptz; t18 text;'),
    jsonb_build_array('_lm_nk_state', 'elsif p.gender = ''f'' and not p.wali_ok and not p.self_wali then',
      'elsif not _lm_nk_age_pass(p.uid) then' || chr(10) || '    select _lm_nk_days(greatest(coalesce(p.mh_ok_at, p.updated), coalesce(a.due, a.updated, p.updated))), a.st into d, t18 from (select 1) z left join nikah_age a on a.uid = p.uid; st := ''age'';'
      || chr(10) || '    ln := case t18 when ''no'' then ''нет 18 лет, анкета закрыта'' when ''call'' then ''ждёт звонка для проверки возраста'' when ''desk_ok'' then ''возраст проверен по звонку, решает Ильгиз'' when ''desk_no'' then ''возраст решает Ильгиз'' when ''second'' then ''нужно выбрать время звонка для проверки возраста'' else ''не прошла проверку возраста'' end;'
      || chr(10) || '    if d >= 1 and coalesce(t18, '''') in ('''', ''second'') then k := ''age''; end if;'
      || chr(10) || '  elsif p.gender = ''f'' and not p.wali_ok and not p.self_wali then'),
    jsonb_build_array('_lm_nk_text', 'when ''answer'' then', 'when ''age'' then case when p_en then ''One step is left: confirm that you are 18 or older. It takes a minute. Open Nikah, «My nikah». Until then nobody sees your profile.'' else ''Остался один шаг: подтверди, что тебе есть 18. Это займёт минуту. Открой Никах, «Мой никах». До этого анкету никто не видит.'' end' || chr(10) || '    when ''answer'' then'));
  x jsonb; f record; d text; n int;
begin
  for x in select * from jsonb_array_elements(j) loop
    n := 0;
    for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = x->>0 loop
      d := pg_get_functiondef(f.oid); n := n + 1;
      if position(x->>2 in d) > 0 then continue; end if;       -- already there
      if position(x->>1 in d) = 0 then raise exception 'nikah-age: % has changed, the place was not found', x->>0; end if;
      execute replace(d, x->>1, x->>2);
    end loop;
    if n = 0 then raise exception 'nikah-age: no function %', x->>0; end if;
  end loop;
end $$;

-- «Анкета одобрена» must not say that people see it while the age is not confirmed.
create or replace function public._lm_nk_age_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'nikah_ok' and not _lm_nk_age_pass(new.uid) then
    new.kind := 'nikah_help';
    new.ru := 'Анкета проверена, осталось подтвердить, что тебе есть 18 лет. Это займёт минуту: Никах, «Мой никах». До этого анкету никто не видит.';
    new.en := 'Your profile is checked. One step is left: confirm that you are 18 or older. It takes a minute: Nikah, «My nikah». Until then nobody sees the profile.';
  end if;
  return new;
end $$;
drop trigger if exists nk_age_note on public.mh_notices;
create trigger nk_age_note before insert on public.mh_notices for each row execute function public._lm_nk_age_note();

-- ===== the person =====

-- Free times of the next days (Amsterdam), the first six. One call at a time per caller: sisters and brothers have their own.
create or replace function public._lm_nk_age_slots(p_g text) returns timestamptz[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(s.t order by s.t), '{}') from (
    select t from (
      select ((((now() at time zone 'Europe/Amsterdam')::date + d.d) + h.h::time + make_interval(mins => m.m)) at time zone 'Europe/Amsterdam') t
      from generate_series(0, 6) d(d), jsonb_array_elements_text(_lm_nk_age_cfg()->'times') h(h), unnest(array[0, 15, 30, 45]) m(m)
      where h.h ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') q
    where t > now() + interval '1 hour'
      and not exists (select 1 from nikah_age a join nikah_profiles p on p.uid = a.uid where a.st = 'call' and a.slot = q.t and p.gender = p_g)
    order by t limit 6) s;
$$;

create or replace function public.lm_nikah_age(p_uid uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a nikah_age; g text;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  select * into a from nikah_age where uid = p_uid;
  select gender into g from nikah_profiles where uid = p_uid;
  return jsonb_build_object('on', (_lm_nk_age_cfg()->>'on')::boolean, 'ok', coalesce(a.ok, false), 'st', coalesce(a.st, ''), 'why', coalesce(a.why, ''),
    'due', case when a.due > now() then a.due end, 'slot', case when a.st = 'call' then a.slot end, 'left', greatest(0, 3 - coalesce(a.bad, 0)),
    'sis', g = 'f' and _lm_nk_deskon(),        -- a sister of the team calls a sister
    'slots', case when coalesce(a.ok, false) or coalesce(a.st, '') = 'no' then '[]'::jsonb else to_jsonb(_lm_nk_age_slots(coalesce(g, 'm'))) end);
end $$;

-- The consent and the tasks: one turn of the head and one more, new every time, good for 5 minutes.
create or replace function public.lm_nikah_age_start(p_uid uuid, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare ts text[];
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if not exists (select 1 from nikah_profiles where uid = p_uid) then return jsonb_build_object('error', 'profile'); end if;
  if exists (select 1 from nikah_age where uid = p_uid and (ok or st in ('second', 'call', 'desk_ok', 'desk_no', 'no'))) then return jsonb_build_object('error', 'done'); end if;
  ts := array[(array['left', 'right'])[1 + floor(random() * 2)::int], (array['smile', 'up', 'mouth'])[1 + floor(random() * 3)::int]];
  if random() < 0.5 then ts := array[ts[2], ts[1]]; end if;
  insert into nikah_age(uid, consent, tasks, tasks_at) values (p_uid, now(), ts, now())
    on conflict (uid) do update set consent = now(), tasks = excluded.tasks, tasks_at = now(), updated = now();
  return jsonb_build_object('tasks', to_jsonb(ts));
end $$;

-- For the server (api/_nkage.js): the tasks can be taken once.
create or replace function public.lm_nikah_age_take(p_uid uuid, p_token text, p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a nikah_age; y text;
begin
  if not _lm_secret_ok(p_secret) or not _lm_ok(p_uid, p_token) then return null; end if;
  select * into a from nikah_age where uid = p_uid for update;
  if a.uid is null or a.ok or a.st <> '' or a.tasks is null or a.consent is null or a.tasks_at < now() - interval '5 minutes' then return jsonb_build_object('error', 'old'); end if;
  update nikah_age set tasks = null where uid = p_uid;
  select data->>'age' into y from nikah_profiles where uid = p_uid;
  return jsonb_build_object('tasks', to_jsonb(a.tasks), 'th', (_lm_nk_age_cfg()->>'th')::int, 'age', case when y ~ '^[0-9]{1,3}$' then y::int end);
end $$;

-- p_res: ok | bad (the picture could not be read) | second (a person must look). Only the result comes here, no numbers.
create or replace function public.lm_nikah_age_put(p_uid uuid, p_token text, p_secret text, p_res text, p_why text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a nikah_age; w text := case when p_why in ('young', 'mismatch', 'bad', 'fake') then p_why else '' end;
begin
  if not _lm_secret_ok(p_secret) or not _lm_ok(p_uid, p_token) then return null; end if;
  select * into a from nikah_age where uid = p_uid for update;
  if a.uid is null or a.ok or a.st <> '' then return jsonb_build_object('error', 'old'); end if;
  if p_res = 'ok' then
    update nikah_age set ok = true, via = 'selfie', ok_at = now(), why = '', bad = 0, updated = now() where uid = p_uid;
    return jsonb_build_object('res', 'ok');
  elsif p_res = 'bad' and a.bad < 2 then
    update nikah_age set bad = bad + 1, updated = now() where uid = p_uid;
    return jsonb_build_object('res', 'bad', 'left', 2 - a.bad);
  elsif p_res in ('bad', 'second') then
    update nikah_age set st = 'second', why = case when w <> '' then w else 'bad' end, bad = 0, updated = now() where uid = p_uid;
    return jsonb_build_object('res', 'second');
  end if;
  return jsonb_build_object('error', 'res');
end $$;

-- «Проверить иначе»: choose a time and leave a way to call. Also instead of a selfie.
create or replace function public.lm_nikah_age_call(p_uid uuid, p_token text, p_slot timestamptz, p_contact text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare a nikah_age; g text; c text := left(trim(coalesce(p_contact, '')), 80);
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select gender into g from nikah_profiles where uid = p_uid;
  if g is null then return 'profile'; end if;
  if length(c) < 4 then return 'contact'; end if;
  perform pg_advisory_xact_lock(hashtext('nk_age_slot'), hashtext(g));
  select * into a from nikah_age where uid = p_uid for update;
  if a.ok or a.st in ('no', 'desk_ok', 'desk_no') then return 'done'; end if;
  if a.st is distinct from 'call' or a.slot is distinct from p_slot then
    if not (p_slot = any (_lm_nk_age_slots(g))) then return 'busy'; end if;
  end if;
  insert into nikah_age(uid, st, why, slot, contact) values (p_uid, 'call', 'choice', p_slot, c)
    on conflict (uid) do update set st = 'call', why = case when nikah_age.why = '' then 'choice' else nikah_age.why end, slot = excluded.slot, contact = excluded.contact,
      told = false, soon = false, updated = now();
  return 'ok';
end $$;

-- ===== «Штаб»: the owner and the person of the team =====

-- She calls sisters. The owner calls brothers, and sisters only while nobody of the team works with Никах.
create or replace function public._lm_nk_age_mine(p_g text) returns boolean language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() then p_g = 'm' or not _lm_nk_deskon() else p_g = 'f' end;
$$;

create or replace function public.lm_nk_age_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare own boolean := _lm_is_admin();
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return _lm_nk_age_cfg() || jsonb_build_object('owner', own, 'desk', _lm_nk_deskon(),
    'n_ok', (select count(*) from nikah_age where ok and via = 'selfie'), 'n_call', (select count(*) from nikah_age where ok and via = 'call'),
    'n_no', (select count(*) from nikah_age where st = 'no'),
    'n_wait', (select count(*) from nikah_profiles p left join nikah_age a on a.uid = p.uid where p.active and not coalesce(a.ok, false) and coalesce(a.st, '') <> 'no'),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('no', n.no, 'g', p.gender, 'age', left(p.data->>'age', 3), 'country', p.data->>'country', 'st', a.st, 'why', a.why,
        'slot', a.slot, 'at', a.updated, 'mine', _lm_nk_age_mine(p.gender),
        'contact', case when a.st = 'call' and _lm_nk_age_mine(p.gender) then a.contact else '' end) order by a.st = 'no', a.st = 'second', a.slot nulls first), '[]'::jsonb)
      from nikah_age a join nikah_profiles p on p.uid = a.uid join nk_nums n on n.uid = a.uid
      where (a.st in ('second', 'call', 'desk_ok', 'desk_no') or (own and a.st = 'no')) and (own or p.gender = 'f')));
end $$;

-- The team: yes, no (then the owner decides), move. The owner: ok, no, move; move also gives a closed profile another chance.
create or replace function public.lm_nk_age_act(p_no bigint, p_act text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p nikah_profiles; a nikah_age; own boolean := _lm_is_admin();
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  p := _lm_nk_by_no(p_no);
  if p.uid is null then return jsonb_build_object('error', 'gone'); end if;
  select * into a from nikah_age where uid = p.uid for update;
  if a.uid is null then return jsonb_build_object('error', 'gone'); end if;
  if not own then
    if p.gender <> 'f' then return jsonb_build_object('error', 'own'); end if;
    if a.st <> 'call' or p_act not in ('yes', 'no', 'move') then return jsonb_build_object('error', 'moved'); end if;
    if p_act in ('yes', 'no') then
      update nikah_age set st = case p_act when 'yes' then 'desk_ok' else 'desk_no' end, contact = '', told = true, updated = now() where uid = p.uid;
      perform _lm_team_log('nikah', case p_act when 'yes' then 'возраст: документ видела, 18 есть' else 'возраст: 18 нет' end, 'П-' || p_no);
      return jsonb_build_object('ok', true);
    end if;
  elsif not (a.st in ('call', 'desk_ok', 'desk_no') or (a.st = 'no' and p_act = 'move')) or p_act not in ('ok', 'no', 'move') then return jsonb_build_object('error', 'moved');
  end if;
  if p_act = 'move' then
    update nikah_age set st = 'second', slot = null, contact = '', told = false, soon = false, updated = now() where uid = p.uid;
    perform _lm_mh_note(p.uid, 'nikah_help', case when a.st = 'no' then 'Возраст можно подтвердить ещё раз. Выбери время звонка: Никах, «Мой никах».' else 'Звонок для проверки возраста не состоялся. Выбери, пожалуйста, другое время: Никах, «Мой никах».' end,
      case when a.st = 'no' then 'You can confirm your age again. Please choose a time for the call: Nikah, «My nikah».' else 'The call to confirm your age did not happen. Please choose another time: Nikah, «My nikah».' end, null, false);
  elsif p_act = 'ok' then
    update nikah_age set ok = true, via = 'call', ok_at = now(), st = '', why = '', slot = null, contact = '', updated = now() where uid = p.uid;
    perform _lm_mh_note(p.uid, 'nikah_help', case when p.mh_ok then 'Возраст подтверждён, анкета снова в деле. Да облегчит Аллах тебе путь.' else 'Возраст подтверждён. Осталась проверка самой анкеты, мы напишем.' end,
      case when p.mh_ok then 'Your age is confirmed. May Allah make your path easy.' else 'Your age is confirmed. The profile itself is still being checked, we will write to you.' end, null, false);
  else
    update nikah_age set ok = false, st = 'no', slot = null, contact = '', due = null, updated = now() where uid = p.uid;
    update nikah_rooms set status = 'closed', closed_at = now(), closed_why = 'team' where status = 'open' and (m_uid = p.uid or f_uid = p.uid);
    update nikah_likes set status = 'no', updated = now() where status = 'new' and (from_uid = p.uid or to_uid = p.uid);
    perform _lm_mh_note(p.uid, 'nikah_age', 'Никах в Living Muslim открыт с 18 лет, поэтому анкету мы закрыли. Все остальные разделы открыты для тебя, как и раньше.',
      'Nikah in Living Muslim is for people of 18 and older, so we have closed the profile. All other sections stay open for you.', null, true);
  end if;
  perform _lm_team_log('nikah', case p_act when 'ok' then 'возраст подтверждён' when 'no' then 'возраст: анкета закрыта' else 'возраст: звонок перенесён' end, 'П-' || p_no);
  return jsonb_build_object('ok', true);
end $$;

-- The owner: on or off, the threshold, the hours of calls. Switched on: what is shown now stays for 14 days, the people are told.
create or replace function public.lm_nk_age_set(p_on boolean default null, p_th int default null, p_times text[] default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c jsonb; was boolean; u uuid; n int := 0;
begin
  if not _lm_is_admin() then return null; end if;
  c := _lm_nk_age_cfg(); was := (c->>'on')::boolean;
  if p_th is not null then
    if p_th not in (21, 23, 25) then return jsonb_build_object('error', 'th'); end if;
    c := c || jsonb_build_object('th', p_th);
  end if;
  if p_times is not null then
    if coalesce(array_length(p_times, 1), 0) not between 1 and 6 or exists (select 1 from unnest(p_times) x where x is null or x !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return jsonb_build_object('error', 'times'); end if;
    c := c || jsonb_build_object('times', to_jsonb(p_times));
  end if;
  if p_on is not null then c := c || jsonb_build_object('on', p_on); end if;
  if p_on and not was then
    -- the list is made while the check is still off: these are the profiles people see now
    for u in select p.uid from nikah_profiles p left join nikah_age a on a.uid = p.uid where _lm_nk_shown(p) and not coalesce(a.ok, false) and a.due is null loop
      insert into nikah_age(uid, due) values (u, now() + interval '14 days') on conflict (uid) do update set due = excluded.due;
      perform _lm_mh_note(u, 'nikah_help', 'В Никахе появилась проверка возраста: только для взрослых, с 18 лет. Пройди её за 14 дней, это одна минута: Никах, «Мой никах». Потом анкета без отметки будет скрыта, но не удалена.',
        'Nikah now has an age check: it is only for adults, from 18. Please pass it within 14 days, it takes a minute: Nikah, «My nikah». After that a profile without the mark is hidden, not deleted.', null, false);
      n := n + 1;
    end loop;
  end if;
  update mh_cfg set cfg = cfg || jsonb_build_object('nk_age', c) where id = 1;
  return jsonb_build_object('ok', true, 'told', n);
end $$;

-- The round of Мухтасиб, every 5 minutes: calls the caller has not heard about, and those that start within 20 minutes.
create or replace function public.lm_nk_age_round(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r record; l jsonb := '[]'::jsonb; m jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select coalesce(jsonb_agg(t.email), '[]'::jsonb) into m from lm_team t where t.active and t.role <> 'super' and (t.until is null or t.until > now()) and t.perms->>'nikahdesk' = 'do';
  for r in select a.uid, a.slot, a.st, a.told, p.gender g, left(p.data->>'age', 3) age from nikah_age a join nikah_profiles p on p.uid = a.uid
    where (a.st = 'call' and (not a.told or (not a.soon and a.slot between now() - interval '10 minutes' and now() + interval '20 minutes')))
      or (a.st in ('desk_ok', 'desk_no') and a.told) limit 30 for update of a loop
    if r.st = 'call' then
      l := l || jsonb_build_object('k', case when r.slot <= now() + interval '20 minutes' then 'soon' else 'new' end, 'g', r.g, 'age', r.age, 'slot', r.slot);
      update nikah_age set told = true, soon = soon or r.slot <= now() + interval '20 minutes' where uid = r.uid;
    else
      l := l || jsonb_build_object('k', r.st, 'g', r.g, 'age', r.age);
      update nikah_age set told = false where uid = r.uid;
    end if;
  end loop;
  return jsonb_build_object('list', l, 'members', m);
end $$;

-- ===== rights =====
do $$
declare s text;
begin
  for s in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in (
      '_lm_nk_age_cfg', '_lm_nk_age_pass', '_lm_nk_age_ok', '_lm_nk_age_note', '_lm_nk_age_slots', '_lm_nk_age_mine', 'lm_nikah_age', 'lm_nikah_age_start', 'lm_nikah_age_take',
      'lm_nikah_age_put', 'lm_nikah_age_call', 'lm_nk_age_list', 'lm_nk_age_act', 'lm_nk_age_set', 'lm_nk_age_round') loop
    execute format('revoke all on function %s from public, anon, authenticated', s);
  end loop;
end $$;
grant execute on function public.lm_nk_age_list(), public.lm_nk_age_act(bigint, text), public.lm_nk_age_set(boolean, int, text[]) to authenticated;
grant execute on function public.lm_nikah_age(uuid, text), public.lm_nikah_age_start(uuid, text), public.lm_nikah_age_take(uuid, text, text), public.lm_nikah_age_put(uuid, text, text, text, text),
  public.lm_nikah_age_call(uuid, text, timestamptz, text), public.lm_nk_age_round(text) to anon, authenticated;

select 'nikah-age ready' as status, (select cfg->'nk_age'->>'on' from public.mh_cfg where id = 1) as switched_on;
