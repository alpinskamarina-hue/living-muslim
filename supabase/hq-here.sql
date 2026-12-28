-- Living Muslim: who works in the «Штаб» now (26.12.2026, макет /mnt/project-files/karina-hq/online/maket.png утверждён).
-- The open page of the Штаб calls lm_hq_here every 20 seconds and gets back who else is there.
-- The super-admin sees every person of the team and the section they are in. A person of the team sees only
-- whether the super-admin is there: no section, no email, nothing about the others.
-- This is not a timesheet: only the present moment and the last visit are kept.
-- Run once in Supabase → SQL Editor after karina-hq.sql. Safe to run again.

create table if not exists public.lm_hq_on (
  email text not null,
  dev text not null,                                -- one open page (a random word of the page)
  at timestamptz not null default now(),            -- the last sign of the page
  act_at timestamptz not null default now(),        -- the last touch of the person
  sec text not null default '',
  primary key (email, dev)
);
alter table public.lm_hq_on enable row level security;
revoke all on public.lm_hq_on from public, anon, authenticated;

-- 'on' = works, 'idle' = the page is open, nobody touched it for 5 minutes, 'off' = no page is open.
-- A page is gone after 75 seconds of silence: a hidden tab of the browser speaks only once a minute.
create or replace function public._lm_hq_st(p_email text, p_sec boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('st', case when o.email is null then 'off' when o.act_at > now() - interval '5 minutes' then 'on' else 'idle' end,
      'seen', greatest(t.seen_at, o.at)) || case when p_sec and o.email is not null then jsonb_build_object('sec', o.sec) else '{}'::jsonb end
  from lm_team t left join lateral (select * from lm_hq_on h where h.email = t.email and h.at > now() - interval '75 seconds' order by h.act_at desc limit 1) o on true
  where t.email = p_email;
$$;
revoke all on function public._lm_hq_st(text, boolean) from public, anon, authenticated;

create or replace function public.lm_hq_here(p_dev text, p_sec text default '', p_idle int default 0, p_bye boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r lm_team; sup boolean; d text := left(regexp_replace(coalesce(p_dev, ''), '[^a-z0-9]', '', 'g'), 24);
begin
  select * into r from _lm_team_row();
  if r.email is null or not _lm_hq_fresh() then return null; end if;
  sup := r.role = 'super';
  if d <> '' then
    if p_bye then
      delete from lm_hq_on where email = r.email and dev = d;
      update lm_team set seen_at = now() where email = r.email;
    else
      delete from lm_hq_on where at < now() - interval '1 hour';
      insert into lm_hq_on(email, dev, at, act_at, sec)
      values (r.email, d, now(), now() - make_interval(secs => least(greatest(coalesce(p_idle, 0), 0), 86400)),
        case when sup then '' else left(regexp_replace(coalesce(p_sec, ''), '[^a-z]', '', 'g'), 12) end)
      on conflict (email, dev) do update set at = excluded.at, act_at = greatest(lm_hq_on.act_at, excluded.act_at),
        sec = case when excluded.act_at >= lm_hq_on.act_at - interval '2 seconds' then excluded.sec else lm_hq_on.sec end;
      update lm_team set seen_at = now() where email = r.email and (seen_at is null or seen_at < now() - interval '1 minute');
    end if;
  end if;
  if sup then
    return jsonb_build_object('people', (select coalesce(jsonb_object_agg(t.email, _lm_hq_st(t.email, true)), '{}'::jsonb)
      from lm_team t where t.role <> 'super' and t.active and (t.until is null or t.until > now())));
  end if;
  return jsonb_build_object('owner', (select x.s from (select _lm_hq_st(t.email, false) s from lm_team t where t.role = 'super' and t.active and (t.until is null or t.until > now())) x
    order by array_position(array['on', 'idle', 'off'], x.s->>'st'), x.s->>'seen' desc nulls last limit 1));
end $$;
revoke all on function public.lm_hq_here(text, text, int, boolean) from public, anon;
grant execute on function public.lm_hq_here(text, text, int, boolean) to authenticated;

select 'hq-here ready' as status;
