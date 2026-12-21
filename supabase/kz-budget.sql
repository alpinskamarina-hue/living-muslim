-- Хазин: доли бюджета у помощников (09.12.2026, макет /mnt/project-files/khazin/budget-shares/mockup.png).
-- Run after khazin.sql, khazin-all.sql, billing.sql, model-routing.sql, team-pause.sql (safir.sql if it is there).
-- The rules live in khazin_cfg.rules.bud: { on, auto, shares:{agent:$}, take:{agent:'yes'|'plan'|'no'}, plan_first,
--   out:'ask'|'wait'|'tell', m80, m100:'stop'|'tell', app:'tell'|'limit', vid_week, add:{'YYYY-MM':$}, extra:{day, agent:$, vid:$} }.
-- What the server worked out (api/_budget.js) lives in khazin_cfg.st.bud: { shares (by last week), at, month:{m, spent} }.
-- api/_aicost.js asks api/_budget.js before every model call; the numbers of today come from lm_kz_bud_state.

-- Today's spending and last week's, in one read (the server caches it for 20 seconds).
create or replace function public._lm_kz_bud() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'utc')::date; wk date := (date_trunc('week', now() at time zone 'Europe/Amsterdam'))::date;
  safir jsonb := '{}'::jsonb;
begin
  if to_regclass('public.safir_items') is not null then
    execute 'select jsonb_build_object(''week'', $1, ''media'', coalesce(sum(cost), 0), ''planned'', coalesce(sum(est) filter (where kind = ''reel'' and status in (''plan'', ''todo'', ''script'', ''ready'', ''shoot'', ''sched'')), 0))
             from safir_items where week = $1' into safir using wk;
  end if;
  return jsonb_build_object(
    'day', d,
    'src', (select coalesce(jsonb_object_agg(src, usd), '{}'::jsonb) from (select src, sum(usd) usd from lm_ai_cost where day = d group by src) t),
    'src7', (select coalesce(jsonb_object_agg(src, usd), '{}'::jsonb) from (select src, sum(usd) usd from lm_ai_cost where day >= d - 7 and day < d group by src) t),
    'days7', (select count(distinct day) from lm_ai_cost where day >= d - 7 and day < d),
    'treg', (select coalesce(jsonb_object_agg(who, usd), '{}'::jsonb) from (select who, sum(usd) usd from kz_spend where day = d group by who) t),
    'treg7', (select coalesce(jsonb_object_agg(who, usd), '{}'::jsonb) from (select who, sum(usd) usd from kz_spend where day >= d - 7 and day < d group by who) t),
    'task', (select coalesce(jsonb_object_agg(task, usd), '{}'::jsonb) from (select task, sum(usd) usd from lm_ai_task where day = d group by task) t),
    'task7', (select coalesce(jsonb_object_agg(task, usd), '{}'::jsonb) from (select task, sum(usd) usd from lm_ai_task where day >= d - 7 and day < d group by task) t),
    'safir', safir,
    'rules', (select rules from khazin_cfg where id = 1),
    'st', (select st->'bud' from khazin_cfg where id = 1),
    'hired', (select hired from khazin_cfg where id = 1));
end $$;
revoke all on function public._lm_kz_bud() from public, anon, authenticated;

create or replace function public.lm_kz_bud_state(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_kz_bud();
end $$;
revoke all on function public.lm_kz_bud_state(text) from public;
grant execute on function public.lm_kz_bud_state(text) to anon, authenticated;

-- The owner's screen «Бюджет».
create or replace function public.lm_kz_bud() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_kz_bud();
end $$;
revoke all on function public.lm_kz_bud() from public;
grant execute on function public.lm_kz_bud() to authenticated;

-- The owner's rules (a patch: the keys given replace their old values; shares/take/add/extra merge one level deeper).
create or replace function public.lm_kz_bud_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare b jsonb; k text; j text;
begin
  if not _lm_is_admin() then return null; end if;
  if jsonb_typeof(p) <> 'object' then return jsonb_build_object('error', 'bad'); end if;
  b := coalesce((select rules->'bud' from khazin_cfg where id = 1), '{}'::jsonb);
  for k in select jsonb_object_keys(p) loop
    if k in ('add', 'extra') and jsonb_typeof(p->k) = 'object' then
      -- money given on top adds up («Разрешить ещё» twice = both); «extra» lives one day
      if k = 'extra' and (b->'extra'->>'day') is distinct from (p->'extra'->>'day') then b := b - 'extra'; end if;
      b := jsonb_set(b, array[k], coalesce(b->k, '{}'::jsonb));
      for j in select jsonb_object_keys(p->k) loop
        if j = 'day' then b := jsonb_set(b, array[k, j], p->k->j);
        elsif jsonb_typeof(p->k->j) = 'number' and (p->k->>j)::numeric between -100000 and 100000 then
          b := jsonb_set(b, array[k, j], to_jsonb(greatest(0, coalesce((b->k->>j)::numeric, 0) + (p->k->>j)::numeric)));
        end if;
      end loop;
    elsif k in ('shares', 'take', 'own') then
      if jsonb_typeof(p->k) = 'object' then b := jsonb_set(b, array[k], coalesce(b->k, '{}'::jsonb) || (p->k)); else b := b - k; end if;
    elsif k in ('on', 'auto', 'plan_first', 'out', 'm80', 'm100', 'app', 'vid_week') then
      b := jsonb_set(b, array[k], p->k);
    end if;
  end loop;
  -- old days of «разрешить ещё» go
  if b ? 'extra' and (b->'extra'->>'day') is distinct from ((now() at time zone 'utc')::date)::text then b := b - 'extra'; end if;
  update khazin_cfg set rules = jsonb_set(rules, '{bud}', b), updated = now() where id = 1;
  insert into lm_team_log (actor, kind, what, target) select coalesce(auth.jwt()->>'email', 'владелец'), 'khazin', left('Бюджет: ' || p::text, 300), 'khazin'
    where to_regclass('public.lm_team_log') is not null;
  return b;
end $$;
revoke all on function public.lm_kz_bud_set(jsonb) from public;
grant execute on function public.lm_kz_bud_set(jsonb) to authenticated;

-- Alerts now carry their key: the cards of the budget have buttons («Разрешить ещё $X», «Добавить $50»).
create or replace function public.lm_kz_alerts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'key', key, 'at', at, 'level', level, 'title', title, 'text', text) order by at desc), '[]'::jsonb)
          from (select * from kz_alerts where not done and at > now() - interval '14 days' order by at desc limit 20) a);
end $$;
revoke all on function public.lm_kz_alerts() from public;
grant execute on function public.lm_kz_alerts() to authenticated;

select 'kz-budget ready' as ok;
