-- Модель под задачу у помощников Штаба (08.12.2026, Ильгиз утвердил макет /mnt/project-files/model-routing/mockup.png).
-- The owner's choice lives in hakim_settings.s.models = { '<task>': 'haiku' | 'sonnet' | 'opus' | 'gw:<gateway model>' }
-- (api/_models.js reads it through lm_hakim_targets, like the pause). Here:
--   lm_ai_task     every answer of a task, summed per day: model, calls, dollars, fb = a cheap model missed and Sonnet redid it
--   lm_ai_sample   the last 5 real requests of «trial» tasks, for «Проба» (owner only, through api/ask.js)
--   owner: lm_admin_models() (screen), lm_admin_models_set(jsonb, text) (choice + indelible lm_team_log)
-- Run once in the SQL editor. Safe to run again.

create table if not exists public.lm_ai_task (
  day date not null default (now() at time zone 'utc')::date,
  task text not null,
  model text not null,
  n int not null default 0,
  usd numeric(14, 6) not null default 0,
  fb int not null default 0,
  primary key (day, task, model)
);
alter table public.lm_ai_task enable row level security;
revoke all on public.lm_ai_task from anon, authenticated;

create table if not exists public.lm_ai_sample (
  id bigserial primary key,
  at timestamptz not null default now(),
  task text not null,
  model text not null default '',
  params jsonb not null,
  out text not null default ''
);
create index if not exists lm_ai_sample_task on public.lm_ai_sample(task, at desc);
alter table public.lm_ai_sample enable row level security;
revoke all on public.lm_ai_sample from anon, authenticated;

-- The server: one answer of a task.
create or replace function public.lm_ai_task_add(p_secret text, p_task text, p_model text, p_usd numeric, p_fb boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) or coalesce(p_task, '') !~ '^[a-z]+\.[a-z]+$' then return false; end if;
  insert into lm_ai_task(task, model, n, usd, fb) values (p_task, left(coalesce(p_model, ''), 60), 1, greatest(coalesce(p_usd, 0), 0), case when p_fb then 1 else 0 end)
  on conflict (day, task, model) do update set n = lm_ai_task.n + 1, usd = lm_ai_task.usd + excluded.usd, fb = lm_ai_task.fb + excluded.fb;
  return true;
end $$;
revoke all on function public.lm_ai_task_add(text, text, text, numeric, boolean) from public;
grant execute on function public.lm_ai_task_add(text, text, text, numeric, boolean) to anon;

-- The server: keep a request of a trial task (only the last 5 per task stay).
create or replace function public.lm_ai_sample_add(p_secret text, p_task text, p_model text, p_params jsonb, p_out text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) or coalesce(p_task, '') !~ '^[a-z]+\.[a-z]+$' or p_params is null then return false; end if;
  insert into lm_ai_sample(task, model, params, out) values (p_task, left(coalesce(p_model, ''), 60), p_params, left(coalesce(p_out, ''), 20000));
  delete from lm_ai_sample where task = p_task and id not in (select id from lm_ai_sample where task = p_task order by at desc limit 5);
  return true;
end $$;
revoke all on function public.lm_ai_sample_add(text, text, text, jsonb, text) from public;
grant execute on function public.lm_ai_sample_add(text, text, text, jsonb, text) to anon;

-- The server (op 'models' act 'trial', after the owner check in api/_models.js): the kept requests of one task.
create or replace function public.lm_ai_samples(p_secret text, p_task text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else
    (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'model', model, 'params', params, 'out', out) order by at desc), '[]'::jsonb)
       from lm_ai_sample where task = p_task) end;
$$;
revoke all on function public.lm_ai_samples(text, text) from public;
grant execute on function public.lm_ai_samples(text, text) to anon;

-- The owner's screen: choices, what each task spent in 7 days per model, what each source spent, samples, the log.
create or replace function public.lm_admin_models()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'models', (select coalesce(s->'models', '{}'::jsonb) from hakim_settings where id = 1),
    'log', (select coalesce(s->'models_log', '[]'::jsonb) from hakim_settings where id = 1),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('task', task, 'model', model, 'n', n, 'usd', usd, 'fb', fb, 'days', days)), '[]'::jsonb) from (
       select task, model, sum(n) n, round(sum(usd), 4) usd, sum(fb) fb, count(distinct day) days from lm_ai_task
        where day > (now() at time zone 'utc')::date - 7 group by task, model) t),
    'src', (select coalesce(jsonb_object_agg(src, jsonb_build_object('usd', usd, 'days', days)), '{}'::jsonb) from (
       select src, round(sum(usd), 4) usd, count(distinct day) days from lm_ai_cost where day > (now() at time zone 'utc')::date - 7 group by src) w),
    'samples', (select coalesce(jsonb_object_agg(task, n), '{}'::jsonb) from (select task, count(*) n from lm_ai_sample group by task) x));
end $$;
revoke all on function public.lm_admin_models() from public;
grant execute on function public.lm_admin_models() to authenticated;

-- The owner: set the models of some tasks at once ({ task: model | null }); null = как было в коде.
create or replace function public.lm_admin_models_set(p jsonb, p_what text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s0 jsonb; m jsonb; k text; v jsonb;
begin
  if not _lm_is_admin() or jsonb_typeof(p) <> 'object' then return null; end if;
  insert into hakim_settings(id, s) values (1, '{}'::jsonb) on conflict do nothing;
  select s into s0 from hakim_settings where id = 1 for update;
  m := coalesce(s0->'models', '{}'::jsonb);
  for k, v in select * from jsonb_each(p) loop
    if k !~ '^[a-z]+\.[a-z]+$' then continue; end if;
    if v is null or v = 'null'::jsonb or v #>> '{}' = '' then m := m - k; else m := m || jsonb_build_object(k, left(v #>> '{}', 60)); end if;
  end loop;
  perform _lm_team_log('models', coalesce(nullif(p_what, ''), 'модели помощников'), '', s0->'models');
  update hakim_settings set s = s || jsonb_build_object('models', m, 'models_log',
    (select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from (
       select x, o from (select jsonb_build_object('at', now(), 'what', left(coalesce(p_what, ''), 200)) x, 0 o
                      union all select e, n from jsonb_array_elements(coalesce(s0->'models_log', '[]'::jsonb)) with ordinality t(e, n)) u
       order by o limit 30) y))
  where id = 1;
  return m;
end $$;
revoke all on function public.lm_admin_models_set(jsonb, text) from public;
grant execute on function public.lm_admin_models_set(jsonb, text) to authenticated;

select 'model-routing ready' as status;
