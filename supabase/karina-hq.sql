-- «Штаб для сотрудника»: Карина ведёт соцсети и Никах (26.12.2026, макет /mnt/project-files/karina-hq/mockup.png утверждён).
-- 1) the whole room of Сафир opens to a person of the team with the right «safir» (the same functions, the same tabs);
-- 2) the desk of Никах: only what waits, without names, nicks and contacts (right «nikahdesk», off until the GDPR annex);
-- 3) one chat of the owner and the person, questions with an answer, tasks; the journal of what the person did.
-- Paste into Supabase → SQL Editor and press Run, after team.sql, all safir*.sql, muhtasib.sql, nikah-mh.sql, seek.sql.
-- Safe to run again. RUN IT AGAIN after any of those files: they define their functions anew, for the owner only.

-- ===== 1. rights =====

-- The owner, or a person of the team (signed in with a code in the last 30 days) whose right in the section is «do».
create or replace function public._lm_sec(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select _lm_is_admin() or (_lm_hq_fresh() and _lm_can(p_section, 'do'));
$$;
revoke all on function public._lm_sec(text) from public, anon, authenticated;

-- The same question from the server (api/_who_can.js), with the person's own sign-in.
create or replace function public.lm_can(p_section text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(_lm_sec(p_section), false); $$;
revoke all on function public.lm_can(text) from public, anon;
grant execute on function public.lm_can(text) to authenticated;

-- A signed-in person of the team who is not the owner (for the journal).
create or replace function public._lm_is_member() returns boolean
language sql stable security definer set search_path = public as $$ select _lm_me() <> '' and not _lm_is_admin(); $$;
revoke all on function public._lm_is_member() from public, anon, authenticated;

-- The functions of Сафир as they are in the base now, with one word changed: who may call them.
do $$
declare f text; d text; n int := 0;
begin
  foreach f in array array['lm_safir_state', 'lm_safir_act', 'lm_safir_edit', 'lm_safir_cfg_set', 'lm_safir_wr_list', 'lm_safir_wr_set',
    'lm_safir_grp_state', 'lm_safir_grp_set', 'lm_safir_grp_post', 'lm_safir_grp_cfg'] loop
    for d in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = f loop
      if d like '%not _lm_is_admin()%' then execute replace(d, 'not _lm_is_admin()', 'not _lm_sec(''safir'')'); end if;
      n := n + 1;
    end loop;
  end loop;
  if n < 10 then raise exception 'karina-hq: only % of 10 functions of Сафир found, run safir*.sql first', n; end if;
end $$;

-- The ready role «Соцсети и Никах».
alter table public.lm_team drop constraint if exists lm_team_role_check;
alter table public.lm_team add constraint lm_team_role_check check (role in ('super', 'country', 'mod', 'journalist', 'marketer', 'smm', 'dev', 'custom'));
do $$
declare d text := pg_get_functiondef('public.lm_team_put(text, text, text, text[], jsonb, int, text)'::regprocedure);
begin
  if d not like '%''smm''%' then d := replace(d, '''marketer'', ''dev''', '''marketer'', ''smm'', ''dev'''); execute d; end if;
  if d not like '%''smm''%' then raise exception 'karina-hq: lm_team_put has changed, the role was not added'; end if;
end $$;

-- ===== 2. the journal =====

create or replace function public._lm_safir_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare w text;
begin
  if not _lm_is_member() then return new; end if;
  if new.status is distinct from old.status then
    w := case
      when new.status = 'sched' then 'публикация: ' || to_char(new.at at time zone 'Europe/Amsterdam', 'DD.MM HH24:MI') || ' (' || array_to_string(new.plats, ', ') || ')'
      when old.status = 'sched' then 'публикация снята'
      when old.status = 'plan' and new.status = 'todo' then 'тема плана утверждена'
      when new.status = 'skip' then 'пост убран'
      else 'пост возвращён' end;
  elsif new.edited is distinct from old.edited then
    -- typing saves many times: one line for a post in ten minutes
    if exists (select 1 from lm_team_log where actor = _lm_me() and kind = 'safir' and what = 'пост изменён' and target like '#' || new.id || ' %' and at > now() - interval '10 minutes') then return new; end if;
    w := 'пост изменён';
  end if;
  if w is not null then perform _lm_team_log('safir', w, '#' || new.id || ' ' || new.topic); end if;
  return new;
end $$;
revoke all on function public._lm_safir_log() from public, anon, authenticated;
drop trigger if exists safir_items_log on public.safir_items;
create trigger safir_items_log after update on public.safir_items for each row execute function public._lm_safir_log();

create or replace function public._lm_safir_cfg_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare ks text;
begin
  if not _lm_is_member() then return new; end if;
  if new.tok is distinct from old.tok then perform _lm_team_log('safir', 'отключена соцсеть', coalesce((select string_agg(k, ', ') from jsonb_object_keys(old.tok) k where not new.tok ? k), '')); end if;
  -- the names of the settings only: the values may be keys of the networks
  select string_agg(k, ', ' order by k) into ks from (select jsonb_object_keys(new.cfg || old.cfg) k) x
    where new.cfg->k is distinct from old.cfg->k and not (k = 'apps' and old.cfg->k is null and new.cfg->k = '{}'::jsonb);
  if ks is not null then perform _lm_team_log('safir', 'настройки Сафира изменены', ks); end if;
  return new;
end $$;
revoke all on function public._lm_safir_cfg_log() from public, anon, authenticated;
drop trigger if exists safir_cfg_log on public.safir_cfg;
create trigger safir_cfg_log after update of cfg, tok on public.safir_cfg for each row execute function public._lm_safir_cfg_log();

create or replace function public._lm_safir_grp_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if _lm_is_member() and new.status is distinct from old.status and new.status = 'done' then
    perform _lm_team_log('safir', 'пост отправлен в группу', coalesce((select g.name from safir_groups g where g.id = new.gid), ''));
  end if;
  return new;
end $$;
revoke all on function public._lm_safir_grp_log() from public, anon, authenticated;
drop trigger if exists safir_grp_log on public.safir_grp_posts;
create trigger safir_grp_log after update on public.safir_grp_posts for each row execute function public._lm_safir_grp_log();

-- What the person did through the server (shoot, write, connect): api/_safir.js writes the line with the person's sign-in.
create or replace function public.lm_team_note(p_section text, p_what text, p_target text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_member() or p_section not in ('safir', 'nikahdesk') or not _lm_sec(p_section) then return false; end if;
  if (select count(*) from lm_team_log where actor = _lm_me() and at > now() - interval '1 hour') > 400 then return false; end if;
  perform _lm_team_log(case p_section when 'nikahdesk' then 'nikah' else p_section end, left(coalesce(p_what, ''), 160), p_target);
  return true;
end $$;
revoke all on function public.lm_team_note(text, text, text) from public, anon;
grant execute on function public.lm_team_note(text, text, text) to authenticated;

-- ===== 3. the desk of Никах =====

-- No way to find or write to the person: links, mails, nicks, phones and the name are cut out of the text.
create or replace function public._lm_nk_clean(p text, p_name text default '') returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(
    case when length(trim(coalesce(p_name, ''))) >= 2 then regexp_replace(coalesce(p, ''), regexp_replace(trim(p_name), '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g'), '[имя]', 'gi') else coalesce(p, '') end,
    '(https?://|www\.|t\.me/|wa\.me/)\S+', '[ссылка]', 'gi'),
    '\S+@\S+|@[A-Za-z0-9_.]{3,}', '[контакт]', 'g'),
    '\+?\d[\d\s().-]{6,}\d', '[телефон]', 'g');
$$;
revoke all on function public._lm_nk_clean(text, text) from public, anon, authenticated;

-- Only the owner decides these: a fake, a child, danger, fraud, anything urgent.
create or replace function public._lm_nk_own(i mh_items) returns boolean language sql immutable as $$
  select i.sev = 'urgent' or i.label in ('fake', 'child', 'danger', 'scam', 'sexual') or i.propose in ('fake', 'ban', 'ban_del', 'del', 'mute7') or coalesce(i.ctx->>'who', '') = 'me';
$$;
revoke all on function public._lm_nk_own(mh_items) from public, anon, authenticated;

create or replace function public.lm_nk_desk_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  return jsonb_build_object(
    'shown', (select count(*) from nikah_profiles where mh_ok and active),
    'shown_f', (select count(*) from nikah_profiles where mh_ok and active and gender = 'f'),
    'shown_m', (select count(*) from nikah_profiles where mh_ok and active and gender = 'm'),
    'new7', (select count(*) from nikah_profiles where created > now() - interval '7 days'),
    'ok7', (select count(*) from mh_items where src = 'nikah' and created > now() - interval '7 days' and (did = 'approved' or decision = 'ok')),
    'fix7', (select count(*) from mh_items where src = 'nikah' and created > now() - interval '7 days' and (did = 'held' or decision = 'fix')),
    'rep7', (select count(*) from mh_items where src = 'nikah_rep' and created > now() - interval '7 days'),
    'own', (select count(*) from mh_items i where i.status = 'wait' and i.src in ('nikah', 'nikah_rep') and _lm_nk_own(i)),
    'items', (select coalesce(jsonb_agg(x.v order by x.id desc), '[]'::jsonb) from (
      select i.id, jsonb_build_object('id', i.id, 'src', i.src, 'label', i.label, 'did', i.did, 'propose', i.propose, 'created', i.created,
        'g', coalesce(i.ctx->>'g', (select p.gender from nikah_profiles p where p.uid = i.who)), 'age', i.ctx#>>'{data,age}', 'country', i.ctx#>>'{data,country}',
        -- the text and the photo of a profile are only for the owner (Ильгиз 26.12.2026); she decides by the note of Мухтасиб
        't', case when _lm_is_admin() then _lm_nk_clean(left(coalesce(i.ctx->>'t', ''), 600), i.ctx->>'name') else '' end, 'reason', _lm_nk_clean(i.ctx->>'reason', i.ctx->>'name'),
        'note', _lm_nk_clean(i.note, i.ctx->>'name'), 'fix', _lm_nk_clean(i.fix, i.ctx->>'name'),
        'pic', case when _lm_is_admin() then (select p.pic_blur from nikah_profiles p where p.uid = i.who) end) v
      from mh_items i where i.status = 'wait' and i.src in ('nikah', 'nikah_rep') and not _lm_nk_own(i) order by i.id desc limit 60) x));
end $$;
revoke all on function public.lm_nk_desk_state() from public, anon;
grant execute on function public.lm_nk_desk_state() to authenticated;

-- The owner's lm_mh_decide as it is in the base now, without the question «are you the owner»: only for the desk below.
do $$
declare d text := pg_get_functiondef('public.lm_mh_decide(bigint, text, text)'::regprocedure); r text;
begin
  r := replace(d, 'FUNCTION public.lm_mh_decide(', 'FUNCTION public._lm_mh_decide_desk(');
  r := replace(r, 'if not _lm_is_admin() then return null; end if;', '');
  r := replace(r, ' · Ты: ', ' · Команда: ');
  if r = d or r like '%_lm_is_admin()%' or r not like '%_lm_mh_decide_desk(%' then raise exception 'karina-hq: lm_mh_decide has changed, look at this file'; end if;
  execute r;
end $$;
revoke all on function public._lm_mh_decide_desk(bigint, text, text) from public, anon, authenticated;

-- ok | fix (a profile), warn | restore (a complaint). Everything harder is the owner's.
create or replace function public.lm_nk_desk_decide(p_id bigint, p_act text, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i mh_items; r jsonb;
begin
  if not _lm_sec('nikahdesk') then return null; end if;
  select * into i from mh_items where id = p_id for update;
  if i.id is null or i.status <> 'wait' then return jsonb_build_object('error', 'gone'); end if;
  if i.src not in ('nikah', 'nikah_rep') or _lm_nk_own(i) then return jsonb_build_object('error', 'own'); end if;
  if not ((i.src = 'nikah' and p_act in ('ok', 'fix')) or (i.src = 'nikah_rep' and p_act in ('warn', 'restore'))) then return jsonb_build_object('error', 'act'); end if;
  r := _lm_mh_decide_desk(p_id, p_act, p_note);
  if r->>'ok' = 'true' and _lm_is_member() then
    perform _lm_team_log('nikah', case p_act when 'ok' then 'анкета одобрена' when 'fix' then 'анкета возвращена на правку' when 'warn' then 'жалоба: предупреждение' else 'жалоба: нарушения нет' end, '#' || p_id);
  end if;
  return r;
end $$;
revoke all on function public.lm_nk_desk_decide(bigint, text, text) from public, anon;
grant execute on function public.lm_nk_desk_decide(bigint, text, text) to authenticated;

-- ===== 4. the chat, questions and tasks: one room for the owner and each person =====

create table if not exists public.lm_desk_msgs (
  id bigserial primary key,
  member text not null references public.lm_team(email) on delete cascade,  -- whose room
  own boolean not null,                                                     -- written by the owner
  kind text not null default 'msg' check (kind in ('msg', 'ask')),
  body text not null check (length(body) between 1 and 2000),
  ref jsonb,                                                                -- {k: safir | nikah, id, t}: what the question is about
  ans text check (ans in ('yes', 'no', 'text')),
  ans_text text not null default '',
  ans_at timestamptz,
  seen timestamptz,                                                         -- the other side saw it (an answer: ans_seen)
  ans_seen timestamptz,
  pushed text not null default '',                                          -- '' | msg | ans: what was already pushed
  created timestamptz not null default now()
);
create index if not exists lm_desk_msgs_member on public.lm_desk_msgs (member, id desc);
create table if not exists public.lm_desk_tasks (
  id bigserial primary key,
  member text not null references public.lm_team(email) on delete cascade,
  own boolean not null,                                                     -- given by the owner
  t text not null check (length(t) between 1 and 400),
  due date,
  done timestamptz,
  created timestamptz not null default now()
);
create index if not exists lm_desk_tasks_member on public.lm_desk_tasks (member, id desc);
alter table public.lm_desk_msgs enable row level security;
alter table public.lm_desk_tasks enable row level security;
revoke all on public.lm_desk_msgs, public.lm_desk_tasks from public, anon, authenticated;
revoke all on sequence public.lm_desk_msgs_id_seq, public.lm_desk_tasks_id_seq from public, anon, authenticated;

-- Whose room the signed-in person may open: the owner any, a person only their own. null = none.
create or replace function public._lm_desk_of(p_member text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r lm_team;
begin
  if _lm_is_admin() then return (select email from lm_team where email = lower(coalesce(p_member, '')) and role <> 'super'); end if;
  select * into r from _lm_team_row();
  if r.email is null or not _lm_hq_fresh() then return null; end if;
  if p_member is not null and lower(p_member) <> r.email then return null; end if;
  return r.email;
end $$;
revoke all on function public._lm_desk_of(text) from public, anon, authenticated;

create or replace function public.lm_desk_get(p_member text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin();
begin
  if m is null then return null; end if;
  return jsonb_build_object('member', m, 'name', (select name from lm_team where email = m),
    'unread', (select count(*) from lm_desk_msgs where member = m and ((own <> sup and seen is null) or (own = sup and ans is not null and ans_seen is null))),
    'msgs', (select coalesce(jsonb_agg(to_jsonb(x) - 'member' - 'pushed' order by x.id), '[]'::jsonb) from (select * from lm_desk_msgs where member = m order by id desc limit 200) x),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(x) - 'member' order by x.done is not null, x.due nulls last, x.id), '[]'::jsonb) from (
      select * from lm_desk_tasks where member = m and (done is null or done > now() - interval '14 days') order by done is not null, id desc limit 100) x));
end $$;

create or replace function public.lm_desk_say(p_member text, p_body text, p_kind text default 'msg', p_ref jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin(); b text := left(trim(coalesce(p_body, '')), 2000); nid bigint; rf jsonb;
begin
  if m is null then return null; end if;
  if b = '' then return jsonb_build_object('error', 'empty'); end if;
  if (select count(*) from lm_desk_msgs where member = m and own = sup and created > now() - interval '1 hour') >= 120 then return jsonb_build_object('error', 'many'); end if;
  if jsonb_typeof(p_ref) = 'object' and p_ref->>'k' in ('safir', 'nikah') then
    rf := jsonb_build_object('k', p_ref->>'k', 'id', left(coalesce(p_ref->>'id', ''), 20), 't', left(coalesce(p_ref->>'t', ''), 160));
  end if;
  insert into lm_desk_msgs(member, own, kind, body, ref) values (m, sup, case when p_kind = 'ask' and not sup then 'ask' else 'msg' end, b, rf) returning id into nid;
  return jsonb_build_object('id', nid);
end $$;

-- The owner's answer to a question: yes, no or words.
create or replace function public.lm_desk_answer(p_id bigint, p_ans text, p_text text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() or p_ans not in ('yes', 'no', 'text') or (p_ans = 'text' and trim(coalesce(p_text, '')) = '') then return false; end if;
  update lm_desk_msgs set ans = p_ans, ans_text = left(trim(coalesce(p_text, '')), 2000), ans_at = now(), ans_seen = null, seen = coalesce(seen, now()), pushed = 'msg'
    where id = p_id and kind = 'ask' and ans is null;
  return found;
end $$;

create or replace function public.lm_desk_seen(p_member text default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin();
begin
  if m is null then return false; end if;
  update lm_desk_msgs set seen = now() where member = m and own <> sup and seen is null;
  if not sup then update lm_desk_msgs set ans_seen = now() where member = m and not own and ans is not null and ans_seen is null; end if;
  return true;
end $$;

-- add | done | undone | del. A person cannot delete a task the owner gave.
create or replace function public.lm_desk_task(p_member text, p_act text, p_id bigint default null, p_t text default '', p_due date default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin(); nid bigint; b text := left(trim(coalesce(p_t, '')), 400);
begin
  if m is null then return null; end if;
  if p_act = 'add' then
    if b = '' or (select count(*) from lm_desk_tasks where member = m and done is null) >= 100 then return jsonb_build_object('error', 'empty'); end if;
    insert into lm_desk_tasks(member, own, t, due) values (m, sup, b, p_due) returning id into nid;
    return jsonb_build_object('id', nid);
  elsif p_act in ('done', 'undone') then
    update lm_desk_tasks set done = case when p_act = 'done' then now() end where id = p_id and member = m returning id into nid;
    if nid is not null and not sup then perform _lm_team_log('desk', case when p_act = 'done' then 'дело сделано' else 'дело открыто снова' end, (select t from lm_desk_tasks where id = nid)); end if;
  elsif p_act = 'del' then
    delete from lm_desk_tasks where id = p_id and member = m and (sup or not own) returning id into nid;
  end if;
  return case when nid is null then jsonb_build_object('error', 'gone') else jsonb_build_object('id', nid) end;
end $$;

-- For «Решить» and the list of people: open questions, and how much is unread from each person.
create or replace function public.lm_desk_inbox() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'member', d.member, 'name', t.name, 'body', d.body, 'ref', d.ref, 'created', d.created) order by d.id), '[]'::jsonb)
      from lm_desk_msgs d join lm_team t on t.email = d.member where d.kind = 'ask' and d.ans is null),
    'unread', (select coalesce(jsonb_object_agg(member, n), '{}'::jsonb) from (select member, count(*) n from lm_desk_msgs where not own and seen is null group by member) x));
end $$;

-- One push for one message or answer (api/_desk.js): the caller must be who wrote it. Marks it, so it goes once.
create or replace function public.lm_desk_ping(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d lm_desk_msgs; sup boolean := _lm_is_admin(); st text;
begin
  select * into d from lm_desk_msgs where id = p_id for update;
  if d.id is null or _lm_desk_of(d.member) is null then return null; end if;
  st := case when d.own = sup then 'msg' when sup and d.ans is not null then 'ans' end;
  if st is null or d.pushed = st or d.pushed = 'ans' or greatest(d.created, coalesce(d.ans_at, d.created)) < now() - interval '10 minutes' then return null; end if;
  update lm_desk_msgs set pushed = st where id = d.id;
  return jsonb_build_object('to', case when sup then 'member' else 'owner' end, 'member', d.member, 'name', (select name from lm_team where email = d.member),
    'kind', d.kind, 'body', case when st = 'ans' then case d.ans when 'yes' then 'Да. ' when 'no' then 'Нет. ' else '' end || d.ans_text else d.body end, 'ans', st = 'ans');
end $$;

-- «Включить пуши»: this phone (already in push_subs) gets the messages of the room. The phone of one person at a time.
create table if not exists public.lm_desk_subs (
  endpoint text primary key,
  member text not null references public.lm_team(email) on delete cascade,
  at timestamptz not null default now()
);
alter table public.lm_desk_subs enable row level security;
revoke all on public.lm_desk_subs from public, anon, authenticated;
create or replace function public.lm_desk_push(p_endpoint text, p_on boolean default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare m text;
begin
  if not _lm_is_member() then return 'auth'; end if;
  m := _lm_desk_of(null);
  if m is null then return 'auth'; end if;
  if p_on is null then return case when exists (select 1 from lm_desk_subs where endpoint = p_endpoint and member = m) then 'ok' else 'off' end; end if;
  if p_on then
    if not exists (select 1 from push_subs where endpoint = p_endpoint) then return 'none'; end if;
    insert into lm_desk_subs(endpoint, member) values (p_endpoint, m) on conflict (endpoint) do update set member = excluded.member, at = now();
  else delete from lm_desk_subs where endpoint = p_endpoint and member = m; end if;
  return 'ok';
end $$;

-- The phones of a person of the team, for the server.
create or replace function public.lm_desk_phones(p_secret text, p_member text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    from lm_team t join lm_desk_subs d on d.member = t.email join push_subs s on s.endpoint = d.endpoint
    where t.email = lower(p_member) and t.active and (t.until is null or t.until > now()));
end $$;

-- What the people of the team did today (Amsterdam), for the evening digest of Хадиджа.
create or replace function public.lm_desk_day(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := date_trunc('day', now() at time zone 'Europe/Amsterdam') at time zone 'Europe/Amsterdam';
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(x.v order by x.name), '[]'::jsonb) from (
    select t.name, jsonb_build_object('name', t.name,
      'pub', (select coalesce(jsonb_agg(distinct regexp_replace(l.target, '^#\d+ ', '')), '[]'::jsonb) from lm_team_log l where l.actor = t.email and l.at >= d0 and l.kind = 'safir' and l.what like 'публикация: %'),
      'groups', (select count(*) from lm_team_log l where l.actor = t.email and l.at >= d0 and l.kind = 'safir' and l.what = 'пост отправлен в группу'),
      'nikah', (select count(*) from lm_team_log l where l.actor = t.email and l.at >= d0 and l.kind = 'nikah'),
      'done', (select count(*) from lm_desk_tasks k where k.member = t.email and k.done >= d0),
      'asks', (select count(*) from lm_desk_msgs m where m.member = t.email and m.kind = 'ask' and m.ans is null)) v
    from lm_team t where t.role <> 'super' and (exists (select 1 from lm_team_log l where l.actor = t.email and l.at >= d0 and l.kind in ('safir', 'nikah', 'desk'))
      or exists (select 1 from lm_desk_msgs m where m.member = t.email and m.kind = 'ask' and m.ans is null))) x);
end $$;

revoke all on function public.lm_desk_get(text), public.lm_desk_say(text, text, text, jsonb), public.lm_desk_answer(bigint, text, text), public.lm_desk_seen(text),
  public.lm_desk_task(text, text, bigint, text, date), public.lm_desk_inbox(), public.lm_desk_ping(bigint), public.lm_desk_push(text, boolean) from public, anon;
grant execute on function public.lm_desk_get(text), public.lm_desk_say(text, text, text, jsonb), public.lm_desk_answer(bigint, text, text), public.lm_desk_seen(text),
  public.lm_desk_task(text, text, bigint, text, date), public.lm_desk_inbox(), public.lm_desk_ping(bigint), public.lm_desk_push(text, boolean) to authenticated;
revoke all on function public.lm_desk_phones(text, text), public.lm_desk_day(text) from public;
grant execute on function public.lm_desk_phones(text, text), public.lm_desk_day(text) to anon, authenticated;

select 'karina-hq ready' as status;
