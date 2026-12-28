-- Пауза и выключение помощников Штаба (07.12.2026, Ильгиз утвердил макет /mnt/project-files/team-pause/mockup.png).
-- The state lives in hakim_settings.s (no new table):
--   s.pause       { <agent>: { mode: 'pause' | 'off', until: iso | null, at: iso, by: 'owner' | 'auto', why?: 'money' | 'cap' | 'all', warned?: iso } }
--                 pause + until = returns by itself; pause + null = «до включения»; off = выключен совсем.
--   s.pause_auto  { money: bool (all but Хаким and Хадиджа stop when Claude refuses for money), cap: $ per assistant per day, 0 = off }
--   s.pause_log   the last 40 changes for the screen; every owner change also goes to the indelible lm_team_log (kind 'agents').
-- api/push-tick.js skips the crons of a paused assistant and api/_aicost.js refuses its model calls (api/_pause.js).
-- Run once in the SQL editor. Safe to run again.

create or replace function public._lm_pause_put(p_agent text, p_state jsonb, p_by text, p_what text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s0 jsonb;
begin
  if p_agent !~ '^[a-z]{2,12}$' then return null; end if;
  insert into hakim_settings(id, s) values (1, '{}'::jsonb) on conflict do nothing;
  select s into s0 from hakim_settings where id = 1 for update;
  update hakim_settings set s = s
    || jsonb_build_object('pause', case when p_state is null or p_state = 'null'::jsonb
         then coalesce(s0->'pause', '{}'::jsonb) - p_agent
         else coalesce(s0->'pause', '{}'::jsonb) || jsonb_build_object(p_agent, p_state) end)
    || case when coalesce(p_what, '') = '' then '{}'::jsonb else jsonb_build_object('pause_log',
         (select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from (
            select x, o from (select jsonb_build_object('at', now(), 'agent', p_agent, 'what', left(p_what, 200), 'by', p_by) x, 0 o
                           union all select e, n from jsonb_array_elements(coalesce(s0->'pause_log', '[]'::jsonb)) with ordinality t(e, n)) u
            order by o limit 40) y)) end
  where id = 1;
  return (select s->'pause' from hakim_settings where id = 1);
end $$;
revoke all on function public._lm_pause_put(text, jsonb, text, text) from public, anon, authenticated;

-- The owner: pause / switch off / switch on one assistant (p_state null = работает).
create or replace function public.lm_admin_agent_pause(p_agent text, p_state jsonb, p_what text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare before jsonb;
begin
  if not _lm_is_admin() then return null; end if;
  select s->'pause'->p_agent into before from hakim_settings where id = 1;
  perform _lm_team_log('agents', coalesce(nullif(p_what, ''), 'пауза помощника'), p_agent, before);
  return _lm_pause_put(p_agent, p_state, 'owner', p_what);
end $$;
revoke all on function public.lm_admin_agent_pause(text, jsonb, text) from public;
grant execute on function public.lm_admin_agent_pause(text, jsonb, text) to authenticated;

-- The owner: the automatic rules.
create or replace function public.lm_admin_agent_pause_auto(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update hakim_settings set s = s || jsonb_build_object('pause_auto', coalesce(s->'pause_auto', '{}'::jsonb) || coalesce(p, '{}'::jsonb)) where id = 1;
  perform _lm_team_log('agents', 'автопауза: ' || left(coalesce(p::text, ''), 200), '', null);
  return (select s->'pause_auto' from hakim_settings where id = 1);
end $$;
revoke all on function public.lm_admin_agent_pause_auto(jsonb) from public;
grant execute on function public.lm_admin_agent_pause_auto(jsonb) to authenticated;

-- The owner's screen: state, rules, log and what each source of the model spent in 7 days.
create or replace function public.lm_admin_agent_pauses()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'pause', (select coalesce(s->'pause', '{}'::jsonb) from hakim_settings where id = 1),
    'auto', (select coalesce(s->'pause_auto', '{}'::jsonb) from hakim_settings where id = 1),
    'log', (select coalesce(s->'pause_log', '[]'::jsonb) from hakim_settings where id = 1),
    'week', (select coalesce(jsonb_object_agg(src, usd), '{}'::jsonb) from (
       select src, round(sum(usd), 4) usd from lm_ai_cost where day > (now() at time zone 'utc')::date - 7 group by src) w));
end $$;
revoke all on function public.lm_admin_agent_pauses() from public;
grant execute on function public.lm_admin_agent_pauses() to authenticated;

-- The server (push-tick): what each source spent today (UTC) for the daily cap.
create or replace function public.lm_agent_spend_today(p_secret text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else
    (select coalesce(jsonb_object_agg(src, usd), '{}'::jsonb) from (
       select src, sum(usd) usd from lm_ai_cost where day = (now() at time zone 'utc')::date group by src) t) end;
$$;
revoke all on function public.lm_agent_spend_today(text) from public;
grant execute on function public.lm_agent_spend_today(text) to anon;

-- The server: return from a pause, «напомнила за сутки», automatic pauses.
create or replace function public.lm_agent_pause_srv(p_secret text, p_agent text, p_state jsonb, p_what text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if coalesce(p_what, '') <> '' then
    insert into lm_team_log (actor, kind, what, target) values ('система', 'agents', left(p_what, 300), left(p_agent, 120));
  end if;
  return _lm_pause_put(p_agent, p_state, 'auto', p_what);
end $$;
revoke all on function public.lm_agent_pause_srv(text, text, jsonb, text) from public;
grant execute on function public.lm_agent_pause_srv(text, text, jsonb, text) to anon;

select 'team pause ready' as status;
