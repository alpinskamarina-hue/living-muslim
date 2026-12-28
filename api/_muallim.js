// «Муаллим · учитель» (13.12.2026, mockups /mnt/project-files/courses-paid and /mnt/project-files/courses-muallim
// approved by Ильгиз: «Да, давай, утверждаю»). Not a Vercel function (the «_»).
//
// He makes our own short courses with video, by himself:
//   1. The owner orders a course in one line (topic, for whom, faith or skill, lessons, languages, voice) and may add
//      sources: materials of «Обучение» (books he uploaded), books of Кутуби (PDF / TXT), expert videos from YouTube
//      (their captions), his own text. Муаллим retells the sources in his own words and names them («по книге …»).
//   2. Claude writes the plan, then every lesson: a narration cut into scenes, the text of the lesson, «Главное», the
//      task of the day and 3 questions. English is translated lesson by lesson.
//   3. The video of every lesson: the voice of the narrator (Google Gemini TTS through Vercel AI Gateway), a picture for
//      each scene (Seedream), one live scene (Veo 3.1 Lite), captions and our style, assembled by ffmpeg in parts.
//   4. The video goes to Vercel Blob, and to the YouTube channel of Living Muslim («по ссылке») when Сафир connected it.
//   5. The course goes into «Курсы» hidden (lm_courses kind 'lm') and to «Решить»: only the owner publishes.
//      A course about faith is published only after «Проверено» (the owner or an imam).
// The work runs in small steps: api/push-tick.js calls itself with ?muallim=1 every minute (one step = up to ~100 s,
// a lock in muallim_cfg.st). Data: supabase/muallim.sql. Owner: api/ask.js op 'muallim'.
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { put } from '@vercel/blob';
import { experimental_startVideo as startVideo, experimental_getVideoStatus as getVideoStatus, generateImage, generateSpeech } from 'ai';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { amsterdam, RULES, ytUploadVideo } from './_safir.js';
import { ffmpegBin, run, probe, FONT_DIR } from './_safir_mix.js';
import { guardBudget } from './_budget.js';
import { demandScan, courseTitles, isoWeek, dmOf } from './_muallim_demand.js';
import { ytBatchStep, ytbOf, channelsOf } from './_muallim_yt.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const ROOM = '/app/?go=muallim';
export const SONNET = 'claude-sonnet-5-5';

// ---------- models and prices (AI Gateway catalog 13.12.2026) ----------
export const TTS = 'google/gemini-3.8-flash-tts';
/** Gemini voices: a calm man (Charon) and a calm woman (Kore). */
export const VOICES = { m: 'Charon', f: 'Kore' };
export const IMG = 'bytedance/seedream-5.5';
export const CLIP = 'google/veo-3.1-lite-generate-001';
/** $: a picture, a second of live video, a second of voice (≈ 32 audio tokens a second × $0.000009). */
export const COST = { img: 0.02, clipS: 0.03, clipDur: 8, ttsS: 0.0003, claudeLesson: 0.12, claudePlan: 0.05, claudeTr: 0.06 };
/** What a course of n lessons costs, roughly (the order screen shows it). */
export function estCourse(n, langs = ['ru'], scenes = 10, minutes = 6) {
  const L = Math.max(1, (langs || []).length);
  const lesson = COST.claudeLesson + scenes * COST.img + COST.clipDur * COST.clipS + L * minutes * 60 * COST.ttsS + (L - 1) * COST.claudeTr;
  return +(COST.claudePlan * L + n * lesson).toFixed(2);
}
export const DEF_CFG = { hired: false, off: false, limit_course: 10, limit_week: 40, ideas: 'mon', yt: true };
export const cfgOf = (c) => ({ ...DEF_CFG, ...(c || {}) });

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const data = (secret) => rpc('lm_muallim_data', { p_secret: secret });
const srv = (secret, a) => rpc('lm_muallim_srv', { p_secret: secret, p_new: a.add || null, p_upd: a.upd || null, p_cfg: a.cfg || null, p_st: a.st || null });
const upd = (secret, id, patch) => srv(secret, { upd: [{ id, patch }] });
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** The address push-tick calls itself with (?muallim=1&k=…), so a long step does not hold the minute of the others. */
export const tickKey = (secret) => createHash('sha256').update(`muallim:${secret}`).digest('hex').slice(0, 32);

function gwAuth(oidc) {
  if (oidc) process.env.VERCEL_OIDC_TOKEN = String(oidc);
  if (!process.env.VERCEL_OIDC_TOKEN && !process.env.AI_GATEWAY_API_KEY) throw new Error('gateway: no token');
}
async function keep(name, bytes, type) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('blob: no token');
  const b = await put(`muallim/${name}`, bytes, { access: 'public', contentType: type, addRandomSuffix: true });
  return b.url;
}
async function fileOf(url, ms = 60000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`file ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

// ---------- sources ----------
/** YouTube id of a link (watch, youtu.be, shorts, embed, live). */
export function ytId(u) {
  const s = String(u || '').trim();
  const m = s.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : '';
}
/** The captions of a YouTube video as plain text (json3 of the caption track), its title and author. */
export async function ytCaptions(id, langs = ['ru', 'en']) {
  const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=ru`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Accept-Language': 'ru,en;q=0.8', Cookie: 'CONSENT=YES+cb; SOCS=CAI' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`youtube ${r.status}`);
  const html = await r.text();
  const title = (html.match(/<meta name="title" content="([^"]*)"/) || [])[1] || '';
  const author = (html.match(/"ownerChannelName":"([^"]*)"/) || [])[1] || '';
  const m = html.match(/"captionTracks":(\[.*?\])/);
  if (!m) return { title, author, text: '', why: 'нет субтитров' };
  let tracks;
  try { tracks = JSON.parse(m[1]); } catch { return { title, author, text: '', why: 'субтитры не читаются' }; }
  const pick = langs.map((l) => tracks.find((t) => t.languageCode === l && t.kind !== 'asr') || tracks.find((t) => t.languageCode === l)).find(Boolean) || tracks[0];
  if (!pick?.baseUrl) return { title, author, text: '', why: 'нет субтитров' };
  const c = await fetch(`${pick.baseUrl.replace(/\\u0026/g, '&')}&fmt=json3`, { signal: AbortSignal.timeout(20000) });
  const j = await c.json().catch(() => null);
  const text = (j?.events || []).map((e) => (e.segs || []).map((s) => s.utf8 || '').join('')).join(' ').replace(/\s+/g, ' ').trim();
  return { title, author, text, why: text ? '' : 'пустые субтитры' };
}
/** The text of a PDF (pdfjs-dist, no rendering). */
async function pdfText(buf, maxChars) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.js');
  const lib = pdfjs.default || pdfjs;
  const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  let out = '';
  for (let p = 1; p <= doc.numPages && out.length < maxChars; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    out += `\n[стр. ${p}] ${tc.items.map((x) => x.str).join(' ')}`;
  }
  return out.slice(0, maxChars);
}
const MAX_SRC = 90000;
/** All the sources of a job as one text (kept in Blob once) and what was read or not. */
export async function readSources(secret, job) {
  const src = job.src || {};
  const parts = [];
  const notes = [];
  const left = () => MAX_SRC - parts.reduce((a, p) => a + p.length, 0);
  if ((src.docs || []).length) {
    const docs = await rpc('lm_muallim_doc_text', { p_secret: secret, p_ids: src.docs.slice(0, 6), p_max: 30000 }).catch(() => []);
    for (const d of docs || []) {
      if (!d.body) { notes.push({ t: d.title, ok: false, why: 'пусто' }); continue; }
      parts.push(`<source kind="book" title="${clip(d.title, 120)}">\n${String(d.body).slice(0, Math.max(0, left()))}\n</source>`);
      notes.push({ t: d.title, ok: true, kind: 'book' });
    }
  }
  if ((src.books || []).length) {
    const all = (await rpc('lm_muallim_sources', { p_secret: secret }).catch(() => null))?.books || [];
    for (const id of src.books.slice(0, 4)) {
      const b = all.find((x) => Number(x.id) === Number(id));
      if (!b) continue;
      const name = [b.title, b.author].filter(Boolean).join(' — ');
      try {
        if (left() < 2000) break;
        const buf = await fileOf(b.url, 90000);
        const text = b.kind === 'pdf' ? await pdfText(buf, Math.min(30000, left())) : b.kind === 'txt' ? buf.toString('utf8').slice(0, Math.min(30000, left())) : '';
        if (!text.trim()) { notes.push({ t: name, ok: false, why: b.kind === 'epub' ? 'EPUB пока не читаю, добавь книгу в «Обучение»' : 'текст не достался' }); continue; }
        parts.push(`<source kind="book" title="${clip(name, 160)}">\n${text}\n</source>`);
        notes.push({ t: name, ok: true, kind: 'book' });
      } catch (e) { notes.push({ t: name, ok: false, why: clip(e?.message, 80) }); }
    }
  }
  for (const u of (src.yt || []).slice(0, 5)) {
    const id = ytId(u);
    if (!id) continue;
    try {
      if (left() < 2000) break;
      const c = await ytCaptions(id);
      const name = [c.title, c.author].filter(Boolean).join(' — ') || u;
      if (!c.text) { notes.push({ t: name, ok: false, why: c.why || 'нет текста', url: `https://youtu.be/${id}` }); continue; }
      parts.push(`<source kind="video" title="${clip(c.title, 160)}" author="${clip(c.author, 80)}" url="https://youtu.be/${id}">\n${c.text.slice(0, Math.min(25000, left()))}\n</source>`);
      notes.push({ t: name, ok: true, kind: 'video', url: `https://youtu.be/${id}` });
    } catch (e) { notes.push({ t: u, ok: false, why: `YouTube не отдал: ${clip(e?.message, 60)}`, url: u }); }
  }
  if (clip(src.text, 10)) { parts.push(`<source kind="owner" title="Заметки Ильгиза">\n${String(src.text).slice(0, Math.min(20000, left()))}\n</source>`); notes.push({ t: 'Твой текст', ok: true, kind: 'text' }); }
  const text = parts.join('\n\n');
  const url = text ? await keep(`src-${job.id}.txt`, Buffer.from(text, 'utf8'), 'text/plain; charset=utf-8') : '';
  return { url, chars: text.length, notes };
}

// ---------- writing ----------
const CATS = ['faith', 'biz', 'mind', 'body', 'food', 'family', 'lang'];
const SYS = (job) => `You are «Муаллим» (Muallim), the teacher of Living Muslim (living-muslim.app), a free app for Russian- and English-speaking Muslims. You write our own short video courses: ${job.n} lessons of 5–7 minutes each. The owner, Ильгиз, approves every course before people see it.
Voice: a kind, clear teacher and a brother; simple words, short sentences, examples from everyday life of a Muslim (work, family, the mosque, the shop), one idea per lesson, a practical step at the end. Russian, addressing the learner as «ты».
${job.kind === 'faith' ? `This is a course about faith (free). Be very careful: only what is agreed upon by the scholars of Ahl as-Sunna; no fatwas on disputed matters, no madhhab disputes, no politics; a hadith only if you are sure of it, short, with its source (Бухари, Муслим …), and preferably one that is in the sources; an ayah only by its reference (сура:аят) and meaning, never invented. Arabic terms in Russian transliteration (намаз, вуду, сунна); never write Arabic script. If something needs a scholar, say «спроси имама».`
    : `This is a course of a life skill (business, money, self-development, health, family). It costs €1, so it must be really useful and interesting: concrete steps, numbers, mistakes to avoid, real-life examples. Everything halal: no riba, no gambling, no deceit; when Islam has a rule about the topic (riba, gharar, contracts, intention), say it simply.`}
Sources: when the owner gave sources (books, videos, his notes), build the course on them: retell the ideas in your own words, never copy long passages (at most one short sentence as a quote, marked as a quote), name the source in the lesson («по книге …», «как объясняет …»). Do not invent facts, numbers, studies or quotes that are not in the sources or not common knowledge.
${RULES}`;

const PLAN_TOOL = {
  name: 'save_plan',
  description: 'Save the plan of the course.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Russian, up to 60 characters, attractive and clear' },
      sub: { type: 'string', description: 'Russian, one line: what the learner gets' },
      cat: { type: 'string', enum: CATS },
      outcomes: { type: 'array', items: { type: 'string' }, description: '3–5 lines «после курса ты сможешь…» (without these words), Russian' },
      lessons: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, goal: { type: 'string', description: 'one line: the one idea of this lesson' } }, required: ['title', 'goal'] } },
      src: { type: 'array', items: { type: 'object', properties: { t: { type: 'string' }, by: { type: 'string' }, url: { type: 'string' } }, required: ['t'] }, description: 'the sources the course is built on (books, videos), [] if none' },
      next: { type: 'array', items: { type: 'string' }, description: '2 topics for the next courses' },
    },
    required: ['title', 'sub', 'cat', 'outcomes', 'lessons', 'src'],
  },
};
const LESSON_TOOL = {
  name: 'save_lesson',
  description: 'Save one lesson.',
  input_schema: {
    type: 'object',
    properties: {
      scenes: {
        type: 'array', description: '8–12 scenes; together the narration is 650–900 words (5–7 minutes)',
        items: {
          type: 'object',
          properties: {
            say: { type: 'string', description: 'what the narrator says in this scene: 40–90 words of natural spoken Russian' },
            cap: { type: 'string', description: 'the caption on the screen: the main thought of the scene, up to 60 characters' },
            pic: { type: 'string', description: 'English prompt of a calm 16:9 picture for this scene, under the rules, no text' },
            live: { type: 'boolean', description: 'true for exactly one scene of the lesson that is best as a short live video (8 s)' },
          },
          required: ['say', 'cap', 'pic'],
        },
      },
      text: { type: 'array', items: { type: 'string' }, description: '3–6 paragraphs: the lesson as a text to read (not the same words as the narration)' },
      sum: { type: 'array', items: { type: 'string' }, description: 'exactly 3 short lines «Главное»' },
      act: { type: 'string', description: 'one small task for today, doable in 10–20 minutes' },
      quiz: {
        type: 'array', description: 'exactly 3 questions',
        items: { type: 'object', properties: { q: { type: 'string' }, opts: { type: 'array', items: { type: 'string' }, description: '3 options' }, a: { type: 'integer', description: 'index of the right option' }, why: { type: 'string', description: 'one line why' } }, required: ['q', 'opts', 'a', 'why'] },
      },
      src_note: { type: 'string', description: 'which source this lesson is built on, short, e.g. «по книге …»; empty if none' },
    },
    required: ['scenes', 'text', 'sum', 'act', 'quiz'],
  },
};
const TR_TOOL = {
  name: 'save_translation',
  description: 'Save the English version.',
  input_schema: { type: 'object', properties: { json: { type: 'string', description: 'the same JSON object, every Russian text translated into natural English; the same keys, the same number of items; pic prompts unchanged' } }, required: ['json'] },
};
const FIX_TOOL = {
  name: 'save_scene',
  description: 'Save the fixed scene.',
  input_schema: { type: 'object', properties: { say: { type: 'string' }, cap: { type: 'string' }, pic: { type: 'string' }, en_say: { type: 'string', description: 'English narration (only if the course has English)' }, en_cap: { type: 'string' }, new_pic: { type: 'boolean', description: 'true if the picture must be drawn again' } }, required: ['say', 'cap', 'pic', 'new_pic'] },
};
const toolIn = (r, name) => r.content.find((x) => x.type === 'tool_use' && x.name === name)?.input || null;

async function srcText(job) {
  const u = job.media?.src?.url;
  if (!u) return '';
  return (await fileOf(u).catch(() => Buffer.from(''))).toString('utf8');
}
const srcBlock = (t) => (t ? `<sources>\n${t}\n</sources>\n\n` : 'There are no sources: write from common, reliable knowledge.\n\n');

async function writePlan(client, job, sources) {
  const r = await askTool(client, {
    model: SONNET, task: 'muallim.plan', max_tokens: 3000, system: SYS(job), tools: [PLAN_TOOL],
    messages: [{ role: 'user', content: `${srcBlock(sources)}The order of Ильгиз: a course «${job.topic}»${job.who ? ` for: ${job.who}` : ''}. ${job.kind === 'faith' ? 'About faith, free.' : 'A skill, €1.'} Exactly ${job.n} lessons, each 5–7 minutes. Write the plan.` }],
  }, 'save_plan');
  const p = toolIn(r, 'save_plan');
  if (!p?.lessons?.length) throw new Error('план не получился');
  return { ...p, cat: job.kind === 'faith' ? 'faith' : CATS.includes(p.cat) && p.cat !== 'faith' ? p.cat : 'mind', lessons: p.lessons.slice(0, job.n).map((l) => ({ title: clip(l.title, 90), goal: clip(l.goal, 200) })) };
}
export function cleanLesson(x) {
  const sc = (x.scenes || []).map((s) => ({ say: clip(s.say, 900), cap: clip(s.cap, 70), pic: clip(s.pic, 700), ...(s.live ? { live: true } : {}) })).filter((s) => s.say).slice(0, 14);
  if (sc.length && !sc.some((s) => s.live)) sc[Math.min(1, sc.length - 1)].live = true;
  let seen = false;
  for (const s of sc) { if (s.live && seen) delete s.live; if (s.live) seen = true; }
  return {
    scenes: sc,
    text: (x.text || []).map((t) => clip(t, 1500)).filter(Boolean).slice(0, 8),
    sum: (x.sum || []).map((t) => clip(t, 160)).filter(Boolean).slice(0, 3),
    act: clip(x.act, 300),
    quiz: (x.quiz || []).filter((q) => q?.q && Array.isArray(q.opts) && q.opts.length >= 2).slice(0, 3).map((q) => ({ q: clip(q.q, 300), opts: q.opts.slice(0, 4).map((o) => clip(o, 160)), a: Math.min(Math.max(Number(q.a) || 0, 0), Math.min(q.opts.length, 4) - 1), why: clip(q.why, 300) })),
    src_note: clip(x.src_note, 200),
  };
}
async function writeLesson(client, job, plan, i, sources) {
  const L = plan.lessons[i];
  const r = await askTool(client, {
    model: SONNET, task: 'muallim.lesson', max_tokens: 9000, system: SYS(job), tools: [LESSON_TOOL],
    messages: [{ role: 'user', content: `${srcBlock(sources)}The course «${plan.title}» (${plan.sub}). The lessons: ${plan.lessons.map((l, k) => `${k + 1}. ${l.title} — ${l.goal}`).join('; ')}.\nWrite lesson ${i + 1}: «${L.title}» — ${L.goal}.${i === 0 ? ' It is the first lesson (free for everybody): it must hook the learner.' : ''}${i === plan.lessons.length - 1 ? ' It is the last lesson: sum up the course and give the next step.' : ''}` }],
  }, 'save_lesson');
  const x = toolIn(r, 'save_lesson');
  if (!x?.scenes?.length) throw new Error(`урок ${i + 1} не получился`);
  const out = cleanLesson(x);
  if (out.scenes.length < 4) throw new Error(`урок ${i + 1}: мало сцен`);
  return { ...L, ...out };
}
async function translate(client, job, obj, task = 'muallim.tr') {
  const r = await askTool(client, {
    model: SONNET, task, max_tokens: 9000, system: `You translate a lesson of Living Muslim from Russian into natural, warm English for Muslims (keep Islamic terms in common English transliteration: salah, wudu, sunnah; ﷺ after the Prophet's name). Keep the JSON shape exactly.`, tools: [TR_TOOL],
    messages: [{ role: 'user', content: JSON.stringify(obj) }],
  }, 'save_translation');
  const j = toolIn(r, 'save_translation');
  try { return JSON.parse(j?.json || ''); } catch { throw new Error('перевод не получился'); }
}

// ---------- media ----------
const kS = (l, s) => `${l}-${s}`;
async function drawPic(prompt, name) {
  const r = await generateImage({ model: IMG, prompt: `${clip(prompt, 900)}\nWide 16:9, soft natural light, warm calm colours, the main subject in the centre, no text, no letters.\n${RULES}`, aspectRatio: '16:9', maxRetries: 1, abortSignal: AbortSignal.timeout(90000) });
  const img = r.images?.[0] || r.image;
  if (!img) throw new Error('image: none');
  let bytes = Buffer.from(img.uint8Array);
  try { const sharp = (await import('sharp')).default; bytes = await sharp(bytes).resize({ width: 1600, height: 900, fit: 'cover' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer(); } catch { /* keep */ }
  return keep(`${name}.jpg`, bytes, 'image/jpeg');
}
/** Raw audio from the gateway → an mp3 file and its length (Gemini answers with PCM 24 kHz; wav and mp3 are taken as they are). */
async function speak(bin, text, lang, voice, dir, name) {
  const args = { model: TTS, text, voice: VOICES[voice] || VOICES.m, language: lang, outputFormat: 'mp3', instructions: lang === 'en' ? 'A calm, warm teacher. Clear, unhurried, friendly.' : 'Спокойный, тёплый учитель. Чётко, неторопливо, дружелюбно.', maxRetries: 1, abortSignal: AbortSignal.timeout(90000) };
  let r;
  // a model that does not take mp3 (or the language) answers in its own format: ffmpeg below makes mp3 of anything
  try { r = await generateSpeech(args); } catch (e) {
    if (!/format|language|unsupported|invalid/i.test(String(e?.message))) throw e;
    const { outputFormat, language, ...a2 } = args;
    r = await generateSpeech({ ...a2, abortSignal: AbortSignal.timeout(90000) });
  }
  const a = r.audio;
  const raw = Buffer.from(a.uint8Array || a.base64 ? (a.uint8Array || Buffer.from(a.base64, 'base64')) : []);
  if (!raw.length) throw new Error('voice: empty');
  const mt = String(a.mediaType || a.format || '');
  const inp = path.join(dir, `${name}.in`);
  const out = path.join(dir, `${name}.mp3`);
  await writeFile(inp, raw);
  const pcm = /l16|pcm|raw/i.test(mt);
  const rate = Number((mt.match(/rate=(\d+)/) || [])[1]) || 24000;
  // a short pause at the end of every scene, so the scenes do not run into each other
  await run(bin, ['-hide_banner', '-y', ...(pcm ? ['-f', 's16le', '-ar', String(rate), '-ac', '1'] : []), '-i', inp, '-af', 'apad=pad_dur=0.45,aformat=sample_rates=44100:channel_layouts=stereo', '-c:a', 'libmp3lame', '-b:a', '128k', out], 60000);
  const { dur } = await probe(bin, out);
  return { bytes: await readFile(out), dur };
}
async function startClip(prompt) {
  const args = { model: CLIP, prompt: `${prompt}\nCalm, slow camera movement.\n${RULES}`, aspectRatio: '16:9', duration: COST.clipDur, generateAudio: false, maxRetries: 1, resolution: '1280x720' };
  let s;
  try { s = await startVideo(args); } catch (e) {
    if (!/resolution|aspect|duration|invalid|unsupported/i.test(String(e?.message))) throw e;
    const { resolution, ...a2 } = args;
    s = await startVideo(a2);
  }
  return { op: s.operation, at: new Date().toISOString() };
}

// ---------- the video of a lesson ----------
const W = 1280, H = 720;
const assEsc = (t) => String(t || '').replace(/[{}\\]/g, '').trim();
const ts = (s) => { const x = Math.max(0, s); const h = Math.floor(x / 3600); const m = Math.floor((x % 3600) / 60); return `${h}:${String(m).padStart(2, '0')}:${(x % 60).toFixed(2).padStart(5, '0')}`; };
/** The captions of one scene: the main thought low on the screen, the course name small on top. */
export function sceneAss(cap, top, dur) {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: C,Manrope ExtraBold,38,&H00FFFFFF,&H00FFFFFF,&H003A1E10,&HB4142A1E,0,0,0,0,100,100,0,0,3,14,0,2,90,90,58,1
Style: T,Manrope ExtraBold,22,&H005CB4E0,&H005CB4E0,&H00000000,&H78142A1E,0,0,0,0,100,100,1,0,3,8,0,7,34,34,28,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${top ? `Dialogue: 0,${ts(0)},${ts(dur)},T,,0,0,0,,${assEsc(top)}\n` : ''}${cap ? `Dialogue: 0,${ts(Math.min(0.6, dur / 4))},${ts(Math.max(0.5, dur - 0.3))},C,,0,0,0,,{\\fad(300,300)}${assEsc(cap)}` : ''}
`;
}
/** One scene → a short mp4: a slow zoom of the picture (or the live clip in a loop), the voice, the captions. */
export async function renderScene(bin, dir, { img, clipUrl, aud, dur, cap, top, k }) {
  const vin = path.join(dir, `v${k}`);
  const ain = path.join(dir, `a${k}.mp3`);
  const sub = path.join(dir, `s${k}.ass`);
  const out = path.join(dir, `p${k}.mp4`);
  await writeFile(ain, await fileOf(aud));
  await writeFile(sub, sceneAss(cap, top, dur));
  const fr = 24;
  const n = Math.ceil(dur * fr) + 2;
  let input;
  let vf;
  if (clipUrl) {
    await writeFile(vin, await fileOf(clipUrl));
    input = ['-stream_loop', '-1', '-i', vin];
    vf = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${fr},setsar=1,ass=${sub}:fontsdir=${FONT_DIR},format=yuv420p[v]`;
  } else {
    await writeFile(vin, await fileOf(img));
    input = ['-loop', '1', '-framerate', String(fr), '-i', vin];
    // the zoom goes in or out by turns, so the pictures do not all move the same way
    const zin = k % 2 === 0;
    const z = zin ? `min(1+0.0009*on,1.14)` : `max(1.14-0.0009*on,1)`;
    vf = `[0:v]scale=1600:900:force_original_aspect_ratio=increase,crop=1600:900,zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${W}x${H}:fps=${fr},setsar=1,ass=${sub}:fontsdir=${FONT_DIR},format=yuv420p[v]`;
  }
  await run(bin, ['-hide_banner', '-y', ...input, '-i', ain, '-filter_complex', vf, '-map', '[v]', '-map', '1:a', '-t', dur.toFixed(2),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-r', String(fr), '-g', String(fr * 4), '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out], 170000);
  return out;
}
export async function concat(bin, dir, files, name) {
  const list = path.join(dir, `${name}.txt`);
  await writeFile(list, files.map((f) => `file '${f}'`).join('\n'));
  const out = path.join(dir, `${name}.mp4`);
  await run(bin, ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out], 120000);
  return out;
}

// ---------- what to do next ----------
const PART = 4; // scenes in one part of the video (one step)
/** The next unit of work of a job, in order. Pure: the tests use it. */
export function nextUnit(job) {
  const c = job.course || {};
  const m = job.media || {};
  const langs = job.langs?.length ? job.langs : ['ru'];
  if ((job.redo || []).length) return { u: 'redo' };
  if (!m.src) return { u: 'src' };
  if (!c.ru?.lessons?.length) return { u: 'plan' };
  const ru = c.ru;
  for (let i = 0; i < ru.lessons.length; i++) if (!ru.lessons[i].scenes?.length) return { u: 'lesson', i };
  if (langs.includes('en')) {
    if (!c.en?.title) return { u: 'plan_en' };
    for (let i = 0; i < ru.lessons.length; i++) if (!c.en.lessons?.[i]?.scenes?.length) return { u: 'lesson_en', i };
  }
  for (let i = 0; i < ru.lessons.length; i++) {
    const sc = ru.lessons[i].scenes;
    const miss = sc.map((_, s) => s).filter((s) => !m.img?.[kS(i, s)] && !(sc[s].live && m.clip?.[i]?.url));
    if (miss.length) return { u: 'pics', i, s: miss };
  }
  for (let i = 0; i < ru.lessons.length; i++) {
    const cl = m.clip?.[i];
    if (!cl) return { u: 'clip_start', i };
  }
  for (const lg of langs) {
    for (let i = 0; i < ru.lessons.length; i++) {
      const sc = (lg === 'en' ? c.en : ru).lessons[i].scenes;
      const miss = sc.map((_, s) => s).filter((s) => !m.aud?.[`${lg}:${kS(i, s)}`]);
      if (miss.length) return { u: 'voice', lg, i, s: miss };
    }
  }
  // the live clips: wait for them (or go without, after an error / 40 minutes)
  for (let i = 0; i < ru.lessons.length; i++) { const cl = m.clip[i]; if (cl.op && !cl.url && !cl.err) return { u: 'clip_poll' }; }
  for (const lg of langs) {
    for (let i = 0; i < ru.lessons.length; i++) {
      if (m.vid?.[`${lg}:${i}`]?.url) continue;
      const n = ru.lessons[i].scenes.length;
      const parts = Math.ceil(n / PART);
      for (let p = 0; p < parts; p++) if (!m.part?.[`${lg}:${i}:${p}`]) return { u: 'part', lg, i, p };
      return { u: 'join', lg, i };
    }
  }
  if (job.yt_on) {
    for (const lg of langs) for (let i = 0; i < ru.lessons.length; i++) { const v = m.vid[`${lg}:${i}`]; if (!v.yt && !v.yt_err) return { u: 'yt', lg, i }; }
  }
  if (!m.saved) return { u: 'save' };
  return null;
}
/** How far the job is, 0..100, and the line «what I do now». */
export function progOf(job, u) {
  const n = job.course?.ru?.lessons?.length || job.n || 1;
  const L = (job.langs || ['ru']).length;
  const m = job.media || {};
  const done = (o) => Object.keys(o || {}).length;
  const scenes = (job.course?.ru?.lessons || []).reduce((a, l) => a + (l.scenes?.length || 0), 0) || n * 10;
  const w = [
    [m.src ? 1 : 0, 1], [job.course?.ru?.title ? 1 : 0, 1], [(job.course?.ru?.lessons || []).filter((l) => l.scenes?.length).length, n * 2],
    [L > 1 ? (job.course?.en?.lessons || []).filter((l) => l?.scenes?.length).length : 0, L > 1 ? n : 0],
    [done(m.img) + Object.values(m.clip || {}).filter((c) => c.url).length, scenes], [done(m.aud), scenes * L], [done(m.part), Math.ceil(scenes / PART) * L * 1.5], [done(m.vid), n * L],
    [m.saved ? 1 : 0, 1],
  ];
  const a = w.reduce((s, [x]) => s + x, 0), b = w.reduce((s, [, y]) => s + y, 0);
  const pct = Math.min(99, Math.round((a / Math.max(b, 1)) * 100));
  const STEP = {
    redo: 'Переделываю сцену по твоей просьбе', src: 'Читаю источники', plan: 'Пишу план курса', lesson: `Пишу урок ${(u?.i ?? 0) + 1} из ${n}`,
    plan_en: 'Перевожу на английский', lesson_en: `Перевожу урок ${(u?.i ?? 0) + 1} на английский`, pics: `Рисую картинки урока ${(u?.i ?? 0) + 1}`,
    clip_start: 'Заказываю живые сцены', voice: `Голос диктора, урок ${(u?.i ?? 0) + 1}${u?.lg === 'en' ? ' (EN)' : ''}`, clip_poll: 'Жду живые сцены',
    part: `Собираю видео урока ${(u?.i ?? 0) + 1}${u?.lg === 'en' ? ' (EN)' : ''}`, join: `Собираю видео урока ${(u?.i ?? 0) + 1}${u?.lg === 'en' ? ' (EN)' : ''}`,
    yt: 'Загружаю на канал Living Muslim', save: 'Ставлю курс в приложение (скрытым)',
  };
  return { prog: pct, step: u ? STEP[u.u] || '' : 'Готово' };
}

/** A course row of lm_courses for one language (kind 'lm'). */
export function courseRow(job, lg) {
  const c = lg === 'en' ? job.course.en : job.course.ru;
  const m = job.media || {};
  const ru = job.course.ru;
  const lessons = ru.lessons.map((L, i) => {
    const l = lg === 'en' ? c.lessons[i] : L;
    const v = m.vid?.[`${lg}:${i}`] || {};
    return { id: `l${i + 1}`, title: l.title, min: Math.max(1, Math.round((v.d || 0) / 60)), video: { ...(v.yt ? { yt: v.yt } : {}), mp4: v.url || '', poster: v.poster || '' }, text: l.text, sum: l.sum, act: l.act, quiz: l.quiz, src: l.src_note || '' };
  });
  return {
    yt: `lm-${job.id}-${lg}`, cat: ru.cat, lang: lg, title: c.title, channel: 'Living Muslim', note: c.sub,
    plan: {
      about: c.sub, checked: job.kind !== 'faith' || job.checked,
      lm: { v: 1, job: job.id, price: job.kind === 'faith' ? 'free' : 'eur1', faith: job.kind === 'faith', outcomes: c.outcomes || [], src: ru.src || [], sub: c.sub, lessons, min: lessons.reduce((a, l) => a + l.min, 0) },
    },
  };
}

/** One unit of work. Returns the patch of the job (course/media replaced whole) and the money spent. */
async function doUnit(secret, client, oidc, job, u, ctx) {
  const course = structuredClone(job.course || {});
  const media = structuredClone(job.media || {});
  const langs = job.langs?.length ? job.langs : ['ru'];
  let cost = 0;
  const gw = async () => { gwAuth(oidc); await guardBudget('muallim', 'muallim.media'); };
  if (u.u === 'src') {
    media.src = await readSources(secret, job);
  } else if (u.u === 'plan') {
    if (!client) throw new Error('нет ключа Claude');
    course.ru = { ...(await writePlan(client, job, await srcText(job))) };
    cost += COST.claudePlan;
  } else if (u.u === 'lesson') {
    course.ru.lessons[u.i] = await writeLesson(client, job, course.ru, u.i, await srcText(job));
    cost += COST.claudeLesson;
  } else if (u.u === 'plan_en') {
    const { title, sub, outcomes } = course.ru;
    const t = await translate(client, job, { title, sub, outcomes, lessons: course.ru.lessons.map((l) => ({ title: l.title })) });
    course.en = { title: clip(t.title, 90), sub: clip(t.sub, 300), outcomes: (t.outcomes || []).map((x) => clip(x, 200)), lessons: course.ru.lessons.map((l, i) => ({ title: clip(t.lessons?.[i]?.title || l.title, 90) })) };
    cost += COST.claudeTr / 2;
  } else if (u.u === 'lesson_en') {
    const L = course.ru.lessons[u.i];
    const t = await translate(client, job, { title: course.en.lessons[u.i]?.title || L.title, scenes: L.scenes.map((s) => ({ say: s.say, cap: s.cap })), text: L.text, sum: L.sum, act: L.act, quiz: L.quiz, src_note: L.src_note });
    const sc = L.scenes.map((s, k) => ({ say: clip(t.scenes?.[k]?.say || '', 900), cap: clip(t.scenes?.[k]?.cap || '', 70) }));
    if (sc.some((s) => !s.say)) throw new Error(`перевод урока ${u.i + 1}: не все сцены`);
    course.en.lessons[u.i] = { ...cleanLesson({ ...t, scenes: [] }), title: clip(t.title, 90), scenes: sc };
    cost += COST.claudeTr;
  } else if (u.u === 'pics') {
    await gw();
    media.img = media.img || {};
    const todo = u.s.slice(0, 6);
    const r = await Promise.allSettled(todo.map((s) => drawPic(course.ru.lessons[u.i].scenes[s].pic, `j${job.id}-${kS(u.i, s)}`)));
    r.forEach((x, k) => { if (x.status === 'fulfilled') { media.img[kS(u.i, todo[k])] = x.value; cost += COST.img; } });
    const bad = r.find((x) => x.status === 'rejected');
    if (bad && r.every((x) => x.status === 'rejected')) throw new Error(`картинки: ${clip(bad.reason?.message, 120)}`);
  } else if (u.u === 'clip_start') {
    await gw();
    media.clip = media.clip || {};
    const sc = course.ru.lessons[u.i].scenes;
    const s = Math.max(0, sc.findIndex((x) => x.live));
    try { media.clip[u.i] = { s, ...(await startClip(sc[s].pic)) }; cost += COST.clipDur * COST.clipS; } catch (e) { media.clip[u.i] = { s, err: clip(e?.message, 160) }; }
  } else if (u.u === 'clip_poll') {
    gwAuth(oidc);
    for (const [i, cl] of Object.entries(media.clip || {})) {
      if (!cl.op || cl.url || cl.err) continue;
      if (Date.now() - Date.parse(cl.at) > 40 * 60000) { cl.err = 'не пришло за 40 минут'; continue; }
      try {
        const st = await getVideoStatus(CLIP, { operation: cl.op, maxRetries: 1, abortSignal: AbortSignal.timeout(20000) });
        if (st.status === 'pending') continue;
        if (st.status === 'error') { cl.err = clip(st.error?.message || st.error || 'ошибка модели', 160); cost -= COST.clipDur * COST.clipS; continue; }
        const v = st.videos?.[0];
        let bytes;
        if (v?.type === 'url') bytes = await fileOf(v.url);
        else if (v?.type === 'base64') bytes = Buffer.from(v.data, 'base64');
        else if (v?.data) bytes = Buffer.from(v.data);
        if (!bytes?.length) throw new Error('пусто');
        cl.url = await keep(`j${job.id}-clip${i}.mp4`, bytes, 'video/mp4');
      } catch (e) { cl.miss = (cl.miss || 0) + 1; if (cl.miss > 15) cl.err = clip(e?.message, 160); }
    }
    // the scene of a clip that did not come needs a picture
    for (const [i, cl] of Object.entries(media.clip || {})) if (cl.err && !media.img?.[kS(i, cl.s)]) { await gw(); media.img = media.img || {}; media.img[kS(i, cl.s)] = await drawPic(course.ru.lessons[i].scenes[cl.s].pic, `j${job.id}-${kS(i, cl.s)}`); cost += COST.img; }
    if (Object.values(media.clip || {}).some((c) => c.op && !c.url && !c.err)) ctx.wait = true;
  } else if (u.u === 'voice') {
    await gw();
    media.aud = media.aud || {};
    const bin = await ffmpegBin();
    const dir = await mkdtemp(path.join(tmpdir(), 'mu-'));
    try {
      const sc = (u.lg === 'en' ? course.en : course.ru).lessons[u.i].scenes;
      const todo = u.s.slice(0, 6);
      const r = await Promise.allSettled(todo.map(async (s) => {
        const a = await speak(bin, sc[s].say, u.lg, job.voice, dir, `t${s}`);
        const url = await keep(`j${job.id}-${u.lg}-${kS(u.i, s)}.mp3`, a.bytes, 'audio/mpeg');
        return { url, d: +a.dur.toFixed(2) };
      }));
      r.forEach((x, k) => { if (x.status === 'fulfilled') { media.aud[`${u.lg}:${kS(u.i, todo[k])}`] = x.value; cost += x.value.d * COST.ttsS; } });
      const bad = r.find((x) => x.status === 'rejected');
      if (bad && r.every((x) => x.status === 'rejected')) throw new Error(`голос: ${clip(bad.reason?.message, 140)}`);
    } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  } else if (u.u === 'part') {
    const bin = await ffmpegBin();
    const dir = await mkdtemp(path.join(tmpdir(), 'mu-'));
    try {
      const c = u.lg === 'en' ? course.en : course.ru;
      const sc = c.lessons[u.i].scenes;
      const top = `${c.title} · ${u.lg === 'en' ? 'Lesson' : 'Урок'} ${u.i + 1}`;
      const files = [];
      for (let s = u.p * PART; s < Math.min(sc.length, (u.p + 1) * PART); s++) {
        const a = media.aud[`${u.lg}:${kS(u.i, s)}`];
        const cl = media.clip?.[u.i];
        const clipUrl = cl?.url && Number(cl.s) === s ? cl.url : '';
        files.push(await renderScene(bin, dir, { img: media.img?.[kS(u.i, s)], clipUrl, aud: a.url, dur: a.d, cap: sc[s].cap, top, k: s }));
      }
      const out = await concat(bin, dir, files, 'part');
      media.part = media.part || {};
      media.part[`${u.lg}:${u.i}:${u.p}`] = await keep(`j${job.id}-${u.lg}-l${u.i}-p${u.p}.mp4`, await readFile(out), 'video/mp4');
    } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  } else if (u.u === 'join') {
    const bin = await ffmpegBin();
    const dir = await mkdtemp(path.join(tmpdir(), 'mu-'));
    try {
      const n = course.ru.lessons[u.i].scenes.length;
      const files = [];
      for (let p = 0; p < Math.ceil(n / PART); p++) { const f = path.join(dir, `in${p}.mp4`); await writeFile(f, await fileOf(media.part[`${u.lg}:${u.i}:${p}`])); files.push(f); }
      const out = await concat(bin, dir, files, 'lesson');
      const { dur } = await probe(bin, out);
      const url = await keep(`j${job.id}-${u.lg}-lesson${u.i + 1}.mp4`, await readFile(out), 'video/mp4');
      media.vid = media.vid || {};
      const poster = media.img?.[kS(u.i, 0)] || Object.entries(media.img || {}).find(([k]) => k.startsWith(`${u.i}-`))?.[1] || '';
      media.vid[`${u.lg}:${u.i}`] = { url, d: +dur.toFixed(1), poster };
    } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  } else if (u.u === 'yt') {
    const v = media.vid[`${u.lg}:${u.i}`];
    const c = u.lg === 'en' ? course.en : course.ru;
    try {
      const r = await ytUploadVideo(secret, await fileOf(v.url, 120000), { title: `${c.title} · ${u.lg === 'en' ? 'Lesson' : 'Урок'} ${u.i + 1}. ${c.lessons[u.i].title}`, desc: `${c.sub}\n\nLiving Muslim: https://living-muslim.app/courses`, lang: u.lg });
      if (r?.id) v.yt = r.id; else v.yt_err = 'YouTube не подключён';
    } catch (e) { v.yt_err = clip(e?.message, 160); }
  } else if (u.u === 'save') {
    const rows = langs.map((lg) => courseRow({ ...job, course, media }, lg));
    await rpc('lm_muallim_course_put', { p_secret: secret, p_rows: rows.map((r) => (job.status === 'live' ? { ...r, hidden: false } : r)) });
    media.saved = true;
  } else if (u.u === 'redo') {
    const [r0, ...rest] = job.redo;
    const L = course.ru.lessons[r0.l];
    const S = L?.scenes?.[r0.s];
    if (S) {
      const x = toolIn(await askTool(client, {
        model: SONNET, task: 'muallim.fix', max_tokens: 2000, system: SYS(job), tools: [FIX_TOOL],
        messages: [{ role: 'user', content: `The lesson «${L.title}», scene ${r0.s + 1}: ${JSON.stringify(S)}${course.en ? `\nEnglish now: ${JSON.stringify(course.en.lessons[r0.l]?.scenes?.[r0.s] || {})}` : ''}\nИльгиз asks: «${clip(r0.note, 600)}». Fix only this scene.` }],
      }, 'save_scene'), 'save_scene');
      if (x) {
        L.scenes[r0.s] = { ...S, say: clip(x.say, 900), cap: clip(x.cap, 70), pic: clip(x.pic, 700) };
        if (course.en?.lessons?.[r0.l]?.scenes?.[r0.s] && x.en_say) course.en.lessons[r0.l].scenes[r0.s] = { say: clip(x.en_say, 900), cap: clip(x.en_cap || '', 70) };
        for (const lg of langs) { delete media.aud?.[`${lg}:${kS(r0.l, r0.s)}`]; delete media.vid?.[`${lg}:${r0.l}`]; delete media.part?.[`${lg}:${r0.l}:${Math.floor(r0.s / PART)}`]; }
        if (x.new_pic) { delete media.img?.[kS(r0.l, r0.s)]; if (Number(media.clip?.[r0.l]?.s) === r0.s) delete media.clip[r0.l]; }
        media.saved = false;
        cost += 0.02;
      }
    }
    return { patch: { course, media, redo: rest }, cost };
  }
  return { patch: { course, media }, cost };
}

/** One minute of work (called through ?muallim=1): the oldest job that is not finished, until ~100 seconds are used. */
export async function muallimTick(secret, client, oidc, { paused = false, budgetMs = 100000 } = {}) {
  const t0 = Date.now();
  const D = await data(secret).catch(() => null);
  if (!D) return 'nosql';
  const cfg = cfgOf(D.cfg);
  if (!cfg.hired) return 'off';
  if (cfg.off || paused) return 'paused';
  const st = D.st || {};
  if (st.lock && Date.parse(st.lock) > Date.now()) return 'busy';
  const jobs = (D.jobs || []).filter((j) => ['new', 'write', 'media'].includes(j.status) || ((j.status === 'review' || j.status === 'live') && (j.redo || []).length) || ((j.status === 'review' || j.status === 'live') && j.media && j.media.saved === false && j.course?.ru?.lessons?.length));
  const job0 = jobs.sort((a, b) => a.id - b.id)[0];
  const log = [];
  await ideasCron(secret, client, cfg, st).then((x) => x && log.push(x)).catch(() => {});
  if (st.ytb?.status === 'work' && client) {
    await srv(secret, { st: { lock: new Date(Date.now() + 4 * 60000).toISOString() } });
    try {
      const b = await ytBatchStep(st.ytb, { ...ytbOf(cfg), ...(st.ytb.opt || {}), channels: channelsOf(cfg) }, {
        askTool, client, model: SONNET, captions: ytCaptions, have: st.ytb.have || [],
        put: (rows) => rpc('lm_muallim_list_put', { p_secret: secret, p_rows: rows }),
      }, { per: 2, budgetMs: Math.min(110000, budgetMs) });
      await srv(secret, { st: { ytb: b, lock: null } });
      log.push(`ytb ${b.items.length}/${b.want}`);
      if (b.status === 'ready') await notify(secret, 'Муаллим', `Собрал ${b.items.length} бесплатных курсов из YouTube. Проверь и опубликуй.`, { url: ROOM, agent: 'muallim', kind: 'ask' }).catch(() => {});
    } catch (e) {
      await srv(secret, { st: { lock: null, ytb: { ...st.ytb, err: clip(e?.message || e, 200) } } }).catch(() => {});
      log.push(`ytb error ${clip(e?.message || e, 60)}`);
    }
    if (Date.now() - t0 > budgetMs / 2) return log.join(', ');
  }
  if (!job0) return log.join(', ') || 'idle';
  await srv(secret, { st: { lock: new Date(Date.now() + 4 * 60000).toISOString() } });
  let job = { ...job0, yt_on: cfg.yt !== false };
  try {
    for (let k = 0; k < 12 && Date.now() - t0 < budgetMs; k++) {
      const u = nextUnit(job);
      if (!u) {
        // finished: a new course waits for the owner; a fixed course that was live stays live with the new video
        const wasLive = job.status === 'live';
        await upd(secret, job.id, { status: wasLive ? 'live' : 'review', prog: 100, step: wasLive ? 'Исправление на сайте' : 'Ждёт твоей проверки', err: '' });
        if (!wasLive) await notify(secret, 'Муаллим', `Курс «${clip(job.course?.ru?.title || job.topic, 60)}» готов: ${job.course?.ru?.lessons?.length || job.n} видео-уроков. ${job.kind === 'faith' ? 'Курс о вере: проверь сам или отправь имаму, потом «Опубликовать».' : 'Посмотри и нажми «Опубликовать».'}`, { url: ROOM, agent: 'muallim', kind: 'ask' }).catch(() => {});
        log.push(`${job.id} done`);
        break;
      }
      // the limit of a course ($) and of the week: the work waits for the owner's «Разрешить»
      const allow = Number(job.media?.allow || 0);
      if (Number(job.cost) > Number(cfg.limit_course) + allow) {
        await upd(secret, job.id, { status: 'media', step: `Остановился: курс стоит уже $${Number(job.cost).toFixed(2)} (лимит $${cfg.limit_course}). Нажми «Разрешить ещё $5»`, err: 'limit' });
        log.push(`${job.id} limit`);
        break;
      }
      if (Number(D.week) > Number(cfg.limit_week) + allow) { await upd(secret, job.id, { step: `Недельный лимит $${cfg.limit_week} исчерпан. Продолжу на следующей неделе или после «Разрешить ещё»`, err: 'week' }); log.push('week'); break; }
      const ctx = {};
      const p = progOf(job, u);
      if (k === 0) await upd(secret, job.id, { status: job.status === 'new' ? 'write' : job.status, ...p, err: '' }).catch(() => {});
      const { patch, cost } = await doUnit(secret, client, oidc, job, u, ctx);
      // pictures, live scenes and voice go through AI Gateway, not aiClient: written to the day's spend here (Хазин sees it)
      if (cost > 0 && ['pics', 'clip_start', 'voice', 'redo'].includes(u.u)) await rpc('lm_ai_cost_add', { p_secret: secret, p_src: 'muallim', p_model: 'gateway-media', p_in: 0, p_out: 0, p_cr: 0, p_cw: 0, p_web: 0, p_usd: +cost.toFixed(6) }).catch(() => {});
      const st2 = ['write', 'new'].includes(job.status) && nextUnit({ ...job, ...patch })?.u && !['src', 'plan', 'plan_en', 'lesson', 'lesson_en'].includes(nextUnit({ ...job, ...patch }).u) ? 'media' : job.status === 'new' ? 'write' : job.status;
      job = { ...job, ...patch, status: st2, cost: Number(job.cost) + cost };
      await upd(secret, job.id, { ...patch, status: st2, add_cost: +cost.toFixed(4), ...progOf(job, nextUnit(job)) });
      log.push(`${job.id} ${u.u}${u.i != null ? u.i : ''}`);
      if (ctx.wait) break;
    }
  } catch (e) {
    const msg = clip(e?.message || e, 300);
    const fails = Number(job.media?.fails || 0) + 1;
    // a model or the network can fail once: three failures in a row stop the job and tell the owner
    await upd(secret, job.id, { err: msg, ...(fails >= 3 ? { status: 'fail', step: 'Остановился с ошибкой' } : {}), media: { ...(job.media || {}), fails } }).catch(() => {});
    if (fails >= 3) await notify(secret, 'Муаллим', `Курс «${clip(job.course?.ru?.title || job.topic, 60)}» остановился: ${msg}. Нажми «Продолжить» в комнате Муаллима.`, { url: ROOM, agent: 'muallim', kind: 'error' }).catch(() => {});
    log.push(`${job.id} error ${msg.slice(0, 60)}`);
  } finally {
    await srv(secret, { st: { lock: null, last: new Date().toISOString() } }).catch(() => {});
  }
  if (job.media?.fails && !log.some((x) => x.includes('error'))) await upd(secret, job.id, { media: { ...job.media, fails: 0 } }).catch(() => {});
  return log.join(', ');
}

// ---------- ideas of the week ----------
const IDEAS_TOOL = {
  name: 'save_ideas',
  description: 'Save 3 ideas of courses.',
  input_schema: { type: 'object', properties: { ideas: { type: 'array', items: { type: 'object', properties: { t: { type: 'string', description: 'the topic, Russian, up to 50 characters' }, why: { type: 'string', description: 'why now, one short line, Russian' }, kind: { type: 'string', enum: ['faith', 'skill'] } }, required: ['t', 'why', 'kind'] } } }, required: ['ideas'] },
};
export async function makeIdeas(secret, client, have = []) {
  const r0 = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 3 }).catch(() => null);
  const q = r0?.days?.[0]?.v?.gsc?.queries?.slice(0, 40) || [];
  const r = await askTool(client, {
    model: SONNET, task: 'muallim.ideas', max_tokens: 1200, system: SYS({ n: 6, kind: 'skill' }), tools: [IDEAS_TOOL],
    messages: [{ role: 'user', content: `Our courses now: ${JSON.stringify(have.slice(0, 40))}.\n${q.length ? `What people search on Google and find us by (query, clicks, impressions): ${JSON.stringify(q)}.` : 'No search data this week.'}\nPropose 3 new short courses people of our app would love (at least 2 skills for €1, maybe 1 about faith), not repeating ours. In «why» say honestly what it is based on (the searches, or just your idea).` }],
  }, 'save_ideas');
  return (toolIn(r, 'save_ideas')?.ideas || []).slice(0, 3).map((x) => ({ t: clip(x.t, 60), why: clip(x.why, 140), kind: x.kind === 'faith' ? 'faith' : 'skill' }));
}
/** The ideas of the week by real demand (api/_muallim_demand.js); without Treg or with all sources off, Claude alone. */
export async function runIdeas(secret, client, D) {
  const st = D?.st || {};
  const cfg = cfgOf(D?.cfg);
  const dm = dmOf(cfg);
  const titles = await courseTitles().catch(() => []);
  const have = [...titles, ...(D?.jobs || []).map((j) => j.course?.ru?.title || j.topic)];
  const paid = process.env.TREG_TOKEN && (dm.g || dm.bing || dm.sug);
  if (!paid && !dm.site) {
    const ideas = await makeIdeas(secret, client, have);
    await srv(secret, { st: { ideas, ideas_at: new Date().toISOString(), dm: { usd: 0, n: 0, src: [], note: 'Поиск спроса выключен', at: new Date().toISOString() } } });
    return ideas;
  }
  const S = await rpc('lm_muallim_sources', { p_secret: secret }).catch(() => null);
  const books = [...(S?.docs || []).map((d) => d.title), ...(S?.books || []).map((b) => `${b.title}${b.author ? ` — ${b.author}` : ''}`)];
  const wk = isoWeek();
  const spentWeek = st.dm_wk?.wk === wk ? Number(st.dm_wk.usd || 0) : 0;
  const r = await demandScan({ client, askTool, model: SONNET, secret, cfg, have, books, spentWeek });
  const at = new Date().toISOString();
  await srv(secret, { st: { ideas: r.ideas, ideas_at: at, dm: { usd: r.usd, n: r.n, src: r.src, note: r.note, calls: r.calls, at }, dm_wk: { wk, usd: +(spentWeek + r.usd).toFixed(3) } } });
  return r.ideas;
}
async function ideasCron(secret, client, cfg, st) {
  if (!client || cfg.ideas === 'off') return '';
  const a = amsterdam();
  if (a.hh !== 9 || a.mm > 10) return '';
  if (cfg.ideas === 'mon' && a.dow !== 1) return '';
  if (cfg.ideas === 'twice' && a.dow !== 1 && a.dow !== 4) return '';
  if (st.ideas_day === a.day) return '';
  await srv(secret, { st: { ideas_day: a.day } });
  const D = await data(secret);
  const ideas = await runIdeas(secret, client, D);
  return `ideas ${ideas.length}`;
}

// ---------- the owner (api/ask.js op 'muallim') ----------
/** The state for the room without the heavy parts (the texts of the lessons stay, the media becomes counts and links). */
export function lightJob(j) {
  const m = j.media || {};
  return {
    ...j,
    media: { src: m.src || null, vid: m.vid || {}, img: m.img || {}, clip: Object.fromEntries(Object.entries(m.clip || {}).map(([k, v]) => [k, { s: v.s, url: v.url || '', err: v.err || '' }])), saved: Boolean(m.saved), allow: m.allow || 0, n_aud: Object.keys(m.aud || {}).length, n_part: Object.keys(m.part || {}).length },
  };
}
export async function muallimOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  if (!secret) return res.status(400).json({ error: 'nosecret' });
  try {
    const D = await data(secret);
    if (!D) return res.status(200).json({ nosql: true });
    const cfg = cfgOf(D.cfg);
    const job = (id) => (D.jobs || []).find((x) => Number(x.id) === Number(id));
    if (b.act === 'state') return res.status(200).json({ cfg: { ...cfg, dm: dmOf(cfg), ytb: ytbOf(cfg), yt_ch: channelsOf(cfg) }, st: { ...(D.st || {}), ytb: D.st?.ytb ? { ...D.st.ytb, have: undefined } : undefined }, week: D.week, jobs: (D.jobs || []).map(lightJob) });
    if (b.act === 'sources') return res.status(200).json(await rpc('lm_muallim_sources', { p_secret: secret }));
    if (b.act === 'cfg') {
      const p = b.cfg || {};
      const ok = {};
      if (typeof p.hired === 'boolean') ok.hired = p.hired;
      if (typeof p.off === 'boolean') ok.off = p.off;
      if (typeof p.yt === 'boolean') ok.yt = p.yt;
      if (['mon', 'twice', 'day', 'off'].includes(p.ideas)) ok.ideas = p.ideas;
      if (p.dm && typeof p.dm === 'object') ok.dm = dmOf({ dm: { ...(cfg.dm || {}), ...p.dm } });
      if (p.ytb && typeof p.ytb === 'object') ok.ytb = ytbOf({ ytb: { ...(cfg.ytb || {}), ...p.ytb } });
      if (Array.isArray(p.yt_ch)) ok.yt_ch = p.yt_ch.map((x) => clip(x, 60)).filter(Boolean).slice(0, 80);
      if (Number(p.limit_course) >= 2 && Number(p.limit_course) <= 100) ok.limit_course = Math.round(Number(p.limit_course));
      if (Number(p.limit_week) >= 5 && Number(p.limit_week) <= 500) ok.limit_week = Math.round(Number(p.limit_week));
      await srv(secret, { cfg: ok });
      return res.status(200).json({ ok: true, cfg: { ...cfg, ...ok } });
    }
    if (b.act === 'order') {
      const topic = clip(b.topic, 200);
      if (topic.length < 3) return res.status(400).json({ error: 'topic' });
      const n = Math.min(Math.max(Number(b.n) || 6, 3), 8);
      const langs = (Array.isArray(b.langs) ? b.langs : ['ru']).filter((l) => l === 'ru' || l === 'en');
      if (!langs.includes('ru')) langs.unshift('ru');
      const src = { docs: (b.src?.docs || []).map(Number).filter(Boolean).slice(0, 6), books: (b.src?.books || []).map(Number).filter(Boolean).slice(0, 4), yt: (b.src?.yt || []).map((x) => clip(x, 200)).filter(ytId).slice(0, 5), text: String(b.src?.text || '').slice(0, 20000) };
      const r = await srv(secret, { add: [{ topic, who: clip(b.who, 300), kind: b.kind === 'faith' ? 'faith' : 'skill', n, langs, voice: b.voice === 'f' ? 'f' : 'm', src, est: estCourse(n, langs) }] });
      return res.status(200).json({ ok: true, id: r?.ids?.[0], est: estCourse(n, langs) });
    }
    if (b.act === 'ideas') {
      if (!client) return res.status(400).json({ error: 'nokey' });
      const ideas = await runIdeas(secret, client, D);
      return res.status(200).json({ ok: true, ideas });
    }
    if (b.act === 'ideas_seen') { await srv(secret, { st: { ideas_seen: D.st?.ideas_at || '' } }); return res.status(200).json({ ok: true }); }
    if (b.act === 'yt_batch') {
      const st0 = D.st || {};
      if (st0.ytb?.status === 'work') return res.status(400).json({ error: 'busy', text: 'Уже собираю пачку, подожди пару минут.' });
      const o = ytbOf({ ytb: { ...cfg.ytb, ...(b.opt || {}) } });
      const list = (Array.isArray(b.topics) ? b.topics : []).map((t) => (typeof t === 'string' ? { t: clip(t, 80) } : { t: clip(t?.t, 80), t_en: clip(t?.t_en, 80) })).filter((t) => t.t.length >= 3).slice(0, 12);
      if (!list.length) return res.status(400).json({ error: 'topics', text: 'Выбери хотя бы одну тему.' });
      // several courses a topic when there are fewer topics than courses (a new playlist each time)
      const per = Math.ceil(o.n / list.length);
      const topics = Array.from({ length: per }, () => list).flat().slice(0, Math.max(o.n + 4, list.length));
      const titles = await courseTitles().catch(() => []);
      const rows = await fetch(`${SB}/rest/v1/lm_courses?select=yt&limit=500`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } }).then((r) => r.json()).catch(() => []);
      const ytb = { id: Date.now(), status: 'work', want: o.n, topics, i: 0, items: [], skipped: [], opt: o, have: (rows || []).map((x) => x.yt), titles: titles.length, at: new Date().toISOString() };
      await srv(secret, { st: { ytb }, cfg: { ytb: o } });
      return res.status(200).json({ ok: true, ytb });
    }
    if (['yt_check', 'yt_publish', 'yt_off'].includes(b.act)) {
      const ytb = D.st?.ytb;
      if (!ytb?.items?.length) return res.status(400).json({ error: 'nobatch' });
      const items = ytb.items.map((x) => ({ ...x }));
      const ids = new Set((Array.isArray(b.yts) ? b.yts : [b.yt]).map(String));
      if (b.act === 'yt_check') {
        for (const x of items) if (ids.has(x.yt)) x.checked = Boolean(b.on);
        await rpc('lm_muallim_list_put', { p_secret: secret, p_rows: [...ids].map((yt) => ({ yt, checked: Boolean(b.on) })) });
      }
      if (b.act === 'yt_publish') {
        const go = items.filter((x) => ids.has(x.yt) && x.checked && x.st !== 'off');
        if (!go.length) return res.status(400).json({ error: 'check', text: 'Сначала поставь «Проверено».' });
        await rpc('lm_muallim_list_put', { p_secret: secret, p_rows: go.map((x) => ({ yt: x.yt, hidden: false })) });
        for (const x of go) x.st = 'live';
      }
      if (b.act === 'yt_off') {
        await rpc('lm_muallim_list_put', { p_secret: secret, p_rows: [...ids].map((yt) => ({ yt, hidden: true })) });
        for (const x of items) if (ids.has(x.yt)) x.st = 'off';
      }
      await srv(secret, { st: { ytb: { ...ytb, items } } });
      return res.status(200).json({ ok: true, items });
    }
    const j = job(b.id);
    if (!j) return res.status(400).json({ error: 'job' });
    const langs = j.langs?.length ? j.langs : ['ru'];
    const rows = (hidden) => langs.map((lg) => ({ yt: `lm-${j.id}-${lg}`, hidden }));
    if (b.act === 'check') { await upd(secret, j.id, { checked: Boolean(b.on) }); if (j.media?.saved) await rpc('lm_muallim_course_put', { p_secret: secret, p_rows: langs.map((lg) => courseRow({ ...j, checked: Boolean(b.on) }, lg)).map((r) => ({ ...r, hidden: j.status !== 'live' })) }); return res.status(200).json({ ok: true }); }
    if (b.act === 'publish') {
      if (!j.media?.saved) return res.status(400).json({ error: 'notready', text: 'Курс ещё не собран.' });
      if (j.kind === 'faith' && !j.checked) return res.status(400).json({ error: 'check', text: 'Курс о вере: сначала поставь «Проверено».' });
      await rpc('lm_muallim_course_put', { p_secret: secret, p_rows: rows(false) });
      await upd(secret, j.id, { status: 'live', step: 'На сайте', prog: 100 });
      return res.status(200).json({ ok: true });
    }
    if (b.act === 'hide') { await rpc('lm_muallim_course_put', { p_secret: secret, p_rows: rows(true) }); await upd(secret, j.id, { status: 'review', step: 'Снят с сайта, ждёт тебя' }); return res.status(200).json({ ok: true }); }
    if (b.act === 'off') { await rpc('lm_muallim_course_put', { p_secret: secret, p_rows: rows(true) }).catch(() => {}); await upd(secret, j.id, { status: 'off', step: 'Убран' }); return res.status(200).json({ ok: true }); }
    if (b.act === 'retry') { await upd(secret, j.id, { status: j.course?.ru?.lessons?.every((l) => l.scenes?.length) ? 'media' : 'write', err: '', step: 'Продолжаю', media: { ...(j.media || {}), fails: 0 } }); return res.status(200).json({ ok: true }); }
    if (b.act === 'allow') { await upd(secret, j.id, { err: '', media: { ...(j.media || {}), allow: Number(j.media?.allow || 0) + 5, fails: 0 } }); return res.status(200).json({ ok: true }); }
    if (b.act === 'redo') {
      const l = Number(b.l), s = Number(b.s);
      const note = clip(b.note, 600);
      if (!note || !j.course?.ru?.lessons?.[l]?.scenes?.[s]) return res.status(400).json({ error: 'scene' });
      await upd(secret, j.id, { redo: [...(j.redo || []), { l, s, note, at: new Date().toISOString() }], step: 'Переделаю сцену в ближайшую минуту' });
      return res.status(200).json({ ok: true });
    }
    if (b.act === 'redo_lesson') {
      const l = Number(b.l);
      if (!j.course?.ru?.lessons?.[l]) return res.status(400).json({ error: 'lesson' });
      const course = structuredClone(j.course);
      course.ru.lessons[l] = { title: course.ru.lessons[l].title, goal: course.ru.lessons[l].goal };
      if (course.en?.lessons?.[l]) course.en.lessons[l] = { title: course.en.lessons[l].title };
      const m = structuredClone(j.media || {});
      for (const k of Object.keys(m.img || {})) if (k.startsWith(`${l}-`)) delete m.img[k];
      for (const k of Object.keys(m.aud || {})) if (k.split(':')[1]?.startsWith(`${l}-`)) delete m.aud[k];
      for (const k of Object.keys(m.part || {})) if (k.split(':')[1] === String(l)) delete m.part[k];
      for (const k of Object.keys(m.vid || {})) if (k.split(':')[1] === String(l)) delete m.vid[k];
      if (m.clip) delete m.clip[l];
      m.saved = false;
      await upd(secret, j.id, { course, media: m, status: j.status === 'live' ? 'live' : 'write', step: `Переписываю урок ${l + 1}` });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'act' });
  } catch (e) {
    if (e?.budget || e?.paused) return res.status(423).json({ error: 'budget', text: String(e.message).replace(/^budget: |^paused: /, '') });
    return res.status(500).json({ error: String(e?.message || e).slice(0, 300) });
  }
}

/** For Хадиджа: courses that wait for the owner (kh_today, «Решить»). */
export const muallimWaits = (jobs) => (jobs || []).filter((j) => j.status === 'review' && j.media?.saved);
