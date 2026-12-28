-- Сафир · «Ветки» (27.12.2026, mockup /mnt/project-files/safir-threads-find approved by Ильгиз): threads of other people in
-- Threads where our service helps, with a ready answer. A person copies the answer and posts it by hand.
-- One new table and new functions, nothing old is changed. Repeatable.
-- What was looked at and does not fit keeps only the code of the post (no text, no name) and goes after 30 days; a thread nobody
-- answered goes after 14 days; an answered one after 180 days, its author's words after 30.

create table if not exists public.safir_finds (
  k text primary key,                       -- the code in the address of the post
  code text not null default '',            -- the mark of our link: visits.utm = 'v-' || code
  url text not null default '', author text not null default '', text text not null default '', tr text not null default '',
  at timestamptz not null default now(), seen timestamptz not null default now(),
  topic text not null default '', lang text not null default 'ru' check (lang in ('ru', 'en')), replies int not null default 0,
  why text not null default '', svc text not null default '', draft text not null default '', pitch text not null default '', link_on boolean not null default false,
  status text not null default 'wait' check (status in ('wait', 'done', 'skip', 'off')),
  no text not null default '', answer text not null default '', by text not null default '', done_at timestamptz,
  lock_by text not null default '', lock_at timestamptz
);
create index if not exists safir_finds_st on public.safir_finds(status, seen desc);
create unique index if not exists safir_finds_code on public.safir_finds(code) where code <> '';
alter table public.safir_finds enable row level security;
revoke all on public.safir_finds from public, anon, authenticated;

-- The server. p: {known: [k], authors: [name], add: [...], off: [k], tidy: true}
create or replace function public.lm_safir_fd_srv(p_secret text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; n int := 0; c int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p->'add', '[]'::jsonb)) limit 20 loop
    if coalesce(x->>'k', '') !~ '^[A-Za-z0-9_-]{9,14}$' or coalesce(x->>'code', '') !~ '^[a-z0-9]{6}$' then continue; end if;
    insert into safir_finds (k, code, url, author, text, tr, at, topic, lang, replies, why, svc, draft, pitch, link_on)
    values (x->>'k', x->>'code', left(coalesce(x->>'url', ''), 200), left(coalesce(x->>'author', ''), 60), left(coalesce(x->>'text', ''), 2000), left(coalesce(x->>'tr', ''), 1000),
      least(coalesce(nullif(x->>'at', '')::timestamptz, now()), now()), left(coalesce(x->>'topic', ''), 70), case when x->>'lang' = 'en' then 'en' else 'ru' end, coalesce((x->>'replies')::int, 0),
      left(coalesce(x->>'why', ''), 300), left(coalesce(x->>'svc', ''), 30), left(coalesce(x->>'draft', ''), 1000), left(coalesce(x->>'pitch', ''), 400), coalesce((x->>'link_on')::boolean, false))
    on conflict do nothing;
    get diagnostics c = row_count; n := n + c;
  end loop;
  insert into safir_finds (k, status) select left(z, 14), 'off' from jsonb_array_elements_text(coalesce(p->'off', '[]'::jsonb)) z where z ~ '^[A-Za-z0-9_-]{9,14}$' on conflict do nothing;
  if coalesce((p->>'tidy')::boolean, false) then
    delete from safir_finds where (status = 'off' and seen < now() - interval '30 days') or (status = 'wait' and seen < now() - interval '14 days')
      or (status = 'skip' and seen < now() - interval '60 days') or (status = 'done' and done_at < now() - interval '180 days');
    update safir_finds set text = '', tr = '' where status = 'done' and done_at < now() - interval '30 days' and text <> '';
  end if;
  return jsonb_build_object('n', n,
    'known', (select coalesce(jsonb_agg(f.k), '[]'::jsonb) from safir_finds f where p ? 'known' and f.k in (select jsonb_array_elements_text(p->'known'))),
    -- one person gets one answer: whoever was answered or waits for an answer already
    'met', (select coalesce(jsonb_agg(distinct f.author), '[]'::jsonb) from safir_finds f where p ? 'authors' and f.author in (select jsonb_array_elements_text(p->'authors')) and f.status in ('done', 'wait')),
    'wait', (select count(*) from safir_finds where status = 'wait'),
    'all', (select count(*) from safir_finds where status = 'wait' or (status = 'done' and done_at > now() - interval '30 days')),
    'linked', (select count(*) from safir_finds where link_on and (status = 'wait' or (status = 'done' and done_at > now() - interval '30 days'))),
    'taught', (select coalesce(jsonb_agg(z), '[]'::jsonb) from (
      select left(text, 200) t, no, case when status = 'done' then left(answer, 400) else '' end a from safir_finds
      where text <> '' and (status = 'done' or (status = 'skip' and no <> '')) order by coalesce(done_at, seen) desc limit 16) z));
end $$;
revoke all on function public.lm_safir_fd_srv(text, jsonb) from public;
grant execute on function public.lm_safir_fd_srv(text, jsonb) to anon, authenticated;

-- The page. The visits of a link: another person each time, robots and our own phones are already kept apart (visits_other).
create or replace function public.lm_safir_fd_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('safir') then return null; end if;
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg((to_jsonb(z) - 'lock_by' - 'lock_at') || jsonb_build_object(
        'held', case when z.status = 'wait' and z.lock_at > now() - interval '15 minutes' then z.lock_by else '' end,
        'clicks', case when z.status = 'done' and z.link_on then (select count(distinct v.vid) from visits v where v.utm = 'v-' || z.code and v.day >= z.done_at::date - 1) else 0 end) order by z.at desc), '[]'::jsonb)
      from ((select * from safir_finds where status = 'wait' order by at desc limit 60) union all
            (select * from safir_finds where status = 'done' order by done_at desc limit 400) union all
            (select * from safir_finds where status = 'skip' order by done_at desc limit 30)) z),
    'today', (select count(*) from safir_finds where status = 'done' and (done_at at time zone 'Europe/Amsterdam')::date = (now() at time zone 'Europe/Amsterdam')::date),
    'st', (select st->'fd' from safir_cfg where id = 1));
end $$;

-- The buttons: take (he opens the thread), done, skip, back.
create or replace function public.lm_safir_fd_act(p_k text, p_act text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f safir_finds; who text := left(coalesce(p->>'by', ''), 40);
begin
  if not _lm_sec('safir') then return null; end if;
  select * into f from safir_finds where k = p_k and status <> 'off' for update;
  if f.k is null then return jsonb_build_object('error', 'none'); end if;
  if p_act = 'take' then
    if f.status <> 'wait' then return jsonb_build_object('error', 'state', 'by', f."by"); end if;
    if f.lock_at > now() - interval '15 minutes' and f.lock_by <> who then return jsonb_build_object('error', 'held', 'by', f.lock_by); end if;
    update safir_finds set lock_by = who, lock_at = now() where k = p_k;
  elsif p_act = 'done' then
    if f.status <> 'wait' then return jsonb_build_object('error', 'state', 'by', f."by"); end if;
    update safir_finds set status = 'done', answer = left(coalesce(p->>'answer', ''), 1000), link_on = coalesce((p->>'link')::boolean, false), svc = left(coalesce(p->>'svc', svc), 30), by = who, done_at = now(), lock_by = '', lock_at = null where k = p_k;
  elsif p_act = 'skip' then
    if f.status <> 'wait' then return jsonb_build_object('error', 'state', 'by', f."by"); end if;
    update safir_finds set status = 'skip', no = case when p->>'no' in ('off', 'old', 'dispute', 'ad') then p->>'no' else '' end, by = who, done_at = now(), lock_by = '', lock_at = null where k = p_k;
  elsif p_act = 'back' then
    if f.status not in ('skip', 'done') then return jsonb_build_object('error', 'state', 'by', f."by"); end if;
    update safir_finds set status = 'wait', no = '', answer = '', by = '', done_at = null where k = p_k;
  else return jsonb_build_object('error', 'act'); end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.lm_safir_fd_n() returns int
language sql stable security definer set search_path = public as $$
  select case when _lm_sec('safir') then (select count(*)::int from safir_finds where status = 'wait') end;
$$;
revoke all on function public.lm_safir_fd_list(), public.lm_safir_fd_act(text, text, jsonb), public.lm_safir_fd_n() from public, anon;
grant execute on function public.lm_safir_fd_list(), public.lm_safir_fd_act(text, text, jsonb), public.lm_safir_fd_n() to authenticated;
select 'safir-find ready' as r;
