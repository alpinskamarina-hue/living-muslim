-- «Штаб для сотрудника»: voice messages, documents and photos in the chat of the owner and a person of the team (26.12.2026).
-- Paste into Supabase → SQL Editor and press Run, after karina-hq.sql. Safe to run again. It only adds: messages sent before stay as they are.
-- The file itself opens only to the two of them: the owner and the person whose room it is (_lm_desk_of). Up to 10 MB each.

alter table public.lm_desk_msgs add column if not exists att jsonb; -- {k: voice | photo | file, name, size, mime, sec, bars, thumb, w, h}

create table if not exists public.lm_desk_files (
  id bigint primary key references public.lm_desk_msgs(id) on delete cascade,
  mime text not null,
  data bytea not null,
  created timestamptz not null default now()
);
alter table public.lm_desk_files alter column data set storage external; -- sound, photos and documents are already compressed
alter table public.lm_desk_files enable row level security;
revoke all on public.lm_desk_files from public, anon, authenticated;

-- One file = one message. The body holds words for the push, for «Мой день» and for a page opened before this update.
create or replace function public.lm_desk_file_send(p_member text, p_att jsonb, p_b64 text, p_body text default '', p_ref jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare m text := _lm_desk_of(p_member); sup boolean := _lm_is_admin(); k text := p_att->>'k'; raw bytea; nid bigint; a jsonb; r jsonb;
  mm text := lower(left(coalesce(p_att->>'mime', ''), 100));
  nm text := left(regexp_replace(coalesce(p_att->>'name', ''), '[[:cntrl:]/\\<>"\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', 'g'), 120);
  b text := left(trim(coalesce(p_body, '')), 1000); s int;
begin
  if m is null then return null; end if;
  if k is null or k not in ('voice', 'photo', 'file') then return jsonb_build_object('error', 'kind'); end if;
  if mm !~ '^[a-z0-9.+-]+/[a-z0-9.+-]+(;.*)?$' then mm := 'application/octet-stream'; end if;
  if (k = 'voice' and mm !~ '^audio/') or (k = 'photo' and mm !~ '^image/(jpeg|png|webp|gif)$') then return jsonb_build_object('error', 'mime'); end if;
  if lower(nm) ~ '\.(exe|bat|cmd|com|scr|msi|apk|app|dmg|js|vbs|jar|sh|ps1|html?|svg)$' then return jsonb_build_object('error', 'type'); end if;
  if length(coalesce(p_b64, '')) > 14000000 then return jsonb_build_object('error', 'big'); end if;
  if (select count(*) from lm_desk_msgs where member = m and own = sup and created > now() - interval '1 hour') >= 120 then return jsonb_build_object('error', 'many'); end if;
  if (select coalesce(sum(length(f.data)), 0) from lm_desk_files f join lm_desk_msgs d on d.id = f.id where d.member = m and d.own = sup and d.created > now() - interval '1 day') > 200000000 then return jsonb_build_object('error', 'day'); end if;
  begin raw := decode(coalesce(p_b64, ''), 'base64'); exception when others then return jsonb_build_object('error', 'empty'); end;
  if length(raw) < 1 or (k = 'voice' and length(raw) < 200) then return jsonb_build_object('error', 'empty'); end if;
  if length(raw) > 10485760 then return jsonb_build_object('error', 'big'); end if;
  a := jsonb_build_object('k', k, 'name', nm, 'size', length(raw), 'mime', mm);
  if k = 'voice' then
    s := case when p_att->>'sec' ~ '^\d{1,5}$' then least(greatest((p_att->>'sec')::int, 1), 1200) else 1 end;
    a := a || jsonb_build_object('sec', s);
    if jsonb_typeof(p_att->'bars') = 'array' and jsonb_array_length(p_att->'bars') <= 32 and (p_att->'bars')::text ~ '^\[[0-9, ]*\]$' then a := a || jsonb_build_object('bars', p_att->'bars'); end if;
    b := '🎙 Голосовое сообщение, ' || (s / 60) || ':' || lpad((s % 60)::text, 2, '0');
  elsif k = 'photo' then
    if p_att->>'w' ~ '^\d{1,5}$' and p_att->>'h' ~ '^\d{1,5}$' then a := a || jsonb_build_object('w', (p_att->>'w')::int, 'h', (p_att->>'h')::int); end if;
    if length(p_att->>'thumb') <= 6000 and p_att->>'thumb' ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then a := a || jsonb_build_object('thumb', p_att->>'thumb'); end if;
  end if;
  if k <> 'voice' then
    a := a || jsonb_build_object('cap', b);
    b := case k when 'photo' then '📷 Фото' else '📄 ' || coalesce(nullif(nm, ''), 'Файл') end || case when b = '' then '' else ': ' || b end;
  end if;
  r := lm_desk_say(p_member, b, 'msg', p_ref);
  if r is null or r ? 'error' then return r; end if;
  nid := (r->>'id')::bigint;
  update lm_desk_msgs set att = a where id = nid;
  insert into lm_desk_files(id, mime, data) values (nid, mm, raw);
  return r;
end $$;

-- The file of one message, for the two of them only. p_id null: the page asks whether this update is in the base.
create or replace function public.lm_desk_file(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m text;
begin
  select member into m from lm_desk_msgs where id = p_id;
  if m is null or _lm_desk_of(m) is distinct from m then return null; end if;
  return (select jsonb_build_object('mime', mime, 'b64', translate(encode(data, 'base64'), E'\n', '')) from lm_desk_files where id = p_id);
end $$;

revoke all on function public.lm_desk_file_send(text, jsonb, text, text, jsonb), public.lm_desk_file(bigint) from public, anon;
grant execute on function public.lm_desk_file_send(text, jsonb, text, text, jsonb), public.lm_desk_file(bigint) to authenticated;

notify pgrst, 'reload schema';
select 'desk-files ready' as status;
