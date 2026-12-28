-- Пуши: умершая подписка телефона замечается и восстанавливается сама (24.12.2026). Run once in Supabase → SQL Editor.
-- Only adds: a small log of dropped subscriptions and two functions. The old functions stay as they are.

-- A push service answered «this phone is gone» (404/410). No endpoint is kept, only its md5: the phone's own app
-- can ask about it, nobody can send to it.
create table if not exists public.push_drops (
  id bigserial primary key,
  at timestamptz not null default now(),
  ep text not null,
  code int,
  via text,
  age interval   -- how long ago the phone last saved this subscription
);
create index if not exists push_drops_at on public.push_drops (at desc);
alter table public.push_drops enable row level security;
revoke all on public.push_drops from anon, authenticated;

-- The server drops a dead subscription: log, then delete it here and from the owner's phones.
create or replace function public.lm_push_drop(p_secret text, p_endpoint text, p_code int, p_via text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare v_at timestamptz;
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  delete from push_subs where endpoint = p_endpoint returning updated_at into v_at;
  if found then
    insert into push_drops (ep, code, via, age) values (md5(p_endpoint), p_code, left(p_via, 20), now() - v_at);
  end if;
  delete from hakim_subs where endpoint = p_endpoint;
  delete from push_drops where at < now() - interval '90 days';
  return true;
end $$;
revoke all on function public.lm_push_drop(text, text, int, text) from public;
grant execute on function public.lm_push_drop(text, text, int, text) to anon;

-- Does the server still have this phone? The app asks once per opening; false = subscribe anew.
create or replace function public.lm_push_known(p_endpoint text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from push_subs where endpoint = p_endpoint);
$$;
revoke all on function public.lm_push_known(text) from public;
grant execute on function public.lm_push_known(text) to anon, authenticated;

-- Owner's phones whose subscription is already gone: they made «Штаб» think that the pushes are on.
delete from hakim_subs h where not exists (select 1 from push_subs p where p.endpoint = h.endpoint);

select 'push-heal ready' as r;
