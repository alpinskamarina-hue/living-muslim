-- «Сафир · соцсети»: Threads (26.12.2026, mockup /mnt/project-files/safir-threads approved by Ильгиз).
-- Paste into Supabase → SQL Editor and press Run, after safir-social.sql and karina-hq.sql. Safe to run again.
-- The four functions of Сафир are changed as they are in the base now (words added, nothing else), so the rights of the
-- team from karina-hq.sql stay. RUN IT AGAIN after safir.sql or safir-social.sql: they define the functions anew.
--   plats may hold 'th'; script.net.th = {text, tag}; cfg.apps.th = {id, secret} of the Threads app;
--   tok.th = {token, exp, user, name}: never leaves the base for the browser, only «connected», the name and the date.
do $$
declare
  r record; d text; n int;
begin
  for r in select * from (values
      ('lm_safir_srv',     '(''ig'', ''yt'', ''tg'', ''fb'')', '(''ig'', ''yt'', ''tg'', ''fb'', ''th'')'),
      ('lm_safir_edit',    '(''ig'', ''yt'', ''tg'', ''fb'')', '(''ig'', ''yt'', ''tg'', ''fb'', ''th'')'),
      ('lm_safir_cfg_set', 'array[''yt'', ''ig'', ''fb'']',    'array[''yt'', ''ig'', ''fb'', ''th'']'),
      ('lm_safir_cfg_set', 'in (''yt'', ''ig'', ''fb'')',      'in (''yt'', ''ig'', ''fb'', ''th'')'),
      ('lm_safir_state',   '''secret'', coalesce(c#>>''{apps,fb,secret}'', '''') <> '''')',
                           '''secret'', coalesce(c#>>''{apps,fb,secret}'', '''') <> ''''), ''th'', jsonb_build_object(''id'', coalesce(c#>>''{apps,th,id}'', ''''), ''secret'', coalesce(c#>>''{apps,th,secret}'', '''') <> '''')'),
      ('lm_safir_state',   '''page'', coalesce(t#>>''{fb,page}'', ''''))',
                           '''page'', coalesce(t#>>''{fb,page}'', '''')), ''th'', jsonb_build_object(''ok'', coalesce(t#>>''{th,token}'', '''') <> '''', ''name'', coalesce(t#>>''{th,name}'', ''''), ''exp'', t#>>''{th,exp}'')')
    ) v(fn, old, new) loop
    select count(*), min(pg_get_functiondef(p.oid)) into n, d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = r.fn;
    if n <> 1 then raise exception 'safir-threads: % is found % times', r.fn, n; end if;
    if position(r.new in d) > 0 then continue; end if; -- it ran before
    if position(r.old in d) = 0 then raise exception 'safir-threads: % has changed, nothing was done', r.fn; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $$;

select 'safir-threads ready' as status;
