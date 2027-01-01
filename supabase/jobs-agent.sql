-- «Помощник ищет работу» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs/agent/mockup.png).
-- Юсуф (for sisters Марьям) leads the chat «Работа»: the first letter goes from the person's own mail, the employer answers to the
-- person's address at jobs.living-muslim.app, the helper retells it in the chat. Only the owner of the chat sees any of it.
-- Kept: the name, the address, the applications, the letters that came to that address and our answers to them.
-- «Удалить адрес и переписку», deleting the chat's helper or the account removes everything. A letter is kept at most 180 days.
-- Run after schema.sql, push.sql, chat.sql (push_subs.uid) and jobs-chat.sql. Safe to run again. Deletes nothing.

create table if not exists public.job_agent (
  uid uuid primary key references public.users(uid) on delete cascade,
  addr text not null unique check (addr ~ '^[a-z0-9]{2,16}\.[a-z0-9]{4}$'),
  name text not null default '',
  lang text not null default 'ru',
  created timestamptz not null default now()
);
create table if not exists public.job_apps (
  id bigserial primary key,
  uid uuid not null references public.job_agent(uid) on delete cascade,
  jid text not null,
  job jsonb not null,
  via text not null default 'mail',            -- 'mail' | 'site'
  st text not null default 'wait',             -- wait | talk | no | yes
  at timestamptz not null default now(),
  talk timestamptz,
  quiet_done boolean not null default false,
  eve_for timestamptz, hour_for timestamptz,   -- the interview the reminder was already sent for
  unique (uid, jid)
);
create table if not exists public.job_mail (
  id bigserial primary key,
  uid uuid not null references public.job_agent(uid) on delete cascade,
  app bigint references public.job_apps(id) on delete cascade,
  dir text not null check (dir in ('in', 'out')),
  ext text not null,                           -- the id at the mail service: never twice
  who text not null default '',
  subj text not null default '',
  body text not null default '',
  msgid text not null default '',
  files jsonb not null default '[]'::jsonb,    -- names only
  info jsonb not null default '{}'::jsonb,     -- the retelling
  at timestamptz not null default now(),
  unique (uid, ext)
);
create index if not exists job_mail_app on public.job_mail (app, id);
create index if not exists job_apps_wait on public.job_apps (at) where st = 'wait' and not quiet_done;
create index if not exists job_apps_talk on public.job_apps (talk) where st = 'talk';
alter table public.job_agent enable row level security;
alter table public.job_apps enable row level security;
alter table public.job_mail enable row level security;
revoke all on public.job_agent, public.job_apps, public.job_mail from anon, authenticated;
revoke all on sequence public.job_apps_id_seq, public.job_mail_id_seq from anon, authenticated;

create or replace function public._lm_ja_srv(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_secret = (select val from lm_config where key = 'push_secret'), false);
$$;
-- One message of the chat. `rows` is always there: an app of yesterday draws it.
create or replace function public._lm_ja_say(p_uid uuid, p_key text, p_body jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  insert into job_msgs (uid, key, body) values (p_uid, p_key, jsonb_build_object('n', 0, 'rows', '[]'::jsonb) || p_body) on conflict do nothing;
  delete from job_msgs where uid = p_uid and id not in (select id from job_msgs where uid = p_uid order by id desc limit 60);
end $$;
create or replace function public._lm_ja_today(p_uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from job_apps a join job_chat c on c.uid = a.uid
  where a.uid = p_uid and a.at >= date_trunc('day', now() at time zone c.tz) at time zone c.tz;
$$;

-- The helper as its owner sees it; null = not switched on (and the probe of the app with p_uid null).
create or replace function public.lm_ja(p_uid uuid, p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  return (select json_build_object('addr', g.addr, 'name', g.name, 'today', _lm_ja_today(g.uid),
    'apps', coalesce((select json_agg(json_build_object('id', x.id, 'jid', x.jid, 'job', x.job, 'via', x.via, 'st', x.st, 'at', x.at, 'talk', x.talk,
      'mail', (select max(m.id) from job_mail m where m.app = x.id and m.dir = 'in')) order by x.at desc)
      from (select * from job_apps a where a.uid = g.uid order by a.at desc limit 100) x), '[]'::json))
    from job_agent g where g.uid = p_uid);
end $$;

-- «Готово» of «О тебе»: the address is made once and stays; the name may change.
create or replace function public.lm_ja_set(p_uid uuid, p_token text, p_base text, p_name text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare b text := left(regexp_replace(lower(coalesce(p_base, '')), '[^a-z0-9]', '', 'g'), 16); abc text := 'abcdefghjkmnpqrstuvwxyz23456789'; a text; i int; n int := 0;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  if length(trim(coalesce(p_name, ''))) < 2 then return json_build_object('error', 'name'); end if;
  if length(b) < 2 then b := 'job'; end if;
  insert into job_chat (uid) values (p_uid) on conflict do nothing;
  if exists (select 1 from job_agent where uid = p_uid) then
    update job_agent set name = left(trim(p_name), 60), lang = case when p_lang = 'en' then 'en' else 'ru' end where uid = p_uid;
  else
    loop
      a := b || '.';
      for i in 1..4 loop a := a || substr(abc, 1 + (get_byte(gen_random_bytes(1), 0) % length(abc)), 1); end loop;
      begin
        insert into job_agent (uid, addr, name, lang) values (p_uid, a, left(trim(p_name), 60), case when p_lang = 'en' then 'en' else 'ru' end);
        exit;
      exception when unique_violation then n := n + 1; if n > 8 then return json_build_object('error', 'busy'); end if;
      end;
    end loop;
  end if;
  return lm_ja(p_uid, p_token);
end $$;

-- «Да, отправил», or a new state of an application. At most 10 new ones a day.
create or replace function public.lm_ja_app(p_uid uuid, p_token text, p_jid text, p_job jsonb, p_via text, p_st text, p_talk timestamptz) returns json
language plpgsql volatile security definer set search_path = public as $$
declare x job_apps;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return json_build_object('error', 'auth'); end if;
  perform 1 from job_agent where uid = p_uid for update;
  if not found then return json_build_object('error', 'off'); end if;
  if coalesce(p_st, 'wait') not in ('wait', 'talk', 'no', 'yes') or coalesce(length(p_jid), 0) not between 2 and 400 then return json_build_object('error', 'bad'); end if;
  select * into x from job_apps where uid = p_uid and jid = p_jid;
  if found then
    update job_apps set st = coalesce(p_st, st), talk = case when p_st = 'talk' then coalesce(p_talk, talk) else talk end where id = x.id;
    return lm_ja(p_uid, p_token);
  end if;
  if jsonb_typeof(p_job) is distinct from 'object' or length(p_job::text) > 6000 then return json_build_object('error', 'bad'); end if;
  if _lm_ja_today(p_uid) >= 10 then return json_build_object('error', 'limit'); end if;
  insert into job_apps (uid, jid, job, via) values (p_uid, p_jid, p_job, case when p_via = 'site' then 'site' else 'mail' end) returning * into x;
  perform _lm_ja_say(p_uid, 's:' || x.id, jsonb_build_object('k', 'sent', 'rows', jsonb_build_array(p_job), 'app', x.id, 'via', x.via));
  return lm_ja(p_uid, p_token);
end $$;

-- The letters of one application (or the one letter that fits none), whole.
create or replace function public.lm_ja_mail(p_uid uuid, p_token text, p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare a bigint;
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return null; end if;
  select app into a from job_mail where id = p_id and uid = p_uid;
  if not found then return null; end if;
  return (select json_agg(json_build_object('id', m.id, 'app', m.app, 'dir', m.dir, 'who', m.who, 'subj', m.subj, 'body', m.body, 'msgid', m.msgid, 'files', m.files, 'info', m.info, 'at', m.at) order by m.id)
    from job_mail m where m.uid = p_uid and case when a is null then m.id = p_id else m.app = a end);
end $$;

-- «Удалить адрес и переписку»: the address, the applications, the letters and what the helper said about them.
create or replace function public.lm_ja_del(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  delete from job_msgs where uid = p_uid and body->>'k' not in ('first', 'day');
  delete from job_agent where uid = p_uid;
  return true;
end $$;
-- «Удалить чат» takes the helper along.
create or replace function public.lm_job_chat_del(p_uid uuid, p_token text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_uid is null or not _lm_ok(p_uid, p_token) then return false; end if;
  delete from job_agent where uid = p_uid;
  delete from job_chat where uid = p_uid;
  return found;
end $$;

-- ===== the server (api/_jobsAgent.js) =====
-- Whose address is it, and what did they apply for? p_ext: a letter that is already here comes back as {seen}.
create or replace function public.lm_ja_whose(p_secret text, p_addr text, p_ext text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ja_srv(p_secret) then return null; end if;
  return (select json_build_object('uid', g.uid, 'name', g.name, 'lang', g.lang, 'tz', c.tz,
    'seen', exists (select 1 from job_mail m where m.uid = g.uid and m.ext = p_ext),
    'n', (select count(*) from job_mail m where m.uid = g.uid and m.dir = 'in' and m.at > now() - interval '1 day'),
    'apps', coalesce((select json_agg(json_build_object('id', a.id, 't', a.job->>'t', 'c', a.job->>'c', 'g', a.job->>'g', 's', a.job->>'s', 'st', a.st, 'at', a.at,
      'who', (select m.who from job_mail m where m.app = a.id and m.dir = 'in' order by m.id desc limit 1)) order by a.at desc)
      from (select * from job_apps x where x.uid = g.uid order by x.at desc limit 40) a), '[]'::json))
    from job_agent g join job_chat c on c.uid = g.uid where g.addr = lower(p_addr));
end $$;

-- A letter, in or out, with the message of the chat. False: it was here already. For a letter in, the phones to notify.
create or replace function public.lm_ja_put(p_secret text, p_uid uuid, p_m jsonb, p_st text, p_talk timestamptz) returns json
language plpgsql volatile security definer set search_path = public as $$
declare i bigint; a bigint; j jsonb;
begin
  if not _lm_ja_srv(p_secret) then return null; end if;
  select id, job into a, j from job_apps where id = (p_m->>'app')::bigint and uid = p_uid;
  insert into job_mail (uid, app, dir, ext, who, subj, body, msgid, files, info)
    values (p_uid, a, p_m->>'dir', left(p_m->>'ext', 200), left(coalesce(p_m->>'who', ''), 200), left(coalesce(p_m->>'subj', ''), 300), left(coalesce(p_m->>'body', ''), 20000),
      left(coalesce(p_m->>'msgid', ''), 400), coalesce(p_m->'files', '[]'::jsonb), coalesce(p_m->'info', '{}'::jsonb))
    on conflict do nothing returning id into i;
  if i is null then return json_build_object('ok', false); end if;
  if a is not null and p_st in ('talk', 'no', 'yes') then update job_apps set st = p_st, talk = case when p_st = 'talk' then coalesce(p_talk, talk) else talk end where id = a; end if;
  if p_m->>'dir' = 'in' then
    perform _lm_ja_say(p_uid, 'm:' || i, jsonb_build_object('k', 'reply', 'rows', case when j is null then '[]'::jsonb else jsonb_build_array(j) end, 'app', a, 'mail', i, 'info', p_m->'info', 'talk', p_talk));
  else
    perform _lm_ja_say(p_uid, 'y:' || i, jsonb_build_object('k', 'answered', 'rows', case when j is null then '[]'::jsonb else jsonb_build_array(j) end, 'app', a, 'mail', i,
      'files', jsonb_array_length(coalesce(p_m->'files', '[]'::jsonb)), 'talk', (select x.talk from job_apps x where x.id = a and x.st = 'talk' and x.talk > now())));
  end if;
  return json_build_object('ok', true, 'id', i, 'subs', case when p_m->>'dir' = 'in' then coalesce((select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs)) from push_subs s where s.uid = p_uid), '[]'::json) end);
end $$;

-- Once a minute: a week of silence, the evening before an interview (18:00 of the person's place), an hour before it. Old letters go.
create or replace function public.lm_ja_tick(p_secret text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r record; o jsonb := '[]'::jsonb; w text; k text;
begin
  if not _lm_ja_srv(p_secret) then return null; end if;
  delete from job_mail where at < now() - interval '180 days';
  for r in select a.*, c.tz, c.is_on, now() at time zone c.tz as l, a.talk at time zone c.tz as tl from job_apps a join job_chat c on c.uid = a.uid
    where (a.st = 'talk' and a.talk > now() and a.talk < now() + interval '36 hours' and (a.eve_for is distinct from a.talk or a.hour_for is distinct from a.talk))
       or (a.st = 'wait' and not a.quiet_done and c.is_on and a.at < now() - interval '7 days' and a.at > now() - interval '60 days')
    order by a.id limit 300 for update of a skip locked
  loop
    w := null;
    if r.st = 'talk' then
      if r.talk <= now() + interval '1 hour' then
        if r.hour_for is distinct from r.talk then w := 'hour'; update job_apps set hour_for = r.talk, eve_for = r.talk where id = r.id; end if;
      elsif r.eve_for is distinct from r.talk and r.l::time >= time '18:00' and r.tl::date = r.l::date + 1 then
        w := 'eve'; update job_apps set eve_for = r.talk where id = r.id;
      end if;
      k := w || ':' || r.id || ':' || extract(epoch from r.talk)::bigint;
    elsif r.l::time between time '10:00' and time '20:00' then
      w := 'quiet'; k := 'q:' || r.id; update job_apps set quiet_done = true where id = r.id;
    end if;
    if w is not null then
      perform _lm_ja_say(r.uid, k, jsonb_build_object('k', w, 'rows', jsonb_build_array(r.job), 'app', r.id, 'talk', r.talk));
      o := o || jsonb_build_object('k', w, 'job', jsonb_build_object('t', r.job->>'t', 'c', r.job->>'c', 'g', r.job->>'g', 'cat', r.job->'cat'), 'talk', r.talk, 'tz', r.tz,
        'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'prefs', s.prefs)) from push_subs s where s.uid = r.uid), '[]'::jsonb));
    end if;
  end loop;
  return o;
end $$;

-- The morning of a person with the helper has up to five vacancies (`ag`), of others three, as before.
create or replace function public.lm_job_chat_due(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select val from lm_config where key = 'push_secret') then return null; end if;
  return coalesce((select json_agg(x) from (
    select c.uid, c.a, l.d::date::text as day, (extract(epoch from (l.d::date + time '08:30') at time zone c.tz) * 1000)::bigint as at,
      exists (select 1 from job_agent g where g.uid = c.uid) as ag
    from job_chat c cross join lateral (select now() at time zone c.tz as d) l
    where c.is_on and l.d::time >= time '08:30' and l.d::time < time '10:30' and c.done is distinct from l.d::date
    order by c.done nulls first limit 200) x), '[]'::json);
end $$;

revoke all on function public._lm_ja_srv(text), public._lm_ja_say(uuid, text, jsonb), public._lm_ja_today(uuid) from public, anon, authenticated;
revoke all on function public.lm_ja(uuid, text), public.lm_ja_set(uuid, text, text, text, text), public.lm_ja_app(uuid, text, text, jsonb, text, text, timestamptz), public.lm_ja_mail(uuid, text, bigint),
  public.lm_ja_del(uuid, text), public.lm_job_chat_del(uuid, text), public.lm_ja_whose(text, text, text), public.lm_ja_put(text, uuid, jsonb, text, timestamptz), public.lm_ja_tick(text), public.lm_job_chat_due(text) from public;
grant execute on function public.lm_ja(uuid, text), public.lm_ja_set(uuid, text, text, text, text), public.lm_ja_app(uuid, text, text, jsonb, text, text, timestamptz), public.lm_ja_mail(uuid, text, bigint),
  public.lm_ja_del(uuid, text), public.lm_job_chat_del(uuid, text), public.lm_ja_whose(text, text, text), public.lm_ja_put(text, uuid, jsonb, text, timestamptz), public.lm_ja_tick(text), public.lm_job_chat_due(text) to anon, authenticated;
notify pgrst, 'reload schema';
