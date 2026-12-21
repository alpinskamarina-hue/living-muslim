-- «Мухтасиб · модератор», a team assistant of «Штаб» (07.12.2026, mockup /mnt/project-files/muhtasib approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again.
-- Needs admin.sql, push.sql (_lm_secret_ok), chat.sql, dm.sql, stories.sql, posts.sql, open-circles.sql, user-posts.sql,
-- nikah.sql + nikah-open.sql, guides.sql + guides2-legal.sql, sisters-circles.sql, halal.sql.
--
-- Мухтасиб reads complaints (circles, private messages, stories, posts, common dua, nikah profiles, guides), new nikah
-- profiles, guide and teacher applications, halal signs and new posts. The cron (api/push-tick.js → api/_muhtasib.js)
-- looks at them with plain code and Claude, and saves one row per case in mh_items.
-- HE NEVER PUNISHES: by himself he may only hide content until the owner decides, pass a clean case, put a nikah profile
-- on hold, close an obviously false complaint and confirm a halal sign that matches a known body (each switchable).
-- Block, «no writing for 7 days», deletion, «проверен» for guides and teachers and «фейк» are only the owner's tap.
-- Every person touched gets a polite notice with the reason and «Не согласен» (EU Digital Services Act, art. 17 and 20).

create table if not exists public.mh_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,   -- hired, off, auto {spam,nikah,halal,falsep}, rules [{id,t,on,at,from}], props [...], props_no [...], hist {}, limit
  st jsonb not null default '{}'::jsonb     -- last run, cursors of new posts and profiles, money spent this month, errors
);
insert into public.mh_cfg(id) values (1) on conflict do nothing;

-- One case. src: chat | dm | story | cpost | upost | dua | post (a new post he flagged himself) | nikah_rep | guide_rep
--               | nikah (a profile) | guide | teach | halal.
create table if not exists public.mh_items (
  id bigserial primary key,
  src text not null,
  ref text not null,
  who uuid,                                   -- the person the case is about (author, profile, applicant)
  by_uid uuid,                                -- who complained
  label text not null default '',             -- spam | rude | danger | scam | child | sexual | false | other | contact | fake | photo | docs | sign_ok | sign_doubt | ok
  sev text not null default 'wait' check (sev in ('urgent', 'wait', 'auto')),
  status text not null default 'wait' check (status in ('wait', 'done', 'auto')),
  did text not null default '',               -- what he did himself: hidden | passed | held | released | closed | confirmed
  note text not null default '',              -- his reasoning for the owner (ru)
  propose text not null default '',           -- the action he proposes: warn | mute7 | ban | ban_del | restore | false | ok | fix | fake | verify | sign_ok | sign_no
  fix text not null default '',               -- for «Вернуть на правку»: what the person should change (ru)
  ctx jsonb not null default '{}'::jsonb,     -- what the card shows (text, context without names, checks)
  backup jsonb,                               -- a hidden chat message, to give it back
  decision text,
  decided timestamptz,
  created timestamptz not null default now(),
  unique (src, ref)
);
create index if not exists mh_items_wait on public.mh_items (status, created desc);
create index if not exists mh_items_who on public.mh_items (who, created desc);

-- «Запрет писать» (until a date) and the block (until 'infinity'). Checked by triggers on every place people write.
create table if not exists public.mh_mutes (
  uid uuid primary key references public.users(uid) on delete cascade,
  until timestamptz not null,
  why text not null default '',
  item bigint,
  created timestamptz not null default now()
);

-- What the person sees: the reason, the decision, «Не согласен». Also «спасибо, мы разобрали жалобу» for who complained.
create table if not exists public.mh_notices (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  kind text not null,                          -- hidden | warn | mute7 | ban | del | nikah_fix | nikah_fake | ask_doc | thanks | nothing | appeal_ok | appeal_no
  ru text not null default '',
  en text not null default '',
  item bigint,
  can_appeal boolean not null default false,
  seen timestamptz,
  appeal text,
  appeal_at timestamptz,
  appeal_st text not null default '' check (appeal_st in ('', 'wait', 'ok', 'no')),
  pushed boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists mh_notices_uid on public.mh_notices (uid, created desc);
create index if not exists mh_notices_push on public.mh_notices (pushed) where not pushed;

-- A nikah profile Мухтасиб put on hold (not shown) until the person fixes it or the owner decides.
alter table public.nikah_profiles add column if not exists mh_hold boolean not null default false;

alter table public.mh_cfg enable row level security;
alter table public.mh_items enable row level security;
alter table public.mh_mutes enable row level security;
alter table public.mh_notices enable row level security;
revoke all on public.mh_cfg, public.mh_items, public.mh_mutes, public.mh_notices from anon, authenticated;

-- ---------- «Запрет писать»: every place people write ----------

create or replace function public._lm_mh_muted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.uid is not null and exists (select 1 from mh_mutes where uid = new.uid and until > now()) then
    if TG_TABLE_NAME = 'chat_msgs' and new.kind = 'event' then return new; end if;
    raise exception 'muted' using errcode = 'P0001', hint = 'mh';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['chat_msgs', 'circle_posts', 'user_posts', 'stories', 'common_dua'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists mh_muted on public.%I', t);
      execute format('create trigger mh_muted before insert on public.%I for each row execute function public._lm_mh_muted()', t);
    end if;
  end loop;
end $$;

-- ---------- helpers ----------

-- A notice for a person (both languages; the app shows the one of the phone).
create or replace function public._lm_mh_note(p_uid uuid, p_kind text, p_ru text, p_en text, p_item bigint, p_appeal boolean) returns bigint
language sql volatile security definer set search_path = public as $$
  insert into mh_notices(uid, kind, ru, en, item, can_appeal) select p_uid, p_kind, left(p_ru, 1200), left(p_en, 1200), p_item, p_appeal
  where p_uid is not null and exists (select 1 from users where uid = p_uid)
  returning id;
$$;

-- Where it happened, in words: «в круге «Бизнес · Мойка»», «в личных сообщениях»…
create or replace function public._lm_mh_where(p_src text, p_ctx jsonb, p_en boolean) returns text
language sql immutable as $$
  select case p_src
    when 'chat' then case when coalesce(p_ctx->>'circle', '') <> '' then (case when p_en then 'in the circle «' else 'в круге «' end) || (p_ctx->>'circle') || '»' else case when p_en then 'in a circle' else 'в круге' end end
    when 'dm' then case when p_en then 'in private messages' else 'в личных сообщениях' end
    when 'story' then case when p_en then 'in a story' else 'в сторис' end
    when 'cpost' then case when p_en then 'in a circle post' else 'в посте круга' end
    when 'upost' then case when p_en then 'in the Feed' else 'в Ленте' end
    when 'post' then case when p_en then 'in a post' else 'в посте' end
    when 'dua' then case when p_en then 'in the common dua' else 'в общих дуа' end
    when 'nikah_rep' then case when p_en then 'in your nikah profile' else 'в анкете никаха' end
    when 'nikah' then case when p_en then 'in your nikah profile' else 'в анкете никаха' end
    when 'guide_rep' then case when p_en then 'in your guide profile' else 'в анкете гида' end
    else '' end;
$$;

create or replace function public._lm_mh_reason(p_label text, p_en boolean) returns text
language sql immutable as $$
  select case p_label
    when 'spam' then case when p_en then 'advertising or spam' else 'реклама или спам' end
    when 'rude' then case when p_en then 'insults or rudeness to a member' else 'грубость или оскорбления в адрес участника' end
    when 'danger' then case when p_en then 'threats' else 'угрозы' end
    when 'scam' then case when p_en then 'collecting money or a link that is not checked' else 'сбор денег или ссылка без проверки' end
    when 'child' then case when p_en then 'content that may harm a child' else 'то, что может навредить ребёнку' end
    when 'sexual' then case when p_en then 'indecent content' else 'непристойное содержание' end
    when 'contact' then case when p_en then 'contacts in the text, bypassing the wali' else 'контакты в тексте в обход вали' end
    when 'fake' then case when p_en then 'signs of a fake profile' else 'признаки ненастоящей анкеты' end
    when 'photo' then case when p_en then 'the photo does not follow the rules' else 'фото не по правилам' end
    else case when p_en then 'a breach of the community rules' else 'нарушение правил сообщества' end end;
$$;

-- Hide the content of a case until the owner decides (or give it back). Chat messages: the text is kept in backup.
create or replace function public._lm_mh_hide(p_id bigint, p_hide boolean) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare it mh_items; m chat_msgs; pid bigint;
begin
  select * into it from mh_items where id = p_id;
  if it.id is null then return false; end if;
  if it.src = 'chat' then
    select * into m from chat_msgs where id = (it.ctx->>'msg')::bigint;
    if m.id is null then return false; end if;
    if p_hide then
      if m.kind <> 'text' or m.deleted then return false; end if;
      update mh_items set backup = jsonb_build_object('body', m.body, 'reacts', m.reacts) where id = p_id;
      update chat_msgs set deleted = true, body = '' where id = m.id;
    elsif it.backup is not null then
      update chat_msgs set deleted = false, body = coalesce(it.backup->>'body', ''), reacts = coalesce(it.backup->'reacts', '{}'::jsonb) where id = m.id;
      update mh_items set backup = null where id = p_id;
    end if;
    return true;
  end if;
  pid := nullif(regexp_replace(it.ref, '^[a-z]:', ''), '')::bigint;
  if it.src = 'cpost' or (it.src = 'post' and it.ref like 'c:%') then update circle_posts set hidden = p_hide where id = pid; return found; end if;
  if it.src = 'upost' or (it.src = 'post' and it.ref like 'u:%') then update user_posts set hidden = p_hide where id = pid; return found; end if;
  if it.src = 'dua' or (it.src = 'post' and it.ref like 'd:%') then update common_dua set hidden = p_hide where id = pid; return found; end if;
  return false;
exception when others then return false;
end $$;

-- The underlying complaints are answered (the old screens of «Вручную» stop counting them).
create or replace function public._lm_mh_close(p_id bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
declare it mh_items;
begin
  select * into it from mh_items where id = p_id;
  if it.src = 'dm' then update dm_reports set done = true where id = it.ref::bigint; end if;
  if it.src = 'nikah_rep' then update nikah_reports set status = 'done' where id = it.ref::uuid; end if;
  if it.src = 'guide_rep' then update umrah_guide_reports set done = true where id = it.ref::uuid; end if;
exception when others then null;
end $$;

-- ---------- the cron (api/_muhtasib.js), with the push secret ----------

-- Everything new to look at. Names never leave the base: people are «author», «reporter», «other», with gender.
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
    -- nikah profiles saved since the last look (each version is a case: ref = uid:updated)
    'nikah', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
      select p.uid::text || ':' || floor(extract(epoch from p.updated))::bigint::text ref, p.uid who, p.gender, p.about, p.data, p.contact, p.photo, p.mh_hold, p.active,
        case when p.pic is not null and length(p.pic) < 600000 then p.pic end pic,
        (p.pic is not null and exists (select 1 from nikah_profiles o where o.uid <> p.uid and o.pic is not null and md5(o.pic) = md5(p.pic))) dup,
        (select gender from users where uid = p.uid) g_user
      from nikah_profiles p
      where (p.active or p.mh_hold) and p.updated > now() - interval '30 days'
        and not exists (select 1 from mh_items i where i.src = 'nikah' and i.ref = p.uid::text || ':' || floor(extract(epoch from p.updated))::bigint::text)
      order by p.updated limit 6) x),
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

-- Save the cases of a round and do what he may do by himself. p_items: [{src, ref, who, by, label, sev, status, did, note,
-- propose, fix, ctx, act}] where act: hide | hold | release | close | confirm | ''.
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
    elsif act = 'hold' and it.src = 'nikah' then
      update nikah_profiles set mh_hold = true, active = false where uid = who;
      update mh_items set did = 'held' where id = nid;
      if it.fix <> '' then
        perform _lm_mh_note(who, 'nikah_fix',
          'Твою анкету никаха пока не показываем. Что поправить: ' || it.fix || ' После правки сохрани анкету, и мы проверим её снова.',
          'Your nikah profile is not shown for now. What to change: ' || it.fix || ' Save the profile after the change, and we will check it again.',
          nid, true);
      end if;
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

create or replace function public.lm_mh_save(p_secret text, p_st jsonb, p_cfg jsonb default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update mh_cfg set st = st || coalesce(p_st, '{}'::jsonb), cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  delete from mh_items where status <> 'wait' and created < now() - interval '180 days';
  delete from mh_notices where created < now() - interval '365 days';
  return true;
end $$;

-- Notices not yet pushed, with the person's phones (the cron sends a short push, the app shows the whole text).
create or replace function public.lm_mh_push_due(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'subs',
    (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) from push_subs s where s.uid = n.uid))), '[]'::jsonb)
  into out from (select * from mh_notices where not pushed and created > now() - interval '2 days' order by id limit 50) n;
  update mh_notices set pushed = true where not pushed;
  return out;
end $$;

-- ---------- the owner («Штаб» → Мухтасиб), checked by the signed-in email ----------

create or replace function public._lm_mh_view(p_days int) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'cfg', (select cfg - 'hist' from mh_cfg where id = 1),
    'st', (select st from mh_cfg where id = 1),
    'wait', (select coalesce(jsonb_agg(v order by v->>'sev' = 'urgent' desc, (v->>'id')::bigint desc), '[]'::jsonb) from (
      select to_jsonb(i) - 'backup' || jsonb_build_object(
        'who_nick', (select coalesce(nullif(nick, ''), '') from users where uid = i.who),
        'who_g', (select gender from users where uid = i.who),
        'by_g', (select gender from users where uid = i.by_uid),
        'reports', (select count(*) from mh_items j where j.who = i.who and j.who is not null and j.src in ('chat', 'dm', 'story', 'cpost', 'upost', 'dua', 'nikah_rep', 'guide_rep') and j.created > now() - interval '30 days'),
        'muted', (select until from mh_mutes m where m.uid = i.who and m.until > now()),
        -- a sister's photo reaches the owner only blurred
        'pic', case when i.src = 'nikah' then (select case when p.gender = 'f' then p.pic_blur else p.pic end from nikah_profiles p where p.uid = i.who) end) v
      from mh_items i where i.status = 'wait' order by i.id desc limit 120) w),
    'log', (select coalesce(jsonb_agg(to_jsonb(i) - 'backup' - 'ctx' || jsonb_build_object('t', left(coalesce(i.ctx->>'t', i.ctx->>'body', ''), 140)) order by i.id desc), '[]'::jsonb)
            from (select * from mh_items where status <> 'wait' and created > now() - make_interval(days => greatest(least(coalesce(p_days, 7), 60), 1)) order by id desc limit 200) i),
    'appeals', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'ru', n.ru, 'appeal', n.appeal, 'at', n.appeal_at, 'item', n.item,
                  'nick', (select nick from users where uid = n.uid), 'src', (select src from mh_items where id = n.item)) order by n.appeal_at), '[]'::jsonb)
                from mh_notices n where n.appeal_st = 'wait'),
    'mutes', (select coalesce(jsonb_agg(jsonb_build_object('uid', m.uid, 'until', m.until, 'why', m.why, 'nick', (select nick from users where uid = m.uid)) order by m.created desc), '[]'::jsonb)
              from mh_mutes m where m.until > now()),
    'day', (select jsonb_build_object(
              'seen', count(*), 'auto', count(*) filter (where status = 'auto'), 'hidden', count(*) filter (where did = 'hidden'),
              'closed', count(*) filter (where did = 'closed'), 'wait', (select count(*) from mh_items where status = 'wait'),
              'by', (select coalesce(jsonb_object_agg(src, n), '{}'::jsonb) from (select src, count(*) n from mh_items where created > now() - interval '24 hours' group by src) b))
            from mh_items where created > now() - interval '24 hours'));
$$;

create or replace function public.lm_mh_state(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_mh_view(p_days);
end $$;

-- «Нанять», pause, what he may do by himself (auto), his skills (rules), answers to his proposals, money limit.
create or replace function public.lm_mh_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  update mh_cfg set cfg = cfg || (coalesce(p_cfg, '{}'::jsonb) - 'hist') where id = 1 returning cfg - 'hist' into c;
  return c;
end $$;

-- The owner's decision on a case. One tap: the person gets the reason, who complained gets «разобрали».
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
      update nikah_profiles set mh_hold = false, active = true where uid = it.who and mh_hold;
    elsif p_act = 'fix' then
      update nikah_profiles set mh_hold = true, active = false where uid = it.who;
      perform _lm_mh_note(it.who, 'nikah_fix',
        'Твою анкету никаха пока не показываем. Что поправить: ' || coalesce(nullif(v_note, ''), nullif(it.fix, ''), 'убери из текста контакты и ссылки, их получит вали после «да».') || ' После правки сохрани анкету, и мы проверим её снова.',
        'Your nikah profile is not shown for now. Please change: ' || coalesce(nullif(v_note, ''), 'remove contacts and links from the text; the wali gets them after «yes».') || ' Save the profile after the change, and we will check it again.',
        p_id, true);
    elsif p_act = 'fake' then
      update nikah_profiles set mh_hold = true, active = false, open = false where uid = it.who;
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

-- «Не согласен»: the owner reads it and answers yes (the decision is undone) or no (it stays).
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
      if it.src = 'nikah' then update nikah_profiles set mh_hold = false, active = true where uid = n.uid; end if;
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

-- «Снять запрет» from the journal.
create or replace function public.lm_mh_unmute(p_uid uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  delete from mh_mutes where uid = p_uid;
  update users set dm_locked = false where uid = p_uid;
  perform _lm_mh_note(p_uid, 'appeal_ok', 'Ограничение снято, писать снова можно. Спасибо за терпение.', 'The restriction is lifted, you can write again. Thank you for your patience.', null, false);
  return true;
end $$;

-- ---------- the person (uid + token of the phone) ----------

create or replace function public.lm_mh_my(p_uid uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return jsonb_build_object(
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'ru', ru, 'en', en, 'at', created, 'can_appeal', can_appeal and appeal_st = '' and created > now() - interval '30 days',
                  'appeal_st', appeal_st) order by id desc), '[]'::jsonb)
                from (select * from mh_notices where uid = p_uid and (seen is null or (appeal_st = 'wait')) order by id desc limit 10) n),
    'muted', (select until from mh_mutes where uid = p_uid and until > now()));
end $$;

create or replace function public.lm_mh_seen(p_uid uuid, p_token text, p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  update mh_notices set seen = coalesce(seen, now()) where id = p_id and uid = p_uid;
  return found;
end $$;

create or replace function public.lm_mh_appeal(p_uid uuid, p_token text, p_id bigint, p_text text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  if length(trim(coalesce(p_text, ''))) < 3 then return false; end if;
  update mh_notices set appeal = left(trim(p_text), 600), appeal_at = now(), appeal_st = 'wait', seen = coalesce(seen, now())
    where id = p_id and uid = p_uid and can_appeal and appeal_st = '' and created > now() - interval '30 days';
  return found;
end $$;

-- ---------- rights ----------
revoke all on function public._lm_mh_muted(), public._lm_mh_note(uuid, text, text, text, bigint, boolean), public._lm_mh_hide(bigint, boolean),
  public._lm_mh_close(bigint), public._lm_mh_view(int) from public, anon, authenticated;
revoke all on function public.lm_mh_scan(text), public.lm_mh_put(text, jsonb), public.lm_mh_save(text, jsonb, jsonb), public.lm_mh_push_due(text),
  public.lm_mh_state(int), public.lm_mh_cfg_set(jsonb), public.lm_mh_decide(bigint, text, text), public.lm_mh_appeal_answer(bigint, boolean, text), public.lm_mh_unmute(uuid),
  public.lm_mh_my(uuid, text), public.lm_mh_seen(uuid, text, bigint), public.lm_mh_appeal(uuid, text, bigint, text) from public;
grant execute on function public.lm_mh_scan(text), public.lm_mh_put(text, jsonb), public.lm_mh_save(text, jsonb, jsonb), public.lm_mh_push_due(text),
  public.lm_mh_my(uuid, text), public.lm_mh_seen(uuid, text, bigint), public.lm_mh_appeal(uuid, text, bigint, text) to anon, authenticated;
grant execute on function public.lm_mh_state(int), public.lm_mh_cfg_set(jsonb), public.lm_mh_decide(bigint, text, text), public.lm_mh_appeal_answer(bigint, boolean, text), public.lm_mh_unmute(uuid) to authenticated;

select 'muhtasib ready' as result;
