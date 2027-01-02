-- Living Muslim: «Какие привычки люди держат дольше всего» («Стратегия» 2.11, 02.01.2027). Counters for an open report.
-- Run once in Supabase → SQL Editor. Safe to run again. Needs bot-guard.sql (_lm_ip, _lm_rate_take). Nothing existing is changed or deleted.
--
--   lm_hw: the month a habit began, its kind from our ready lists («own» = the person wrote it; the words never come here),
--          the week, and how many such habits reached it. Week 0 = began. NO person, NO phone, NO day, NO name of a habit.

create table if not exists public.lm_hw (
  m text not null check (m ~ '^20\d\d-(0[1-9]|1[0-2])$'),
  k text not null,
  w int not null,
  n int not null default 0,
  primary key (m, k, w)
);
alter table public.lm_hw enable row level security;
revoke all on public.lm_hw from public, anon, authenticated;

-- From the phones (src/habitHits.ts): [{"k": "quran", "m": "2027-01", "w": 2}, …]. true = counted, the phone need not tell it again.
create or replace function public.lm_hw_hit(p jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p is null or jsonb_typeof(p) <> 'array' or length(p::text) > 4000 then return false; end if;
  if not _lm_rate_take('hw', _lm_ip(), 30) then return false; end if;
  insert into lm_hw as t (m, k, w, n)
    select x->>'m', x->>'k', (x->>'w')::int, count(*)::int
      from (select e x from jsonb_array_elements(p) e limit 60) y
     where jsonb_typeof(x) = 'object'
       and x->>'k' in ('quran', 'hifz', 'azkar', 'salah', 'dua', 'sadaqa', 'sport', 'walk', 'food', 'sleep', 'phone', 'book', 'study', 'family', 'work', 'money', 'own')
       and x->>'w' in ('0', '1', '2', '4', '8', '12', '16', '20', '26', '39', '52')
       and x->>'m' ~ '^20\d\d-(0[1-9]|1[0-2])$'
       and x->>'m' between '2027-01' and to_char(now() + interval '1 day', 'YYYY-MM')
     group by 1, 2, 3 order by 1, 2, 3
  on conflict (m, k, w) do update set n = t.n + excluded.n;
  return true;
end $$;
revoke all on function public.lm_hw_hit(jsonb) from public;
grant execute on function public.lm_hw_hit(jsonb) to anon, authenticated;

select 'habit-watch ready' as result;
