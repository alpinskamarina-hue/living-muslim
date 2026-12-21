-- Команда Штаба: всё к Ильгизу через Хадиджу (09.12.2026, разбор и макет /mnt/project-files/team-structure/mockup.png,
-- утверждены Ильгизом). Run once in Supabase → SQL Editor, after khadija.sql (and, when they are run, safir.sql,
-- kutubi.sql, muhtasib.sql, rashid.sql, khazin.sql, hakim.sql). Safe to run again: it only replaces one function.

-- What waits for the owner across the WHOLE team (counts only; the cards themselves are drawn by «Штаб»).
-- Before: Катиба, Хабар, Башир, Амин, Обращения. Now also Сафир, Кутуби, Мухтасиб, Рашид, Хазин and Хаким.
-- Every count is in its own block: a table whose SQL is not run yet gives no count instead of an error.
create or replace function public._lm_kh_wait() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w jsonb := '{}'::jsonb; n int;
begin
  begin select count(*) into n from katiba_drafts where status = 'draft' and day >= current_date; w := w || jsonb_build_object('katiba', n); exception when others then null; end;
  begin select count(*) into n from khabar_items where status in ('draft', 'held') and day >= current_date - 1; w := w || jsonb_build_object('khabar', n); exception when others then null; end;
  begin execute 'select count(*) from bashir_items where status = ''draft''' into n; w := w || jsonb_build_object('bashir', n); exception when others then null; end;
  begin execute 'select count(*) from amin_mail where status = ''wait''' into n; w := w || jsonb_build_object('amin', n); exception when others then null; end;
  begin execute 'select count(*) from lm_feedback where status = ''new''' into n; w := w || jsonb_build_object('fb', n); exception when others then null; end;
  -- Сафир: the weekly plan, a ready video, a Telegram post with its text (they wait for «Утвердить» / «Опубликовать»).
  begin execute 'select count(*) from safir_items where status in (''plan'', ''ready'') or (status = ''script'' and kind = ''tg'')' into n; w := w || jsonb_build_object('safir', n); exception when others then null; end;
  -- Кутуби: books that wait for the owner's shelf choice.
  begin execute 'select count(*) from kutubi_books where status = ''wait''' into n; w := w || jsonb_build_object('kutubi', n); exception when others then null; end;
  -- Муаллим: courses assembled and waiting for «Опубликовать».
  begin execute 'select count(*) from muallim_jobs where status = ''review'' and prog >= 100' into n; w := w || jsonb_build_object('muallim', n); exception when others then null; end;
  -- Мухтасиб: cases that wait for the owner's decision.
  begin execute 'select count(*) from mh_items where status = ''wait''' into n; w := w || jsonb_build_object('muhtasib', n); exception when others then null; end;
  -- Рашид: task drafts that wait for «Отправить» (only while he is hired).
  begin execute $q$select count(*) from rashid_kv k, rashid_cfg c, jsonb_array_elements(coalesce(k.v->'list', '[]'::jsonb)) x
                   where k.k = 'tasks' and c.id = 1 and coalesce((c.cfg->>'hired')::boolean, false) and x->>'st' = 'new'$q$ into n;
        w := w || jsonb_build_object('rashid', n); exception when others then null; end;
  -- Хазин: underpayments that wait for the owner.
  begin execute 'select count(*) from crypto_pay where status = ''partially_paid'' and kz_act is null and until is null' into n; w := w || jsonb_build_object('khazin', n); exception when others then null; end;
  -- Хаким: open red incidents (something is broken now).
  begin execute 'select count(*) from hakim_incidents where closed is null and level = ''red''' into n; w := w || jsonb_build_object('hakim', n); exception when others then null; end;
  return w;
end $$;
revoke all on function public._lm_kh_wait() from public, anon, authenticated;

select 'team-structure ready' as ok;
