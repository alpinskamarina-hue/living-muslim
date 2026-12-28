-- Living Muslim: 8 reactions on posts (06.12.2026, Ильгиз). Run after posts.sql and user-posts.sql. Safe to run again.
-- 🤲 Амин · ✨ МашаАллах · 💚 Альхамдулиллях · ❤ Джазак Аллаху хайран · 📿 СубханАллах · 🕊 Инна лилляхи · 🌿 БаракАллаху фик · 👍 ИншаАллах, буду
-- The app shows 3 that fit the post and the rest under «＋». The same again takes it back.

create or replace function public.lm_post_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p circle_posts;
begin
  if not _lm_ok(p_uid, p_token) or p_emoji not in ('🤲', '✨', '💚', '❤', '📿', '🕊', '🌿', '👍') then return null; end if;
  select * into p from circle_posts where id = p_id;
  if p.id is null or not _lm_post_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  if p.code is not null and not exists (select 1 from members where code = p.code and uid = p_uid) then return null; end if;
  update circle_posts set reacts = case when reacts ->> p_uid::text = p_emoji then reacts - p_uid::text else reacts || jsonb_build_object(p_uid::text, p_emoji) end
  where id = p_id returning * into p;
  return _lm_post_json(p, p_uid);
end $$;

create or replace function public.lm_upost_react(p_uid uuid, p_token text, p_id bigint, p_emoji text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare p user_posts;
begin
  if not _lm_ok(p_uid, p_token) or p_emoji not in ('🤲', '✨', '💚', '❤', '📿', '🕊', '🌿', '👍') then return null; end if;
  select * into p from user_posts where id = p_id;
  if p.id is null or not _lm_upost_sees(p, p_uid, _lm_gender(p_uid, p_token, '')) then return null; end if;
  update user_posts set reacts = case when reacts ->> p_uid::text = p_emoji then reacts - p_uid::text else reacts || jsonb_build_object(p_uid::text, p_emoji) end
  where id = p_id returning * into p;
  return _lm_upost_json(p, p_uid);
end $$;

-- posts of people: 🤍 «БаракАллах» of the first day becomes 🌿 «БаракАллаху фик»
update user_posts set reacts = (select coalesce(jsonb_object_agg(k, case when v = '🤍' then '🌿' else v end), '{}'::jsonb) from jsonb_each_text(reacts) x(k, v))
where reacts::text like '%🤍%';

select 'reactions ready' as status;
