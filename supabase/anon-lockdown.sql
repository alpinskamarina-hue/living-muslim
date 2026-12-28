-- Living Muslim: вторая линия защиты (шаг 5 аудита 09.12.2026), часть 1.
-- Гостю (роль anon) закрываем функции, которые гость никогда не вызывает.
-- Как выбран список: имена функций из supabase/*.sql, которых нет ни в одном файле, откуда
-- идут гостевые вызовы (api/, landing/, public/, страницы, src/ кроме файлов, которые всегда
-- шлют токен входа: Admin*, hq, khadija, team*, plans, dataSafe, agentLearn, consent).
-- Вошедшие (authenticated) и сервер (service_role) права сохраняют, как было.
-- Не трогаем: функции триггеров; функции, которые упомянуты в правилах RLS, во view или в
-- обычных (не security definer) функциях — они выполняются от имени гостя и сломались бы.
-- Повторный запуск безопасен. Откат: grant execute on function ... to anon.

create table if not exists public.lm_anon_lock (sig text primary key, at timestamptz not null default now());
alter table public.lm_anon_lock enable row level security;
revoke all on public.lm_anon_lock from anon, authenticated;

drop table if exists pg_temp._lock_names, pg_temp._lock_todo;
create temp table _lock_names(n text primary key);
insert into _lock_names values
  ('_kb_age'),('_kb_aud'),('_kb_topic'),('_lm_ai_spent'),('_lm_amin_row'),('_lm_ask_answered'),('_lm_billing_raw'),('_lm_blocked'),('_lm_blog_ams_today'),('_lm_blog_row'),('_lm_bot_guard'),('_lm_bot_guard2'),('_lm_can'),('_lm_can_ask'),('_lm_chat_leave'),('_lm_crypto_eur'),('_lm_crypto_give'),('_lm_crypto_json'),('_lm_dm_guard'),('_lm_dm_make'),('_lm_dm_mode'),('_lm_dm_noticks'),('_lm_fcode'),('_lm_founder_grant'),('_lm_founder_json'),('_lm_gender'),('_lm_gift_give'),('_lm_give_one'),('_lm_guide_card'),('_lm_guide_clean'),('_lm_hakim_state'),('_lm_hakim_stats'),('_lm_has_fns'),('_lm_hq_fresh'),('_lm_in_json'),('_lm_in_sees'),('_lm_ip'),('_lm_is_admin'),('_lm_k'),('_lm_katiba_ctx'),('_lm_katiba_post'),('_lm_khabar_post'),('_lm_khazin_grant'),('_lm_kz_bud'),('_lm_kz_data'),('_lm_learn_agent'),('_lm_lvl'),('_lm_me'),('_lm_member'),('_lm_mh_close'),('_lm_mh_hide'),('_lm_mh_muted'),('_lm_mh_note'),('_lm_mh_reason'),('_lm_mh_view'),('_lm_mh_where'),('_lm_msg_json'),('_lm_nick_ok'),('_lm_nk_about_km'),('_lm_nk_card'),('_lm_nk_data'),('_lm_nk_km'),('_lm_nk_listed'),('_lm_nk_open_card'),('_lm_nk_sees'),('_lm_nk_shown'),('_lm_no_banned'),('_lm_no_banned_invite'),('_lm_nudge_aud'),('_lm_ok'),('_lm_open_boss'),('_lm_open_card'),('_lm_open_fajr'),('_lm_open_fits'),('_lm_open_guard'),('_lm_open_kind'),('_lm_open_today'),('_lm_path_vis'),('_lm_pause_put'),('_lm_people'),('_lm_people_tag'),('_lm_post_boss'),('_lm_post_json'),('_lm_post_sees'),('_lm_rashid_view'),('_lm_rate_deny_log'),('_lm_rate_lim'),('_lm_rate_take'),('_lm_sadaqa_grant'),('_lm_sadaqa_json'),('_lm_safe'),('_lm_sec_snapshot'),('_lm_secret_ok'),('_lm_shared'),('_lm_shared_real'),('_lm_story_in'),('_lm_story_leave'),('_lm_sub_json'),('_lm_super_hq'),('_lm_teacher_ok'),('_lm_team_log'),('_lm_team_log_guard'),('_lm_team_row'),('_lm_um_end'),('_lm_um_going'),('_lm_um_trip'),('_lm_upost_in'),('_lm_upost_json'),('_lm_upost_sees'),('_st_can_teach'),('_st_has_teachers'),('_st_lead'),('_st_teacher'),('lm_admin_agent_pause_auto'),('lm_admin_charity_save'),('lm_admin_crypto'),('lm_admin_learn_decide'),('lm_admin_learn_doc'),('lm_admin_learn_rule'),('lm_admin_models_set'),('lm_admin_open_close'),('lm_admin_open_verify'),('lm_admin_post'),('lm_backup_delete'),('lm_backup_get'),('lm_backup_peek'),('lm_backup_put'),('lm_basket_apply'),('lm_basket_drop'),('lm_basket_my'),('lm_chat_admin_delete'),('lm_course_reviews_admin'),('lm_course_save'),('lm_crypto_mine'),('lm_hq_news_emails'),('lm_hq_user'),('lm_hq_user_block'),('lm_hq_user_delete'),('lm_plans_get'),('lm_plans_ics_key'),('lm_plans_ics_off'),('lm_plans_put'),('lm_story_reports'),('lm_team_freeze'),('lm_team_journal'),('lm_team_me'),('lm_team_move_accept'),('lm_team_move_cancel'),('lm_team_move_start'),('lm_team_put'),('lm_team_switch'),('lm_team_undo');

create temp table _lock_todo as
select p.oid, p.oid::regprocedure::text as sig
from pg_proc p join pg_namespace s on s.oid = p.pronamespace
join _lock_names l on l.n = p.proname
where s.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
  and has_function_privilege('anon', p.oid, 'execute')
  and not exists (select 1 from pg_policies po where po.schemaname = 'public'
        and (coalesce(po.qual,'') ~* ('\m' || p.proname || '\M') or coalesce(po.with_check,'') ~* ('\m' || p.proname || '\M')))
  and not exists (select 1 from pg_views v where v.schemaname = 'public' and v.definition ~* ('\m' || p.proname || '\M'))
  and not exists (select 1 from pg_proc q join pg_namespace qs on qs.oid = q.pronamespace
        where qs.nspname = 'public' and not q.prosecdef and q.prorettype <> 'trigger'::regtype
          and q.prosrc ~* ('\m' || p.proname || '\M'));

do $$
declare r record;
begin
  for r in select * from _lock_todo loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
    insert into public.lm_anon_lock(sig) values (r.sig) on conflict (sig) do update set at = now();
  end loop;
end $$;

select (select count(*) from _lock_todo) as closed_now,
  (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute')) as still_open_for_guests;
