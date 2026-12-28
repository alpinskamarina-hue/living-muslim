-- «Копия в облаке» (макет 04.12, утверждён): one row per signed-in person with the phone's own data
-- (habits, marks, prayers, notes, settings: the whole qadam.v1 object). Written only by its owner.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists public.lm_backup (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  -- What the restore sheet shows without downloading everything: habits, days, marks, notes.
  stats jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.lm_backup enable row level security;
-- No policies: read and written only through the functions below.

-- Just the summary (cheap): when it was saved and what is inside.
create or replace function public.lm_backup_peek() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('stats', stats, 'updated_at', updated_at) from lm_backup where user_id = auth.uid();
$$;
revoke all on function public.lm_backup_peek() from public;
grant execute on function public.lm_backup_peek() to authenticated;

-- The whole copy, to put back on a new phone.
create or replace function public.lm_backup_get() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('data', data, 'stats', stats, 'updated_at', updated_at) from lm_backup where user_id = auth.uid();
$$;
revoke all on function public.lm_backup_get() from public;
grant execute on function public.lm_backup_get() to authenticated;

-- Save (the phone sends its whole object). Up to 5 MB.
create or replace function public.lm_backup_put(p_data jsonb, p_stats jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 5000000 then raise exception 'too big'; end if;
  insert into lm_backup (user_id, data, stats, updated_at) values (auth.uid(), p_data, coalesce(p_stats, '{}'::jsonb), t)
  on conflict (user_id) do update set data = excluded.data, stats = excluded.stats, updated_at = t;
  return t;
end $$;
revoke all on function public.lm_backup_put(jsonb, jsonb) from public;
grant execute on function public.lm_backup_put(jsonb, jsonb) to authenticated;

-- «Выключить копию в облаке»: the copy is deleted, not just paused.
create or replace function public.lm_backup_delete() returns void
language sql security definer set search_path = public as $$
  delete from lm_backup where user_id = auth.uid();
$$;
revoke all on function public.lm_backup_delete() from public;
grant execute on function public.lm_backup_delete() to authenticated;

-- iPhone: moving the phone's data from Safari into the app added to the home screen (src/iosMove.ts).
-- The phone encrypts its data with a key that never leaves it; here we keep only ciphertext under a random id,
-- for at most 30 days, and delete it the moment the new app takes it.
create table if not exists public.lm_move (
  id text primary key check (length(id) between 32 and 64),
  data text not null,
  at timestamptz not null default now()
);
alter table public.lm_move enable row level security;
-- No policies: only the functions below.

create or replace function public.lm_move_put(p_id text, p_data text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_id !~ '^[A-Za-z0-9_-]{32,64}$' or length(p_data) > 4000000 then raise exception 'bad'; end if;
  delete from lm_move where at < now() - interval '30 days';
  insert into lm_move (id, data, at) values (p_id, p_data, now())
  on conflict (id) do update set data = excluded.data, at = now();
end $$;
revoke all on function public.lm_move_put(text, text) from public;
grant execute on function public.lm_move_put(text, text) to anon, authenticated;

create or replace function public.lm_move_take(p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare d text;
begin
  delete from lm_move where id = p_id and at > now() - interval '30 days' returning data into d;
  return d;
end $$;
revoke all on function public.lm_move_take(text) from public;
grant execute on function public.lm_move_take(text) to anon, authenticated;
