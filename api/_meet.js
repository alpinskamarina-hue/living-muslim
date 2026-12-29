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
  { model: 'elevenlabs/eleven-v4-turbo', khadija: 'EXAVITQu4vr4xnSDxMaL', maryam: 'cgSgspJ2msm6clMCkdW9', yusuf: 'JBFqnCBsd6RMkjVDRZzb' },
  { model: 'elevenlabs/eleven-flash-v2.5', khadija: 'EXAVITQu4vr4xnSDxMaL', maryam: 'cgSgspJ2msm6clMCkdW9', yusuf: 'JBFqnCBsd6RMkjVDRZzb' },
  { model: 'google/gemini-3.8-flash-tts', khadija: 'Kore', maryam: 'Leda', yusuf: 'Charon', instructions: HOW },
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

// «Отзывается на имя» (27.12.2026, Ильгиз: «только когда по имени мы её называли, только тогда она голосом начнёт разговаривать»).
// The phone finds a short piece of speech by itself (src/ears.ts) and asks only one thing: was the name in it. What was said is
// neither returned nor logged nor kept.
const NAME_DAY = 4000, MAX_NAME = 200_000; // four seconds of 16-bit sound at 24 kHz
// No names here on purpose: with a name in the hint the model «hears» it in noise.
const NAME_HINT = 'Обычный разговор на русском языке.';
const NAMED_HINT = { owner: 'Хадиджа, ты здесь?', member: 'Марьям, ты здесь?' };
const NAMES = { owner: /(^|[^а-яёa-z])([а-яё]?[аоя]д[иеы]дж|х[аоя]д[иеы]?д?ж|х[ао]т[иеы]д?ж|х[ао]д[иеы][чшз]|(kh|h)ad[iey]+d?j)/i, member: /(^|[^а-яёa-z])(мар[ьъ]?[яа]м|мар[иь][яа]м|мерь?[яе]м|mar[iy]+a+m)/i };
// «Марьям!» alone is often written down as «Мария.» (measured 27.12.2026); inside a phrase that is another person.
const ALONE = /^[\s.,!?…«»"]*(мария|мариа|maria)[\s.,!?…«»"]*$/i;
export const named = (text, who) => Boolean(NAMES[who]?.test(text)) || (who === 'member' && ALONE.test(text));

// What the name turns into when it is said fast or from afar: «Эй, ходи же!», «Ходить же».
const LIKE = { owner: /(^|[^а-яё])(?!сх)[а-яё]{0,2}[аоя]д[иеы](ть|т)?[\s,]*[джчш]/i, member: /(^|[^а-яё])[а-яё]?[аея]р[ьъ]?[иеяюй]?[аяе]?[мн]?/i };
/** Two ears at once: one knows nothing of the name, the other expects it. The second alone «hears» the name in noise, so it is
 *  believed only where the first heard something like it. Measured 27.12.2026 on synthetic voices, clean, with noise and from afar:
 *  90 calls of 96 for «Хадиджа» (one ear alone: 50 of 72), 1 false one in 144 other phrases; «Марьям» 38 of 48, none false. */
export const heard = (free, primed, who) => named(free, who) || (Boolean(LIKE[who]?.test(free)) && named(primed, who));
export async function called(audio, who) {
  const [free, primed] = await Promise.all([toText(audio, 'audio/wav', NAME_HINT), toText(audio, 'audio/wav', NAMED_HINT[who]).catch(() => '')]);
  return heard(free, primed, who);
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

  if (b.act === 'name') {
    const audio = Buffer.from(typeof b.audio === 'string' ? b.audio : '', 'base64');
    if (audio.length < 8000 || audio.length > MAX_NAME || audio.toString('latin1', 0, 4) !== 'RIFF') return res.status(400).json({ error: 'audio' });
    if (!(await take('meet_name', user.id, NAME_DAY))) return res.status(429).json({ error: 'limit' });
    try {
      const hit = await called(audio, who);
      console.log(`[name] ${who} ${hit ? 'yes' : 'no'}`); // never what was said
      return res.status(200).json({ hit });
    } catch (e) { console.error('[name] no ear', String(e?.message || e).slice(0, 160)); return res.status(502).json({ error: 'busy' }); }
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

/** «Экран встречи» (public/meet-new.js): what Юсуф and Марьям say aloud to a new person. The same words are on the screen there.
 *  Only these lines can be asked for, without an account, and the CDN keeps each one for a month, so strangers cost nothing. */
export const CLIPS = {
  'hi-m-ru': 'Ва-алейкуму с-салям, брат! Я Юсуф, рад, что ты здесь. Я помогу тебе с намазом, Кораном и добрыми привычками. Давай начнём с одного маленького шага.',
  'hi-f-ru': 'Ва-алейкуму с-салям, сестра! Я Марьям, рада, что ты здесь. Я помогу тебе с намазом, Кораном и добрыми привычками. Давай начнём с одного маленького шага.',
  'near-ru': 'Что тебе сейчас ближе?',
  'done-ru': 'Готово! Сохраним, чтобы это не потерялось? Это десять секунд.',
  // 28.12.2026: the nick, after signing in, without an account, and when it is taken
  'nick-m-ru': 'Аккаунт сохранён, брат! Последний шаг: выберем тебе ник. По нему друзья найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.',
  'nick-f-ru': 'Аккаунт сохранён, сестра! Последний шаг: выберем тебе ник. По нему подруги найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.',
  'nonick-m-ru': 'Хорошо, брат, аккаунт можно сохранить потом. Последний шаг: выберем тебе ник. По нему друзья найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.',
  'nonick-f-ru': 'Хорошо, сестра, аккаунт можно сохранить потом. Последний шаг: выберем тебе ник. По нему подруги найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.',
  'took-m-ru': 'МашаАллах, ник твой! Отправь его другу, и он сразу найдёт тебя в Круге.',
  'took-f-ru': 'МашаАллах, ник твой! Отправь его подруге, и она сразу найдёт тебя в Круге.',
  'hi-m-en': 'Wa alaykum assalam, brother! I am Yusuf, glad you are here. I will help you with prayer, Quran and good habits. Let us start with one small step.',
  'hi-f-en': 'Wa alaykum assalam, sister! I am Maryam, glad you are here. I will help you with prayer, Quran and good habits. Let us start with one small step.',
  'near-en': 'What is closest to you now?',
  'nick-m-en': 'Your account is saved, brother! The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.',
  'nick-f-en': 'Your account is saved, sister! The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.',
  'nonick-m-en': 'All right, brother, the account can be saved later. The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.',
  'nonick-f-en': 'All right, sister, the account can be saved later. The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.',
  'took-m-en': 'MashaAllah, the nick is yours! Send it to a friend and he will find you in the Circle at once.',
  'took-f-en': 'MashaAllah, the nick is yours! Send it to a friend and she will find you in the Circle at once.',
  'done-en': 'Ready! Shall we save it so it is not lost? It takes ten seconds.',
};

/** GET /api/transcribe?clip=hi-f-ru → the sound itself. Nothing but «clip» in the address, or every address would be a new one for the CDN. */
export async function clip(req, res) {
  const id = String(req.query.clip), [, kind, me, l] = id.match(/^(hi|near|done|nick|nonick|took)-(m|f)-(ru|en)$/) || [];
  const text = kind && (CLIPS[id] || CLIPS[`${kind}-${l}`]);
  if (!text || Object.keys(req.query).length !== 1) return res.status(404).json({ error: 'clip' });
  for (const v of VOICES) {
    try {
      const a = await speakWith(v, me === 'm' ? 'yusuf' : 'maryam', text);
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000');
      res.setHeader('Content-Type', a.mime);
      return res.status(200).send(a.bytes);
    } catch (e) { console.log(`[meet] clip ${id} ${v.model} failed: ${String(e?.message || e).slice(0, 200)}`); }
  }
  return res.status(502).json({ error: 'busy' });
}
