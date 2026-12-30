-- «Да, пишите мне» (30.12.2026): the button in «Добро пожаловать» turns the letters on without signing in.
-- Run once in Supabase → SQL Editor, after mail-letters.sql. Safe to run again. Changes no existing consent.

-- The key of the signed-in person's own letters, for the button. Null: the letters are already on, or were stopped by hand.
create or replace function public.lm_mail_invite() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a uuid := auth.uid(); e text := lower(coalesce(auth.jwt() ->> 'email', '')); k text;
begin
  if a is null or e = '' then return null; end if;
  if not exists (select 1 from mail_prefs where email = e) then
    insert into mail_prefs(email, auth_id, why) values (e, a, 'other') on conflict (email) do nothing;
  end if;
  select tok into k from mail_prefs where email = e and not remind and stopped_at is null;
  return k;
end $$;
revoke all on function public.lm_mail_invite() from public, anon;
grant execute on function public.lm_mail_invite() to authenticated;

-- The press itself. Until the app is opened again nothing is known about the person, so the letters use the wording
-- without a request to pray (she = true); the app then writes the right one (lm_mail_remind).
create or replace function public.lm_mail_yes(p_tok text, p_tz text, p_lang text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare r mail_prefs;
begin
  if p_tok is null or p_tok !~ '^[0-9a-f]{32}$' then return null; end if;
  update mail_prefs m set remind = true, remind_at = now(), remind_src = 'welcome', stopped_at = null, back = true, friday = true,
    she = case when m.seen is null then true else m.she end,
    tz = case when m.tz = '' and p_tz ~ '^[A-Za-z0-9_+/-]{2,40}$' then p_tz else m.tz end,
    lang = case when m.lang = '' and p_lang in ('ru', 'en') then p_lang else m.lang end,
    seen = greatest(m.seen, current_date), updated = now()
  where m.tok = p_tok and not m.remind returning * into r;
  if r.email is null then select * into r from mail_prefs where tok = p_tok; end if;
  if r.email is null then return null; end if;
  return json_build_object('remind', r.remind, 'news', r.news, 'back', r.back, 'lang', r.lang);
end $$;
revoke all on function public.lm_mail_yes(text, text, text) from public;
grant execute on function public.lm_mail_yes(text, text, text) to anon;

-- + stopped: the person unsubscribed by hand, the question after signing in is not asked again.
create or replace function public.lm_mail_me() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('news', coalesce(m.news, false), 'remind', coalesce(m.remind, false), 'back', coalesce(m.back, true), 'stopped', m.stopped_at is not null)
  from (select 1) o left join mail_prefs m on m.email = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
revoke all on function public.lm_mail_me() from public, anon;
grant execute on function public.lm_mail_me() to authenticated;

select 'mail-yes ready' as r;
