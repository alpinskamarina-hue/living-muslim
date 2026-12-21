// Helper (not an API function): the model's note on posts of people waiting for the owner (06.12.2026, supabase/user-posts.sql).
// «Штаб» → «Решить» shows the note under each post: one short line in Russian on what may be doubtful.
// The model never decides: only the owner presses «Опубликовать» / «Только его кругам» / «Убрать».
import { askTool } from './_tool.js';
import { HAIKU } from './_route.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const SYSTEM = `You help the owner of Living Muslim, an app for Muslims, check posts that people want to show to everyone in the app.
For each post write ONE short note in Russian (up to 20 words) for the owner. Mark what may be a problem:
advertising or selling, links or contacts, rudeness or insults, a fatwa or a ruling on a disputed question, politics or arguments between groups,
private data of other people, a photo of a woman shown to brothers, something not about the life of a Muslim, spam.
If nothing is doubtful, start the note with «Чисто:» and say in a few words what the post is about.
You never decide: the owner decides.`;

const TOOL = {
  name: 'notes',
  description: 'Notes for the owner, one per post.',
  input_schema: { type: 'object', properties: { notes: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, note: { type: 'string' } }, required: ['id', 'note'] } } }, required: ['notes'] },
};

export async function upostOwner(res, b, token, client) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    const list = ((await rpc('lm_admin_uposts', {}, token)) || []).filter((x) => x.status === 'review' && !x.ai).slice(0, 12);
    if (!list.length) return res.status(200).json({ n: 0 });
    const text = list.map((x) => `#${x.id}${x.photo ? ' (с фото' + (x.who === 'sisters' ? ', автор сестра' : '') + ')' : ''}:\n${String(x.body || '').slice(0, 1000)}`).join('\n\n---\n\n');
    const r = await askTool(client, { model: HAIKU, max_tokens: 1200, system: SYSTEM, tools: [TOOL], messages: [{ role: 'user', content: `Posts:\n\n${text}` }] }, 'notes');
    const use = r.content.find((x) => x.type === 'tool_use' && x.name === 'notes');
    const notes = use?.input?.notes || [];
    let n = 0;
    for (const x of notes) {
      if (!list.some((p) => p.id === x.id) || !x.note) continue;
      if (await rpc('lm_admin_upost_note', { p_id: x.id, p_note: String(x.note).slice(0, 300) }, token).catch(() => false)) n++;
    }
    return res.status(200).json({ n });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e).slice(0, 200) });
  }
}
