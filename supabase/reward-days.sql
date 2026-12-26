-- «1 действие = 1 день» (26.12.2026, макет /mnt/project-files/reward-days утверждён Ильгизом): a newcomer gets three hours of any
-- paid service (a day until 12:17 on 26.12.2026, Ильгиз: too much) for each first step (nick, circle, account, …), sees the days in «Профиль → Мои дни» and spends them on a
-- service once payments are switched on (src/rewards.ts, components/Rewards.tsx).
-- Only what is really done counts (Ильгиз, 26.12.2026), never a tap. The server checks itself: the nick, the account, a circle
-- with other people in it, a message that is there, a way for reminders to arrive, days with the app, a friend. Three things
-- live only on the phone, which reports a bare code after the work is done: 'habit3' (a habit kept on three days, and the
-- server must have seen the person on three days too), 'lesson3' (a lesson to the end, 3 minutes or more), 'install' (opened
-- from the home screen). Each counts once. The codes of the first version ('habit', 'lesson', 'remind') give nothing now.
-- A friend counts when they came by the link, saved the account and began to use the app; opening the link is not enough.
-- Never rewarded: prayer, Quran, sadaqa, fasting. No lotteries, days are not sold or passed on, they do not expire.
-- Limits: at most 30 days in stock. «Наставник» and «Умра» are not opened by days.
-- Run once in Supabase → SQL Editor, after schema, nicks, claim-fix, chat, dm, ref-links, store-pay, push, tg-remind and mail-letters. Safe to run again.
-- Undo: drop trigger lm_first_nick on public.users; then drop the lm_reward* / lm_first* functions and tables below
-- (services already opened by days stay in svc_grants, source 'days:…').

-- Each row = 3 hours (hours). key: a step ('nick', 'circle', 'acct', 'msg', 'habit', 'lesson', 'remind', 'install'), 'week:<Monday>',
-- 'friend:<uid>' (this person came by my link and stayed) or 'invited' (I came by someone's link). 'ref' (a link was opened) was
-- given only on 26.12.2026; those days stay.
create table if not exists public.lm_rewards (
  uid uuid not null references public.users(uid) on delete cascade,
  key text not null,
  at timestamptz not null default now(),
  told boolean not null default false,          -- the phone has already said «+1 день»
  primary key (uid, key)
);
-- What was given before the change of 26.12.2026 stays a whole day, as it was promised; everything new is 3 hours.
alter table public.lm_rewards add column if not exists hours int not null default 24;
alter table public.lm_rewards alter column hours set default 3;
-- The days the app was opened, only for «5 из 7 дней» (older than two weeks are deleted).
create table if not exists public.lm_reward_visits (
  uid uuid not null references public.users(uid) on delete cascade,
  day date not null,
  primary key (uid, day)
);
create table if not exists public.lm_reward_spent (
  id bigserial primary key,
  uid uuid not null references public.users(uid) on delete cascade,
  svc text not null,
  days int not null check (days > 0),
  at timestamptz not null default now()
);
alter table public.lm_reward_spent add column if not exists hours int;
update public.lm_reward_spent set hours = days * 24 where hours is null;
alter table public.lm_reward_spent alter column days drop not null; -- only rows of the first version have it
create index if not exists lm_reward_spent_uid on public.lm_reward_spent (uid);
-- Who came by whose link. dev: a one-way mark of the device, so one phone is not a new friend twice.
create table if not exists public.lm_reward_friends (
  uid uuid primary key references public.users(uid) on delete cascade,
  by_uid uuid not null references public.users(uid) on delete cascade,
  dev text not null unique,
  at timestamptz not null default now()
);
create index if not exists lm_reward_friends_by on public.lm_reward_friends (by_uid, at);
-- «Первая тысяча»: the first 1000 people with a nick, by turn.
create table if not exists public.lm_first (
  uid uuid primary key references public.users(uid) on delete cascade,
  n int not null unique check (n between 1 and 1000)
);
alter table public.lm_rewards enable row level security;
alter table public.lm_reward_visits enable row level security;
alter table public.lm_reward_spent enable row level security;
alter table public.lm_reward_friends enable row level security;
alter table public.lm_first enable row level security;
revoke all on public.lm_rewards, public.lm_reward_visits, public.lm_reward_spent, public.lm_reward_friends, public.lm_first from anon, authenticated;

-- ---------- the first thousand ----------
create or replace function public._lm_first_nick() returns trigger
language plpgsql security definer set search_path = public as $$
declare k int;
begin
  if coalesce(new.nick, '') = '' then return new; end if;
  -- a badge must never stand in the way of taking a nick
  begin
    if (select count(*) from lm_first) >= 1000 or exists (select 1 from lm_first where uid = new.uid) then return new; end if;
    perform pg_advisory_xact_lock(hashtext('lm_first'));
    select coalesce(max(n), 0) + 1 into k from lm_first;
    if k <= 1000 then insert into lm_first(uid, n) values (new.uid, k) on conflict do nothing; end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public._lm_first_nick() from public, anon, authenticated;
drop trigger if exists lm_first_nick on public.users;
create trigger lm_first_nick after insert or update of nick on public.users for each row execute function public._lm_first_nick();
-- Those who already have a nick, in the order they came.
insert into public.lm_first(uid, n)
  select uid, m + row_number() over (order by created, uid) from (
    select u.uid, u.created, (select coalesce(max(n), 0) from public.lm_first) m from public.users u
    where coalesce(u.nick, '') <> '' and not exists (select 1 from public.lm_first f where f.uid = u.uid)
    order by u.created, u.uid limit greatest(0, 1000 - (select coalesce(max(n), 0) from public.lm_first))) x
  on conflict do nothing;

-- ---------- the days ----------
create or replace function public._lm_reward_hours(p_uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select (select coalesce(sum(hours), 0) from lm_rewards where uid = p_uid)::int - (select coalesce(sum(hours), 0) from lm_reward_spent where uid = p_uid)::int;
$$;
revoke all on function public._lm_reward_hours(uuid) from public, anon, authenticated;
-- Whole days, for an app that has not been updated yet.
create or replace function public._lm_reward_left(p_uid uuid) returns int
language sql stable security definer set search_path = public as $$ select _lm_reward_hours(p_uid) / 24 $$;
-- Three more hours, once per key and not over 30 days in stock. The caller holds the person's row.
create or replace function public._lm_reward_give(p_uid uuid, p_key text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if exists (select 1 from lm_rewards where uid = p_uid and key = p_key) or _lm_reward_hours(p_uid) >= 720 then return false; end if;
  insert into lm_rewards(uid, key) values (p_uid, p_key) on conflict do nothing;
  return found;
end $$;
revoke all on function public._lm_reward_left(uuid), public._lm_reward_give(uuid, text) from public, anon, authenticated;

-- What b may be told about a: a first name, and for a stranger's eyes only if a lets people find them.
create or replace function public._lm_reward_name(p_a uuid, p_b uuid) returns text
language sql stable security definer set search_path = public as $$
  select split_part(trim(a.name), ' ', 1) from users a, users b
  where a.uid = p_a and b.uid = p_b and coalesce(a.findable, true) and (not coalesce(a.sisters_only, false) or b.gender = 'f');
$$;
-- The same about a friend who came: without a nick they stay a number.
create or replace function public._lm_reward_friend(p_a uuid, p_b uuid) returns text
language sql stable security definer set search_path = public as $$
  select _lm_reward_name(p_a, p_b) where exists (select 1 from users where uid = p_a and coalesce(nick, '') <> '');
$$;
revoke all on function public._lm_reward_name(uuid, uuid), public._lm_reward_friend(uuid, uuid) from public, anon, authenticated;

-- Is this file on the server? (the app hides the days until it is)
create or replace function public.lm_reward_ready() returns boolean language sql immutable as $$ select true $$;

-- Is there another person in this circle? A circle made for oneself is not joining one; a private chat is not a circle.
create or replace function public._lm_reward_circle(p_code text, p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where code = p_code and uid = p_uid) and exists (select 1 from members where code = p_code and uid <> p_uid)
    and not exists (select 1 from dms where code = p_code);
$$;
revoke all on function public._lm_reward_circle(text, uuid) from public, anon, authenticated;

-- Gives what is due and returns my days. p_claims: codes of the steps done on this phone, and for reminders the hash of what
-- they arrive by ('push:<32 hex>', 'tg:<32 hex>'), only looked up, not kept; p_vid: this phone; p_from: the code of the link
-- this phone first came by. inv: someone's invitation still waits for me to save the account and begin.
create or replace function public.lm_reward_sync(p_uid uuid, p_token text, p_claims text[] default '{}', p_vid text default '', p_from text default '') returns json
language plpgsql volatile security definer set search_path = public as $$
declare u users; d date := (now() at time zone 'utc')::date; mon date := date_trunc('week', now() at time zone 'utc')::date; inviter uuid; mark text; fresh json; wk int; days int; waits boolean := false;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  -- a friend's sync also gives a day to the one who invited: both rows are taken in one order, so two friends cannot block each other
  if coalesce(p_from, '') ~ '^[a-z0-9]{4,10}$' and coalesce(p_vid, '') ~ '^[A-Za-z0-9_-]{8,64}$' and not exists (select 1 from lm_reward_friends where uid = p_uid) then
    select uid into inviter from lm_refs where code = p_from and uid <> p_uid;
  end if;
  perform 1 from users where uid in (p_uid, inviter) order by uid for update;
  select * into u from users where uid = p_uid;

  if coalesce(u.nick, '') <> '' then perform _lm_reward_give(p_uid, 'nick'); end if;
  if u.auth_id is not null then perform _lm_reward_give(p_uid, 'acct'); end if;
  if exists (select 1 from members m where m.uid = p_uid and _lm_reward_circle(m.code, p_uid)) then perform _lm_reward_give(p_uid, 'circle'); end if;
  if exists (select 1 from chat_msgs m where m.uid = p_uid and not m.deleted and (m.kind in ('voice', 'photo', 'file') or m.kind = 'text' and char_length(btrim(m.body)) >= 2)
      and _lm_reward_circle(m.code, p_uid)) then perform _lm_reward_give(p_uid, 'msg'); end if;

  -- «Неделя с заходами в 5 из 7 дней»
  insert into lm_reward_visits(uid, day) values (p_uid, d) on conflict do nothing;
  delete from lm_reward_visits where uid = p_uid and day < d - 14;
  select count(*) into days from lm_reward_visits where uid = p_uid;
  select count(*) into wk from lm_reward_visits where uid = p_uid and day >= mon;
  if wk >= 5 then perform _lm_reward_give(p_uid, 'week:' || mon); end if;

  if 'lesson3' = any(p_claims) then perform _lm_reward_give(p_uid, 'lesson'); end if;
  if 'install' = any(p_claims) then perform _lm_reward_give(p_uid, 'install'); end if;
  if 'habit3' = any(p_claims) and days >= 3 then perform _lm_reward_give(p_uid, 'habit'); end if;
  -- Reminders: a subscription of this phone, a connected chat of the bot, or letters to the confirmed address.
  if not exists (select 1 from lm_rewards where uid = p_uid and key = 'remind') and (
       exists (select 1 from push_subs s where 'push:' || left(encode(sha256(convert_to(s.endpoint, 'UTF8')), 'hex'), 32) = any(p_claims))
    or exists (select 1 from tg_subs t where 'tg:' || t.id = any(p_claims) and t.chat is not null and t.is_on)
    or exists (select 1 from mail_prefs m where m.auth_id = u.auth_id and m.remind)) then perform _lm_reward_give(p_uid, 'remind'); end if;

  -- A new person who came by a friend's link: a day to both once the account is saved and the person has begun to use the app
  -- (any step in it, or a second day). Not more than 10 friends a day for one person.
  if inviter is not null and u.created > now() - interval '30 days'
     and not exists (select 1 from lm_reward_friends where dev = md5('lm-reward:' || p_vid))
     and (select count(*) from lm_reward_friends where by_uid = inviter and at > now() - interval '1 day') < 10
     and not exists (select 1 from lm_reward_friends where uid = inviter and by_uid = p_uid) then
    waits := u.auth_id is null or not (days >= 2 or exists (select 1 from lm_rewards where uid = p_uid and key in ('circle', 'msg', 'habit', 'lesson')));
  else inviter := null;
  end if;
  if inviter is not null and not waits then
    mark := md5('lm-reward:' || p_vid);
    insert into lm_reward_friends(uid, by_uid, dev) values (p_uid, inviter, mark) on conflict do nothing;
    if found then
      perform _lm_reward_give(p_uid, 'invited');
      perform _lm_reward_give(inviter, 'friend:' || p_uid);
    end if;
  end if;

  with t as (update lm_rewards set told = true where uid = p_uid and not told returning key)
    select coalesce(json_agg(key), '[]'::json) into fresh from t;
  return json_build_object(
    'left', _lm_reward_left(p_uid),
    'hours', _lm_reward_hours(p_uid),
    'got', (select coalesce(json_agg(json_build_object('k', split_part(r.key, ':', 1), 'at', r.at, 'h', r.hours,
        'who', case when r.key like 'friend:%' then _lm_reward_friend(substr(r.key, 8)::uuid, p_uid) when r.key = 'invited' then (select _lm_reward_name(f.by_uid, p_uid) from lm_reward_friends f where f.uid = p_uid) end,
        'uid', case when r.key like 'friend:%' and _lm_reward_friend(substr(r.key, 8)::uuid, p_uid) is not null then substr(r.key, 8) end,
        'new', r.key in (select json_array_elements_text(fresh))) order by r.at desc, r.key), '[]'::json) from lm_rewards r where r.uid = p_uid),
    'spent', (select coalesce(json_agg(json_build_object('svc', s.svc, 'h', s.hours, 'days', s.hours / 24, 'at', s.at) order by s.id desc), '[]'::json) from lm_reward_spent s where s.uid = p_uid),
    'week', wk,
    'inv', case when waits then coalesce(_lm_reward_name(inviter, p_uid), '') end,
    'first', (select n from lm_first where uid = p_uid));
end $$;

-- Opens a service for p_hours of my hours (added to the end of what is already open). {"hours": …, "until": …} or {"error": …}.
create or replace function public.lm_reward_open(p_uid uuid, p_token text, p_svc text, p_hours int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare i bigint; t timestamptz;
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  if p_svc not in ('arabic', 'english', 'food', 'workout', 'books', 'nikah') or p_hours is null or p_hours < 1 then return json_build_object('error', 'input'); end if;
  perform 1 from users where uid = p_uid for update;
  if _lm_reward_hours(p_uid) < p_hours then return json_build_object('error', 'few', 'hours', _lm_reward_hours(p_uid)); end if;
  insert into lm_reward_spent(uid, svc, hours) values (p_uid, p_svc, p_hours) returning id into i;
  t := greatest(now(), coalesce((select max(until) from svc_grants where uid = p_uid and svc in (p_svc, 'all', 'family', 'allm')), now())) + make_interval(hours => p_hours);
  insert into svc_grants(uid, svc, until, source) values (p_uid, p_svc, t, 'days:' || i);
  return json_build_object('left', _lm_reward_left(p_uid), 'hours', _lm_reward_hours(p_uid), 'until', t);
end $$;
-- The same in whole days, for an app that has not been updated yet.
create or replace function public.lm_reward_spend(p_uid uuid, p_token text, p_svc text, p_days int) returns json
language sql volatile security definer set search_path = public as $$ select lm_reward_open(p_uid, p_token, p_svc, least(p_days, 1000) * 24) $$;

-- «№ 57 из 1000» of these people (the badge next to names in circles): {"<uid>": 57}. Only for someone with a profile.
create or replace function public.lm_firsts(p_uid uuid, p_token text, p_uids uuid[]) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_ok(p_uid, p_token) then return null; end if;
  return (select coalesce(json_object_agg(uid, n), '{}'::json) from lm_first where uid = any(p_uids[1:200]));
end $$;

-- For the letter of day 2 (api/_letters.js, only with consent): how many hours wait and the next step, by the key of the letter.
create or replace function public.lm_reward_mail(p_secret text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return (select coalesce(json_object_agg(x.tok, json_build_object('n', x.h / 24, 'h', x.h, 'next', x.next)), '{}'::json) from (
    select m.tok, _lm_reward_hours(u.uid) h, (select s.k from unnest(array['nick', 'circle', 'lesson', 'habit', 'msg', 'friend']) with ordinality s(k, o)
        where not exists (select 1 from lm_rewards r where r.uid = u.uid and split_part(r.key, ':', 1) = s.k) order by s.o limit 1) next
    from mail_prefs m join auth.users a on lower(a.email) = m.email join users u on u.auth_id = a.id where m.remind and m.back) x where x.h > 0);
end $$;

revoke all on function public.lm_reward_ready(), public.lm_reward_sync(uuid, text, text[], text, text), public.lm_reward_spend(uuid, text, text, int), public.lm_reward_open(uuid, text, text, int),
  public.lm_firsts(uuid, text, uuid[]), public.lm_reward_mail(text) from public;
grant execute on function public.lm_reward_ready(), public.lm_reward_sync(uuid, text, text[], text, text), public.lm_reward_spend(uuid, text, text, int), public.lm_reward_open(uuid, text, text, int),
  public.lm_firsts(uuid, text, uuid[]) to anon, authenticated;
grant execute on function public.lm_reward_mail(text) to anon;

select 'reward days ready' as status, (select count(*) from public.lm_first) as first_thousand;
