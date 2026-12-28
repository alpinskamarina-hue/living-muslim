-- Письма с кодом входа: дошло ли письмо и вошёл ли человек (28.12.2026, макет /mnt/project-files/mail-safe/mockup.png утверждён).
-- Run once in Supabase → SQL Editor. Safe to run again. Needs hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin),
-- bot-guard.sql (_lm_ip, _lm_rate_take). Nothing existing is changed or deleted.
--
--   lm_mail_codes    one row per letter with a code, read from Brevo by our server (api/_mailwatch.js). Never the code itself.
--   lm_mail_tickets  a phone that asked for a code: only the holder of its random key may learn what became of that letter.
--   lm_mail_poll     one row: when Brevo was last asked (it allows 5 questions a minute for everybody together).
--   lm_mail_seen     people the owner has already seen in «Нужно от тебя», and who got his short letter.
-- Everything is kept for 30 days.

create table if not exists public.lm_mail_codes (
  id text primary key,
  email text not null,
  at timestamptz not null,
  st text not null default 'sent' check (st in ('sent', 'slow', 'ok', 'noaddr', 'full', 'refused', 'error')),
  done timestamptz
);
create index if not exists lm_mail_codes_at on public.lm_mail_codes(at desc);
create index if not exists lm_mail_codes_email on public.lm_mail_codes(email, at desc);
create table if not exists public.lm_mail_tickets (
  key text primary key,
  sid text not null default '',
  email text not null,
  at timestamptz not null default now(),
  err boolean not null default false,
  bad int not null default 0
);
create index if not exists lm_mail_tickets_email on public.lm_mail_tickets(email, at desc);
create index if not exists lm_mail_tickets_sid on public.lm_mail_tickets(sid) where sid <> '';
create table if not exists public.lm_mail_poll (
  id int primary key default 1 check (id = 1),
  asked timestamptz not null default 'epoch',
  got timestamptz not null default 'epoch',
  sent int not null default 0
);
insert into public.lm_mail_poll(id) values (1) on conflict do nothing;
create table if not exists public.lm_mail_seen (email text primary key, at timestamptz not null default now(), wrote timestamptz);
alter table public.lm_mail_codes enable row level security;
alter table public.lm_mail_tickets enable row level security;
alter table public.lm_mail_poll enable row level security;
alter table public.lm_mail_seen enable row level security;
revoke all on public.lm_mail_codes, public.lm_mail_tickets, public.lm_mail_poll, public.lm_mail_seen from anon, authenticated;

-- From the form (public/mail-help.js). 'ask' just before the code is asked for, 'err' when it could not be sent, 'bad' after a wrong code.
create or replace function public.lm_mail_ticket(p_key text, p_email text, p_sid text default '', p_ev text default 'ask') returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, ''))); ip text := _lm_ip();
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{32}$' then return false; end if;
  if p_ev = 'bad' then
    update lm_mail_tickets set bad = least(bad + 1, 20) where key = p_key and at > now() - interval '1 hour';
    return found;
  elsif p_ev = 'err' then
    update lm_mail_tickets set err = true where key = p_key and at > now() - interval '10 minutes';
    return found;
  elsif p_ev <> 'ask' or e !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(e) > 120 then return false;
  end if;
  if ip <> '' and not _lm_rate_take('mail_ticket', ip, 30) then return false; end if;
  if not _lm_rate_take('mail_ticket_to', md5(e), 10) then return false; end if;
  insert into lm_mail_tickets(key, sid, email) values (p_key, case when p_sid ~ '^[0-9a-f]{16,32}$' then p_sid else '' end, e) on conflict do nothing;
  return found;
end $$;

-- What became of the letter of this ticket. Only a letter that left right after the ticket was made, so nobody can wait
-- for a letter of another person. '' = nothing known yet.
create or replace function public.lm_mail_state(p_secret text, p_key text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return coalesce((select c.st from lm_mail_tickets t join lm_mail_codes c on c.email = t.email
      and c.at between t.at - interval '10 seconds' and t.at + interval '2 minutes'
    where t.key = p_key and t.at > now() - interval '15 minutes' order by c.at desc limit 1), '');
end $$;

-- May the server ask Brevo now? At most once in 15 seconds for everybody. Returns how many days to read, null = not now.
create or replace function public.lm_mail_poll_take(p_secret text) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_mail_poll set asked = now() where id = 1 and asked < now() - interval '15 seconds';
  if not found then return null; end if;
  return case when exists (select 1 from lm_mail_codes) then 2 else 8 end;
end $$;

create or replace function public.lm_mail_put(p_secret text, p_rows jsonb, p_sent int) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_mail_codes(id, email, at, st, done)
    select left(r ->> 'id', 200), lower(left(r ->> 'email', 120)), (r ->> 'at')::timestamptz, r ->> 'st', (r ->> 'done')::timestamptz
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
    where coalesce(r ->> 'id', '') <> '' and coalesce(r ->> 'email', '') <> ''
  on conflict (id) do update set at = least(lm_mail_codes.at, excluded.at),
    st = case when lm_mail_codes.st = 'ok' then 'ok' else excluded.st end,
    done = coalesce(lm_mail_codes.done, excluded.done);
  get diagnostics n = row_count;
  update lm_mail_poll set got = now(), sent = greatest(coalesce(p_sent, 0), 0) where id = 1;
  if random() < 0.05 then
    delete from lm_mail_codes where at < now() - interval '30 days';
    delete from lm_mail_tickets where at < now() - interval '30 days';
    delete from lm_mail_seen where at < now() - interval '30 days';
  end if;
  return n;
end $$;

-- Is it broken for everybody (Хаким, every 15 minutes)? fails = different people in a row whose letter did not arrive;
-- slow = people in a row who waited longer than 3 minutes; lost = codes the sign-in service sent, which Brevo never saw;
-- err = people whose code could not even be asked for within the hour.
create or replace function public.lm_mail_health(p_secret text) returns json
language plpgsql stable security definer set search_path = public, auth as $$
declare w lm_mail_poll; f int; fs timestamptz; s int; o timestamptz;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  select * into w from lm_mail_poll where id = 1;
  select max(at) into o from lm_mail_codes where st = 'ok';
  select count(distinct email), min(at) into f, fs from lm_mail_codes
    where st in ('noaddr', 'full', 'refused', 'error') and at > coalesce(o, 'epoch') and at > now() - interval '6 hours';
  select count(*) into s from (select x.*, row_number() over (order by x.at desc) rn from (
      select distinct on (email) email, at, st, done from lm_mail_codes
      where at > now() - interval '3 hours' and st in ('ok', 'sent', 'slow') and at < w.got - interval '3 minutes' order by email, at desc) x) y
    where rn <= 2 and coalesce(done, w.got) - at > interval '3 minutes';
  return json_build_object('fails', f, 'since', fs, 'slow', s, 'sent', w.sent, 'got', w.got,
    'lost', (select count(*) from (select lower(u.email) e, greatest(u.confirmation_sent_at, u.recovery_sent_at) a from auth.users u
        where greatest(u.confirmation_sent_at, u.recovery_sent_at) > now() - interval '1 hour') q
      where q.a < w.got - interval '6 minutes' and not exists (select 1 from lm_mail_codes c where c.email = q.e and c.at between q.a - interval '2 minutes' and q.a + interval '5 minutes')),
    'err', (select count(distinct email) from lm_mail_tickets where err and at > now() - interval '1 hour'));
end $$;

-- People who asked for a code in this time, one row each. Someone who mistyped the address and then came in with the right
-- one is one person: the wrong address is left out, the right one is marked «fixed».
create or replace function public._lm_mail_people(p_from timestamptz, p_to timestamptz)
returns table(email text, first timestamptz, n int, st text, secs int, bad int, came timestamptz, fixed boolean, name text, lang text)
language sql stable security definer set search_path = public, auth as $$
  with g as (select c.email, min(c.at) first, count(*)::int n, (array_agg(c.st order by c.at desc))[1] st,
      (array_agg(greatest(0, extract(epoch from c.done - c.at))::int order by c.at) filter (where c.st = 'ok'))[1] secs
    from lm_mail_codes c where c.at >= p_from and c.at < p_to group by c.email),
  p as (select g.*, u.name, u.lang, case when u.last_sign_in_at >= g.first - interval '10 seconds' then u.last_sign_in_at end came,
      coalesce((select sum(t.bad)::int from lm_mail_tickets t where t.email = g.email and t.at >= p_from - interval '1 minute' and t.at < p_to), 0) bad
    from g left join lateral (select x.last_sign_in_at, x.raw_user_meta_data ->> 'name' as name, x.raw_user_meta_data ->> 'lang' as lang
      from auth.users x where lower(x.email) = g.email limit 1) u on true),
  k as (select distinct a.email as wrong, b.email as good from lm_mail_tickets a join lm_mail_tickets b on b.sid = a.sid and b.email <> a.email and b.at > a.at
    where a.sid <> '' and a.at >= p_from - interval '1 minute' and a.at < p_to)
  select p.email, p.first, p.n, p.st, p.secs, p.bad, p.came, exists (select 1 from k join p q on q.email = k.wrong where k.good = p.email and q.came is null), coalesce(p.name, ''), coalesce(p.lang, '')
  from p where p.came is not null or not exists (select 1 from k join auth.users u2 on lower(u2.email) = k.good and u2.last_sign_in_at >= p.first where k.wrong = p.email);
$$;
revoke all on function public._lm_mail_people(timestamptz, timestamptz) from public, anon, authenticated;

-- Штаб → Аналитика → «Письма с кодом», the super-admin only.
create or replace function public.lm_admin_mail_codes(p_day date default null) returns json
language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_day, (now() at time zone 'Europe/Amsterdam')::date - 1); a timestamptz; b timestamptz;
begin
  if not _lm_is_admin() then return null; end if;
  a := d::timestamp at time zone 'Europe/Amsterdam'; b := (d + 1)::timestamp at time zone 'Europe/Amsterdam';
  return json_build_object('day', d,
    'list', (select coalesce(json_agg(json_build_object('email', p.email, 'at', p.first, 'n', p.n, 'st', p.st, 'secs', p.secs, 'bad', p.bad, 'came', p.came, 'fixed', p.fixed) order by p.came is null, p.first), '[]'::json) from _lm_mail_people(a, b) p),
    'week', (select json_build_object('n', count(*), 'ok', count(*) filter (where st = 'ok')) from lm_mail_codes where at > now() - interval '7 days'));
end $$;

-- «Нужно от тебя»: who asked for a code on the last three days (not today) and never came in. «Понятно» puts them away.
create or replace function public.lm_admin_mail_missed(p_act text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare t timestamptz := (now() at time zone 'Europe/Amsterdam')::date::timestamp at time zone 'Europe/Amsterdam'; r json;
begin
  if not _lm_is_admin() then return null; end if;
  select coalesce(json_agg(json_build_object('email', p.email, 'at', p.first, 'st', p.st, 'bad', p.bad, 'lang', p.lang) order by p.first), '[]'::json) into r
    from _lm_mail_people(t - interval '3 days', t) p
    where p.came is null and not exists (select 1 from lm_mail_seen s where s.email = p.email) and not exists (select 1 from lm_admins m where m.email = p.email);
  if p_act = 'ok' then
    insert into lm_mail_seen(email) select x ->> 'email' from json_array_elements(r) x on conflict do nothing;
    return '[]'::json;
  end if;
  return r;
end $$;

-- The short letter after his «Отправить» (api/_mailwatch.js calls this with his own sign-in): one person at a time, once ever,
-- only where the letter with the code did arrive, and only while they are still not in. p_undo: the letter did not leave.
create or replace function public.lm_admin_mail_write(p_email text, p_undo boolean default false) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p record; e text := lower(coalesce(p_email, ''));
begin
  if not _lm_is_admin() then return null; end if;
  if p_undo then delete from lm_mail_seen where email = e and wrote > now() - interval '5 minutes'; return null; end if;
  select * into p from _lm_mail_people(now() - interval '5 days', now()) x where x.email = e and x.came is null and x.st = 'ok';
  if not found then return null; end if;
  insert into lm_mail_seen(email, wrote) values (e, now()) on conflict (email) do update set wrote = now() where lm_mail_seen.wrote is null;
  if not found then return null; end if;
  return json_build_object('email', e, 'name', p.name, 'lang', p.lang);
end $$;

revoke all on function public.lm_mail_ticket(text, text, text, text), public.lm_mail_state(text, text), public.lm_mail_poll_take(text), public.lm_mail_put(text, jsonb, int), public.lm_mail_health(text) from public;
grant execute on function public.lm_mail_ticket(text, text, text, text), public.lm_mail_state(text, text), public.lm_mail_poll_take(text), public.lm_mail_put(text, jsonb, int), public.lm_mail_health(text) to anon, authenticated;
revoke all on function public.lm_admin_mail_codes(date), public.lm_admin_mail_missed(text), public.lm_admin_mail_write(text, boolean) from public, anon;
grant execute on function public.lm_admin_mail_codes(date), public.lm_admin_mail_missed(text), public.lm_admin_mail_write(text, boolean) to authenticated;

select 'mail-watch ready' as r;
