// «Расшифровать» under a voice message in a circle chat. The phone sends { uid, token, id }; Supabase checks that the
// person is in that circle and hands over the audio (supabase/chat-transcribe.sql), Vercel AI Gateway turns it into
// text, and the text is saved once into the message, so the whole circle sees it and nobody pays for it twice.
// Mode "sum": { uid, token, code, items: [{ name, text }] } → a short demo-day summary (startup circle).
// Mode "study": { uid, token, code, title, text } → 3 main points and review cards of a lesson (study circle notes).
import { toText } from './_stt.js';
import { aiClient } from './_aicost.js';
import { HAIKU, SONNET, logUsage } from './_route.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const SUM_SYSTEM = `You summarize the weekly «demo day» of a small startup team of Muslims. Each member recorded one minute by voice: what they did, where they are stuck, what they need. You get the transcripts. Write in the language of the transcripts (Russian or English), warm and short, no fatwas, no invented facts.
Format, plain text, no markdown headings:
one line per person: «Имя: сделал … · застрял … · нужно …» (skip a part they did not mention);
then «Команде:» and 1 to 3 short practical suggestions (who can help whom, what to decide this week).`;

const STUDY_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    points: { type: 'array', items: { type: 'string' }, description: 'Exactly 3 main points of the lesson, each one short sentence.' },
    cards: {
      type: 'array', description: 'Up to 8 review cards from the lesson: a word, term, example or short question on the front, a short answer on the back.',
      items: { type: 'object', additionalProperties: false, properties: { a: { type: 'string' }, t: { type: 'string' } }, required: ['a', 't'] },
    },
  },
  required: ['points', 'cards'],
};
const STUDY_SYSTEM = `You help a Muslim study circle (Quran, tajweed, Arabic, books) turn the text of one lesson into notes.
Write exactly 3 main points in the language of the lesson text (Russian or English), each one plain sentence, and up to 8 review cards (front a: a term, Arabic word or short question, max 60 characters; back t: the short answer, max 60 characters).
Use only what the lesson text says. Never add hadith, verses, rulings or sources that are not in the text, and never correct the teacher. If the text is too short or not a lesson, return fewer points and no cards.`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET' && req.query?.check === '1') {
    // health check: one second of silence through the gateway proves that the key/OIDC and credits work
    const n = 16000, wav = Buffer.alloc(44 + n * 2);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
    try { await toText(wav, 'audio/wav'); return res.status(200).json({ ok: true }); } catch (e) { return res.status(200).json({ ok: false, error: String(e?.message || e).slice(0, 300) }); }
  }
  if (req.method === 'GET' && req.query?.bench && process.env.VERCEL_ENV === 'preview') { // TEMP
    const { speakWith } = await import('./_meet.js');
    const txt = 'Ас-саляму алейкум! Это Хадиджа. Я тебя слушаю. Сегодня ты уже отметил два намаза, до Асра час.';
    const L = [['google/gemini-3.8-flash-tts','Kore'],['google/gemini-3.8-flash-lite-tts','Kore'],['openai/tts-1','nova'],['elevenlabs/eleven-flash-v2.5','EXAVITQu4vr4xnSDxMaL'],['elevenlabs/eleven-v4-turbo','EXAVITQu4vr4xnSDxMaL'],['elevenlabs/eleven-v3-conversational','EXAVITQu4vr4xnSDxMaL']];
    const out = await Promise.all(L.map(async ([model, v]) => { const t0 = Date.now(); try { const a = await speakWith({ model, k: v }, 'k', txt); const ms = Date.now() - t0; const t1 = Date.now(); const heard = await toText(a.bytes, a.mime).catch((e) => String(e.message)); return { model, ms, bytes: a.bytes.length, mime: a.mime, heard, sttMs: Date.now() - t1 }; } catch (e) { return { model, ms: Date.now() - t0, err: String(e?.message || e).slice(0, 200) }; } }));
    return res.status(200).json(out);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const secret = process.env.PUSH_SECRET;
  if (!secret) return res.status(503).json({ error: 'nokey' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const uid = str(b.uid, 40), token = str(b.token, 200);
  if (!uid || !token) return res.status(400).json({ error: 'empty' });

  if (b.mode === 'sum') {
    // the summary only sees transcripts the phone already has from messages the person can read
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 12).map((x) => ({ name: str(x?.name, 40), text: str(x?.text, 3000) })).filter((x) => x.text && x.text !== '…');
    if (!items.length) return res.status(400).json({ error: 'empty' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'nokey' });
    const code = str(b.code, 40);
    try { const ctx = await rpc('lm_chat_ai_ctx', { p_secret: secret, p_uid: uid, p_token: token, p_code: code }); if (!ctx?.ok) return res.status(403).json({ error: 'auth' }); } catch { return res.status(503).json({ error: 'nosql' }); }
    try {
      const client = aiClient('transcribe');
      const r = await client.messages.create({ model: HAIKU, max_tokens: 900, system: SUM_SYSTEM, messages: [{ role: 'user', content: items.map((x) => `${x.name}: ${x.text}`).join('\n\n') }] });
      logUsage('demo-day', HAIKU, r.usage);
      const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
      return res.status(200).json({ text });
    } catch { return res.status(502).json({ error: 'busy' }); }
  }

  if (b.mode === 'study') {
    const text = str(b.text, 15000).trim();
    if (text.length < 80) return res.status(400).json({ error: 'empty' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'nokey' });
    const code = str(b.code, 40);
    try { const ctx = await rpc('lm_chat_ai_ctx', { p_secret: secret, p_uid: uid, p_token: token, p_code: code }); if (!ctx?.ok) return res.status(403).json({ error: 'auth' }); } catch { return res.status(503).json({ error: 'nosql' }); }
    try {
      const client = aiClient('transcribe');
      const model = text.length > 3000 ? SONNET : HAIKU;
      const r = await client.messages.create({ model, max_tokens: 1500, output_config: { effort: 'low', format: { type: 'json_schema', schema: STUDY_SCHEMA } }, system: STUDY_SYSTEM, messages: [{ role: 'user', content: `Lesson: ${str(b.title, 120)}\n\n${text}` }] });
      logUsage('study-notes', model, r.usage);
      if (r.stop_reason === 'refusal') return res.status(200).json({ points: [], cards: [] });
      const out = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join(''));
      const points = (Array.isArray(out.points) ? out.points : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 3);
      const cards = (Array.isArray(out.cards) ? out.cards : []).map((c) => ({ a: str(c?.a, 80), t: str(c?.t, 80) })).filter((c) => c.a && c.t).slice(0, 8);
      return res.status(200).json({ points, cards });
    } catch (e) { console.error('study notes', e?.status, e?.message); return res.status(502).json({ error: 'busy' }); }
  }

  const id = Number(b.id);
  if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'empty' });
  let ctx;
  try { ctx = await rpc('lm_chat_tr_get', { p_secret: secret, p_uid: uid, p_token: token, p_id: id }); } catch { return res.status(503).json({ error: 'nosql' }); }
  if (!ctx) return res.status(503).json({ error: 'nosql' });
  if (ctx.error) return res.status(ctx.error === 'limit' ? 429 : 403).json({ error: ctx.error });
  if (typeof ctx.text === 'string') return res.status(200).json({ text: ctx.text });
  if (!ctx.b64) return res.status(404).json({ error: 'gone' });

  let text;
  try { text = await toText(Buffer.from(ctx.b64, 'base64'), ctx.mime); } catch (e) {
    // the gateway is not switched on for the team yet (no card on file): say so instead of «try again»
    const off = /credit card|authentication|api key|unauthor/i.test(String(e?.message || e));
    return res.status(off ? 503 : 502).json({ error: off ? 'nokey' : 'busy' });
  }
  let msg = null;
  try { msg = await rpc('lm_chat_tr_save', { p_secret: secret, p_id: id, p_text: text }); } catch { /* the text still goes back */ }
  return res.status(200).json({ text: msg?.body ?? (text || '…'), msg });
}
