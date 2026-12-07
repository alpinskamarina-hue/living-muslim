-- Living Muslim: «Хадиджа» — the owner's personal assistant and the secretary of the whole team of «Штаб» (07.12.2026).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs hakim.sql and admin.sql (already run).
--
-- Every assistant (Хаким, Хазин, Амин, Хабар, Башир, Обращения, Марьям Катиба) used to push the owner by itself.
-- Now every push goes through notify() in api/_hakim.js: the urgent ones (a breakdown, money, security, an important
-- letter) still go at once, signed «Хадиджа · срочно · от …»; everything else lands here, in kh_items, and Хадиджа
-- sends two digests a day (08:00 and 20:00 Amsterdam, his choice), saved in kh_digests.
-- Хадиджа never approves anything by herself: the cards in «Решить» and his own words in her chat do.
-- Her settings live in hakim_settings.s.kh (times, the urgent rules, Telegram copy).

create table if not exists public.kh_items (
  id bigserial primary key,
  at timestamptz not null default now(),
  agent text not null default 'hakim',          -- hakim, khazin, amin, khabar, bashir, fb, katiba, blog
  kind text not null default 'info',            -- urgent kinds: break, security, crowd, money_bad, money_big, spend, mail_vip, fixed; else ask, info
  title text not null default '',
  body text not null default '',
  url text,
  due timestamptz,                              -- an «ask» that must be answered before this time
  sent timestamptz,                             -- pushed at once (urgent, or due before the next digest)
  seen timestamptz,                             -- the owner opened «Штаб» after it
  repeated boolean not null default false,      -- «не открыл 30 минут — ещё раз» was sent
  digest bigint                                 -- the digest that carried it
);
create index if not exists kh_items_at on public.kh_items(at desc);
create index if not exists kh_items_digest on public.kh_items(digest) where digest is null;
alter table public.kh_items enable row level security;
revoke all on public.kh_items from anon, authenticated;

create table if not exists public.kh_digests (
  id bigserial primary key,
  day date not null,
  slot text not null check (slot in ('am', 'pm')),
  at timestamptz not null default now(),
  text text not null default '',
  data jsonb not null default '{}'::jsonb,
  pushed int not null default 0,
  unique (day, slot)
);
alter table public.kh_digests enable row level security;
revoke all on public.kh_digests from anon, authenticated;

-- ---------- the server (api/push-tick.js, with the push secret) ----------

create or replace function public.lm_kh_add(p_secret text, p jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into kh_items(agent, kind, title, body, url, due, sent)
  values (left(coalesce(p->>'agent', 'hakim'), 20), left(coalesce(p->>'kind', 'info'), 20), left(coalesce(p->>'title', ''), 200),
          left(coalesce(p->>'body', ''), 2000), left(p->>'url', 300), nullif(p->>'due', '')::timestamptz,
          case when coalesce((p->>'sent')::boolean, false) then now() end)
  returning id into nid;
  delete from kh_items where at < now() - interval '60 days';
  return nid;
end $$;

-- Opens the digest of a day and slot once: what came since the last digest, plus what still waits from the team.
create or replace function public.lm_kh_take(p_secret text, p_day date, p_slot text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare did bigint; prev timestamptz;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if exists (select 1 from kh_digests where day = p_day and slot = p_slot) then return null; end if;
  select max(at) into prev from kh_digests;
  insert into kh_digests(day, slot) values (p_day, p_slot) on conflict do nothing returning id into did;
  if did is null then return null; end if;
  update kh_items set digest = did where digest is null and at <= now();
  return jsonb_build_object('id', did, 'prev', prev,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('agent', agent, 'kind', kind, 'title', title, 'body', body, 'at', at, 'sent', sent is not null) order by at), '[]'::jsonb)
              from kh_items where digest = did),
    'wait', _lm_kh_wait());
end $$;

create or replace function public.lm_kh_digest_save(p_secret text, p_id bigint, p_text text, p_data jsonb, p_pushed int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update kh_digests set text = left(coalesce(p_text, ''), 4000), data = coalesce(p_data, '{}'::jsonb), pushed = coalesce(p_pushed, 0) where id = p_id;
  return found;
end $$;

-- Urgent pushes he has not opened for 30 minutes (once each).
create or replace function public.lm_kh_repeat(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare out jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  with r as (
    update kh_items set repeated = true
    where sent is not null and seen is null and not repeated and kind in ('break', 'security', 'crowd', 'money_bad', 'money_big', 'spend', 'mail_vip')
      and sent < now() - interval '30 minutes' and sent > now() - interval '6 hours'
    returning agent, kind, title, body, url)
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) into out from r;
  return out;
end $$;

-- What waits for the owner across the team (counts only; the cards themselves are drawn by «Штаб»).
create or replace function public._lm_kh_wait() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w jsonb := '{}'::jsonb; n int;
begin
  begin select count(*) into n from katiba_drafts where status = 'draft' and day >= current_date; w := w || jsonb_build_object('katiba', n); exception when others then null; end;
  begin select count(*) into n from khabar_items where status in ('draft', 'held') and day >= current_date - 1; w := w || jsonb_build_object('khabar', n); exception when others then null; end;
  begin execute 'select count(*) from bashir_items where status = ''draft''' into n; w := w || jsonb_build_object('bashir', n); exception when others then null; end;
  begin execute 'select count(*) from amin_mail where status = ''wait''' into n; w := w || jsonb_build_object('amin', n); exception when others then null; end;
  begin execute 'select count(*) from lm_feedback where status = ''new''' into n; w := w || jsonb_build_object('fb', n); exception when others then null; end;
  return w;
end $$;

-- ---------- the owner (signed in, lm_admins) ----------

-- «Штаб» → «Решить»: the last digests, what came since the last one, and the settings.
create or replace function public.lm_kh_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare last bigint;
begin
  if not _lm_is_admin() then return null; end if;
  select max(id) into last from kh_digests;
  return jsonb_build_object(
    'digests', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'day', day, 'slot', slot, 'at', at, 'text', text, 'data', data, 'pushed', pushed) order by id desc), '[]'::jsonb)
                from (select * from kh_digests order by id desc limit 6) d),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent', agent, 'kind', kind, 'title', title, 'body', body, 'url', url, 'at', at, 'sent', sent, 'seen', seen, 'digest', digest) order by id desc), '[]'::jsonb)
              from (select * from kh_items where digest is null or digest = last or at > now() - interval '24 hours' order by id desc limit 80) i),
    'cfg', (select s->'kh' from hakim_settings where id = 1));
end $$;

-- He opened «Штаб»: the urgent pushes are seen (no «ещё раз»).
create or replace function public.lm_kh_seen() returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not _lm_is_admin() then return null; end if;
  update kh_items set seen = now() where seen is null and sent is not null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.lm_kh_add(text, jsonb), public.lm_kh_take(text, date, text), public.lm_kh_digest_save(text, bigint, text, jsonb, int),
  public.lm_kh_repeat(text), public._lm_kh_wait(), public.lm_kh_state(), public.lm_kh_seen() from public;
grant execute on function public.lm_kh_add(text, jsonb), public.lm_kh_take(text, date, text), public.lm_kh_digest_save(text, bigint, text, jsonb, int),
  public.lm_kh_repeat(text) to anon, authenticated;
grant execute on function public.lm_kh_state(), public.lm_kh_seen() to authenticated;

select 'khadija ready' as status;
