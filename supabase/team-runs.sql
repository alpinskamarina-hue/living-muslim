-- Шаг 5 «Таблица задач и журнал запусков» (20.12.2026, макет /mnt/project-files/team-runs/mockup.png, «Утверждаю» Ильгиза).
-- 1) Задачи команды: одна строка на задачу (lm_team_tasks) вместо одного общего списка, который 15 мест переписывали
--    целиком (кто записал последним, тот и стёр чужую правку). Каждый помощник присылает только свои правки
--    (lm_tasks_patch / lm_tasks_patch_admin), под замком, и каждая правка пишется в историю (lm_team_task_log, 30 дней).
--    Старый список rashid_kv 'tasks' остаётся и пересобирается из таблицы после каждой правки, поэтому всё, что его
--    читает, работает как раньше. Старый код, который ещё пишет список целиком, тоже попадает в таблицу (триггер).
-- 2) Журнал запусков (lm_runs): каждую минуту push-tick пишет, сколько шёл каждый помощник и была ли ошибка, 7 дней.
--    3 ошибки подряд → lm_runs_add возвращает имя, и Хаким кладёт карточку в «Решить».
-- Needs hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin), rashid.sql (rashid_kv). Run once; safe to run again.

create table if not exists public.lm_team_tasks (
  id text primary key,
  data jsonb not null,
  ord bigint not null default 0,          -- bigger = newer (top of the list)
  at timestamptz not null default now()   -- last change
);
create index if not exists lm_team_tasks_ord on public.lm_team_tasks (ord desc);

create table if not exists public.lm_team_task_log (
  id bigserial primary key,
  task text not null,
  at timestamptz not null default now(),
  by text,
  diff jsonb not null default '{}'::jsonb
);
create index if not exists lm_team_task_log_task on public.lm_team_task_log (task, at desc);
create index if not exists lm_team_task_log_at on public.lm_team_task_log (at);

create table if not exists public.lm_runs (
  id bigserial primary key,
  at timestamptz not null default now(),
  ms int not null default 0,
  parts jsonb not null default '{}'::jsonb   -- {name: [ms, ok, note]}
);
create index if not exists lm_runs_at on public.lm_runs (at desc);

alter table public.lm_team_tasks enable row level security;
alter table public.lm_team_task_log enable row level security;
alter table public.lm_runs enable row level security;
revoke all on public.lm_team_tasks, public.lm_team_task_log, public.lm_runs from anon, authenticated;

-- A date in a task (done / ans_at / at) that may be missing or broken.
create or replace function public._lm_ts(p text) returns timestamptz
language plpgsql stable as $$
begin
  return p::timestamptz;
exception when others then
  return null;
end $$;

-- The list as everyone reads it: open tasks and the closed ones for 30 days, newest first, at most 200.
create or replace function public._lm_tasks_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(data order by ord desc), '[]'::jsonb) from (
    select data, ord from lm_team_tasks
    where coalesce(data->>'st', '') not in ('done', 'no')
       or coalesce(_lm_ts(coalesce(data->>'done', data->>'ans_at', data->>'at')), now()) > now() - interval '30 days'
    order by ord desc limit 200
  ) t;
$$;

-- Rewrites rashid_kv 'tasks' from the table (the trigger below lets this write through).
create or replace function public._lm_tasks_rebuild() returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform set_config('lm.tasks_sync', '1', true);
  insert into rashid_kv(k, v, at) values ('tasks', jsonb_build_object('list', _lm_tasks_list()), now())
  on conflict (k) do update set v = excluded.v, at = now();
  perform set_config('lm.tasks_sync', '', true);
  delete from lm_team_task_log where at < now() - interval '30 days';
  delete from lm_team_tasks where coalesce(data->>'st', '') in ('done', 'no')
    and coalesce(_lm_ts(coalesce(data->>'done', data->>'ans_at', data->>'at')), now()) < now() - interval '60 days';
end $$;

-- One patch of one task: {field: value} sets, {field: null} removes. Returns the new data (or the old one if nothing changed).
create or replace function public._lm_task_merge(d jsonb, p jsonb) returns jsonb
language plpgsql immutable as $$
declare kv record;
begin
  for kv in select * from jsonb_each(coalesce(p, '{}'::jsonb)) loop
    if kv.key = 'id' then continue; end if;
    if kv.value = 'null'::jsonb then d := d - kv.key; else d := d || jsonb_build_object(kv.key, kv.value); end if;
  end loop;
  return d;
end $$;

-- The work itself: p_patch {id: {field: value|null}}, p_add [task, ...] (first = newest), p_del [id, ...].
create or replace function public._lm_tasks_apply(p_patch jsonb, p_add jsonb, p_del jsonb, p_by text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; x jsonb; k text; v jsonb; old jsonb; nw jsonb; top bigint; i int;
begin
  perform pg_advisory_xact_lock(hashtext('lm_team_tasks'));
  select coalesce(max(ord), 0) into top from lm_team_tasks;
  -- adds: the last of the array goes in first, so the first ends up on top
  if jsonb_typeof(p_add) = 'array' then
    for i in reverse (jsonb_array_length(p_add) - 1)..0 loop
      x := p_add->i;
      if coalesce(x->>'id', '') = '' or exists (select 1 from lm_team_tasks where id = x->>'id') then continue; end if;
      top := top + 1;
      insert into lm_team_tasks(id, data, ord, at) values (left(x->>'id', 80), x, top, now());
      insert into lm_team_task_log(task, by, diff) values (left(x->>'id', 80), left(p_by, 60), jsonb_build_object('add', true, 'st', x->'st', 'to', x->'to'));
      n := n + 1;
    end loop;
  end if;
  if jsonb_typeof(p_patch) = 'object' then
    for k, v in select * from jsonb_each(p_patch) loop
      select data into old from lm_team_tasks where id = k for update;
      if old is null then continue; end if;
      nw := _lm_task_merge(old, v);
      if nw = old then continue; end if;
      update lm_team_tasks set data = nw, at = now() where id = k;
      insert into lm_team_task_log(task, by, diff) values (k, left(p_by, 60), v);
      n := n + 1;
    end loop;
  end if;
  if jsonb_typeof(p_del) = 'array' then
    for k in select jsonb_array_elements_text(p_del) loop
      delete from lm_team_tasks where id = k;
      if found then insert into lm_team_task_log(task, by, diff) values (k, left(p_by, 60), '{"del":true}'::jsonb); n := n + 1; end if;
    end loop;
  end if;
  perform _lm_tasks_rebuild();
  return n;
end $$;
revoke all on function public._lm_tasks_apply(jsonb, jsonb, jsonb, text), public._lm_tasks_rebuild(), public._lm_tasks_list(),
  public._lm_task_merge(jsonb, jsonb), public._lm_ts(text) from public, anon, authenticated;

-- For the cron and the server (api/_tasks_db.js), with the push secret.
create or replace function public.lm_tasks_patch(p_secret text, p_patch jsonb, p_add jsonb, p_del jsonb, p_by text) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return _lm_tasks_apply(p_patch, p_add, p_del, coalesce(p_by, 'server'));
end $$;

-- For the owner's own buttons in «Штаб» (src/rashid.ts).
create or replace function public.lm_tasks_patch_admin(p_patch jsonb, p_add jsonb, p_del jsonb, p_by text) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return _lm_tasks_apply(p_patch, p_add, p_del, coalesce(p_by, 'owner'));
end $$;

-- History of one task for its card (newest first).
create or replace function public.lm_tasks_log_get(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not _lm_is_admin() then null else
    (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'by', by, 'diff', diff) order by at desc), '[]'::jsonb)
       from (select * from lm_team_task_log where task = p_id order by at desc limit 60) l) end;
$$;

-- Old code that still writes the whole list: its list goes into the table (rows it dropped are removed), then the list
-- is rebuilt from the table. Our own rebuild sets lm.tasks_sync = '1' and passes straight through.
create or replace function public._lm_tasks_kv_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare x jsonb; ids text[] := '{}'; top bigint; i int; lst jsonb;
begin
  if NEW.k <> 'tasks' or coalesce(current_setting('lm.tasks_sync', true), '') = '1' then return NEW; end if;
  perform pg_advisory_xact_lock(hashtext('lm_team_tasks'));
  lst := coalesce(NEW.v->'list', '[]'::jsonb);
  if jsonb_typeof(lst) <> 'array' then lst := '[]'::jsonb; end if;
  select coalesce(max(ord), 0) into top from lm_team_tasks;
  for i in reverse (jsonb_array_length(lst) - 1)..0 loop
    x := lst->i;
    if coalesce(x->>'id', '') = '' then continue; end if;
    ids := ids || (x->>'id');
    if exists (select 1 from lm_team_tasks where id = x->>'id') then
      update lm_team_tasks set data = x, at = now() where id = x->>'id' and data <> x;
      if found then insert into lm_team_task_log(task, by, diff) values (x->>'id', 'весь список', '{"all":true}'::jsonb); end if;
    else
      top := top + 1;
      insert into lm_team_tasks(id, data, ord, at) values (left(x->>'id', 80), x, top, now());
      insert into lm_team_task_log(task, by, diff) values (left(x->>'id', 80), 'весь список', jsonb_build_object('add', true, 'st', x->'st', 'to', x->'to'));
    end if;
  end loop;
  -- only the rows the old list could see (the newest 200) may be dropped by it
  delete from lm_team_tasks t where not (t.id = any(ids))
    and t.id in (select id from lm_team_tasks order by ord desc limit 200);
  NEW.v := jsonb_build_object('list', _lm_tasks_list());
  NEW.at := now();
  return NEW;
end $$;
drop trigger if exists lm_tasks_kv_sync on public.rashid_kv;

-- ---------- once: the current list into the table (with a copy kept) ----------
do $$
declare lst jsonb; n int; i int; x jsonb;
begin
  if exists (select 1 from lm_team_tasks) then return; end if;
  select v->'list' into lst from rashid_kv where k = 'tasks';
  if lst is null or jsonb_typeof(lst) <> 'array' then return; end if;
  insert into rashid_kv(k, v, at) values ('tasks_backup_20261220', jsonb_build_object('list', lst), now()) on conflict (k) do nothing;
  n := jsonb_array_length(lst);
  for i in 0..n - 1 loop
    x := lst->i;
    if coalesce(x->>'id', '') = '' then continue; end if;
    insert into lm_team_tasks(id, data, ord, at) values (left(x->>'id', 80), x, n - i, now()) on conflict (id) do nothing;
  end loop;
end $$;

create trigger lm_tasks_kv_sync before insert or update on public.rashid_kv
  for each row when (NEW.k = 'tasks') execute function public._lm_tasks_kv_sync();

-- ---------- журнал запусков ----------
-- p_parts {name: [ms, ok, note]}. Returns {streak: [names with exactly 3 errors in a row now], fixed: [names that work again
-- after 3+ errors]}, so the push is sent once, not every minute.
create or replace function public.lm_runs_add(p_secret text, p_ms int, p_parts jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text; arr boolean[]; streak text[] := '{}'; fixed text[] := '{}';
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_runs(ms, parts) values (greatest(coalesce(p_ms, 0), 0), coalesce(p_parts, '{}'::jsonb));
  for k in select jsonb_object_keys(coalesce(p_parts, '{}'::jsonb)) loop
    select array_agg(ok order by at desc) into arr from (
      select (parts->k->>1)::boolean ok, at from lm_runs where parts ? k and at > now() - interval '1 day' order by at desc limit 4
    ) r;
    if arr[1] is false and arr[2] is false and arr[3] is false and (arr[4] is null or arr[4]) then streak := streak || k; end if;
    if arr[1] and arr[2] is false and arr[3] is false and arr[4] is false then fixed := fixed || k; end if;
  end loop;
  if random() < 0.02 then delete from lm_runs where at < now() - interval '7 days'; end if;
  return jsonb_build_object('streak', to_jsonb(streak), 'fixed', to_jsonb(fixed));
end $$;

-- For Хаким → «Расписание»: each part over the last p_hours (1–48): runs, errors, average and last time, the last note,
-- the current streak of errors and the last 60 results; and the whole minute's time for the last 60 runs.
create or replace function public.lm_runs_get(p_hours int default 24) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h int := greatest(least(coalesce(p_hours, 24), 48), 1);
begin
  if not _lm_is_admin() then return null; end if;
  return jsonb_build_object(
    'hours', h,
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'ms', ms) order by at desc), '[]'::jsonb)
               from (select at, ms from lm_runs order by at desc limit 60) r),
    'parts', (select coalesce(jsonb_agg(p order by p->>'name'), '[]'::jsonb) from (
      select jsonb_build_object(
        'name', e.key,
        'n', count(*),
        'err', count(*) filter (where (e.value->>1)::boolean is false),
        'avg', round(avg((e.value->>0)::numeric)),
        'max', max((e.value->>0)::numeric),
        'last', (array_agg(jsonb_build_object('at', r.at, 'ms', e.value->0, 'ok', e.value->1, 'note', e.value->2) order by r.at desc))[1],
        'err_at', max(r.at) filter (where (e.value->>1)::boolean is false),
        'err_note', (array_agg(e.value->>2 order by r.at desc) filter (where (e.value->>1)::boolean is false))[1],
        'tail', (select coalesce(jsonb_agg(ok order by at desc), '[]'::jsonb) from (
                   select (x.parts->e.key->>1)::boolean ok, x.at from lm_runs x where x.parts ? e.key order by x.at desc limit 60) t)
      ) p
      from lm_runs r, jsonb_each(r.parts) e
      where r.at > now() - make_interval(hours => h)
      group by e.key
    ) q));
end $$;

revoke all on function public.lm_tasks_patch(text, jsonb, jsonb, jsonb, text), public.lm_tasks_patch_admin(jsonb, jsonb, jsonb, text),
  public.lm_tasks_log_get(text), public.lm_runs_add(text, int, jsonb), public.lm_runs_get(int) from public;
grant execute on function public.lm_tasks_patch(text, jsonb, jsonb, jsonb, text), public.lm_runs_add(text, int, jsonb) to anon, authenticated;
grant execute on function public.lm_tasks_patch_admin(jsonb, jsonb, jsonb, text), public.lm_tasks_log_get(text), public.lm_runs_get(int) to authenticated;

select 'team-runs ready' as ok, (select count(*) from lm_team_tasks) as tasks,
  (select jsonb_array_length(v->'list') from rashid_kv where k = 'tasks') as list,
  (select jsonb_array_length(v->'list') from rashid_kv where k = 'tasks_backup_20261220') as backup;
