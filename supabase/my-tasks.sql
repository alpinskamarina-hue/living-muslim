-- «Мои задачи» Ильгиза: пятая вкладка Штаба (17.12.2026, макет /mnt/project-files/my-tasks/mockup.png утверждён).
-- His own kanban of tasks, plans and ideas. One row, one list (src/myTasks.ts). Only the super-admin reads and writes it.
-- A card given to an assistant also becomes a normal team task (rashid_kv 'tasks', from 'mine'); the card keeps its id.
-- Run once in the SQL editor. Safe to run again.

create table if not exists public.lm_my_tasks (
  id int primary key default 1 check (id = 1),
  v jsonb not null default '{"list": []}'::jsonb,
  at timestamptz not null default now()
);
alter table public.lm_my_tasks enable row level security;
revoke all on public.lm_my_tasks from public, anon, authenticated;

create or replace function public.lm_my_tasks_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return coalesce((select v || jsonb_build_object('at', at) from lm_my_tasks where id = 1), '{"list": []}'::jsonb);
end $$;

create or replace function public.lm_my_tasks_set(p_v jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  if jsonb_typeof(p_v -> 'list') <> 'array' or length(p_v::text) > 400000 then raise exception 'bad list'; end if;
  insert into lm_my_tasks(id, v, at) values (1, jsonb_build_object('list', p_v -> 'list'), now())
    on conflict (id) do update set v = excluded.v, at = now();
  return (select v || jsonb_build_object('at', at) from lm_my_tasks where id = 1);
end $$;

revoke all on function public.lm_my_tasks_get(), public.lm_my_tasks_set(jsonb) from public, anon;
grant execute on function public.lm_my_tasks_get(), public.lm_my_tasks_set(jsonb) to authenticated;

select 'my-tasks ready' as ok;
