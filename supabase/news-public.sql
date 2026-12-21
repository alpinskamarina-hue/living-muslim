-- Living Muslim News on the open site: living-muslim.app/news and /news/<id>-<slug> (api/_news.js, 06.12).
-- Only Хабар's news the owner published (status 'published', the post is out and not hidden); no drafts, no digests.
-- Read by anyone (the pages are for Google), so it returns only what is already public in the news circle.
drop function if exists public.lm_news_public(bigint, int);
-- p_topic: ramadan | eid | umrah | mosque | halal | study (the «Новости с пользой» hubs); p_city: a city slug of /prayer/<city>.
create or replace function public.lm_news_public(p_id bigint default null, p_limit int default 60, p_topic text default null, p_city text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', i.id, 'at', p.at, 'edited', coalesce(i.edited, p.at), 'tag', i.tag, 'body', i.body, 'en', i.en,
      'mean', i.mean, 'mean_en', i.mean_en, 'dua', i.dua, 'srcs', i.srcs, 'official', i.official, 'link', i.link, 'u', i.u, 'look', i.look, 'photo', p.photo) x
    from khabar_items i join circle_posts p on p.id = i.post_id
    where i.status = 'published' and i.kind = 'news' and not p.hidden and p.at <= now()
      and (p_id is null or i.id = p_id)
      and (p_topic is null or i.u->>'topic' = p_topic)
      and (p_city is null or i.u->>'city' = p_city)
    order by p.at desc
    limit greatest(1, least(coalesce(p_limit, 60), 500))
  ) q;
$$;
grant execute on function public.lm_news_public(bigint, int, text, text) to anon, authenticated;
-- The cover photo of a published news item, for /news pages (only Хабар's published posts).
create or replace function public.lm_news_photo(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('mime', f.mime, 'b64', encode(f.data, 'base64'))
  from khabar_items i join circle_posts p on p.id = i.post_id join circle_post_photo f on f.id = p.id
  where i.id = p_id and i.status = 'published' and not p.hidden and p.at <= now();
$$;
grant execute on function public.lm_news_photo(bigint) to anon, authenticated;
select 'news-public ready';
