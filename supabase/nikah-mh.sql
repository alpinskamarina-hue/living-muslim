-- «Мухтасиб утверждает анкеты никаха» (10.12.2026, mockup /mnt/project-files/nikah-muhtasib approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs muhtasib.sql, nikah.sql, nikah-open.sql,
-- nikah-share.sql, nikah-name.sql.
--
-- Before: a nikah profile was shown at once and Мухтасиб looked at it 5 minutes later.
-- Now: nobody sees a profile (catalogue «рядом», circles, trusted people, the share link) until Мухтасиб approved it by the
-- rules «можно / нельзя / к Ильгизу» (api/_muhtasibBase.js NK_RULES, editable in his room → «Анкеты»). Every change of
-- the text, the fields or the photo sends it to the check again. Only the wali sees it before (to confirm).
-- He approves and returns for a fix by himself; a fake, a child, a disputed fiqh question, a third failed fix and
-- «Не согласен» go to the owner through «Решить». Profiles shown before today stay shown; he reads each once.
-- «Интересна» opens after one's own profile is approved.

-- ---------- columns ----------
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'nikah_profiles' and column_name = 'mh_ok') then
    alter table public.nikah_profiles add column mh_ok boolean not null default false;      -- approved: may be shown
    alter table public.nikah_profiles add column mh_rechk boolean not null default false;   -- shown before 10.12: read once by the new rules
    -- the first run: what is shown now stays shown and waits for one reading
    update public.nikah_profiles set mh_ok = true, mh_rechk = true where active and not mh_hold;
  end if;
end $$;
alter table public.nikah_profiles add column if not exists mh_ok_at timestamptz;

-- The version of a profile Мухтасиб reads: uid:seconds of the last save.
create or replace function public._lm_nk_ver(p nikah_profiles) returns text
language sql immutable as $$ select p.uid::text || ':' || floor(extract(epoch from p.updated))::bigint::text; $$;

-- Any change of what people see (text, fields, photo, gender) → the check again.
create or replace function public._lm_nk_mh_reset() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.mh_ok := false; new.mh_rechk := false; return new; end if;
  if (new.about, new.data, new.pic, new.gender) is distinct from (old.about, old.data, old.pic, old.gender) then
    new.mh_ok := false; new.mh_rechk := false;
  end if;
  return new;
end $$;
drop trigger if exists nk_mh_reset on public.nikah_profiles;
create trigger nk_mh_reset before insert or update on public.nikah_profiles for each row execute function public._lm_nk_mh_reset();

-- ---------- who sees a profile: only approved ones ----------
create or replace function public._lm_nk_listed(p nikah_profiles) returns boolean
language sql stable as $$
  select p.open and p.active and p.mh_ok and (p.gender = 'm' or p.wali_ok or p.self_wali) and p.lat is not null and p.lng is not null;
$$;

create or replace function public._lm_nk_shown(p nikah_profiles) returns boolean
language sql stable as $$ select p.active and p.mh_ok and (p.gender = 'm' or p.wali_ok or p.self_wali); $$;

create or replace function public._lm_nk_sees(v uuid, o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from nikah_profiles p where p.uid = o and p.active and (p.gender = 'm' or p.wali_ok or p.self_wali) and v <> o
      and (p.mh_ok or v = p.wali)
      and not _lm_blocked(v, o)
      and (v = any(p.shared) or v = p.wali
        or exists (select 1 from members a join members b on b.code = a.code and b.uid = v where a.uid = o and a.code = any(p.circles)))
  );
$$;

create or replace function public.lm_nikah_mine2(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('self_wali', p.self_wali, 'open', p.open, 'photo', p.photo, 'pic', p.pic, 'contact', p.contact,
    'consent', p.consent is not null, 'place', p.lat is not null, 'listed', _lm_nk_listed(p),
    'mh', case when p.mh_ok then 'ok'
      when (select i.decision from mh_items i where i.src = 'nikah' and i.who = p.uid order by i.id desc limit 1) = 'fake' then 'fake'
      when p.mh_hold and exists (select 1 from mh_items i where i.src = 'nikah' and i.ref in (_lm_nk_ver(p), _lm_nk_ver(p) || ':r') and i.status <> 'wait') then 'hold' else 'wait' end,
    'mh_fix', case when not p.mh_ok and p.mh_hold then (select i.fix from mh_items i where i.src = 'nikah' and i.who = p.uid and i.fix <> '' order by i.id desc limit 1) end,
    'mh_at', p.updated)
    from nikah_profiles p where p.uid = p_uid);
end $$;

create or replace function public.lm_nikah_like(p_uid uuid, p_token text, p_to uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare me nikah_profiles; t nikah_profiles;
begin
  if not _lm_ok(p_uid, p_token) then return 'auth'; end if;
  select * into me from nikah_profiles where uid = p_uid;
  select * into t from nikah_profiles where uid = p_to;
  if me.uid is null or t.uid is null or me.gender = t.gender or _lm_blocked(p_uid, p_to) then return 'closed'; end if;
  if not me.mh_ok then return 'check'; end if;   -- «Интересна» opens after my own profile is approved
  if not ((_lm_nk_listed(t) and exists (select 1 from nikah_views v where v.viewer = p_uid and v.target = p_to)) or _lm_nk_sees(p_uid, p_to)) then return 'closed'; end if;
  if (select count(*) from nikah_likes where from_uid = p_uid and created > now() - interval '1 day') >= 10 then return 'limit'; end if;
  insert into nikah_likes (from_uid, to_uid) values (p_uid, p_to) on conflict (from_uid, to_uid) do nothing;
  return 'ok';
end $$;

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
  if not me.mh_ok then return 'check'; end if;
  if exists (select 1 from nikah_hidden h where h.viewer = t.uid and h.target = p_uid) then return 'closed'; end if;
  if (coalesce(me.data->>'wPoly', '') = 'second' and coalesce(t.data->>'wPoly', '') = 'no')
    or (coalesce(t.data->>'wPoly', '') = 'second' and coalesce(me.data->>'wPoly', '') = 'no') then return 'poly'; end if;
  if (select count(*) from nikah_likes where from_uid = p_uid and created > now() - interval '1 day') >= 10 then return 'limit'; end if;
  insert into nikah_likes (from_uid, to_uid) values (p_uid, t.uid) on conflict (from_uid, to_uid) do nothing;
  if found then update nikah_share set likes = likes + 1 where code = s.code; end if;
  return 'ok';
end $$;

-- ---------- Мухтасиб: what is new, what he did, the owner's decision ----------
create or replace function public.lm_mh_scan(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st jsonb; cfg jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select c.st, c.cfg into st, cfg from mh_cfg c where id = 1;
  return jsonb_build_object(
    'cfg', cfg, 'st', st,
    'wait', (select count(*) from mh_items where status = 'wait'),
    -- complaints on circle messages: the message and 10 before / 10 after
    'chat', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select r.id::text ref, m.id msg, m.uid who, r.by_uid by, r.reason, m.kind, coalesce(nullif(m.body, ''), r.body) body, m.deleted,
        (select gender from users where uid = m.uid) g_who, (select gender from users where uid = r.by_uid) g_by,
        (select title from circle_open o where o.code = m.code limit 1) circle,
        (select count(*) from chat_reports r2 where r2.msg_id = m.id) n,
        (select count(*) from mh_items i where i.who = m.uid and i.decision in ('warn', 'mute7', 'ban', 'ban_del') ) past,
        (select coalesce(jsonb_agg(jsonb_build_object('w', case when c.uid = m.uid then 'author' when c.uid = r.by_uid then 'reporter' else 'other' end,
                 'g', (select gender from users where uid = c.uid), 'k', c.kind, 't', left(c.body, 400), 'me', c.id = m.id) order by c.id), '[]'::jsonb)
           from (select * from chat_msgs c where c.code = m.code and c.id between m.id - 400 and m.id + 400 and not (c.deleted and c.id <> m.id)
                 and c.kind in ('text', 'voice') order by abs(c.id - m.id) limit 21) c) around
      from chat_reports r join chat_msgs m on m.id = r.msg_id
      where r.created > now() - interval '14 days' and not exists (select 1 from mh_items i where i.src = 'chat' and i.ref = r.id::text)
        and not exists (select 1 from mh_items i where i.src = 'chat' and (i.ctx->>'msg')::bigint = m.id)
      order by r.id limit 25) x),
    'dm', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select r.id::text ref, r.who, r.by_uid by, r.reason, r.msgs,
        (select gender from users where uid = r.who) g_who, (select gender from users where uid = r.by_uid) g_by,
        (select count(*) from mh_items i where i.who = r.who and i.decision in ('warn', 'mute7', 'ban', 'ban_del')) past
      from dm_reports r where not r.done and r.created > now() - interval '14 days'
        and not exists (select 1 from mh_items i where i.src = 'dm' and i.ref = r.id::text) order by r.id limit 15) x),
    'story', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select r.id::text ref, r.story, coalesce(s.uid, r.author) who, r.by_uid by, r.reason, coalesce(s.body, r.body) body, s.kind, s.card
      from story_reports r left join stories s on s.id = r.story
      where r.created > now() - interval '14 days' and not exists (select 1 from mh_items i where i.src = 'story' and i.ref = r.id::text) order by r.id limit 15) x),
    'cpost', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select p.id::text ref, p.uid who, (select r.uid from circle_post_reports r where r.post_id = p.id order by r.created limit 1) by, p.body, p.link, p.reports n, p.hidden
      from circle_posts p where p.reports > 0 and p.uid is not null and not exists (select 1 from mh_items i where i.src = 'cpost' and i.ref = p.id::text)
      order by p.id limit 15) x),
    'upost', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select p.id::text ref, p.uid who, (select r.uid from user_post_reports r where r.post_id = p.id order by r.created limit 1) by, p.body, p.reports n, p.hidden, p.photo
      from user_posts p where p.reports > 0 and not exists (select 1 from mh_items i where i.src = 'upost' and i.ref = p.id::text)
      order by p.id limit 15) x),
    'dua', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select d.id::text ref, d.uid who, (select r.uid from common_dua_reports r where r.id = d.id limit 1) by, d.body, d.reports n, d.hidden
      from common_dua d where d.reports > 0 and not exists (select 1 from mh_items i where i.src = 'dua' and i.ref = d.id::text)
      order by d.id limit 15) x),
    'nikah_rep', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select r.id::text ref, r.target who, r.from_uid by, r.reason, p.gender, p.about, p.data, p.contact
      from nikah_reports r left join nikah_profiles p on p.uid = r.target
      where r.status = 'new' and not exists (select 1 from mh_items i where i.src = 'nikah_rep' and i.ref = r.id::text) order by r.created limit 15) x),
    'guide_rep', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select r.id::text ref, r.guide who, r.uid by, r.text reason, g.about, g.kind
      from umrah_guide_reports r left join umrah_guides g on g.uid = r.guide
      where not r.done and not exists (select 1 from mh_items i where i.src = 'guide_rep' and i.ref = r.id::text) order by r.created limit 15) x),
    -- new posts and common dua since the last round (plain code looks for links, phones, money)
    'posts', jsonb_build_object(
      'c', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'who', uid, 'body', left(body, 1500), 'link', link) order by id), '[]'::jsonb)
            from (select * from circle_posts where uid is not null and id > coalesce((st->>'cp')::bigint, 0) and not hidden order by id limit 200) p),
      'u', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'who', uid, 'body', left(body, 1500)) order by id), '[]'::jsonb)
            from (select * from user_posts where id > coalesce((st->>'up')::bigint, 0) and not hidden order by id limit 200) p),
      'd', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'who', uid, 'body', left(body, 600)) order by id), '[]'::jsonb)
            from (select * from common_dua where id > coalesce((st->>'du')::bigint, 0) and not hidden order by id limit 200) p),
      'max', jsonb_build_object('c', (select max(id) from circle_posts), 'u', (select max(id) from user_posts), 'd', (select max(id) from common_dua))),
    -- nikah profiles not approved yet (each saved version is a case: ref = uid:updated), and the ones shown before
    -- 10.12.2026 that he reads once by the new rules (ref = uid:updated:r)
    'nikah', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select _lm_nk_ver(p) || case when p.mh_ok then ':r' else '' end ref, p.uid who, p.gender, p.about, p.data, p.contact, p.photo, p.mh_hold, p.active,
        p.mh_ok as rechk,
        case when p.pic is not null and length(p.pic) < 600000 then p.pic end pic,
        (p.pic is not null and exists (select 1 from nikah_profiles o where o.uid <> p.uid and o.pic is not null and md5(o.pic) = md5(p.pic))) dup,
        (select gender from users where uid = p.uid) g_user,
        (select count(*) from mh_items i where i.src = 'nikah' and i.who = p.uid and (i.did = 'held' or i.decision = 'fix') and i.created > now() - interval '30 days') fixes
      from nikah_profiles p
      where (p.active or p.mh_hold) and (not p.mh_ok or p.mh_rechk)
        and not exists (select 1 from mh_items i where i.src = 'nikah' and i.ref = _lm_nk_ver(p) || ':r')
        and (p.mh_ok or not exists (select 1 from mh_items i where i.src = 'nikah' and i.ref = _lm_nk_ver(p)))
      order by p.mh_ok, p.updated limit 8) x),
    'guide', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select g.uid::text || ':' || floor(extract(epoch from g.updated))::bigint::text ref, g.uid who, g.name, g.kind, g.place, g.license, g.lic_until, g.about, g.years, g.sisters,
        (select name from users where uid = g.uid) uname, (select gender from users where uid = g.uid) g_user,
        case when length(coalesce(g.license_photo, '')) between 1 and 900000 then g.license_photo end license_photo,
        case when length(coalesce(g.diploma_photo, '')) between 1 and 900000 then g.diploma_photo end diploma_photo,
        (select count(*) from umrah_guide_reviews v where v.guide = g.uid) reviews
      from umrah_guides g where g.status = 'pending'
        and not exists (select 1 from mh_items i where i.src = 'guide' and i.ref = g.uid::text || ':' || floor(extract(epoch from g.updated))::bigint::text)
      order by g.updated limit 3) x),
    'teach', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select t.uid::text || ':' || floor(extract(epoch from t.created))::bigint::text ref, t.uid who, t.subjects, t.ref ref_person, t.about,
        (select name from users where uid = t.uid) uname, (select gender from users where uid = t.uid) g_user,
        case when length(coalesce(t.proof, '')) between 1 and 900000 then t.proof end proof
      from teachers t where t.status = 'pending'
        and not exists (select 1 from mh_items i where i.src = 'teach' and i.ref = t.uid::text || ':' || floor(extract(epoch from t.created))::bigint::text)
      order by t.created limit 3) x),
    'halal', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select s.code ref, max(s.name) name, count(*) signs,
        coalesce((select p.ingredients from lm_halal_products p where p.code = s.code), '') ingredients,
        (select jsonb_agg(encode(t.photo, 'base64')) from (select photo from lm_halal_signs where code = s.code and photo is not null and length(photo) < 500000 order by created desc limit 2) t) photos
      from lm_halal_signs s
      where not exists (select 1 from lm_halal_review r where r.code = s.code) and not exists (select 1 from mh_items i where i.src = 'halal' and i.ref = s.code)
      group by s.code order by max(s.created) limit 5) x));
end $$;

create or replace function public.lm_mh_put(p_secret text, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; nid bigint; it mh_items; done_n int := 0; ids jsonb := '[]'::jsonb; who uuid; byu uuid; act text; en boolean := false;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 200 loop
    who := nullif(x->>'who', '')::uuid; byu := nullif(x->>'by', '')::uuid; act := coalesce(x->>'act', '');
    insert into mh_items(src, ref, who, by_uid, label, sev, status, did, note, propose, fix, ctx)
    values (left(x->>'src', 12), left(x->>'ref', 80), who, byu, left(coalesce(x->>'label', ''), 16),
            case when x->>'sev' in ('urgent', 'wait', 'auto') then x->>'sev' else 'wait' end,
            case when x->>'status' in ('wait', 'done', 'auto') then x->>'status' else 'wait' end,
            left(coalesce(x->>'did', ''), 16), left(coalesce(x->>'note', ''), 900), left(coalesce(x->>'propose', ''), 16),
            left(coalesce(x->>'fix', ''), 400), coalesce(x->'ctx', '{}'::jsonb))
    on conflict (src, ref) do nothing returning id into nid;
    if nid is null then continue; end if;
    select * into it from mh_items where id = nid;
    ids := ids || jsonb_build_object('id', nid, 'src', it.src, 'sev', it.sev, 'status', it.status, 'label', it.label);
    if act = 'hide' then
      if _lm_mh_hide(nid, true) then
        update mh_items set did = 'hidden' where id = nid;
        perform _lm_mh_note(who, 'hidden',
          'Мы временно скрыли твоё сообщение ' || _lm_mh_where(it.src, it.ctx, false) || '. Причина: ' || _lm_mh_reason(it.label, false) || '. Его проверит человек из команды, и мы напишем, что решили.',
          'We have hidden your message ' || _lm_mh_where(it.src, it.ctx, true) || ' for now. Reason: ' || _lm_mh_reason(it.label, true) || '. A person from the team will check it, and we will tell you the decision.',
          nid, true);
      end if;
    elsif act in ('', 'release') and it.src = 'nikah' and it.label = 'ok' and it.status = 'auto' and not coalesce((x->>'keep')::boolean, false) then
      -- the round of the code before 10.12 passes a clean profile without «approve»: the same as approve
      update nikah_profiles p set mh_ok = true, mh_ok_at = now(), mh_rechk = false, active = case when p.mh_hold then true else p.active end, mh_hold = false
        where p.uid = who and split_part(it.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2);
      if found then update mh_items set did = 'approved' where id = nid; end if;
    elsif act = 'hold' and it.src = 'nikah' then
      -- not shown, the person is told what to change
      update nikah_profiles set mh_hold = true, active = false, mh_ok = false, mh_rechk = false where uid = who;
      update mh_items set did = 'held' where id = nid;
      if it.fix <> '' then
        perform _lm_mh_note(who, 'nikah_fix',
          'Твою анкету никаха пока не показываем. Что поправить: ' || it.fix || ' Остальное в анкете хорошо. После правки сохрани анкету, и мы проверим её снова.',
          'Your nikah profile is not shown for now. What to change: ' || coalesce(nullif(it.ctx->>'fix_en', ''), it.fix) || ' The rest of the profile is fine. Save the profile after the change, and we will check it again.',
          nid, true);
      end if;
    elsif act = 'approve' and it.src = 'nikah' then
      -- only the version he read: a profile changed since then waits for the next round
      update nikah_profiles p set mh_ok = true, mh_ok_at = now(), mh_rechk = false, active = case when p.mh_hold then true else p.active end, mh_hold = false
        where p.uid = who and split_part(it.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2);
      if found then
        update mh_items set did = 'approved' where id = nid;
        if it.ref not like '%:r' then
          perform _lm_mh_note(who, 'nikah_ok',
            'Твоя анкета никаха одобрена. Теперь её видят ' || case when (select gender from nikah_profiles where uid = who) = 'f' then 'братья' else 'сёстры' end || ' поблизости и твои круги. Да облегчит Аллах тебе путь.',
            'Your nikah profile is approved. Now ' || case when (select gender from nikah_profiles where uid = who) = 'f' then 'brothers' else 'sisters' end || ' nearby and your circles can see it. May Allah make your path easy.',
            nid, false);
        end if;
      end if;
    elsif act = 'hold_q' and it.src = 'nikah' then
      -- shown before, now doubtful (a fake, a child): hidden until the owner decides, no notice yet
      update nikah_profiles set mh_ok = false, mh_rechk = false where uid = who;
      update mh_items set did = 'hidden' where id = nid;
    elsif act = 'rechecked' and it.src = 'nikah' then
      update nikah_profiles set mh_rechk = false where uid = who;
    elsif act = 'release' and it.src = 'nikah' then
      update nikah_profiles set mh_hold = false, active = true where uid = who and mh_hold;
      if found then update mh_items set did = 'released' where id = nid; end if;
    elsif act = 'close' then
      perform _lm_mh_close(nid);
      update mh_items set did = 'closed', decision = 'false', decided = now() where id = nid;
      perform _lm_mh_note(byu, 'nothing',
        'Спасибо, что написал(а). Мы разобрали жалобу и не нашли нарушения правил. Если что-то повторится, напиши снова.',
        'Thank you for writing. We looked at the complaint and found no breach of the rules. If it happens again, write to us again.',
        nid, false);
    elsif act = 'confirm' and it.src = 'halal' then
      insert into lm_halal_review(code, ok, by) values (it.ref, true, 'muhtasib') on conflict (code) do nothing;
      update mh_items set did = 'confirmed' where id = nid;
    end if;
    done_n := done_n + 1;
  end loop;
  return jsonb_build_object('n', done_n, 'items', ids);
end $$;

create or replace function public.lm_mh_decide(p_id bigint, p_act text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare it mh_items; w_ru text; w_en text; r_ru text; r_en text; key text; h jsonb; cnt int; c jsonb; until_d text; v_note text := left(coalesce(p_note, ''), 400);
begin
  if not _lm_is_admin() then return null; end if;
  select * into it from mh_items where id = p_id;
  if it.id is null then return jsonb_build_object('error', 'gone'); end if;
  if p_act = 'later' then
    update mh_items set ctx = ctx || jsonb_build_object('later', now()) where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  w_ru := _lm_mh_where(it.src, it.ctx, false); w_en := _lm_mh_where(it.src, it.ctx, true);
  r_ru := _lm_mh_reason(it.label, false); r_en := _lm_mh_reason(it.label, true);

  if it.src in ('chat', 'dm', 'story', 'cpost', 'upost', 'dua', 'post', 'nikah_rep', 'guide_rep') then
    if p_act in ('restore', 'false') then
      perform _lm_mh_hide(p_id, false);
      if it.did = 'hidden' then
        perform _lm_mh_note(it.who, 'restore', 'Мы проверили и вернули твоё сообщение ' || w_ru || '. Прости за неудобство.',
          'We checked and restored your message ' || w_en || '. Sorry for the trouble.', p_id, false);
      end if;
      perform _lm_mh_note(it.by_uid, 'nothing', 'Спасибо, что написал(а). Мы разобрали жалобу и не нашли нарушения правил.',
        'Thank you for writing. We looked at the complaint and found no breach of the rules.', p_id, false);
    elsif p_act in ('warn', 'mute7', 'ban', 'ban_del', 'del') then
      if p_act in ('del', 'ban_del') or it.did = 'hidden' then
        -- the content stays hidden for good
        perform _lm_mh_hide(p_id, true);
        if p_act in ('del', 'ban_del') then update mh_items set backup = null where id = p_id; end if;
        if it.src = 'story' then delete from stories where id = (it.ctx->>'story')::bigint; end if;
        if it.src = 'nikah_rep' and p_act in ('del', 'ban_del') then update nikah_profiles set active = false, open = false where uid = it.who; end if;
        if it.src = 'guide_rep' and p_act in ('del', 'ban_del') then update umrah_guides set paused = true where uid = it.who; end if;
      end if;
      if p_act = 'mute7' then
        insert into mh_mutes(uid, until, why, item) values (it.who, now() + interval '7 days', it.label, p_id)
          on conflict (uid) do update set until = greatest(mh_mutes.until, excluded.until), why = excluded.why, item = excluded.item;
        until_d := to_char((now() + interval '7 days') at time zone 'Europe/Amsterdam', 'DD.MM');
      elsif p_act in ('ban', 'ban_del') then
        insert into mh_mutes(uid, until, why, item) values (it.who, 'infinity', it.label, p_id)
          on conflict (uid) do update set until = 'infinity', why = excluded.why, item = excluded.item;
        update users set dm_locked = true where uid = it.who;
      end if;
      perform _lm_mh_note(it.who, p_act,
        case p_act
          when 'warn' then 'Предупреждение: ' || w_ru || ' было ' || r_ru || '. Пожалуйста, соблюдай правила сообщества. «Лучшие из вас — те, у кого лучший нрав» (Бухари).'
          when 'mute7' then 'Писать в кругах, ленте и личных сообщениях нельзя 7 дней, до ' || until_d || '. Причина: ' || r_ru || ' ' || w_ru || '. Читать можно. «Лучшие из вас — те, у кого лучший нрав» (Бухари).'
          when 'del' then 'Твоё сообщение ' || w_ru || ' удалено. Причина: ' || r_ru || '.'
          else 'Твой аккаунт больше не может писать в Living Muslim. Причина: ' || r_ru || ' ' || w_ru || '. Если считаешь это ошибкой, нажми «Не согласен».' end
          || case when v_note <> '' then ' ' || v_note else '' end,
        case p_act
          when 'warn' then 'A warning: ' || w_en || ' there was ' || r_en || '. Please follow the community rules. «The best of you are those best in character» (Bukhari).'
          when 'mute7' then 'You cannot write in circles, the Feed and private messages for 7 days, until ' || until_d || '. Reason: ' || r_en || ' ' || w_en || '. You can still read. «The best of you are those best in character» (Bukhari).'
          when 'del' then 'Your message ' || w_en || ' was removed. Reason: ' || r_en || '.'
          else 'Your account can no longer write in Living Muslim. Reason: ' || r_en || ' ' || w_en || '. If you think this is a mistake, press «I disagree».' end,
        p_id, true);
      perform _lm_mh_note(it.by_uid, 'thanks', 'Спасибо, что написал(а). Мы разобрали твою жалобу и приняли меры. Подробности о другом человеке мы не раскрываем.',
        'Thank you for writing. We looked at your complaint and took action. We do not share details about the other person.', p_id, false);
    else
      return jsonb_build_object('error', 'act');
    end if;
    perform _lm_mh_close(p_id);

  elsif it.src = 'nikah' then
    if p_act = 'ok' then
      -- «Одобрить» shows only the version on the card; a newer one is read again by Мухтасиб
      if not exists (select 1 from nikah_profiles p where p.uid = it.who and split_part(it.ref, ':', 2) = split_part(_lm_nk_ver(p), ':', 2)) then
        return jsonb_build_object('error', 'changed');
      end if;
      update nikah_profiles p set mh_ok = true, mh_ok_at = now(), mh_rechk = false, active = case when p.mh_hold then true else p.active end, mh_hold = false where p.uid = it.who;
      if it.ref not like '%:r' then
        perform _lm_mh_note(it.who, 'nikah_ok', 'Твоя анкета никаха одобрена. Теперь её видят поблизости и твои круги. Да облегчит Аллах тебе путь.',
          'Your nikah profile is approved. Now people nearby and your circles can see it. May Allah make your path easy.', p_id, false);
      end if;
    elsif p_act = 'fix' then
      update nikah_profiles set mh_hold = true, active = false, mh_ok = false, mh_rechk = false where uid = it.who;
      if v_note <> '' then update mh_items set fix = v_note where id = p_id; end if;
      perform _lm_mh_note(it.who, 'nikah_fix',
        'Твою анкету никаха пока не показываем. Что поправить: ' || coalesce(nullif(v_note, ''), nullif(it.fix, ''), 'убери из текста контакты и ссылки, их получит вали после «да».') || ' После правки сохрани анкету, и мы проверим её снова.',
        'Your nikah profile is not shown for now. Please change: ' || coalesce(nullif(v_note, ''), 'remove contacts and links from the text; the wali gets them after «yes».') || ' Save the profile after the change, and we will check it again.',
        p_id, true);
    elsif p_act = 'fake' then
      update nikah_profiles set mh_hold = true, active = false, open = false, mh_ok = false, mh_rechk = false where uid = it.who;
      perform _lm_mh_note(it.who, 'nikah_fake',
        'Мы не можем показывать твою анкету никаха: ' || r_ru || '. Если это ошибка, нажми «Не согласен» и напиши, как подтвердить анкету.',
        'We cannot show your nikah profile: ' || r_en || '. If this is a mistake, press «I disagree» and tell us how to confirm it.', p_id, true);
    else return jsonb_build_object('error', 'act'); end if;

  elsif it.src in ('guide', 'teach') then
    if p_act = 'verify' or p_act = 'reject' then
      if it.src = 'guide' then
        update umrah_guides set status = case when p_act = 'verify' then 'ok' else 'no' end, note = left(coalesce(v_note, ''), 300), decided = now(),
          checks = coalesce(it.ctx->'checks_map', checks), diploma_photo = null, license_photo = null where uid = it.who;
      else
        update teachers set status = case when p_act = 'verify' then 'ok' else 'no' end, checked = now() where uid = it.who;
      end if;
    elsif p_act = 'ask' then
      perform _lm_mh_note(it.who, 'ask_doc',
        'Чтобы закончить проверку, нам нужен ещё документ: ' || coalesce(nullif(v_note, ''), nullif(it.fix, ''), 'чёткое фото лицензии или диплома, где видно имя.') || ' Его можно добавить в своей анкете.',
        'To finish the check we need one more document: ' || coalesce(nullif(v_note, ''), 'a clear photo of the licence or diploma with your name.') || ' You can add it in your profile.',
        p_id, false);
    else return jsonb_build_object('error', 'act'); end if;

  elsif it.src = 'halal' then
    if p_act not in ('sign_ok', 'sign_no') then return jsonb_build_object('error', 'act'); end if;
    insert into lm_halal_review(code, ok, by) values (it.ref, p_act = 'sign_ok', lower(coalesce(auth.jwt() ->> 'email', '')))
      on conflict (code) do update set ok = excluded.ok, by = excluded.by, at = now();
  else
    return jsonb_build_object('error', 'src');
  end if;

  update mh_items set status = 'done', decision = p_act, decided = now(), note = case when v_note <> '' then it.note || ' · Ты: ' || v_note else it.note end where id = p_id;

  -- Learning: the same decision for the same kind of case three times → he proposes it as a skill.
  if p_act not in ('later') and it.label <> '' then
    key := it.src || ':' || it.label || ':' || p_act;
    select cfg into c from mh_cfg where id = 1;
    h := coalesce(c->'hist', '{}'::jsonb);
    cnt := coalesce((h->>key)::int, 0) + 1;
    h := h || jsonb_build_object(key, cnt);
    if cnt = 3 and not exists (select 1 from jsonb_array_elements(coalesce(c->'props', '[]'::jsonb)) p where p->>'id' = key)
       and not exists (select 1 from jsonb_array_elements(coalesce(c->'rules', '[]'::jsonb)) r where r->>'from' = key) then
      c := jsonb_set(c, '{props}', coalesce(c->'props', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'id', key, 'at', now(), 'src', it.src, 'label', it.label, 'act', p_act)));
    end if;
    update mh_cfg set cfg = jsonb_set(c, '{hist}', h) where id = 1;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.lm_mh_appeal_answer(p_id bigint, p_ok boolean, p_text text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n mh_notices; it mh_items;
begin
  if not _lm_is_admin() then return false; end if;
  select * into n from mh_notices where id = p_id;
  if n.id is null then return false; end if;
  update mh_notices set appeal_st = case when p_ok then 'ok' else 'no' end where id = p_id;
  select * into it from mh_items where id = n.item;
  if p_ok then
    delete from mh_mutes where uid = n.uid and (item = n.item or n.kind in ('mute7', 'ban'));
    if n.kind = 'ban' then update users set dm_locked = false where uid = n.uid; end if;
    if it.id is not null then
      perform _lm_mh_hide(it.id, false);
      if it.src = 'nikah' then update nikah_profiles set mh_hold = false, active = true, mh_ok = true, mh_ok_at = now(), mh_rechk = false where uid = n.uid; end if;
      update mh_items set decision = coalesce(decision, '') || '→appeal_ok' where id = it.id;
    end if;
    perform _lm_mh_note(n.uid, 'appeal_ok', 'Мы перечитали и согласны с тобой: решение отменено. Прости за неудобство.' || case when coalesce(p_text, '') <> '' then ' ' || left(p_text, 400) else '' end,
      'We read it again and agree with you: the decision is cancelled. Sorry for the trouble.', n.item, false);
  else
    perform _lm_mh_note(n.uid, 'appeal_no', 'Мы перечитали твой ответ. Решение остаётся в силе.' || case when coalesce(p_text, '') <> '' then ' ' || left(p_text, 400) else '' end,
      'We read your answer again. The decision stays.', n.item, false);
  end if;
  return true;
end $$;

-- Every round: profiles waiting longer than 15 minutes (he is paused, out of money or failing → Хадиджа tells the owner),
-- and «Проверка займёт чуть дольше обычного» to people whose profile waits for the owner more than 24 hours.
create or replace function public.lm_mh_nk_tick(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n_slow int := 0; r record;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for r in select i.id, i.who from mh_items i where i.src = 'nikah' and i.status = 'wait' and i.created < now() - interval '24 hours' and i.ref not like '%:r'
      and not exists (select 1 from mh_notices n where n.item = i.id and n.kind = 'nikah_slow') limit 20 loop
    perform _lm_mh_note(r.who, 'nikah_slow', 'Проверка твоей анкеты займёт чуть дольше обычного. Пока её никто не видит. Мы напишем, как только решим.',
      'The check of your profile takes a bit longer than usual. Nobody sees it for now. We will write as soon as it is decided.', r.id, false);
    n_slow := n_slow + 1;
  end loop;
  return jsonb_build_object('slow', n_slow, 'alarm', (select st->>'nk_alarm' from mh_cfg where id = 1),
    'stuck', (select count(*) from nikah_profiles p where (p.active or p.mh_hold) and not p.mh_ok and p.updated < now() - interval '15 minutes'
      and not exists (select 1 from mh_items i where i.src = 'nikah' and i.ref in (_lm_nk_ver(p), _lm_nk_ver(p) || ':r'))));
end $$;

-- «Штаб» → Мухтасиб → «Анкеты»: counts, the list, how long a check takes.
create or replace function public.lm_mh_nikah(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(least(coalesce(p_days, 7), 60), 1);
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'ok', (select count(*) from mh_items where src = 'nikah' and created > now() - make_interval(days => d) and (did = 'approved' or decision = 'ok')),
    'fix', (select count(*) from mh_items where src = 'nikah' and created > now() - make_interval(days => d) and (did = 'held' or decision = 'fix')),
    'owner', (select count(*) from mh_items where src = 'nikah' and status = 'wait'),
    'queue', (select count(*) from nikah_profiles p where (p.active or p.mh_hold) and not p.mh_ok
      and not exists (select 1 from mh_items i where i.src = 'nikah' and i.ref in (_lm_nk_ver(p), _lm_nk_ver(p) || ':r'))),
    'rechk', (select count(*) from nikah_profiles where mh_ok and mh_rechk and active),
    'shown', (select count(*) from nikah_profiles where mh_ok and active),
    'avg_min', (select round(avg(extract(epoch from (i.created - to_timestamp(split_part(i.ref, ':', 2)::bigint)))) / 60.0)::int from mh_items i
      where i.src = 'nikah' and i.ref ~ '^[0-9a-f-]{36}:[0-9]+$' and i.created > now() - make_interval(days => d)),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status, 'did', i.did, 'decision', i.decision, 'label', i.label, 'sev', i.sev,
        'note', i.note, 'fix', i.fix, 'propose', i.propose, 'created', i.created, 'rechk', i.ref like '%:r',
        'g', coalesce(i.ctx->>'g', (select gender from nikah_profiles p where p.uid = i.who)), 'age', i.ctx->'data'->>'age', 'city', i.ctx->'data'->>'city',
        'name', i.ctx->>'name', 't', left(coalesce(i.ctx->>'t', ''), 200)) order by i.id desc), '[]'::jsonb)
      from (select * from mh_items where src = 'nikah' and created > now() - make_interval(days => d) order by id desc limit 60) i));
end $$;

revoke all on function public._lm_nk_ver(nikah_profiles), public._lm_nk_mh_reset() from public, anon, authenticated;
revoke all on function public.lm_mh_nk_tick(text), public.lm_mh_nikah(int) from public;
grant execute on function public.lm_mh_nk_tick(text) to anon, authenticated;
grant execute on function public.lm_mh_nikah(int) to authenticated;

select 'nikah-mh ready' as result,
  (select count(*) from public.nikah_profiles where mh_ok) as shown_now,
  (select count(*) from public.nikah_profiles where not mh_ok and (active or mh_hold)) as wait_check;
