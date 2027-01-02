// Blog: blog/ru/*.md and blog/en/*.md become static pages at /blog/<slug>/ and /en/blog/<slug>/.
// Also writes sitemap.xml, robots.txt, llms.txt, RSS feeds and the «Из блога» block on the landing.
// Runs after scripts/landing.mjs (needs dist/index.html). No server functions. How to write: blog/README.md.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync, statSync } from 'node:fs';
import { marked } from 'marked';
import sharp from 'sharp';
import YAML from 'yaml';
import { CITIES, COUNTRIES } from '../src/cities.js';
import { DUAS } from '../src/duas.js';

const SITE = 'https://living-muslim.app';
const OUT = process.env.BLOG_OUT || 'dist';
const TODAY = new Date().toISOString().slice(0, 10);
const LANGS = ['ru', 'en'];
const BASE = { ru: '/blog/', en: '/en/blog/' };
// Test links (Vercel preview) and BLOG_PREVIEW=1: drafts and future posts are built, pages are noindex,
// and placeholders (video not filmed yet) are shown. Production never shows them.
const PREVIEW = process.env.BLOG_PREVIEW === '1' || (!!process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');

// The owner approves every article (06.12.2026, supabase/blog-approve.sql, api/_blog.js). On the real site an article
// is built only if he pressed «Утвердить» (lm_blog_public gives its slug and date; he may move the date). Articles
// dated up to 06.12.2026 without `draft: true` were on the site before and stay. If the list cannot be read on
// Vercel, the build stops, so the live site keeps the previous version instead of losing articles.
const LEGACY_UNTIL = '2026-12-06';
let APPROVED = null; // Map "lang/slug" → date
if (!PREVIEW) {
  try {
    const r = await fetch('https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_blog_public', {
      method: 'POST', headers: { apikey: 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo', 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000),
    });
    if (r.status === 404) APPROVED = new Map(); // blog-approve.sql not run yet: only the old articles
    else if (!r.ok) throw new Error(`lm_blog_public ${r.status}`);
    else APPROVED = new Map((await r.json()).map((x) => [`${x.lang}/${x.slug}`, String(x.date || '').slice(0, 10)]));
  } catch (e) {
    if (process.env.VERCEL) throw new Error(`blog: не получилось узнать утверждённые статьи (${e.message}); сборка остановлена, на сайте остаётся прошлая версия`);
    console.warn(`blog: no approvals (${e.message}), building only the old articles`);
    APPROVED = new Map();
  }
}

// «Мнение автора» (17.12.2026, supabase/author-voice.sql): the owner's own words for an article, said by voice and
// approved by him («Так оставить»). Shown after «Коротко» with his photo and the recording (/blog/voice/<id>.<ext>).
// An article finds its words by `question: <id>` in its head or by its slug. If the list cannot be read, the
// articles are built without the block (they were approved with it, so on Vercel the build stops instead).
let VOICES = [];
// BLOG_VOICES_FILE=<json> (local preview only): the list from a file instead of Supabase
if (process.env.BLOG_VOICES_FILE && !process.env.VERCEL) VOICES = JSON.parse(readFileSync(process.env.BLOG_VOICES_FILE, 'utf8')).filter((v) => v.voice && v.ru);
else try {
  const r = await fetch('https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_bq_public', {
    method: 'POST', headers: { apikey: 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo', 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404) VOICES = []; // author-voice.sql not run yet
  else if (!r.ok) throw new Error(`lm_bq_public ${r.status}`);
  else VOICES = ((await r.json()) || []).filter((v) => v.voice && v.ru);
} catch (e) {
  if (process.env.VERCEL && !PREVIEW) throw new Error(`blog: не получилось прочитать «Мнение автора» (${e.message}); сборка остановлена, на сайте остаётся прошлая версия`);
  console.warn(`blog: no author voices (${e.message})`);
}
// Ильгиз 20.12: «голос мой не нужно выставлять… пока без голоса, пускай будет просто мой текст».
// The recording stays in the base; articles show only his words. true = the player and /blog/voice/ files again.
const SHOW_VOICE_AUDIO = false;
if (!SHOW_VOICE_AUDIO) for (const v of VOICES) v.audio = false;
const VOICE_EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav' };
const voiceExt = (m) => VOICE_EXT[String(m || '').split(';')[0].trim()] || 'webm';
const voiceFor = (p) => VOICES.find((v) => (p.question && v.id === String(p.question).toLowerCase()) || (p.lang === 'en' ? v.slug_en === p.slug : v.slug === p.slug) || v.id === `a-${p.slug}`
  || (p.lang === 'en' && p.pair && (v.slug === p.pair || v.id === `a-${p.pair}`))) || null;
async function voiceFiles() {
  for (const v of VOICES.filter((x) => x.audio)) {
    try {
      const r = await fetch('https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_bq_audio', {
        method: 'POST', headers: { apikey: 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo', 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: v.id }), signal: AbortSignal.timeout(30000),
      });
      const j = r.ok ? await r.json() : null;
      if (!j?.b64) { v.audio = false; continue; }
      const path = `${OUT}/blog/voice/${v.id}.${voiceExt(j.mime)}`;
      mkdirSync(`${OUT}/blog/voice`, { recursive: true });
      writeFileSync(path, Buffer.from(j.b64, 'base64'));
    } catch (e) { console.warn(`blog: voice ${v.id}: ${e.message}`); v.audio = false; }
  }
}
const isoDur = (s) => `PT${Math.floor(s / 60) ? `${Math.floor(s / 60)}M` : ''}${s % 60}S`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function opinionHtml(v, p, a, t) {
  if (!v) return '';
  const text = String(p.lang === 'en' ? v.en || v.ru : v.ru);
  const quotes = (p.lang === 'en' ? v.quotes_en : v.quotes_ru) || [];
  const para = text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => {
    let h = esc(x);
    for (const q of quotes) { const e = esc(q); if (e && h.includes(e)) h = h.replace(e, `<strong>${e}</strong>`); }
    return `<p>${h}</p>`;
  }).join('');
  const src = v.audio ? `/blog/voice/${v.id}.${voiceExt(v.mime)}` : '';
  return `<section class="opn" id="author-opinion" aria-label="${t.opinion}"><div class="opn-h">${a?.photo ? `<img src="${esc(a.photo)}" alt="${esc(a.name)}" width="48" height="48" loading="lazy">` : ''}<div><b>${t.opinion}</b><small>${esc(a?.name || '')}${t.opinionSub}</small></div></div><blockquote>${para}</blockquote>${src ? `<div class="opn-a"><span>${t.listen}${v.secs ? ` · ${mmss(v.secs)}` : ''}${p.lang === 'en' ? ` ${t.inRussian}` : ''}</span><audio controls preload="none" src="${src}"></audio></div>` : ''}${p.lang === 'en' ? `<p class="opn-tr">${t.translated}</p>` : ''}</section>`;
}

// Authors: blog/authors.yaml. A post's `author:` is a key or a name; no `author:` → the default author.
const AUTHORS = existsSync('blog/authors.yaml') ? YAML.parse(readFileSync('blog/authors.yaml', 'utf8')) || {} : {};
const DEFAULT_AUTHOR = Object.keys(AUTHORS).find((k) => AUTHORS[k].default) || null;
const authorOf = (p) => {
  const key = p.author ? Object.keys(AUTHORS).find((k) => k === p.author || LANGS.some((l) => AUTHORS[k][l]?.name === p.author)) : DEFAULT_AUTHOR;
  if (!key) return p.author ? { key: null, name: String(p.author) } : null;
  const a = AUTHORS[key], l = a[p.lang] || a.ru || a.en;
  return { key, name: l.name, role: l.role, bio: l.bio, short: l.short, photo: a.photo, sameAs: a.sameAs || [], url: `${BASE[p.lang]}author/${key}/` };
};

const T = {
  ru: {
    blog: 'Блог', home: 'Главная', open: 'Открыть', min: 'мин', all: 'Все', find: 'Найти статью', nothing: 'Ничего не нашлось. Попробуйте другое слово.', soon: 'Первые статьи появятся здесь совсем скоро.',
    h1: 'Вера, которая живёт каждый день', lead: 'Практичные статьи о намазе, Коране, Рамадане, привычках и семье. Коротко, по делу, с источниками.',
    opinion: 'Мнение автора', opinionSub: ', из личного опыта', listen: '▶ Послушать голосом', inRussian: '', translated: '', short: 'Коротко', toc: 'Содержание', faq: 'Частые вопросы', also: 'Читайте также', allPosts: '← Все статьи', forAll: 'Платформа для всех', findMe: 'Меня можно найти в Living Muslim:', openApp: 'Открыть Living Muslim', shareLm: 'Поделиться', copied2: 'Ссылка скопирована', other: 'This article in English →', otherIdx: 'Blog in English →',
    updated: 'обновлено', team: 'Редакция Living Muslim', tryE: 'Попробуй в Living Muslim', free: 'бесплатно',
    fromBlog: 'Из блога', fromH: 'Читайте, пока привычка растёт', allLink: 'Все статьи →', guide: 'Как пользоваться', app: 'Открыть приложение', privacy: 'Конфиденциальность', terms: 'Условия', contacts: 'Контакты',
    desc: 'Блог Living Muslim: практичные статьи о намазе, Коране, Рамадане, умре, привычках и семье.',
    sources: 'Источники', author: 'Автор', byAuthor: 'Подробнее об авторе →', authorPosts: 'Статьи автора', copy: 'Скопировать', copied: 'Скопировано',
    duaAll: 'Всё сразу', duaAr: 'Арабский', duaTr: 'Транскрипция', duaTl: 'Перевод', listen: 'Послушать', videoSoon: 'Место под видео 20–30 секунд. Видна только на тестовой ссылке, пока видео нет.',
    draft: 'Черновик: видно только на тестовой ссылке',
    months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  },
  en: {
    blog: 'Blog', home: 'Home', open: 'Open app', min: 'min', all: 'All', find: 'Find an article', nothing: 'Nothing found. Try another word.', soon: 'The first articles are coming very soon.',
    h1: 'Faith that lives every day', lead: 'Practical articles on prayer, Quran, Ramadan, habits and family. Short, to the point, with sources.',
    opinion: "Author's view", opinionSub: ', from his own experience', listen: '▶ Listen to his voice', inRussian: '(in Russian)', translated: 'Translated from Russian.', short: 'In short', toc: 'Contents', faq: 'Frequently asked questions', also: 'Read next', allPosts: '← All articles', forAll: 'A platform for everyone', findMe: 'You can find me in Living Muslim:', openApp: 'Open Living Muslim', shareLm: 'Share', copied2: 'Link copied', other: 'This article in Russian →', otherIdx: 'Blog in Russian →',
    updated: 'updated', team: 'Living Muslim editorial team', tryE: 'Try it in Living Muslim', free: 'for free',
    fromBlog: 'From the blog', fromH: 'Read while the habit grows', allLink: 'All articles →', guide: 'How to use', app: 'Open the app', privacy: 'Privacy', terms: 'Terms', contacts: 'Contacts',
    desc: 'Living Muslim blog: practical articles on prayer, Quran, Ramadan, Umrah, habits and family.',
    sources: 'Sources', author: 'Author', byAuthor: 'More about the author →', authorPosts: 'Articles by the author', copy: 'Copy', copied: 'Copied',
    duaAll: 'All', duaAr: 'Arabic', duaTr: 'Transliteration', duaTl: 'Translation', listen: 'Listen', videoSoon: 'Video slot, 20–30 seconds. Shown only on the test link until the video exists.',
    draft: 'Draft: visible only on the test link',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};

// «Попробуй в Living Muslim»: frontmatter `try:` picks the app section.
const TRY = {
  today: { url: '/app/', ru: ['Начни день с пяти намазов', 'Время намаза по твоему городу, мягкий азан и маленькие привычки вокруг каждого намаза. Без вины за пропуски.', 'Открыть «Сегодня»'], en: ['Start your day with the five prayers', 'Prayer times for your city, a gentle adhan and small habits around each prayer. No guilt for missed days.', 'Open Today'] },
  prayer: { url: '/app/', ru: ['Отмечай намазы и держи серию', 'Время намаза по твоему городу, азан с выбором чтеца, отметка фард и сунна-намазов. Серия без вины за пропуски.', 'Открыть намазы'], en: ['Track your prayers and keep a streak', 'Prayer times for your city, adhan with your favourite reciter, fard and sunnah tracking. A streak without guilt.', 'Open prayers'] },
  practice: { url: '/app/?tab=practice', ru: ['Всё для практики в одном месте', 'Коран, азкары, курсы, питание, халяль-сканер и многое другое. Выбирай своё и иди маленькими шагами.', 'Открыть «Практику»'], en: ['Everything for practice in one place', 'Quran, adhkar, courses, food, halal scanner and more. Pick yours and go in small steps.', 'Open Practice'] },
  quran: { url: '/app/?tab=practice', ru: ['Читай Коран каждый день', 'Перевод и транскрипция, 240 чтецов, цель по сурам и напоминание после намаза.', 'Открыть Коран'], en: ['Read the Quran every day', 'Translation and transliteration, 240 reciters, surah goals and a reminder after prayer.', 'Open the Quran'] },
  ramadan: { url: '/app/?tab=practice', ru: ['Режим Рамадана', 'Сухур и ифтар по твоему городу, план чтения Корана на месяц, дуа и садака каждый день.', 'Открыть Рамадан'], en: ['Ramadan mode', 'Suhoor and iftar for your city, a Quran plan for the month, daily dua and sadaqa.', 'Open Ramadan'] },
  habits: { url: '/app/', ru: ['Привычки вокруг пяти намазов', 'Маленькие шаги после каждого намаза, серия и напоминания. Без вины за пропуски.', 'Начать привычку'], en: ['Habits around the five prayers', 'Small steps after each prayer, streaks and reminders. No guilt for missed days.', 'Start a habit'] },
  goals: { url: '/app/?tab=goals', ru: ['Цели с шагами и прогрессом', 'Ставь цели, разбивай на шаги и смотри, как растёшь неделя за неделей.', 'Открыть «Цели»'], en: ['Goals with steps and progress', 'Set goals, break them into steps and see how you grow week by week.', 'Open Goals'] },
  circle: { url: '/app/?tab=circle', ru: ['Круг близких', 'Поддерживай друзей и семью: общая цель недели, просьба о дуа и чат.', 'Открыть «Круг»'], en: ['Your circle', 'Support friends and family: a shared weekly goal, dua requests and chat.', 'Open Circle'] },
  umrah: { url: '/app/?umrah', ru: ['Умра шаг за шагом', 'Подготовка, обряды по порядку, дуа и группа для поездки в одном месте.', 'Открыть Умру'], en: ['Umrah step by step', 'Preparation, rites in order, duas and your travel group in one place.', 'Open Umrah'] },
  newmuslim: { url: '/app/?path=new', ru: ['Новый путь', 'Для тех, кто недавно пришёл в Ислам: намаз по шагам, первые суры и поддержка.', 'Начать путь'], en: ['New path', 'For new Muslims: prayer step by step, first surahs and support.', 'Start the path'] },
  khutba: { url: '/app/?khutba', ru: ['Перевод хутбы в мечети', 'Живой перевод пятничной хутбы на твой язык прямо в телефоне.', 'Открыть перевод'], en: ['Live khutbah translation', 'Live translation of the Friday khutbah into your language on your phone.', 'Open translation'] },
  azkar: { url: '/app/?tab=practice', ru: ['Утренние и вечерние азкары', 'Азкары по одному, с переводом, транскрипцией и счётчиком.', 'Открыть азкары'], en: ['Morning and evening adhkar', 'Adhkar one by one, with translation, transliteration and a counter.', 'Open adhkar'] },
  food: { url: '/app/?tab=practice', ru: ['Питание и халяль-сканер', 'Калории по фото, режимы питания и проверка продуктов по штрихкоду.', 'Открыть «Питание»'], en: ['Food and halal scanner', 'Calories from a photo, eating plans and barcode product checks.', 'Open Food'] },
  books: { url: '/app/?tab=practice', ru: ['Книги с пересказом ИИ', 'Читай книгу как цель: пересказ глав, главное, схемы и карточки.', 'Открыть книги'], en: ['Books with AI summaries', 'Read a book as a goal: chapter summaries, key points, diagrams and cards.', 'Open books'] },
  sadaqa: { url: '/app/?tab=practice', ru: ['Садака каждый день', 'Маленькая садака по календарю, за близких и вместе с Кругом.', 'Открыть садаку'], en: ['Daily sadaqa', 'Small sadaqa on a schedule, for loved ones and with your circle.', 'Open sadaqa'] },
};
TRY.halal = TRY.food;

const COVERS = {
  c1: 'radial-gradient(420px 220px at 85% 0%, #2a8a59, transparent 70%), #0f5132',
  c2: 'radial-gradient(420px 220px at 20% 0%, #e7c477, transparent 70%), #b88a2c',
  c3: 'radial-gradient(420px 220px at 80% 0%, #3b6d8f, transparent 70%), #1d3b52',
  c4: 'radial-gradient(420px 220px at 30% 0%, #a5664a, transparent 70%), #6d3b2a',
  c5: 'radial-gradient(420px 220px at 70% 0%, #6c5a9e, transparent 70%), #33284f',
  c6: 'radial-gradient(420px 220px at 50% 0%, #4f9c8f, transparent 70%), #1f4a44',
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const slugify = (s) => strip(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 's';
const ymd = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '').slice(0, 10));
const human = (d, l) => { const [y, m, dd] = ymd(d).split('-').map(Number); return l === 'ru' ? `${dd} ${T.ru.months[m - 1]} ${y}` : `${T.en.months[m - 1]} ${dd}, ${y}`; };
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

// ---------- photos in several sizes ----------
// Authors put one big picture (1200–1600 px) into blog/img. The build adds lighter copies next to it
// (cover.webp → cover-480.webp, cover-800.webp), and every place takes the size it needs: a phone does not download
// the big one for a small square in the list. Link previews (og:image) and search engines keep the original.
const SIZES = [480, 800];
const PICS = new Map(); // '/blog/img/…' → { w, h, by: { 480: url, 800: url } }
async function makePics() {
  if (!existsSync('blog/img')) return;
  cpSync('blog/img', `${OUT}/blog/img`, { recursive: true });
  const files = readdirSync('blog/img', { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => /\.(webp|png|jpe?g)$/i.test(f));
  await Promise.all(files.map(async (f) => {
    const src = `blog/img/${f}`;
    const { data, info } = await sharp(src).rotate().raw().toBuffer({ resolveWithObject: true }); // turned as the camera held it
    const by = {};
    for (const n of SIZES) {
      if (info.width <= n) continue;
      const small = f.replace(/\.\w+$/, `-${n}.webp`);
      const buf = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).resize({ width: n }).webp({ quality: 76 }).toBuffer();
      if (buf.length >= statSync(src).size) continue; // the original is already lighter
      writeFileSync(`${OUT}/blog/img/${small}`, buf);
      by[n] = `/blog/img/${small}`;
    }
    PICS.set(`/blog/img/${f}`, { w: info.width, h: info.height, by });
  }));
  console.log(`blog: ${files.length} photos, ${[...PICS.values()].reduce((n, p) => n + Object.keys(p.by).length, 0)} lighter copies`);
}
await makePics();
/** The picture about n px wide (480 or 800), or the original when there is no such copy. */
const picAt = (u, n) => PICS.get(u)?.by[n] || u;
/** width/height keep the place on the page while the photo loads; srcset lets the browser take the right size. */
const picAttrs = (u) => {
  const p = PICS.get(u);
  if (!p) return '';
  const set = Object.entries(p.by).map(([n, s]) => `${esc(s)} ${n}w`);
  return ` width="${p.w}" height="${p.h}"${set.length ? ` srcset="${[...set, `${esc(u)} ${p.w}w`].join(', ')}" sizes="(max-width:760px) 92vw, 720px"` : ''}`;
};
const coverCss = (p, n = 800) => p.image ? `background:url('${esc(picAt(p.image, n))}') center/cover` : `background:${COVERS[p.cover] || COVERS.c1}`;

// ---------- read posts ----------
function load(lang) {
  const dir = `blog/${lang}`;
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md') && !x.startsWith('_')).sort()) {
    const raw = readFileSync(`${dir}/${f}`, 'utf8').replace(/^\uFEFF/, '');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) throw new Error(`blog/${lang}/${f}: нет блока --- в начале файла`);
    let fm;
    try { fm = YAML.parse(m[1]) || {}; } catch (e) { throw new Error(`blog/${lang}/${f}: ошибка в шапке: ${e.message}`); }
    const slug = String(fm.slug || f.replace(/\.md$/, '')).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    for (const k of ['title', 'description', 'date']) if (!fm[k]) throw new Error(`blog/${lang}/${f}: не заполнено поле ${k}`);
    let date = ymd(fm.date);
    if (!PREVIEW) {
      const ok = APPROVED.get(`${lang}/${slug}`);
      if (ok) date = ok || date;                                     // approved (maybe moved to another day)
      else if (fm.draft || date > LEGACY_UNTIL) continue;            // waits for «Утвердить»
    }
    if (date > TODAY && !PREVIEW) continue; // scheduled: appears on the first build on/after its date (08:00 rebuild)
    out.push({ ...fm, lang, slug, date, updated: fm.updated ? ymd(fm.updated) : date, body: m[2], file: f, faq: Array.isArray(fm.faq) ? fm.faq : [] });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title.localeCompare(b.title)));
}
const posts = { ru: load('ru'), en: load('en') };
const url = (p) => `${BASE[p.lang]}${p.slug}/`;
const pairOf = (p) => {
  const o = p.lang === 'ru' ? 'en' : 'ru';
  return p.pair ? posts[o].find((x) => x.slug === p.pair) : posts[o].find((x) => x.pair === p.slug);
};

// ---------- markdown ----------
function render(md, lang = 'ru') {
  const toc = [];
  const used = new Set();
  const used2 = { dua: false };
  const r = new marked.Renderer();
  // ```dua (YAML: ar, tr, translation, source, audio?) → a card with Arabic / transliteration / translation.
  // ```video (YAML: src = YouTube link or .mp4, caption) → video; without src a placeholder on the test link only.
  r.code = function ({ text, lang: kind }) {
    if (kind === 'dua' || kind === 'video') {
      let d;
      try { d = YAML.parse(text) || {}; } catch (e) { throw new Error(`блок ${kind}: ошибка в YAML: ${e.message}`); }
      const t = T[lang];
      if (kind === 'dua') {
        used2.dua = true;
        return `<div class="dua"><div class="dtabs" role="group"><button type="button" class="on" data-t="all">${t.duaAll}</button><button type="button" data-t="ar">${t.duaAr}</button><button type="button" data-t="tr">${t.duaTr}</button><button type="button" data-t="tl">${t.duaTl}</button></div>
${d.ar ? `<p class="ar" data-k="ar" dir="rtl" lang="ar">${esc(d.ar)}</p>` : ''}${d.tr ? `<p class="dtr" data-k="tr">${esc(d.tr)}</p>` : ''}${d.translation ? `<p class="dtl" data-k="tl">${esc(d.translation)}</p>` : ''}
<div class="dfoot"><span>${esc(d.source || '')}</span>${d.audio ? `<audio controls preload="none" src="${esc(d.audio)}"></audio>` : ''}<button type="button" class="dcopy" data-done="${t.copied}">${t.copy}</button></div></div>\n`;
      }
      const yt = String(d.src || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
      const cap = d.caption ? `<figcaption>${esc(d.caption)}</figcaption>` : '';
      if (yt) return `<figure class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="${esc(d.caption || 'video')}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>${cap}</figure>\n`;
      if (d.src) return `<figure class="vid"><video controls preload="metadata" playsinline src="${esc(d.src)}"></video>${cap}</figure>\n`;
      return PREVIEW ? `<figure class="vid soonv"><div>▶ ${t.videoSoon}</div>${cap}</figure>\n` : '';
    }
    return `<pre><code>${esc(text)}</code></pre>\n`;
  };
  r.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    let id = slugify(text); while (used.has(id)) id += '-2'; used.add(id);
    if (depth === 2) toc.push({ id, text: strip(text) });
    return `<h${depth} id="${id}">${text}</h${depth}>\n`;
  };
  r.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
    return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
  };
  // ![alt](src "Подпись") → figure with a caption under the photo.
  r.image = function ({ href, title, text }) {
    const img = `<img src="${esc(href)}" alt="${esc(text)}"${picAttrs(href)} loading="lazy" decoding="async">`;
    return title ? `<figure class="fig">${img}<figcaption>${esc(title)}</figcaption></figure>` : img;
  };
  r.table = ((orig) => function (t) { return `<div class="tbl">${orig.call(this, t)}</div>`; })(r.table);
  let html = marked.parse(md, { renderer: r, gfm: true });
  html = html.replace(/<p>\s*(<figure class="fig">[\s\S]*?<\/figure>)\s*<\/p>/g, '$1');
  // Arabic-only paragraphs: right-to-left, Amiri.
  html = html.replace(/<p>([^<]*?)<\/p>/g, (all, t) => (/[\u0600-\u06FF]/.test(t) && !/[A-Za-zА-Яа-яЁё]/.test(t) ? `<p class="ar" dir="rtl" lang="ar">${t}</p>` : all));
  // Links to articles that are not published yet (scheduled for a later day) become plain text, so the live site has no 404 links.
  const live = new Set(LANGS.flatMap((l) => posts[l].map(url)));
  html = html.replace(/<a href="((?:\/en)?\/blog\/[a-z0-9-]+\/)">([\s\S]*?)<\/a>/g, (all, h, t) => (live.has(h) || /\/blog\/(author|img)\//.test(h) ? all : t));
  return { html, toc, dua: used2.dua };
}

// ---------- shared chunks ----------
const LOGO = `<svg viewBox="0 0 160 100" width="40" height="25" aria-hidden="true"><path d="M6 72 H44 A18 18 0 0 1 80 72 H90 L97 16 L104 72 H120 L126 62 L132 72 H144" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="62" cy="40.5" r="7" fill="#d9ad55"/><circle cx="152" cy="72" r="8" fill="#d9ad55"/></svg>`;
const FAVICON = readFileSync('landing/index.html', 'utf8').match(/<link rel="icon"[^>]*>/)?.[0] || '';
const CSS_SRC = readFileSync('blog/_style.css', 'utf8').replace(/\s*\n\s*/g, '\n');
// The app opens articles over «Круг» in a frame (src/components/CircleBlog.tsx). There the page hides its own header
// and footer and takes the app's day/night theme (localStorage lm.theme), not the phone's.
const VARS_DAY = CSS_SRC.match(/^:root\{([^}]*)\}/)?.[1], VARS_NIGHT = CSS_SRC.match(/prefers-color-scheme:dark\)\{:root\{([^}]*)\}/)?.[1];
if (!VARS_DAY || !VARS_NIGHT) throw new Error('blog/_style.css: не найдены цвета дня и ночи (:root)');
const CSS = `${CSS_SRC}
html.inapp{${VARS_DAY};color-scheme:light}html.inapp.night{${VARS_NIGHT};color-scheme:dark}
.inapp .top,.inapp footer,.inapp .crumbs,.inapp .lnav,.inapp #lm-consent{display:none}`;
const INAPP_HEAD = `<script>try{if(window.top!==window){var H=document.documentElement;H.classList.add('inapp');if(localStorage.getItem('lm.theme')==='dark')H.classList.add('night')}}catch(e){}</script>`;
// Links inside the frame: other articles replace this one (no history steps, so the app's «Back» always closes the
// article), chapters scroll, everything else of the site opens in the app's own window.
const INAPP_JS = `<script>
if(document.documentElement.classList.contains('inapp'))document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a||a.target==='_blank'||e.defaultPrevented)return;
var u=new URL(a.href,location.href);if(u.origin!==location.origin)return;e.preventDefault();
if(u.pathname===location.pathname&&u.hash){var t=document.getElementById(decodeURIComponent(u.hash.slice(1)));if(t)t.scrollIntoView({behavior:'smooth'});return}
if(/^\\/(en\\/)?blog\\//.test(u.pathname))location.replace(u.href);else window.top.location.href=u.href;});
</script>`;

function head({ lang, title, desc, canon, alt, og, type = 'website', extra = '' }) {
  const alts = alt ? Object.entries(alt).map(([l, h]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${h}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${SITE}${alt.ru || alt.en}">` : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${canon}">
${alts}
<meta name="theme-color" content="#0f5132">
<meta name="robots" content="${PREVIEW ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Living Muslim">
<meta property="og:locale" content="${lang === 'ru' ? 'ru_RU' : 'en_US'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${canon}">
<meta property="og:image" content="${SITE}${og || '/blog/og.png'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="Living Muslim ${T[lang].blog}" href="${SITE}${BASE[lang]}feed.xml">
${INAPP_HEAD}
${FAVICON}
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cormorant+Garamond:wght@600;700&family=Manrope:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'">
<style>${CSS}</style>
${extra}
<script defer src="/hit.js" data-page="blog"></script>
<script src="/ga.js" defer></script>
</head>
<body>`;
}

const FLAG = {
  ru: '<svg viewBox="0 0 9 6" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="M0 0h9v2H0z"/><path fill="#0039A6" d="M0 2h9v2H0z"/><path fill="#D52B1E" d="M0 4h9v2H0z"/></svg>',
  en: '<svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><clipPath id="lfT"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath><path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#fff" stroke-width="6" d="M0 0l60 30m0-30L0 30"/><path stroke="#C8102E" stroke-width="4" clip-path="url(#lfT)" d="M0 0l60 30m0-30L0 30"/><path stroke="#fff" stroke-width="10" d="M30 0v30M0 15h60"/><path stroke="#C8102E" stroke-width="6" d="M30 0v30M0 15h60"/></svg>',
};
// Both flags; the current language is lit and waves, the other links to the same page in that language.
function langFlags(lang, other) {
  const item = (l, name) => l === lang
    ? `<span class="lf on" data-lf="${l}" aria-current="true" title="${name}">${FLAG[l]}</span>`
    : `<a class="lf" data-lf="${l}" href="${other}" hreflang="${l}" aria-label="${name}" title="${name}">${FLAG[l]}</a>`;
  return `<span class="lflags" role="group" aria-label="${lang === 'en' ? 'Language' : 'Язык'}">${item('ru', 'Русский')}${item('en', 'English')}</span>`;
}

function header(lang, other) {
  const t = T[lang];
  return `<header class="top"><div class="wrap">
<a class="brand" href="${lang === 'ru' ? '/' : '/'}" aria-label="Living Muslim">${LOGO}<span>Living Muslim</span></a>
<nav><a class="blog-l" href="${lang === 'en' ? '/en/news/' : '/news/'}">${lang === 'en' ? 'News' : 'Новости'}</a><a class="blog-l on" href="${BASE[lang]}">${t.blog}</a>${langFlags(lang, other)}<a class="btn gold" href="/app/">${t.open}</a></nav>
</div></header>`;
}

function footer(lang) {
  const t = T[lang];
  return `<footer><div class="wrap">
<span>© ${new Date().getFullYear()} Living Muslim</span>
<a href="${BASE[lang]}">${t.blog}</a><a href="/guide/">${t.guide}</a><a href="/privacy">${t.privacy}</a><a href="/terms">${t.terms}</a><a href="/contacts">${t.contacts}</a><a href="/app/">${t.app}</a>
</div></footer>
${INAPP_JS}
</body></html>`;
}

const ORG = { '@type': 'Organization', name: 'Living Muslim', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' },
  sameAs: ['https://www.youtube.com/@livingmuslimapp', 'https://t.me/living_muslim', 'https://www.instagram.com/livingmuslimapp/', 'https://www.facebook.com/profile.php?id=61597538844398', 'https://www.producthunt.com/products/living-muslim'] };
const crumbs = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
const personLd = (a) => a ? (a.key ? { '@type': 'Person', name: a.name, url: SITE + a.url, image: a.photo ? SITE + a.photo : undefined, jobTitle: a.role || undefined, description: a.bio ? strip(a.bio) : undefined, sameAs: a.sameAs.length ? a.sameAs : undefined, worksFor: ORG } : { '@type': 'Person', name: a.name }) : ORG;
// «Читайте также»: `related:` slugs first, then the same tag, then the newest.
const relatedOf = (p) => {
  const pool = posts[p.lang].filter((x) => x !== p);
  const pick = [...(Array.isArray(p.related) ? p.related.map((s) => pool.find((x) => x.slug === s)).filter(Boolean) : []), ...pool.filter((x) => x.tag && x.tag === p.tag), ...pool];
  return [...new Set(pick)].slice(0, 3);
};
const relCard = (x) => `<a class="rcard" href="${url(x)}"><span class="th" style="${coverCss(x)}">${x.tag ? `<span class="pill">${esc(x.tag)}</span>` : ''}</span><b>${esc(x.title)}</b></a>`;
const minutes = (p) => Math.max(1, Math.round(strip(marked.parse(p.body)).split(' ').length / 200));

function card(p, big = false) {
  const t = T[p.lang];
  const k = `<span class="k">${esc(p.tag || '')}</span>`;
  if (big) return `<a class="feat" href="${url(p)}" data-tag="${esc(p.tag || '')}" data-s="${esc((p.title + ' ' + p.description).toLowerCase())}">
<div class="cover" style="${coverCss(p)}">${p.tag ? `<span class="pill">${esc(p.tag)}</span>` : ''}</div>
<div class="t"><h2>${esc(p.title)}</h2><div class="meta">${human(p.date, p.lang)} · ${minutes(p)} ${t.min}</div><p>${esc(p.description)}</p></div></a>`;
  return `<a class="it" href="${url(p)}" data-tag="${esc(p.tag || '')}" data-s="${esc((p.title + ' ' + p.description).toLowerCase())}">
<div class="th" style="${coverCss(p, 480)}"></div><div>${k}<h3>${esc(p.title)}</h3><div class="meta">${human(p.date, p.lang)} · ${minutes(p)} ${t.min}</div></div></a>`;
}

// ---------- index pages ----------
function indexPage(lang) {
  const t = T[lang], list = posts[lang];
  const tags = [...new Set(list.map((p) => p.tag).filter(Boolean))];
  const other = lang === 'ru' ? BASE.en : BASE.ru;
  const ld = [
    crumbs([[t.home, '/'], [t.blog, BASE[lang]]]),
    { '@context': 'https://schema.org', '@type': 'Blog', name: `Living Muslim · ${t.blog}`, description: t.desc, url: SITE + BASE[lang], inLanguage: lang, publisher: ORG,
      blogPost: list.slice(0, 30).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: SITE + url(p), datePublished: p.date, dateModified: p.updated })) },
  ];
  return head({ lang, title: `${t.blog} Living Muslim · ${t.h1}`, desc: t.desc, canon: BASE[lang], alt: { ru: BASE.ru, en: BASE.en }, extra: ld.map(jsonld).join('\n') })
    + header(lang, other) + `
<main class="wrap narrow">
<nav class="crumbs" aria-label="breadcrumbs"><a href="/">${t.home}</a> › <span>${t.blog}</span></nav>
<div class="bh"><p class="eyebrow">${t.blog}</p><h1>${t.h1}</h1><p class="lead">${t.lead}</p></div>
${list.length > 3 ? `<label class="search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="${t.find}" aria-label="${t.find}"></label>` : ''}
${tags.length > 1 ? `<div class="tags" id="tags"><button class="on" data-t="">${t.all}</button>${tags.map((g) => `<button data-t="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
<div id="posts">
${list[0] ? card(list[0], true) : ''}
<div class="list">${list.slice(1).map((p) => card(p)).join('\n')}</div>
</div>
<p class="none" id="none" hidden>${t.nothing}</p>
${list.length ? '' : `<p class="soon">${t.soon}</p>`}
<p class="lnav"><a href="${other}">${t.otherIdx}</a></p>
</main>
<script>
(function(){var q=document.getElementById('q'),tg=document.getElementById('tags'),cur='',none=document.getElementById('none');
function run(){var s=(q&&q.value||'').trim().toLowerCase(),n=0;document.querySelectorAll('#posts [data-s]').forEach(function(a){var ok=(!cur||a.getAttribute('data-tag')===cur)&&(!s||a.getAttribute('data-s').indexOf(s)>=0);a.hidden=!ok;if(ok)n++;});none.hidden=n>0;}
if(q)q.addEventListener('input',run);
if(tg)tg.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;cur=b.getAttribute('data-t');tg.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b);});run();});})();
</script>
` + footer(lang);
}

// ---------- article ----------
// ---------- share, circle ----------
// Plain links only: no third-party scripts or counters. "Share…" uses the phone's own share sheet where there is one.
const ICO = { wa: ['#25d366', 'W'], tg: ['#2aabee', 'T'], vk: ['#0077ff', 'VK'], vb: ['#7360f2', 'V'], fb: ['#1877f2', 'f'], x: ['#111', 'X'], em: ['#4f6357', '@'] };
function shareBlock(p, lang) {
  // ?r=s: a friend who opens it is counted as «Поделились друзья» (public/hit.js).
  const u = `${SITE}${url(p)}?r=s`, e = encodeURIComponent, eu = e(u), et = e(p.title), both = e(`${p.title} ${u}`);
  const nets = lang === 'ru'
    ? [['wa', 'WhatsApp', `https://wa.me/?text=${both}`], ['tg', 'Telegram', `https://t.me/share/url?url=${eu}&text=${et}`], ['vk', 'ВКонтакте', `https://vk.com/share.php?url=${eu}&title=${et}`], ['vb', 'Viber', `viber://forward?text=${both}`]]
    : [['wa', 'WhatsApp', `https://wa.me/?text=${both}`], ['tg', 'Telegram', `https://t.me/share/url?url=${eu}&text=${et}`], ['fb', 'Facebook', `https://www.facebook.com/sharer/sharer.php?u=${eu}`], ['x', 'X', `https://x.com/intent/post?text=${et}&url=${eu}`], ['em', 'Email', `mailto:?subject=${et}&body=${eu}`]];
  const ru = lang === 'ru';
  const circleUrl = `/app/?blog=${e(url(p))}&bt=${et}`;
  return `<section class="share" aria-label="${ru ? 'Поделиться' : 'Share'}"><h2 id="share">${ru ? 'Поделиться статьёй' : 'Share this article'}</h2>
<div class="sh-row" data-url="${esc(u)}" data-title="${esc(p.title)}"><button type="button" class="sb main sh-native" hidden><i>↗</i>${ru ? 'Поделиться…' : 'Share…'}</button>${nets.map(([k, n, h]) => `<a class="sb" href="${esc(h)}" target="_blank" rel="noopener nofollow"><i style="background:${ICO[k][0]}">${ICO[k][1]}</i>${n}</a>`).join('')}<button type="button" class="sb sh-copy"><i style="background:#4f6357">🔗</i>${ru ? 'Скопировать ссылку' : 'Copy link'}<span class="ok" hidden>${ru ? 'Готово' : 'Copied'}</span></button></div></section>
<aside class="tocircle"><div><b>${ru ? 'Обсудите статью в своём Круге' : 'Discuss it with your Circle'}</b><p>${ru ? 'Отправьте её братьям или сёстрам из вашего Круга в Living Muslim и прочитайте вместе.' : 'Send it to your brothers or sisters in your Living Muslim Circle and read it together.'}</p></div><a class="btn gold" href="${esc(circleUrl)}" rel="nofollow">${ru ? 'Отправить в Круг' : 'Send to Circle'}</a></aside>`;
}
const SHARE_JS = `<script>
(function(){var r=document.querySelector('.sh-row');if(!r)return;var u=r.dataset.url,t=r.dataset.title,n=r.querySelector('.sh-native'),c=r.querySelector('.sh-copy');
if(navigator.share){n.hidden=false;n.onclick=function(){navigator.share({title:t,url:u}).catch(function(){});};}
c.onclick=function(){var k=c.querySelector('.ok');var done=function(){k.hidden=false;setTimeout(function(){k.hidden=true},2000)};if(navigator.clipboard)navigator.clipboard.writeText(u).then(done,function(){prompt('',u)});else prompt('',u);};})();
</script>`;

// ---------- comments ----------
// Comments live in Supabase (supabase/blog-comments.sql, blog-views.sql). Anyone may write, only a name is needed (01.01.2027);
// a guest's comment goes through our server, which checks with Cloudflare that it is a person (api/_blogc.js). A new comment
// shows after Ильгиз approves it. Until the SQL is run the section stays hidden.
function commentsBlock(p, lang) {
  const ru = lang === 'ru';
  return `<section class="cmts" id="comments" data-slug="${esc(p.slug)}" data-lang="${lang}" hidden><h2>${ru ? 'Комментарии' : 'Comments'} <span class="cm-n"></span></h2>
<div class="card cm-form"><textarea maxlength="2000" aria-label="${ru ? 'Комментарий' : 'Comment'}" placeholder="${ru ? 'Поделитесь мыслью или задайте вопрос…' : 'Share a thought or ask a question…'}"></textarea>
<div class="cm-to" hidden></div>
<div class="cm-row"><input class="cm-name" maxlength="40" placeholder="${ru ? 'Ваше имя' : 'Your name'}" aria-label="${ru ? 'Ваше имя' : 'Your name'}" autocomplete="given-name"><button type="button" class="btn gold cm-send">${ru ? 'Отправить' : 'Send'}</button></div>
<div class="cm-ts"></div>
<p class="cm-note">${ru ? 'Входить не нужно. Комментарий появится после проверки.' : 'No sign-in needed. Your comment will appear after review.'} <a href="/privacy">${ru ? 'Что мы сохраняем' : 'What we keep'}</a></p><p class="cm-msg" hidden></p></div>
<div class="cm-list"></div></section>`;
}
const COMMENTS_JS = `<script>
(function(){var S=document.getElementById('comments');if(!S)return;
var SB='https://pbpllsoiesquknuibyyj.supabase.co',K='sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo',slug=S.dataset.slug,L=S.dataset.lang,ru=L==='ru',page=location.pathname;
var T=ru?{name:'Напишите своё имя.',sending:'Отправляем…',robot:'Не получилось проверить, что вы не робот.',signin:'Войти и отправить',test:'Это тестовая ссылка: форма работает, но комментарий не сохранён.',reply:'Ответить',to:'Ответ для',cancel:'отменить',wait:'ждёт проверки',thanks:'Спасибо! Комментарий появится после проверки.',slow:'Слишком много комментариев подряд, попробуйте через несколько минут.',err:'Не получилось отправить, попробуйте ещё раз.',team:'Living Muslim',now:'только что'}:{name:'Please write your name.',sending:'Sending…',robot:'We could not check that you are not a robot.',signin:'Sign in and send',test:'This is a test link: the form works, but the comment was not saved.',reply:'Reply',to:'Reply to',cancel:'cancel',wait:'awaiting review',thanks:'Thank you! Your comment will appear after review.',slow:'Too many comments in a row, please try again in a few minutes.',err:'Could not send, please try again.',team:'Living Muslim',now:'just now'};
function ls(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){return null}}
function tok(){var a=ls('lm.auth');if(!a||!a.access_token)return Promise.resolve(null);if(a.expires_at-Date.now()>60000)return Promise.resolve(a.access_token);
return fetch(SB+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:K,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:a.refresh_token})}).then(function(r){if(!r.ok){if(r.status===400||r.status===401)ls('lm.auth',null);return null}return r.json()}).then(function(j){if(!j||!j.access_token)return null;var c=JSON.parse(atob(j.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));a.access_token=j.access_token;a.refresh_token=j.refresh_token;a.expires_at=c.exp*1000;ls('lm.auth',a);return j.access_token}).catch(function(){return null})}
function rpc(f,b,t){return fetch(SB+'/rest/v1/rpc/'+f,{method:'POST',headers:{apikey:K,Authorization:'Bearer '+(t||K),'Content-Type':'application/json'},body:JSON.stringify(b)}).then(function(r){if(!r.ok)throw r.status;return r.json()})}
function e(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ago(d){var m=(Date.now()-new Date(d))/6e4;if(m<2)return T.now;try{var f=new Intl.RelativeTimeFormat(L,{numeric:'auto'});return m<60?f.format(-Math.round(m),'minute'):m<1440?f.format(-Math.round(m/60),'hour'):f.format(-Math.round(m/1440),'day')}catch(x){return new Date(d).toLocaleDateString(L)}}
var COL=['#1f7a4d','#b88a2c','#3b6fb6','#9a4f7d','#c0613a','#2f8f8a'];
var ta=S.querySelector('textarea'),nm=S.querySelector('.cm-name'),btn=S.querySelector('.cm-send'),msg=S.querySelector('.cm-msg'),to=S.querySelector('.cm-to'),list=S.querySelector('.cm-list'),parent=null,mine=ls('lm.blogMine')||{};
var su=ls('lm.signup');nm.value=ls('lm.blogName')||(su&&su.name)||'';
var dr=ls('lm.blogDraft');if(dr&&dr.u===page){ta.value=dr.b||'';ls('lm.blogDraft',null)}
// «Not a robot» without a puzzle (Cloudflare Turnstile, as on the landing): loaded only when a person starts to write.
var box=S.querySelector('.cm-ts'),tsR=null,tsId=null,early=null,earlyAt=0;
function tsLoad(){return tsR||(tsR=new Promise(function(ok){window.lmTsOnload=function(){ok(true)};var s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?onload=lmTsOnload&render=explicit';s.async=true;s.onerror=function(){ok(false)};document.head.appendChild(s);setTimeout(function(){ok(!!window.turnstile)},8000)}))}
function tsMake(){return tsLoad().then(function(ok){if(!ok||!window.turnstile)return '';return new Promise(function(res){if(tsId!==null){try{turnstile.remove(tsId)}catch(x){}tsId=null}var no=function(){res('')};
try{tsId=turnstile.render(box,{sitekey:'0x4AAAAAAGcf7NEcQTOoHCUX',appearance:'interaction-only',language:L,callback:res,'error-callback':no,'expired-callback':no})}catch(x){no()}setTimeout(no,45000)})})}
function human(){if(early&&Date.now()-earlyAt<24e4){var p=early;early=null;return p.then(function(t){return t||tsMake()})}early=null;return tsMake()}
ta.addEventListener('input',function(){if(!early&&ta.value.length>1)tok().then(function(t){if(!t&&!early){early=tsMake();earlyAt=Date.now()}})});
function one(c,kids){var i=c.name.charAt(0).toUpperCase(),col=COL[c.name.length%COL.length];
return '<div class="cm'+(c.parent?' reply':'')+'"><div class="av" style="background:'+(c.team?'#b88a2c':col)+'">'+e(i)+'</div><div><div class="nm">'+e(c.name)+(c.team?'<span class="badge">'+T.team+'</span>':'')+' <span>'+(c.wait?T.wait:ago(c.at))+'</span></div><p>'+e(c.body).replace(/\\n/g,'<br>')+'</p>'+(c.wait?'':'<div class="act"><button type="button" data-like="'+c.id+'"'+(c.liked?' class="on"':'')+'>🤲 '+(c.likes||'')+'</button>'+(c.parent?'':'<button type="button" data-reply="'+c.id+'" data-name="'+e(c.name)+'">'+T.reply+'</button>')+'</div>')+'</div></div>'+(kids||'')}
function draw(arr){var mw=(mine[slug+L]||[]).filter(function(x){return !arr.some(function(c){return c.id===x.id})&&Date.now()-new Date(x.at)<7*864e5});mine[slug+L]=mw;ls('lm.blogMine',mine);
var all=arr.concat(mw.map(function(x){return Object.assign({wait:true},x)}));S.querySelector('.cm-n').textContent=arr.length?'('+arr.length+')':'';
list.innerHTML=all.filter(function(c){return !c.parent}).map(function(c){return one(c,all.filter(function(k){return k.parent===c.id}).map(function(k){return one(k)}).join(''))}).join('')}
var first=true;function load(){return tok().then(function(t){return rpc('lm_blog_comments',{p_slug:slug,p_lang:L},t)}).then(function(a){S.hidden=false;draw(a);if(first&&location.hash==='#comments')S.scrollIntoView();first=false})}
load().catch(function(){});
list.onclick=function(ev){var b=ev.target.closest('button');if(!b)return;
if(b.dataset.reply){parent=+b.dataset.reply;to.hidden=false;to.innerHTML=T.to+' '+e(b.dataset.name)+' · <a href="#" class="cm-x">'+T.cancel+'</a>';ta.focus();return}
if(b.dataset.like)tok().then(function(t){if(!t){go();return}rpc('lm_blog_comment_like',{p_id:+b.dataset.like},t).then(function(r){b.className=r.liked?'on':'';b.textContent='🤲 '+(r.likes||'')})})};
to.onclick=function(ev){if(ev.target.classList.contains('cm-x')){ev.preventDefault();parent=null;to.hidden=true}};
function go(){ls('lm.blogDraft',{u:page,b:ta.value});ls('lm.blogBack',{u:page,at:Date.now()});(document.documentElement.classList.contains('inapp')?window.top:window).location.href='/?home&login'+(ru?'':'&lang=en')+'#join'}
function say(t,link){msg.hidden=false;msg.textContent=t;if(link){msg.appendChild(document.createTextNode(' '));var a=document.createElement('a');a.href='#';a.textContent=T.signin;a.onclick=function(ev){ev.preventDefault();go()};msg.appendChild(a)}}
btn.onclick=function(){var b=ta.value.trim(),n=nm.value.trim();if(b.length<2){ta.focus();return}if(!n){say(T.name);nm.focus();return}ls('lm.blogName',n);btn.disabled=true;say(T.sending);
tok().then(function(t){if(t)return rpc('lm_blog_comment_add',{p_slug:slug,p_lang:L,p_name:n,p_body:b,p_parent:parent},t);
return human().then(function(ts){return fetch('/api/hit?blog=comment',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:slug,lang:L,name:n,body:b,parent:parent,ts:ts})})}).then(function(r){return r.json()})})
.then(function(r){btn.disabled=false;
if(r.error){if(r.error==='slow')say(T.slow);else if(r.error==='robot')say(T.robot,true);else if(r.error==='off'||r.error==='auth')go();else if(r.error==='name')say(T.name);else say(T.err);return}
ta.value='';to.hidden=true;if(r.test){parent=null;say(T.test);return}
if(r.status==='wait'){(mine[slug+L]=mine[slug+L]||[]).push({id:r.id,name:n,body:b,parent:parent,at:new Date().toISOString()});ls('lm.blogMine',mine);say(T.thanks)}else msg.hidden=true;parent=null;load().catch(function(){})}).catch(function(){btn.disabled=false;say(T.err)})};
})();
</script>`;

const DUA_JS = `<script>
document.querySelectorAll('.dua').forEach(function(c){c.querySelectorAll('.dtabs button').forEach(function(b){b.addEventListener('click',function(){c.querySelectorAll('.dtabs button').forEach(function(x){x.classList.toggle('on',x===b);});var k=b.getAttribute('data-t');c.querySelectorAll('[data-k]').forEach(function(p){p.hidden=!(k==='all'||p.getAttribute('data-k')===k);});});});
var cp=c.querySelector('.dcopy');if(cp)cp.addEventListener('click',function(){var t=[].map.call(c.querySelectorAll('[data-k]'),function(p){return p.textContent;}).join('\\n');try{navigator.clipboard.writeText(t);cp.textContent=cp.getAttribute('data-done');}catch(e){}});});
</script>`;
const srcItem = (s) => typeof s === 'string' ? marked.parseInline(s) : s && s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a>${s.note ? ` — ${esc(s.note)}` : ''}` : esc(s?.title || '');
const authorCard = (a, t) => a && a.key ? `<section class="acard" id="author"><img src="${esc(a.photo)}" alt="${esc(a.name)}" width="72" height="72" loading="lazy"><div><p class="k">${t.author}</p><b>${esc(a.name)}</b><p>${esc(a.short || a.bio || a.role || '')}</p><a href="${a.url}">${t.byAuthor}</a></div></section>` : '';

function articlePage(p) {
  const t = T[p.lang], lang = p.lang;
  const pair = pairOf(p);
  const a = authorOf(p);
  const { html, toc, dua } = render(p.body, lang);
  const alt = pair ? { [lang]: url(p), [pair.lang]: url(pair) } : null;
  const og = p.image && p.image.startsWith('/') ? p.image : undefined;
  const tr = TRY[p.try] || TRY.today;
  const [tryH, tryP, tryB] = p.try_title ? [p.try_title, p.try_text || tr[lang][1], p.try_button || tr[lang][2]] : tr[lang];
  const tryUrl = p.try_url || tr.url;
  const related = relatedOf(p);
  const sources = Array.isArray(p.sources) ? p.sources : [];
  const voice = voiceFor(p);
  const ld = [
    crumbs([[t.home, '/'], [t.blog, BASE[lang]], [p.title, url(p)]]),
    { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, inLanguage: lang,
      datePublished: p.date, dateModified: p.updated, mainEntityOfPage: SITE + url(p), url: SITE + url(p), image: SITE + (og || '/blog/og.png'),
      author: personLd(a), publisher: ORG, articleSection: p.tag || undefined,
      keywords: Array.isArray(p.keywords) ? p.keywords.join(', ') : p.keywords || undefined, wordCount: strip(html).split(' ').length,
      // his own words: a Quotation by the author, and the recording
      hasPart: voice ? { '@type': 'Quotation', text: String(p.lang === 'en' ? voice.en || voice.ru : voice.ru), creator: personLd(a), inLanguage: p.lang, ...(p.lang === 'en' ? { isBasedOn: { '@type': 'CreativeWork', inLanguage: 'ru' } } : {}) } : undefined,
      audio: voice?.audio ? { '@type': 'AudioObject', contentUrl: `${SITE}/blog/voice/${voice.id}.${voiceExt(voice.mime)}`, encodingFormat: String(voice.mime || 'audio/webm').split(';')[0], inLanguage: 'ru', name: `${T[lang].opinion}: ${p.title}`, ...(voice.secs ? { duration: isoDur(voice.secs) } : {}), creator: personLd(a) } : undefined },
  ];
  if (p.faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: strip(f.q), acceptedAnswer: { '@type': 'Answer', text: strip(marked.parseInline(String(f.a))) } })) });
  const faqHtml = p.faq.length ? `<h2 id="faq">${t.faq}</h2><div class="faq">${p.faq.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><div>${marked.parse(String(f.a))}</div></details>`).join('')}</div>` : '';
  const tocItems = [...toc, ...(p.faq.length ? [{ id: 'faq', text: t.faq }] : [])];
  const by = a ? `<div class="by">${a.photo ? `<img class="ava" src="${esc(a.photo)}" alt="${esc(a.name)}" width="44" height="44">` : '<i>LM</i>'}<div>${a.key ? `<a href="${a.url}"><b>${esc(a.name)}</b></a>` : `<b>${esc(a.name)}</b>`}${a.role ? `, ${esc(a.role)}` : ''}<br><time datetime="${p.date}">${human(p.date, lang)}</time>${p.updated !== p.date ? ` · ${t.updated} <time datetime="${p.updated}">${human(p.updated, lang)}</time>` : ''}</div></div>`
    : `<div class="by"><i>LM</i><div><b>${t.team}</b><br><time datetime="${p.date}">${human(p.date, lang)}</time></div></div>`;
  return head({ lang, title: p.seo_title || `${p.title} · Living Muslim`, desc: p.description, canon: url(p), alt, og, type: 'article',
    extra: ld.map(jsonld).join('\n') + `\n<meta property="article:published_time" content="${p.date}">\n<meta property="article:modified_time" content="${p.updated}">` })
    + header(lang, pair ? url(pair) : (lang === 'ru' ? BASE.en : BASE.ru)) + `
${PREVIEW && (p.draft || p.date > TODAY) ? `<div class="draftbar">${t.draft}</div>` : ''}
<main class="wrap narrow">
<nav class="crumbs" aria-label="breadcrumbs"><a href="/">${t.home}</a> › <a href="${BASE[lang]}">${t.blog}</a>${p.tag ? ` › <span>${esc(p.tag)}</span>` : ''}</nav>
<article class="art">
<p class="eyebrow">${p.tag ? esc(p.tag) + ' · ' : ''}${minutes(p)} ${t.min}</p>
<h1>${esc(p.title)}</h1>
${by}
${p.image ? `<figure class="hero"><img class="hero-img" src="${esc(p.image)}" alt="${esc(p.image_alt || p.title)}"${picAttrs(p.image)} fetchpriority="high">${p.image_caption ? `<figcaption>${esc(p.image_caption)}</figcaption>` : ''}</figure>` : ''}
${p.answer ? `<div class="ans"><b>${t.short}</b>${marked.parseInline(String(p.answer))}</div>` : ''}
${opinionHtml(voice, p, a, t)}
${tocItems.length > 2 ? `<nav class="toc" aria-label="${t.toc}"><div class="h">${t.toc}</div>${tocItems.map((x, i) => `<a href="#${x.id}">${i + 1}. ${esc(x.text)}</a>`).join('')}</nav>` : ''}
<div class="body">${html}</div>
<aside class="try"><div class="e">${t.tryE}</div><h3>${esc(tryH)}</h3><p>${esc(tryP)}</p><a class="btn gold" href="${esc(tryUrl)}">${esc(tryB)} ${t.free}</a></aside>
${faqHtml}
${sources.length ? `<section class="src"><h2 id="sources">${t.sources}</h2><ol>${sources.map((s) => `<li>${srcItem(s)}</li>`).join('')}</ol></section>` : ''}
${authorCard(a, t)}
${shareBlock(p, lang)}
</article>
${commentsBlock(p, lang)}
${related.length ? `<section class="rel"><h2>${t.also}</h2><div class="rcards">${related.map(relCard).join('\n')}</div></section>` : ''}
<p class="lnav">${pair ? `<a href="${url(pair)}" hreflang="${pair.lang}">${t.other}</a>` : ''}<a href="${BASE[lang]}">${t.allPosts}</a></p>
</main>
${dua ? DUA_JS : ''}
${SHARE_JS}
${COMMENTS_JS}
` + footer(lang);
}

// ---------- author pages ----------
// Only authors with at least one built post get a page (no empty pages on the live site).
let ACTIVE_AUTHORS = [];
function authorPage(key, lang) {
  const t = T[lang], au = AUTHORS[key], l = au[lang] || au.ru || au.en;
  const a = authorOf({ author: key, lang });
  const list = posts[lang].filter((p) => authorOf(p)?.key === key);
  const other = `${BASE[lang === 'ru' ? 'en' : 'ru']}author/${key}/`;
  const ld = [crumbs([[t.home, '/'], [t.blog, BASE[lang]], [l.name, a.url]]),
    { '@context': 'https://schema.org', '@type': 'ProfilePage', url: SITE + a.url, inLanguage: lang, mainEntity: personLd(a) }];
  return head({ lang, title: `${l.name} · ${l.role} · Living Muslim`, desc: strip(l.bio).slice(0, 158), canon: a.url, alt: { ru: `${BASE.ru}author/${key}/`, en: `${BASE.en}author/${key}/` }, og: au.photo, type: 'profile', extra: ld.map(jsonld).join('\n') })
    + header(lang, other) + `
<main class="wrap narrow">
<nav class="crumbs" aria-label="breadcrumbs"><a href="/">${t.home}</a> › <a href="${BASE[lang]}">${t.blog}</a> › <span>${esc(l.name)}</span></nav>
<section class="aprof"><img src="${esc(au.photo)}" alt="${esc(l.name)}" width="120" height="120"><div><p class="eyebrow">${t.author}</p><h1>${esc(l.name)}</h1><p class="role">${esc(l.role)}</p></div></section>
<div class="body">${String(l.bio || '').split(/\n\s*\n/).map((x) => `<p>${esc(strip(x))}</p>`).join('')}</div>
${l.quote ? `<aside class="try aq"><div class="e">${t.forAll}</div><blockquote>${esc(strip(l.quote))}</blockquote><p class="aq-by">${esc(l.name)}</p>${au.handle ? `<p class="aq-h">${t.findMe} <b>${esc(au.handle)}</b></p>` : ''}<div class="aq-b"><a class="btn gold" href="/app/">${t.openApp}</a><button type="button" class="btn aq-sh" data-url="${SITE}${lang === 'en' ? '/?lang=en' : '/'}" data-done="${t.copied2}">${t.shareLm}</button></div></aside>
<script>(function(){var b=document.querySelector('.aq-sh');if(!b)return;b.onclick=function(){var u=b.dataset.url;if(navigator.share){navigator.share({title:'Living Muslim',url:u}).catch(function(){});return}if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){b.textContent=b.dataset.done})}})();</script>` : ''}
${list.length ? `<section class="rel"><h2>${t.authorPosts}</h2><div class="list">${list.map((p) => card(p)).join('\n')}</div></section>` : ''}
<p class="lnav"><a href="${BASE[lang]}">${t.allPosts}</a></p>
</main>
` + footer(lang);
}

// ---------- write ----------
await voiceFiles();
ACTIVE_AUTHORS = Object.keys(AUTHORS).filter((k) => LANGS.some((l) => posts[l].some((p) => authorOf(p)?.key === k)));
const w = (path, s) => { mkdirSync(path.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(path, s); };
for (const lang of LANGS) {
  w(`${OUT}${BASE[lang]}index.html`, indexPage(lang));
  for (const p of posts[lang]) w(`${OUT}${url(p)}index.html`, articlePage(p));
  for (const key of ACTIVE_AUTHORS) w(`${OUT}${BASE[lang]}author/${key}/index.html`, authorPage(key, lang));
  const t = T[lang];
  w(`${OUT}${BASE[lang]}feed.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Living Muslim · ${t.blog}</title><link>${SITE}${BASE[lang]}</link><description>${esc(t.desc)}</description><language>${lang}</language>
${posts[lang].slice(0, 50).map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}${url(p)}</link><guid>${SITE}${url(p)}</guid><pubDate>${new Date(p.date + 'T08:00:00Z').toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`).join('\n')}
</channel></rss>`);
  // The same articles for «Блог» in the app's «Круг» (src/blogFeed.ts). On test links future drafts stay out.
  w(`${OUT}${BASE[lang]}list.json`, JSON.stringify(posts[lang].filter((p) => p.date <= TODAY)
    .map((p) => ({ u: url(p), t: p.title, s: p.description, d: p.date, tag: p.tag || '', img: p.image ? picAt(p.image, 800) : '', cover: p.image ? '' : COVERS[p.cover] || COVERS.c1, min: minutes(p) }))));
}
cpSync('blog/og.png', `${OUT}/blog/og.png`);

// sitemap
// The tools on their own addresses (api/_svc.js), the Quran's 114 surahs among them.
// 17.12.2026: only the 139 hand-made cities go to the sitemap (generated ones are noindex, api/_svc.js noidx).
const MAIN = CITIES.filter((c) => !c.extra);
const TOOLS = ['/prayer', '/prayer/cities', ...MAIN.map((c) => `/prayer/${c.slug}`), ...COUNTRIES.map((k) => `/prayer/country/${k.slug}`), '/qibla', ...MAIN.map((c) => `/qibla/${c.slug}`), '/dua', ...DUAS.map((d) => `/dua/${d.slug}`), '/tibb', '/jobs', '/business', '/mosques', '/zakat', '/halal', '/quran', '/azkar', '/khutba', '/courses', '/new', '/food', '/umrah', '/books', '/basket', '/ramadan', '/ramadan-2027', ...MAIN.map((c) => `/ramadan-2027/${c.slug}`), '/arabic', '/english', '/workout', '/mentor', '/ask', '/games', '/ai', '/about', '/nikah', '/nikah/test', '/nikah/questions', '/test/umrah', '/test/salah', '/test/hard',
  ...Array.from({ length: 114 }, (_, i) => `/quran/${i + 1}`)];
const urlTag = (loc, lastmod, alts) => `<url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${alts ? Object.entries(alts).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${h}"/>`).join('') : ''}</url>`;
const all = [...posts.ru, ...posts.en];
const newest = all.reduce((m, p) => (p.updated > m ? p.updated : m), '');
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlTag('/', TODAY, { ru: '/', en: '/en/', 'x-default': '/' })}
${urlTag('/en/', TODAY, { ru: '/', en: '/en/', 'x-default': '/' })}
${urlTag('/guide/', TODAY)}
${urlTag('/services', TODAY, { ru: '/services', en: '/en/services', 'x-default': '/services' })}
${urlTag('/en/services', TODAY, { ru: '/services', en: '/en/services', 'x-default': '/services' })}
${urlTag('/namaz', null, { ru: '/namaz', en: '/en/how-to-pray', 'x-default': '/namaz' })}
${urlTag('/en/how-to-pray', null, { ru: '/namaz', en: '/en/how-to-pray', 'x-default': '/namaz' })}
${urlTag('/sira', null, { ru: '/sira', en: '/en/sira', 'x-default': '/sira' })}
${urlTag('/en/sira', null, { ru: '/sira', en: '/en/sira', 'x-default': '/sira' })}
${TOOLS.map((t) => [urlTag(t, null, { ru: t, en: `/en${t}`, 'x-default': t }), urlTag(`/en${t}`, null, { ru: t, en: `/en${t}`, 'x-default': t })].join('\n')).join('\n')}
${urlTag(BASE.ru, newest || TODAY, { ru: BASE.ru, en: BASE.en })}
${urlTag(BASE.en, newest || TODAY, { ru: BASE.ru, en: BASE.en })}
${ACTIVE_AUTHORS.map((k) => LANGS.map((l) => urlTag(`${BASE[l]}author/${k}/`, newest || TODAY, { ru: `${BASE.ru}author/${k}/`, en: `${BASE.en}author/${k}/` })).join('\n')).join('\n')}
${all.map((p) => { const q = pairOf(p); return urlTag(url(p), p.updated, q ? { [p.lang]: url(p), [q.lang]: url(q) } : null); }).join('\n')}
</urlset>
`);

// Temporary (22.12.2026): the generated city pages that became noindex on 17.12, so Google re-reads them sooner and drops
// them from the index. Sent by hand in Search Console, not listed in robots.txt. Delete once the index is down to ~1 600.
const EXTRA = CITIES.filter((c) => c.extra);
writeFileSync(`${OUT}/sitemap-noindex.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${EXTRA.flatMap((c) => ['prayer', 'qibla', 'ramadan-2027'].flatMap((k) => ['', '/en'].map((l) => urlTag(`${l}/${k}/${c.slug}`, '2026-12-17')))).join('\n')}
</urlset>
`);

writeFileSync(`${OUT}/robots.txt`, `User-agent: *
Allow: /
Disallow: /api/
Disallow: /investors/

Sitemap: ${SITE}/sitemap.xml
Sitemap: ${SITE}/news-sitemap.xml
`);

// llms.txt (https://llmstxt.org): a plain map of the site for AI assistants and AI search.
writeFileSync(`${OUT}/llms.txt`, `# Living Muslim

> Living Muslim is a free web app for Muslims (Russian and English) that builds daily habits around the five prayers: prayer times and adhan, Quran with 240 reciters, morning and evening adhkar, Ramadan mode, Umrah guide, goals, courses, halal food scanner, an AI helper, and a private "Circle" of family and friends for mutual support. No ads, no guilt for missed days. Website: ${SITE}/ · App: ${SITE}/app/

## Pages
- [Landing](${SITE}/): what the app does, FAQ (RU/EN); everything is free right now
- [About](${SITE}/en/about): who makes Living Muslim and why, languages, what is free, where the data stays, how to contact us; Russian: ${SITE}/about
- [How to use](${SITE}/guide/): guide to every section of the app
- [Free tools](${SITE}/services): prayer times for any city, qibla, the Quran with translation and 240 reciters (${SITE}/quran, a surah: ${SITE}/quran/36), morning and evening adhkar, khutbah translation, halal scanner, zakat calculator, video courses, «New path» for new Muslims, umrah step by step with a tawaf counter (${SITE}/umrah), calories by food photo, a shopping list with a budget, a book reader and tests, no sign-up (English: ${SITE}/en/services)
- [Sira](${SITE}/en/sira): the life of the Prophet Muhammad ﷺ told in short audio episodes on a 3D map, with sources; text, subtitles and questions in English and Russian, voice in Russian, free, no sign-in
- [Living Muslim in ChatGPT and Claude](${SITE}/en/ai): how to add our read-only MCP server (${SITE}/mcp, no sign-in) for prayer times, qibla, Ramadan 2027, adhkar and zakat, and what data it sees; Russian: ${SITE}/ai
- [Blog, Russian](${SITE}${BASE.ru}): ${T.ru.desc}
- [Blog, English](${SITE}${BASE.en}): ${T.en.desc}

## Articles (English)
${posts.en.map((p) => `- [${p.title}](${SITE}${url(p)}): ${p.description}`).join('\n') || '- (soon)'}

## Статьи (русский)
${posts.ru.map((p) => `- [${p.title}](${SITE}${url(p)}): ${p.description}`).join('\n') || '- (скоро)'}
`);

// «Из блога» on the landing: 2 newest posts per language, before FAQ.
const landing = `${OUT}/index.html`;
if (existsSync(landing)) {
  const block = LANGS.filter((l) => posts[l].length).map((l) => { const t = T[l]; return `<section class="bl-s" lang="${l}"><div class="wrap">
<p class="eyebrow">${t.fromBlog}</p><h2>${t.fromH}</h2>
<div class="bl-grid">${posts[l].slice(0, 2).map((p) => `<a class="bl-card" href="${url(p)}"><span class="bl-th" style="${coverCss(p, 480)}"></span><span><span class="bl-k">${esc(p.tag || '')}</span><h3>${esc(p.title)}</h3></span></a>`).join('')}</div>
<a class="bl-all" href="${BASE[l]}">${t.allLink}</a></div></section>`; }).join('\n');
  writeFileSync(landing, readFileSync(landing, 'utf8').replace('<!--BLOG-LATEST-->', block));
}
// English landing at /en/: the same page, opened in English, with its own title and canonical for search engines.
if (existsSync(landing)) {
  const rep = (h, from, to) => { if (!h.includes(from)) throw new Error(`landing /en/: not found: ${from.slice(0, 60)}`); return h.replace(from, to); };
  let h = readFileSync(landing, 'utf8');
  h = rep(h, '<html lang="ru" data-l="ru">', '<html lang="en" data-l="en">');
  h = h.replace(/<title>[^<]*<\/title>/, '<title>Living Muslim · habits around the five daily prayers</title>');
  h = h.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Living Muslim: a habit app built around the five daily prayers. No guilt, no ads. Quran, Ramadan, goals and a Circle of close ones.">');
  h = h.replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="Faith that lives every day. Habits around the five daily prayers.">');
  h = rep(h, '<link rel="canonical" href="https://living-muslim.app/">', '<link rel="canonical" href="https://living-muslim.app/en/">');
  h = rep(h, '<meta property="og:url" content="https://living-muslim.app/">', '<meta property="og:url" content="https://living-muslim.app/en/">');
  h = rep(h, 's=home">', 's=home&amp;en=1">');
  mkdirSync(`${OUT}/en`, { recursive: true });
  writeFileSync(`${OUT}/en/index.html`, h);
}
// The shell of the news pages /news and /en/news (rendered live by api/_news.js from Хабар's published news):
// the same head, header and footer as the blog, with %%PLACEHOLDERS%% the function fills in.
{
  const NEWS = { ru: { news: 'Новости', base: '/news/' }, en: { news: 'News', base: '/en/news/' } };
  const shell = {};
  for (const lang of LANGS) {
    const t = T[lang];
    const h = head({ lang, title: '%%TITLE%%', desc: '%%DESC%%', canon: '%%CANON%%', alt: { ru: '%%ALTRU%%', en: '%%ALTEN%%' }, og: '%%OG%%', type: '%%TYPE%%', extra: '%%EXTRA%%' })
      .replace('data-page="blog"', 'data-page="news"')
      .replace(/<link rel="alternate" type="application\/rss\+xml"[^>]*>\n?/, '');
    const top = `<header class="top"><div class="wrap">
<a class="brand" href="/" aria-label="Living Muslim">${LOGO}<span>Living Muslim</span></a>
<nav><a class="blog-l on" href="${NEWS[lang].base}">${NEWS[lang].news}</a><a class="blog-l" href="${BASE[lang]}">${t.blog}</a>${langFlags(lang, '%%OTHER%%')}<a class="btn gold" href="/app/">${t.open}</a></nav>
</div></header>`;
    shell[lang] = { head: h, header: top, footer: footer(lang).replace(`<a href="${BASE[lang]}">`, `<a href="${NEWS[lang].base}">${NEWS[lang].news}</a><a href="${BASE[lang]}">`) };
  }
  w(`${OUT}/news-shell.json`, JSON.stringify(shell));
}
console.log(`blog: ${posts.ru.length} ru, ${posts.en.length} en → ${BASE.ru}, ${BASE.en}, sitemap.xml, robots.txt, llms.txt`);
