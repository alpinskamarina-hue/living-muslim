// Сафир · своя картинка в посте и библиотека настоящих экранов (15.12.2026, the mockup /mnt/project-files/safir-own-pic,
// approved by Ильгиз). A model cannot show how a service really works: it invents the screen. So a post about a part of
// the app always goes with OUR real screenshot, the AI picture is only the mood. Here: the pure helpers (no base):
//   - the groups of the library (the services), the same list as src/safir.ts SF_SVC;
//   - the card of a picture: «как есть», «в рамке телефона» on the green of the brand, «ИИ-фон + экран» (the post's own
//     AI picture, darkened, behind the phone), with an optional caption on top. 1080×1350 JPEG (Instagram 4:5, the
//     Telegram and Facebook feed take it as it is);
//   - the guess of a screenshot uploaded to the library (what service, what is on it) by a small model;
//   - the pictures of a post in their order (album of a channel post, slides of a carousel, the one picture).
// The base (safir_cfg.st.shots), the Blob store and the owner's actions are in api/_safir.js.
import { readFile } from 'node:fs/promises';

export const SVC = [
  ['today', 'Сегодня'], ['prayer', 'Намаз и азан'], ['quran', 'Коран'], ['azkar', 'Азкары'], ['halal', 'Халяль-сканер'],
  ['zakat', 'Закят'], ['qibla', 'Кибла и мечети'], ['services', 'Сервисы'], ['circle', 'Круг'], ['umrah', 'Умра'],
  ['nikah', 'Никах'], ['food', 'Питание'], ['workout', 'Тренировки'], ['arabic', 'Арабский'], ['english', 'Английский'],
  ['books', 'Книги'], ['basket', 'Корзина'], ['ramadan', 'Рамадан'], ['goals', 'Цели и привычки'], ['safar', 'Сафар'],
  ['sadaqa', 'Садака'], ['courses', 'Курсы'], ['khutba', 'Хутба'], ['news', 'Новости'], ['other', 'Другое'],
];
export const SVC_IDS = SVC.map((x) => x[0]);
export const HOWS = ['phone', 'ai', 'raw'];
export const PICS_MAX = 10;
export const SHOTS_MAX = 200;

const W = 1080, H = 1350;
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Only our own files are fetched (the Blob store of the project and the site), never an address from outside. */
export const ourUrl = (u) => /^https:\/\/([a-z0-9-]+\.public\.blob\.vercel-storage\.com|living-muslim\.app|www\.living-muslim\.app)\//i.test(String(u || ''))
  || (process.env.SAFIR_TEST_HOST && String(u || '').startsWith(`https://${process.env.SAFIR_TEST_HOST}/`));

/** One picture of a post as the owner set it: {u, how, cap, ai, shot}. Unknown things are dropped. */
export function picClean(p) {
  if (!p || !ourUrl(p.u)) return null;
  return { u: String(p.u), how: HOWS.includes(p.how) ? p.how : 'phone', cap: clip(p.cap, 90), ai: Boolean(p.ai), shot: clip(p.shot, 40), ...(p.img && ourUrl(p.img) ? { img: String(p.img) } : {}) };
}

/** The pictures of a post in their order (what goes out): carousel slides, the album of a channel post, its one picture. */
export function picsOf(d) {
  const s = d?.script || {};
  if (d?.kind === 'tg' && s.fmt === 'ig') {
    const sl = (s.slides || []).map((x) => x.img).filter(Boolean);
    if (sl.length) return sl;
  }
  const al = (s.album || []).map((x) => x.img).filter(Boolean);
  if (al.length) return al.slice(0, PICS_MAX);
  if (d?.media?.img) return [d.media.img];
  return [];
}

let font = null;
async function capFont() {
  if (!font) font = await readFile(new URL('./_fonts/PTSans-Bold.woff', import.meta.url));
  return [{ name: 'Sans', data: font, weight: 700, style: 'normal' }];
}
/** The caption plate (white, rounded, our dark ink) as a transparent PNG W×h. */
async function capPng(text, h) {
  const t = clip(text, 90).replace(/\p{Extended_Pictographic}|️|‍/gu, '').trim();
  if (!t) return null;
  const { ImageResponse } = await import('@vercel/og');
  const size = t.length > 50 ? 44 : 52;
  const tree = {
    type: 'div',
    props: {
      style: { width: W, height: h, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 70px' },
      children: { type: 'div', props: { style: { display: 'flex', background: 'rgba(255,250,240,0.96)', color: '#1f3a4d', fontFamily: 'Sans', fontSize: size, fontWeight: 700, lineHeight: 1.22, borderRadius: 30, padding: '20px 36px', textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }, children: t } },
    },
  };
  const img = new ImageResponse(tree, { width: W, height: h, fonts: await capFont() });
  return Buffer.from(await img.arrayBuffer());
}

/**
 * The card of one picture → JPEG 1080×1350.
 *   phone — the screenshot in a phone frame on the green of the brand (the default for a screen of the app);
 *   ai    — the same phone over the post's AI picture (darkened), «атмосфера + правда»;
 *   raw   — the picture itself, cut to 4:5 (a photo); null when there is no caption (the original goes out as it is).
 */
export async function cardOf(buf, { how = 'phone', cap = '', bg = null } = {}) {
  const sharp = (await import('sharp')).default;
  const capH = cap ? 230 : 0;
  if (how === 'raw') {
    if (!cap) return null;
    const base = await sharp(buf).rotate().resize(W, H, { fit: 'cover', position: 'attention' }).toBuffer();
    const plate = await capPng(cap, capH);
    return sharp(base).composite(plate ? [{ input: plate, left: 0, top: 30 }] : []).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  }
  let back;
  if (how === 'ai' && bg) back = await sharp(bg).rotate().resize(W, H, { fit: 'cover', position: 'attention' }).modulate({ brightness: 0.6 }).blur(6).png().toBuffer();
  else back = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0.45" y2="1"><stop offset="0" stop-color="#1e4d3a"/><stop offset="1" stop-color="#2e6b4a"/></linearGradient><radialGradient id="r" cx="0.5" cy="0.15" r="0.7"><stop offset="0" stop-color="#ffd88a" stop-opacity=".16"/><stop offset="1" stop-color="#ffd88a" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect width="100%" height="100%" fill="url(#r)"/></svg>`)).png().toBuffer();
  // the phone has the shape of the screenshot (no part of the screen is cut)
  const meta = await sharp(buf).metadata();
  const turn = meta.orientation && meta.orientation >= 5;
  const mw = turn ? meta.height : meta.width;
  const mh = turn ? meta.width : meta.height;
  const ratio = mw && mh ? mh / mw : 2.16;
  const room = H - capH - (cap ? 40 : 110);
  const b = 22;
  let pw = Math.round(W * 0.62);
  let ph = Math.round((pw - b * 2) * ratio + b * 2);
  if (ph > room) { ph = room; pw = Math.round((ph - b * 2) / ratio + b * 2); }
  if (pw > W - 120) { pw = W - 120; ph = Math.round((pw - b * 2) * ratio + b * 2); }
  const sw = pw - b * 2;
  const sh = ph - b * 2;
  const r = Math.round(pw * 0.11);
  const left = Math.round((W - pw) / 2);
  const top = cap ? capH + Math.round((H - capH - ph) / 2) : Math.round((H - ph) / 2);
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="${left + 8}" y="${top + 18}" width="${pw}" height="${ph}" rx="${r}" fill="#000" opacity=".32"/><rect x="${left}" y="${top}" width="${pw}" height="${ph}" rx="${r}" fill="#111"/></svg>`);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}"><rect width="${sw}" height="${sh}" rx="${r - b}" fill="#fff"/></svg>`);
  const scr = await sharp(buf).rotate().resize(sw, sh, { fit: 'cover', position: 'top' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const layers = [{ input: frame, left: 0, top: 0 }, { input: scr, left: left + b, top: top + b }];
  const plate = cap ? await capPng(cap, capH) : null;
  if (plate) layers.push({ input: plate, left: 0, top: 20 });
  return sharp(back).composite(layers).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

/** A picture sent from the browser (base64 JPEG/PNG/WebP) → a JPEG of at most 2000 px; null when it is not a picture. */
export async function picIn(b64) {
  const s = String(b64 || '').replace(/^data:image\/[a-z]+;base64,/, '');
  if (!s || s.length > 6_000_000) return null;
  const buf = Buffer.from(s, 'base64');
  const sharp = (await import('sharp')).default;
  try {
    const m = await sharp(buf).metadata();
    if (!m.width || !m.height || !['jpeg', 'png', 'webp', 'heif'].includes(m.format)) return null;
    const out = await sharp(buf).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    const o = await sharp(out).metadata();
    return { data: out, w: o.width, h: o.height };
  } catch { return null; }
}

const GUESS_TOOL = {
  name: 'save_screen',
  description: 'Save what this screenshot shows.',
  input_schema: {
    type: 'object',
    properties: {
      app: { type: 'boolean', description: 'true if this is a screenshot of the Living Muslim app (or its site); false for a photo or another app' },
      svc: { type: 'string', enum: SVC_IDS, description: 'the part of the app it shows' },
      n: { type: 'string', description: 'Russian, 2–5 words, the name of this screen for a list: «Сканер: результат», «Утренние азкары», «Семейный круг с галочками»' },
      w: { type: 'string', description: 'English, one sentence: what a viewer sees and what it shows about the service (for choosing it later for a post)' },
      personal: { type: 'boolean', description: 'true if real private data of a person is visible (a full name with a photo, an email, a phone number, an address, private messages)' },
    },
    required: ['app', 'svc', 'n', 'w', 'personal'],
  },
};
/** A small model looks at a screenshot of the library: what service, its name, what it shows (≈ $0.002). */
export async function shotGuess(client, jpeg, { model, askTool, logUsage } = {}) {
  const r = await askTool(client, {
    task: 'safir.fix', model, max_tokens: 400,
    system: 'You sort screenshots of Living Muslim, an app for Muslims (prayer times, Quran, adhkar, halal scanner, zakat, qibla, circles of brothers and sisters, Umrah, nikah, food, workouts, Arabic, English, books, shopping basket, Ramadan, goals and habits, trips «Сафар», sadaqa, courses, khutba, news).',
    tools: [GUESS_TOOL],
    messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg.toString('base64') } }, { type: 'text', text: 'What does this screenshot show?' }] }],
  }, 'save_screen');
  if (logUsage) logUsage('safir-shot', model, r.usage);
  const s = r.content.find((x) => x.type === 'tool_use')?.input || {};
  return { app: s.app !== false, svc: SVC_IDS.includes(s.svc) ? s.svc : 'other', n: clip(s.n, 60) || 'Экран', w: clip(s.w, 300), personal: Boolean(s.personal) };
}

/** A small picture for the model to look at (the guess does not need 2000 px). */
export async function smallJpeg(buf) {
  const sharp = (await import('sharp')).default;
  return sharp(buf).resize({ width: 900, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
}

/**
 * A post written again keeps what the owner set by hand: his own pictures stay at their places, the AI ones take the new
 * AI pictures in order. own = the old list ({img, ai, own…}), ai = the new AI pictures (urls).
 */
export function keepOwn(own, ai) {
  const old = Array.isArray(own) ? own : [];
  if (!old.some((x) => x && !x.ai && !x.auto)) return null;
  const fresh = [...ai];
  const out = [];
  for (const x of old) {
    if (!x) continue;
    if (!x.ai && !x.auto) out.push(x);
    else if (fresh.length) { const f = fresh.shift(); out.push({ ...x, img: f, u: f, how: 'raw', cap: '' }); }
  }
  return out.slice(0, PICS_MAX);
}
