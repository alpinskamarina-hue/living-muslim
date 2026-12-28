-- «Корзина», step 3: a shopping list shared by a family (husband and wife see one list, who added what, «куплено» for all).
-- One shared list per person. Joining is by a 6-letter code or the link /app/?basket=CODE. Up to 8 people in a list.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists public.lm_basket_lists (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lm_basket_members (
  list_id uuid not null references public.lm_basket_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create unique index if not exists lm_basket_members_one on public.lm_basket_members(user_id);
-- One row per list line; data = {id, name, qty, got, by, bu, gotBy, at} as the phone keeps it.
create table if not exists public.lm_basket_items (
  list_id uuid not null references public.lm_basket_lists(id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (list_id, id)
);
alter table public.lm_basket_lists enable row level security;
alter table public.lm_basket_members enable row level security;
alter table public.lm_basket_items enable row level security;
-- No policies: read and written only through the functions below, and only by the list's members.

-- My shared list: code, who is in it, the lines. Null when I am not in one.
create or replace function public.lm_basket_my() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', l.id, 'code', l.code, 'updated_at', l.updated_at,
    'members', coalesce((select json_agg(json_build_object('name', m2.name, 'me', m2.user_id = auth.uid()) order by m2.joined_at) from lm_basket_members m2 where m2.list_id = l.id), '[]'::json),
    'items', coalesce((select json_agg(i.data order by i.updated_at) from lm_basket_items i where i.list_id = l.id), '[]'::json)
  )
  from lm_basket_members m join lm_basket_lists l on l.id = m.list_id
  where m.user_id = auth.uid();
$$;
revoke all on function public.lm_basket_my() from public;
grant execute on function public.lm_basket_my() to authenticated;

-- Internal: add or update lines (the last change to arrive wins; phone clocks differ), remove lines.
create or replace function public.lm_basket_apply(p_list uuid, p_put jsonb, p_del text[]) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if p_put is not null then
    if jsonb_typeof(p_put) <> 'array' or jsonb_array_length(p_put) > 200 then raise exception 'too big'; end if;
    for it in select * from jsonb_array_elements(p_put) loop
      if coalesce(it->>'id', '') = '' or length(it::text) > 2000 then continue; end if;
      insert into lm_basket_items (list_id, id, data, updated_at) values (p_list, left(it->>'id', 40), it, now())
      on conflict (list_id, id) do update set data = excluded.data, updated_at = now();
    end loop;
  end if;
  if p_del is not null and array_length(p_del, 1) > 0 then
    delete from lm_basket_items where list_id = p_list and id = any(p_del);
  end if;
  if (select count(*) from lm_basket_items where list_id = p_list) > 300 then raise exception 'too big'; end if;
  update lm_basket_lists set updated_at = now() where id = p_list;
end $$;
revoke all on function public.lm_basket_apply(uuid, jsonb, text[]) from public;

-- Internal: leave my current list; an empty list is removed.
create or replace function public.lm_basket_drop() returns void
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  delete from lm_basket_members where user_id = auth.uid() returning list_id into l;
  if l is not null and not exists (select 1 from lm_basket_members where list_id = l) then delete from lm_basket_lists where id = l; end if;
end $$;
revoke all on function public.lm_basket_drop() from public;

-- Make my list shared (or return the one I am in), with the lines I already have on the phone.
create or replace function public.lm_basket_create(p_name text, p_items jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare l uuid; c text; n int := 0;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select list_id into l from lm_basket_members where user_id = auth.uid();
  if l is null then
    loop
      c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 6));
      exit when not exists (select 1 from lm_basket_lists where code = c);
      n := n + 1; if n > 20 then raise exception 'busy'; end if;
    end loop;
    insert into lm_basket_lists (code, owner) values (c, auth.uid()) returning id into l;
    insert into lm_basket_members (list_id, user_id, name) values (l, auth.uid(), left(coalesce(p_name, ''), 40));
  end if;
  perform lm_basket_apply(l, p_items, null);
  return lm_basket_my();
end $$;
revoke all on function public.lm_basket_create(text, jsonb) from public;
grant execute on function public.lm_basket_create(text, jsonb) to authenticated;

-- Join a list by its code. My lines from the phone are added to it. Raises 'nocode' or 'full'.
create or replace function public.lm_basket_join(p_code text, p_name text, p_items jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into l from lm_basket_lists where code = upper(trim(p_code));
  if l is null then raise exception 'nocode'; end if;
  if not exists (select 1 from lm_basket_members where list_id = l and user_id = auth.uid()) then
    if (select count(*) from lm_basket_members where list_id = l) >= 8 then raise exception 'full'; end if;
    perform lm_basket_drop();
    insert into lm_basket_members (list_id, user_id, name) values (l, auth.uid(), left(coalesce(p_name, ''), 40));
  end if;
  perform lm_basket_apply(l, p_items, null);
  return lm_basket_my();
end $$;
revoke all on function public.lm_basket_join(text, text, jsonb) from public;
grant execute on function public.lm_basket_join(text, text, jsonb) to authenticated;

-- Send my changes and get the whole list back.
create or replace function public.lm_basket_sync(p_put jsonb, p_del text[]) returns json
language plpgsql security definer set search_path = public as $$
declare l uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select list_id into l from lm_basket_members where user_id = auth.uid();
  if l is null then return null; end if;
  if coalesce(jsonb_array_length(p_put), 0) > 0 or coalesce(array_length(p_del, 1), 0) > 0 then perform lm_basket_apply(l, p_put, p_del); end if;
  return lm_basket_my();
end $$;
revoke all on function public.lm_basket_sync(jsonb, text[]) from public;
grant execute on function public.lm_basket_sync(jsonb, text[]) to authenticated;

-- Leave the shared list (the list stays with the others; the lines stay on my phone).
create or replace function public.lm_basket_leave() returns void
language sql security definer set search_path = public as $$ select lm_basket_drop(); $$;
revoke all on function public.lm_basket_leave() from public;
grant execute on function public.lm_basket_leave() to authenticated;
