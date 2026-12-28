-- «Сценарист» у Сафира (14.12.2026, mockup /mnt/project-files/safir-writer approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run. Safe to run again. Needs safir.sql.
--
-- One row = one session of the scriptwriter: what he asked (kind, topic, for whom, feeling), the 5 ideas of Opus,
-- the versions of the script (each with his ask and the writer's answer), his 👍/👎 and the item of the week it became.
-- The server (api/_safir_writer.js) writes with the push secret; the owner reads and votes.

create table if not exists public.safir_writer (
  id bigserial primary key,
  created timestamptz not null default now(),
  upd timestamptz not null default now(),
  kind text not null default 'reel' check (kind in ('reel', 'reel30', 'ig', 'tg')),
  topic text not null default '',
  who text not null default '',
  feel text not null default '',
  ideas jsonb not null default '[]'::jsonb,          -- [{title, logline, hook, why, power}]
  pick int,                                         -- the idea the script is of
  vers jsonb not null default '[]'::jsonb,          -- [{s: script, ask, say, at}]
  cur int not null default 0,                       -- the version he looks at
  vote int not null default 0,                      -- 1 👍, -1 👎
  item_id bigint,                                   -- safir_items.id once «Отдать Сафиру»
  status text not null default 'ideas' check (status in ('ideas', 'script', 'sent', 'skip')),
  cost numeric not null default 0
);
create index if not exists safir_writer_created on public.safir_writer (created desc);
alter table public.safir_writer enable row level security;
revoke all on public.safir_writer from anon, authenticated;

-- ---------- for the server, with the push secret ----------
-- p_id null → a new row; else the fields of p_row that are there are set (add_cost adds).
create or replace function public.lm_safir_wr_srv(p_secret text, p_id bigint, p_row jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_row, '{}'::jsonb); nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_id is null then
    insert into safir_writer(kind, topic, who, feel) values (
      case when x->>'kind' in ('reel', 'reel30', 'ig', 'tg') then x->>'kind' else 'reel' end,
      left(coalesce(x->>'topic', ''), 600), left(coalesce(x->>'who', ''), 60), left(coalesce(x->>'feel', ''), 60)) returning id into nid;
  else nid := p_id; end if;
  update safir_writer set
    upd = now(),
    ideas = case when x ? 'ideas' then x->'ideas' else ideas end,
    pick = case when x ? 'pick' then (x->>'pick')::int else pick end,
    vers = case when x ? 'vers' then x->'vers' else vers end,
    cur = case when x ? 'cur' then coalesce((x->>'cur')::int, 0) else cur end,
    item_id = case when x ? 'item_id' then (x->>'item_id')::bigint else item_id end,
    status = case when x->>'status' in ('ideas', 'script', 'sent', 'skip') then x->>'status' else status end,
    cost = cost + coalesce((x->>'add_cost')::numeric, 0)
  where id = nid;
  return (select to_jsonb(w) from safir_writer w where id = nid);
end $$;

-- the row, and what the writer learns from: his votes, his asks, how the sent ones did
create or replace function public.lm_safir_wr_data(p_secret text, p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  return jsonb_build_object(
    'row', (select to_jsonb(w) from safir_writer w where id = p_id),
    'taste', (select coalesce(jsonb_agg(t order by t.id desc), '[]'::jsonb) from (
      select w.id, w.kind, w.topic, w.vote, w.status,
        (select coalesce(jsonb_agg(v->>'ask'), '[]'::jsonb) from jsonb_array_elements(w.vers) v where coalesce(v->>'ask', '') <> '') as asks,
        case when w.pick is not null then w.ideas->w.pick->>'title' else null end as title,
        i.pub as pub, i.status as item_status
      from safir_writer w left join safir_items i on i.id = w.item_id
      where (w.vote <> 0 or w.item_id is not null or jsonb_array_length(w.vers) > 1) and w.created > now() - interval '90 days'
      order by w.id desc limit 40) t));
end $$;

-- ---------- for the owner ----------
create or replace function public.lm_safir_wr_list(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  return (select coalesce(jsonb_agg(to_jsonb(w) order by w.id desc), '[]'::jsonb) from (
    select * from safir_writer where status <> 'skip' and created > now() - make_interval(days => greatest(least(coalesce(p_days, 30), 120), 1))
    order by id desc limit 40) w);
end $$;

-- 👍/👎, the version he looks at, «убрать»
create or replace function public.lm_safir_wr_set(p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_is_admin() then return null; end if;
  update safir_writer set upd = now(),
    vote = case when x ? 'vote' then greatest(-1, least(1, coalesce((x->>'vote')::int, 0))) else vote end,
    cur = case when x ? 'cur' then greatest(0, least(jsonb_array_length(vers) - 1, coalesce((x->>'cur')::int, 0))) else cur end,
    status = case when x->>'status' = 'skip' then 'skip' else status end
  where id = p_id;
  return (select to_jsonb(w) from safir_writer w where id = p_id);
end $$;

revoke all on function public.lm_safir_wr_srv(text, bigint, jsonb), public.lm_safir_wr_data(text, bigint),
  public.lm_safir_wr_list(int), public.lm_safir_wr_set(bigint, jsonb) from public;
grant execute on function public.lm_safir_wr_srv(text, bigint, jsonb), public.lm_safir_wr_data(text, bigint) to anon, authenticated;
grant execute on function public.lm_safir_wr_list(int), public.lm_safir_wr_set(bigint, jsonb) to authenticated;

select 'safir-writer ready' as status;
