// Helper (not an API function): Мухтасиб reads a post «Все в Living Muslim» right after it is sent (10.12.2026,
// supabase/upost-auto.sql). Clean → for everyone at once; doubtful → stays «На проверке», the note goes to the owner
// («Штаб» → «Решить»). Called by the app after sending (api/ask.js op 'upost_auto') and by the minute round
// (api/push-tick.js) for anything the app could not hand over. Paused Мухтасиб → posts wait for the owner as before.
import { askTool } from './_tool.js';
import { SONNET } from './_route.js';
import { imageBlock } from './_muhtasibBase.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const SYSTEM = `You are Мухтасиб, the moderator of Living Muslim, an app for Muslims (habits, prayer, circles of friends).
A person wants to show a post to everyone in the app's Feed. Decide fast and fairly.
Answer "ok" (show to everyone now) for ordinary posts: greetings, good news, dua, reminders, a photo of nature, food, a mosque, a trip,
thanks, inviting people to the app, personal stories, questions to the community. Never invent problems.
Answer "owner" (the owner looks first) only when there is a real doubt:
advertising or selling, contacts (phone, messenger, @name, links), rudeness or insults, a fatwa or a ruling on a disputed question,
politics or arguments between groups or madhabs, private data of other people, collecting money, something indecent,
a photo of a woman (by a sister: only for sisters is fine; in any case not for brothers), a photo of a child's face, spam, not about the life of a Muslim at all.`;

const TOOL = {
  name: 'verdict',
  description: 'Your decision on the post.',
  input_schema: { type: 'object', required: ['verdict', 'note'], properties: {
    verdict: { type: 'string', enum: ['ok', 'owner'] },
    note: { type: 'string', description: 'Russian, up to 20 words, for the owner: what the post is about, or what is doubtful' } } },
};

function rules(list) {
  const on = (list || []).filter((r) => r && r.on !== false && r.t).map((r) => `- ${clip(r.t, 300)}`);
  return on.length ? `\n\nThe owner's own rules (his earlier decisions); follow them:\n${on.join('\n')}` : '';
}

/** Reads the waiting posts (one by id, or the oldest few). Returns a short log line. */
export async function upostAuto(secret, client, id = null) {
  if (!secret) return 'no secret';
  const d = await rpc('lm_upost_auto_due', { p_secret: secret, p_id: id }).catch(() => null);
  if (!d) return 'no sql';
  if (d.off) return 'paused';
  const posts = d.posts || [];
  if (!posts.length) return 'none';
  if (!client) return `wait ${posts.length}`;
  const out = [];
  await Promise.all(posts.map(async (p) => {
    try {
      const img = p.pic ? imageBlock(p.pic) : null;
      const who = p.who === 'sisters' ? ' The author is a sister; the post goes to sisters only.' : p.g === 'f' ? ' The author is a sister.' : p.g === 'm' ? ' The author is a brother.' : '';
      const content = [
        ...(img ? [img] : []),
        { type: 'text', text: `The post${img ? ' (with the photo above)' : ''}.${who}\n\n«${clip(p.body, 1000) || '(no text)'}»` },
      ];
      const r = await askTool(client, { task: 'muhtasib.upost', model: SONNET, max_tokens: 400, system: SYSTEM + rules(d.rules), tools: [TOOL], messages: [{ role: 'user', content }] }, 'verdict');
      const v = r.content.find((x) => x.type === 'tool_use' && x.name === 'verdict')?.input;
      if (!v?.verdict) throw new Error('no verdict');
      const act = v.verdict === 'ok' ? 'ok' : 'owner';
      await rpc('lm_upost_auto_set', { p_secret: secret, p_id: p.id, p_act: act, p_note: clip(v.note, 200) });
      out.push(`${p.id} ${act}`);
    } catch (e) {
      await rpc('lm_upost_auto_set', { p_secret: secret, p_id: p.id, p_act: 'fail', p_note: '' }).catch(() => null);
      out.push(`${p.id} error ${String(e?.message || e).slice(0, 60)}`);
    }
  }));
  return out.join(', ');
}
