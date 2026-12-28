// Хабар → Рашид → сам (08.12.2026, макет /mnt/project-files/khabar-rashid/mockup.png утверждён Ильгизом).
// At the trust level «После Рашида» (khabar_cfg.cfg.trust.lvl = 'rashid') every news draft first goes to Рашид: he looks
// at it as the SEO/GEO man (a title people search, an answer AI search can quote, sources, English). He approves it
// (and may fix the title, the English or «что значит» himself, never the facts) or sends it back with notes. Хабар then
// fixes it by the notes and gives it again. After 2 returns the draft waits for Ильгиз. Approved drafts go out by
// themselves 10 minutes later (api/_trust.js goesAt). The verdict lives in the draft's meta.rv:
//   { st: 'ok' | 'back' | 'fixed' | 'owner' | 'err', at, checks: [{ok, t}], notes: [], changed: [{f, from, to}], n, tries, key }
// Writes go through lm_khabar_rv (supabase/khabar-rashid.sql). Runs every 5 minutes from khabarCron, 07:00–23:00.
import { SONNET, logUsage } from './_route.js';
import { askTool } from './_tool.js';
import { aiClient } from './_aicost.js';
import { VOICE } from './_khabar.js';
import { sentRv, whyOwner } from './_trust.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const clip = (s, n) => String(s || '').trim().slice(0, n);
const split = (s) => { const t = String(s || ''); const i = t.indexOf('\n'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };
export const RV_MAX_BACK = 2; // returns before the draft goes to the owner
export const RV_DELAY = 10 * 60000; // approved → out 10 minutes later
const MAX_TRIES = 3; // failed checks before the draft goes to the owner

const RASHID = `You are «Рашид» (Rashid), the SEO and GEO (AI-search) specialist of Living Muslim (living-muslim.app), an app and news feed for Russian- and English-speaking Muslims. Хабар, the news editor, gives you each news item before it goes out by itself; the owner Ильгиз trusts your check instead of his own. You check that the item will be found in Google/Yandex and quoted by AI search (ChatGPT, Perplexity, Google AI answers), and that it is safe to publish without the owner.
Check:
1. Title (Russian, 35–80 characters): specific, with the key entity people search (place, people, number, event), not vague («беда продолжается», «важная новость»), no clickbait, no emoji, not the source's headline copied.
2. The first sentence answers who / what / where / when: an AI answer can quote it alone.
3. «Что это значит» (mean): one useful line for a Muslim reader. Empty is a minus but not a reason to return if the rest is strong.
4. English: present, natural, the same facts.
5. Sources: at least one link; a single non-official source with strong claims (numbers, deaths, bans) is a reason to return.
6. Nothing a careful editor would not publish without the owner: rulings/fatwas, sides in politics, graphic details, asking for money.
Verdict «ok» when it is good enough to go out now. You may fix small things yourself in «fix» (title, title_en, mean, mean_en): wording only, never new facts, names or numbers that are not in the item. Verdict «back» when the text itself must be rewritten (the first sentence, missing key facts that are in the sources, a weak or vague angle) or the sources are not enough: then «notes» says exactly what Хабар must change, in short Russian lines.
Write «checks» as 3–5 short Russian lines, each what you checked and how it is (e.g. «заголовок 58 знаков, ключ «беженцы рохинджа»»).`;

const RV_TOOL = {
  name: 'review_news',
  description: 'Your verdict on the news item.',
  input_schema: {
    type: 'object',
    properties: {
      verdict: { type: 'string', enum: ['ok', 'back'] },
      checks: { type: 'array', items: { type: 'object', properties: { ok: { type: 'boolean' }, t: { type: 'string' } }, required: ['ok', 't'] } },
      notes: { type: 'array', items: { type: 'string' }, description: 'verdict back: what Хабар must change, short Russian lines; else empty' },
      key: { type: 'string', description: 'the main search phrase of the item, in Russian' },
      fix: {
        type: 'object', description: 'verdict ok: only the fields you improved; leave out what is fine',
        properties: { title: { type: 'string' }, title_en: { type: 'string' }, mean: { type: 'string' }, mean_en: { type: 'string' } },
      },
    },
    required: ['verdict', 'checks', 'notes', 'key'],
  },
};

const FIX_TOOL = {
  name: 'save_news',
  description: 'Save the fixed news item.',
  input_schema: {
    type: 'object',
    properties: { title: { type: 'string' }, text: { type: 'string' }, title_en: { type: 'string' }, text_en: { type: 'string' }, mean: { type: 'string' }, mean_en: { type: 'string' } },
    required: ['title', 'text', 'title_en', 'text_en', 'mean', 'mean_en'],
  },
};

const itemOf = (d) => {
  const [t, x] = split(d.body); const [te, xe] = split(d.en);
  return { title: t, text: x, title_en: te, text_en: xe, mean: d.mean || '', mean_en: d.mean_en || '', tag: d.tag, official: Boolean(d.official), sources: d.srcs || [] };
};

/** Рашид checks one draft. Returns the meta.rv patch (and the text fixes). */
export async function rashidReview(client, d) {
  const prev = d.meta?.rv || {};
  const again = prev.st === 'fixed' ? `\nThis is the item after Хабар fixed it by your notes: ${JSON.stringify(prev.notes || [])}. Check whether he did.` : '';
  const r = await askTool(client, {
    task: 'khabar.rv', model: SONNET, max_tokens: 1500, system: RASHID, tools: [RV_TOOL],
    messages: [{ role: 'user', content: `News item from Хабар:${again}\n${JSON.stringify(itemOf(d))}` }],
  }, 'review_news');
  logUsage('khabar-rv', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u) throw new Error('model');
  const checks = (Array.isArray(u.checks) ? u.checks : []).slice(0, 6).map((c) => ({ ok: Boolean(c?.ok), t: clip(c?.t, 140) })).filter((c) => c.t);
  const at = new Date().toISOString();
  if (u.verdict !== 'ok') {
    const n = (prev.n || 0) + 1;
    const notes = (Array.isArray(u.notes) ? u.notes : []).map((s) => clip(s, 200)).filter(Boolean).slice(0, 5);
    return { rv: { ...(prev.sent ? { sent: true } : {}), st: n >= RV_MAX_BACK ? 'owner' : 'back', at, checks, notes: notes.length ? notes : ['перепиши слабые места'], n, key: clip(u.key, 80), hist: [...(prev.hist || []), { st: 'back', at }].slice(-6) }, patch: {} };
  }
  // small fixes of his own: wording only
  const item = itemOf(d);
  const f = u.fix && typeof u.fix === 'object' ? u.fix : {};
  const changed = [];
  const patch = {};
  const nt = clip(f.title, 90), nte = clip(f.title_en, 90), nm = clip(f.mean, 300), nme = clip(f.mean_en, 300);
  if (nt && nt !== item.title && nt.length >= 15) { changed.push({ f: 'заголовок', from: item.title, to: nt }); patch.body = `${nt}\n${item.text}`.trim(); }
  if (nte && nte !== item.title_en && nte.length >= 15) { changed.push({ f: 'EN', from: item.title_en, to: nte }); patch.en = `${nte}\n${item.text_en}`.trim(); }
  if (nm && nm !== item.mean) { changed.push({ f: 'что значит', from: item.mean, to: nm }); patch.mean = nm; }
  if (nme && nme !== item.mean_en) patch.mean_en = nme;
  return { rv: { ...(prev.sent ? { sent: true } : {}), st: 'ok', at, checks, notes: [], changed: changed.slice(0, 4), n: prev.n || 0, key: clip(u.key, 80), hist: [...(prev.hist || []), { st: 'ok', at }].slice(-6) }, patch };
}

/** Хабар fixes a returned draft by Рашид's notes. */
export async function khabarFix(client, d) {
  const rv = d.meta?.rv || {};
  const r = await askTool(client, {
    task: 'khabar.edit', model: SONNET, max_tokens: 2000, system: VOICE, tools: [FIX_TOOL],
    messages: [{ role: 'user', content: `Рашид (SEO/GEO) sent this news item back. His notes:\n${(rv.notes || []).map((s) => `- ${s}`).join('\n')}
Fix the item by his notes, in both languages the same way. Facts only from the item and its sources as given: never add facts, numbers, names or quotes that are not there. Keep the small markdown (line breaks, «- » lists, **bold**). If a note asks for a fact you do not have, write around it honestly.

Item now:
${JSON.stringify(itemOf(d))}` }],
  }, 'save_news');
  logUsage('khabar-fix', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u) throw new Error('model');
  const patch = {
    body: `${clip(u.title, 90)}\n${clip(u.text, 1500)}`.trim(), en: `${clip(u.title_en, 90)}\n${clip(u.text_en, 1500)}`.trim(),
    mean: clip(u.mean, 300), mean_en: clip(u.mean_en, 300),
  };
  return { patch, rv: { ...rv, st: 'fixed', at: new Date().toISOString(), hist: [...(rv.hist || []), { st: 'fixed', at: new Date().toISOString() }].slice(-6) } };
}

/** What the round does with a draft now: 'review' (Рашид), 'fix' (Хабар), '' (nothing). */
export function rvNext(d, trust) {
  if (d.kind !== 'news' || (!sentRv(d) && whyOwner(d, trust))) return '';
  if ((trust?.stop_ids || []).includes(d.id)) return '';
  const st = d.meta?.rv?.st;
  if (!st || st === 'fixed') return 'review';
  if (st === 'err' && (d.meta.rv.tries || 0) < MAX_TRIES) return 'review';
  if (st === 'back') return 'fix';
  return '';
}

/** Every 5 minutes (khabarCron, before trustCron): Рашид checks up to 2 drafts, Хабар fixes 1. */
export async function rvTick(secret, khClient, rsClient = process.env.ANTHROPIC_API_KEY ? aiClient('rashid') : null) {
  const d = await rpc('lm_khabar_trust_data', { p_secret: secret }).catch(() => null);
  if (!d) return 'rv: no sql';
  const cfg = d.cfg || {};
  const tr = cfg.trust || {};
  if (!cfg.hired || cfg.off) return 'rv: off';
  // not «После Рашида»: only the news the owner sent to Рашид himself (09.12)
  const drafts = (d.drafts || []).filter((x) => tr.lvl === 'rashid' || sentRv(x));
  if (!drafts.length) return tr.lvl === 'rashid' ? 'rv: none' : 'rv: off';
  if (!rsClient || !khClient) return 'rv: no ai';
  const toReview = drafts.filter((x) => rvNext(x, tr) === 'review').slice(0, 2);
  const toFix = drafts.filter((x) => rvNext(x, tr) === 'fix').slice(0, 1);
  if (!toReview.length && !toFix.length) return 'rv: none';
  // supabase/khabar-rashid.sql must be there, else every verdict would be paid for and lost
  if (!(await rpc('lm_khabar_rv', { p_secret: secret, p_id: 0, p_patch: {} }).then(() => true).catch(() => false))) return 'rv: no sql';
  const save = (x, patch, rv) => rpc('lm_khabar_rv', { p_secret: secret, p_id: x.id, p_patch: { ...patch, meta: { rv } } });
  const out = await Promise.all([
    ...toReview.map(async (x) => {
      try { const { rv, patch } = await rashidReview(rsClient, x); const s = await save(x, patch, rv); return s ? rv.st : 'gone'; } catch (e) {
        const prev = x.meta?.rv || {};
        const tries = (prev.st === 'err' ? prev.tries || 0 : 0) + 1;
        await save(x, {}, { ...prev, st: tries >= MAX_TRIES ? 'owner' : 'err', tries, err: clip(e?.message || e, 160), at: new Date().toISOString(), notes: tries >= MAX_TRIES ? ['Рашид не смог проверить новость'] : prev.notes || [] }).catch(() => {});
        return 'err';
      }
    }),
    ...toFix.map(async (x) => {
      try { const { rv, patch } = await khabarFix(khClient, x); await save(x, patch, rv); return 'fixed'; } catch { return 'fix err'; }
    }),
  ]);
  return `rv: ${out.join(',')}`;
}
