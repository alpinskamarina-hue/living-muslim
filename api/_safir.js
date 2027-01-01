// «Сафир · соцсети» (08.12.2026, mockup /mnt/project-files/safir approved by Ильгиз). Not a Vercel function (the «_»).
// He runs the Living Muslim accounts: Instagram Reels, YouTube Shorts (the same vertical video) and the Telegram channel.
//   1. Every week (Sunday 18:00 Amsterdam by default) one Sonnet call proposes the plan of the next week: reels and
//      channel posts, from the news of Хабар, the blog, the services of the app, an ayah of the day. Nothing is paid yet.
//   2. The owner approves the plan («Утвердить»). Сафир writes the script of each item and draws 3–5 frames of the
//      storyboard (Vercel AI Gateway, cents). Channel posts get their text (an ayah: Arabic and translation from our own
//      Quran base, never written by a model).
//   3. «Снимать» starts the paid video (AI Gateway: Veo 3.1 Lite, Seedance 2.5 Flash or Seedance 2.5) within the month's
//      budget; the minute cron picks it up when ready, keeps it in Vercel Blob and tells the owner.
//   4. «Опубликовать» → at the planned time it goes to the chosen places: Telegram (our bot is admin of the channel),
//      YouTube (OAuth, youtube.upload), Instagram (Instagram API with Instagram Login, video by public link).
// Rules of the picture (in every prompt and checked by the owner): no faces close up, no children, no women close up,
// people only from behind or hands; never the prophets or the companions; no music; no letters in the video (Arabic is
// never drawn by a model). Data: supabase/safir.sql. Owner: api/ask.js op 'safir'. Cron: api/push-tick.js.
import { safirVideoOk } from './_budget.js';
import { experimental_startVideo as startVideo, experimental_getVideoStatus as getVideoStatus, generateImage } from 'ai';
import { put } from '@vercel/blob';
import { NATURE, FX, FX_MAX, bedsText, fxText, STYLES, FONTS, soundOf, wantsMix, fitLines } from './_safir_mix.js';
import { SCREEN_IDS, BASE_SCREENS, screenOf, screenTool, loadShots, brandOf, labelOf, sceneOn, scenesOf, sceneSecs, marksOf, labelsOf, scenePrompt, screenUrl, keptOf, END_DUR } from './_safir_scenes.js';
import { SONNET, HAIKU, logUsage } from './_route.js';
import { cardOf, picsOf, picIn, picClean, shotGuess, smallJpeg, keepOwn, ourUrl, SVC_IDS, PICS_MAX, SHOTS_MAX } from './_safir_pics.js';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { teamNote, whoCan } from './_who_can.js';
import { thText, thCut, thTag } from '../src/safirThreads.js';
import { isOwn, outKeys, ownLink, ownText, ownTitle, withNet } from '../src/safirOwn.js';
import { TG_MAX, fitVideo, keepFile, locked, ownAct, ownPhoto, ownTidy, storyPic, tgNumbers } from './_safir_own.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';
const SITE = 'living-muslim.app';
const HOME = `https://${SITE}`;
const DAY = 86400000;

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  const j = t ? JSON.parse(t) : null;
  // the library of real screens (15.12.2026) comes with the state: every tool and every reel sees it
  if ((fn === 'lm_safir_data' || fn === 'lm_safir_state') && j?.st) loadShots(j.st);
  return j;
}
const srv = (secret, a) => rpc('lm_safir_srv', { p_secret: secret, p_new: a.add || null, p_upd: a.upd || null, p_st: a.st || null, p_tok: a.tok || null, p_oauth: a.oauth ?? null });
const upd = (secret, id, patch) => srv(secret, { upd: [{ id, patch }] });

export function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
/** «2026-12-14», 9, 30 in Amsterdam → the moment (Date). */
export function amsAt(day, hh, mm = 0) {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const a = amsterdam(new Date(guess));
  const [y2, m2, d2] = a.day.split('-').map(Number);
  const off = Date.UTC(y2, m2 - 1, d2, a.hh, a.mm) - guess;
  return new Date(guess - off);
}
/** The Monday of the week to plan: the next one (the plan is made on Sunday or late in the week). */
export function nextMonday(now = new Date()) {
  const a = amsterdam(now);
  const add = ((8 - (a.dow === 0 ? 7 : a.dow)) % 7) || 7;
  const t = new Date(Date.UTC(...a.day.split('-').map((x, i) => (i === 1 ? +x - 1 : +x))) + add * DAY);
  return t.toISOString().slice(0, 10);
}
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
// trailing spaces of a line go, empty lines between paragraphs stay (they make the post readable)
const clip = (s, n) => String(s ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);

// ---------- what he may use ----------
/** Video models (AI Gateway). s = $ per second at 720p without sound (the catalog of 08.12.2026). */
export const VIDEO = {
  'google/veo-3.1-lite-generate-001': { n: 'Veo 3.1 Lite', s: 0.03, durs: [4, 6, 8], note: 'дёшево, до 8 секунд' },
  'bytedance/seedance-2.5-flash': { n: 'Seedance 2.5 Flash', s: 0.15, min: 4, max: 30, note: 'до 30 секунд одним куском' },
  'bytedance/seedance-2.5': { n: 'Seedance 2.5', s: 0.231, min: 4, max: 30, note: 'лучшее качество, до 30 секунд' },
};
export const DEF_VIDEO = 'google/veo-3.1-lite-generate-001';
const IMG_MODEL = 'bytedance/seedream-5.5';
/** ByteDance puts its "AI generated" plate in the bottom-right corner unless watermark: false (an option the provider offers).
 *  The labels the networks ask for themselves (IG/FB «AI info», YouTube «altered content») are not touched. */
export const NO_MARK = { bytedance: { watermark: false } };
const IMG_COST = 0.02;
/** A duration the model accepts. */
export function fitDur(model, dur) {
  const m = VIDEO[model] || VIDEO[DEF_VIDEO];
  const d = Math.round(Number(dur) || 8);
  if (m.durs) return m.durs.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
  return Math.max(m.min, Math.min(m.max, d));
}
export const estOf = (model, dur) => +((VIDEO[model] || VIDEO[DEF_VIDEO]).s * fitDur(model, dur)).toFixed(2);

const LINKS = [
  ['/', 'приложение: привычки, намаз, Коран'], ['/prayer', 'время намаза'], ['/quran', 'Коран с переводом'], ['/azkar', 'азкары утро и вечер'],
  ['/new', '«Новый путь» для новых мусульман'], ['/umrah', 'умра по шагам'], ['/ramadan', 'Рамадан'], ['/halal', 'халяль-сканер'],
  ['/qibla', 'кибла'], ['/zakat', 'калькулятор закята'], ['/mosques', 'мечети рядом'], ['/courses', 'курсы'], ['/news', 'новости'], ['/blog', 'блог'],
];
const LINK_SET = new Set(LINKS.map(([p]) => p));

export const RULES = `Rules of every picture and video (never break them):
- No faces close up. No children at all. No women close up. People only from behind, far away, in silhouette, or only hands.
- Never show or name a prophet, an angel or a companion (sahabi) as a person, in any form.
- No music (no instruments, no songs). Quiet natural sound or silence.
- No letters, words, captions or Arabic script inside the picture or the video: text is added by us later.
- Modest and calm: mosques, nature, light, a prayer mat, the Quran closed on a stand, hands making dua, a cup of tea, a city at dawn; no alcohol, no pork, no gambling, no flags, no politics, no luxury bragging.`;

const VOICE = (cfg) => `You are «Сафир» (Safir), the social media assistant of Living Muslim (${SITE}): a free app for Russian- and English-speaking Muslims (habits, prayer times, Quran with translation, adhkar, Umrah step by step, Ramadan, halal scanner, circles of brothers and sisters, news, blog).
You plan and write the posts of the brand accounts: Instagram Reels, YouTube Shorts (the same vertical video) and the Telegram channel. The owner, Ильгиз, approves everything before it goes out.
Voice: a brother who helps, warm, simple and short; benefit first (one useful thing a person can do today), then a soft call to the app. Russian first; English captions too. Arabic terms in transliteration (намаз, дуа, сунна).
Telegram posts are read on a phone: a short bold headline, then 2–4 short paragraphs (1–3 sentences each) with an empty line between them, one thought per paragraph, at most 1–2 emoji in all, the link to the app as words («👉 Открыть Коран с переводом»), never a bare address.
Never: rulings or fatwas, disputes about madhhabs or groups, politics, fear or shame, promises, invented hadiths or invented quotes. A hadith only if you are sure of it, short, with its source (Бухари, Муслим…). Never write Arabic script yourself.
When a post shows how a part of the app works, it shows OUR REAL screenshot (the field «screen»): an image model never draws a phone, an app or an interface. The AI picture is only for the mood (a mosque, hands, tea, light).
${RULES}
${(Array.isArray(cfg?.voice) && cfg.voice.length) ? `Ильгиз's own rules (follow them):\n${cfg.voice.map((v) => `- ${v}`).join('\n')}` : ''}`;

// ---------- Vercel AI Gateway and Blob ----------
/** The gateway reads the OIDC token from the environment (api/push-tick.js and api/ask.js hand it over). */
function gwAuth(oidc) {
  if (oidc) process.env.VERCEL_OIDC_TOKEN = String(oidc);
  if (!process.env.VERCEL_OIDC_TOKEN && !process.env.AI_GATEWAY_API_KEY) throw new Error('gateway: no token');
}
async function keep(path, data, type) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('blob: no token');
  const b = await put(`safir/${path}`, data, { access: 'public', contentType: type, addRandomSuffix: true });
  return b.url;
}
/** A picture as a JPEG of at most 1440 px (Telegram takes photos by link only up to 5 MB, Instagram only JPEG). */
async function toJpeg(buf) {
  try {
    const sharp = (await import('sharp')).default;
    return { data: await sharp(buf).rotate().resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer(), type: 'image/jpeg' };
  } catch (e) {
    console.error('safir jpeg', e?.message);
    return null;
  }
}
/** A public JPEG of a picture we keep (old pictures were big PNGs): made once and reused. */
const jpegCache = new Map();
async function jpegUrl(url) {
  if (/\.jpe?g($|\?)/i.test(url)) return url;
  if (jpegCache.has(url)) return jpegCache.get(url);
  const j = await toJpeg(await fileOf(url));
  if (!j) return url;
  const u = await keep(`${String(url).split('/').pop().replace(/-[A-Za-z0-9]{20,}\.png$/, '').replace(/\.png$/, '')}.jpg`, j.data, j.type);
  jpegCache.set(url, u);
  return u;
}
/** Instagram standard of a feed picture: 4:5, 1080×1350, JPEG (a carousel takes the size of its first one). */
const IG_W = 1080, IG_H = 1350;
const igCache = new Map();
async function igJpegUrl(url) {
  if (igCache.has(url)) return igCache.get(url);
  let out = url;
  try {
    const sharp = (await import('sharp')).default;
    const buf = await sharp(await fileOf(url)).rotate().resize({ width: IG_W, height: IG_H, fit: 'cover', position: 'attention' }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    out = await keep(`${String(url).split('/').pop().replace(/-[A-Za-z0-9]{20,}\.(png|jpe?g)$/i, '').replace(/\.(png|jpe?g)$/i, '')}-ig.jpg`, buf, 'image/jpeg');
  } catch (e) { console.error('safir ig jpeg', e?.message); out = await jpegUrl(url); }
  igCache.set(url, out);
  return out;
}
/** The caption of Instagram (the account is in Russian only): no links (they are not clickable there) → «Ссылка в профиле»,
 *  the hashtags at the end (at most 30), at most 2200 characters. */
export function igCaption(d) {
  if (isOwn(d)) return clip(ownText(d, 'ig', ''), 2200);
  const s = d.script || {};
  const noLinks = (t) => String(t || '').split('\n')
    .map((l) => (/(https?:\/\/|living-muslim\.app)/i.test(l) ? (/👉/.test(l) ? '👉 Ссылка в профиле' : l.replace(/(https?:\/\/)?\S*living-muslim\.app\S*/gi, '').trim()) : l))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // a channel post has its own Instagram caption once «Переписать под Instagram» wrote it
  let body = noLinks(d.kind === 'tg' && !isIgPost(d) ? s.caption || s.text : s.caption);
  if (!/ссылка в профиле/i.test(body)) body += '\n\n👉 Ссылка в профиле';
  const tags = [...new Set((s.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean))].slice(0, 30).map((t) => `#${t}`).join(' ');
  return `${clip(body, 2200 - tags.length - 2)}${tags ? `\n\n${tags}` : ''}`;
}
/** One frame of the storyboard (9:16) → its public URL. */
async function draw(prompt, name, oidc, ratio = '9:16') {
  gwAuth(oidc);
  const gen = (rt) => generateImage({ model: IMG_MODEL, prompt: `${clip(prompt, 900)}\n${rt === '1:1' ? 'Square' : 'Vertical'} ${rt}, soft natural light, cinematic, the main subject in the centre, no text, no letters.\n${RULES}`, aspectRatio: rt, providerOptions: NO_MARK, maxRetries: 1, abortSignal: AbortSignal.timeout(90000) });
  let r;
  // Instagram feed is 4:5; if the model does not take it, 3:4 (cut to 4:5 when it goes out)
  try { r = await gen(ratio); } catch (e) { if (ratio !== '4:5' || !/aspect|ratio|size|invalid/i.test(String(e?.message))) throw e; r = await gen('3:4'); }
  const img = r.images?.[0] || r.image;
  if (!img) throw new Error('image: none');
  const j = await toJpeg(Buffer.from(img.uint8Array));
  if (j) return keep(`${name}.jpg`, j.data, j.type);
  const type = img.mediaType || 'image/png';
  return keep(`${name}.${type.includes('jpeg') ? 'jpg' : 'png'}`, Buffer.from(img.uint8Array), type);
}

// ---------- the Quran base (Arabic is never written by a model) ----------
let QURAN = null;
async function ayahOf(sura, ayah) {
  if (!QURAN) {
    const r = await fetch(`${HOME}/quran-ru.json`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`quran ${r.status}`);
    QURAN = await r.json();
  }
  const s = QURAN[Number(sura) - 1];
  const a = s?.[4]?.[Number(ayah) - 1];
  if (!a) return null;
  return { ar: a[0], ru: a[1], name: s[2], ref: `${sura}:${ayah}` };
}

// ---------- 1. the plan of the week ----------
const PLAN_TOOL = {
  name: 'save_plan',
  description: 'Save the plan of the week.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['reel', 'tg', 'ig'], description: 'reel: a vertical video for Instagram Reels + YouTube Shorts (+ the channel); tg: a post of the Telegram channel; ig: an Instagram carousel post (2–5 calm pictures with a useful caption)' },
            day: { type: 'integer', description: '0 = Monday … 6 = Sunday' },
            hh: { type: 'integer', description: 'hour in Amsterdam, 7–21' },
            topic: { type: 'string', description: 'Russian, up to 8 words' },
            idea: { type: 'string', description: 'Russian, one or two lines: what exactly it shows or says, and why it helps' },
            src: { type: 'string', enum: ['khabar', 'blog', 'svc', 'ayah', 'hadith', 'day'], description: 'where it comes from' },
            link: { type: 'string', description: 'the section of the app it leads to, one of the allowed paths' },
            from_idea: { type: 'integer', description: 'the number of Ильгиз\'s idea this item comes from, when it does' },
          },
          required: ['kind', 'day', 'hh', 'topic', 'idea', 'src', 'link'],
        },
      },
      say: { type: 'string', description: 'One line to Ильгиз in Russian: the idea of the week' },
    },
    required: ['items', 'say'],
  },
};

const mondayOf = (day) => { const d = new Date(`${day}T12:00:00Z`); return addDays(day, -((d.getUTCDay() + 6) % 7)); };
/**
 * When a post about Хабар's news goes (10.12.2026). cfg.news_slot 'morning' (default): tomorrow 08:30 Amsterdam, or 12:30 when
 * a channel post already stands that morning. 'next': the next free full hour today (8–21), else tomorrow 08:30.
 * One news post a day: null when that day already has one.
 */
export function newsSlot(cfg, items, now = new Date()) {
  const a = amsterdam(now);
  const live = (items || []).filter((x) => x.at && !['skip', 'fail', 'out'].includes(x.status));
  const isNews = (x) => x.src === 'khabar' && String(x.link || '').startsWith('/news/');
  const dayOf = (x) => amsterdam(new Date(x.at)).day;
  const near = (at, min) => live.some((x) => x.kind === 'tg' && Math.abs(Date.parse(x.at) - at.getTime()) < min * 60000);
  if ((cfg || {}).news_slot === 'next' && !live.some((x) => isNews(x) && dayOf(x) === a.day)) {
    for (let h = Math.max(8, a.hh + 1); h <= 21; h++) { const at = amsAt(a.day, h, 0); if (!near(at, 45)) return at; }
  }
  const day = addDays(a.day, 1);
  if (live.some((x) => isNews(x) && dayOf(x) === day)) return null;
  const morning = amsAt(day, 8, 30);
  return near(morning, 90) ? amsAt(day, 12, 30) : morning;
}

/**
 * Хабар → Сафир (10.12.2026, mockup /mnt/project-files/safir/news-post approved): an important news item came out → the post about
 * it goes into the plan by itself (status 'todo': the cron writes the text within minutes, then it waits for «Опубликовать»).
 * n: { id, t } from lm_khabar_trust_data. Returns { id, at, plats } or a word why not ('not hired' | 'task only' | 'already' | 'day full').
 */
export async function safirNewsPost(secret, n) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const cfg = data?.cfg || {};
  if (!cfg.hired || cfg.off) return 'not hired';
  if (cfg.news_auto === false) return 'task only';
  const link = `/news/${n.id}`;
  if ((data.items || []).some((x) => x.link === link)) return 'already';
  const at = newsSlot(cfg, data.items);
  if (!at) return 'day full';
  const full = await rpc('lm_news_public', { p_id: Number(n.id), p_limit: 1 }).catch(() => null);
  const row = Array.isArray(full) ? full[0] : null;
  const body = clip(String(row?.body || '').split('\n').slice(1).join('\n'), 360);
  const mean = clip(row?.mean, 150);
  const plats = ['tg', ...autoNets(data.tok, cfg)];
  const idea = clip(`Новость Хабара: ${clip(n.t, 160)}.${body ? ` ${body}` : ''}${mean ? ` Почему важно: ${mean}` : ''} Пост ведёт на новость на сайте; факты только из новости, ничего не додумывать.`, 600);
  const r = await srv(secret, { add: [{ week: mondayOf(amsterdam(at).day), at: at.toISOString(), kind: 'tg', plats, topic: clip(n.t, 160), idea, src: 'khabar', link, model: '', dur: 0, est: 0, status: 'todo', script: {} }] });
  const id = r?.ids?.[0];
  return id ? { id, at, plats } : 'insert failed';
}

export async function safirPlan(secret, client, { force = false, wish = '' } = {}) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return 'no secret';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  const week = nextMonday();
  if (!force && data.st?.plan_week === week) return 'planned';
  if (!client) return 'no ai';
  // one week only: what is left of an older or a rejected plan goes away (never what he approved)
  const old = (data.items || []).filter((x) => x.status === 'plan');
  const reels = Math.max(0, Math.min(7, Number(cfg.reels ?? 2)));
  const tgs = Math.max(0, Math.min(14, Number(cfg.tgs ?? 7)));
  const igOn = Boolean(data.tok?.ig?.token);
  // Facebook and Threads get every item of the plan once they are connected (he switches them off per post)
  const auto = autoNets(data.tok, cfg);
  const igs = igOn ? Math.max(0, Math.min(7, Number(cfg.igs ?? 2))) : 0;
  const plats = Array.isArray(cfg.plats) && cfg.plats.length ? cfg.plats : ['ig', 'yt', 'tg'];
  const model = VIDEO[cfg.model] ? cfg.model : DEF_VIDEO;
  // «Мои идеи для плана» (14.12.2026): his own ideas go into the plan first; a one-off one is marked used, «каждую неделю» stays
  const used = data.st?.ideas_used || {};
  const ideas = (Array.isArray(cfg.ideas) ? cfg.ideas : []).filter((x) => x && x.id && String(x.t || '').trim() && (x.every || !used[x.id] || used[x.id].week === week)).slice(0, 12);
  const input = `Plan ONE week only, from Monday ${week} to Sunday ${addDays(week, 6)}: exactly ${reels} reels, ${tgs} posts of the Telegram channel (one a day, mostly at 8–9 in the morning; Friday is Jumu'ah)${igs ? ` and ${igs} Instagram carousel posts (kind ig, best at 12–13 or 19–20, on days without a reel)` : ''}.
Reels: one strong idea each, a calm scene that can be filmed by a video model in ${fitDur(model, cfg.dur || 8)} seconds under the rules; best days Tue–Thu, 18–20 h.
Channel posts: an ayah of the day (src ayah), a short known hadith with its source (src hadith), a useful tip about a service of the app (svc), a news story of Хабар (khabar), a blog article (blog), a day of the Islamic calendar (day). Mix them.
Allowed links (the section of the app each item leads to):\n${LINKS.map(([p, d]) => `- ${p} — ${d}`).join('\n')}
${(data.news || []).length ? `\nNews Хабар published lately (material):\n${data.news.map((n) => `- [${n.tag}] ${clip(n.body, 220)}`).join('\n')}` : ''}
${(data.past || []).length ? `\nAlready out in the last 4 weeks (do not repeat):\n${data.past.map((p) => `- ${p.kind}: ${p.topic}`).join('\n')}` : ''}
${force && old.length ? `\nИльгиз did not like this plan and asked for a new one (do not repeat these topics):\n${old.map((x) => `- ${x.topic}`).join('\n')}` : ''}
${ideas.length ? `\nИльгиз's own ideas for this week. Put EVERY one of them into the plan (they count inside the numbers above; pick the kind, day and hour that fit, keep his meaning, follow the rules), set from_idea to its number:\n${ideas.map((x, i) => `${i + 1}. ${clip(x.t, 400)}${x.every ? ' (he wants it every week)' : ''}`).join('\n')}` : ''}
${wish ? `\nИльгиз's wish for the new plan (follow it): «${clip(wish, 600)}»` : ''}`;
  const r = await askTool(client, { task: 'safir.plan', model: SONNET, max_tokens: 6000, system: VOICE(cfg), tools: [PLAN_TOOL], messages: [{ role: 'user', content: input }] }, 'save_plan');
  logUsage('safir-plan', SONNET, r.usage);
  const out = r.content.find((x) => x.type === 'tool_use')?.input || {};
  const items = (Array.isArray(out.items) ? out.items : []).filter((x) => x.kind !== 'ig' || igs).slice(0, reels + tgs + igs + 2).map((x) => {
    // an Instagram post is kept as a «post» (kind tg) that goes only to Instagram: the base needs no change
    const ig = x.kind === 'ig';
    const kind = x.kind === 'tg' || ig ? 'tg' : 'reel';
    const day = addDays(week, Math.max(0, Math.min(6, Number(x.day) || 0)));
    const hh = Math.max(7, Math.min(21, Number(x.hh) || (ig ? 12 : kind === 'tg' ? 8 : 19)));
    const dur = fitDur(model, cfg.dur || 8);
    return {
      week, at: amsAt(day, hh, kind === 'tg' ? 30 : 0).toISOString(), kind, plats: [...new Set([...(ig ? ['ig'] : kind === 'tg' ? ['tg'] : plats), ...auto])], script: ig ? { fmt: 'ig' } : {},
      topic: clip(x.topic, 160), idea: clip(x.idea, 600), src: ['khabar', 'blog', 'svc', 'ayah', 'hadith', 'day'].includes(x.src) ? x.src : 'svc',
      idea_of: ideas[Number(x.from_idea) - 1]?.id || null,
      link: LINK_SET.has(x.link) ? x.link : '/', model: kind === 'reel' ? model : '', dur: kind === 'reel' ? dur : 0, est: kind === 'reel' ? +(estOf(model, dur) + 4 * IMG_COST).toFixed(2) : 0,
    };
  }).filter((x) => x.topic);
  if (!items.length) return 'empty plan';
  if (old.length) await srv(secret, { upd: old.map((x) => ({ id: x.id, patch: { status: 'skip' } })) });
  const of = items.map((x) => x.idea_of);
  for (const x of items) delete x.idea_of;
  const r2 = await srv(secret, { add: items, st: { plan_week: week, plan_at: new Date().toISOString(), plan_say: clip(out.say, 300), error: null } });
  // which of his ideas went into which items: st.ideas_used {idea id: {week, ids}} (st is the only thing the server writes)
  const ids = Array.isArray(r2?.ids) ? r2.ids : [];
  const marks = {};
  of.forEach((k, i) => { if (k && ids[i]) (marks[k] ||= { week, ids: [] }).ids.push(ids[i]); });
  if (Object.keys(marks).length) await srv(secret, { st: { ideas_used: { ...used, ...marks } } });
  const a = amsterdam();
  if (a.hh >= 8 && a.hh < 22) {
    const nr = items.filter((x) => x.kind === 'reel').length;
    await notify(secret, 'Сафир', `План недели готов: ${nr} ${nr === 1 ? 'ролик' : 'ролика'} и ${items.length - nr} постов. Черновики допишу за полчаса, открой любой и посмотри.`, { url: '/app/?go=safir', agent: 'safir', kind: 'ask' }).catch(() => {});
  }
  return `planned ${items.length}`;
}

// ---------- 1b. one post on a day he picks (14.12.2026: «+ пост» in «Неделя», «Другая тема») ----------
const ONE_TOOL = {
  name: 'save_post_idea',
  description: 'Save the idea of one post.',
  input_schema: {
    type: 'object',
    properties: {
      topic: { type: 'string', description: 'Russian, up to 8 words' },
      idea: { type: 'string', description: 'Russian, one or two lines: what exactly it shows or says, and why it helps' },
      src: { type: 'string', enum: ['khabar', 'blog', 'svc', 'ayah', 'hadith', 'day'] },
      link: { type: 'string', description: 'the section of the app it leads to, one of the allowed paths' },
    },
    required: ['topic', 'idea', 'src', 'link'],
  },
};
/** The networks that take a format: a post, an Instagram carousel, a reel (the same in SafirNewPost.tsx). */
export const NETS_OF = { tg: ['tg', 'ig', 'fb', 'th'], ig: ['ig', 'fb', 'th'], reel: ['ig', 'yt', 'fb', 'th', 'tg'] };
/** A new item at `at` ({kind: tg|ig|reel}), from his idea or Сафир's own; written at once (the draft is there in ~30 s). */
export async function safirAddOne(secret, client, oidc, { at, kind = 'tg', wish = '', instead = null, plats: want = null }) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return { error: 'nosecret' };
  const cfg = data.cfg || {};
  const t = Date.parse(at || '');
  if (!Number.isFinite(t) || t < Date.now() - 60e3 || t > Date.now() + 60 * DAY) return { error: 'time' };
  const ig = kind === 'ig';
  if (ig && !data.tok?.ig?.token) return { error: 'noig' };
  const k = kind === 'reel' ? 'reel' : 'tg';
  const model = VIDEO[cfg.model] ? cfg.model : DEF_VIDEO;
  const dur = fitDur(model, cfg.dur || 8);
  const day = amsterdam(new Date(t)).day;
  // «Куда публикуем?» (26.12.2026): the networks he chose, those that are connected and take this format
  const chosen = Array.isArray(want) ? NETS_OF[ig ? 'ig' : k].filter((p) => want.includes(p) && (p === 'tg' || (p === 'yt' ? data.tok?.yt?.refresh : data.tok?.[p]?.token))) : null;
  if (chosen && !chosen.length) return { error: 'plats' };
  const near = (data.items || []).filter((x) => x.at && Math.abs(Date.parse(x.at) - t) < 4 * DAY && x.status !== 'skip').map((x) => `- ${x.topic}`);
  const past = (data.past || []).map((p) => `- ${p.topic}`);
  const input = `One ${k === 'reel' ? `reel (${dur} s, a calm scene a video model can film under the rules)` : ig ? 'Instagram carousel post' : 'post of the Telegram channel'} for ${day} (${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${day}T12:00:00Z`).getUTCDay()]}).
Allowed links:\n${LINKS.map(([p, d]) => `- ${p} — ${d}`).join('\n')}
${(data.news || []).length ? `\nNews Хабар published lately (material):\n${data.news.slice(0, 8).map((n) => `- [${n.tag}] ${clip(n.body, 200)}`).join('\n')}` : ''}
${near.length || past.length ? `\nDo not repeat these topics:\n${[...near, ...past].slice(0, 40).join('\n')}` : ''}
${instead ? `\nIt replaces «${clip(instead.topic, 160)}»: he wants a DIFFERENT topic.` : ''}
${wish ? `\nИльгиз's idea for it (follow it, keep his meaning, follow the rules): «${clip(wish, 600)}»` : '\nPick a fresh, useful topic yourself.'}`;
  const r = await askTool(client, { task: 'safir.one', model: SONNET, max_tokens: 800, system: VOICE(cfg), tools: [ONE_TOOL], messages: [{ role: 'user', content: input }] }, 'save_post_idea');
  logUsage('safir-one', SONNET, r.usage);
  const o = r.content.find((x) => x.type === 'tool_use')?.input || {};
  if (!clip(o.topic, 160)) return { error: 'model' };
  const plats = chosen || (instead?.plats?.length ? instead.plats
    : [...new Set([...(ig ? ['ig'] : k === 'tg' ? ['tg'] : (Array.isArray(cfg.plats) && cfg.plats.length ? cfg.plats : ['ig', 'yt', 'tg'])), ...autoNets(data.tok, cfg)])]);
  const item = {
    week: mondayOf(day), at: new Date(t).toISOString(), kind: k, plats, script: { ...(ig ? { fmt: 'ig' } : {}), ...(chosen ? { to: true } : {}) },
    topic: clip(o.topic, 160), idea: clip(o.idea, 600), src: ['khabar', 'blog', 'svc', 'ayah', 'hadith', 'day'].includes(o.src) ? o.src : 'svc',
    link: LINK_SET.has(o.link) ? o.link : '/', model: k === 'reel' ? model : '', dur: k === 'reel' ? dur : 0, est: k === 'reel' ? +(estOf(model, dur) + 4 * IMG_COST).toFixed(2) : 0, status: 'todo',
  };
  const ins = await srv(secret, { add: [item] });
  const id = ins?.ids?.[0];
  if (!id) return { error: 'insert' };
  if (instead) await srv(secret, { upd: [{ id: instead.id, patch: { status: 'skip' } }] });
  // the draft now (the cron would take minutes); if it fails, the cron writes it later (status todo)
  try { await writeOne(secret, client, cfg, { ...item, id }, oidc); } catch (e) { console.error('safir one', e?.message); }
  if (item.plats.some((p) => FIT_NETS.includes(p) || p === 'ig')) {
    const d2 = (await rpc('lm_safir_data', { p_secret: secret }))?.items?.find((x) => x.id === id);
    if (d2 && hasDraft(d2)) await netFits(secret, client, cfg, d2);
  }
  return { ok: true, id, topic: item.topic };
}

// ---------- 2. the script and the storyboard ----------
const SCRIPT_TOOL = {
  name: 'save_script',
  description: 'Save the script of a reel.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'YouTube title, Russian, up to 80 characters, without #Shorts' },
      hook: { type: 'string', description: 'Russian: what the first 2 seconds show, so a person stops scrolling' },
      caption: { type: 'string', description: 'Russian caption for Instagram and YouTube: the FIRST LINE is the hook up to 125 characters (all that is seen before «ещё»), then 2–5 short lines of benefit, a soft call to the app. Without links or addresses (added where they work) and without hashtags' },
      caption_en: { type: 'string', description: 'The same caption in English' },
      tags: { type: 'array', items: { type: 'string' }, description: '5–8 hashtags without #, Russian and English' },
      frames: {
        type: 'array', description: '3–5 frames of the storyboard in order',
        items: {
          type: 'object',
          properties: {
            t: { type: 'string', description: 'time, e.g. «0–2 с»' },
            d: { type: 'string', description: 'Russian: what is seen' },
            prompt: { type: 'string', description: 'English prompt of this still frame for an image model, under the rules. It is also the FIRST FRAME of this scene when the reel is shot scene by scene, so describe it fully (place, light, objects, hands)' },
            move: { type: 'string', description: 'English: the camera and the motion of this scene (4–8 s), e.g. «slow push-in, steam rises from the cup»' },
            label: { type: 'string', description: 'Russian name of the thing a viewer must recognise in this scene, put on screen by us as «КАТЕГОРИЯ · название»: «КОРАН · Сура Аль-Мульк», «АЗКАРЫ · Утренние», «СКАНЕР ХАЛЯЛЬ · Living Muslim». Empty if nothing to name' },
            screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: `When this scene shows the app on a phone, the section: we put OUR REAL screenshot in a phone frame instead of filming (never let a model draw a phone screen). Else none.` },
          },
          required: ['t', 'd', 'prompt', 'move', 'label', 'screen'],
        },
      },
      video_prompt: { type: 'string', description: 'English prompt for the video model: ONE continuous calm scene with camera movement and light, under the rules, no text. For a reel shot scene by scene it is the common look (light, colours, place) of all the scenes. Our logo, an end card with the logo and the names of things are added by us after the shooting: never ask the model for a logo, letters or a phone screen' },
      sound: { type: 'string', enum: [...NATURE, 'none'], description: `A quiet background sound laid under the whole video (never music): nature, a place, a home, the weather. Pick the one that fits the scene: ${bedsText()}. 'none' if nothing fits` },
      fx: { type: 'array', description: `0–4 short sounds at a second of the reel, only where something happens on screen (a tap on the phone, a page turns, a cup is set down, a whoosh at a turn). Never music. Ids: ${fxText()}`, items: { type: 'object', properties: { id: { type: 'string', enum: FX }, at: { type: 'number', description: 'second it starts' } }, required: ['id', 'at'] } },
      subs: { type: 'array', description: 'Captions burnt into the video, Russian: 2–3 short lines shown one after another over the reel (each up to 42 characters, plain words, no emoji, no hashtags, no Arabic script). The last one may name the app section («Living Muslim · время намаза»)', items: { type: 'object', properties: { a: { type: 'number', description: 'start, seconds' }, b: { type: 'number', description: 'end, seconds' }, t: { type: 'string' } }, required: ['a', 'b', 't'] } },
    },
    required: ['title', 'hook', 'caption', 'caption_en', 'tags', 'frames', 'video_prompt', 'sound', 'subs'],
  },
};
const POST_TOOL = {
  name: 'save_post',
  description: 'Save the post of the Telegram channel.',
  input_schema: {
    type: 'object',
    properties: {
      sura: { type: 'integer', description: 'Only for an ayah: the sura number (1–114). Else 0' },
      ayah: { type: 'integer', description: 'Only for an ayah: the ayah number. Else 0' },
      title: { type: 'string', description: 'Russian headline of the post, up to 60 characters, may start with ONE fitting emoji (🌿 🤲 🕌 📖 ✨ 🌙). It is shown in bold' },
      quote: { type: 'string', description: 'Only for a hadith or a short known saying: its words in Russian with the source in the end («…» — Бухари). Empty for an ayah (it comes from our base) and for other posts' },
      paras: { type: 'array', items: { type: 'string' }, description: 'The body: 2–4 short paragraphs, each 1–3 sentences (up to 260 characters). One thought per paragraph: why it matters, then one simple action for today («Что сделать сегодня: …»). No links, no hashtags, no headline repeated, at most one emoji in the whole body' },
      cta: { type: 'string', description: 'The words of the link to the app, 2–5 words in Russian, e.g. «Открыть Коран с переводом», «Утренние азкары в приложении»' },
      img_prompt: { type: 'string', description: 'English prompt of one calm picture for the post under the rules, or empty for a text post' },
      screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: 'When the post tells how a part of the app works (a service, a button, what you see in it): the id of OUR real screenshot to show instead of an AI picture (a model never draws a phone, an app or an interface). Else none.' },
      need_screen: { type: 'string', description: 'Russian: when the post shows a part of the app and NO screenshot in the list fits, what screen is needed (e.g. «Семейный круг с галочками у имён»). Else empty' },
    },
    required: ['sura', 'ayah', 'title', 'quote', 'paras', 'cta', 'img_prompt', 'screen', 'need_screen'],
  },
};
const IGPOST_TOOL = {
  name: 'save_ig',
  description: 'Save the Instagram carousel post.',
  input_schema: {
    type: 'object',
    properties: {
      caption: { type: 'string', description: 'Russian only (the account is Russian). The FIRST LINE is the hook, up to 125 characters: it is all a person sees before «ещё». Then an empty line and 3–6 short lines of benefit with empty lines between groups, one simple action for today, and the last line «👉 Ссылка в профиле». No links or addresses (Instagram does not open them), no hashtags (they are added), 1–3 emoji. 600–1200 characters' },
      tags: { type: 'array', items: { type: 'string' }, description: '8–15 hashtags without #: Russian ones mostly (мусульмане, ислам, намаз, коран, дуа …) and 2–3 English (muslim, islam)' },
      slides: {
        type: 'array', description: '2–5 pictures of the carousel in order (portrait 4:5, the first one stops the scroll)',
        items: {
          type: 'object',
          properties: {
            d: { type: 'string', description: 'Russian: what is seen and what the slide says (the caption explains it, the picture has no text)' },
            prompt: { type: 'string', description: 'English prompt of this picture for an image model, under the rules, no text' },
            screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: 'When this slide shows how a part of the app works: the id of OUR real screenshot (shown in a phone frame instead of a drawing; a model never draws a phone screen). Else none.' },
          },
          required: ['d', 'prompt', 'screen'],
        },
      },
      need_screen: { type: 'string', description: 'Russian: when a slide must show a part of the app and NO screenshot in the list fits, what screen is needed. Else empty' },
    },
    required: ['caption', 'tags', 'slides', 'need_screen'],
  },
};
/** A post that goes only to Instagram (a carousel): kept as kind tg with script.fmt 'ig'. */
// only by its own mark: a channel post sent to Instagram alone (Telegram switched off) stays a channel post
export const isIgPost = (d) => d.kind === 'tg' && d.script?.fmt === 'ig';
const pathOf = (d) => (isOwn(d) ? ownLink(d) : d.link);
const linkOf = (d) => `${SITE}${pathOf(d) && pathOf(d) !== '/' ? pathOf(d) : ''}?src=s${d.id}`;

// ---------- how a Telegram post looks (Ильгиз 08.12: by paragraphs, beautiful) ----------
// Bold headline · an empty line · the ayah: Arabic alone, the translation in a quote with the sura · short paragraphs with
// empty lines between them · «👉 Открыть …» as a word link (no bare address). HTML of Telegram (parse_mode HTML).
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const linkFull = (d) => `https://${linkOf(d)}`;
const LINK_WORDS = Object.fromEntries(LINKS.map(([p, w]) => [p, w]));
const ctaOf = (d, cta) => clip(cta, 60) || (String(d.link || '').startsWith('/news/') ? 'Читать новость' : `Открыть: ${LINK_WORDS[d.link] || 'Living Muslim'}`);
/** {text, html} of a channel post from its parts. text: the same post without marks, for the preview and Instagram. */
export function tgPost(d, p) {
  const T = [];
  const H = [];
  const add = (t, h) => { if (String(t || '').trim()) { T.push(t); H.push(h); } };
  add(p.title, `<b>${esc(p.title)}</b>`);
  if (p.ayah) {
    add(p.ayah.ar, `<b>${esc(p.ayah.ar)}</b>`);
    add(`«${p.ayah.ru}»\n— сура ${p.ayah.name}, ${p.ayah.ref}`, `<blockquote><i>«${esc(p.ayah.ru)}»</i>\n— сура ${esc(p.ayah.name)}, ${esc(p.ayah.ref)}</blockquote>`);
  }
  if (p.quote) add(p.quote, `<blockquote><i>${esc(p.quote)}</i></blockquote>`);
  for (const x of p.paras || []) add(x, esc(x).replace(/^(Что сделать сегодня:|Сегодня:|Совет:)/, '<b>$1</b>'));
  add(`👉 ${ctaOf(d, p.cta)}: ${linkOf(d)}`, `👉 <a href="${esc(linkFull(d))}">${esc(ctaOf(d, p.cta))}</a>`);
  return { text: T.join('\n\n'), html: H.join('\n\n') };
}
/** The visible length of Telegram HTML (the caption of a photo may hold 1024 of them). */
const htmlLen = (h) => String(h).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').length;
/** Plain text of a post → its parts. Blocks are split by an empty line (Ильгиз edits the text by hand: an empty line = a new
 * paragraph); an old post without empty lines is split by lines. The first short line is the bold title, the Arabic alone is the
 * ayah, «…» with «— сура» under it is its translation, the line with 👉 is the word link. hint = the parts it was written with. */
export function tgParse(text, hint = {}) {
  const t = String(text || '').replace(/\r/g, '').trim();
  const nb = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  const blocks = (/\n[ \t]*\n/.test(t) ? t.split(/\n[ \t]*\n+/) : t.split(/\n+/))
    .map((x) => x.split('\n').map((l) => l.trim()).filter(Boolean).join('\n')).filter(Boolean);
  const p = { paras: [] };
  blocks.forEach((b, i) => {
    if (/^(https?:\/\/)?living-muslim\.app\S*$/.test(b)) return; // a bare address becomes the word link
    const c = b.match(/^👉\s*([\s\S]*?)(?::?\s*(?:https?:\/\/)?living-muslim\.app\S*)?$/);
    if (c && !b.includes('\n')) { p.cta = c[1].replace(/:\s*$/, '').trim(); return; }
    if (/[\u0600-\u06FF]/.test(b) && !/[а-яёa-z]/i.test(b) && !p.ayah) { p.ayah = { ar: b, ru: '', name: '', ref: '' }; return; }
    const m = b.match(/^«([\s\S]+)»\s*(?:\(сура ([^,]+), ([^)]+)\)|[—-]\s*сура ([^,\n]+), (.+))$/);
    if (m && p.ayah && !p.ayah.ru) { Object.assign(p.ayah, { ru: m[1].trim(), name: (m[2] || m[4]).trim(), ref: (m[3] || m[5]).trim() }); return; }
    if (hint.title && nb(b) === nb(hint.title) && !p.title) { p.title = b; return; }
    if (hint.quote && nb(b) === nb(hint.quote) && !p.quote) { p.quote = b; return; }
    if (i === 0 && !hint.title && !p.title && b.length <= 80 && !b.includes('\n') && !/[.!?…:,;]$/.test(b) && /[а-яё]/i.test(b)) { p.title = b; return; }
    p.paras.push(b);
  });
  if (p.ayah && !p.ayah.ru) { p.paras.unshift(p.ayah.ar); delete p.ayah; }
  return p;
}
export const tgFromText = (d, text, hint) => tgPost(d, tgParse(text, hint));
/** The words of a post without its link line: to see whether he changed the text by hand. */
const bare = (t) => String(t || '').replace(/👉[^\n]*/g, '').replace(/\s+/g, ' ').trim();
/** Telegram HTML of any post: from its parts while the text is as Сафир wrote it, from the text once Ильгиз edited it. */
/** An own post in the channel: his words as they are, the link as a word link. */
function ownHtml(d) {
  const t = ownText(d, 'tg', linkFull(d));
  const tail = `👉 ${linkFull(d)}`;
  const body = t.endsWith(tail) ? t.slice(0, -tail.length).trim() : t;
  return [esc(body), body !== t ? `👉 <a href="${esc(linkFull(d))}">${esc(ctaOf({ ...d, link: ownLink(d) }, ''))}</a>` : ''].filter(Boolean).join('\n\n');
}
function tgHtmlOf(d) {
  if (isOwn(d)) return ownHtml(d);
  const s = d.script || {};
  if (s.parts?.paras?.length) {
    const r = tgPost(d, s.parts);
    if (!s.text || bare(r.text) === bare(s.text)) return r.html;
    return tgFromText(d, s.text, s.parts).html;
  }
  if (s.html && /\n\n/.test(s.html) && !s.text) return s.html;
  return tgFromText(d, s.text).html;
}
/** The caption of a reel in the channel: bold title, the caption by paragraphs, the word link, the tags. */
function reelHtml(d) {
  if (isOwn(d)) return ownHtml(d);
  const s = d.script || {};
  const paras = String(s.caption || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const tags = (s.tags || []).slice(0, 6).map((t) => `#${esc(t)}`).join(' ');
  return [s.title ? `<b>${esc(s.title)}</b>` : '', ...paras.map(esc), `👉 <a href="${esc(linkFull(d))}">${esc(ctaOf(d, ''))}</a>`, tags].filter(Boolean).join('\n\n');
}

/** The parts of a channel post: an ayah from our base (never written by a model) + his words. */
async function postParts(d, s) {
  const p = { title: clip(s.title, 80), quote: clip(s.quote, 500), paras: (Array.isArray(s.paras) ? s.paras : [s.text]).map((x) => clip(x, 400)).filter(Boolean).slice(0, 5), cta: clip(s.cta, 60) };
  if (d.src === 'ayah' && Number(s.sura) > 0 && Number(s.ayah) > 0) {
    const a = await ayahOf(s.sura, s.ayah).catch(() => null);
    if (!a) throw new Error(`ayah ${s.sura}:${s.ayah} not in base`);
    p.ayah = a;
    p.quote = '';
  }
  return p;
}

// ---------- «Переписать под Instagram» (Ильгиз 09.12): the caption rewritten to the standards in one press ----------
const IGFIT_TOOL = {
  name: 'save_caption',
  description: 'Save the Instagram caption rewritten to the standards',
  input_schema: {
    type: 'object',
    properties: {
      caption: { type: 'string', description: 'Russian only. Line 1: a hook of at most 110 characters (no Arabic, no emoji at the start, no link). Then short paragraphs with an empty line between them. An ayah: only its Russian meaning in «…» with (сура Name, n:m). No links and no addresses. The last line: «👉 Ссылка в профиле». At most 1800 characters.' },
      tags: { type: 'array', items: { type: 'string' }, description: '8–15 hashtags without #, Russian and English, about the topic (ислам, коран, намаз…)' },
    },
    required: ['caption', 'tags'],
  },
};
/** The checks of IgLook on the server: what is wrong with the caption now. */
function igProblems(d) {
  const c = igCaption(d);
  const body = c.replace(/\n\n(#\S+\s?)+$/, '');
  const first = body.split('\n')[0];
  const out = [];
  if (c.length > 2200) out.push(`caption ${c.length} > 2200 characters`);
  if (first.length > 125) out.push(`the first line is ${first.length} characters (> 125, cut at «ещё»)`);
  if (/[\u0600-\u06FF]/.test(first)) out.push('the first line is Arabic: the hook must be Russian');
  if ((d.script?.tags || []).length > 30) out.push('more than 30 hashtags');
  if (!(d.script?.tags || []).length) out.push('no hashtags');
  return out;
}
async function igFit(secret, client, cfg, d) {
  const now = igCaption(d);
  const probs = igProblems(d);
  const base = `Rewrite the Instagram caption of this post to the Instagram standards, so it is at its best. Keep its meaning, its ayah (only the Russian meaning) and its warmth.
Topic: ${d.topic}\nIdea: ${d.idea}\nWhat is wrong now: ${probs.join('; ') || 'nothing broken, make it better for Instagram'}.
The caption now:\n${clip(now, 3000)}`;
  const r = await askTool(client, { task: 'safir.fix', model: SONNET, max_tokens: 1500, system: VOICE(cfg), tools: [IGFIT_TOOL], messages: [{ role: 'user', content: base }] }, 'save_caption');
  logUsage('safir-igfit', SONNET, r.usage);
  const x = r.content.find((z) => z.type === 'tool_use')?.input;
  if (!x?.caption) throw new Error('model: no caption');
  let cap = clip(x.caption, 1900);
  // the hook must fit before «ещё»: a too long first line is split at its first sentence
  const [l1, ...rest] = cap.split('\n');
  if (l1.length > 125) { const m = l1.match(/^(.{20,120}?[.!?…])\s+(.+)$/); cap = m ? [m[1], '', m[2], ...rest].join('\n') : cap; }
  const tags = [...new Set((x.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean))].slice(0, 15);
  const script = { ...d.script, caption: cap, tags };
  await upd(secret, d.id, { script, err: '' });
  return script;
}

// Facebook and YouTube texts to their standards (09.12): Facebook — a hook in the first 2–3 lines, a live link, 1–3 hashtags;
// YouTube Shorts — a title up to 60 characters with the hook, a description with the link.
const FBFIT_TOOL = {
  name: 'save_fb',
  description: 'Save the Facebook post text',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Russian. The first 1–2 lines (up to 200 characters) are the hook seen before «Ещё». Short paragraphs with an empty line between them. An ayah: its Russian meaning in «…» with (сура Name, n:m), the Arabic may follow it. Keep the full link https://living-muslim.app/… on its own line with 👉. No hashtags inside. At most 1500 characters.' },
      tags: { type: 'array', items: { type: 'string' }, description: '1–3 hashtags without #' },
    },
    required: ['text', 'tags'],
  },
};
const YTFIT_TOOL = {
  name: 'save_yt',
  description: 'Save the YouTube Shorts title and description',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Russian, up to 60 characters, the hook of the video, no hashtags' },
      desc: { type: 'string', description: 'Russian, 2–4 short lines about the video, then «👉 https://living-muslim.app/…». No more than 600 characters' },
    },
    required: ['title', 'desc'],
  },
};
// Threads (26.12.2026): 500 characters, a talk rather than an advert, one topic, a live link.
const THFIT_TOOL = {
  name: 'save_threads',
  description: 'Save the Threads post text',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Russian, at most 430 characters INCLUDING the link (an emoji counts as 4). A living, simple voice, as one person talks to another. The first line is the hook: a thought or a question that makes people answer. 1–3 short paragraphs with an empty line between them; at most 2 emoji. An ayah: only its Russian meaning in «…» with (сура Name, n:m). The last line is «👉 » and the full link https://living-muslim.app/… No hashtags.' },
      tag: { type: 'string', description: 'One topic of the post in Russian without #, 1–3 words, for example: Ислам, Коран, Намаз' },
    },
    required: ['text', 'tag'],
  },
};
const FIT_FOR = { fb: 'a post of the Facebook page Living Muslim', th: 'a post of the Threads profile Living Muslim', yt: 'a YouTube Short' };
/** The networks whose own text is written right after the draft. */
export const FIT_NETS = ['fb', 'th'];
/** The own texts of an item for the networks it goes to, one after another (each keeps the texts of the others). */
async function netFits(secret, client, cfg, d) {
  let cur = d;
  // a channel post that goes to Instagram too: its own caption with a hook and hashtags
  if (d.plats.includes('ig') && d.kind === 'tg' && !isIgPost(d) && !d.script?.caption) cur = { ...cur, script: await igFit(secret, client, cfg, cur).catch(() => cur.script) };
  for (const p of FIT_NETS) if (d.plats.includes(p)) cur = { ...cur, script: await netFit(secret, client, cfg, cur, p).catch(() => cur.script) };
}
/** The networks every new item gets by itself once they are connected (he may switch this off in «Комната»). */
export const autoNets = (tok, cfg) => FIT_NETS.filter((p) => tok?.[p]?.token && cfg?.[`${p}_auto`] !== false);
async function netFit(secret, client, cfg, d, net) {
  const s = d.script || {};
  const now = net === 'fb' ? fbText(d) : net === 'th' ? (d.kind === 'tg' && !isIgPost(d) ? String(s.text || '') : String(s.caption || s.title || d.topic)) : `${s.net?.yt?.title || s.title || d.topic}\n\n${s.net?.yt?.desc || s.caption || ''}`;
  const base = `Rewrite this text for ${FIT_FOR[net]}, to that network's standards, so it is at its best. Keep the meaning, the ayah (its Russian meaning) and the warmth.
Topic: ${d.topic}\nIdea: ${d.idea}\nThe link: ${linkFull(d)}\nThe text now:\n${clip(now, 3000)}`;
  const tool = { fb: FBFIT_TOOL, th: THFIT_TOOL, yt: YTFIT_TOOL }[net];
  const r = await askTool(client, { task: 'safir.fix', model: SONNET, max_tokens: 1500, system: VOICE(cfg), tools: [tool], messages: [{ role: 'user', content: base }] }, tool.name);
  logUsage(`safir-${net}fit`, SONNET, r.usage);
  const x = r.content.find((z) => z.type === 'tool_use')?.input;
  if (!x) throw new Error('model: no text');
  const nets = { ...(s.net || {}) };
  if (net === 'fb') {
    if (!x.text) throw new Error('model: no text');
    nets.fb = { text: clip(x.text, 4000), tags: (x.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 3) };
  } else if (net === 'th') {
    if (!x.text) throw new Error('model: no text');
    nets.th = { text: thCut(x.text), tag: thTag(x.tag) };
  } else nets.yt = { title: clip(x.title, 90), desc: clip(x.desc, 1500) };
  const script = { ...s, net: nets };
  await upd(secret, d.id, { script: { net: nets }, err: '' });
  return script;
}

// ---------- the sound and the captions of a reel (api/_safir_mix.js) ----------
/** The sound Сафир picked; a sound the owner chose himself (own) stays when the script is written again. */
/** Short sounds of a reel: [{id, at}] of the library, inside the reel, at most FX_MAX. */
export function fxClean(list, dur = 30) {
  return (Array.isArray(list) ? list : []).filter((f) => FX.includes(f?.id)).map((f) => ({ id: f.id, at: +Math.max(0, Math.min(Number(dur) - 0.3, Number(f.at) || 0)).toFixed(1) }))
    .sort((a, b) => a.at - b.at).slice(0, FX_MAX);
}
function avSound(d, picked) {
  if (d.script?.sound?.own) return d.script.sound;
  return { id: NATURE.includes(picked) ? picked : '' };
}
/** The captions: lines from the model; style and font from his rules, or what he chose for this reel. */
function avSubs(cfg, d, lines) {
  const old = d.script?.subs || {};
  const keepLines = old.own && (old.lines || []).length;
  return {
    on: old.own ? old.on !== false : cfg.subs_on !== false,
    lang: old.lang || 'ru',
    style: STYLES.includes(old.style) && old.own ? old.style : STYLES.includes(cfg.subs_style) ? cfg.subs_style : 'box',
    font: FONTS[old.font] && old.own ? old.font : FONTS[cfg.subs_font] ? cfg.subs_font : 'manrope',
    lines: keepLines ? old.lines : fitLines(lines, Number(d.dur) || 8).map((l) => ({ ...l, t: clip(l.t, 60) })),
    ...(old.own ? { own: true } : {}),
  };
}
/** raw video → the video with its sound and captions, kept in Blob. On a failure the raw video is used and the error is saved. */
async function mixKeep(d, raw, cfg = {}, keepFile = keep) {
  const sc = d.script || {};
  const brand = brandOf(cfg);
  const dur = Number(d.media?.len) || Number(d.dur) || 8;
  const labels = labelsOf(d, dur);
  if (!wantsMix(sc, brand, labels)) return { video: d.media?.raw || d.media?.video, mix: 'none' };
  try {
    const { mixVideo } = await import('./_safir_mix.js');
    const out = await mixVideo(raw, { sound: sc.sound, subs: sc.subs, fx: sc.fx, brand, labels });
    return { video: await keepFile(`${d.id}-av.mp4`, out, 'video/mp4'), size: out.length, mix: 'ok', mix_at: new Date().toISOString() };
  } catch (e) {
    console.error('safir mix', d.id, e?.message);
    return { video: d.media?.raw || d.media?.video, mix: `err: ${String(e?.message || e).slice(0, 200)}` };
  }
}
/** Owner changed the sound or the captions: a new mix from the raw video, one per minute. */
async function remixDue(secret, items, cfg = {}) {
  const d = items.find((x) => x.media?.mix === 'todo' && x.media?.raw && x.media?.asm !== 'todo' && ['script', 'ready', 'sched', 'fail'].includes(x.status));
  if (!d) return '';
  const r = await mixKeep(d, await fileOf(d.media.raw), cfg);
  await upd(secret, d.id, { media: r });
  return `${d.id} mix ${r.mix.slice(0, 40)}`;
}
const SUBS_TOOL = {
  name: 'save_subs',
  description: 'Save the captions of a reel.',
  input_schema: { type: 'object', properties: { subs: SCRIPT_TOOL.input_schema.properties.subs }, required: ['subs'] },
};

async function writeOne(secret, client, cfg, d, oidc, ask = '') {
  // a draft written while the item is still in the plan stays in the plan: he looks at it before «Утвердить»
  const inPlan = d.status === 'plan';
  const base = `Item: ${d.kind === 'reel' ? `a reel of ${d.dur} s for Instagram Reels and YouTube Shorts${d.plats.includes('tg') ? ' (and the channel)' : ''}` : isIgPost(d) ? 'an Instagram carousel post' : 'a post of the Telegram channel'}.
Topic: ${d.topic}\nIdea: ${d.idea}\nSource: ${d.src}\nIt leads to: ${d.link}${ask ? `\n\nИльгиз asks to change it: «${clip(ask, 600)}». Keep what he did not ask to change.\nNow: ${JSON.stringify(d.script).slice(0, 3000)}` : ''}`;
  let cost = 0;
  if (d.kind === 'reel') {
    const r = await askTool(client, { task: ask ? 'safir.fix' : 'safir.script', model: SONNET, max_tokens: 3000, system: VOICE(cfg), tools: [screenTool(SCRIPT_TOOL)], messages: [{ role: 'user', content: base }] }, 'save_script');
    logUsage('safir-script', SONNET, r.usage);
    const s = r.content.find((x) => x.type === 'tool_use')?.input;
    if (!s?.video_prompt) throw new Error('model: no script');
    const old = Array.isArray(d.script?.frames) ? d.script.frames : [];
    const frames = (Array.isArray(s.frames) ? s.frames : []).slice(0, 5).map((f, i) => {
      const same = old[i]?.prompt === clip(f.prompt, 900);
      // a scene already shot keeps its video while its picture stays the same
      const kept = same ? Object.fromEntries(['img', 'video', 'prev', 'len', 'cut', 'off', 'st', 'ver', 'dur'].filter((k) => old[i][k] != null).map((k) => [k, old[i][k]])) : { img: '' };
      return { t: clip(f.t, 20), d: clip(f.d, 300), prompt: clip(f.prompt, 900), move: clip(f.move, 300), label: labelOf(f.label), screen: SCREEN_IDS.includes(f.screen) ? f.screen : '', ...kept };
    });
    for (const [i, f] of frames.entries()) {
      if (f.img || f.screen) continue;
      try { f.img = await draw(f.prompt, `${d.id}-f${i + 1}`, oidc); cost += IMG_COST; } catch (e) { f.err = String(e?.message || e).slice(0, 120); }
    }
    const script = { title: clip(s.title, 90), hook: clip(s.hook, 300), caption: clip(s.caption, 1500), caption_en: clip(s.caption_en, 1500), tags: (s.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 10), frames, video_prompt: clip(s.video_prompt, 1800),
      sound: avSound(d, s.sound), subs: avSubs(cfg, d, s.subs), fx: d.script?.fx_own ? d.script.fx : fxClean(s.fx, d.dur) };
    // a text fix of a shot reel keeps the video (the owner can shoot again); a new script needs a new video
    const keepVideo = ask && d.status === 'ready' && d.media?.video && d.script?.video_prompt;
    const cover = frames.find((f) => f.img)?.img;
    const media = cover ? { cover } : {};
    if (keepVideo && (d.media.raw || d.media.video)) Object.assign(media, { raw: d.media.raw || d.media.video, mix: 'todo' });
    await upd(secret, d.id, { status: inPlan ? 'plan' : keepVideo ? 'ready' : 'script', script, add_cost: cost, err: '', media });
    return script;
  }
  if (isIgPost(d)) {
    const r = await askTool(client, { task: ask ? 'safir.fix' : 'safir.script', model: SONNET, max_tokens: 2500, system: VOICE(cfg), tools: [screenTool(IGPOST_TOOL)], messages: [{ role: 'user', content: base }] }, 'save_ig');
    logUsage('safir-ig', SONNET, r.usage);
    const s = r.content.find((x) => x.type === 'tool_use')?.input;
    if (!s?.caption) throw new Error('model: no post');
    const old = Array.isArray(d.script?.slides) ? d.script.slides : [];
    const gen = old.filter((x) => !x.own);
    let slides = (Array.isArray(s.slides) ? s.slides : []).slice(0, 5).map((f, i) => {
      const scr = SCREEN_IDS.includes(f.screen) ? f.screen : '';
      const was = gen[i];
      return { d: clip(f.d, 300), prompt: clip(f.prompt, 900), ...(scr ? { screen: scr } : {}), img: was && was.prompt === clip(f.prompt, 900) && (was.screen || '') === scr ? was.img : '' };
    });
    for (const [i, f] of slides.entries()) {
      if (f.img) continue;
      // a slide about the app: OUR real screenshot in a phone frame (free), never a drawn phone
      if (f.screen) { try { f.img = await screenPic(f.screen, `${d.id}-s${i + 1}`); continue; } catch (e) { console.error('safir screen', e?.message); delete f.screen; } }
      try { f.img = await draw(f.prompt, `${d.id}-s${i + 1}`, oidc, '4:5'); cost += IMG_COST; } catch (e) { f.err = String(e?.message || e).slice(0, 120); }
    }
    // his own pictures (📷 Своя картинка) stay at their places
    old.forEach((x, i) => { if (x.own && x.img) slides.splice(Math.min(i, slides.length), 0, x); });
    slides = slides.slice(0, PICS_MAX);
    const need = slides.some((x) => x.screen || x.own) ? '' : clip(s.need_screen, 140);
    const script = { fmt: 'ig', caption: clip(s.caption, 1900), caption_en: '', tags: (s.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 20), slides, need };
    await upd(secret, d.id, { status: inPlan ? 'plan' : 'script', script, add_cost: cost, err: '', media: { img: slides.find((x) => x.img)?.img || '' } });
    return script;
  }
  const r = await askTool(client, { task: ask ? 'safir.fix' : 'safir.script', model: SONNET, max_tokens: 1500, system: VOICE(cfg), tools: [screenTool(POST_TOOL)], messages: [{ role: 'user', content: base }] }, 'save_post');
  logUsage('safir-post', SONNET, r.usage);
  const s = r.content.find((x) => x.type === 'tool_use')?.input;
  if (!s?.paras?.length && !s?.text) throw new Error('model: no post');
  const parts = await postParts(d, s);
  const { text, html } = tgPost(d, parts);
  const picAsk = /картин|фото|изображ|picture|image/i.test(ask);
  const noPic = /без картинк|без фото|no picture/i.test(ask);
  const album = Array.isArray(d.script?.album) ? d.script.album : [];
  const mine = album.some((x) => !x.ai && !x.auto);
  const scr = SCREEN_IDS.includes(s.screen) ? s.screen : '';
  let img = ask && d.media?.img && !picAsk ? d.media.img : '';
  let pics = null;
  if (noPic) { img = ''; pics = []; } else if (mine) {
    // his own pictures stay; «Другая картинка» draws a new AI one and puts it in the place of the old AI one (first if none)
    if (picAsk && clip(s.img_prompt, 900)) {
      try {
        const ai = await draw(s.img_prompt, `${d.id}-tg`, oidc); cost += IMG_COST;
        pics = keepOwn(album, [ai]) || album;
        if (!pics.some((x) => x.ai)) pics = [{ u: ai, img: ai, how: 'raw', ai: true }, ...pics].slice(0, PICS_MAX);
      } catch { pics = album; }
    } else pics = album;
    img = pics[0]?.img || '';
  } else if (!img && scr) {
    // a post about the app: OUR real screenshot in a phone frame (free) instead of a drawn picture
    try { img = await screenPic(scr, `${d.id}-tg`); pics = [{ u: screenOf(scr)?.u || screenUrl(scr), img, how: 'phone', shot: scr, auto: true }]; } catch (e) { console.error('safir screen', e?.message); img = ''; }
  }
  if (!img && !noPic && !mine && clip(s.img_prompt, 900)) { try { img = await draw(s.img_prompt, `${d.id}-tg`, oidc); cost += IMG_COST; pics = []; } catch { img = ''; } }
  const script = { text: clip(text, 4000), html: clip(html, 6000), title: '', parts: { ...parts, ayah: parts.ayah ? { ar: parts.ayah.ar, ru: parts.ayah.ru, name: parts.ayah.name, ref: parts.ayah.ref } : null }, img_prompt: clip(s.img_prompt, 900), sura: Number(s.sura) || 0, ayah: Number(s.ayah) || 0,
    ...(pics ? { album: pics } : {}), need: mine || scr ? '' : clip(s.need_screen, 140) };
  // «Аят сам»: the owner trusts the ayah posts (the text of the ayah comes from our base), they go out at their time.
  const auto = cfg.tg_auto && d.src === 'ayah' && script.sura > 0 && !ask;
  await upd(secret, d.id, { status: inPlan ? 'plan' : auto ? 'sched' : 'script', script, add_cost: cost, err: '', media: { img } });
  return script;
}

// ---------- 3. the video ----------
export async function safirShoot(secret, id, oidc) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const cfg = data?.cfg || {};
  const d = (data?.items || []).find((x) => x.id === Number(id));
  if (!d || d.kind !== 'reel' || !['script', 'ready', 'fail'].includes(d.status) || !d.script?.video_prompt) return { error: 'state' };
  const model = VIDEO[d.model] ? d.model : DEF_VIDEO;
  const dur = fitDur(model, d.dur);
  // a reel in scenes (14.12.2026): each scene is its own job, started by the cron within a minute
  const scenes = sceneOn(d);
  const sc = scenes ? scenesOf(d, VIDEO[model]) : [];
  const est = scenes ? +(VIDEO[model].s * sceneSecs(d, VIDEO[model])).toFixed(2) : estOf(model, dur);
  const budget = Number(cfg.budget) || 40;
  if (Number(data.month || 0) + est > budget) return { error: 'budget', month: data.month, est, budget };
  // «Доли бюджета» (09.12.2026): the video of the week is booked in Хазин's budget
  const vb = await safirVideoOk(est);
  if (vb) return { error: 'budget', month: data.month, est, budget, text: vb.text };
  gwAuth(oidc);
  if (scenes) {
    const at = new Date().toISOString();
    const frames = d.script.frames.map((f, i) => {
      const x = sc[i];
      if (!x.ai || f.off) return { ...f, dur: x.dur };
      return { ...f, dur: x.dur, st: 'todo', job: null, err: '', est: +(VIDEO[model].s * x.dur).toFixed(2), ver: (Number(f.ver) || 0) + 1, ...(f.video ? { prev: f.video } : {}), video: '' };
    });
    await upd(secret, d.id, { status: 'shoot', model, dur, add_cost: est, err: '', script: { frames, scenes_on: true }, media: { job: { scenes: true, est, at } } });
    return { ok: true, est, scenes: frames.length };
  }
  // the first frame of the storyboard = the first frame of the video (what he approved is what he gets)
  const first = await firstOf(d.script.frames?.[0]?.img).catch(() => null);
  const s = await startJob(model, dur, d.script.video_prompt, 0, first);
  await upd(secret, d.id, { status: 'shoot', model, dur, add_cost: est, err: '', media: { job: { ...s, est, at: new Date().toISOString() } } });
  return { ok: true, est };
}
/** A drawn frame (URL) → JPEG 720×1280 for the model; null when there is none. */
async function firstOf(url) {
  if (!url) return null;
  const { frameJpeg } = await import('./_safir_mix.js');
  return frameJpeg(await fileOf(url));
}

/**
 * The video job of the AI Gateway. All three models take the size as «1280x720» (the 720p tier, the docs of the
 * Gateway) and the vertical comes from aspectRatio 9:16. «720x1280» was refused by Veo («Invalid resolution»,
 * 09.12.2026). try 1 = without the size (the model's own default), the safety net when a model changes its rules.
 * first = the first frame (JPEG): image-to-video; a model that does not take it shoots from the words alone.
 */
export const RES = '1280x720';
export function videoArgs(model, dur, prompt, tryN = 0, first = null) {
  const args = { model, prompt: `${prompt}\n${RULES}`, aspectRatio: '9:16', duration: fitDur(model, dur), generateAudio: false, maxRetries: 1 };
  if (first) args.frameImages = [{ image: first, frameType: 'first_frame' }];
  return tryN > 0 ? args : { ...args, resolution: RES };
}
/** An answer of the model that a second try with other settings can fix (not the rules of safety, not money). */
export const paramErr = (m) => /resolution|aspect|duration|invalid (value|param|argument|request)|unsupported|not supported/i.test(String(m || ''));
const frameErr = (m) => /frame|image|reference|input/i.test(String(m || ''));
export async function startJob(model, dur, prompt, tryN = 0, first = null, start = startVideo) {
  let s;
  let n = tryN;
  let fr = first;
  try { s = await start(videoArgs(model, dur, prompt, n, fr)); } catch (e) {
    const m = e?.message;
    if (fr && (paramErr(m) || frameErr(m))) {
      // the model did not take the first frame: from the words alone (with the size first, then without)
      fr = null;
      try { s = await start(videoArgs(model, dur, prompt, n, null)); } catch (e2) {
        if (n > 0 || !paramErr(e2?.message)) throw e2;
        n = 1;
        s = await start(videoArgs(model, dur, prompt, n, null));
      }
    } else {
      if (n > 0 || !paramErr(m)) throw e;
      n = 1;
      s = await start(videoArgs(model, dur, prompt, n, fr));
    }
  }
  return { model, op: s.operation, id: s.providerMetadata?.gateway?.asyncJob?.jobId || '', try: n, fr: Boolean(fr) };
}
/** What the owner reads when the video did not come (Russian, short, says what to do). */
export function videoErrRu(m) {
  const t = String(m || '').trim();
  if (/safety|policy|blocked|prohibited|celebrity|sensitive|filtered|harm/i.test(t)) return `Модель отказалась снимать по правилам безопасности. Нажми «Переписать» (другие кадры) и сними ещё раз. (${t.slice(0, 120)})`;
  if (/quota|rate|429|capacity|overloaded|unavailable|503|502|timeout/i.test(t)) return `Модель сейчас перегружена, деньги не списаны. Нажми «Снять ещё раз» через пару минут. (${t.slice(0, 120)})`;
  if (/credit|balance|payment|402|insufficient/i.test(t)) return `На счёте AI Gateway не хватает денег. Пополни баланс в Vercel и сними ещё раз. (${t.slice(0, 120)})`;
  return `Видео не получилось: ${t.slice(0, 200) || 'ошибка модели'}. Нажми «Снять ещё раз».`;
}

async function pollVideos(secret, items, oidc, cfg = {}) {
  const out = [];
  const tell = (d, text) => {
    const a = amsterdam();
    if (a.hh >= 8 && a.hh < 22) return notify(secret, 'Сафир', text, { url: '/app/?go=safir', agent: 'safir', kind: 'error' }).catch(() => {});
  };
  // the video did not come: the money of a failed job comes back (the Gateway does not bill it), he gets a push
  const failed = async (d, err, refund) => {
    // a reel shot before keeps its old video (status back to «ready»), a new one waits for «Снять ещё раз»
    const keepOld = Boolean(d.media?.video);
    await upd(secret, d.id, { status: keepOld ? 'ready' : 'fail', err: keepOld ? `Новое видео не снялось, осталось прежнее. ${err}` : err, ...(refund ? { add_cost: -Number(d.media.job.est ?? estOf(d.media.job.model, d.dur)) } : {}), media: { job: null } });
    await tell(d, `Ролик «${d.topic}» не снялся. ${err}`);
  };
  for (const d of items.filter((x) => x.status === 'shoot' && x.media?.job?.op != null).slice(0, 4)) {
    const job = d.media.job;
    try {
      if (Date.now() - Date.parse(job.at) > 45 * 60000) { await failed(d, `Видео не пришло за 45 минут${job.last ? ` (${job.last})` : ''}. Нажми «Снять ещё раз».`, false); out.push(`${d.id} timeout`); continue; }
      gwAuth(oidc);
      let st;
      try { st = await getVideoStatus(job.model, { operation: job.op, maxRetries: 1, abortSignal: AbortSignal.timeout(20000) }); } catch (e) {
        // the Gateway did not answer: the next minute asks again; 15 misses in a row = the job is lost
        const miss = (Number(job.miss) || 0) + 1;
        if (miss >= 15) { await failed(d, videoErrRu(e?.message), false); out.push(`${d.id} lost`); } else await upd(secret, d.id, { media: { job: { ...job, miss } } });
        out.push(`${d.id} ask ${String(e?.message || e).slice(0, 40)}`);
        continue;
      }
      if (st.status === 'pending') {
        if (job.miss) await upd(secret, d.id, { media: { job: { ...job, miss: 0 } } });
        continue;
      }
      if (st.status === 'error') {
        const m = String(st.error?.message || st.error || 'ошибка модели');
        // a refused setting (the size, the format): once more by itself, with the model's own defaults
        if (paramErr(m) && !(job.try > 0)) {
          const s = await startJob(job.model, d.dur, d.script.video_prompt, 1);
          await upd(secret, d.id, { media: { job: { ...s, est: job.est, at: new Date().toISOString(), prev: m.slice(0, 120) } } });
          out.push(`${d.id} retry`);
          continue;
        }
        await failed(d, videoErrRu(m), true);
        out.push(`${d.id} error`);
        continue;
      }
      const v = st.videos?.[0];
      let bytes;
      if (v?.type === 'url') { const r = await fetch(v.url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`video ${r.status}`); bytes = Buffer.from(await r.arrayBuffer()); }
      else if (v?.type === 'base64') bytes = Buffer.from(v.data, 'base64');
      else if (v?.data) bytes = Buffer.from(v.data);
      if (!bytes?.length) throw new Error(`video: empty (${v?.type || 'no video'})`);
      const url = await keep(`${d.id}.mp4`, bytes, 'video/mp4');
      // the raw video stays: a new sound or new captions later need no new shooting
      const av = await mixKeep({ ...d, media: { ...d.media, raw: url, marks: null } }, bytes, cfg);
      await upd(secret, d.id, { status: 'ready', err: '', media: { raw: url, marks: null, size: bytes.length, done: new Date().toISOString(), ...av } });
      out.push(`${d.id} ready`);
      const a = amsterdam();
      if (a.hh >= 8 && a.hh < 22) await notify(secret, 'Сафир', `Ролик «${d.topic}» готов. Посмотри и нажми «Опубликовать».`, { url: '/app/?go=safir', agent: 'safir', kind: 'ask' }).catch(() => {});
    } catch (e) {
      // the next minute tries again (the download, the store); the last error goes into the 45-minute message
      await upd(secret, d.id, { media: { job: { ...job, last: String(e?.message || e).slice(0, 120) } } }).catch(() => {});
      out.push(`${d.id} ${String(e?.message || e).slice(0, 60)}`);
    }
  }
  return out.join(', ');
}

// ---------- 3b. a reel in scenes (14.12.2026) ----------
async function videoBytes(st) {
  const v = st.videos?.[0];
  let bytes;
  if (v?.type === 'url') { const r = await fetch(v.url, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`video ${r.status}`); bytes = Buffer.from(await r.arrayBuffer()); }
  else if (v?.type === 'base64') bytes = Buffer.from(v.data, 'base64');
  else if (v?.data) bytes = Buffer.from(v.data);
  if (!bytes?.length) throw new Error(`video: empty (${v?.type || 'no video'})`);
  return bytes;
}
/** The last shot scene before scene i (its last frame starts scene i when he asked «свет как в соседней»). */
const prevShot = (frames, i) => { for (let k = i - 1; k >= 0; k--) if (frames[k].video && !frames[k].off) return frames[k].video; return ''; };
const notifyDay = (secret, text, kind = 'ask') => { const a = amsterdam(); return a.hh >= 8 && a.hh < 22 ? notify(secret, 'Сафир', text, { url: '/app/?go=safir', agent: 'safir', kind }).catch(() => {}) : null; };
/**
 * Every minute: start the scenes that wait (≤ 3 at a time), ask the Gateway about the ones in work, and when no scene
 * of a reel is left in work, the reel is assembled again (asm todo). A failed scene gives its money back and keeps
 * its old video, if it had one.
 */
export async function sceneTick(secret, items, oidc, { start = startVideo, status = getVideoStatus, fetchFile = fileOf } = {}) {
  const out = [];
  const list = items.filter((x) => x.kind === 'reel' && (x.script?.frames || []).some((f) => f.st === 'todo' || f.st === 'job')).slice(0, 2);
  for (const d of list) {
    const model = VIDEO[d.model] ? d.model : DEF_VIDEO;
    const m = VIDEO[model];
    const frames = d.script.frames.map((f) => ({ ...f }));
    let refund = 0;
    let started = 0;
    const bad = [];
    const lose = (i, err) => {
      const f = frames[i];
      refund += Number(f.job?.est ?? f.est) || 0;
      frames[i] = { ...f, st: 'err', err: clip(err, 240), job: null, video: f.prev || '', ...(f.prev ? { prev: '' } : {}) };
      bad.push(i + 1);
    };
    for (const [i, f] of frames.entries()) {
      try {
        if (f.st === 'todo') {
          if (started >= 3) continue;
          gwAuth(oidc);
          const sc = scenesOf({ ...d, script: { ...d.script, frames } }, m)[i];
          let first = null;
          try {
            const { frameJpeg, lastFrame } = await import('./_safir_mix.js');
            const pv = f.from === 'prev' ? prevShot(frames, i) : '';
            if (pv) first = await lastFrame(await fetchFile(pv));
            if (!first && f.img) first = await frameJpeg(await fetchFile(f.img));
          } catch (e) { console.error('safir scene frame', d.id, i, e?.message); }
          const job = await startJob(model, sc.dur, scenePrompt(d, sc), 0, first, start);
          frames[i] = { ...f, st: 'job', job: { ...job, est: Number(f.est) || +(m.s * sc.dur).toFixed(2), at: new Date().toISOString() } };
          started++;
          continue;
        }
        if (f.st !== 'job' || !f.job?.op) continue;
        const job = f.job;
        if (Date.now() - Date.parse(job.at) > 45 * 60000) { lose(i, `Сцена не пришла за 45 минут${job.last ? ` (${job.last})` : ''}. Нажми «↻ Переснять».`); continue; }
        gwAuth(oidc);
        let st;
        try { st = await status(job.model, { operation: job.op, maxRetries: 1, abortSignal: AbortSignal.timeout(20000) }); } catch (e) {
          const miss = (Number(job.miss) || 0) + 1;
          if (miss >= 15) lose(i, videoErrRu(e?.message)); else frames[i] = { ...f, job: { ...job, miss } };
          continue;
        }
        if (st.status === 'pending') continue;
        if (st.status === 'error') {
          const msg = String(st.error?.message || st.error || 'ошибка модели');
          if ((paramErr(msg) || (job.fr && frameErr(msg))) && !(job.try > 0)) {
            const sc = scenesOf({ ...d, script: { ...d.script, frames } }, m)[i];
            const j2 = await startJob(model, sc.dur, scenePrompt(d, sc), 1, null, start);
            frames[i] = { ...f, job: { ...j2, est: job.est, at: new Date().toISOString(), prev: msg.slice(0, 120) } };
            continue;
          }
          lose(i, videoErrRu(msg));
          continue;
        }
        const bytes = await videoBytes(st);
        const url = await keep(`${d.id}-s${i + 1}-v${Number(f.ver) || 1}.mp4`, bytes, 'video/mp4');
        frames[i] = { ...f, st: 'ok', err: '', video: url, job: null, len: Number(f.dur) || undefined };
      } catch (e) {
        if (f.st === 'todo') lose(i, videoErrRu(e?.message));
        else frames[i] = { ...f, job: { ...f.job, last: String(e?.message || e).slice(0, 120) } };
      }
    }
    const pending = frames.some((f) => f.st === 'todo' || f.st === 'job');
    const patch = { script: { frames } };
    if (refund) patch.add_cost = -refund;
    if (!pending) {
      const any = frames.some((f) => f.video && !f.off) || frames.some((f) => screenOk(f) && !f.off);
      if (any) patch.media = { asm: 'todo' };
      else {
        patch.status = d.status === 'shoot' ? 'fail' : d.status;
        patch.err = 'Ни одна сцена не снялась, деньги вернулись. Нажми «Снять ещё раз».';
        patch.media = { job: null };
      }
    }
    await upd(secret, d.id, patch);
    if (bad.length) await notifyDay(secret, `Ролик «${d.topic}»: сцена ${bad.join(', ')} не снялась, деньги за неё вернулись. ${frames[bad[0] - 1]?.err || ''}`, 'error');
    out.push(`${d.id} scenes ${started ? `start ${started}` : ''}${pending ? '' : ' done'}${bad.length ? ` bad ${bad.join(',')}` : ''}`.trim());
  }
  return out.join(', ');
}
const screenOk = (f) => SCREEN_IDS.includes(f?.screen);
/** A screen of the app (public/safir-screens): from the bundle of the function, else from the site. */
async function screenFile(id) {
  // a screen of the library (uploaded by Ильгиз or taken by the robot) lives in the Blob store
  const lib = screenOf(id)?.u;
  if (lib) return fileOf(lib);
  try {
    const { readFile } = await import('node:fs/promises');
    const pth = await import('node:path');
    return await readFile(pth.join(process.cwd(), 'public', 'safir-screens', `${id}.png`));
  } catch { return fileOf(screenUrl(id)); }
}
/** A screen of the library as a post picture: 1080×1350 JPEG in a phone frame (or «ИИ-фон», «как есть» with a caption). */
async function screenPic(id, name, { how = 'phone', cap = '', bg = null } = {}) {
  const j = await cardOf(await screenFile(id), { how, cap, bg });
  if (!j) return screenOf(id)?.u || screenUrl(id);
  return keep(`pics/${name}-${id}.jpg`, j, 'image/jpeg');
}
/** One reel whose scenes changed: assembled again (≈ 20 s) and mixed with its sound, captions, names and the brand. */
export async function asmDue(secret, items, cfg = {}, { fetchFile = fileOf, keepFile = keep, screen = screenFile } = {}) {
  const d = items.find((x) => x.media?.asm === 'todo' && x.kind === 'reel' && !(x.script?.frames || []).some((f) => f.st === 'todo' || f.st === 'job'));
  if (!d) return '';
  try { return await asmOne(secret, d, cfg, { fetchFile, keepFile, screen }); } catch (e) {
    // 3 tries, then he sees the error (the scenes stay, a change of a scene assembles again)
    const n = (Number(d.media?.asm_n) || 0) + 1;
    await upd(secret, d.id, { media: { asm: n >= 3 ? 'err' : 'todo', asm_n: n, asm_err: String(e?.message || e).slice(0, 200) }, ...(n >= 3 ? { err: `Не получилось склеить сцены: ${String(e?.message || e).slice(0, 120)}` } : {}) }).catch(() => {});
    throw e;
  }
}
async function asmOne(secret, d, cfg, { fetchFile, keepFile, screen }) {
  const M = await import('./_safir_mix.js');
  const m = VIDEO[d.model] || VIDEO[DEF_VIDEO];
  const sc = scenesOf(d, m);
  const parts = [];
  const used = [];
  for (const s of sc) {
    if (s.off) continue;
    if (s.ai) {
      if (!s.video) continue;
      parts.push({ video: await fetchFile(s.video), cut: s.cut });
    } else parts.push({ still: await M.screenCard(await screen(s.screen)), len: keptOf(s).len });
    used.push(s);
  }
  if (!parts.length) {
    await upd(secret, d.id, { media: { asm: 'none' }, err: 'Все сцены выключены: включи хотя бы одну.' });
    return `${d.id} asm none`;
  }
  const raw = await M.assembleScenes(parts);
  const url = await keepFile(`${d.id}-raw.mp4`, raw, 'video/mp4');
  const marks = marksOf(used.map((s) => ({ ...s, video: s.video || 'screen' })));
  const len = marks.length ? marks[marks.length - 1].b : 0;
  const media = { raw: url, marks, len, asm: 'ok', asm_n: 0, asm_err: '', job: null };
  const av = await mixKeep({ ...d, media: { ...d.media, ...media } }, raw, cfg, keepFile);
  const failed = (d.script?.frames || []).map((f, i) => (f.st === 'err' ? i + 1 : 0)).filter(Boolean);
  const wasShoot = d.status === 'shoot' || d.status === 'fail';
  await upd(secret, d.id, { ...(wasShoot ? { status: 'ready' } : {}), err: failed.length ? `Сцена ${failed.join(', ')} не снялась: собрал без неё. Нажми у неё «↻ Переснять».` : '', media: { ...media, size: av.size || raw.length, done: new Date().toISOString(), ...av } });
  if (wasShoot) await notifyDay(secret, `Ролик «${d.topic}» снят сценами и собран. Посмотри и нажми «Опубликовать».`);
  return `${d.id} asm ${parts.length} ${String(av.mix).slice(0, 20)}`;
}

// ---------- 4. publishing ----------
const fullCaption = (d, en = true) => {
  const s = d.script || {};
  const tags = (s.tags || []).map((t) => `#${t}`).join(' ');
  return [s.caption, en && s.caption_en ? `\n${s.caption_en}` : '', `\n${linkOf(d)}`, tags ? `\n${tags}` : ''].filter(Boolean).join('\n').trim();
};
async function fileOf(url, ms = 60000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`file ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

// Telegram: the bot of Living Muslim (TG_BOT_TOKEN), an admin of the channel with «Публикация сообщений».
async function tg(method, body, form = false, ms = 60000) {
  const t = process.env.TG_BOT_TOKEN;
  if (!t) throw new Error('telegram: no bot token');
  const r = await fetch(`https://api.telegram.org/bot${t}/${method}`, { method: 'POST', ...(form ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`telegram: ${j.description || r.status}`);
  return j.result;
}
export async function tgCheck(chat) {
  const me = await tg('getMe', {});
  const c = await tg('getChat', { chat_id: chat });
  const m = await tg('getChatMember', { chat_id: chat, user_id: me.id });
  const ok = m.status === 'creator' || (m.status === 'administrator' && m.can_post_messages !== false);
  return { ok, bot: me.username, title: c.title || '', status: m.status, err: ok ? '' : 'бот не админ канала или нет права «Публикация сообщений»' };
}
/** An own reel: its size and cover are told to Telegram, a file over 48 MB is made smaller, a long text goes right after it. */
async function pubTgOwn(chat, d, url) {
  const m = d.media;
  const mov = /\.mov($|\?)/i.test(m.video);
  let raw;
  if (m.small) raw = await fileOf(m.small, 120000);
  else {
    const src = await fileOf(m.video, 120000);
    raw = await fitVideo(src, { mov }).catch((e) => { if (src.length > 50 * 1048576) throw new Error(`telegram: видео ${Math.round(src.length / 1048576)} МБ, ужать не вышло (${String(e?.message || e).slice(0, 80)})`); return src; });
    m.fit = raw; // the same file may be needed for the story
  }
  const html = withNet(reelHtml(d), 'tg', true);
  const short = htmlLen(html) <= 1024;
  const f = new FormData();
  f.set('chat_id', chat);
  if (html && short) { f.set('caption', html); f.set('parse_mode', 'HTML'); }
  f.set('supports_streaming', 'true');
  for (const [k, v] of [['width', m.w], ['height', m.h], ['duration', m.len]]) if (Number(v) > 0) f.set(k, String(Math.round(v)));
  if (m.cover) {
    try {
      const sharp = (await import('sharp')).default;
      f.set('thumbnail', new Blob([await sharp(await fileOf(m.cover)).resize({ width: 320, height: 320, fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()], { type: 'image/jpeg' }), 'cover.jpg');
    } catch (e) { console.error('safir tg cover', e?.message); }
  }
  f.set('video', new Blob([raw], { type: 'video/mp4' }), `living-muslim-${d.id}.mp4`);
  const r = await tg('sendVideo', f, true, 180000);
  // the video is out: a problem with the second message must not send it once more
  if (html && !short) await tg('sendMessage', { chat_id: chat, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }).catch((e) => console.error('safir tg text', e?.message));
  return { id: r.message_id, url: url(r) };
}
export async function pubTg(cfg, d) {
  const chat = cfg.tg_chat;
  if (!chat) throw new Error('telegram: канал не указан');
  const url = (m) => (m?.message_id && String(chat).startsWith('@') ? `https://t.me/${String(chat).slice(1)}/${m.message_id}` : '');
  if (isOwn(d) && d.kind === 'reel') return pubTgOwn(chat, d, url);
  if (d.kind === 'reel') {
    const f = new FormData();
    f.set('chat_id', chat);
    const cap = withNet(reelHtml(d), 'tg', true);
    if (htmlLen(cap) <= 1024) { f.set('caption', cap); f.set('parse_mode', 'HTML'); } else f.set('caption', clip(fullCaption(d, false), 1024));
    f.set('supports_streaming', 'true');
    f.set('video', new Blob([await fileOf(d.media.video)], { type: 'video/mp4' }), `living-muslim-${d.id}.mp4`);
    const m = await tg('sendVideo', f, true);
    return { id: m.message_id, url: url(m) };
  }
  const html = withNet(tgHtmlOf(d), 'tg', true);
  // several pictures (📷 Своя картинка, 15.12.2026): one album, the text under the first picture (or after it, if long)
  const pics = picsOf(d);
  if (pics.length > 1) {
    const f = new FormData();
    f.set('chat_id', chat);
    const short = htmlLen(html) <= 1024;
    const media = [];
    for (const [k, u] of pics.slice(0, PICS_MAX).entries()) {
      const raw = await fileOf(u);
      const j = (await toJpeg(raw)) || { data: raw, type: 'image/jpeg' };
      f.set(`p${k}`, new Blob([j.data], { type: j.type }), `living-muslim-${d.id}-${k + 1}.jpg`);
      media.push({ type: 'photo', media: `attach://p${k}`, ...(k === 0 && short ? { caption: html, parse_mode: 'HTML' } : {}) });
    }
    f.set('media', JSON.stringify(media));
    const ms = await tg('sendMediaGroup', f, true);
    const first = Array.isArray(ms) ? ms[0] : ms;
    if (!short && html) await tg('sendMessage', { chat_id: chat, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
    return { id: first?.message_id, url: url(first) };
  }
  if (d.media?.img && htmlLen(html) <= 1024) {
    // the picture goes as a file (by link Telegram takes only up to 5 MB, our old PNGs were bigger)
    const raw = await fileOf(d.media.img);
    const j = (await toJpeg(raw)) || { data: raw, type: /\.png($|\?)/i.test(d.media.img) ? 'image/png' : 'image/jpeg' };
    const f = new FormData();
    f.set('chat_id', chat);
    f.set('caption', html);
    f.set('parse_mode', 'HTML');
    f.set('photo', new Blob([j.data], { type: j.type }), `living-muslim-${d.id}.${j.type === 'image/png' ? 'png' : 'jpg'}`);
    const m = await tg('sendPhoto', f, true);
    return { id: m.message_id, url: url(m) };
  }
  // a long post: one message, the picture big above the text (as a preview of its link), else no preview
  const img = d.media?.img ? await jpegUrl(d.media.img).catch(() => '') : '';
  const m = await tg('sendMessage', { chat_id: chat, text: html, parse_mode: 'HTML', link_preview_options: img ? { url: img, prefer_large_media: true, show_above_text: true } : { is_disabled: true } });
  return { id: m.message_id, url: url(m) };
}

// YouTube (Shorts = a vertical video up to 3 minutes with #Shorts).
const G_TOKEN = 'https://oauth2.googleapis.com/token';
const YT_REDIRECT = `${HOME}/safir/yt`;
async function ytAccess(secret, cfg, tok) {
  const t = tok.yt || {};
  if (t.access && Number(t.exp) > Date.now() + 60000) return t.access;
  if (!t.refresh) throw new Error('youtube: не подключён');
  const app = cfg.apps?.yt || {};
  const r = await fetch(G_TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: app.id, client_secret: app.secret, refresh_token: t.refresh, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error(`youtube: ${j.error || r.status}`);
  await srv(secret, { tok: { yt: { ...t, access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 } } });
  return j.access_token;
}
async function pubYt(secret, cfg, tok, d) {
  const access = await ytAccess(secret, cfg, tok);
  const own = isOwn(d);
  const bytes = await fileOf(d.media.video, own ? 120000 : 60000);
  const type = /\.mov($|\?)/i.test(d.media.video) ? 'video/quicktime' : 'video/mp4';
  const s = d.script || {};
  const meta = {
    snippet: { title: clip(`${own ? ownTitle(d) : s.net?.yt?.title || s.title || d.topic} #Shorts`, 100), description: clip(own ? ownText(d, 'yt', withNet(linkFull(d), 'yt')).replace(/[<>]/g, '') : s.net?.yt?.desc ? `${s.net.yt.desc}${(s.tags || []).length ? `\n\n${s.tags.map((t) => `#${t}`).join(' ')}` : ''}` : withNet(fullCaption(d), 'yt'), 4900), tags: (s.tags || []).slice(0, 15), categoryId: '22', defaultLanguage: 'ru' },
    status: { privacyStatus: cfg.yt_private ? 'private' : 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: !own },
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(bytes.length) },
    body: JSON.stringify(meta), signal: AbortSignal.timeout(20000),
  });
  const loc = init.headers.get('location');
  if (!init.ok || !loc) throw new Error(`youtube: ${init.status} ${(await init.text().catch(() => '')).slice(0, 160)}`);
  const r = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': type, 'Content-Length': String(bytes.length) }, body: bytes, signal: AbortSignal.timeout(own ? 200000 : 120000) });
  const j = await r.json().catch(() => ({}));
  if (!j.id) throw new Error(`youtube upload: ${r.status} ${JSON.stringify(j.error || '').slice(0, 160)}`);
  return { id: j.id, url: `https://youtube.com/shorts/${j.id}`, privacy: j.status?.privacyStatus || '' };
}

/**
 * Муаллим's lesson videos (13.12.2026): the same YouTube channel of Living Muslim that Сафир connected, a normal
 * (not Shorts) video, «доступ по ссылке» by default. → { id } or null when YouTube is not connected.
 */
export async function ytUploadVideo(secret, bytes, { title, desc = '', lang = 'ru', privacy = 'unlisted' } = {}) {
  const data = await rpc('lm_safir_data', { p_secret: secret }).catch(() => null);
  const tok = data?.tok || {};
  if (!tok.yt?.refresh) return null;
  const access = await ytAccess(secret, data.cfg || {}, tok);
  const meta = {
    snippet: { title: clip(title, 100), description: clip(desc, 4900), categoryId: '27', defaultLanguage: lang === 'en' ? 'en' : 'ru' },
    status: { privacyStatus: ['public', 'unlisted', 'private'].includes(privacy) ? privacy : 'unlisted', selfDeclaredMadeForKids: false, containsSyntheticMedia: true },
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(bytes.length) },
    body: JSON.stringify(meta), signal: AbortSignal.timeout(20000),
  });
  const loc = init.headers.get('location');
  if (!init.ok || !loc) throw new Error(`youtube: ${init.status} ${(await init.text().catch(() => '')).slice(0, 160)}`);
  const r = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(bytes.length) }, body: bytes, signal: AbortSignal.timeout(150000) });
  const j = await r.json().catch(() => ({}));
  if (!j.id) throw new Error(`youtube upload: ${r.status} ${JSON.stringify(j.error || '').slice(0, 160)}`);
  return { id: j.id };
}

// Instagram: a container by the public link, then «publish» when it is FINISHED.
// Two ways in: Instagram Login (graph.instagram.com, 60-day token) or, for new Meta apps where that login
// is closed, a never-expiring System User token of the business portfolio (graph.facebook.com, tok.ig.fb).
const IG = 'https://graph.instagram.com/v23.0';
const FB = 'https://graph.facebook.com/v23.0';
const IG_REDIRECT = `${HOME}/safir/ig`;
/** Meta repeats a wrong key in the text of its error («Invalid client_secret: …»): no key may reach the log or the screen. */
export function hushKeys(msg, params = {}) {
  let t = String(msg || '');
  for (const k of ['client_secret', 'access_token', 'code', 'refresh_token']) { const v = String(params[k] || ''); if (v.length > 5) t = t.split(v).join('***'); }
  return t.replace(/\b(EAA|THAA|IGAA)[A-Za-z0-9_-]{8,}/g, '***').replace(/(client_secret\W{1,3})[^\s*]{6,}/gi, '$1***');
}
async function igCall(path, params, method = 'GET', base = IG) {
  const u = new URL(path.startsWith('http') ? path : `${base}${path}`);
  if (method === 'GET') u.search = new URLSearchParams(params).toString();
  const r = await fetch(u, method === 'GET' ? { signal: AbortSignal.timeout(20000) } : { method, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`instagram: ${hushKeys(j.error?.message || j.error_message || r.status, params)}`);
  return j;
}
/** One step: create the container, or publish it when ready. Returns {done, …} or {wait}. */
async function pubIg(cfg, tok, d) {
  const t = tok.ig || {};
  if (!t.token) throw new Error('instagram: не подключён');
  const user = t.user || 'me';
  const base = t.fb ? FB : IG;
  const cont = d.pub?.ig?.container;
  if (!cont) {
    if (d.kind === 'reel') {
      const c = await igCall(`/${user}/media`, { media_type: 'REELS', video_url: d.media.video, caption: igCaption(d), share_to_feed: 'true', ...(isOwn(d) && d.media.cover ? { cover_url: d.media.cover } : {}), access_token: t.token }, 'POST', base);
      return { wait: true, container: c.id };
    }
    // a post: a carousel of its slides, or one picture (a channel post sent to Instagram too)
    const imgs = picsOf(d);
    if (!imgs.length) throw new Error('instagram: у поста нет картинки');
    for (const [k, u] of imgs.entries()) imgs[k] = await netPic(d, u); // Instagram: JPEG 4:5, 1080×1350
    const caption = igCaption(d);
    if (imgs.length === 1) {
      const c = await igCall(`/${user}/media`, { image_url: imgs[0], caption, access_token: t.token }, 'POST', base);
      return { wait: true, container: c.id };
    }
    const kids = [];
    for (const u of imgs.slice(0, 10)) kids.push((await igCall(`/${user}/media`, { image_url: u, is_carousel_item: 'true', access_token: t.token }, 'POST', base)).id);
    const c = await igCall(`/${user}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption, access_token: t.token }, 'POST', base);
    return { wait: true, container: c.id };
  }
  const s = await igCall(`/${cont}`, { fields: 'status_code,status', access_token: t.token }, 'GET', base);
  if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`instagram: ${s.status || s.status_code}`);
  if (s.status_code !== 'FINISHED') return { wait: true, container: cont };
  const p = await igCall(`/${user}/media_publish`, { creation_id: cont, access_token: t.token }, 'POST', base);
  const m = await igCall(`/${p.id}`, { fields: 'permalink', access_token: t.token }, 'GET', base).catch(() => ({}));
  return { done: true, id: p.id, url: m.permalink || '' };
}

/** A picture for a feed: Сафир's own is cut to 4:5; a photo of a person keeps its shape (api/_safir_own.js ownPhoto). */
const ownCache = new Map();
async function netPic(d, u) {
  if (!isOwn(d)) return igJpegUrl(u);
  if (!ownCache.has(u)) ownCache.set(u, await keepFile(`${d.id}-feed.jpg`, await ownPhoto(await fileOf(u)), 'image/jpeg'));
  return ownCache.get(u);
}
// Stories (26.12.2026): the same video or the first photo for 24 hours, after the post. No links and no stickers: the
// networks do not give them to an API. Instagram: a container STORIES; Facebook: its own upload (never a file of a post).
async function pubIgStory(tok, d) {
  const t = tok.ig || {};
  if (!t.token) throw new Error('instagram: не подключён');
  const user = t.user || 'me';
  const base = t.fb ? FB : IG;
  const cont = d.pub?.igs?.container;
  if (!cont) {
    let src;
    if (d.kind === 'reel') {
      let v = d.media.small || d.media.video;
      if (!d.media.small && Number(d.media.size) > 98 * 1048576) { v = await keepFile(`${d.id}-small.mp4`, d.media.fit || await fitVideo(await fileOf(d.media.video, 120000), { max: TG_MAX }), 'video/mp4'); d.media.small = v; }
      src = { video_url: v };
    } else src = { image_url: await storyUrl(d) };
    const c = await igCall(`/${user}/media`, { media_type: 'STORIES', ...src, access_token: t.token }, 'POST', base);
    return { wait: true, container: c.id };
  }
  const s = await igCall(`/${cont}`, { fields: 'status_code,status', access_token: t.token }, 'GET', base);
  if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`instagram: ${s.status || s.status_code}`);
  if (s.status_code !== 'FINISHED') return { wait: true, container: cont };
  const p = await igCall(`/${user}/media_publish`, { creation_id: cont, access_token: t.token }, 'POST', base);
  const m = await igCall(`/${p.id}`, { fields: 'permalink', access_token: t.token }, 'GET', base).catch(() => ({}));
  return { done: true, id: p.id, url: m.permalink || '' };
}
async function storyUrl(d) {
  const u = picsOf(d)[0];
  if (!u) throw new Error('сторис: нет фото');
  return keepFile(`${d.id}-story.jpg`, await storyPic(await fileOf(u)), 'image/jpeg');
}
async function pubFbStory(tok, d) {
  const t = tok.fb || {};
  if (!t.token || !t.page) throw new Error('facebook: не подключён');
  if (d.kind === 'reel') {
    const st = await fbCall(`/${t.page}/video_stories`, { upload_phase: 'start', access_token: t.token });
    const up = await fetch(st.upload_url || `https://rupload.facebook.com/video-upload/v23.0/${st.video_id}`, { method: 'POST', headers: { Authorization: `OAuth ${t.token}`, file_url: d.media.video }, signal: AbortSignal.timeout(120000) });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false) throw new Error(`facebook upload: ${uj.debug_info?.message || uj.error?.message || up.status}`);
    const r = await fbCall(`/${t.page}/video_stories`, { upload_phase: 'finish', video_id: st.video_id, access_token: t.token });
    return { id: String(r.post_id || st.video_id), url: '' };
  }
  const ph = await fbCall(`/${t.page}/photos`, { url: await storyUrl(d), published: 'false', access_token: t.token });
  const r = await fbCall(`/${t.page}/photo_stories`, { photo_id: ph.id, access_token: t.token });
  return { id: String(r.post_id || ph.id), url: '' };
}

// Facebook (09.12): the page «Living Muslim». A Page token (from the System User token of the portfolio, tok.fb.token).
// Links work there, so the post keeps its live link. Its own text: script.net.fb.text, else made from the channel post.
export const NET_NAME = { tg: 'Telegram', ig: 'Instagram', fb: 'Facebook', th: 'Threads', yt: 'YouTube', igs: 'сторис Instagram', fbs: 'сторис Facebook' };
/** The text of a Facebook post: his own one, else the channel post / the caption with the full link, 1–3 hashtags. */
export function fbText(d) {
  if (isOwn(d)) return clip(ownText(d, 'fb', withNet(linkFull(d), 'fb')), 5000);
  const s = d.script || {};
  const own = s.net?.fb?.text;
  const tags = (s.net?.fb?.tags || s.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/^#/, '').replace(/\s+/g, '')}`).filter((t) => t.length > 1).join(' ');
  let body;
  if (own) body = own;
  else if (d.kind === 'tg' && !isIgPost(d)) body = String(s.text || '').replace(/(^|\s)((?:https?:\/\/)?living-muslim\.app\S*)/g, (m, a, u) => `${a}${/^https?:/.test(u) ? u : `https://${u}`}`);
  else body = [d.kind === 'reel' && s.title ? s.title : '', s.caption || '', `👉 ${linkFull(d)}`].filter(Boolean).join('\n\n');
  if (!/living-muslim\.app/.test(body)) body += `\n\n👉 ${linkFull(d)}`;
  return clip(withNet(`${body}${tags && !/#\S/.test(own || '') ? `\n\n${tags}` : ''}`, 'fb'), 5000);
}
async function fbCall(path, params, method = 'POST') { return igCall(path, params, method, FB).catch((e) => { throw new Error(String(e?.message || e).replace(/^instagram:/, 'facebook:')); }); }
async function pubFb(tok, d) {
  const t = tok.fb || {};
  if (!t.token || !t.page) throw new Error('facebook: не подключён');
  const page = t.page;
  const message = fbText(d);
  const postUrl = (id) => `https://www.facebook.com/${id}`;
  if (d.kind === 'reel') {
    // Reels: start → upload by the public link → finish (published)
    const st = await fbCall(`/${page}/video_reels`, { upload_phase: 'start', access_token: t.token });
    const up = await fetch(`https://rupload.facebook.com/video-upload/v23.0/${st.video_id}`, { method: 'POST', headers: { Authorization: `OAuth ${t.token}`, file_url: d.media.video }, signal: AbortSignal.timeout(120000) });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false) throw new Error(`facebook upload: ${uj.debug_info?.message || uj.error?.message || up.status}`);
    await fbCall(`/${page}/video_reels`, { upload_phase: 'finish', video_id: st.video_id, video_state: 'PUBLISHED', description: message, access_token: t.token });
    return { id: st.video_id, url: `https://www.facebook.com/reel/${st.video_id}` };
  }
  const imgs = picsOf(d);
  for (const [k, u] of imgs.entries()) imgs[k] = await netPic(d, u); // 4:5 suits the Facebook feed too
  if (imgs.length === 1) {
    const r = await fbCall(`/${page}/photos`, { url: imgs[0], message, access_token: t.token });
    return { id: r.post_id || r.id, url: postUrl(r.post_id || r.id) };
  }
  if (imgs.length > 1) {
    const ids = [];
    for (const u of imgs.slice(0, 10)) ids.push((await fbCall(`/${page}/photos`, { url: u, published: 'false', access_token: t.token })).id);
    const r = await fbCall(`/${page}/feed`, { message, ...Object.fromEntries(ids.map((id, k) => [`attached_media[${k}]`, JSON.stringify({ media_fbid: id })])), access_token: t.token });
    return { id: r.id, url: postUrl(r.id) };
  }
  const r = await fbCall(`/${page}/feed`, { message, ...(isOwn(d) && !ownLink(d) ? {} : { link: withNet(linkFull(d), 'fb') }), access_token: t.token });
  return { id: r.id, url: postUrl(r.id) };
}
/** System User token → the Page and its own token (app.id = the page id, optional when the token sees one page). */
async function fbConnect(secret, app) {
  try {
    const acc = await fbCall('/me/accounts', { fields: 'id,name,access_token', limit: '50', access_token: app.secret }, 'GET').catch(() => ({ data: [] }));
    let pg = (acc.data || []).find((x) => !app.id || String(x.id) === String(app.id));
    if (!pg && app.id) pg = await fbCall(`/${app.id}`, { fields: 'id,name,access_token', access_token: app.secret }, 'GET');
    if (!pg?.id) return { error: 'fbpage', m: `маркер не видит ни одной страницы: назначь страницу системному пользователю Safir${await fbWhy(app.secret)}` };
    await srv(secret, { tok: { fb: { page: String(pg.id), name: pg.name || '', token: pg.access_token || app.secret } } });
    return { ok: true, name: pg.name || '' };
  } catch (e) {
    return { error: 'fbtoken', m: `${String(e?.message || e).replace(/^facebook: /, '').slice(0, 160)}${await fbWhy(app.secret)}` };
  }
}
/** What the token is and may do: who it belongs to, the granted rights, the pages it sees (never the token itself). */
async function fbWhy(token) {
  const me = await fbCall('/me', { fields: 'id,name', access_token: token }, 'GET').catch((e) => ({ err: String(e?.message || e).slice(0, 80) }));
  const pm = await fbCall('/me/permissions', { access_token: token }, 'GET').catch(() => ({ data: [] }));
  const acc = await fbCall('/me/accounts', { fields: 'id,name', access_token: token }, 'GET').catch((e) => ({ err: String(e?.message || e).slice(0, 80) }));
  const granted = (pm.data || []).filter((x) => x.status === 'granted').map((x) => x.permission);
  const need = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'].filter((x) => !granted.includes(x));
  return ` · маркер: ${me.name || me.err || '?'} (${me.id || '-'}) · нет прав: ${need.join(', ') || 'всё есть'} · страниц видно: ${acc.err ? acc.err : (acc.data || []).map((x) => `${x.name} ${x.id}`).join(', ') || 0}`;
}
// Threads (26.12.2026, mockup /mnt/project-files/safir-threads): the profile @livingmuslimapp. A System User token does not
// work there: its own login (OAuth) with the Threads App ID and secret of the same Meta app, a token of 60 days that is
// renewed by itself (tok.th = {token, exp, user, name}). A post is a container first, then «publish», as in Instagram.
const TH = 'https://graph.threads.com/v1.0';
const TH_REDIRECT = `${HOME}/safir/th`;
async function thCall(path, params, method = 'GET') { return igCall(path, params, method, TH).catch((e) => { throw new Error(String(e?.message || e).replace(/^instagram:/, 'threads:')); }); }
/** One step a minute: the pictures of a carousel → the post → «publish». Returns {done, id, url} or {wait, container?, kids?}. */
export async function pubTh(tok, d) {
  const t = tok.th || {};
  if (!t.token) throw new Error('threads: не подключён');
  const user = t.user || 'me';
  const was = d.pub?.th || {};
  const make = (p) => thCall(`/${user}/threads`, { ...p, access_token: t.token }, 'POST').then((c) => String(c.id));
  const state = async (id) => {
    const s = await thCall(`/${id}`, { fields: 'status,error_message', access_token: t.token });
    if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`threads: ${s.error_message || s.status}`);
    return s.status;
  };
  const out = async (id) => ({ done: true, id: String(id), url: (await thCall(`/${id}`, { fields: 'permalink', access_token: t.token }).catch(() => ({}))).permalink || '' });
  const tx = thText(d, linkFull(d), isIgPost(d));
  const post = { text: tx.text, ...(tx.tag ? { topic_tag: tx.tag } : {}) };
  if (!was.container) {
    // Meta asks to mark a realistic video made by a model
    if (d.kind === 'reel') return { wait: true, container: await make({ media_type: 'VIDEO', video_url: d.media.video, ...(isOwn(d) ? {} : { is_made_with_ai: 'true' }), ...post }) };
    if (was.kids?.length) {
      for (const k of was.kids) if ((await state(k)) !== 'FINISHED') return { wait: true, kids: was.kids };
      return { wait: true, container: await make({ media_type: 'CAROUSEL', children: was.kids.join(','), ...post }) };
    }
    const imgs = [];
    for (const u of picsOf(d).slice(0, 20)) imgs.push(await netPic(d, u)); // 4:5 JPEG, as in Instagram
    if (!imgs.length) return { wait: true, container: await make({ media_type: 'TEXT', ...post }) };
    if (imgs.length === 1) return { wait: true, container: await make({ media_type: 'IMAGE', image_url: imgs[0], ...post }) };
    const kids = [];
    for (const u of imgs) kids.push(await make({ media_type: 'IMAGE', image_url: u, is_carousel_item: 'true' }));
    return { wait: true, kids };
  }
  const st = await state(was.container);
  // it went out, but the answer was lost last time: the newest post of the profile is this one
  if (st === 'PUBLISHED') {
    const last = await thCall(`/${user}/threads`, { fields: 'id,permalink', limit: '1', access_token: t.token }).catch(() => ({}));
    return { done: true, id: String(last.data?.[0]?.id || was.container), url: last.data?.[0]?.permalink || '' };
  }
  if (st !== 'FINISHED') return { wait: true, container: was.container };
  // the container stays after an error here: the next try first asks whether the post is out, so it never goes out twice
  const p = await thCall(`/${user}/threads_publish`, { creation_id: was.container, access_token: t.token }, 'POST').catch((e) => { throw Object.assign(e, { keep: true }); });
  return out(p.id);
}
/** When a network of the item goes out: its own time, else the item's. */
const timeOf = (d, p) => Date.parse(d.script?.times?.[p.slice(0, 2)] || d.at);
/** The numbers of one post in the networks. need = the rights the Meta key lacks ({ig, fb}). Every call is allowed to fail alone. */
async function statsOf(secret, data, d, { tgn = {}, access = '', need = {} } = {}) {
  const tok = data.tok || {};
  const pub = d.pub || {};
  const at = new Date().toISOString();
  const patch = {};
  const put1 = (p, st) => { patch[p] = { ...pub[p], stats: { ...(pub[p].stats || {}), ...st, at } }; };
  const jobs = [];
  if (pub.fb?.id && tok.fb?.token) jobs.push((async () => {
    const reel = d.kind === 'reel';
    const j = await fbCall(`/${pub.fb.id}`, { fields: reel ? 'likes.summary(true),comments.summary(true)' : 'reactions.summary(true),comments.summary(true),shares', access_token: tok.fb.token }, 'GET').catch(() => null);
    if (!j) return;
    // views need the right read_insights
    const v = await fbCall(`/${pub.fb.id}/${reel ? 'video_insights' : 'insights'}`, { metric: reel ? 'fb_reels_total_plays' : 'post_media_view', ...(reel ? {} : { period: 'lifetime' }), access_token: tok.fb.token }, 'GET').then((x) => x.data?.[0]?.values?.[0]?.value).catch((e) => { if (/permission|\(#(10|200)\)|read_insights/i.test(String(e?.message))) need.fb = true; return undefined; });
    put1('fb', { likes: j.reactions?.summary?.total_count ?? j.likes?.summary?.total_count ?? 0, comments: j.comments?.summary?.total_count ?? 0, shares: j.shares?.count ?? 0, ...(Number.isFinite(Number(v)) && v !== undefined && v !== null ? { views: Number(v) } : {}) });
  })());
  const igIns = (id, metric) => igCall(`/${id}/insights`, { metric, access_token: tok.ig.token }, 'GET', tok.ig.fb ? FB : IG).then((x) => Object.fromEntries((x.data || []).map((m) => [m.name, Number(m.values?.[0]?.value ?? m.total_value?.value) || 0])))
    .catch((e) => { if (/permission|\(#(10|200)\)|instagram_manage_insights/i.test(String(e?.message))) need.ig = true; return {}; });
  if (pub.ig?.id && tok.ig?.token) jobs.push((async () => {
    const j = await igCall(`/${pub.ig.id}`, { fields: 'like_count,comments_count', access_token: tok.ig.token }, 'GET', tok.ig.fb ? FB : IG).catch(() => null);
    if (!j) return;
    const v = await igIns(pub.ig.id, 'views,shares');
    put1('ig', { likes: j.like_count ?? 0, comments: j.comments_count ?? 0, ...('views' in v ? { views: v.views, shares: v.shares || 0 } : {}) });
  })());
  // Instagram keeps the numbers of a story for 24 hours
  if (pub.igs?.id && tok.ig?.token && Date.parse(pub.igs.at || d.at) > Date.now() - 25 * 3600e3) jobs.push((async () => { const v = await igIns(pub.igs.id, 'views'); if ('views' in v) put1('igs', { views: v.views }); })());
  if (pub.th?.id && tok.th?.token) jobs.push((async () => {
    const j = await thCall(`/${pub.th.id}/insights`, { metric: 'views,likes,replies,reposts,quotes', access_token: tok.th.token }).catch(() => null);
    const v = Object.fromEntries((j?.data || []).map((m) => [m.name, Number(m.values?.[0]?.value || 0)]));
    if (j) put1('th', { views: v.views || 0, likes: v.likes || 0, comments: v.replies || 0, shares: (v.reposts || 0) + (v.quotes || 0) });
  })());
  if (pub.yt?.id && access) jobs.push((async () => {
    const j = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${pub.yt.id}`, { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15000) }).then((r) => r.json()).catch(() => null);
    const st = j?.items?.[0]?.statistics;
    if (st) put1('yt', { views: Number(st.viewCount || 0), likes: Number(st.likeCount || 0), comments: Number(st.commentCount || 0) });
  })());
  if (pub.tg?.id && tgn[pub.tg.id]) put1('tg', tgn[pub.tg.id]);
  await Promise.all(jobs);
  return patch;
}
/** Followers of every connected network now; a network that does not answer is left out. */
async function followersOf(cfg, tok, access) {
  const out = {};
  const set = (p) => (n) => { if (Number.isFinite(Number(n)) && n !== undefined && n !== null) out[p] = Number(n); };
  const no = () => {};
  await Promise.all([
    cfg.tg_chat ? tg('getChatMemberCount', { chat_id: cfg.tg_chat }).then(set('tg')).catch(no) : null,
    tok.ig?.token ? igCall(`/${tok.ig.user || 'me'}`, { fields: 'followers_count', access_token: tok.ig.token }, 'GET', tok.ig.fb ? FB : IG).then((x) => set('ig')(x.followers_count)).catch(no) : null,
    tok.fb?.token && tok.fb.page ? fbCall(`/${tok.fb.page}`, { fields: 'followers_count', access_token: tok.fb.token }, 'GET').then((x) => set('fb')(x.followers_count)).catch(no) : null,
    tok.th?.token ? thCall(`/${tok.th.user || 'me'}/threads_insights`, { metric: 'followers_count', access_token: tok.th.token }).then((x) => set('th')(x.data?.[0]?.total_value?.value)).catch(no) : null,
    access ? fetch('https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true', { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15000) }).then((r) => r.json()).then((x) => set('yt')(x.items?.[0]?.statistics?.subscriberCount)).catch(no) : null,
  ]);
  return out;
}
/**
 * «Статистика» (26.12.2026): once an hour the numbers of the posts of the last 7 days, once a night of the last 40 days
 * (supabase/safir-stats.sql), and the followers of the day: st.an = { at, f: { «2026-12-26»: { tg, ig … } }, need }.
 * Telegram gives a bot no views: they come from the public page of the channel.
 */
export async function statsTick(secret, data, { all = false } = {}) {
  const tok = data.tok || {};
  const cfg = data.cfg || {};
  const more = all ? await rpc('lm_safir_out', { p_secret: secret }).catch(() => null) : null;
  const was = (x) => outKeys(x).some((p) => x.pub?.[p]?.id);
  const list = (Array.isArray(more) ? more : (data.items || []).filter((x) => x.status === 'out' && Date.parse(x.at) > Date.now() - 7 * DAY)).filter(was).slice(0, all ? 150 : 40);
  const access = tok.yt?.refresh ? await ytAccess(secret, cfg, tok).catch(() => '') : '';
  const tgn = await tgNumbers(cfg.tg_chat, list.map((d) => d.pub?.tg?.id).filter(Boolean), all ? 12 : 4).catch((e) => { console.error('safir tg page', e?.message); return {}; });
  const need = {};
  let n = 0;
  for (let k = 0; k < list.length; k += 5) {
    const got = await Promise.all(list.slice(k, k + 5).map(async (d) => ({ id: d.id, patch: { pub: await statsOf(secret, data, d, { tgn, access, need }).catch(() => ({})) } })));
    const full = got.filter((x) => Object.keys(x.patch.pub).length);
    if (full.length) { await srv(secret, { upd: full }).catch(() => {}); n += full.length; }
  }
  const f = await followersOf(cfg, tok, access);
  const an = data.st?.an || {};
  const day = amsterdam().day;
  const days = Object.fromEntries(Object.entries({ ...(an.f || {}), [day]: { ...(an.f?.[day] || {}), ...f } }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-100));
  const metaSeen = list.some((d) => d.pub?.ig?.id || d.pub?.fb?.id);
  await srv(secret, { st: { an: { at: new Date().toISOString(), f: days, need: metaSeen ? need : an.need || {} } } });
  return `stats ${n}`;
}

export async function publishDue(secret, data) {
  const cfg = data.cfg || {};
  const tok = data.tok || {};
  const now = Date.now();
  const out = [];
  for (const d of (data.items || []).filter((x) => x.status === 'sched' && outKeys(x).some((p) => timeOf(x, p) <= now)).slice(0, 3)) {
    const keys = outKeys(d);
    // an own video is big: its upload can last longer than a minute, and the next run must not send it a second time
    const big = isOwn(d) && d.kind === 'reel';
    if (big) {
      if (locked(d, now)) { out.push(`${d.id} is going out`); continue; }
      const tries = (Number(d.pub?.tries) || 0) + (d.pub?.lock ? 1 : 0);
      if (tries >= 3) { await upd(secret, d.id, { status: keys.some((p) => d.pub?.[p]?.id) ? 'out' : 'fail', err: 'видео не успело загрузиться за 3 попытки', pub: { lock: null, tries: 0 } }); await notify(secret, 'Сафир', `«${d.topic}»: видео не успело загрузиться за 3 попытки. Сохрани его меньше размером и попробуй ещё раз.`, { url: '/app/?go=safir', agent: 'safir', kind: 'error' }).catch(() => {}); continue; }
      await upd(secret, d.id, { pub: { lock: new Date().toISOString(), tries } });
    }
    if (d.kind === 'reel' && !d.media?.video) { await upd(secret, d.id, { status: 'fail', err: 'нет видео' }); continue; }
    if (d.kind === 'reel' && d.media?.mix === 'todo') { out.push(`${d.id} waits for the mix`); continue; }
    const pub = { ...(d.pub || {}) };
    const err = { ...(pub.err || {}) };
    let waiting = false;
    for (const p of keys) {
      if (pub[p]?.id) continue;
      if ((err[p]?.n || 0) >= 3) continue;
      // a network with its own later time waits for it (the item stays «sched»)
      if (timeOf(d, p) > now) { waiting = true; continue; }
      try {
        if (p === 'tg') pub.tg = { ...(await pubTg(cfg, d)), at: new Date().toISOString() };
        else if (p === 'yt') pub.yt = { ...(await pubYt(secret, cfg, tok, d)), at: new Date().toISOString() };
        else if (p === 'fb') pub.fb = { ...(await pubFb(tok, d)), at: new Date().toISOString() };
        else if (p === 'ig') {
          const r = await pubIg(cfg, tok, d);
          if (r.wait) { pub.ig = { container: r.container }; waiting = true; } else pub.ig = { id: r.id, url: r.url, at: new Date().toISOString(), container: pub.ig?.container };
        }
        else if (p === 'igs') {
          const r = await pubIgStory(tok, d);
          if (r.wait) { pub.igs = { container: r.container }; waiting = true; } else pub.igs = { id: r.id, url: r.url, at: new Date().toISOString() };
        }
        else if (p === 'fbs') pub.fbs = { ...(await pubFbStory(tok, d)), at: new Date().toISOString() };
        else if (p === 'th') {
          const r = await pubTh(tok, d);
          if (r.wait) { pub.th = { container: r.container, kids: r.kids }; waiting = true; } else pub.th = { id: r.id, url: r.url, at: new Date().toISOString() };
        }
        delete err[p];
      } catch (e) {
        err[p] = { n: (err[p]?.n || 0) + 1, m: String(e?.message || e).slice(0, 200), at: new Date().toISOString() };
        if (p === 'ig') { if (isOwn(d)) pub.ig = {}; else delete pub.ig; }
        if (p === 'igs') pub.igs = {};
        if (p === 'th' && !e?.keep) pub.th = {}; // the base merges pub key by key: an empty one makes a new container
      }
      if (big) await upd(secret, d.id, { pub: { [p]: pub[p] || {}, err } }).catch(() => {});
    }
    pub.err = err;
    if (big) { pub.lock = null; pub.tries = 0; }
    const done = keys.every((p) => pub[p]?.id);
    const dead = keys.every((p) => pub[p]?.id || (err[p]?.n || 0) >= 3);
    const status = done ? 'out' : (!waiting && dead ? (keys.some((p) => pub[p]?.id) ? 'out' : 'fail') : 'sched');
    await upd(secret, d.id, { status, pub, ...(big && d.media.small ? { media: { small: d.media.small } } : {}), err: Object.values(err).map((e) => e.m).join(' · ').slice(0, 400) });
    out.push(`${d.id} ${status}`);
    if (status !== 'sched' && Object.keys(err).length) {
      await notify(secret, 'Сафир', `«${d.topic}»: не вышло в ${Object.keys(err).map((p) => NET_NAME[p] || p).join(', ')}. ${Object.values(err)[0].m}`, { url: '/app/?go=safir', agent: 'safir', kind: 'error' }).catch(() => {});
    }
  }
  return out.join(', ');
}

// ---------- «Руки»: правка уже вышедшего поста (20.12.2026, api/_hands.js) ----------
// Only after the owner's «Применить». The new words go into the item first (script.text / caption / net.yt), then the
// network itself: Telegram edits the message by the bot; Facebook edits the page post; YouTube needs the right to edit
// (the channel was connected with upload + read only, so it may answer 403) and Instagram's API does not change a
// caption at all, Threads neither — those come back as { manual } with the text to paste by hand and the link.
export const OUT_NETS = ['tg', 'yt', 'ig', 'fb', 'th'];
export async function safirOutEdit(secret, id, net, { text = '', title = '' } = {}) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) throw new Error('nosecret');
  const d = (data.items || []).find((x) => x.id === Number(id));
  if (!d) throw new Error('нет такого поста');
  const pub = d.pub || {};
  if (!pub[net]?.id) throw new Error(`пост не выходил в ${NET_NAME[net] || net}`);
  const s = { ...(d.script || {}) };
  const t = clip(text, 4000);
  if (net === 'tg') { if (d.kind === 'reel') s.caption = t; else { s.text = t; s.parts = null; s.html = null; } } // the item's script is merged key by key: null clears
  else if (net === 'yt') s.net = { ...(s.net || {}), yt: { title: clip(title || s.net?.yt?.title || s.title || d.topic, 90), desc: t || s.net?.yt?.desc || '' } };
  else if (net === 'fb') s.net = { ...(s.net || {}), fb: { ...(s.net?.fb || {}), text: t } };
  else if (net === 'th') s.net = { ...(s.net || {}), th: { ...(s.net?.th || {}), text: thCut(t) } };
  else if (net === 'ig') s.caption = t;
  if (isOwn(d)) { Object.assign(s, { text: d.script.text, caption: '', parts: undefined, html: undefined }); if (net === 'tg' || net === 'ig') s.net = { ...(s.net || {}), [net]: { ...(s.net?.[net] || {}), text: t } }; }
  const nd = { ...d, script: s };
  const before = net === 'yt' ? { title: d.script?.net?.yt?.title || d.script?.title || d.topic, text: d.script?.net?.yt?.desc || '' } : { text: net === 'tg' && d.kind !== 'reel' ? (d.script?.text || '') : net === 'fb' ? fbText(d) : net === 'th' ? thText(d, linkFull(d), isIgPost(d)).text : (d.script?.caption || '') };
  const link = pub[net]?.url || '';
  if (net === 'ig') { await upd(secret, d.id, { script: s }); return { manual: 'Instagram не даёт менять подпись через API: открой пост, «Изменить» и вставь новый текст.', link, before }; }
  if (net === 'th') { await upd(secret, d.id, { script: s }); return { manual: 'Threads не даёт менять вышедший пост через API: открой его и исправь сам (это можно только в первые минуты) или удали и выложи заново.', link, before }; }
  try {
    if (net === 'tg') {
      const chat = data.cfg?.tg_chat;
      if (!chat) throw new Error('telegram: канал не указан');
      const caption = d.kind === 'reel' || (picsOf(d).length > 0 && htmlLen(tgHtmlOf(nd)) <= 1024);
      const html = d.kind === 'reel' ? reelHtml(nd) : tgHtmlOf(nd);
      const one = (cap) => (cap ? tg('editMessageCaption', { chat_id: chat, message_id: pub.tg.id, caption: html, parse_mode: 'HTML' })
        : tg('editMessageText', { chat_id: chat, message_id: pub.tg.id, text: html, parse_mode: 'HTML', link_preview_options: d.media?.img ? { prefer_large_media: true, show_above_text: true } : { is_disabled: true } }));
      // if the guess of text vs caption was wrong, Telegram says so: the other one then
      await one(caption).catch((e) => (/no text|no caption|there is no/i.test(String(e?.message)) ? one(!caption) : Promise.reject(e)));
    } else if (net === 'fb') {
      const tk = data.tok?.fb?.token;
      if (!tk) throw new Error('facebook: не подключён');
      await fbCall(`/${pub.fb.id}`, { message: fbText(nd), access_token: tk });
    } else if (net === 'yt') {
      const access = await ytAccess(secret, data.cfg || {}, data.tok || {});
      const cur = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${pub.yt.id}`, { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15000) }).then((r) => r.json());
      const sn = cur?.items?.[0]?.snippet;
      if (!sn) throw new Error('youtube: видео не найдено');
      const r = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet', {
        method: 'PUT', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ id: pub.yt.id, snippet: { title: clip(`${s.net.yt.title} #Shorts`, 100), description: clip(s.net.yt.desc, 4900), categoryId: sn.categoryId || '22', tags: sn.tags, defaultLanguage: sn.defaultLanguage } }),
      });
      if (r.status === 403 || r.status === 401) { await upd(secret, d.id, { script: s }); return { manual: 'YouTube подключён только на загрузку: правку вставь сам в YouTube Studio. Чтобы Сафир правил сам, YouTube нужно переподключить с правом правки.', link: `https://studio.youtube.com/video/${pub.yt.id}/edit`, before }; }
      if (!r.ok) throw new Error(`youtube: ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`);
    }
  } catch (e) {
    const m = String(e?.message || e);
    if (/message is not modified/i.test(m)) return { ok: true, same: true, link, before };
    throw e;
  }
  await upd(secret, d.id, { script: s });
  return { ok: true, link, before };
}

/** «Снять» (шаг 2 «Доверие», 20.12.2026): a Telegram post that went out by itself is taken back within 24 hours. */
export async function safirOutRemove(secret, id) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const d = (data?.items || []).find((x) => x.id === Number(id));
  if (!d) throw new Error('нет такого поста');
  const chat = data.cfg?.tg_chat;
  if (d.status === 'sched') { await upd(secret, d.id, { status: 'script' }); return { back: true }; }
  if (d.pub?.tg?.id && chat) await tg('deleteMessage', { chat_id: chat, message_id: d.pub.tg.id }).catch((e) => { if (!/not found|can't be deleted/i.test(String(e?.message))) throw e; });
  await upd(secret, d.id, { status: 'skip', err: 'снято Ильгизом', pub: { tg: null } });
  return { ok: true };
}

// ---------- «Сафир сам догружает пропущенные площадки» (14.12.2026, хозяева каналов) ----------
// A reel that went out lately but is missing on a network that is connected now (YouTube was off, Meta was blocked …):
// Сафир notices it, tells the owner once «догружу в HH:MM, если не скажешь не надо», and then puts only that network
// back into the queue (publishDue skips the networks where it is already out). script.miss = { yt: { seen, due, off?, done? } }.
export const MISS_NETS = ['yt', 'ig', 'fb', 'th'];
export function netOn(p, cfg, tok) {
  const plats = Array.isArray(cfg.plats) && cfg.plats.length ? cfg.plats : ['ig', 'yt', 'tg'];
  if (p === 'yt') return plats.includes('yt') && Boolean(tok.yt?.refresh);
  if (p === 'ig') return plats.includes('ig') && Boolean(tok.ig?.token);
  if (p === 'fb' || p === 'th') return autoNets(tok, cfg).includes(p);
  return false;
}
/** The networks this item is missing, now that they work. Only reels that went out at least once, in the last 7 days. */
export function missedOf(d, cfg, tok, now = Date.now()) {
  if (d.kind !== 'reel' || d.status !== 'out' || !d.media?.video) return [];
  const at = Date.parse(d.at || 0);
  if (!(at > now - 7 * 86400000) || at > now) return [];
  const pub = d.pub || {};
  if (!['tg', ...MISS_NETS].some((p) => pub[p]?.id)) return [];
  // Instagram, Facebook and Threads only when they were meant for this post and failed (the owner may switch them off per post);
  // when he chose the networks himself (script.to, or his own post), nothing else is ever added;
  // YouTube also when it was off for everyone (until the API audit, 09.12) and is on again.
  return MISS_NETS.filter((p) => netOn(p, cfg, tok) && !pub[p]?.id && ((p === 'yt' && !isOwn(d) && !d.script?.to) || (d.plats || []).includes(p)) && !d.script?.miss?.[p]?.done && !d.script?.miss?.[p]?.off);
}
/** When to upload: in 3 hours, but never at night in Amsterdam (then 09:00). */
export function missDue(now = new Date()) {
  const t = new Date(now.getTime() + 3 * 3600000);
  const a = amsterdam(t);
  if (a.hh >= 8 && a.hh < 22) return t;
  const day = a.hh >= 22 ? amsterdam(new Date(t.getTime() + 12 * 3600000)).day : a.day;
  return amsAt(day, 9, 0);
}
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
async function missedTick(secret, data) {
  const cfg = data.cfg || {};
  const tok = data.tok || {};
  const now = Date.now();
  const out = [];
  for (const d of data.items || []) {
    const nets = missedOf(d, cfg, tok, now);
    if (!nets.length) continue;
    const miss = { ...(d.script?.miss || {}) };
    const fresh = nets.filter((p) => !miss[p]?.due);
    if (fresh.length) {
      const due = cfg.miss_auto === false ? null : missDue(new Date(now));
      for (const p of fresh) miss[p] = { seen: new Date(now).toISOString(), due: due ? due.toISOString() : 'ask' };
      await upd(secret, d.id, { script: { miss } });
      const names = fresh.map((p) => NET_NAME[p]).join(', ');
      await notify(secret, 'Сафир', due ? `Ролик «${clip(d.topic, 70)}» вышел без ${names}. Догружу сам в ${hm(due)}, если не нажмёшь «Не надо» в моей комнате.` : `Ролик «${clip(d.topic, 70)}» вышел без ${names}. Догрузить? Кнопка в моей комнате.`, { url: '/app/?go=safir', agent: 'safir', kind: 'ask' }).catch(() => {});
      out.push(`${d.id} missed ${fresh.join(',')}`);
      continue;
    }
    const due = nets.filter((p) => miss[p]?.due && miss[p].due !== 'ask' && Date.parse(miss[p].due) <= now);
    if (!due.length) continue;
    const iso = new Date(now).toISOString();
    for (const p of due) miss[p] = { ...miss[p], done: iso };
    const err = { ...(d.pub?.err || {}) };
    for (const p of due) delete err[p];
    const times = { ...(d.script?.times || {}) };
    for (const p of due) times[p] = iso;
    await upd(secret, d.id, { plats: [...new Set([...(d.plats || []), ...due])], status: 'sched', script: { miss, times }, pub: { err } });
    out.push(`${d.id} upload ${due.join(',')}`);
  }
  return out.join(', ');
}
/** The owner's buttons: «Не надо» (off) or «Догрузить сейчас» (now). */
export async function missAct(secret, d, p, what) {
  if (!MISS_NETS.includes(p)) return false;
  const miss = { ...(d.script?.miss || {}) };
  miss[p] = what === 'now' ? { ...(miss[p] || {}), seen: miss[p]?.seen || new Date().toISOString(), due: new Date().toISOString(), off: undefined } : { ...(miss[p] || {}), off: true };
  await upd(secret, d.id, { script: { miss } });
  return true;
}

// ---------- connecting YouTube and Instagram ----------
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
/** The secret of a Meta app: 32 signs 0-9 a-f. */
const TH_SECRET = /^[0-9a-f]{32}$/i;
export async function safirAuth(secret, p, member = false) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const app = data?.cfg?.apps?.[p];
  if (p === 'fb') return app?.secret ? fbConnect(secret, app) : { error: 'noapp' };
  if (!app?.id || !app?.secret) return { error: 'noapp' };
  if (p === 'ig' && /^EAA/.test(app.secret)) return igSysConnect(secret, app);
  if (p === 'th' && !TH_SECRET.test(app.secret)) return { error: 'thsecret' }; // the Meta key pasted here by mistake: say so before Threads does
  // a person of the team comes back to «Штаб», not to the owner's screen in the app
  const state = `${p}.${member ? 'hq.' : ''}${rand()}`;
  await srv(secret, { oauth: state });
  if (p === 'yt') {
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.search = new URLSearchParams({ client_id: app.id, redirect_uri: YT_REDIRECT, response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl', state }).toString();
    return { url: u.toString() };
  }
  if (p === 'th') {
    const u = new URL('https://threads.com/oauth/authorize');
    u.search = new URLSearchParams({ client_id: app.id, redirect_uri: TH_REDIRECT, response_type: 'code', scope: 'threads_basic,threads_content_publish,threads_manage_insights,threads_read_replies,threads_manage_replies', state }).toString();
    return { url: u.toString() };
  }
  const u = new URL('https://www.instagram.com/oauth/authorize');
  u.search = new URLSearchParams({ client_id: app.id, redirect_uri: IG_REDIRECT, response_type: 'code', scope: 'instagram_business_basic,instagram_business_content_publish', state }).toString();
  return { url: u.toString() };
}
/** System User token of the business portfolio: id = the Instagram profile ID, secret = the token. No redirect, never expires. */
async function igSysConnect(secret, app) {
  if (!/^\d{5,30}$/.test(String(app.id))) return { error: 'igid' };
  try {
    const me = await igCall(`/${app.id}`, { fields: 'id,username', access_token: app.secret }, 'GET', FB);
    await srv(secret, { oauth: '', tok: { ig: { token: app.secret, fb: true, exp: '', user: String(me.id || app.id), name: me.username || '' } } });
    return { ok: true, name: me.username || '' };
  } catch (e) {
    return { error: 'igtoken', m: String(e?.message || e).replace(/^instagram: /, '').slice(0, 200) };
  }
}
/** Google / Instagram / Threads send the owner back here (vercel.json /safir/yt|ig|th → api/push-tick.js?safir=yt|ig|th). */
export async function safirCallback(secret, p, q) {
  const back = (r) => (/^[a-z]+\.hq\./.test(String(q.state || '')) ? `${HOME}/hq?v=safir&safir=${p}-${r}` : `${HOME}/app/?go=safir&safir=${p}-${r}`);
  if (!secret) return back('nosecret');
  if (q.error) return back(q.error === 'access_denied' ? 'denied' : 'error');
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const app = data?.cfg?.apps?.[p];
  if (!app?.id || !q.code || !q.state || q.state !== data.oauth_state || !String(q.state).startsWith(`${p}.`) || Date.now() - Date.parse(data.oauth_at || 0) > 30 * 60000) return back('state');
  try {
    if (p === 'yt') {
      const r = await fetch(G_TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: String(q.code), client_id: app.id, client_secret: app.secret, redirect_uri: YT_REDIRECT, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({}));
      if (!j.refresh_token) return back('norefresh');
      const ch = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${j.access_token}` }, signal: AbortSignal.timeout(15000) }).then((x) => x.json()).catch(() => ({}));
      const c = ch.items?.[0];
      await srv(secret, { oauth: '', tok: { yt: { refresh: j.refresh_token, access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000, channel: c?.id || '', title: c?.snippet?.title || '' } } });
      return back(c ? 'ok' : 'nochannel');
    }
    if (p === 'th') {
      const j = await thCall('https://graph.threads.com/oauth/access_token', { client_id: app.id, client_secret: app.secret, grant_type: 'authorization_code', redirect_uri: TH_REDIRECT, code: String(q.code).replace(/#_$/, '') }, 'POST');
      const long = await thCall('https://graph.threads.com/access_token', { grant_type: 'th_exchange_token', client_secret: app.secret, access_token: j.access_token });
      // the id comes from the profile as a string: in the answer above it is a number too long for JavaScript
      const me = await thCall('/me', { fields: 'id,username', access_token: long.access_token });
      await srv(secret, { oauth: '', tok: { th: { token: long.access_token, exp: new Date(Date.now() + (Number(long.expires_in) || 5184000) * 1000).toISOString(), user: String(me.id || ''), name: me.username || '', cm: true } } });
      return back('ok');
    }
    const r = await fetch('https://api.instagram.com/oauth/access_token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: app.id, client_secret: app.secret, grant_type: 'authorization_code', redirect_uri: IG_REDIRECT, code: String(q.code).replace(/#_$/, '') }), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!j.access_token) return back('token');
    const long = await igCall('https://graph.instagram.com/access_token', { grant_type: 'ig_exchange_token', client_secret: app.secret, access_token: j.access_token });
    const me = await igCall('/me', { fields: 'user_id,username', access_token: long.access_token }).catch(() => ({}));
    await srv(secret, { oauth: '', tok: { ig: { token: long.access_token, exp: new Date(Date.now() + (Number(long.expires_in) || 5184000) * 1000).toISOString(), user: String(me.user_id || j.user_id || ''), name: me.username || '' } } });
    return back('ok');
  } catch (e) {
    console.error('safir cb', p, e?.message);
    return back('token');
  }
}
/** The Instagram token lives 60 days: renewed when less than 10 are left. */
async function igRefresh(secret, tok) {
  const t = tok.ig;
  if (!t?.token || t.fb || Date.parse(t.exp || 0) - Date.now() > 10 * DAY) return '';
  const j = await igCall('https://graph.instagram.com/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: t.token });
  await srv(secret, { tok: { ig: { ...t, token: j.access_token, exp: new Date(Date.now() + (Number(j.expires_in) || 5184000) * 1000).toISOString() } } });
  return 'ig renewed';
}
/** The Threads token lives 60 days too (renewed only while the profile is public). */
export async function thRefresh(secret, tok) {
  const t = tok.th;
  if (!t?.token || Date.parse(t.exp || 0) - Date.now() > 10 * DAY) return '';
  const j = await thCall('https://graph.threads.com/refresh_access_token', { grant_type: 'th_refresh_token', access_token: t.token });
  await srv(secret, { tok: { th: { ...t, token: j.access_token, exp: new Date(Date.now() + (Number(j.expires_in) || 5184000) * 1000).toISOString() } } });
  return 'th renewed';
}

// ---------- the time came, the post did not go ----------
/**
 * Nothing goes out by itself: only what the owner sent («Опубликовать», status «sched») and, if he turned it on,
 * «Аят сам». A post whose time came while it still waits for him (no video, not approved) stays where it is;
 * he gets one push for that time (pub.late = at), and the page shows «Время прошло» (src/safir.ts sfLate).
 */
export const LATE_ST = ['todo', 'script', 'ready', 'shoot', 'fail'];
export const lateWhy = (d) => (d.status === 'shoot' ? 'видео ещё снимается'
  : d.kind === 'reel' && !d.media?.video ? (d.status === 'fail' ? 'видео не снялось' : 'видео ещё не снято')
  : d.status === 'todo' ? 'текст ещё пишется' : d.status === 'fail' ? 'не вышло с ошибкой' : 'ждёт твоего «Опубликовать»');
async function lateTick(secret, items) {
  const now = Date.now();
  const late = items.filter((x) => LATE_ST.includes(x.status) && x.at && Date.parse(x.at) <= now && Date.parse(x.at) > now - 3 * DAY && x.pub?.late !== x.at);
  if (!late.length) return '';
  const a = amsterdam();
  if (a.hh < 8 || a.hh >= 22) return ''; // at night he is not woken: the push comes in the morning
  const hm = (iso) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
  const list = late.slice(0, 3).map((d) => `«${d.topic}» (${hm(d.at)}): ${lateWhy(d)}`).join('; ');
  await notify(secret, 'Сафир', `Время вышло, но ${late.length === 1 ? 'пост не опубликован' : `${late.length} поста не опубликованы`}: ${list}${late.length > 3 ? ' и ещё' : ''}. Без тебя они не выйдут: открой и реши.`, { url: '/app/?go=safir', agent: 'safir', kind: 'ask' }).catch(() => {});
  await srv(secret, { upd: late.map((d) => ({ id: d.id, patch: { pub: { late: d.at } } })) }); // the time it was late for: a new time gets a new push
  return `late ${late.length}`;
}

// ---------- the minute cron (api/push-tick.js) ----------
/** The text (and pictures) are written already. */
export const hasDraft = (d) => isOwn(d) || Boolean(d.kind === 'reel' ? d.script?.video_prompt : isIgPost(d) ? d.script?.slides?.length : d.script?.text);

export async function safirCron(secret, client, oidc, { force = false, paused = false } = {}) {
  const data = await rpc('lm_safir_data', { p_secret: secret }).catch(() => null);
  const cfg = data?.cfg || {};
  if (!data || !cfg.hired) return 'off';
  const a = amsterdam();
  const log = [];
  // videos in work and posts that are due: every minute (even on pause the owner's own «Опубликовать» goes out)
  if ((data.items || []).some((x) => x.status === 'shoot')) log.push(await pollVideos(secret, data.items, oidc, cfg));
  if ((data.items || []).some((x) => (x.script?.frames || []).some((f) => f.st === 'todo' || f.st === 'job'))) log.push(await sceneTick(secret, data.items, oidc).catch((e) => `scenes ${String(e?.message || e).slice(0, 60)}`));
  if ((data.items || []).some((x) => x.media?.asm === 'todo')) log.push(await asmDue(secret, data.items, cfg).catch((e) => `asm ${String(e?.message || e).slice(0, 60)}`));
  if ((data.items || []).some((x) => x.media?.mix === 'todo')) log.push(await remixDue(secret, data.items, cfg).catch((e) => `mix ${String(e?.message || e).slice(0, 60)}`));
  if ((data.items || []).some((x) => x.status === 'sched' && Date.parse(x.at) <= Date.now())) log.push(await publishDue(secret, data));
  // the numbers cost nothing, so they come on a pause too
  if (a.mm === 41) log.push(await statsTick(secret, data, { all: a.hh === 4 }).catch((e) => `stats ${String(e?.message || e).slice(0, 60)}`));
  // «Комментарии» (26.12.2026): reading is free, so on a pause too; the drafts and the answers wait (api/_safir_comments.js)
  if (a.mm % 5 === 3) log.push(await import('./_safir_comments.js').then((m) => m.cmTick(secret, client, data, a, { paused: Boolean(cfg.off || paused) })).catch((e) => `cm ${String(e?.message || e).slice(0, 60)}`));
  if (a.hh === 3 && a.mm === 51) log.push(await ownTidy(data.items || [], (id, patch) => upd(secret, id, patch)).catch((e) => `own ${String(e?.message || e).slice(0, 60)}`));
  if ((cfg.off || paused) && !force) return log.filter(Boolean).join(' | ') || 'paused';
  if (a.mm % 5 === 4) log.push(await lateTick(secret, data.items || []).catch((e) => `late ${String(e?.message || e).slice(0, 60)}`));
  // scripts of the approved items: 2 at a time, every 5 minutes
  if (force || a.mm % 5 === 2) {
    // approved items whose draft he already saw: no new text, straight on
    const items = data.items || [];
    const drafted = items.filter((x) => x.status === 'todo' && hasDraft(x));
    for (const d of drafted) {
      const auto = cfg.tg_auto && d.kind === 'tg' && !isIgPost(d) && d.src === 'ayah' && Number(d.script?.sura) > 0;
      await upd(secret, d.id, { status: auto ? 'sched' : 'script' }).catch(() => {});
    }
    if (drafted.length) log.push(`${drafted.length} drafted`);
    // approved first, then the drafts of the plan (so he can open every item before «Утвердить»)
    const todo = [...items.filter((x) => x.status === 'todo' && !hasDraft(x)), ...items.filter((x) => x.status === 'plan' && !hasDraft(x) && !x.err)]
      .sort((x, y) => (x.status === y.status ? Date.parse(x.at) - Date.parse(y.at) : x.status === 'todo' ? -1 : 1)).slice(0, 2);
    for (const d of todo) {
      if (!client) break;
      try {
        const sc = await writeOne(secret, client, cfg, d, oidc);
        log.push(`${d.id} script`);
        // its own Facebook and Threads texts right away (≈ $0.005 each), so the tabs are ready when he opens the post
        await netFits(secret, client, cfg, { ...d, script: { ...d.script, ...sc } });
      } catch (e) { await upd(secret, d.id, { err: String(e?.message || e).slice(0, 300) }).catch(() => {}); log.push(`${d.id} ${String(e?.message || e).slice(0, 60)}`); }
    }
    if (todo.some((x) => x.status === 'todo') && !items.some((x) => x.status === 'todo' && !hasDraft(x) && !todo.includes(x)) && a.hh >= 8 && a.hh < 22) {
      await notify(secret, 'Сафир', 'Сценарии и раскадровки готовы. Посмотри и нажми «Снимать» у роликов.', { url: '/app/?go=safir', agent: 'safir', kind: 'ask' }).catch(() => {});
    }
  }
  // the plan of the week: on the chosen day and hour
  const dow = Number.isInteger(cfg.plan_dow) ? cfg.plan_dow : 0;
  const hh = Number.isInteger(cfg.plan_hh) ? cfg.plan_hh : 18;
  if (a.dow === dow && a.hh === hh && a.mm % 10 === 7) log.push(await safirPlan(secret, client).catch((e) => `plan ${String(e?.message || e).slice(0, 80)}`));
  if (a.mm % 15 === 8 && a.hh >= 8 && a.hh < 22) log.push(await missedTick(secret, data).catch((e) => `miss ${String(e?.message || e).slice(0, 60)}`));
  if ((a.hh === 5 || a.hh === 6) && a.mm % 10 === 3) log.push(await robotTick(secret, data.st || {}).then((x) => (typeof x === 'string' ? x : x.done ? `robot ${x.done}` : '')).catch((e) => `robot ${String(e?.message || e).slice(0, 60)}`));
  // «Ветки» (27.12.2026): threads of other people where we can help, twice a day (api/_safir_find.js)
  if (a.mm % 10 === 8) log.push(await import('./_safir_find.js').then((m) => m.fdCron(secret, client, data, a)).catch((e) => `fd ${String(e?.message || e).slice(0, 60)}`));
  // «Группы» (22.12.2026): the search at night, the posts and letters in the morning (api/_safir_groups.js)
  if (a.mm % 10 === 5 || a.mm % 10 === 6) log.push(await import('./_safir_groups.js').then((m) => m.grpCron(secret, client, data, a)).catch((e) => `grp ${String(e?.message || e).slice(0, 60)}`));
  if (a.hh === 3 && a.mm === 33) log.push(await igRefresh(secret, data.tok || {}).catch((e) => `ig ${String(e?.message || e).slice(0, 60)}`));
  if (a.hh === 3 && a.mm === 34) log.push(await thRefresh(secret, data.tok || {}).catch((e) => `th ${String(e?.message || e).slice(0, 60)}`));
  return log.filter(Boolean).join(' | ') || 'idle';
}

// Робот экранов (15.12.2026): .github/workflows/safir-shots.yml takes the real screens of the services after every
// put-out and every Monday (scripts/safir-shots.mjs) and keeps them on the branch «safir-screens». Every morning (and on
// «🤖 Обновить сейчас» in «📱 Экраны») the changed ones come into the library as src 'robot', 8 at a time. A screen the
// owner deleted is never brought back (st.shots_hide); a name or a service he changed stays his (ed).
export const ROBOT_RAW = 'https://raw.githubusercontent.com/alpinskamarina-hue/living-muslim/safir-screens';
export async function robotTick(secret, st, { max = 8 } = {}) {
  const r = await fetch(`${ROBOT_RAW}/index.json`, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!r.ok) return `robot ${r.status}`;
  const ix = await r.json().catch(() => null);
  const list = Array.isArray(ix?.shots) ? ix.shots.filter((x) => /^[a-z0-9-]{2,30}$/.test(String(x?.id || '')) && /^shots\/[a-z0-9-]+\.png$/.test(String(x?.file || ''))) : [];
  let shots = Array.isArray(st?.shots) ? [...st.shots] : [];
  const hide = new Set(Array.isArray(st?.shots_hide) ? st.shots_hide : []);
  const todo = list.filter((x) => !hide.has(`r-${x.id}`) && shots.find((y) => y.id === `r-${x.id}`)?.hash !== x.hash);
  let done = 0;
  for (const x of todo.slice(0, max)) {
    try {
      const raw = await fileOf(`${ROBOT_RAW}/${x.file}`);
      const j = await toJpeg(raw);
      if (!j) continue;
      const u = await keep(`shots/robot-${x.id}.jpg`, j.data, 'image/jpeg');
      const id = `r-${x.id}`;
      const old = shots.find((y) => y.id === id);
      const svc = SVC_IDS.includes(x.svc) ? x.svc : 'other';
      const shot = { id, svc, n: clip(x.n, 60) || 'Экран', w: clip(x.w, 300), ...(old?.ed ? { svc: old.svc, n: old.n, w: old.w, ed: true } : {}), u, src: 'robot', at: new Date().toISOString(), hash: String(x.hash || '').slice(0, 20), path: clip(x.path, 60) };
      shots = old ? shots.map((y) => (y.id === id ? shot : y)) : [...shots, shot];
      done++;
    } catch (e) { console.error('safir robot', x.id, e?.message); }
  }
  if (done) await srv(secret, { st: { shots: shots.slice(0, SHOTS_MAX), robot_at: ix?.at || '' } });
  return { done, left: Math.max(0, todo.length - done), at: ix?.at || '' };
}

const SCENE_TOOL = {
  name: 'save_scene',
  description: 'Save the changed scene.',
  input_schema: {
    type: 'object',
    properties: {
      prompt: { type: 'string', description: 'English prompt of the first frame of the scene for an image model, with his change, under the rules' },
      move: { type: 'string', description: 'English: the camera and the motion of the scene, with his change' },
      d: { type: 'string', description: 'Russian: what is seen now, one sentence' },
    },
    required: ['prompt', 'move', 'd'],
  },
};
/** His words about one scene → its new picture prompt and motion (Sonnet, ≈ $0.004). */
async function sceneRewrite(client, cfg, d, f, ask) {
  if (!client) return { prompt: `${f.prompt}\nChange: ${ask}`, move: f.move || '', d: f.d };
  const r = await askTool(client, { task: 'safir.fix', model: SONNET, max_tokens: 900, system: VOICE(cfg), tools: [SCENE_TOOL], messages: [{ role: 'user', content: `A scene of the reel «${d.topic}».\nNow: ${JSON.stringify({ d: f.d, prompt: f.prompt, move: f.move })}\nThe look of the reel: ${clip(d.script?.video_prompt, 500)}\nИльгиз asks: «${clip(ask, 500)}». Change only that, keep the rest.` }] }, 'save_scene');
  logUsage('safir-scene', SONNET, r.usage);
  const x = r.content.find((c) => c.type === 'tool_use')?.input;
  return x?.prompt ? { prompt: clip(x.prompt, 900), move: clip(x.move, 300), d: clip(x.d, 300) } : { prompt: f.prompt, move: f.move || '', d: f.d };
}
export async function sceneAct(secret, client, oidc, b, { drawFn = draw } = {}) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  const cfg = data?.cfg || {};
  const d = (data?.items || []).find((x) => x.id === Number(b.id));
  if (!d || d.kind !== 'reel' || !['plan', 'todo', 'script', 'ready', 'sched', 'fail', 'shoot'].includes(d.status)) return { error: 'state' };
  const model = VIDEO[d.model] ? d.model : DEF_VIDEO;
  const m = VIDEO[model];
  if (b.act === 'scenes') {
    if (d.status === 'shoot') return { error: 'busy' };
    await upd(secret, d.id, { script: { scenes_on: Boolean(b.on) } });
    return { ok: true, on: Boolean(b.on) };
  }
  const frames = (d.script?.frames || []).map((f) => ({ ...f }));
  const n = Number(b.n);
  const f = frames[n];
  if (!f) return { error: 'scene' };
  const shot = frames.some((x) => x.video);
  const busy = f.st === 'todo' || f.st === 'job';
  const what = String(b.do || '');
  let cost = 0;
  let asm = false;
  let mix = false;
  if (what === 'redo' || what === 'frame') {
    if (busy) return { error: 'busy' };
    if (f.screen) return { error: 'screen' };
    // one scene is shot again only in a reel already shot in scenes; before that «Снимать» shoots them all
    if (what === 'redo' && !shot) return { error: 'noshot' };
    const ask = clip(b.ask, 500);
    if (ask) {
      gwAuth(oidc);
      Object.assign(f, await sceneRewrite(client, cfg, d, f, ask), { ask });
      // a new first frame, unless it starts from the last frame of the scene before
      if (b.from !== 'prev' || what === 'frame') { try { f.img = await drawFn(f.prompt, `${d.id}-f${n + 1}-${Date.now() % 1e6}`, oidc); cost += IMG_COST; } catch (e) { return { error: 'draw', text: String(e?.message || e).slice(0, 160) }; } }
    }
    f.from = b.from === 'prev' ? 'prev' : '';
    if (what === 'redo') {
      const dur = scenesOf(d, m)[n].dur;
      const est = +(m.s * dur).toFixed(2);
      const budget = Number(cfg.budget) || 40;
      if (Number(data.month || 0) + est + cost > budget) return { error: 'budget', month: data.month, est, budget };
      const vb = await safirVideoOk(est);
      if (vb) return { error: 'budget', month: data.month, est, budget, text: vb.text };
      Object.assign(f, { st: 'todo', job: null, err: '', est, dur, ver: (Number(f.ver) || 0) + 1, ...(f.video ? { prev: f.video } : {}), video: f.video || '' });
      cost += est;
      // the old video plays until the new one comes; the item keeps its status (ready/sched)
      await upd(secret, d.id, { script: { frames, scenes_on: true }, add_cost: cost, ...(d.status === 'fail' ? { status: 'shoot', model, media: { job: { scenes: true, est, at: new Date().toISOString() } } } : {}) });
      return { ok: true, est, cost: +cost.toFixed(3) };
    }
  } else if (what === 'back') {
    if (busy || !f.prev) return { error: 'state' };
    [f.video, f.prev] = [f.prev, f.video];
    f.st = 'ok';
    asm = true;
  } else if (what === 'cut') {
    const c = Array.isArray(b.cut) ? b.cut : [0, 0];
    const len = Number(f.len) || Number(f.dur) || scenesOf(d, m)[n].dur;
    const a = Math.min(len - 1, Math.max(0, Number(c[0]) || 0));
    const z = Math.min(len - a - 1, Math.max(0, Number(c[1]) || 0));
    f.cut = [+a.toFixed(1), +z.toFixed(1)];
    asm = true;
  } else if (what === 'off' || what === 'on') {
    f.off = what === 'off';
    asm = true;
  } else if (what === 'up' || what === 'down') {
    const k = what === 'up' ? n - 1 : n + 1;
    if (!frames[k]) return { error: 'scene' };
    [frames[n], frames[k]] = [frames[k], frames[n]];
    asm = true;
  } else if (what === 'label') {
    f.label = labelOf(b.label);
    mix = true;
  } else if (what === 'screen') {
    f.screen = SCREEN_IDS.includes(b.screen) ? b.screen : '';
    if (f.screen) f.st = 'ok';
    asm = true;
  } else return { error: 'do' };
  const media = {};
  if (shot && asm) media.asm = 'todo';
  else if (mix && (d.media?.raw || d.media?.video)) Object.assign(media, { raw: d.media.raw || d.media.video, mix: 'todo' });
  await upd(secret, d.id, { script: { frames }, ...(cost ? { add_cost: cost } : {}), ...(Object.keys(media).length ? { media } : {}) });
  return { ok: true, frames, asm: media.asm || '', mix: media.mix || '' };
}

// ===== «📷 Своя картинка» in a post and the library «📱 Экраны» (15.12.2026) =====
const BASE_IDS = new Set(BASE_SCREENS.map((x) => x.id));
const shotId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
async function picsAct(secret, client, b) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return { error: 'nosecret' };
  const st = data.st || {};
  // a picture from his phone or computer (already made small in the browser) → our Blob store; with lib, into the library
  if (b.act === 'pic_up') {
    const p = await picIn(b.data);
    if (!p) return { error: 'pic' };
    const u = await keep(`pics/own-${Date.now().toString(36)}.jpg`, p.data, 'image/jpeg');
    if (!b.lib) return { ok: true, u, w: p.w, h: p.h };
    let g = { app: true, svc: 'other', n: 'Экран', w: '', personal: false };
    if (client) g = { ...g, ...(await shotGuess(client, await smallJpeg(p.data), { model: HAIKU, askTool, logUsage }).catch((e) => { console.error('safir shot', e?.message); return {}; })) };
    if (SVC_IDS.includes(b.svc)) g.svc = b.svc;
    if (clip(b.n, 60)) g.n = clip(b.n, 60);
    const shot = { id: shotId(), svc: g.svc, n: g.n, w: g.w, u, src: b.src === 'robot' ? 'robot' : 'own', at: new Date().toISOString(), wh: [p.w, p.h], ...(g.personal ? { personal: true } : {}), ...(g.app ? {} : { photo: true }) };
    const shots = [shot, ...(Array.isArray(st.shots) ? st.shots : [])].slice(0, SHOTS_MAX);
    await srv(secret, { st: { shots } });
    return { ok: true, u, shot };
  }
  // the library: rename / move to another service, delete (a built-in one is hidden), bring a hidden one back
  if (b.act === 'robot') return { ok: true, ...(await robotTick(secret, st).then((x) => (typeof x === 'string' ? { error: x } : x))) };
  if (b.act === 'shots') {
    let shots = Array.isArray(st.shots) ? st.shots : [];
    let hide = Array.isArray(st.shots_hide) ? st.shots_hide : [];
    const id = clip(b.id, 40);
    if (b.op === 'del') {
      if (shots.some((x) => x.id === id)) shots = shots.filter((x) => x.id !== id);
      if (BASE_IDS.has(id) || id.startsWith('r-')) hide = [...new Set([...hide, id])];
    } else if (b.op === 'back') hide = hide.filter((x) => x !== id);
    else if (b.op === 'edit') {
      const fix = (x) => ({ ...x, ed: true, svc: SVC_IDS.includes(b.svc) ? b.svc : x.svc, n: clip(b.n, 60) || x.n, w: b.w != null ? clip(b.w, 300) : x.w });
      if (shots.some((x) => x.id === id)) shots = shots.map((x) => (x.id === id ? fix(x) : x));
      else {
        const bs = BASE_SCREENS.find((x) => x.id === id);
        if (!bs) return { error: 'none' };
        shots = [fix({ id, svc: bs.svc, n: bs.n, w: bs.when, u: `${HOME}/safir-screens/${id}.png`, src: 'base', at: new Date().toISOString() }), ...shots];
      }
    } else return { error: 'op' };
    await srv(secret, { st: { shots, shots_hide: hide } });
    return { ok: true, shots, shots_hide: hide };
  }
  const d = (data.items || []).find((x) => x.id === Number(b.id));
  if (!d || d.kind !== 'tg' || !['plan', 'todo', 'script', 'ready', 'sched', 'fail'].includes(d.status)) return { error: 'state' };
  if (b.act === 'noneed') { await upd(secret, d.id, { script: { need: '' } }); return { ok: true }; }
  // the pictures of a post in his order: each made into its card (phone frame / AI background / caption) once
  const list = (Array.isArray(b.pics) ? b.pics : []).map(picClean).filter(Boolean).slice(0, PICS_MAX);
  const old = [...(d.script?.album || []), ...(d.script?.slides || [])].filter((x) => x?.img);
  const bgUrl = list.find((x) => x.ai)?.u || old.find((x) => x.ai || (!x.own && !x.shot && !x.auto))?.img || '';
  let bg = null;
  for (const [k, p] of list.entries()) {
    if (p.ai || (p.how === 'raw' && !p.cap)) { p.img = p.u; continue; }
    const was = old.find((o) => o.u === p.u && (o.how || '') === p.how && (o.cap || '') === p.cap && o.img);
    if (was) { p.img = was.img; continue; }
    if (p.how === 'ai' && bgUrl && !bg) bg = await fileOf(bgUrl).catch(() => null);
    const j = await cardOf(await fileOf(p.u), { how: p.how === 'ai' && !bg ? 'phone' : p.how, cap: p.cap, bg });
    p.img = j ? await keep(`pics/${d.id}-${k + 1}.jpg`, j, 'image/jpeg') : p.u;
  }
  let script;
  let media;
  if (isIgPost(d) && !list.length) return { error: 'empty' };
  if (isIgPost(d)) {
    const slides = list.map((p) => {
      if (p.ai) { const s0 = (d.script?.slides || []).find((x) => x.img === p.u) || {}; return { d: s0.d || '', prompt: s0.prompt || '', img: p.u, ...(s0.screen ? { screen: s0.screen } : {}) }; }
      return { d: p.cap || '', prompt: '', img: p.img, own: true, u: p.u, how: p.how, cap: p.cap, shot: p.shot };
    });
    script = { slides, need: '' };
    media = { img: slides[0]?.img || '' };
  } else {
    script = { album: list, need: '' };
    media = { img: list[0]?.img || '' };
  }
  await upd(secret, d.id, { script, media });
  return { ok: true, script: { ...d.script, ...script }, media: { ...d.media, ...media } };
}

// ===== the owner (api/ask.js op 'safir') =====
async function revive(secret, token, id) {
  const st = await rpc('lm_safir_state', { p_days: 60 }, token).catch(() => null);
  const d = (st?.items || []).find((x) => x.id === id);
  if (d?.status !== 'fail') return;
  const to = d.kind === 'reel' ? (d.media?.video ? 'ready' : 'script') : 'script';
  await srv(secret, { upd: [{ id, patch: { status: to, pub: { err: {} }, media: { job: null } } }] });
}

// What a person of the team (not the owner) did here goes to the journal (26.12.2026, Карина ведёт соцсети сама).
const NOTE = {
  plan: 'план составлен', replan: 'план составлен заново', clear: 'план убран', shoot: 'съёмка ролика', add: 'новый пост', own_save: 'свой пост', own_del: 'свой пост убран', own_help: 'помощь со своим постом', newtopic: 'другая тема поста', dup: 'копия поста',
  redo: 'пост переписан заново', fix: 'пост поправлен', auth: 'подключение соцсети', tg: 'проверка канала Telegram', pic_up: 'своя картинка', album: 'экраны к посту', miss: 'пропущенная площадка',
  unerr: 'пост снова к публикации', scenes: 'сцены ролика', scene: 'сцены ролика', av: 'звук и титры ролика', brand_remix: 'бренд роликов', run: 'черновики сейчас',
  wr_script: 'Сценарист: текст', wr_send: 'Сценарист: пост в план', grp_find: 'поиск групп', grp_add: 'новая группа', grp_write: 'пост для группы', grp_tpl: 'готовый пост для групп', grp_letter: 'письмо админу группы',
  cm_send: 'ответ на комментарий', cm_hide: 'комментарий скрыт', cm_show: 'комментарий показан', cm_del: 'комментарий удалён', cm_skip: 'комментарий без ответа',
  fd_run: 'поиск веток в Threads',
};
export async function safirOwner(res, b, token, client, secret, oidc) {
  const who = await whoCan('safir', token);
  if (!who) return res.status(403).json({ error: 'owner' });
  if (!secret) return res.status(400).json({ error: 'nosecret' });
  // the networks are connected by the owner only (26.12.2026); supabase/safir-places.sql keeps the keys the same way
  if (who === 'member' && ['auth', 'tg'].includes(b.act)) return res.status(403).json({ error: 'owner', text: 'Соцсети подключает только Ильгиз. Тебе ничего вводить не нужно.' });
  if (who === 'member' && NOTE[b.act]) await teamNote('safir', NOTE[b.act], [b.id ? `#${Number(b.id)}` : '', b.act === 'auth' ? String(b.p || '') : ''].filter(Boolean).join(' '), token);
  try {
    // A failed item is not handed to the server (lm_safir_data), so «Снять ещё раз», «Переписать», «Звук» on it
    // answered «state» (09.12.2026: the reel with «Invalid resolution» could not be shot again). The owner's own view
    // (lm_safir_state) sees it: it comes back to «script» (no video) or «ready» (has one) first.
    if (b.id && ['shoot', 'fix', 'redo', 'av', 'subsfit', 'igfit', 'fit', 'scene', 'scenes'].includes(b.act)) await revive(secret, token, Number(b.id));
    // «Сценарист» (14.12.2026): ideas, script, fix, send are in api/_safir_writer.js (Opus)
    if (String(b.act || '').startsWith('wr_')) return await (await import('./_safir_writer.js')).wrOwner(res, b, secret, client, oidc);
    // «Группы» (22.12.2026): groups in Facebook and Telegram, posts Ильгиз publishes by hand (api/_safir_groups.js)
    if (String(b.act || '').startsWith('grp_')) return await (await import('./_safir_groups.js')).grpOwner(res, b, secret, client);
    // «Пишу сам» (26.12.2026): own posts, reels and stories (api/_safir_own.js)
    if (String(b.act || '').startsWith('own_')) {
      return res.status(200).json(await ownAct(b, {
        client, author: who === 'owner' ? 'Ильгиз' : clip(b.by, 30) || 'Команда',
        srv: (x) => srv(secret, x),
        items: async () => (await rpc('lm_safir_data', { p_secret: secret }))?.items || null,
        row: async (id) => ((await rpc('lm_safir_state', { p_days: 60 }, token))?.items || []).find((x) => x.id === id),
        edit: (id, p) => rpc('lm_safir_edit', { p_id: id, p_patch: p }, token),
        mondayOf: (t) => mondayOf(amsterdam(new Date(t)).day),
      }));
    }
    // «YouTube и TikTok» in the week, only to look at (01.01.2027): api/_safir_ext.js
    if (String(b.act || '').startsWith('ext_')) {
      const r = await (await import('./_safir_ext.js')).extAct(b, {
        who, read: async () => { const d = await rpc('lm_safir_data', { p_secret: secret }); if (!d) throw new Error('no data'); return d.st?.ext; }, save: (ext) => srv(secret, { st: { ext } }),
      });
      return res.status(r.error ? 403 : 200).json(r);
    }
    // «Комментарии» (26.12.2026): api/_safir_comments.js
    if (String(b.act || '').startsWith('cm_')) return await (await import('./_safir_comments.js')).cmOwner(res, b, { secret, client, a: amsterdam(), author: who === 'owner' ? 'Ильгиз' : clip(b.by, 30) || 'Команда' });
    // «Ветки» (27.12.2026): api/_safir_find.js
    if (String(b.act || '').startsWith('fd_')) return await (await import('./_safir_find.js')).fdOwner(res, b, { secret, client });
    // «Статистика» → «Обновить»
    if (b.act === 'stats') { const data = await rpc('lm_safir_data', { p_secret: secret }); return res.status(200).json(data ? { r: await statsTick(secret, data) } : { error: 'nosecret' }); }
    // what a model does with a post of Сафир is not for an own post
    if (b.id && ['fix', 'redo', 'newtopic', 'av', 'scene', 'scenes', 'subsfit', 'igfit', 'fit', 'album', 'shoot'].includes(b.act)) {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      if ((data?.items || []).some((x) => x.id === Number(b.id) && isOwn(x))) return res.status(400).json({ error: 'state' });
    }
    // «📷 Своя картинка» and «📱 Экраны» (15.12.2026)
    if (['pic_up', 'shots', 'album', 'noneed', 'robot'].includes(b.act)) return res.status(200).json(await picsAct(secret, client, b));
    if (b.act === 'plan') return res.status(200).json({ r: await safirPlan(secret, client, { force: true }) });
    // «Составить заново»: the whole plan goes away and a new one comes (with his wish), or «Убрать всё» without a new one
    if (b.act === 'replan' || b.act === 'clear') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const old = (data?.items || []).filter((x) => x.status === 'plan');
      if (b.act === 'clear') { if (old.length) await srv(secret, { upd: old.map((x) => ({ id: x.id, patch: { status: 'skip' } })) }); return res.status(200).json({ r: `cleared ${old.length}` }); }
      return res.status(200).json({ r: await safirPlan(secret, client, { force: true, wish: String(b.wish || '').slice(0, 600) }) });
    }
    // «Пропущенные площадки» (14.12): «Не надо» / «Догрузить сейчас» for one network of a reel that went out without it.
    if (b.act === 'miss') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d) return res.status(404).json({ error: 'none' });
      const ok = await missAct(secret, d, String(b.net || ''), b.what === 'now' ? 'now' : 'off');
      return res.status(ok ? 200 : 400).json({ ok });
    }
    // «Опубликовать» again after a failure: the old errors are forgotten, so it gets 3 new tries
    if (b.act === 'unerr') {
      // a failed one comes back to «ready to publish» (the base does not hand failed items to the server, so the owner's page says which)
      const patch = { pub: { err: {} }, err: '' };
      if (['script', 'ready'].includes(b.to)) patch.status = b.to;
      await srv(secret, { upd: [{ id: Number(b.id), patch }] });
      return res.status(200).json({ ok: true });
    }
    // «Показать сейчас»: the draft of one item of the plan, without waiting for the cron
    if (b.act === 'preview') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !['plan', 'todo'].includes(d.status)) return res.status(400).json({ error: 'state' });
      const s = await writeOne(secret, client, data.cfg || {}, d, oidc);
      return res.status(200).json({ ok: true, script: s });
    }
    if (b.act === 'run') return res.status(200).json({ r: await safirCron(secret, client, oidc, { force: true }) });
    if (b.act === 'shoot') {
      // «Титры: вкл» with no lines (scripts written before 09.12) gave a reel without captions: write them first (≈ $0.005)
      if (client) {
        const data = await rpc('lm_safir_data', { p_secret: secret }).catch(() => null);
        const d = (data?.items || []).find((x) => x.id === Number(b.id));
        if (d?.kind === 'reel' && data.cfg?.subs_on !== false && d.script?.video_prompt && d.script?.subs?.on !== false && !(d.script?.subs?.lines || []).length && !d.script?.subs?.own) await writeSubs(secret, client, data.cfg || {}, d).catch(() => {});
      }
      const r = await safirShoot(secret, b.id, oidc);
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'auth') { const r = await safirAuth(secret, ['ig', 'fb', 'th'].includes(b.p) ? b.p : 'yt', who === 'member'); return res.status(r.error ? 400 : 200).json(r); }
    if (b.act === 'tg') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const chat = String(b.chat || data?.cfg?.tg_chat || '').trim();
      if (!chat) return res.status(400).json({ error: 'nochat' });
      const r = await tgCheck(chat).catch((e) => ({ ok: false, err: String(e?.message || e).replace(/^telegram: /, '').slice(0, 200) }));
      await srv(secret, { st: { tg: { ...r, chat, at: new Date().toISOString() } } });
      return res.status(200).json(r);
    }
    // «Переписать под стандарты» of one network, or of all of them
    if (b.act === 'fit') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      let d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !['plan', 'todo', 'script', 'ready', 'sched'].includes(d.status) || !hasDraft(d)) return res.status(400).json({ error: 'state' });
      const cfg = data.cfg || {};
      const nets = b.net === 'all' ? d.plats.filter((p) => p !== 'tg' || d.kind === 'tg') : [String(b.net || '')];
      let script = d.script;
      for (const n of nets) {
        if (n === 'ig') script = await igFit(secret, client, cfg, d);
        else if (FIT_NETS.includes(n) || (n === 'yt' && d.kind === 'reel')) script = await netFit(secret, client, cfg, d, n);
        else if (n === 'tg' && d.kind === 'tg' && !isIgPost(d) && ['plan', 'todo', 'script'].includes(d.status)) script = await writeOne(secret, client, cfg, d, oidc, 'Приведи к стандартам Telegram: жирный заголовок, короткие абзацы, весь пост до 1000 знаков (чтобы влез под картинку), «Что сделать сегодня» с одним шагом. Картинку не меняй.');
        else continue;
        d = { ...d, script: { ...d.script, ...script } };
      }
      return res.status(200).json({ ok: true, script });
    }
    // «+ пост» on a day of the week / «Другая тема» instead of a post (14.12.2026)
    if (b.act === 'add') return res.status(200).json(await safirAddOne(secret, client, oidc, { at: String(b.at || ''), kind: ['tg', 'ig', 'reel'].includes(b.kind) ? b.kind : 'tg', wish: String(b.wish || '').slice(0, 600), plats: Array.isArray(b.plats) ? b.plats : null }));
    if (b.act === 'newtopic') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !['plan', 'todo', 'script', 'ready', 'sched', 'fail'].includes(d.status)) return res.status(400).json({ error: 'state' });
      const at = new Date(Math.max(Date.parse(d.at || 0), Date.now() + 10 * 60e3)).toISOString();
      const r = await safirAddOne(secret, client, oidc, { at, kind: isIgPost(d) ? 'ig' : d.kind, wish: String(b.wish || '').slice(0, 600), instead: d });
      // a new item from a plan stays in the plan
      if (r.ok && d.status === 'plan') await srv(secret, { upd: [{ id: r.id, patch: { status: 'plan' } }] });
      return res.status(200).json(r);
    }
    // «Дублировать»: a copy of a post (its texts and pictures) for the next day, waiting for «Опубликовать»
    if (b.act === 'dup') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !hasDraft(d)) return res.status(400).json({ error: 'state' });
      const at = new Date(Math.max(Date.parse(d.at || 0), Date.now()) + DAY).toISOString();
      const { times, ...script } = d.script || {};
      const r = await srv(secret, { add: [{ week: d.week, at, kind: d.kind, plats: d.plats, topic: d.topic, idea: d.idea, src: d.src, link: d.link, model: d.model, dur: d.dur, est: 0, status: 'script', script }] });
      const nid = r?.ids?.[0];
      if (nid) await upd(secret, nid, { status: d.kind === 'reel' && d.media?.video ? 'ready' : 'script', media: { ...(isOwn(d) ? { len: d.media.len, w: d.media.w, h: d.media.h, size: d.media.size } : {}), img: d.media?.img || '', video: d.media?.video || '', cover: d.media?.cover || '', raw: d.media?.raw || '', mix: d.media?.mix === 'todo' ? 'todo' : d.media?.mix || '' } });
      return res.status(200).json({ ok: true, id: nid });
    }
    // «Звук» and «Титры» of a reel: saved, then mixed again from the raw video by the cron within a minute
    // a reel in scenes (14.12.2026): on/off, and each scene — shoot again, cut, hide, move, name, screen, back
    if (b.act === 'scenes' || b.act === 'scene') return res.status(200).json(await sceneAct(secret, client, oidc, b));
    // Room → «Бренд» changed: the reels not yet out are mixed again with the new logo and end card (free, one a minute)
    if (b.act === 'brand_remix') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const todo = (data?.items || []).filter((x) => x.kind === 'reel' && ['ready', 'sched'].includes(x.status) && !isOwn(x) && (x.media?.raw || x.media?.video));
      if (todo.length) await srv(secret, { upd: todo.slice(0, 30).map((x) => ({ id: x.id, patch: { media: { raw: x.media.raw || x.media.video, mix: 'todo' } } })) });
      return res.status(200).json({ ok: true, n: todo.length });
    }
    if (b.act === 'av') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || d.kind !== 'reel' || !['plan', 'todo', 'script', 'ready', 'sched', 'fail'].includes(d.status)) return res.status(400).json({ error: 'state' });
      const script = {};
      if (b.sound) {
        const id = soundOf(b.sound.id) ? b.sound.id : '';
        const vol = Math.min(1, Math.max(0.05, Number(b.sound.vol) || 0));
        script.sound = { id, ...(vol && id ? { vol: +vol.toFixed(2) } : {}), own: true };
      }
      if (b.subs) {
        const o = d.script?.subs || {};
        const x = b.subs;
        script.subs = {
          on: x.on !== undefined ? Boolean(x.on) : o.on !== false,
          lang: ['ru', 'en'].includes(x.lang) ? x.lang : o.lang || 'ru',
          style: STYLES.includes(x.style) ? x.style : o.style || 'box',
          font: FONTS[x.font] ? x.font : o.font || 'manrope',
          lines: Array.isArray(x.lines) ? fitLines(x.lines, Number(d.dur) || 8).map((l) => ({ ...l, t: clip(l.t, 84) })) : o.lines || [],
          own: true,
        };
      }
      // the short sounds he set by hand (14.12.2026): kept over a new script
      if (Array.isArray(b.fx)) { script.fx = fxClean(b.fx, Number(d.dur) || 8); script.fx_own = true; }
      const raw = d.media?.raw || d.media?.video || '';
      await upd(secret, d.id, { script, ...(raw ? { media: { raw, mix: 'todo' } } : {}) });
      return res.status(200).json({ ok: true, script: { ...d.script, ...script }, mix: raw ? 'todo' : '' });
    }
    // «Переписать титры»: new lines only (in the language of the captions)
    if (b.act === 'subsfit') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || d.kind !== 'reel' || !d.script?.video_prompt) return res.status(400).json({ error: 'state' });
      return res.status(200).json({ ok: true, ...(await writeSubs(secret, client, data.cfg || {}, d, b.ask)) });
    }
    if (b.act === 'igfit') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !['plan', 'todo', 'script', 'ready', 'sched'].includes(d.status) || (d.kind === 'tg' && !d.script?.text && !d.script?.caption)) return res.status(400).json({ error: 'state' });
      return res.status(200).json({ ok: true, script: await igFit(secret, client, data.cfg || {}, d) });
    }
    if (b.act === 'fix' || b.act === 'redo') {
      const data = await rpc('lm_safir_data', { p_secret: secret });
      const d = (data?.items || []).find((x) => x.id === Number(b.id));
      if (!d || !['plan', 'todo', 'script', 'ready', 'fail'].includes(d.status)) return res.status(400).json({ error: 'state' });
      const ask = b.act === 'redo' ? 'Напиши заново, другой подход к той же теме, новые кадры.' : String(b.ask || '').slice(0, 600);
      if (b.act === 'redo') d.script = d.script?.fmt ? { fmt: d.script.fmt } : {};
      const s = await writeOne(secret, client, data.cfg || {}, d, oidc, ask);
      // a new post from scratch gets new Facebook and Threads texts too
      if (b.act === 'redo') await netFits(secret, client, data.cfg || {}, { ...d, script: { ...d.script, ...s } });
      return res.status(200).json({ ok: true, script: s });
    }
  } catch (e) {
    console.error('safir', e?.status, e?.message);
    // «Доли бюджета»: the day's or the month's money is over, say it in words (26.12.2026: «Группы» showed «Нет связи»)
    if (e?.budget) return res.status(402).json({ error: 'spent', text: `${/месячн/.test(e.message) ? 'Месячный бюджет Сафира кончился. Снова с 1-го числа' : 'Бюджет Сафира на сегодня кончился. Снова завтра'} или когда ты разрешишь ещё у Хазина.` });
    return res.status(502).json({ error: 'model', detail: String(e?.message || e).slice(0, 200) });
  }
  return res.status(400).json({ error: 'act' });
}

// «Сценарист» (14.12.2026, api/_safir_writer.js) uses the same helpers: one place for the rules, the drawing and the base
export const _wr = { igCall, fbCall, thCall, tg, ytAccess, IG, FB, screenPic, screenOf, keepOwn, fxClean, rpc, srv, upd, draw, postParts, tgPost, avSound, avSubs, netFits, LINKS, LINK_SET, clip, mondayOf, IMG_COST, VOICE };
