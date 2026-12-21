-- 21.12.2026 (тред «Разобрать, правильно ли работает Хаким», Ильгиз «Чини»): the server (svc) could only READ
-- Хаким's settings through lm_team_owner_call (an empty lm_admin_hakim_set). So the cron writes failed with
-- «fn not allowed» and were lost: links_idle (шаг 6: a link that runs idle pauses itself) and ship_watch / stale_prs /
-- stale_at (шаг 7: the check of the site after a deploy, old PRs). Now the server may write exactly these keys, nothing else.
-- Patches the live function in place (only that one check), so newer changes to the list stay as they are.
do $$
declare d text; old text := $o$if p_fn = 'lm_admin_hakim_set' and coalesce(p_args->'p_settings', '{}'::jsonb) <> '{}'::jsonb then raise exception 'fn not allowed'; end if;$o$;
  new text := $n$if p_fn = 'lm_admin_hakim_set' and exists (select 1 from jsonb_object_keys(coalesce(p_args->'p_settings', '{}'::jsonb)) k where k not in ('links_idle', 'ship_watch', 'stale_prs', 'stale_at')) then raise exception 'fn not allowed'; end if;$n$;
begin
  select pg_get_functiondef('public.lm_team_owner_call(text,text,jsonb)'::regprocedure) into d;
  if position(new in d) > 0 then raise notice 'already patched'; return; end if;
  if position(old in d) = 0 then raise exception 'check line not found, nothing changed'; end if;
  execute replace(d, old, new);
end $$;
select 'team-svc-settings ready' as ok,
  position('links_idle' in pg_get_functiondef('public.lm_team_owner_call(text,text,jsonb)'::regprocedure)) > 0 as patched;
