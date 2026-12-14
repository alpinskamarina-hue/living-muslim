-- «Хозяева каналов» (14.12.2026, макет /mnt/project-files/channel-owners): the owner of a channel (Сафир for YouTube …)
-- answers a service letter that Амин passed on and may write a reply draft (api/_task_run.js). The letter then waits in
-- «Решить» of Амин as «тебе» with that draft; it is sent only by the owner's «Отправить» (unchanged).
-- Here: lm_amin_mark (the server, push secret) may also turn a service letter into «тебе» (cat 'owner').
create or replace function public.lm_amin_mark(p_secret text, p_id bigint, p_patch jsonb) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if not _lm_secret_ok(p_secret) then return false; end if;
  update amin_mail set
    status = case when x->>'status' in ('wait', 'sent', 'skip', 'later', 'done') then x->>'status' else status end,
    decided = case when x->>'status' in ('sent', 'skip', 'done') then now() when x->>'status' = 'wait' then null else decided end,
    cat = case when x->>'cat' = 'owner' and cat = 'service' and status <> 'sent' then 'owner' else cat end,
    draft = case when x ? 'draft' then left(x->>'draft', 6000) else draft end,
    draft_v = case when x ? 'draft' then draft_v + 1 else draft_v end,
    reminded = case when x ? 'reminded' then now() else reminded end,
    moved = case when x ? 'moved' then coalesce((x->>'moved')::boolean, moved) else moved end,
    fb_id = case when x ? 'fb_id' then nullif(x->>'fb_id', '')::bigint else fb_id end
  where id = p_id;
  return found;
end $$;
select 'channel-owners ready';
