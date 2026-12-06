-- Living Muslim: «Амин» — the owner's assistant for the company mail (06.12.2026, макет /mnt/project-files/amin-mail).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs admin.sql, hakim.sql and feedback.sql.
--
-- Amin reads the Zoho mailbox admin@living-muslim.app (hello@ is its alias) through the owner's own «Разрешить» in
-- Zoho (OAuth, EU). Every 15 minutes (api/push-tick.js → api/_amin.js) he takes the new letters and sorts them:
--   spam      junk and newsletters → the Zoho folder «Амин · убрано» (never deleted)
--   service   Vercel, Google, Supabase, Brevo, NOWPayments… → for Хаким (he reads them in «Спросить»)
--   user      a question from a person about the app → «Обращения» (lm_feedback, kind question, trig mail) and a
--             draft answer by mail in «Решить»
--   owner     people, investors, partners, press → «Штаб» → «Решить» with a draft reply
--   info      receipts and confirmations, nothing to do
-- A reply goes out from hello@ ONLY after the owner's «Отправить» (op 'amin' in api/ask.js). There is no rule that
-- lets him send by himself. The OAuth keys stay in amin_cfg, readable only through the push secret (the server).

create table if not exists public.amin_cfg (
  id int primary key default 1 check (id = 1),
  app jsonb not null default '{}'::jsonb,       -- {"id","secret"}: the Zoho API client the owner made (api-console.zoho.eu)
  tok jsonb not null default '{}'::jsonb,       -- {"refresh","access","exp","account","from","email","inbox","spam_f","api"}
  rules jsonb not null default '{}'::jsonb,     -- {"spam":"self|ask","remind":12|24|48,"push":true,"on":true}
  st jsonb not null default '{}'::jsonb,        -- {"last","error","block","n"}: the last round
  oauth_state text,
  oauth_at timestamptz,
  since timestamptz                             -- letters older than this are not taken (set at the first connection)
);
insert into public.amin_cfg(id) values (1) on conflict do nothing;

create table if not exists public.amin_mail (
  id bigserial primary key,
  mid text not null unique,                     -- Zoho messageId (a long number, kept as text)
  fid text not null default '',                 -- Zoho folderId
  at timestamptz not null default now(),        -- received
  from_name text not null default '',
  from_addr text not null default '',
  to_addr text not null default '',
  subject text not null default '',
  body text not null default '',                -- plain text, up to 8000 characters
  cat text not null default 'info' check (cat in ('spam', 'service', 'user', 'owner', 'info')),
  tag text not null default '',                 -- инвестор | партнёр | пресса | человек | сервис …
  gist text not null default '',                -- one line in Russian: what they want
  why text not null default '',
  susp boolean not null default false,          -- looks like phishing or a scam
  act boolean not null default false,           -- a service letter that needs the owner (billing failed, verify…)
  svc text not null default '',                 -- which service (Vercel, Google…)
  lang text not null default 'ru',
  status text not null default 'done' check (status in ('wait', 'sent', 'skip', 'later', 'done')),
  draft text not null default '',
  draft_v int not null default 0,
  later_at timestamptz,
  reminded timestamptz,
  decided timestamptz,
  moved boolean not null default false,
  fb_id bigint,
  created timestamptz not null default now()
);
create index if not exists amin_mail_at on public.amin_mail (at desc);
create index if not exists amin_mail_wait on public.amin_mail (status) where status in ('wait', 'later');
alter table public.amin_cfg enable row level security;
alter table public.amin_mail enable row level security;
revoke all on public.amin_cfg, public.amin_mail from anon, authenticated;

create or replace function public._lm_amin_row(m public.amin_mail, p_full boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'at', m.at, 'from_name', m.from_name, 'from_addr', m.from_addr, 'to_addr', m.to_addr,
    'subject', m.subject, 'cat', m.cat, 'tag', m.tag, 'gist', m.gist, 'why', m.why, 'susp', m.susp, 'act', m.act, 'svc', m.svc,
    'lang', m.lang, 'status', m.status, 'draft', m.draft, 'draft_v', m.draft_v, 'later_at', m.later_at, 'decided', m.decided,
    'moved', m.moved, 'fb_id', m.fb_id, 'body', case when p_full then m.body else left(m.body, 600) end);
$$;
revoke all on function public._lm_amin_row(public.amin_mail, boolean) from public, anon, authenticated;

-- ---------- for the owner («Штаб» → Амин), checked by the signed-in email ----------
create or replace function public.lm_amin_state(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c amin_cfg;
begin
  if not _lm_is_admin() then return null; end if;
  select * into c from amin_cfg where id = 1;
  return jsonb_build_object(
    'has_app', coalesce(c.app->>'id', '') <> '',
    'connected', coalesce(c.tok->>'refresh', '') <> '',
    'email', c.tok->>'email', 'from', c.tok->>'from',
    'rules', c.rules, 'st', c.st, 'since', c.since,
    'mails', (select coalesce(jsonb_agg(_lm_amin_row(m, m.status in ('wait', 'later', 'sent')) order by m.at desc), '[]'::jsonb)
      from (select * from amin_mail where at > now() - make_interval(days => greatest(least(coalesce(p_days, 7), 60), 1))
              or status in ('wait', 'later') order by at desc limit 300) m));
end $$;

-- The Zoho API client (Client ID + Client Secret from api-console.zoho.eu). Saving a new one disconnects the old.
create or replace function public.lm_amin_app(p_id text, p_secret text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  if coalesce(length(trim(p_id)), 0) < 10 or coalesce(length(trim(p_secret)), 0) < 10 then return false; end if;
  update amin_cfg set app = jsonb_build_object('id', trim(p_id), 'secret', trim(p_secret)), tok = '{}'::jsonb, st = st - 'block' - 'error' where id = 1;
  return true;
end $$;

-- «Уволить»: forget the Zoho keys (the owner can also revoke the access in Zoho → Connected apps).
create or replace function public.lm_amin_off() returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  update amin_cfg set app = '{}'::jsonb, tok = '{}'::jsonb, oauth_state = null where id = 1;
  return true;
end $$;

create or replace function public.lm_amin_rules(p_rules jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update amin_cfg set rules = rules || coalesce(p_rules, '{}'::jsonb) where id = 1;
  return (select rules from amin_cfg where id = 1);
end $$;

-- 'skip' («Не отвечать»), 'later' (tomorrow), 'back' (to «Решить» again), 'done' (a service letter: «Понятно»),
-- 'owner' (a letter Amin put elsewhere: «Это мне» → waits for a reply), 'draft' (save the text he edited himself).
create or replace function public.lm_amin_act(p_id bigint, p_act text, p_text text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m amin_mail;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into m from amin_mail where id = p_id;
  if m.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'skip' and m.status in ('wait', 'later') then update amin_mail set status = 'skip', decided = now() where id = m.id;
  elsif p_act = 'later' and m.status in ('wait', 'later') then update amin_mail set status = 'later', later_at = now() + interval '20 hours', reminded = null where id = m.id;
  elsif p_act = 'back' and m.status in ('skip', 'later', 'done') then update amin_mail set status = 'wait', later_at = null, decided = null where id = m.id;
  elsif p_act = 'done' and m.status in ('wait', 'later') then update amin_mail set status = 'done', decided = now() where id = m.id;
  elsif p_act = 'owner' and m.status not in ('sent') then update amin_mail set cat = 'owner', status = 'wait', decided = null where id = m.id;
  elsif p_act = 'draft' and m.status in ('wait', 'later') and length(trim(coalesce(p_text, ''))) >= 2 then
    update amin_mail set draft = left(p_text, 6000), draft_v = draft_v + 1 where id = m.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- ---------- for the server (api/_amin.js), with the push secret ----------
create or replace function public.lm_amin_cfg(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select jsonb_build_object('app', app, 'tok', tok, 'rules', rules, 'st', st, 'oauth_state', oauth_state, 'oauth_at', oauth_at, 'since', since) from amin_cfg where id = 1);
end $$;

-- p_patch: any of tok (merged), st (merged), oauth_state, since.
create or replace function public.lm_amin_cfg_set(p_secret text, p_patch jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update amin_cfg set
    tok = case when x ? 'tok' then (case when x->'tok' = 'null'::jsonb then '{}'::jsonb else tok || (x->'tok') end) else tok end,
    st = case when x ? 'st' then st || (x->'st') else st end,
    oauth_state = case when x ? 'oauth_state' then x->>'oauth_state' else oauth_state end,
    oauth_at = case when x ? 'oauth_state' then now() else oauth_at end,
    since = case when x ? 'since' then (x->>'since')::timestamptz else since end
  where id = 1;
  return true;
end $$;

-- Which of these Zoho message ids Amin already has.
create or replace function public.lm_amin_known(p_secret text, p_mids jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(mid), '[]'::jsonb) from amin_mail where mid in (select jsonb_array_elements_text(coalesce(p_mids, '[]'::jsonb))));
end $$;

create or replace function public.lm_amin_save(p_secret text, p_m jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_m, '{}'::jsonb); nid bigint; c text := x->>'cat';
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if c not in ('spam', 'service', 'user', 'owner', 'info') then c := 'info'; end if;
  insert into amin_mail(mid, fid, at, from_name, from_addr, to_addr, subject, body, cat, tag, gist, why, susp, act, svc, lang, status, draft, draft_v, moved, fb_id)
  values (left(x->>'mid', 40), left(coalesce(x->>'fid', ''), 40), coalesce((x->>'at')::timestamptz, now()), left(coalesce(x->>'from_name', ''), 200),
    left(coalesce(x->>'from_addr', ''), 200), left(coalesce(x->>'to_addr', ''), 400), left(coalesce(x->>'subject', ''), 400), left(coalesce(x->>'body', ''), 8000),
    c, left(coalesce(x->>'tag', ''), 40), left(coalesce(x->>'gist', ''), 300), left(coalesce(x->>'why', ''), 300),
    coalesce((x->>'susp')::boolean, false), coalesce((x->>'act')::boolean, false), left(coalesce(x->>'svc', ''), 60), left(coalesce(x->>'lang', 'ru'), 5),
    case when c = 'owner' or (c = 'service' and coalesce((x->>'act')::boolean, false)) or x->>'status' = 'wait' then 'wait' else 'done' end,
    left(coalesce(x->>'draft', ''), 6000), case when coalesce(x->>'draft', '') <> '' then 1 else 0 end,
    coalesce((x->>'moved')::boolean, false), nullif(x->>'fb_id', '')::bigint)
  on conflict (mid) do nothing
  returning id into nid;
  return nid;
end $$;

create or replace function public.lm_amin_mail(p_secret text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select to_jsonb(m) from amin_mail m where id = p_id);
end $$;

-- p_patch: any of status, draft (draft_v + 1), reminded, moved, fb_id.
create or replace function public.lm_amin_mark(p_secret text, p_id bigint, p_patch jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update amin_mail set
    status = case when x->>'status' in ('wait', 'sent', 'skip', 'later', 'done') then x->>'status' else status end,
    decided = case when x->>'status' in ('sent', 'skip', 'done') then now() else decided end,
    draft = case when x ? 'draft' then left(x->>'draft', 6000) else draft end,
    draft_v = case when x ? 'draft' then draft_v + 1 else draft_v end,
    reminded = case when x ? 'reminded' then now() else reminded end,
    moved = case when x ? 'moved' then coalesce((x->>'moved')::boolean, moved) else moved end,
    fb_id = case when x ? 'fb_id' then nullif(x->>'fb_id', '')::bigint else fb_id end
  where id = p_id;
  return found;
end $$;

-- Letters that wait for the owner longer than p_hours and were not reminded since; «Завтра» ones whose time came.
create or replace function public.lm_amin_due(p_secret text, p_hours int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update amin_mail set status = 'wait', later_at = null where status = 'later' and later_at <= now();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'from_name', from_name, 'from_addr', from_addr, 'gist', gist, 'tag', tag, 'at', at) order by at), '[]'::jsonb)
    from amin_mail where status = 'wait' and cat in ('owner', 'user')
      and at < now() - make_interval(hours => greatest(coalesce(p_hours, 24), 1))
      and (reminded is null or reminded < now() - make_interval(hours => greatest(coalesce(p_hours, 24), 1))));
end $$;

-- A question of a person about the app → «Обращения» (the owner answers there as with any обращение).
create or replace function public.lm_amin_fb(p_secret text, p_title text, p_body text, p_lang text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_feedback(uid, vid, nick, anon, kind, trig, sec, title, body, lang, notify)
  values (null, '', '', true, 'question', 'mail', 'почта', left(coalesce(p_title, ''), 200), left(coalesce(p_body, ''), 4000), case when p_lang = 'en' then 'en' else 'ru' end, false)
  returning id into nid;
  return nid;
end $$;

-- What the team chat («Штаб» → «Спросить») knows about the mail: no bodies, only who and what.
create or replace function public.lm_amin_brief(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'connected', (select coalesce(tok->>'refresh', '') <> '' from amin_cfg where id = 1),
    'st', (select st from amin_cfg where id = 1),
    'letters', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'from', from_name, 'cat', cat, 'tag', tag, 'svc', svc, 'gist', gist, 'status', status, 'act', act, 'susp', susp, 'subject', left(subject, 120)) order by at desc), '[]'::jsonb)
      from (select * from amin_mail where at > now() - make_interval(days => greatest(least(coalesce(p_days, 14), 60), 1)) order by at desc limit 150) m));
end $$;

-- ---------- access ----------
revoke all on function public.lm_amin_state(int), public.lm_amin_app(text, text), public.lm_amin_off(), public.lm_amin_rules(jsonb),
  public.lm_amin_act(bigint, text, text), public.lm_amin_cfg(text), public.lm_amin_cfg_set(text, jsonb), public.lm_amin_known(text, jsonb),
  public.lm_amin_save(text, jsonb), public.lm_amin_mail(text, bigint), public.lm_amin_mark(text, bigint, jsonb), public.lm_amin_due(text, int),
  public.lm_amin_fb(text, text, text, text), public.lm_amin_brief(int) from public;
grant execute on function public.lm_amin_cfg(text), public.lm_amin_cfg_set(text, jsonb), public.lm_amin_known(text, jsonb),
  public.lm_amin_save(text, jsonb), public.lm_amin_mail(text, bigint), public.lm_amin_mark(text, bigint, jsonb), public.lm_amin_due(text, int),
  public.lm_amin_fb(text, text, text, text) to anon, authenticated;
grant execute on function public.lm_amin_state(int), public.lm_amin_app(text, text), public.lm_amin_off(), public.lm_amin_rules(jsonb),
  public.lm_amin_act(bigint, text, text), public.lm_amin_brief(int) to authenticated;

select 'amin ready' as status;
