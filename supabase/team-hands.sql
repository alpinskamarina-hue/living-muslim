-- «Руки помощникам» (20.12.2026, шаг 1 плана «Почему буксуют помощники», макет /mnt/project-files/team-hands).
-- A task no longer ends with a text only: Сафир, Рашид, Хаким, Катиба, Хабар and Башир do up to 4 steps with their
-- own tools (api/_hands.js). Every step that changes something is written to the journal below and can be undone for
-- 24 hours from «Штаб → Команда → Руки». A change of something already published waits for the owner's «Применить».
-- Here: 1) the journal lm_team_actions and the switches lm_team_hands_cfg (the server writes with the push secret, the
-- owner reads and switches); 2) lm_team_owner_call also lets the server (answering a task every 15 minutes) change a
-- draft that is not out of Катиба, Хабар and Башир, and put it aside or back. Publishing stays the owner's button.
-- Needs hakim.sql (_lm_secret_ok), admin.sql (_lm_is_admin), team-owner-call-2.sql, katiba.sql, khabar.sql, bashir.sql.
-- Безопасно запускать снова.

create table if not exists public.lm_team_actions (
  id bigserial primary key,
  at timestamptz not null default now(),
  agent text not null,
  task text,
  kind text not null,
  title text not null default '',
  risk text not null default 'auto',      -- auto: сам, с откатом · wait: ждёт «Применить»
  status text not null default 'done',    -- done · wait · applied · undone · manual · no · fail
  data jsonb not null default '{}'::jsonb, -- what was done (before / after, ids)
  undo jsonb,                              -- how to undo it (null: nothing to undo)
  note text not null default '',
  done_at timestamptz
);
create index if not exists lm_team_actions_at on public.lm_team_actions (at desc);
alter table public.lm_team_actions enable row level security;

create table if not exists public.lm_team_hands_cfg (id int primary key default 1, cfg jsonb not null default '{}'::jsonb);
insert into public.lm_team_hands_cfg (id) values (1) on conflict do nothing;
alter table public.lm_team_hands_cfg enable row level security;

-- the server: write a step, change it, read one, read the switches
create or replace function public.lm_team_act_add(p_secret text, p_a jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare nid bigint;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  insert into lm_team_actions (agent, task, kind, title, risk, status, data, undo, note, done_at)
  values (left(p_a->>'agent', 20), left(p_a->>'task', 60), left(p_a->>'kind', 40), left(coalesce(p_a->>'title', ''), 400),
    case when p_a->>'risk' = 'wait' then 'wait' else 'auto' end,
    case when p_a->>'status' in ('done', 'wait', 'manual', 'fail', 'no') then p_a->>'status' else 'done' end,
    coalesce(p_a->'data', '{}'::jsonb), nullif(p_a->'undo', 'null'::jsonb), left(coalesce(p_a->>'note', ''), 600),
    case when coalesce(p_a->>'status', 'done') = 'done' then now() end)
  returning id into nid;
  delete from lm_team_actions where at < now() - interval '90 days';
  return nid;
end $$;

create or replace function public.lm_team_act_set(p_secret text, p_id bigint, p_patch jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d lm_team_actions; x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  update lm_team_actions set
    status = case when x->>'status' in ('done', 'wait', 'applied', 'undone', 'manual', 'no', 'fail') then x->>'status' else status end,
    note = case when x ? 'note' then left(x->>'note', 600) else note end,
    data = case when jsonb_typeof(x->'data') = 'object' then data || (x->'data') else data end,
    done_at = case when x->>'status' in ('applied', 'undone', 'no', 'manual', 'fail') then now() else done_at end
  where id = p_id returning * into d;
  return to_jsonb(d);
end $$;

create or replace function public.lm_team_act_get(p_secret text, p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(a) from lm_team_actions a where _lm_secret_ok(p_secret) and a.id = p_id;
$$;

create or replace function public.lm_team_hands(p_secret text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cfg', c.cfg,
    'today', (select count(*) from lm_team_actions a where a.at > now() - interval '1 day' and a.status <> 'fail'))
  from lm_team_hands_cfg c where _lm_secret_ok(p_secret) and c.id = 1;
$$;

-- the owner: the journal of N days and the switches; turn a hand on or off
create or replace function public.lm_team_actions_list(p_days int default 7) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when _lm_is_admin() then jsonb_build_object(
    'cfg', (select cfg from lm_team_hands_cfg where id = 1),
    'list', coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select * from lm_team_actions
      where at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 60))) order by at desc limit 300) a), '[]'::jsonb)) end;
$$;

create or replace function public.lm_team_hands_set(p_cfg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not _lm_is_admin() then return null; end if;
  update lm_team_hands_cfg set cfg = cfg || coalesce(p_cfg, '{}'::jsonb) where id = 1;
  return (select cfg from lm_team_hands_cfg where id = 1);
end $$;

revoke all on function public.lm_team_act_add(text, jsonb), public.lm_team_act_set(text, bigint, jsonb), public.lm_team_act_get(text, bigint),
  public.lm_team_hands(text), public.lm_team_actions_list(int), public.lm_team_hands_set(jsonb) from public, anon, authenticated;
grant execute on function public.lm_team_act_add(text, jsonb), public.lm_team_act_set(text, bigint, jsonb), public.lm_team_act_get(text, bigint),
  public.lm_team_hands(text) to anon;
grant execute on function public.lm_team_actions_list(int), public.lm_team_hands_set(jsonb) to authenticated;

-- the server answering a task as the owner (team-owner-call-2.sql + the draft functions above)
create or replace function public.lm_team_owner_call(p_secret text, p_fn text, p_args jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare em text; uid uuid; names text[]; types text[]; parts text[] := '{}'; i int; r jsonb;
begin
  if not _lm_secret_ok(p_secret) then return null; end if;
  if p_fn not in ('lm_is_admin', 'lm_rashid_state', 'lm_rashid_kv_set', 'lm_admin_hakim_stats', 'lm_kh_state', 'lm_katiba_list',
      'lm_amin_state', 'lm_khazin_state', 'lm_khabar_state', 'lm_bashir_state', 'lm_fb_admin', 'lm_mh_state',
      'lm_safir_state', 'lm_kutubi_state', 'lm_muallim_state',
      'lm_admin_stats', 'lm_admin_other', 'lm_admin_mail', 'lm_admin_ga', 'lm_admin_sections', 'lm_admin_services', 'lm_admin_posters',
      'lm_chat_reports', 'lm_admin_dm_reports', 'lm_admin_posts', 'lm_halal_queue', 'lm_guide_queue', 'lm_guide_reports', 'lm_admin_open',
      'lm_admin_teachers', 'lm_admin_founders', 'lm_admin_sadaqa', 'lm_admin_nikah', 'lm_blog_comments_admin', 'lm_blog_admin', 'lm_admin_billing',
      'lm_amin_brief', 'lm_khazin_brief', 'lm_courses', 'lm_admin_hakim_set',
      -- «Руки» (20.12): only drafts that are not out, and only «skip» / «back» (never «publish»)
      'lm_katiba_edit', 'lm_katiba_act', 'lm_khabar_edit', 'lm_khabar_act', 'lm_bashir_edit', 'lm_bashir_act') then
    raise exception 'fn not allowed';
  end if;
  -- Хаким reads his settings by an empty «set»: only that, nothing is changed through here.
  if p_fn = 'lm_rashid_kv_set' and p_args->>'p_k' <> 'tasks' then raise exception 'fn not allowed'; end if;
  if p_fn in ('lm_katiba_act', 'lm_khabar_act', 'lm_bashir_act') and coalesce(p_args->>'p_act', '') not in ('skip', 'back') then raise exception 'fn not allowed'; end if;
  -- 21.12 (team-svc-settings.sql): the server may also write these keys of Хаким's settings, nothing else.
  if p_fn = 'lm_admin_hakim_set' and exists (select 1 from jsonb_object_keys(coalesce(p_args->'p_settings', '{}'::jsonb)) k where k not in ('links_idle', 'ship_watch', 'stale_prs', 'stale_at')) then raise exception 'fn not allowed'; end if;
  select t.email into em from lm_team t where t.role = 'super' and t.active and (t.until is null or t.until > now()) order by t.invited_at limit 1;
  if em is null then select a.email into em from lm_admins a limit 1; end if;
  if em is null then return null; end if;
  select u.id into uid from auth.users u where lower(u.email) = em limit 1;
  perform set_config('request.jwt.claims', jsonb_build_object('email', em, 'sub', uid, 'role', 'authenticated')::text, true);
  select p.proargnames, (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality u(t, o))
    into names, types from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = p_fn limit 1;
  if names is not null then
    for i in 1 .. coalesce(array_length(names, 1), 0) loop
      if p_args ? names[i] then
        parts := parts || case when types[i] = 'jsonb' then format('%I => ($1->%L)', names[i], names[i])
                               else format('%I => ($1->>%L)::%s', names[i], names[i], types[i]) end;
      end if;
    end loop;
  end if;
  execute format('select to_jsonb(public.%I(%s))', p_fn, array_to_string(parts, ', ')) into r using coalesce(p_args, '{}'::jsonb);
  return r;
end $$;
revoke all on function public.lm_team_owner_call(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_team_owner_call(text, text, jsonb) to anon;
select 'team-hands ready' as ok;
