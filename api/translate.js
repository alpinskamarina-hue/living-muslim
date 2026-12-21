// «Перевести» in circle and personal chats. The phone sends { uid, token, code, to, items: [{ id, text }] } for
// messages it already shows; Supabase checks that the person is in that chat (lm_chat_ai_ctx), and a small model
// translates. Nothing is stored here: the phone keeps the answers.
// Ayahs are never machine-translated: the model only names surah and ayah, and the phone shows the checked
// translation. Hadith and du'a in Arabic come back as "sacred" with no text.
import { aiClient } from './_aicost.js';
import { HAIKU, logUsage } from './_route.js';
import { take } from './_rl.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const LANGS = { ru: 'Russian', en: 'English' };
// «Ответ на их языке»: the languages my own message may go out in.
const OUT = { ru: 'Russian', en: 'English', tr: 'Turkish', ar: 'Arabic', de: 'German', fr: 'French', bs: 'Bosnian', uz: 'Uzbek', kk: 'Kazakh', ur: 'Urdu', id: 'Indonesian', nl: 'Dutch' };
const OUT_SCHEMA = {
  type: 'object',
  properties: { text: { type: 'string', description: 'the message translated, ready to send' } },
  required: ['text'],
  additionalProperties: false,
};
const outSystem = (from, to) => `You translate a short chat message that a Muslim wrote in ${OUT[from] || 'their language'} into ${OUT[to]}, so that a friend from another country can read it in a habits app. The text is sent in the writer's name, so:
- Write it the way a native speaker would write in a friendly chat: natural, short, the same tone, the same emoji, the same names of people and places. Do not add, explain, greet or soften anything.
- Keep common Islamic phrases the way Muslims who speak ${OUT[to]} write them (InshaAllah, MashaAllah, Alhamdulillah, SubhanAllah, BarakAllahu feek, JazakAllahu khayran, Amin, Assalamu alaikum, Allahu Akbar, in that language's usual spelling).
- If the message contains a verse of the Quran, a hadith or a du'a in Arabic, keep that Arabic exactly as written.
- If it is already in ${OUT[to]}, return it unchanged.
- Return only the translation in "text".`;

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          lang: { type: 'string', description: 'ISO 639-1 code of the language the message is written in, e.g. tr, ar, en, ru, de, bs, uz' },
          kind: {
            type: 'string',
            enum: ['text', 'quran', 'sacred', 'same'],
            description: 'text: an ordinary message, translated. quran: the message is (almost) only a Quran verse quoted word for word. sacred: the message is (almost) only a hadith or a du\'a/dhikr in Arabic. same: already in the target language, nothing to translate.',
          },
          text: { type: 'string', description: 'the translation for kind text; empty for quran, sacred and same' },
          s: { type: 'integer', description: 'surah 1..114 for kind quran, else 0' },
          a: { type: 'integer', description: 'ayah number for kind quran (the first one if several), else 0' },
        },
        required: ['id', 'lang', 'kind', 'text', 's', 'a'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

const system = (to) => `You translate short chat messages between Muslims in a habits app (circles of family and friends from different countries). Translate each message into ${LANGS[to]}.
Rules:
- Translate faithfully and naturally, like a friend would write it. Keep the tone, emoji, names of people and places. Do not add, explain or soften anything.
- Keep common Islamic phrases as Muslims say them in ${LANGS[to]}, not translated: ${to === 'ru' ? 'ИншаАллах, МашаАллах, Альхамдулиллях, СубханАллах, БаракАллаху фик, Джазак Аллаху хайран, Амин, Ассаляму алейкум, Аллаху Акбар; also «Аллах», «Пророк ﷺ», «намаз», «джума», «дуа», «умра»' : 'InshaAllah, MashaAllah, Alhamdulillah, SubhanAllah, BarakAllahu feek, JazakAllahu khayran, Ameen, Assalamu alaikum, Allahu Akbar; also Allah, the Prophet ﷺ, salah, Jumu\'ah, du\'a, umrah'}.
- If a message is (almost) only a verse of the Quran quoted word for word, do NOT translate it: kind "quran" with its surah and ayah, only when you are sure; if unsure, kind "sacred".
- If a message is (almost) only a hadith or a du'a/dhikr in Arabic, do NOT translate it: kind "sacred".
- If a message mixes ordinary words with a short Arabic phrase, translate the ordinary words and keep the Arabic phrase as written.
- If a message is already in ${LANGS[to]}, kind "same".
- Return one item per message, with the same id.`;

async function member(uid, token, code, secret) {
  try {
    const ctx = await rpc('lm_chat_ai_ctx', { p_secret: secret, p_uid: uid, p_token: token, p_code: code });
    return ctx?.ok ? '' : 'auth';
  } catch { return 'nosql'; }
}

/** { mode: 'out', uid, token, code, from, to, text } → { text }: my message in their language before it is sent. */
async function out(b, res, secret) {
  const uid = str(b.uid, 40), token = str(b.token, 200), code = str(b.code, 40);
  const text = str(b.text, 2000).trim();
  const to = OUT[b.to] ? b.to : '';
  const from = OUT[b.from] ? b.from : 'ru';
  if (!uid || !token || !code || !text || !to) return res.status(400).json({ error: 'empty' });
  const bad = await member(uid, token, code, secret);
  if (bad) return res.status(bad === 'auth' ? 403 : 503).json({ error: bad });
  if (!(await take('translate', uid))) return res.status(429).json({ error: 'limit' });
  try {
    const client = aiClient('translate');
    const r = await client.messages.create({
      model: HAIKU,
      max_tokens: 3000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUT_SCHEMA } },
      system: outSystem(from, to),
      messages: [{ role: 'user', content: `<msg>\n${text}\n</msg>` }],
    });
    logUsage('translate-out', HAIKU, r.usage);
    if (r.stop_reason === 'refusal') return res.status(502).json({ error: 'busy' });
    let o;
    try { o = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join('')); } catch { o = null; }
    const t = str(o?.text, 4000).trim();
    if (!t) return res.status(502).json({ error: 'busy' });
    return res.status(200).json({ text: t });
  } catch (e) {
    const status = e?.status || 500;
    console.error('translate out failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'busy' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const secret = process.env.PUSH_SECRET;
  if (!secret || !process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'nokey' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  if (b.mode === 'out') return out(b, res, secret);
  const uid = str(b.uid, 40), token = str(b.token, 200), code = str(b.code, 40);
  const to = b.to === 'en' ? 'en' : 'ru';
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12)
    .map((x) => ({ id: Number(x?.id), text: str(x?.text, 2000).trim() }))
    .filter((x) => Number.isFinite(x.id) && x.id > 0 && x.text);
  if (!uid || !token || !code || !items.length) return res.status(400).json({ error: 'empty' });
  const bad = await member(uid, token, code, secret);
  if (bad) return res.status(bad === 'auth' ? 403 : 503).json({ error: bad });
  if (!(await take('translate', uid))) return res.status(429).json({ error: 'limit' });

  try {
    const client = aiClient('translate');
    const r = await client.messages.create({
      model: HAIKU,
      max_tokens: 4000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: system(to),
      messages: [{ role: 'user', content: items.map((x) => `<msg id="${x.id}">\n${x.text}\n</msg>`).join('\n') }],
    });
    logUsage('translate', HAIKU, r.usage);
    if (r.stop_reason === 'refusal') return res.status(200).json({ items: [] });
    let out;
    try { out = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join('')); } catch { out = null; }
    if (!out) return res.status(502).json({ error: 'busy' });
    const ids = new Set(items.map((x) => x.id));
    const list = (out.items || []).filter((x) => ids.has(x.id)).map((x) => {
      const kind = ['text', 'quran', 'sacred', 'same'].includes(x.kind) ? x.kind : 'text';
      const q = kind === 'quran' && x.s >= 1 && x.s <= 114 && x.a >= 1 && x.a <= 286;
      return {
        id: x.id, lang: str(x.lang, 5).toLowerCase(),
        kind: kind === 'quran' && !q ? 'sacred' : kind,
        text: kind === 'text' ? str(x.text, 4000).trim() : '',
        ...(q ? { s: x.s, a: x.a } : {}),
      };
    });
    return res.status(200).json({ items: list });
  } catch (e) {
    const status = e?.status || 500;
    console.error('translate failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'busy' });
  }
}
