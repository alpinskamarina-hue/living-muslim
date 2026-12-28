-- Хаким → Claude: errors of people's browsers for the last hours, with the file (src) and how many phones,
-- for the morning «отчёт для Claude» (api/_hakim.js claudeDigest). Only the server with PUSH_SECRET reads it.
create or replace function public.lm_hakim_errs(p_secret text, p_hours int default 26)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not _lm_secret_ok(p_secret) then null else
    (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
       select left(msg, 160) msg, left(src, 120) src, regexp_replace(path, '^(/[^/]+/[^/]+/).*$', '\1…') path,
              count(*) n, count(distinct vid) phones, string_agg(distinct ua, ', ') ua,
              to_char(min(at) at time zone 'UTC', 'DD.MM HH24:MI') first, to_char(max(at) at time zone 'UTC', 'DD.MM HH24:MI') last
       from lm_errors where at > now() - make_interval(hours => greatest(1, least(p_hours, 72)))
       group by 1, 2, 3 order by 4 desc limit 20) x)
  end;
$$;
revoke all on function public.lm_hakim_errs(text, int) from public;
grant execute on function public.lm_hakim_errs(text, int) to anon;
