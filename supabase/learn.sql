-- «Обучение» помощников Штаба (07.12.2026, макет /mnt/project-files/learn/mockup.png утверждён Ильгизом).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql (_lm_is_admin) and hakim.sql (_lm_secret_ok).
--
-- Each assistant (khadija, hakim, katiba, amin, khazin, khabar, bashir, rashid, muhtasib) has a shelf of materials;
-- agent 'all' = the shared folder «Знания Living Muslim» that every assistant reads.
-- A material = a file (its text, read on the owner's phone: the file itself is not stored), a link (the server reads
-- the page), the owner's text, a good example or a bad example with «почему плохо».
-- The server (api/_learn.js) cuts the text into pieces (learn_chunks), Claude reads it, writes «что я понял» and
-- proposes 3–5 rules (learn_rules status 'prop'). Only rules the owner accepted (status 'on') work.
-- At work (api/_aicost.js → api/_learn.js learnFor) every model call of an assistant gets its rules, the examples
-- and the 4 pieces of its materials that fit the task best (Postgres full-text search, Russian + English).

create table if not exists public.learn_docs (
  id bigserial primary key,
  agent text not null,                                 -- khadija | hakim | … | all
  kind text not null check (kind in ('file', 'link', 'text', 'good', 'bad')),
  title text not null default '',
  src text not null default '',                        -- the address of a link, the file name of a file
  why text not null default '',                        -- for an example: why it is good or bad (the owner's words)
  body text not null default '',                       -- short materials (text, examples) whole; long ones live in learn_chunks
  pages int not null default 0,
  chars int not null default 0,
  status text not null default 'reading' check (status in ('reading', 'ready', 'error')),
  summary jsonb not null default '[]'::jsonb,          -- «что я понял»: 3–6 lines
  note text not null default '',                       -- an error, or a doubt of the assistant
  cost numeric not null default 0,                     -- $ of reading it
  used int not null default 0,                         -- how many times a piece of it was given to the assistant at work
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_docs_agent on public.learn_docs (agent, created_at desc);

create table if not exists public.learn_chunks (
  id bigserial primary key,
  doc_id bigint not null references public.learn_docs(id) on delete cascade,
  n int not null,
  page int,
  body text not null,
  tsv tsvector generated always as (to_tsvector('russian', body) || to_tsvector('english', body)) stored
);
create index if not exists learn_chunks_doc on public.learn_chunks (doc_id, n);
create index if not exists learn_chunks_tsv on public.learn_chunks using gin (tsv);

create table if not exists public.learn_rules (
  id bigserial primary key,
  agent text not null,
  doc_id bigint references public.learn_docs(id) on delete cascade,
  t text not null,
  kind text not null default 'do' check (kind in ('do', 'never')),
  page int,
  status text not null default 'prop' check (status in ('prop', 'on', 'off')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists learn_rules_agent on public.learn_rules (agent, status);

alter table public.learn_docs enable row level security;
alter table public.learn_chunks enable row level security;
alter table public.learn_rules enable row level security;
revoke all on public.learn_docs, public.learn_chunks, public.learn_rules from anon, authenticated;

create or replace function public._lm_learn_agent(p text) returns boolean language sql immutable as $$
  select p in ('khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'all') $$;

-- ---------- the owner (Штаб → Команда → помощник → «Обучение») ----------

-- Every shelf: materials (without their pieces) and rules.
create or replace function public.lm_admin_learn_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'docs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent', agent, 'kind', kind, 'title', title, 'src', src, 'why', why,
              'body', left(body, 1500), 'pages', pages, 'chars', chars, 'status', status, 'summary', summary, 'note', note, 'cost', cost,
              'used', used, 'used_at', used_at, 'at', created_at) order by created_at desc), '[]'::jsonb) from learn_docs),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent', agent, 'doc', doc_id, 't', t, 'kind', kind, 'page', page,
              'status', status, 'at', created_at) order by created_at), '[]'::jsonb) from learn_rules));
end $$;
revoke all on function public.lm_admin_learn_state() from public;
grant execute on function public.lm_admin_learn_state() to authenticated;

-- A new material with its pieces [{n, page, body}] (called by api/_learn.js with the owner's sign-in). Returns its id.
create or replace function public.lm_admin_learn_add(p_agent text, p_kind text, p_title text, p_src text, p_why text, p_body text,
  p_pages int, p_chars int, p_chunks jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare d bigint;
begin
  if not _lm_is_admin() or not _lm_learn_agent(p_agent) then return null; end if;
  insert into learn_docs(agent, kind, title, src, why, body, pages, chars)
    values (p_agent, p_kind, left(coalesce(p_title, ''), 200), left(coalesce(p_src, ''), 600), left(coalesce(p_why, ''), 1000),
            left(coalesce(p_body, ''), 8000), greatest(coalesce(p_pages, 0), 0), greatest(coalesce(p_chars, 0), 0))
    returning id into d;
  insert into learn_chunks(doc_id, n, page, body)
    select d, (c->>'n')::int, nullif(c->>'page', '')::int, left(c->>'body', 4000)
    from jsonb_array_elements(coalesce(p_chunks, '[]'::jsonb)) c where coalesce(c->>'body', '') <> '' limit 3000;
  perform _lm_team_log('learn', 'материал: ' || left(coalesce(p_title, ''), 120), p_agent, null);
  return d;
end $$;
revoke all on function public.lm_admin_learn_add(text, text, text, text, text, text, int, int, jsonb) from public;
grant execute on function public.lm_admin_learn_add(text, text, text, text, text, text, int, int, jsonb) to authenticated;

-- What the assistant understood and the rules it proposes [{t, kind, page}] (replaces earlier proposals of this material).
create or replace function public.lm_admin_learn_read(p_doc bigint, p_status text, p_title text, p_summary jsonb, p_rules jsonb, p_note text, p_cost numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a text;
begin
  if not _lm_is_admin() then return null; end if;
  select agent into a from learn_docs where id = p_doc;
  if a is null then return null; end if;
  update learn_docs set status = case when p_status in ('ready', 'error') then p_status else status end,
    title = case when coalesce(p_title, '') <> '' and title = '' then left(p_title, 200) else title end,
    summary = coalesce(p_summary, summary), note = left(coalesce(p_note, ''), 600), cost = cost + coalesce(p_cost, 0)
  where id = p_doc;
  delete from learn_rules where doc_id = p_doc and status = 'prop';
  insert into learn_rules(agent, doc_id, t, kind, page)
    select a, p_doc, left(r->>'t', 400), case when r->>'kind' = 'never' then 'never' else 'do' end, nullif(r->>'page', '')::int
    from jsonb_array_elements(coalesce(p_rules, '[]'::jsonb)) r where coalesce(r->>'t', '') <> '' limit 6;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lm_admin_learn_read(bigint, text, text, jsonb, jsonb, text, numeric) from public;
grant execute on function public.lm_admin_learn_read(bigint, text, text, jsonb, jsonb, text, numeric) to authenticated;

-- «Принять»: p_on become working rules, p_no are dropped; p_off switches working ones off. Ids as JSON arrays.
drop function if exists public.lm_admin_learn_decide(bigint[], bigint[], bigint[]);
create or replace function public.lm_admin_learn_decide(p_on jsonb, p_no jsonb, p_off jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a_on bigint[]; a_no bigint[]; a_off bigint[];
begin
  if not _lm_is_admin() then return null; end if;
  select coalesce(array_agg(x::bigint), '{}') into a_on from jsonb_array_elements_text(case when jsonb_typeof(p_on) = 'array' then p_on else '[]' end) x;
  select coalesce(array_agg(x::bigint), '{}') into a_no from jsonb_array_elements_text(case when jsonb_typeof(p_no) = 'array' then p_no else '[]' end) x;
  select coalesce(array_agg(x::bigint), '{}') into a_off from jsonb_array_elements_text(case when jsonb_typeof(p_off) = 'array' then p_off else '[]' end) x;
  update learn_rules set status = 'on', decided_at = now() where id = any(a_on);
  update learn_rules set status = 'off', decided_at = now() where id = any(a_off);
  delete from learn_rules where id = any(a_no);
  if coalesce(array_length(a_on, 1), 0) > 0 then perform _lm_team_log('learn', 'принято правил: ' || array_length(a_on, 1), '', null); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lm_admin_learn_decide(jsonb, jsonb, jsonb) from public;
grant execute on function public.lm_admin_learn_decide(jsonb, jsonb, jsonb) to authenticated;

-- «Поправить» a rule, or the owner's own rule (p_id null → new, working at once).
create or replace function public.lm_admin_learn_rule(p_id bigint, p_agent text, p_t text, p_kind text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare r bigint;
begin
  if not _lm_is_admin() or coalesce(trim(p_t), '') = '' then return null; end if;
  if p_id is null then
    if not _lm_learn_agent(p_agent) then return null; end if;
    insert into learn_rules(agent, t, kind, status, decided_at) values (p_agent, left(trim(p_t), 400), case when p_kind = 'never' then 'never' else 'do' end, 'on', now()) returning id into r;
    return r;
  end if;
  update learn_rules set t = left(trim(p_t), 400), kind = case when p_kind = 'never' then 'never' when p_kind = 'do' then 'do' else kind end where id = p_id returning id into r;
  return r;
end $$;
revoke all on function public.lm_admin_learn_rule(bigint, text, text, text) from public;
grant execute on function public.lm_admin_learn_rule(bigint, text, text, text) to authenticated;

-- Remove a material (its pieces and rules go with it), or move it to another shelf / the shared folder.
create or replace function public.lm_admin_learn_doc(p_id bigint, p_act text, p_agent text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare t text;
begin
  if not _lm_is_admin() then return null; end if;
  select title into t from learn_docs where id = p_id;
  if p_act = 'del' then
    delete from learn_docs where id = p_id;
    perform _lm_team_log('learn', 'убран материал: ' || left(coalesce(t, ''), 120), '', null);
  elsif p_act = 'move' and _lm_learn_agent(p_agent) then
    update learn_docs set agent = p_agent where id = p_id;
    update learn_rules set agent = p_agent where doc_id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lm_admin_learn_doc(bigint, text, text) from public;
grant execute on function public.lm_admin_learn_doc(bigint, text, text) to authenticated;

-- The text of a material for reading it (again): its body or its pieces in order, up to p_max characters.
create or replace function public.lm_admin_learn_text(p_doc bigint, p_max int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select jsonb_build_object('agent', d.agent, 'kind', d.kind, 'title', d.title, 'src', d.src, 'why', d.why, 'body', d.body, 'pages', d.pages,
    'chunks', (select coalesce(jsonb_agg(jsonb_build_object('n', n, 'page', page, 'body', body) order by n), '[]'::jsonb)
               from (select n, page, body, sum(length(body)) over (order by n) s from learn_chunks where doc_id = d.id) c where c.s <= greatest(p_max, 4000)))
    from learn_docs d where d.id = p_doc);
end $$;
revoke all on function public.lm_admin_learn_text(bigint, int) from public;
grant execute on function public.lm_admin_learn_text(bigint, int) to authenticated;

-- ---------- at work (api/_learn.js learnFor, with the push secret) ----------

-- The working rules of an assistant (and of the shared folder), its latest examples and the pieces that fit p_q.
create or replace function public.lm_learn_for(p_secret text, p_agent text, p_q text, p_k int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare words text; q tsquery; hits jsonb;
begin
  if not _lm_secret_ok(p_secret) or not _lm_learn_agent(p_agent) then return null; end if;
  -- the words of the task joined by OR (letters and digits only, 4+ characters, at most 40)
  select string_agg(w, ' | ') into words from (
    select distinct w from regexp_split_to_table(lower(left(coalesce(p_q, ''), 6000)), '[^[:alnum:]]+') w where length(w) >= 4 limit 40) x;
  if words is not null then
    q := to_tsquery('russian', words) || to_tsquery('english', words);
    with h as (
      select c.doc_id, d.title, c.page, c.body, ts_rank_cd(c.tsv, q) rk
      from learn_chunks c join learn_docs d on d.id = c.doc_id
      where d.status = 'ready' and d.agent in (p_agent, 'all') and c.tsv @@ q
      order by rk desc limit greatest(least(coalesce(p_k, 4), 8), 0))
    select coalesce(jsonb_agg(jsonb_build_object('doc', doc_id, 'title', title, 'page', page, 'body', body)), '[]'::jsonb) into hits from h;
    update learn_docs set used = used + 1, used_at = now() where id in (select (x->>'doc')::bigint from jsonb_array_elements(hits) x);
  end if;
  return jsonb_build_object(
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('t', r.t, 'kind', r.kind, 'page', r.page, 'title', d.title) order by r.agent = 'all', r.id), '[]'::jsonb)
              from learn_rules r left join learn_docs d on d.id = r.doc_id where r.status = 'on' and r.agent in (p_agent, 'all')),
    'examples', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'body', left(body, 1200), 'why', why)), '[]'::jsonb)
              from (select * from learn_docs where status = 'ready' and kind in ('good', 'bad') and agent in (p_agent, 'all') order by created_at desc limit 4) e),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', left(body, 1500))), '[]'::jsonb)
              from (select * from learn_docs where status = 'ready' and kind = 'text' and agent in (p_agent, 'all') order by agent = 'all', created_at desc limit 4) n),
    'hits', coalesce(hits, '[]'::jsonb));
end $$;
revoke all on function public.lm_learn_for(text, text, text, int) from public, anon, authenticated;
grant execute on function public.lm_learn_for(text, text, text, int) to anon, authenticated;

select 'learn ready' as ok;
