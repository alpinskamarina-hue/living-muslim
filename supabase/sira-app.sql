-- «Сира» as an app (27.12.2026): the finished episodes are kept with the profile (the same path on the phone and the computer), and
-- «Вместе» shows them: the owner sees the people he invited, each of them sees only the owner.
-- Run after sira-nick.sql. Paste into Supabase → SQL Editor and press Run. Safe to run again. Nothing existing is changed or removed.

create table if not exists public.lm_sira_done (
  uid uuid primary key references public.users(uid) on delete cascade,
  eps int[] not null default '{}' check (cardinality(eps) <= 40),
  at timestamptz not null default now()
);
alter table public.lm_sira_done enable row level security;
revoke all on public.lm_sira_done from public, anon, authenticated;

-- Adds what this device has finished and returns everything finished, with the people beside me.
create or replace function public.lm_sira_prog(p_uid uuid, p_token text, p_done int[] default '{}') returns json
language plpgsql security definer set search_path = public as $$
declare own uuid := _lm_sira_owner(); me uuid; host uuid; d int[];
begin
  me := own;
  if me is null and p_uid is not null and coalesce(_lm_ok(p_uid, p_token), false) and exists (select 1 from lm_sira_people where uid = p_uid) then me := p_uid; end if;
  if me is null then return json_build_object('ok', false); end if;
  d := array(select distinct e from unnest(coalesce(p_done, '{}')) e where e between 1 and 40 order by e);
  insert into lm_sira_done as s (uid, eps) values (me, d)
    on conflict (uid) do update set eps = array(select distinct e from unnest(s.eps || excluded.eps) e order by e), at = now()
    where not s.eps @> excluded.eps;
  select eps into d from lm_sira_done where uid = me;
  if own is null then
    select u.uid into host from lm_team t join auth.users a on lower(a.email) = lower(t.email) join users u on u.auth_id = a.id
      where t.role = 'super' limit 1;
  end if;
  return json_build_object('ok', true, 'done', d,
    'host', (select json_build_object('uid', u.uid, 'name', u.name, 'nick', u.nick, 'color', u.color, 'avatar', u.avatar, 'n', coalesce(cardinality(s.eps), 0), 'at', s.at)
      from users u left join lm_sira_done s on s.uid = u.uid where u.uid = host),
    'people', case when own is null then null else (select coalesce(json_agg(json_build_object('uid', u.uid, 'name', u.name, 'nick', u.nick, 'color', u.color, 'avatar', u.avatar,
        'n', coalesce(cardinality(s.eps), 0), 'at', s.at) order by coalesce(cardinality(s.eps), 0) desc, p.added_at), '[]'::json)
      from lm_sira_people p join users u on u.uid = p.uid left join lm_sira_done s on s.uid = p.uid) end);
end $$;
revoke all on function public.lm_sira_prog(uuid, text, int[]) from public, anon;
grant execute on function public.lm_sira_prog(uuid, text, int[]) to anon, authenticated;

select 'sira app ready' as status;
