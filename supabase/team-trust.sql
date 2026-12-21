-- «Доверие по риску» (20.12.2026, шаг 2 плана «Почему буксуют помощники», макет /mnt/project-files/team-trust).
-- What is safe and easy to take back goes out by itself (api/_team_trust.js, every 5 minutes): Сафир's Telegram posts
-- from the approved plan, small typo fixes, Рашид's weekly tasks, Башир's old drafts to the archive; each one goes to
-- the journal of team-hands.sql with «Снять» / «Откатить» for 24 hours. Here:
--   1) a key on a journal line, so one thing is written once (the server looks every 5 minutes);
--   2) the server reads the recent journal and changes the switches (trust goes down after 2 «Снять» in a week).
-- Needs team-hands.sql. Безопасно запускать снова.
alter table public.lm_team_actions add column if not exists key text;
create unique index if not exists lm_team_actions_key on public.lm_team_actions (key) where key is not null;

create or replace function public.lm_team_act_add(p_secret text, p_a jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_team_actions (agent, task, kind, title, risk, status, data, undo, note, done_at, key)
  values (left(p_a->>'agent', 20), left(p_a->>'task', 60), left(p_a->>'kind', 40), left(coalesce(p_a->>'title', ''), 400),
    case when p_a->>'risk' = 'wait' then 'wait' else 'auto' end,
    case when p_a->>'status' in ('done', 'wait', 'manual', 'fail', 'no') then p_a->>'status' else 'done' end,
    coalesce(p_a->'data', '{}'::jsonb), nullif(p_a->'undo', 'null'::jsonb), left(coalesce(p_a->>'note', ''), 600),
    case when coalesce(p_a->>'status', 'done') = 'done' then now() end, nullif(left(p_a->>'key', 120), ''))
  on conflict do nothing
  returning id into nid;
  delete from lm_team_actions where at < now() - interval '90 days';
  return nid;
end $$;

-- the server: the journal of N days (for «доверие падает») and changing the switches
create or replace function public.lm_team_acts_recent(p_secret text, p_days int default 7) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when _lm_secret_ok(p_secret) then coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'agent', a.agent, 'kind', a.kind,
    'status', a.status, 'note', a.note, 'key', a.key, 'title', a.title) order by a.at desc) from lm_team_actions a
    where a.at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 30)))), '[]'::jsonb) end;
$$;

create or replace function public.lm_team_hands_srv_set(p_secret text, p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_team_hands_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from lm_team_hands_cfg where id = 1);
end $$;

revoke all on function public.lm_team_acts_recent(text, int), public.lm_team_hands_srv_set(text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_team_acts_recent(text, int), public.lm_team_hands_srv_set(text, jsonb) to anon;
select 'team-trust ready' as ok;
