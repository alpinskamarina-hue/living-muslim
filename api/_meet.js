// «Встреча голосом» (27.12.2026, Ильгиз: «пускай Хадиджа просто скажет салам алейкум и со мной голосом общается, когда я
// захожу в приложение»). Only for him (Хадиджа) and the person of the team with the «Соцсети и Никах» right (Карина, Марьям).
// The talk itself is the usual assistant (api/ask.js); here are only the ears and the voice, both through Vercel AI Gateway.
// Called from api/ask.js with op: 'meet'. Nothing is stored: neither the recording nor the text. Not a Vercel function (the «_»).
import { generateSpeech } from 'ai';
import { toText } from './_stt.js';
import { whoCan } from './_who_can.js';
import { take } from './_rl.js';

export const MAX_SAY = 900;
const HEAR_DAY = 300, SAY_DAY = 600;
const MAX_AUDIO = 3_000_000; // about a minute and a half of speech, with a big margin
const HINT = 'Разговор с помощницей в приложении для мусульман. Ас-саляму алейкум, намаз, Фаджр, Зухр, Аср, Магриб, Иша, дуа, зикр, ин шаа Аллах, альхамдулиллях, Хадиджа, Марьям, Living Muslim.';
const HOW = 'Тёплая, спокойная мусульманка говорит с близким человеком. Живо, дружелюбно, не как диктор, в обычном темпе.';

/** Models in order: when the first one fails, the next one speaks. Measured 27.12.2026 on a line of 95 letters: v4 Turbo 1.7 s,
 *  Flash 0.6 s (both $0.00004 a letter, about half a cent an answer), Gemini 3.4 s. All said «Хадиджа» and «Ас-саляму алейкум» right. */
export const VOICES = [
  { model: 'elevenlabs/eleven-v4-turbo', khadija: 'EXAVITQu4vr4xnSDxMaL', maryam: 'cgSgspJ2msm6clMCkdW9' },
  { model: 'elevenlabs/eleven-flash-v2.5', khadija: 'EXAVITQu4vr4xnSDxMaL', maryam: 'cgSgspJ2msm6clMCkdW9' },
  { model: 'google/gemini-3.8-flash-tts', khadija: 'Kore', maryam: 'Leda', instructions: HOW },
];

const wavOf = (pcm, rate) => {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};

/** One line of speech → { mime, bytes }. A model that answers with bare sound (PCM) gets a WAV header, so the phone can play it. */
export async function speakWith(v, who, text) {
  const args = { model: v.model, text, voice: v[who], ...(v.instructions ? { instructions: v.instructions } : {}), maxRetries: 0, abortSignal: AbortSignal.timeout(20000) };
  let r;
  try { r = await generateSpeech({ ...args, outputFormat: 'mp3' }); } catch (e) {
    if (!/format|unsupported|invalid/i.test(String(e?.message))) throw e;
    r = await generateSpeech(args);
  }
  const raw = Buffer.from(r.audio.uint8Array);
  if (!raw.length) throw new Error('voice: empty');
  const mt = String(r.audio.mediaType || '');
  if (raw.toString('latin1', 0, 4) === 'RIFF') return { mime: 'audio/wav', bytes: raw };
  if (/l16|pcm|raw/i.test(mt)) return { mime: 'audio/wav', bytes: wavOf(raw, Number((mt.match(/rate=(\d+)/) || [])[1]) || 24000) };
  return { mime: mt.startsWith('audio/') ? mt : 'audio/mpeg', bytes: raw };
}

export async function meet(res, b, token, user) {
  const who = await whoCan('safir', token);
  if (b.act === 'me') return res.status(200).json({ who });
  if (!who) return res.status(403).json({ error: 'closed' });

  if (b.act === 'hear') {
    const mime = typeof b.mime === 'string' && /^audio\/[a-z0-9.+-]+/i.test(b.mime) ? b.mime.slice(0, 60) : '';
    const audio = Buffer.from(typeof b.audio === 'string' ? b.audio : '', 'base64');
    if (!mime || !audio.length || audio.length > MAX_AUDIO) return res.status(400).json({ error: 'audio' });
    if (!(await take('meet_hear', user.id, HEAR_DAY))) return res.status(429).json({ error: 'limit' });
    try { return res.status(200).json({ text: await toText(audio, mime, HINT) }); } catch { return res.status(502).json({ error: 'busy' }); }
  }

  if (b.act === 'say') {
    const text = (typeof b.text === 'string' ? b.text : '').replace(/\s+/g, ' ').trim().slice(0, MAX_SAY);
    if (!text) return res.status(400).json({ error: 'empty' });
    if (!(await take('meet_say', user.id, SAY_DAY))) return res.status(429).json({ error: 'limit' });
    for (const v of VOICES) {
      const t0 = Date.now();
      try {
        const a = await speakWith(v, who === 'owner' ? 'khadija' : 'maryam', text);
        console.log(`[meet] say ${v.model} ${text.length} chars ${a.bytes.length} bytes ${Date.now() - t0} ms`);
        return res.status(200).json({ mime: a.mime, audio: a.bytes.toString('base64') });
      } catch (e) { console.log(`[meet] ${v.model} failed: ${String(e?.message || e).slice(0, 200)}`); }
    }
    return res.status(502).json({ error: 'busy' });
  }
  return res.status(400).json({ error: 'act' });
}
