-- «Связи»: Сафир и Кутуби отвечают на задачи с сервера (10.12.2026, утренний разбор Хакима).
-- lm_team_owner_call (team-boost.sql) пускает только названные функции; lm_safir_state и lm_kutubi_state там не было,
-- поэтому задача Сафиру падала «fn not allowed» и он «не видел план». Здесь тот же список + две функции.
-- Запускать после team-boost.sql, safir.sql (или safir-social.sql), kutubi.sql. Безопасно запускать снова.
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
      'lm_amin_brief', 'lm_khazin_brief', 'lm_courses', 'lm_admin_hakim_set') then
    raise exception 'fn not allowed';
  end if;
  -- Хаким reads his settings by an empty «set»: only that, nothing is changed through here.
  if p_fn = 'lm_rashid_kv_set' and p_args->>'p_k' <> 'tasks' then raise exception 'fn not allowed'; end if;
  if p_fn = 'lm_admin_hakim_set' and coalesce(p_args->'p_settings', '{}'::jsonb) <> '{}'::jsonb then raise exception 'fn not allowed'; end if;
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
select 'team-owner-call-2 ready' as ok;
