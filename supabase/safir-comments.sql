-- Сафир · «Комментарии» (26.12.2026, mockup /mnt/project-files/safir-comments approved by Ильгиз): the comments people leave
-- under our posts in Instagram, Facebook, Threads, YouTube and Telegram, one list for Ильгиз and Карина.
-- One new table and new functions, nothing old is changed. Repeatable. Rows are deleted 90 days after they came.

create table if not exists public.safir_comments (
  k text primary key,                       -- net:id of the comment
  net text not null check (net in ('ig', 'fb', 'th', 'yt', 'tg')),
  cid text not null,                        -- the id for the network's own API
  parent text not null default '',          -- the comment it answers ('' = straight under the post)
  post text not null default '', item_id bigint, title text not null default '', url text not null default '', img text not null default '', post_at timestamptz,
  author text not null default '', text text not null default '', at timestamptz not null default now(), seen timestamptz not null default now(),
  status text not null default 'wait' check (status in ('wait', 'done', 'skip', 'hidden', 'deleted')),
  kind text not null default '',            -- '' = not looked at yet; simple, question, faith, complaint, personal, spam
  sure boolean not null default false, draft text not null default '', tr text not null default '',
  answer text not null default '', ans_id text not null default '', by text not null default '', done_at timestamptz,
  err text not null default '', lock timestamptz, pushed boolean not null default false
);
create index if not exists safir_comments_st on public.safir_comments(status, at desc);
create index if not exists safir_comments_seen on public.safir_comments(seen);
alter table public.safir_comments enable row level security;
revoke all on public.safir_comments from public, anon, authenticated;

-- The server. p: {add: [...], upd: [{k, patch}], claim: k, get: k, tidy: true}. Always gives what still waits for a look or a push.
create or replace function public.lm_safir_cm_srv(p_secret text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; q jsonb; r safir_comments; n int := 0; got jsonb; ks text[] := '{}';
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p->'add', '[]'::jsonb)) limit 400 loop
    if coalesce(x->>'cid', '') = '' or x->>'net' not in ('ig', 'fb', 'th', 'yt', 'tg') then continue; end if;
    insert into safir_comments as c (k, net, cid, parent, post, item_id, title, url, img, post_at, author, text, at, status, answer, by, done_at)
    values (left(x->>'k', 120), x->>'net', left(x->>'cid', 120), left(coalesce(x->>'parent', ''), 120), left(coalesce(x->>'post', ''), 120), nullif(x->>'item_id', '')::bigint,
      left(coalesce(x->>'title', ''), 160), left(coalesce(x->>'url', ''), 400), left(coalesce(x->>'img', ''), 600), nullif(x->>'post_at', '')::timestamptz,
      left(coalesce(x->>'author', ''), 80), left(coalesce(x->>'text', ''), 2000), least(coalesce(nullif(x->>'at', '')::timestamptz, now()), now()),
      case when coalesce((x->>'hidden')::boolean, false) then 'hidden' when coalesce(x->>'ours', '') <> '' then 'done' else 'wait' end,
      left(coalesce(x->>'ours', ''), 2000), case when coalesce(x->>'ours', '') <> '' then 'net' else '' end, case when coalesce(x->>'ours', '') <> '' then now() end)
    on conflict (k) do update set
      -- an edited comment is looked at again
      kind = case when c.status = 'wait' and c.text <> excluded.text then '' else c.kind end,
      draft = case when c.status = 'wait' and c.text <> excluded.text then '' else c.draft end,
      sure = case when c.status = 'wait' and c.text <> excluded.text then false else c.sure end,
      text = excluded.text,
      -- answered or hidden in the network itself, or our answer went out and the server did not hear it
      status = case when c.status = 'wait' and excluded.status <> 'wait' then excluded.status else c.status end,
      answer = case when c.status = 'wait' and excluded.status = 'done' then excluded.answer else c.answer end,
      by = case when c.status = 'wait' and excluded.status <> 'wait' then 'net' else c.by end,
      done_at = case when c.status = 'wait' and excluded.status <> 'wait' then now() else c.done_at end
    where c.text <> excluded.text or (c.status = 'wait' and excluded.status <> 'wait');
    n := n + 1;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'upd', '[]'::jsonb)) limit 100 loop
    q := coalesce(x->'patch', '{}'::jsonb);
    update safir_comments set
      status = coalesce(q->>'status', status), kind = coalesce(q->>'kind', kind), sure = coalesce((q->>'sure')::boolean, sure),
      draft = left(coalesce(q->>'draft', draft), 2000), tr = left(coalesce(q->>'tr', tr), 1000), answer = left(coalesce(q->>'answer', answer), 2000), ans_id = left(coalesce(q->>'ans_id', ans_id), 120),
      by = left(coalesce(q->>'by', by), 40), err = left(coalesce(q->>'err', err), 300), pushed = coalesce((q->>'pushed')::boolean, pushed),
      done_at = case when q ? 'status' then case when q->>'status' = 'wait' then null else now() end else done_at end,
      lock = case when q ? 'unlock' then null else lock end
    where k = x->>'k'
      -- what a model wrote never lands on a comment that a person already answered
      and (not (q ? 'kind') or status = 'wait');
  end loop;
  -- one answer only: the first who takes the comment sends, the second gets null
  if p ? 'claim' then
    update safir_comments set lock = now(), err = '' where k = p->>'claim' and status = 'wait' and (lock is null or lock < now() - interval '15 minutes') returning * into r;
    got := case when r.k is null then null else to_jsonb(r) end;
  elsif p ? 'get' then
    select to_jsonb(c) into got from safir_comments c where k = p->>'get';
  end if;
  if coalesce((p->>'tidy')::boolean, false) then delete from safir_comments where seen < now() - interval '90 days'; end if;
  return jsonb_build_object('n', n, 'row', got,
    'fresh', (select coalesce(jsonb_agg(to_jsonb(z) order by z.at desc), '[]'::jsonb) from (select * from safir_comments where status = 'wait' and kind = '' order by at desc limit 12) z),
    'push', (select coalesce(jsonb_agg(jsonb_build_object('k', z.k, 'net', z.net, 'author', z.author, 'text', left(z.text, 160), 'kind', z.kind) order by z.at desc), '[]'::jsonb)
      from (select * from safir_comments where status = 'wait' and kind <> '' and not pushed order by at desc limit 50) z),
    'wait', (select count(*) from safir_comments where status = 'wait'));
end $$;
revoke all on function public.lm_safir_cm_srv(text, jsonb) from public;
grant execute on function public.lm_safir_cm_srv(text, jsonb) to anon, authenticated;

-- The page: everything that waits, and what was answered or hidden lately.
create or replace function public.lm_safir_cm_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_sec('safir') then return null; end if;
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(to_jsonb(z) - 'lock' - 'pushed' order by z.at desc), '[]'::jsonb) from (
      (select * from safir_comments where status = 'wait' order by at desc limit 200) union all
      (select * from safir_comments where status <> 'wait' order by coalesce(done_at, at) desc limit 120)) z),
    'st', (select jsonb_build_object('cm', st->'cm', 'tg', st->'cmtg') from safir_cfg where id = 1));
end $$;
create or replace function public.lm_safir_cm_n() returns int
language sql stable security definer set search_path = public as $$
  select case when _lm_sec('safir') then (select count(*)::int from safir_comments where status = 'wait' and kind <> 'spam') end;
$$;
revoke all on function public.lm_safir_cm_list(), public.lm_safir_cm_n() from public, anon;
grant execute on function public.lm_safir_cm_list(), public.lm_safir_cm_n() to authenticated;

-- The phones of the team who work with Сафир (the owner has his own way: lm_hakim_targets).
create or replace function public.lm_safir_cm_phones(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    from lm_team t join lm_desk_subs d on d.member = t.email join push_subs s on s.endpoint = d.endpoint
    where t.role <> 'super' and t.perms->>'safir' = 'do' and t.active and (t.until is null or t.until > now()));
end $$;
revoke all on function public.lm_safir_cm_phones(text) from public;
grant execute on function public.lm_safir_cm_phones(text) to anon, authenticated;
select 'safir-comments ready' as r;
