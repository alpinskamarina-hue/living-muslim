-- Living Muslim: сёстры тоже находятся по нику (24.12.2026, решение Ильгиза: «чтобы по нику все находили друг друга,
-- потом сёстры сами будут себе закрывать»). Run once in Supabase → SQL Editor, after nicks.sql.
--
-- Until now «только сёстры» was switched on for a sister by the app itself. This switches it off for everyone who has it and
-- remembers who they were (lm_opened), so the app tells each of them once and offers to close it again in one tap.
-- Not touched: «Находить меня по нику» (only a person switches it off), photos, who may write.
-- Running it again changes nobody: a later choice is never undone.
-- Undo: update users set sisters_only = true where uid in (select uid from lm_opened where seen is null or not kept);

do $$ begin
  if to_regclass('public.lm_opened') is null then
    create table public.lm_opened (
      uid uuid primary key references public.users(uid) on delete cascade,
      at timestamptz not null default now(),
      seen timestamptz,                       -- when she read the notice
      kept boolean not null default false     -- true: «Хорошо», false after seen: «Оставить только сестёр»
    );
    alter table public.lm_opened enable row level security;
    revoke all on public.lm_opened from anon, authenticated;
    insert into public.lm_opened(uid) select uid from public.users where sisters_only;
    update public.users set sisters_only = false where sisters_only;
  end if;
end $$;

-- Is there something to tell me? p_act: '' asks, 'ok' keeps it open, 'close' brings «только сёстры» back.
create or replace function public.lm_opened_notice(p_uid uuid, p_token text, p_act text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare r lm_opened;
begin
  if not _lm_ok(p_uid, p_token) then return false; end if;
  select * into r from lm_opened where uid = p_uid and seen is null;
  if r.uid is null then return false; end if;
  if p_act in ('ok', 'close') then
    update lm_opened set seen = now(), kept = (p_act = 'ok') where uid = p_uid;
    if p_act = 'close' then update users set sisters_only = true where uid = p_uid; end if;
  end if;
  return true;
end $$;
revoke all on function public.lm_opened_notice(uuid, text, text) from public;
grant execute on function public.lm_opened_notice(uuid, text, text) to anon, authenticated;

select 'sisters visible ready' as status, (select count(*) from lm_opened) as opened, (select count(*) from users where sisters_only) as still_closed;
