-- «Идеи» (26.12.2026, Ильгиз; макет /mnt/project-files/karina-hq/idei/maket.png утверждён): the owner and a person of the
-- team both add ideas (words, voice, photos, documents, a date), and each idea has its own talk.
-- «Берём в работу» is the owner's: the idea becomes a task of the person with the same date.
-- Paste into Supabase → SQL Editor and press Run, after karina-hq.sql and desk-files.sql. Safe to run again. It only adds.
-- Who may open what is decided by _lm_desk_of, as for the chat.
-- Also: an answer to one message (re) and a smile on it (rx), in the chat and in the ideas.

alter table public.lm_desk_msgs add column if not exists re bigint; -- answers this message of the same room
alter table public.lm_desk_msgs add column if not exists rx jsonb;  -- {o: smile of the owner, m: of the person}

create table if not exists public.lm_desk_ideas (
  id bigserial primary key,
  member text not null references public.lm_team(email) on delete cascade,  -- whose room
  own boolean not null,                                                     -- added by the owner
  t text not null check (length(t) between 1 and 200),
  body text not null default '' check (length(body) <= 4000),
  due date,
  st text not null default 'talk' check (st in ('talk', 'go', 'done', 'later')),
  task bigint references public.lm_desk_tasks(id) on delete set null,
  seen timestamptz,                                                         -- the other side opened it
  pushed boolean not null default false,
  reminded date,                                                            -- for which date the reminder went
  created timestamptz not null default now(),
  upd timestamptz not null default now()
);
create index if not exists lm_desk_ideas_member on public.lm_desk_ideas (member, upd desc);
create index if not exists lm_desk_ideas_task on public.lm_desk_ideas (task);
create table if not exists public.lm_desk_idea_msgs (
  id bigserial primary key,
  idea bigint not null references public.lm_desk_ideas(id) on delete cascade,
  own boolean not null,
  k text not null default 'msg' check (k in ('msg', 'top', 'sys')),         -- top: material of the idea itself; sys: what was decided
  body text not null check (length(body) between 1 and 2000),
  att jsonb,                                                                -- att, re, rx: as in lm_desk_msgs
  re bigint,
  rx jsonb,
  seen timestamptz,
  pushed boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists lm_desk_idea_msgs_idea on public.lm_desk_idea_msgs (idea, id);
create table if not exists public.lm_desk_idea_files (
  id bigint primary key references public.lm_desk_idea_msgs(id) on delete cascade,
  mime text not null,
  data bytea not null
);
alter table public.lm_desk_idea_files alter column data set storage external;
alter table public.lm_desk_ideas enable row level security;
alter table public.lm_desk_idea_msgs enable row level security;
alter table public.lm_desk_idea_files enable row level security;
revoke all on public.lm_desk_ideas, public.lm_desk_idea_msgs, public.lm_desk_idea_files from public, anon, authenticated;
revoke all on sequence public.lm_desk_ideas_id_seq, public.lm_desk_idea_msgs_id_seq from public, anon, authenticated;

-- The idea, if the signed-in person may open it.
create or replace function public._lm_idea(p_id bigint) returns lm_desk_ideas
language plpgsql stable security definer set search_path = public as $$
declare i lm_desk_ideas;
begin
  select * into i from lm_desk_ideas where id = p_id;
  if i.id is null or _lm_desk_of(i.member) is distinct from i.member then return null; end if;
  return i;
end $$;

create or replace function public._lm_idea_note(p_idea bigint, p_k text, p_body text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  insert into lm_desk_idea_msgs(idea, own, k, body) values (p_idea, _lm_is_admin(), p_k, left(p_body, 2000)) returning id into nid;
  update lm_desk_ideas set upd = now() where id = p_idea;
  return nid;
end $$;

-- All ideas of a room: new first, then what is being talked about, taken, put off, done.
create or replace function public.lm_ideas(p_member text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin();
begin
  if m is null then return null; end if;
  return (select coalesce(jsonb_agg(x.v order by (x.v->>'new')::boolean desc, x.n, x.upd desc), '[]'::jsonb) from (
    select i.upd, array_position(array['talk', 'go', 'later', 'done'], i.st) n,
      jsonb_build_object('id', i.id, 'own', i.own, 't', i.t, 'body', i.body, 'due', i.due, 'st', i.st, 'created', i.created,
        'new', (i.own <> sup and i.seen is null) or exists (select 1 from lm_desk_idea_msgs s where s.idea = i.id and s.k <> 'top' and s.own <> sup and s.seen is null),
        'n', (select count(*) from lm_desk_idea_msgs s where s.idea = i.id and s.k = 'msg'),
        'top', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'att', s.att) order by s.id), '[]'::jsonb) from lm_desk_idea_msgs s where s.idea = i.id and s.k = 'top')) v
    from (select * from lm_desk_ideas where member = m order by upd desc limit 300) i) x);
end $$;

-- One idea with its talk.
create or replace function public.lm_idea_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id);
begin
  if i.id is null then return null; end if;
  return jsonb_build_object('id', i.id, 'member', i.member, 'own', i.own, 't', i.t, 'body', i.body, 'due', i.due, 'st', i.st, 'task', i.task is not null, 'created', i.created,
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'att', s.att) order by s.id), '[]'::jsonb) from lm_desk_idea_msgs s where s.idea = i.id and s.k = 'top'),
    'msgs', (select coalesce(jsonb_agg(to_jsonb(s) - 'idea' - 'pushed' order by s.id), '[]'::jsonb) from (select * from lm_desk_idea_msgs where idea = i.id and k <> 'top' order by id desc limit 300) s));
end $$;

create or replace function public.lm_idea_seen(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id); sup boolean := _lm_is_admin();
begin
  if i.id is null then return false; end if;
  if i.own <> sup then update lm_desk_ideas set seen = now() where id = i.id and seen is null; end if;
  update lm_desk_idea_msgs set seen = now() where idea = i.id and own <> sup and seen is null;
  return true;
end $$;

-- How many ideas have something new, by person (a person of the team: only their own room).
create or replace function public.lm_ideas_new() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare sup boolean := _lm_is_admin(); m text;
begin
  if not sup then m := _lm_desk_of(null); if m is null then return null; end if; end if;
  return (select coalesce(jsonb_object_agg(member, n), '{}'::jsonb) from (
    select i.member, count(*) n from lm_desk_ideas i where (sup or i.member = m)
      and ((i.own <> sup and i.seen is null) or exists (select 1 from lm_desk_idea_msgs s where s.idea = i.id and s.k <> 'top' and s.own <> sup and s.seen is null)) group by i.member) x);
end $$;

create or replace function public.lm_idea_add(p_member text, p_t text, p_body text default '', p_due date default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin(); b text := left(trim(coalesce(p_t, '')), 200); nid bigint;
begin
  if m is null then return null; end if;
  if b = '' then return jsonb_build_object('error', 'empty'); end if;
  if (select count(*) from lm_desk_ideas where member = m and own = sup and created > now() - interval '1 day') >= 60 then return jsonb_build_object('error', 'many'); end if;
  insert into lm_desk_ideas(member, own, t, body, due) values (m, sup, b, left(trim(coalesce(p_body, '')), 4000), p_due) returning id into nid;
  if not sup then perform _lm_team_log('desk', 'новая идея', b); end if;
  return jsonb_build_object('id', nid);
end $$;

create or replace function public.lm_idea_say(p_id bigint, p_body text, p_re bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id); b text := left(trim(coalesce(p_body, '')), 2000); nid bigint;
begin
  if i.id is null then return null; end if;
  if b = '' then return jsonb_build_object('error', 'empty'); end if;
  if (select count(*) from lm_desk_idea_msgs where idea = i.id and own = _lm_is_admin() and created > now() - interval '1 hour') >= 120 then return jsonb_build_object('error', 'many'); end if;
  nid := _lm_idea_note(i.id, 'msg', b);
  update lm_desk_idea_msgs set re = p_re where id = nid and exists (select 1 from lm_desk_idea_msgs x where x.id = p_re and x.idea = i.id);
  return jsonb_build_object('id', nid);
end $$;

-- A voice message, a photo or a document. The checks of a file live in one place, lm_desk_file_send: it takes the file,
-- and in the same transaction the message moves from the chat into the idea, so the chat never shows it.
create or replace function public.lm_idea_file_send(p_id bigint, p_att jsonb, p_b64 text, p_body text default '', p_top boolean default false, p_re bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id); sup boolean := _lm_is_admin(); r jsonb; old bigint; nid bigint;
begin
  if i.id is null then return null; end if;
  if p_top and (i.own <> sup or (select count(*) from lm_desk_idea_msgs where idea = i.id and k = 'top') >= 12) then return jsonb_build_object('error', 'many'); end if;
  if (select coalesce(sum(length(f.data)), 0) from lm_desk_idea_files f join lm_desk_idea_msgs s on s.id = f.id join lm_desk_ideas d on d.id = s.idea
      where d.member = i.member and s.own = sup and s.created > now() - interval '1 day') > 200000000 then return jsonb_build_object('error', 'day'); end if;
  r := lm_desk_file_send(case when sup then i.member end, p_att, p_b64, p_body);
  if r is null or r ? 'error' then return r; end if;
  old := (r->>'id')::bigint;
  insert into lm_desk_idea_msgs(idea, own, k, body, att, re) select i.id, own, case when p_top then 'top' else 'msg' end, body, att, (select x.id from lm_desk_idea_msgs x where x.id = p_re and x.idea = i.id) from lm_desk_msgs where id = old returning id into nid;
  insert into lm_desk_idea_files(id, mime, data) select nid, mime, data from lm_desk_files where id = old;
  delete from lm_desk_msgs where id = old;
  update lm_desk_ideas set upd = now() where id = i.id;
  return jsonb_build_object('id', nid);
end $$;

create or replace function public.lm_idea_file(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i lm_desk_ideas;
begin
  i := _lm_idea((select idea from lm_desk_idea_msgs where id = p_id));
  if i.id is null then return null; end if;
  return (select jsonb_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) from lm_desk_idea_files where id = p_id);
end $$;

-- talk | go | later | done: the decision (the owner; a person may only finish what is taken).
-- due: the date, both. edit: words, who wrote them. del: the owner, or who wrote it.
create or replace function public.lm_idea_set(p_id bigint, p_act text, p_v jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id); sup boolean := _lm_is_admin(); nid bigint; d date; b text; tk bigint;
begin
  if i.id is null then return null; end if;
  if p_act in ('talk', 'go', 'later', 'done') then
    if not sup and not (p_act = 'done' and i.st = 'go') then return jsonb_build_object('error', 'owner'); end if;
    if i.st = p_act then return jsonb_build_object('id', i.id); end if;
    update lm_desk_ideas set st = p_act where id = i.id;
    nid := _lm_idea_note(i.id, 'sys', case p_act when 'go' then 'Берём в работу' when 'later' then 'Отложили' when 'done' then 'Готово' else 'Снова обсуждаем' end);
    if p_act = 'go' then
      if i.task is null then
        insert into lm_desk_tasks(member, own, t, due) values (i.member, true, i.t, i.due) returning id into tk;
        update lm_desk_ideas set task = tk where id = i.id;
      else update lm_desk_tasks set done = null where id = i.task; end if;
    elsif p_act = 'done' then
      update lm_desk_tasks set done = now() where id = i.task and done is null;
      if not sup then perform _lm_team_log('desk', 'идея готова', i.t); end if;
    else delete from lm_desk_tasks where id = i.task; end if;
    return jsonb_build_object('id', i.id, 'msg', nid);
  elsif p_act = 'due' then
    begin d := nullif(p_v->>'due', '')::date; exception when others then return jsonb_build_object('error', 'date'); end;
    if d is not distinct from i.due then return jsonb_build_object('id', i.id); end if;
    update lm_desk_ideas set due = d where id = i.id;
    update lm_desk_tasks set due = d where id = i.task;
    return jsonb_build_object('id', i.id, 'msg', _lm_idea_note(i.id, 'sys', case when d is null then 'Срок убран' else 'Срок: до ' || to_char(d, 'DD.MM.YYYY') end));
  elsif p_act = 'edit' then
    b := left(trim(coalesce(p_v->>'t', '')), 200);
    if i.own <> sup then return jsonb_build_object('error', 'owner'); end if;
    if b = '' then return jsonb_build_object('error', 'empty'); end if;
    update lm_desk_ideas set t = b, body = left(trim(coalesce(p_v->>'body', '')), 4000), upd = now() where id = i.id;
    update lm_desk_tasks set t = b where id = i.task;
    return jsonb_build_object('id', i.id);
  elsif p_act = 'del' then
    if not sup and i.own then return jsonb_build_object('error', 'owner'); end if;
    delete from lm_desk_tasks where id = i.task and done is null;
    delete from lm_desk_ideas where id = i.id;
    if not sup then perform _lm_team_log('desk', 'идея удалена', i.t); end if;
    return jsonb_build_object('id', i.id);
  end if;
  return jsonb_build_object('error', 'act');
end $$;

-- The task of an idea is ticked in «Задачи»: the idea follows it.
create or replace function public._lm_idea_task() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; w text := case when new.done is null then 'go' else 'done' end;
begin
  if (new.done is null) = (old.done is null) then return new; end if;
  for r in update lm_desk_ideas set st = w where task = new.id and st in ('go', 'done') and st <> w returning id loop
    perform _lm_idea_note(r.id, 'sys', case w when 'done' then 'Готово' else 'Снова в работе' end);
  end loop;
  return new;
end $$;
drop trigger if exists lm_desk_tasks_idea on public.lm_desk_tasks;
create trigger lm_desk_tasks_idea after update of done on public.lm_desk_tasks for each row execute function public._lm_idea_task();

-- One push for a new idea (p_msg null) or for a message in it (api/_desk.js): only who wrote it, only once, while it is fresh.
create or replace function public.lm_idea_ping(p_id bigint, p_msg bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i lm_desk_ideas := _lm_idea(p_id); sup boolean := _lm_is_admin(); b text;
begin
  if i.id is null then return null; end if;
  if p_msg is null then
    update lm_desk_ideas set pushed = true where id = i.id and own = sup and not pushed and created > now() - interval '60 minutes' returning t into b;
  else
    update lm_desk_idea_msgs set pushed = true where id = p_msg and idea = i.id and k <> 'top' and own = sup and not pushed and created > now() - interval '10 minutes' returning body into b;
  end if;
  if b is null then return null; end if;
  return jsonb_build_object('to', case when sup then 'member' else 'owner' end, 'member', i.member, 'name', (select name from lm_team where email = i.member), 'idea', i.id, 't', i.t, 'body', b, 'fresh', p_msg is null);
end $$;

-- The day before the date, from 10:00 in Amsterdam: one reminder for both (api/push-tick.js, every minute).
create or replace function public.lm_ideas_due(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n timestamp := now() at time zone 'Europe/Amsterdam'; r jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if extract(hour from n) not between 10 and 20 then return '[]'::jsonb; end if;
  with u as (update lm_desk_ideas i set reminded = i.due from lm_team t where t.email = i.member and t.active and (t.until is null or t.until > now())
      and i.st in ('talk', 'go') and i.due = n::date + 1 and i.reminded is distinct from i.due returning i.id, i.member, i.t, t.name)
    select coalesce(jsonb_agg(jsonb_build_object('idea', id, 'member', member, 't', t, 'name', name)), '[]'::jsonb) into r from u;
  return r;
end $$;

-- ===== the chat: an answer to one message, a smile =====

-- The message was just sent by the same side; null: the page asks whether this update is in the base.
create or replace function public.lm_desk_re(p_id bigint, p_re bigint) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  update lm_desk_msgs d set re = x.id from lm_desk_msgs x where d.id = p_id and x.id = p_re and x.member = d.member and x.id < d.id
    and d.re is null and d.own = _lm_is_admin() and d.created > now() - interval '10 minutes' and _lm_desk_of(d.member) = d.member;
  return found;
end $$;

-- One smile of each side on a message; the same one again takes it off. p_idea: a message in an idea.
create or replace function public.lm_desk_react(p_id bigint, p_e text, p_idea boolean default false) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare w text := case when _lm_is_admin() then 'o' else 'm' end; m text;
begin
  if coalesce(p_e, '') = '' or length(p_e) > 12 or p_e ~ '[ -~]' then return false; end if;
  if p_idea then select i.member into m from lm_desk_idea_msgs s join lm_desk_ideas i on i.id = s.idea where s.id = p_id and s.k = 'msg';
  else select member into m from lm_desk_msgs where id = p_id; end if;
  if m is null or _lm_desk_of(m) is distinct from m then return false; end if;
  if p_idea then update lm_desk_idea_msgs set rx = case when rx->>w = p_e then rx - w else coalesce(rx, '{}'::jsonb) || jsonb_build_object(w, p_e) end where id = p_id;
  else update lm_desk_msgs set rx = case when rx->>w = p_e then rx - w else coalesce(rx, '{}'::jsonb) || jsonb_build_object(w, p_e) end where id = p_id; end if;
  return true;
end $$;
revoke all on function public.lm_desk_re(bigint, bigint), public.lm_desk_react(bigint, text, boolean) from public, anon;
grant execute on function public.lm_desk_re(bigint, bigint), public.lm_desk_react(bigint, text, boolean) to authenticated;

revoke all on function public._lm_idea(bigint), public._lm_idea_note(bigint, text, text), public._lm_idea_task() from public, anon, authenticated;
revoke all on function public.lm_ideas(text), public.lm_idea_get(bigint), public.lm_idea_seen(bigint), public.lm_ideas_new(), public.lm_idea_add(text, text, text, date), public.lm_idea_say(bigint, text, bigint),
  public.lm_idea_file_send(bigint, jsonb, text, text, boolean, bigint), public.lm_idea_file(bigint), public.lm_idea_set(bigint, text, jsonb), public.lm_idea_ping(bigint, bigint), public.lm_ideas_due(text) from public, anon;
grant execute on function public.lm_ideas(text), public.lm_idea_get(bigint), public.lm_idea_seen(bigint), public.lm_ideas_new(), public.lm_idea_add(text, text, text, date), public.lm_idea_say(bigint, text, bigint),
  public.lm_idea_file_send(bigint, jsonb, text, text, boolean, bigint), public.lm_idea_file(bigint), public.lm_idea_set(bigint, text, jsonb), public.lm_idea_ping(bigint, bigint) to authenticated;
grant execute on function public.lm_ideas_due(text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'desk-ideas ready' as status;
