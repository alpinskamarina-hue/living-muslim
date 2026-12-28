-- «Кутуби · библиотекарь», a team assistant of «Штаб» (09.12.2026, mockup /mnt/project-files/books-agent approved,
-- name chosen by Ильгиз). Paste into Supabase → SQL Editor and press Run. Safe to run again. Only adds.
-- Needs admin.sql (_lm_is_admin), push.sql (_lm_secret_ok), learn.sql (_lm_learn_agent).
--
-- Кутуби finds books and puts them on the shelf «Книги» of the app:
--   • from Telegram: the owner sends or forwards a file to our bot @Living_muslim_bot, or adds the bot to his own channel
--     or group with books (the owner turns each chat on). Files up to 20 MB (the Bot API limit). Every book from Telegram
--     waits for the owner: «Только мне» / «Для всех» (only a free book or with the publisher's permission) / «Отклонить».
--   • from open libraries (Project Gutenberg, Open Library / Internet Archive public domain, Викитека): by the owner's
--     search tasks (every week) or his request. Free books go on the shelf «Для всех» by his trust rule.
-- Two shelves: «Только мне» (shelf mine: only the owner sees it in his «Книги») and «Для всех» (shelf all: every user sees
-- it in «Книги» → «Библиотека Living Muslim»). The files live in Vercel Blob. Pirate channels and paid books never go to «Для всех».
-- 09.12.2026 (mockup /mnt/project-files/books-shelves approved): «для кого» (aud), тема (topic), возраст детей (age); Кутуби
-- cleans titles made of file names (orig keeps the old one) and sorts every book; the owner fixes it in the room.

create table if not exists public.kutubi_books (
  id bigserial primary key,
  created timestamptz not null default now(),
  src text not null default 'tg' check (src in ('tg', 'lib', 'ask')),         -- tg: from Telegram; lib: a search task; ask: the owner's request
  title text not null default '',
  author text not null default '',
  year int,                                                                    -- of this edition or translation, if known
  lang text not null default 'ru',
  genre text not null default 'islam' check (genre in ('islam', 'self', 'biz', 'tech', 'fiction')),
  about text not null default '',                                              -- one or two lines in Russian
  lic text not null default 'ask' check (lic in ('free', 'perm', 'ask', 'paid', 'pirate')),  -- free: public domain or free to share; perm: the owner said there is permission
  lic_why text not null default '',                                            -- why, in Russian, short
  shelf text not null default 'none' check (shelf in ('none', 'mine', 'all')),
  status text not null default 'wait' check (status in ('wait', 'ok', 'off')),
  file jsonb not null default '{}'::jsonb,                                     -- {url (Blob), name, kind: pdf|epub|txt, size, src (where it was downloaded from)}
  link text not null default '',                                               -- the page of the book at the source
  tg jsonb not null default '{}'::jsonb,                                       -- {chat, title, msg, q (the owner's message with the buttons)}
  k text,                                                                      -- tg file_unique_id or the source link: not twice
  task text not null default '',                                               -- which search found it
  edited timestamptz
);
-- «Для кого»: '{}' = всем; sisters, brothers, parents, spouses (18+, never shown to children), kids.
alter table public.kutubi_books add column if not exists aud text[] not null default '{}';
-- Тема: aqida (Вера), quran, sira (Сира и сахабы), heart (Сердце и нравы), fiqh, money, history, mind (Мышление), other; '' = not sorted yet.
alter table public.kutubi_books add column if not exists topic text not null default '';
alter table public.kutubi_books add column if not exists age text not null default '';      -- for kids: 3-6 | 7-10 | 11-14
alter table public.kutubi_books add column if not exists orig text not null default '';     -- the title before Кутуби cleaned it
alter table public.kutubi_books add column if not exists sorted timestamptz;                -- when Кутуби sorted it (null = not yet)
alter table public.kutubi_books add column if not exists fixed timestamptz;                 -- when the owner checked or fixed it
create unique index if not exists kutubi_books_k on public.kutubi_books (k) where k is not null;
create index if not exists kutubi_books_created on public.kutubi_books (created desc);
create index if not exists kutubi_books_shelf on public.kutubi_books (shelf, status);

create table if not exists public.kutubi_cfg (
  id int primary key default 1 check (id = 1),
  cfg jsonb not null default '{}'::jsonb,   -- hired, off, libs {gut, ol, ws: bool}, tasks [{id, t, n, dow, on, lang}], trust {lib: ask|report|self}, never [..]
  tg jsonb not null default '{}'::jsonb,    -- owner {chat, name, at}, code, chats {"<id>": {title, type, on, at}}, hook {ok, url, err, at}
  st jsonb not null default '{}'::jsonb     -- last runs, errors, ran {task id: day}
);
insert into public.kutubi_cfg(id) values (1) on conflict do nothing;
alter table public.kutubi_books enable row level security;
alter table public.kutubi_cfg enable row level security;
revoke all on public.kutubi_books, public.kutubi_cfg from anon, authenticated;

-- ---------- for the server (api/_kutubi.js), with the push secret ----------
create or replace function public.lm_kutubi_data(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'cfg', (select cfg from kutubi_cfg where id = 1),
    'tg', (select tg from kutubi_cfg where id = 1),
    'st', (select st from kutubi_cfg where id = 1),
    'have', (select coalesce(jsonb_agg(jsonb_build_object('t', lower(title), 'a', lower(author))), '[]'::jsonb)
             from (select title, author from kutubi_books where status <> 'off' order by id desc limit 300) x));
end $$;

-- One book by id (for the buttons in Telegram).
create or replace function public.lm_kutubi_book(p_secret text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select to_jsonb(b) from kutubi_books b where id = p_id);
end $$;

create or replace function public._kb_aud(x jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct v) filter (where v in ('sisters', 'brothers', 'parents', 'spouses', 'kids')), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(x) = 'array' then x else '[]'::jsonb end) v $$;
create or replace function public._kb_topic(x text) returns text language sql immutable as $$
  select case when x in ('aqida', 'quran', 'sira', 'heart', 'fiqh', 'money', 'history', 'mind', 'other') then x else '' end $$;
create or replace function public._kb_age(x text) returns text language sql immutable as $$
  select case when x in ('3-6', '7-10', '11-14') then x else '' end $$;

-- The books to sort (server): p_all = every book, else only the ones not sorted yet.
create or replace function public.lm_kutubi_list(p_secret text, p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'orig', orig, 'author', author, 'about', about, 'lang', lang,
      'kind', file->>'kind', 'name', file->>'name', 'aud', aud, 'topic', topic, 'age', age) order by id), '[]'::jsonb)
    from (select * from kutubi_books where status <> 'off' and fixed is null and (coalesce(p_all, false) or sorted is null) order by id limit 200) b);
end $$;

-- p_new (new books, returns their ids; a book with the same k is skipped → null in ids), p_upd ([{id, patch}]),
-- p_st (merged into st), p_tg (merged into tg; p_tg.chats is merged chat by chat), p_cfg (merged into cfg).
create or replace function public.lm_kutubi_srv(p_secret text, p_new jsonb default null, p_upd jsonb default null, p_st jsonb default null, p_tg jsonb default null, p_cfg jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; ids jsonb := '[]'::jsonb; nid bigint; p jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_new) = 'array' then p_new else '[]'::jsonb end) limit 20 loop
    nid := null;
    insert into kutubi_books(src, title, author, year, lang, genre, about, lic, lic_why, shelf, status, file, link, tg, k, task, aud, topic, age, sorted)
    values (case when x->>'src' in ('tg', 'lib', 'ask') then x->>'src' else 'tg' end,
      left(coalesce(x->>'title', ''), 200), left(coalesce(x->>'author', ''), 160), nullif(x->>'year', '')::int, left(coalesce(x->>'lang', 'ru'), 8),
      case when x->>'genre' in ('islam', 'self', 'biz', 'tech', 'fiction') then x->>'genre' else 'islam' end,
      left(coalesce(x->>'about', ''), 600),
      case when x->>'lic' in ('free', 'perm', 'ask', 'paid', 'pirate') then x->>'lic' else 'ask' end, left(coalesce(x->>'lic_why', ''), 400),
      case when x->>'shelf' in ('none', 'mine', 'all') then x->>'shelf' else 'none' end,
      case when x->>'status' in ('wait', 'ok', 'off') then x->>'status' else 'wait' end,
      coalesce(x->'file', '{}'::jsonb), left(coalesce(x->>'link', ''), 600), coalesce(x->'tg', '{}'::jsonb), nullif(left(x->>'k', 400), ''), left(coalesce(x->>'task', ''), 160),
      _kb_aud(x->'aud'), _kb_topic(x->>'topic'), _kb_age(x->>'age'), case when _kb_topic(x->>'topic') <> '' then now() end)
    on conflict do nothing returning id into nid;
    ids := ids || coalesce(to_jsonb(nid), 'null'::jsonb);
  end loop;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_upd) = 'array' then p_upd else '[]'::jsonb end) limit 40 loop
    p := coalesce(x->'patch', '{}'::jsonb);
    update kutubi_books set
      status = case when p->>'status' in ('wait', 'ok', 'off') then p->>'status' else status end,
      shelf = case when p->>'shelf' in ('none', 'mine', 'all') then p->>'shelf' else shelf end,
      lic = case when p->>'lic' in ('free', 'perm', 'ask', 'paid', 'pirate') then p->>'lic' else lic end,
      lic_why = case when p ? 'lic_why' then left(p->>'lic_why', 400) else lic_why end,
      file = case when p ? 'file' then file || (p->'file') else file end,
      tg = case when p ? 'tg' then tg || (p->'tg') else tg end,
      title = case when p ? 'title' then left(p->>'title', 200) else title end,
      author = case when p ? 'author' then left(p->>'author', 160) else author end,
      about = case when p ? 'about' then left(p->>'about', 600) else about end,
      year = case when p ? 'year' then nullif(p->>'year', '')::int else year end,
      lang = case when p ? 'lang' then left(p->>'lang', 8) else lang end,
      genre = case when p->>'genre' in ('islam', 'self', 'biz', 'tech', 'fiction') then p->>'genre' else genre end,
      aud = case when p ? 'aud' then _kb_aud(p->'aud') else aud end,
      topic = case when p ? 'topic' then _kb_topic(p->>'topic') else topic end,
      age = case when p ? 'age' then _kb_age(p->>'age') else age end,
      orig = case when p ? 'title' and coalesce(p->>'title', '') <> title and orig = '' then title else orig end,
      sorted = case when p ? 'topic' then now() else sorted end,
      edited = now()
    where id = (x->>'id')::bigint;
  end loop;
  if jsonb_typeof(p_st) = 'object' then update kutubi_cfg set st = st || p_st where id = 1; end if;
  if jsonb_typeof(p_cfg) = 'object' then update kutubi_cfg set cfg = cfg || p_cfg where id = 1; end if;
  if jsonb_typeof(p_tg) = 'object' then
    update kutubi_cfg set tg = (tg || (p_tg - 'chats')) || jsonb_build_object('chats',
      jsonb_strip_nulls(coalesce(tg->'chats', '{}'::jsonb) || coalesce(p_tg->'chats', '{}'::jsonb))) where id = 1;
  end if;
  return jsonb_build_object('ids', ids);
end $$;

-- ---------- for the owner («Штаб» → Кутуби), checked by the signed-in email ----------
create or replace function public.lm_kutubi_state(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(least(coalesce(p_days, 30), 365), 1)); t jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  select tg into t from kutubi_cfg where id = 1;
  return jsonb_build_object(
    'cfg', (select cfg from kutubi_cfg where id = 1),
    -- the link code is only for the «Подключить» link the server gives; the room sees whether he is linked
    'tg', (t - 'code') || jsonb_build_object('linked', coalesce(t#>>'{owner,chat}', '') <> ''),
    'st', (select st from kutubi_cfg where id = 1),
    'books', (select coalesce(jsonb_agg(to_jsonb(b) - 'k' order by b.id desc), '[]'::jsonb) from kutubi_books b
              where b.status = 'wait' or b.created > d0 or b.status = 'ok'),
    'n', jsonb_build_object(
      'all', (select count(*) from kutubi_books where status = 'ok' and shelf = 'all'),
      'mine', (select count(*) from kutubi_books where status = 'ok' and shelf = 'mine'),
      'wait', (select count(*) from kutubi_books where status = 'wait'),
      'off', (select count(*) from kutubi_books where status = 'off' and created > d0),
      'unsorted', (select count(*) from kutubi_books where status <> 'off' and sorted is null and fixed is null),
      'check', (select count(*) from kutubi_books where status <> 'off' and sorted is not null and fixed is null)));
end $$;

-- mine → on the owner's shelf; all → for everyone (only a free book or one with permission: p_perm = true says
-- «У нас есть разрешение»); off → rejected; back → waits again.
create or replace function public.lm_kutubi_act(p_id bigint, p_act text, p_perm boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d kutubi_books;
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  select * into d from kutubi_books where id = p_id;
  if d.id is null then return jsonb_build_object('r', 'none'); end if;
  if p_act = 'mine' then update kutubi_books set status = 'ok', shelf = 'mine', edited = now() where id = d.id;
  elsif p_act = 'all' then
    if d.lic = 'pirate' then return jsonb_build_object('r', 'pirate'); end if;
    if d.lic not in ('free', 'perm') and not coalesce(p_perm, false) then return jsonb_build_object('r', 'lic'); end if;
    update kutubi_books set status = 'ok', shelf = 'all', lic = case when lic in ('free', 'perm') then lic else 'perm' end,
      lic_why = case when lic in ('free', 'perm') then lic_why else 'Ильгиз: есть разрешение издателя' end, edited = now() where id = d.id;
  elsif p_act = 'off' then update kutubi_books set status = 'off', shelf = 'none', edited = now() where id = d.id;
  elsif p_act = 'back' then update kutubi_books set status = 'wait', shelf = 'none', edited = now() where id = d.id;
  else return jsonb_build_object('r', 'none'); end if;
  return jsonb_build_object('r', 'ok');
end $$;

-- The owner fixes a book: title, author, about, aud, topic, age; or p_patch.ok = true: «всё верно» (fixed, no change).
-- p_id = 0 with p_patch.ok: every sorted book is checked.
create or replace function public.lm_kutubi_edit(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return jsonb_build_object('r', 'auth'); end if;
  if coalesce(p_id, 0) = 0 then
    if coalesce((p->>'ok')::boolean, false) then update kutubi_books set fixed = now() where sorted is not null and fixed is null; end if;
    return jsonb_build_object('r', 'ok');
  end if;
  update kutubi_books set
    orig = case when p ? 'title' and left(p->>'title', 200) <> title and orig = '' then title else orig end,
    title = case when coalesce(p->>'title', '') <> '' then left(p->>'title', 200) else title end,
    author = case when p ? 'author' then left(p->>'author', 160) else author end,
    about = case when p ? 'about' then left(p->>'about', 600) else about end,
    aud = case when p ? 'aud' then _kb_aud(p->'aud') else aud end,
    topic = case when p ? 'topic' then _kb_topic(p->>'topic') else topic end,
    age = case when p ? 'age' then _kb_age(p->>'age') else age end,
    sorted = coalesce(sorted, now()), fixed = now(), edited = now()
  where id = p_id;
  return jsonb_build_object('r', case when found then 'ok' else 'none' end);
end $$;

-- «Нанять», pause, libraries, search tasks, trust, the owner's «никогда»; p_cfg.chat = {id, on} turns a Telegram chat on/off,
-- p_cfg.chat_del = id forgets it.
create or replace function public.lm_kutubi_cfg_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_cfg, '{}'::jsonb); k text;
begin
  if not _lm_is_admin() then return null; end if;
  if jsonb_typeof(x->'chat') = 'object' and coalesce(x#>>'{chat,id}', '') <> '' then
    k := x#>>'{chat,id}';
    update kutubi_cfg set tg = jsonb_set(tg, array['chats', k, 'on'], to_jsonb(coalesce((x#>>'{chat,on}')::boolean, false)), true)
      where id = 1 and tg->'chats' ? k;
  end if;
  if coalesce(x->>'chat_del', '') <> '' then update kutubi_cfg set tg = jsonb_set(tg, '{chats}', coalesce(tg->'chats', '{}'::jsonb) - (x->>'chat_del')) where id = 1; end if;
  if x ? 'unlink' then update kutubi_cfg set tg = tg - 'owner' where id = 1; end if;
  update kutubi_cfg set cfg = cfg || (x - 'chat' - 'chat_del' - 'unlink') where id = 1;
  return (select cfg from kutubi_cfg where id = 1);
end $$;

-- ---------- for everyone: the shelf «Для всех» (Книги → «Библиотека Living Muslim») ----------
create or replace function public.lm_books_lib() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'author', author, 'year', year, 'lang', lang, 'genre', genre,
    'about', about, 'url', file->>'url', 'kind', file->>'kind', 'size', file->'size', 'aud', aud, 'topic', topic, 'age', age, 'orig', orig, 'name', file->>'name') order by id desc), '[]'::jsonb)
  from (select * from kutubi_books where status = 'ok' and shelf = 'all' and coalesce(file->>'url', '') <> '' order by id desc limit 500) b;
$$;

-- ---------- «Обучение»: Кутуби gets his own folder ----------
create or replace function public._lm_learn_agent(p text) returns boolean language sql immutable as $$
  select p in ('khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'all') $$;

-- ---------- access ----------
revoke all on function public.lm_kutubi_data(text), public.lm_kutubi_book(text, bigint), public.lm_kutubi_srv(text, jsonb, jsonb, jsonb, jsonb, jsonb),
  public.lm_kutubi_state(int), public.lm_kutubi_act(bigint, text, boolean), public.lm_kutubi_cfg_set(jsonb), public.lm_books_lib(),
  public.lm_kutubi_list(text, boolean), public.lm_kutubi_edit(bigint, jsonb) from public;
grant execute on function public.lm_kutubi_list(text, boolean) to anon, authenticated;
grant execute on function public.lm_kutubi_edit(bigint, jsonb) to authenticated;
grant execute on function public.lm_kutubi_data(text), public.lm_kutubi_book(text, bigint), public.lm_kutubi_srv(text, jsonb, jsonb, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.lm_kutubi_state(int), public.lm_kutubi_act(bigint, text, boolean), public.lm_kutubi_cfg_set(jsonb) to authenticated;
grant execute on function public.lm_books_lib() to anon, authenticated;

select 'kutubi ready' as status;
