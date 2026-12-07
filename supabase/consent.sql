-- Living Muslim: согласия с документами (07.12.2026, макет утверждён). Run once in Supabase → SQL Editor. Safe to run again.
-- One row per consent event of a signed-in person: which version of /terms + /privacy (ver = date of the documents),
-- whether the explicit consent of GDPR Art. 9 (data that reveals faith) was given, and when. Rows are never updated,
-- so the history stays as proof. Deleting the account deletes them (on delete cascade).
create table if not exists public.lm_consent (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ver text not null,
  faith boolean not null default false,
  lang text not null default '',
  at timestamptz not null default now()
);
create index if not exists lm_consent_user on public.lm_consent(user_id, at desc);
alter table public.lm_consent enable row level security;
revoke all on public.lm_consent from anon, authenticated;

create or replace function public.lm_consent_set(p_ver text, p_faith boolean, p_lang text default '')
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); last record;
begin
  if a is null or coalesce(p_ver, '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
  select ver, faith into last from lm_consent where user_id = a order by at desc limit 1;
  if found and last.ver = p_ver and last.faith = coalesce(p_faith, false) then return true; end if; -- nothing new
  if (select count(*) from lm_consent where user_id = a and at > now() - interval '1 day') >= 20 then return false; end if;
  insert into lm_consent(user_id, ver, faith, lang) values (a, p_ver, coalesce(p_faith, false), left(coalesce(p_lang, ''), 5));
  return true;
end $$;
revoke all on function public.lm_consent_set(text, boolean, text) from public;
grant execute on function public.lm_consent_set(text, boolean, text) to authenticated;

-- My own history (Профиль → Данные → «Мои согласия» may show it later).
create or replace function public.lm_consent_mine()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('ver', ver, 'faith', faith, 'at', at) order by at desc), '[]'::jsonb)
  from lm_consent where user_id = auth.uid();
$$;
revoke all on function public.lm_consent_mine() from public;
grant execute on function public.lm_consent_mine() to authenticated;

select 'consent ready' as status;
