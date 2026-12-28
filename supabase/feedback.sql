-- Living Muslim: «Обращения» — жалобы, вопросы и пожелания людей через их помощника (Юсуф / Марьям), 05.12.2026.
-- Run once in Supabase → SQL Editor, after admin.sql, nicks.sql and hakim.sql.
-- What it keeps:
--   lm_feedback  one message to the team: a problem (bug), a question, a wish (idea), or a one-tap mood answer
--                («Всё нравится / Есть мелочи / Что-то не работает / Есть идея»). Text, section, phone family,
--                the last error on the screen, an optional screenshot the person attached themselves.
-- The person's nick is kept only when they agreed («Без моего ника» keeps it empty). The owner answers in
-- «Для владельца» → «Обращения»; «Починили ✓» / «Сделано ✓» / a reply goes back to the person through their assistant.

create table if not exists public.lm_feedback (
  id bigserial primary key,
  at timestamptz not null default now(),
  uid uuid,                                   -- auth.users.id of the person (null only for a mood tap without sign-in)
  vid text not null default '',               -- device id (lm.vid), to match errors in lm_errors
  nick text not null default '',              -- empty when the person asked «без моего ника» or has no nick
  anon boolean not null default false,
  kind text not null check (kind in ('bug', 'question', 'idea', 'praise', 'mood')),
  mood text not null default '',              -- mood taps: good | small | bug | idea
  trig text not null default '',              -- what asked: d3, d7, s:<section>, m:<month>, err, self
  sec text not null default '',
  title text not null default '',
  body text not null default '',
  device text not null default '',
  errs text not null default '',
  shot text not null default '',              -- small JPEG data URL, only one the person attached
  lang text not null default 'ru',
  notify boolean not null default true,       -- tell the person when it is done
  status text not null default 'new' check (status in ('new', 'plan', 'later', 'done', 'closed')),
  reply text not null default '',
  done_at timestamptz,
  delivered boolean not null default false    -- the person's assistant has told them the news
);
create index if not exists lm_feedback_at on public.lm_feedback(at desc);
create index if not exists lm_feedback_uid on public.lm_feedback(uid) where not delivered;
alter table public.lm_feedback enable row level security;
revoke all on public.lm_feedback from anon, authenticated;

-- The person's phone: one message (the assistant calls it after the person said «Да, передай»), or a mood tap.
create or replace function public.lm_fb_send(
  p_kind text, p_sec text, p_title text, p_body text, p_device text, p_errs text, p_shot text,
  p_anon boolean, p_notify boolean, p_vid text, p_lang text, p_mood text, p_trig text)
returns bigint language plpgsql volatile security definer set search_path = public as $$
declare
  a uuid := auth.uid();
  k text := coalesce(p_kind, '');
  n text := '';
  v text := left(coalesce(p_vid, ''), 40);
  i bigint;
begin
  if k not in ('bug', 'question', 'idea', 'praise', 'mood') then return null; end if;
  if a is null and k <> 'mood' then return null; end if;
  if a is null and v = '' then return null; end if;
  -- Limits: 15 a day from one person or phone, 600 an hour for everyone.
  if (select count(*) from lm_feedback where at > now() - interval '1 day' and ((a is not null and uid = a) or (a is null and vid = v))) >= 15 then return null; end if;
  if (select count(*) from lm_feedback where at > now() - interval '1 hour') >= 600 then return null; end if;
  if a is not null and not coalesce(p_anon, false) then
    select coalesce(nick, '') into n from users where auth_id = a order by created desc limit 1;
  end if;
  insert into lm_feedback(uid, vid, nick, anon, kind, mood, trig, sec, title, body, device, errs, shot, lang, notify)
  values (a, v, coalesce(n, ''), coalesce(p_anon, false), k, left(coalesce(p_mood, ''), 10), left(coalesce(p_trig, ''), 40),
    left(coalesce(p_sec, ''), 40), left(coalesce(p_title, ''), 200), left(coalesce(p_body, ''), 3000), left(coalesce(p_device, ''), 80),
    left(coalesce(p_errs, ''), 600),
    case when coalesce(p_shot, '') like 'data:image/jpeg;base64,%' and length(p_shot) <= 400000 then p_shot else '' end,
    case when p_lang = 'en' then 'en' else 'ru' end, coalesce(p_notify, true))
  returning id into i;
  return i;
end $$;
revoke all on function public.lm_fb_send(text, text, text, text, text, text, text, boolean, boolean, text, text, text, text) from public;
grant execute on function public.lm_fb_send(text, text, text, text, text, text, text, boolean, boolean, text, text, text, text) to anon, authenticated;

-- The person's phone: news about their own messages that their assistant has not told them yet.
create or replace function public.lm_fb_news()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'sec', sec, 'title', title, 'status', status, 'reply', reply, 'at', at) order by id), '[]'::jsonb)
  from lm_feedback
  where auth.uid() is not null and uid = auth.uid() and not delivered and kind <> 'mood'
    and (reply <> '' or (status = 'done' and notify));
$$;
revoke all on function public.lm_fb_news() from public;
grant execute on function public.lm_fb_news() to authenticated;

drop function if exists public.lm_fb_seen(bigint[]);
create or replace function public.lm_fb_seen(p_ids jsonb)
returns void language sql volatile security definer set search_path = public as $$
  update lm_feedback set delivered = true where auth.uid() is not null and uid = auth.uid()
    and id in (select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p_ids, '[]'::jsonb)) x where jsonb_typeof(x) = 'number');
$$;
revoke all on function public.lm_fb_seen(jsonb) from public;
grant execute on function public.lm_fb_seen(jsonb) to authenticated;

-- The owner: «Обращения». For each message Hakim's notes: how many other people wrote about a problem in the
-- same section within a day, and errors on that phone around that time (lm_errors from hakim.sql).
create or replace function public.lm_fb_admin(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 180)));
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'at', f.at, 'nick', f.nick, 'anon', f.anon, 'kind', f.kind, 'sec', f.sec, 'title', f.title, 'body', f.body,
        'device', f.device, 'errs', f.errs, 'shot', f.shot <> '', 'lang', f.lang, 'notify', f.notify, 'status', f.status,
        'reply', f.reply, 'done_at', f.done_at, 'delivered', f.delivered, 'trig', f.trig,
        'same', case when f.kind = 'bug' and f.sec <> '' then (select count(distinct coalesce(g.uid::text, g.vid)) from lm_feedback g
                  where g.kind = 'bug' and g.sec = f.sec and g.id <> f.id and g.at between f.at - interval '1 day' and f.at + interval '1 day'
                    and coalesce(g.uid::text, g.vid) <> coalesce(f.uid::text, f.vid)) else 0 end,
        'err_near', case when f.vid <> '' then (select jsonb_build_object('n', count(*), 'msg', (array_agg(e.msg || ' · ' || e.path order by e.at desc))[1])
                  from lm_errors e where e.vid = f.vid and e.at between f.at - interval '30 minutes' and f.at + interval '5 minutes') else null end
      ) order by f.id desc), '[]'::jsonb)
      from (select * from lm_feedback where at > d0 and kind <> 'mood' order by id desc limit 300) f),
    'moods', (select coalesce(jsonb_object_agg(mood, n), '{}'::jsonb) from (select mood, count(*) n from lm_feedback where at > d0 and kind = 'mood' group by mood) m),
    'counts', (select jsonb_build_object(
        'new', count(*) filter (where status = 'new'),
        'bug', count(*) filter (where kind = 'bug' and status in ('new', 'plan')),
        'question', count(*) filter (where kind = 'question' and status = 'new'),
        'idea', count(*) filter (where kind = 'idea' and status in ('new', 'plan')))
      from lm_feedback where at > d0 and kind <> 'mood'));
end $$;
revoke all on function public.lm_fb_admin(int) from public;
grant execute on function public.lm_fb_admin(int) to authenticated;

-- The owner: the screenshot of one message (sent only when he opens it).
create or replace function public.lm_fb_shot(p_id bigint)
returns text language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() then (select shot from lm_feedback where id = p_id) end;
$$;
revoke all on function public.lm_fb_shot(bigint) from public;
grant execute on function public.lm_fb_shot(bigint) to authenticated;

-- The owner: «Починили ✓» / «Сделано ✓» (done), «В план», «Позже», «Закрыть», or a reply in words.
-- Anything new for the person (done or a reply) is delivered again by their assistant.
create or replace function public.lm_fb_set(p_id bigint, p_status text, p_reply text default null)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return false; end if;
  if p_status is not null and p_status not in ('new', 'plan', 'later', 'done', 'closed') then return false; end if;
  update lm_feedback set
    status = coalesce(p_status, status),
    done_at = case when p_status = 'done' then now() when p_status is not null then null else done_at end,
    reply = case when p_reply is not null then left(trim(p_reply), 1000) else reply end,
    delivered = case when p_status = 'done' or (p_reply is not null and trim(p_reply) <> '') then false else delivered end
  where id = p_id;
  return found;
end $$;
revoke all on function public.lm_fb_set(bigint, text, text) from public;
grant execute on function public.lm_fb_set(bigint, text, text) to authenticated;

-- Hakim (server, push secret): a problem in one section from 3 or more different people within 3 hours.
create or replace function public.lm_fb_burst(p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else (
    select coalesce(jsonb_agg(jsonb_build_object('sec', sec, 'n', n, 'sample', sample)), '[]'::jsonb) from (
      select sec, count(distinct coalesce(uid::text, vid)) n, (array_agg(title order by id desc))[1] sample
      from lm_feedback where kind = 'bug' and status in ('new', 'plan') and at > now() - interval '3 hours' and sec <> ''
      group by sec having count(distinct coalesce(uid::text, vid)) >= 3) b) end;
$$;
revoke all on function public.lm_fb_burst(text) from public;
grant execute on function public.lm_fb_burst(text) to anon;

-- Hakim's morning summary (server): yesterday's messages and the ideas of the week, grouped by section.
create or replace function public.lm_fb_digest(p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else jsonb_build_object(
    'yesterday', (select jsonb_build_object(
        'bug', count(*) filter (where kind = 'bug'), 'question', count(*) filter (where kind = 'question'),
        'idea', count(*) filter (where kind = 'idea'), 'praise', count(*) filter (where kind = 'praise'),
        'mood_good', count(*) filter (where kind = 'mood' and mood = 'good'),
        'mood_small', count(*) filter (where kind = 'mood' and mood = 'small'),
        'mood_bug', count(*) filter (where kind = 'mood' and mood = 'bug'))
      from lm_feedback where at >= date_trunc('day', now() at time zone 'utc') - interval '1 day' and at < date_trunc('day', now() at time zone 'utc')),
    'open_bugs', (select coalesce(jsonb_agg(jsonb_build_object('sec', sec, 'title', title, 'at', at) order by id desc), '[]'::jsonb)
      from (select * from lm_feedback where kind = 'bug' and status in ('new', 'plan') order by id desc limit 15) b),
    'ideas_7d', (select coalesce(jsonb_agg(jsonb_build_object('sec', sec, 'title', title) order by id desc), '[]'::jsonb)
      from (select * from lm_feedback where kind = 'idea' and at > now() - interval '7 days' order by id desc limit 40) i)) end;
$$;
revoke all on function public.lm_fb_digest(text) from public;
grant execute on function public.lm_fb_digest(text) to anon;
