-- Living Muslim: blog articles written for real questions of people, with the owner's own voice (17.12.2026,
-- mockup /mnt/project-files/author-voice approved by Ильгиз). Paste into Supabase → SQL Editor and press Run.
-- Safe to run again. Needs admin.sql, hakim.sql and blog-approve.sql (already run).
--
-- One row = one question:
--   Рашид finds questions every Monday (api/_voice.js rashidQuestions): Google «People also ask», Search Console,
--   Bing, the AI-search questions where we are not named. He picks 4 himself; the owner can change the choice or add
--   his own, then «Отдать авторам» (a task for «SEO Geo» with the question id).
--   The owner says his opinion by voice (Катиба → «Статьи блога» → «Голос автора»): the audio is turned into text,
--   only the speech is tidied (his words stay), an English version is made, 2 phrases are marked as quotes.
--   An article of the authors carries `question: <id>` in its head; the cron links it here (slug).
--   The build (scripts/blog.mjs) puts the approved words («Так оставить», vst = 'ok') into the article as
--   «Мнение автора» with his photo and the recording. Without them a new article does not go to «Утвердить» (Ильгиз 17.12).

create table if not exists public.blog_voice (
  id text primary key check (id ~ '^[a-z0-9-]{3,140}$'),   -- q-<random> for a question, a-<slug> for an article without one
  q text not null default '',                    -- the question as people ask it (Russian)
  q_en text not null default '',
  tag text not null default '',                  -- Намаз, Никах, Умра…
  src jsonb not null default '[]'::jsonb,        -- where it was found: ["paa", "gsc", "bing", "geo", "own"]
  gap boolean not null default false,            -- no good answer on the web (Рашид's view)
  why text not null default '',                  -- why Рашид chose it, one line
  hints jsonb not null default '[]'::jsonb,      -- 3 prompts for the owner: what he can tell
  n int not null default 0,                      -- shows a month (Search Console / Bing), if known
  st text not null default 'new' check (st in ('new', 'pick', 'sent', 'skip')),
  week date,                                     -- the Monday Рашид found it
  sent_at timestamptz,
  slug text not null default '',                 -- the RU article written for it
  slug_en text not null default '',
  -- the voice
  audio text,                                    -- base64 of the recording (webm/ogg/mp4, at most ~3 minutes)
  mime text not null default '',
  secs int not null default 0,
  raw text not null default '',                  -- what the speech service heard
  ru text not null default '',                   -- his words, tidied
  en text not null default '',                   -- the same words in English («translated from Russian»)
  quotes_ru jsonb not null default '[]'::jsonb,  -- 1–2 phrases of ru shown large
  quotes_en jsonb not null default '[]'::jsonb,
  vst text not null default '' check (vst in ('', 'draft', 'ok')),  -- '' none, draft = to check, ok = «Так оставить»
  vat timestamptz,
  at timestamptz not null default now()
);
create index if not exists blog_voice_slug on public.blog_voice(slug);
alter table public.blog_voice enable row level security;
revoke all on public.blog_voice from anon, authenticated;

create or replace function public._lm_bq_row(v public.blog_voice) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', v.id, 'q', v.q, 'q_en', v.q_en, 'tag', v.tag, 'src', v.src, 'gap', v.gap, 'why', v.why, 'hints', v.hints,
    'n', v.n, 'st', v.st, 'week', v.week, 'sent_at', v.sent_at, 'slug', v.slug, 'slug_en', v.slug_en, 'audio', v.audio is not null,
    'mime', v.mime, 'secs', v.secs, 'raw', v.raw, 'ru', v.ru, 'en', v.en, 'quotes_ru', v.quotes_ru, 'quotes_en', v.quotes_en,
    'vst', v.vst, 'vat', v.vat, 'at', v.at);
$$;
revoke all on function public._lm_bq_row(public.blog_voice) from public, anon, authenticated;

-- ---------- the owner (api/ask.js op 'blog', act voice_*) ----------
create or replace function public.lm_bq_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select jsonb_agg(_lm_bq_row(v) order by v.week desc nulls last, v.at desc) from blog_voice v
    where v.st <> 'skip' or v.at > now() - interval '30 days'), '[]'::jsonb);
end $$;

-- Add or change one row. Only these fields; audio = '' removes the recording.
create or replace function public.lm_bq_set(p_id text, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v blog_voice;
begin
  if not _lm_is_admin() then return null; end if;
  if p_id !~ '^[a-z0-9-]{3,140}$' then return null; end if;
  insert into blog_voice(id) values (p_id) on conflict do nothing;
  update blog_voice set
    q = case when p_patch ? 'q' then left(p_patch->>'q', 300) else q end,
    q_en = case when p_patch ? 'q_en' then left(p_patch->>'q_en', 300) else q_en end,
    tag = case when p_patch ? 'tag' then left(p_patch->>'tag', 40) else tag end,
    src = case when p_patch ? 'src' then coalesce(p_patch->'src', '[]'::jsonb) else src end,
    hints = case when p_patch ? 'hints' then coalesce(p_patch->'hints', '[]'::jsonb) else hints end,
    st = case when p_patch->>'st' in ('new', 'pick', 'sent', 'skip') then p_patch->>'st' else st end,
    sent_at = case when p_patch->>'st' = 'sent' then coalesce(sent_at, now()) else sent_at end,
    slug = case when p_patch ? 'slug' then left(p_patch->>'slug', 120) else slug end,
    slug_en = case when p_patch ? 'slug_en' then left(p_patch->>'slug_en', 120) else slug_en end,
    audio = case when p_patch ? 'audio' then nullif(p_patch->>'audio', '') else audio end,
    mime = case when p_patch ? 'mime' then left(p_patch->>'mime', 60) else mime end,
    secs = case when p_patch ? 'secs' then least(coalesce((p_patch->>'secs')::int, 0), 600) else secs end,
    raw = case when p_patch ? 'raw' then left(p_patch->>'raw', 8000) else raw end,
    ru = case when p_patch ? 'ru' then left(p_patch->>'ru', 4000) else ru end,
    en = case when p_patch ? 'en' then left(p_patch->>'en', 4000) else en end,
    quotes_ru = case when p_patch ? 'quotes_ru' then coalesce(p_patch->'quotes_ru', '[]'::jsonb) else quotes_ru end,
    quotes_en = case when p_patch ? 'quotes_en' then coalesce(p_patch->'quotes_en', '[]'::jsonb) else quotes_en end,
    vst = case when p_patch->>'vst' in ('', 'draft', 'ok') then p_patch->>'vst' else vst end,
    vat = case when p_patch ? 'vst' then now() else vat end
  where id = p_id returning * into v;
  return _lm_bq_row(v);
end $$;

create or replace function public.lm_bq_audio_admin(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select jsonb_build_object('mime', mime, 'b64', audio) from blog_voice where id = p_id and audio is not null);
end $$;

-- ---------- the cron (push secret) ----------
-- Рашид's questions of the week: [{id, q, q_en, tag, src, gap, why, hints, n, pick}]. A question already in the table
-- (the same words) is not added again.
create or replace function public.lm_bq_add(p_secret text, p_list jsonb, p_week date) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; k int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_list, '[]'::jsonb)) loop
    continue when coalesce(x->>'id', '') !~ '^q-[a-z0-9-]{3,40}$' or length(coalesce(x->>'q', '')) < 8;
    continue when exists (select 1 from blog_voice where lower(q) = lower(x->>'q'));
    insert into blog_voice(id, q, q_en, tag, src, gap, why, hints, n, st, week)
    values (x->>'id', left(x->>'q', 300), left(coalesce(x->>'q_en', ''), 300), left(coalesce(x->>'tag', ''), 40), coalesce(x->'src', '[]'::jsonb),
      coalesce((x->>'gap')::boolean, false), left(coalesce(x->>'why', ''), 300), coalesce(x->'hints', '[]'::jsonb), coalesce((x->>'n')::int, 0),
      case when coalesce((x->>'pick')::boolean, false) then 'pick' else 'new' end, p_week)
    on conflict (id) do nothing;
    k := k + 1;
  end loop;
  return k;
end $$;

-- The cron links an article to its question (the head of the file has `question: <id>`).
create or replace function public.lm_bq_link(p_secret text, p_links jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; k int := 0;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  for x in select * from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) loop
    if x->>'lang' = 'en' then update blog_voice set slug_en = left(x->>'slug', 120) where id = x->>'id';
    else update blog_voice set slug = left(x->>'slug', 120) where id = x->>'id'; end if;
    if found then k := k + 1; end if;
  end loop;
  return k;
end $$;

create or replace function public.lm_bq_cron(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'q', q, 'st', st, 'slug', slug, 'slug_en', slug_en, 'vst', vst, 'week', week)) from blog_voice), '[]'::jsonb);
end $$;

-- ---------- public: the build and the authors ----------
-- Questions sent to the authors (with his words if he has said them already) and every approved voice.
create or replace function public.lm_bq_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'q', q, 'q_en', q_en, 'tag', tag, 'hints', case when st = 'sent' then hints else '[]'::jsonb end,
    'slug', slug, 'slug_en', slug_en, 'sent', st = 'sent', 'voice', vst = 'ok',
    'ru', case when vst = 'ok' then ru else '' end, 'en', case when vst = 'ok' then en else '' end,
    'quotes_ru', case when vst = 'ok' then quotes_ru else '[]'::jsonb end, 'quotes_en', case when vst = 'ok' then quotes_en else '[]'::jsonb end,
    'audio', vst = 'ok' and audio is not null, 'mime', case when vst = 'ok' then mime else '' end, 'secs', secs, 'vat', vat)
    order by at desc), '[]'::jsonb)
  from blog_voice where st = 'sent' or vst = 'ok';
$$;
create or replace function public.lm_bq_audio(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('mime', mime, 'b64', audio) from blog_voice where id = p_id and vst = 'ok' and audio is not null;
$$;

revoke all on function public.lm_bq_admin(), public.lm_bq_set(text, jsonb), public.lm_bq_audio_admin(text), public.lm_bq_add(text, jsonb, date),
  public.lm_bq_link(text, jsonb), public.lm_bq_cron(text), public.lm_bq_public(), public.lm_bq_audio(text) from public;
grant execute on function public.lm_bq_admin(), public.lm_bq_set(text, jsonb), public.lm_bq_audio_admin(text) to authenticated;
grant execute on function public.lm_bq_add(text, jsonb, date), public.lm_bq_link(text, jsonb), public.lm_bq_cron(text) to anon, authenticated;
grant execute on function public.lm_bq_public(), public.lm_bq_audio(text) to anon, authenticated;
select 'author-voice ready' as result;
