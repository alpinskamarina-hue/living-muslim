// «Хабар» (06.12.2026, mockup /mnt/project-files/news-khabar approved): Living Muslim News.
// - Every 4 hours (api/push-tick.js) he reads the news feeds below, keeps what matters to the Ummah and writes each story
//   short in Russian and English with its sources (supabase/khabar.sql). Facts only, at least 2 sources (an official one
//   is enough alone), no opinions, no disputes between madhhabs and groups, no fatwas, no blood. Own words, never the
//   sources' text or photos; the link to the source is always there.
// - The news waits in «Штаб» → «Решить»: «Опубликовать» puts it in the common circle (by_k 'khabar'), «Поправить»
//   rewrites it (api/ask.js op 'khabar'), «Убрать» drops it. Nothing goes out without the owner.
// - At 18:30 Amsterdam he gathers «Умма за день» from the news published today; it goes out at 19:30 with one push, only
//   if the owner pressed «Утвердить».
// Not a Vercel function (the file name starts with «_»): api/ stays at 12 functions.
import { SONNET, logUsage } from './_route.js';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { seoBad, trustCron } from './_trust.js';
import { rvTick } from './_khabar_rv.js';
import { CITIES, CITY } from '../src/cities.js';

// The card editor's icons (src/newsLook.tsx LOOK_ICONS).
const LOOK_ICONS = ['🌙', '🕋', '🕌', '📖', '🤲', '☪️', '🌍', '✨'];

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute };
}
function atAmsterdam(day, hm) {
  const [h, m] = String(hm).split(':').map(Number);
  const guess = new Date(`${day}T${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00Z`);
  const a = amsterdam(guess);
  const off = (a.hh * 60 + a.mm) - (h * 60 + (m || 0));
  const fix = off > 720 ? off - 1440 : off < -720 ? off + 1440 : off;
  return new Date(guess.getTime() - fix * 60000).toISOString();
}

// The feeds. Each has a few addresses: the first that answers with items is used. g: group in «Источники».
export const SOURCES = [
  { k: 'aljazeera', n: 'Al Jazeera', g: 'en', urls: ['https://www.aljazeera.com/xml/rss/all.xml'] },
  { k: 'anadolu', n: 'Anadolu', g: 'en', urls: ['https://www.aa.com.tr/en/rss/default?cat=guncel', 'https://www.aa.com.tr/en/rss/default?cat=world'] },
  { k: 'trt', n: 'TRT World', g: 'en', urls: ['https://www.trtworld.com/feed/rss', 'https://www.trtworld.com/rss'] },
  { k: 'arabnews', n: 'Arab News', g: 'en', urls: ['https://www.arabnews.com/cat/1/rss.xml', 'https://www.arabnews.com/rss.xml'] },
  { k: 'mee', n: 'Middle East Eye', g: 'en', urls: ['https://www.middleeasteye.net/rss'] },
  { k: '5pillars', n: '5Pillars', g: 'en', urls: ['https://5pillarsuk.com/feed/'] },
  { k: 'aboutislam', n: 'AboutIslam', g: 'more', urls: ['https://aboutislam.net/feed/'] },
  { k: 'mntv', n: 'Muslim Network TV', g: 'more', urls: ['https://muslimnetwork.tv/feed/'] },
  { k: 'islamnews', n: 'Islamnews', g: 'ru', urls: ['https://islamnews.ru/rss/', 'https://islamnews.ru/rss.xml'] },
  { k: 'ansar', n: 'Ансар', g: 'ru', urls: ['https://www.ansar.ru/rss/all', 'https://www.ansar.ru/rss', 'https://ansar.ru/rss'] },
  { k: 'muslimru', n: 'Muslim.ru', g: 'ru', urls: ['https://muslim.ru/rss', 'https://muslim.ru/rss.xml'] },
  { k: 'islamtoday', n: 'Islam-Today', g: 'ru', urls: ['https://islam-today.ru/rss/', 'https://islam-today.ru/feed/'] },
  { k: 'saudigazette', n: 'Saudi Gazette', g: 'off', official: false, urls: ['https://saudigazette.com.sa/rssFeed/74', 'https://saudigazette.com.sa/rss'] },
  { k: 'spa', n: 'SPA (Саудовское агентство)', g: 'off', official: true, urls: ['https://www.spa.gov.sa/en/rss', 'https://www.spa.gov.sa/rss'] },
];
/** By default the two of «Ещё» are off (more general news, more noise). */
export const srcOn = (cfg, s) => (cfg?.src && s.k in cfg.src ? cfg.src[s.k] !== false : s.g !== 'more');

// ---------- «Новости с пользой» (06.12, approved mockup /mnt/project-files/news-useful/) ----------
// Practical topics: a reader can do something with the news (a date of Ramadan in his country, Umrah visas, a new mosque in
// his city, halal). Read from Google News searches in Russian and English, besides the feeds above.
const gn = (q, lang) => lang === 'ru'
  ? `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:3d`)}&hl=ru&gl=RU&ceid=RU:ru`
  : `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:3d`)}&hl=en-US&gl=US&ceid=US:en`;
export const USEFUL = {
  ramadan: { ru: 'Рамадан и праздники', en: 'Ramadan and Eid', q: ['Рамадан 2027 OR Ураза-байрам OR Курбан-байрам OR "начало поста"', 'Ramadan 2027 OR "Eid al-Fitr" OR "Eid al-Adha" date'], url: '/ramadan' },
  umrah: { ru: 'Умра и хадж', en: 'Umrah and Hajj', q: ['умра виза OR хадж квота OR паломники хадж OR "хадж 2027"', '"Umrah visa" OR "Hajj quota" OR "Hajj 2027" OR pilgrims rules'], url: '/umrah' },
  mosque: { ru: 'Мечети в городах', en: 'Mosques in cities', q: ['"открылась мечеть" OR "новая мечеть" OR "открытие мечети" OR "пятничный намаз"', '"mosque opens" OR "new mosque" OR "mosque opening"'], url: '/mosques' },
  halal: { ru: 'Халяль', en: 'Halal', q: ['халяль сертификат OR халяльная продукция OR "стандарт халяль"', '"halal certification" OR "halal food" OR "halal standard"'], url: '/halal' },
  study: { ru: 'Учёба и курсы', en: 'Learning', q: ['"конкурс чтецов Корана" OR медресе OR "хафиз Корана"', '"Quran competition" OR "Quran memorization" OR "Islamic school"'], url: '/quran', off: true },
};
export const UTOPICS = Object.keys(USEFUL);
export const COUNTRIES = {
  RU: ['Россия', 'Russia'], KZ: ['Казахстан', 'Kazakhstan'], UZ: ['Узбекистан', 'Uzbekistan'], KG: ['Кыргызстан', 'Kyrgyzstan'], TJ: ['Таджикистан', 'Tajikistan'],
  AZ: ['Азербайджан', 'Azerbaijan'], TR: ['Турция', 'Turkey'], DE: ['Германия', 'Germany'], NL: ['Нидерланды', 'Netherlands'], BG: ['Болгария', 'Bulgaria'],
  FR: ['Франция', 'France'], GB: ['Великобритания', 'United Kingdom'], BE: ['Бельгия', 'Belgium'], AT: ['Австрия', 'Austria'], SE: ['Швеция', 'Sweden'],
  US: ['США', 'USA'], SA: ['Саудовская Аравия', 'Saudi Arabia'], AE: ['ОАЭ', 'UAE'], EG: ['Египет', 'Egypt'],
};
export const COUNTRIES_ON = ['RU', 'KZ', 'DE', 'NL', 'BG', 'TR'];
/** The owner's choice in «Полезные темы»: topics on, readers' countries, how many a day. */
export const usefulCfg = (cfg) => {
  const u = cfg?.useful || {};
  const on = UTOPICS.filter((t) => (u.on && t in u.on ? u.on[t] !== false : !USEFUL[t].off));
  const countries = Array.isArray(u.countries) && u.countries.length ? u.countries.filter((c) => c in COUNTRIES) : COUNTRIES_ON;
  const per = [0, 1, 2, 3].includes(Number(u.per)) ? Number(u.per) : 2;
  return { on: per ? on : [], countries, per };
};
/** The part of the task about useful news: topics, countries, cities, how many are still allowed today. */
const usefulTask = (uc, left) => !uc.on.length ? '' : `
USEFUL news (candidates marked useful:<topic>): practical news a reader can act on. ${left ? `Bring at most ${left} of them in this round (besides the usual ones), only real and fresh, often none.` : 'The quota for today is used: bring none of them.'}
Topics: ${uc.on.map((t) => `${t} (${USEFUL[t].en})`).join(', ')}.
Readers' countries first: ${uc.countries.map((c) => `${c} ${COUNTRIES[c][1]}`).join(', ')}; other countries only if the news is big for many Muslims.
For each useful story fill «useful»: topic, country, city, fact (dates only if an official body or two sources give them; else say «ожидается», never guess), todo (1–3 steps, no rulings, no money).
A useful story may also be a plain good news story (a mosque opened): then the tag is as usual and «useful» is filled too.
City slugs (only these): ${CITIES.filter((c) => !c.extra).map((c) => c.slug).join(' ')}
`;
/** The model's «useful» → what we keep, or null. */
export function usefulOf(x) {
  if (!x || typeof x !== 'object' || !UTOPICS.includes(x.topic) || !x.fact) return null;
  const arr = (a) => (Array.isArray(a) ? a : []).map((t) => clip(t, 160)).filter(Boolean).slice(0, 3);
  const country = String(x.country || '').toUpperCase();
  return {
    topic: x.topic, country: country in COUNTRIES ? country : null, city: CITY[x.city] ? x.city : null,
    fact: clip(x.fact, 140), fact_en: clip(x.fact_en, 140), todo: arr(x.todo), todo_en: arr(x.todo_en),
  };
}
/** No button from the model: the service of the topic (a city mosque → prayer times of that city). */
export function usefulButton(u) {
  const t = USEFUL[u.topic];
  if (u.city && u.topic === 'mosque') return { l: `Намаз: ${CITY[u.city].ru}`.slice(0, 30), l_en: `Prayer: ${CITY[u.city].en}`.slice(0, 30), u: `/prayer/${u.city}` };
  return { l: t.ru.split(' ')[0], l_en: t.en.split(' ')[0], u: t.url };
}
const usefulSources = (cfg) => usefulCfg(cfg).on.flatMap((t) => ['ru', 'en'].map((l, i) => ({ k: `u-${t}-${l}`, n: `Google News · ${USEFUL[t][l]}`, g: 'useful', topic: t, urls: [gn(USEFUL[t].q[i], l)] })));

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
const unent = (s) => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = (s) => unent(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')); return m ? m[1] : ''; };
/** A link without tracking, to know the same story twice. */
export const keyOf = (u) => { try { const x = new URL(u); [...x.searchParams.keys()].filter((k) => /^(utm_|fbclid|gclid|ref$|from$)/.test(k)).forEach((k) => x.searchParams.delete(k)); return `${x.host.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}${x.search}`.slice(0, 380); } catch { return String(u).slice(0, 380); } };

/** RSS or Atom → [{title, link, at, text}]. */
export function parseFeed(xml) {
  const out = [];
  const blocks = String(xml).match(/<item[\s>][\s\S]*?<\/item>/gi) || String(xml).match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, 40)) {
    const title = strip(tag(b, 'title'));
    let link = strip(tag(b, 'link'));
    if (!/^https?:/.test(link)) link = (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || strip(tag(b, 'guid'));
    const when = strip(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const text = strip(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')).slice(0, 420);
    const at = Date.parse(when);
    // Google News: <source>Name</source> and the title ends with « - Name».
    const by = strip(tag(b, 'source'));
    const t2 = by && title.endsWith(` - ${by}`) ? title.slice(0, -by.length - 3) : title;
    if (title && /^https?:\/\//.test(link)) out.push({ title: t2.slice(0, 220), link: unent(link), at: Number.isFinite(at) ? at : null, text: by && text.startsWith(t2) ? '' : text, by: by.slice(0, 60) });
  }
  return out;
}

async function getFeed(s) {
  let last = '';
  for (const u of s.urls) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LivingMuslimNews/1.0; +https://living-muslim.app)', Accept: 'application/rss+xml, application/xml, text/xml, */*' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
      if (!r.ok) { last = `HTTP ${r.status}`; continue; }
      const items = parseFeed(await r.text());
      if (items.length) return { k: s.k, url: u, items };
      last = 'нет новостей в ленте';
    } catch (e) { last = String(e?.name === 'TimeoutError' ? 'не ответила за 9 с' : e?.message || e).slice(0, 80); }
  }
  return { k: s.k, items: [], error: last || 'не ответила' };
}

/** «Проверить источники»: which feeds answer and how many news each has. */
export async function checkFeeds(cfg) {
  const list = await Promise.all([...SOURCES, ...usefulSources(cfg)].map(async (s) => ({ s, f: await getFeed(s) })));
  return list.map(({ s, f }) => ({ k: s.k, n: s.n, on: srcOn(cfg, s), items: f.items.length, error: f.error || null, url: f.url || null }));
}

// Sections of the app a news item may lead to.
const LINKS = [
  '/umrah — Умра (поездки, «Ищут людей»)', '/app/?umrah=open — Умра: собрать круг и поехать вместе',
  '/quran — Коран', '/prayer — время намаза', '/mosques — мечети рядом', '/ramadan — Рамадан', '/zakat — закят', '/halal — халяль-сканер',
  '/app/?news=1 — круг Living Muslim News', '/app/?common=1 — главный круг', '/new — «Новый путь» для новых мусульман', '/courses — курсы',
];
// No sadaqa/donation buttons until the app has verified funds (06.12, Ильгиз).
const linkOk = (u) => typeof u === 'string' && /^\/[a-z0-9/_?=&.-]*$/i.test(u) && u.length < 120 && !/sadaqa|donat|founder|gift/i.test(u);
const TAGS = ['ummah', 'umrah', 'help', 'mosque', 'culture', 'science'];
const clip = (s, n) => String(s || '').trim().slice(0, n);

export const VOICE = `You are «Хабар» (Khabar), the news editor of Living Muslim (living-muslim.app), an app for Russian- and English-speaking Muslims around the world. You pick the news that matters to the Ummah and write it short for the main circle of the app. The owner, Ильгиз, approves each item before it goes out.
Rules you never break:
- Facts only, as written in the sources given to you. Never add facts, numbers, names, dates or quotes that are not in them. If the snippets are too thin to tell what happened, do not pick it.
- No opinions, no blame, no political sides, no calls to action against anyone; neutral words for every country and group. War and conflict: only when Muslims are directly affected (people killed or in need, mosques, aid), told as the human fact plus aid, without who is right.
- Nothing about disputes between madhhabs, sects or groups (Sunni/Shia polemics, «who is a true Muslim»), no fatwas or rulings, no takfir. Such stories: skip with verdict «fiqh».
- No blood, no graphic details, no crime gossip, no celebrity gossip.
- Your own words, never copy the source text.
What to pick (the Ummah): Hajj and Umrah, the Two Holy Mosques, mosques and Muslim communities in any country, Muslims in need (disasters, refugees, aid), Islamic culture, learning, Quran, science and achievements of Muslims, Ramadan/Eid news, halal, important decisions about Muslims' daily life (visas for Umrah, rights, bans), good news.
Style: calm and warm, «ты» is not needed (news style), Russian first, then a natural English version for English-speaking Muslims. Title up to 70 characters, no emoji, no capital letters for emphasis. Text: 1–3 short sentences, up to 300 characters, who/what/where/when. «Что это значит для тебя» (mean): one line, a practical meaning for a Muslim reader (dua, awareness, patience), never a ruling; empty if there is none. Never ask for money, sadaqa or donations and never name funds or collections: the app has no verified funds yet. Dua: only for people in trouble (disaster, war, illness, refugees): a short well-known dua in Arabic with its Russian and English meaning, e.g. «اللَّهُمَّ ارْحَمْهُمْ وَاحْفَظْهُمْ».`;

// ---------- Хабар учится (07.12, mockup /mnt/project-files/khabar-learn) ----------
// The owner's lasting rules («Навыки», cfg.rules [{id, t, on, at, from}]) go into every round and every rewrite; the length
// of the retelling (cfg.len s|m|l) and reading the article itself (cfg.full, official sources always) make it fuller.
export const LENS = {
  s: 'Text: 1–3 short sentences, up to 300 characters, one paragraph.',
  m: 'Text: 2–3 short paragraphs, each on its own line, up to 750 characters in all: what happened, the key details and numbers, what comes next.',
  l: 'Text: up to 4 short paragraphs, each on its own line, up to 1200 characters in all; key numbers may go as «- » list lines.',
};
const TEXT_MAX = { s: 420, m: 1000, l: 1500 };
export const lenOf = (cfg) => (['s', 'm', 'l'].includes(cfg?.len) ? cfg.len : 'm');
// «Меньше, но сильнее» (09.12, Ильгиз «да»): 2–3 news a day (one item = RU and EN), spread over the morning, day and evening.
export const perDay = (cfg) => ([2, 3, 4].includes(Number(cfg?.per_day)) ? Number(cfg.per_day) : 3);
/** Hours at least between two news going out by themselves (api/_trust.js trustCron), 08:00–21:00 Amsterdam. */
export const GAP_H = { 2: 5, 3: 3.5, 4: 2.5 };
export function rulesOf(cfg) {
  return (Array.isArray(cfg?.rules) ? cfg.rules : []).filter((r) => r && r.on !== false && typeof r.t === 'string' && r.t.trim() && r.id)
    .slice(0, 30).map((r) => ({ id: String(r.id).slice(0, 24), t: clip(r.t, 240) }));
}
const rulesTask = (rules) => (rules.length ? `
The owner's lasting rules for you (his «Навыки»). Follow each one in every item it fits; they win over the style above (an emoji or flag in a title is fine if a rule asks for it), never over the rules you never break. Put the ids of the rules you really applied to an item in its rules_used.
${rules.map((r) => `${r.id}: ${r.t}`).join('\n')}
` : '');
const usedOf = (ids, rules) => (Array.isArray(ids) ? rules.filter((r) => ids.map(String).includes(r.id)).map((r) => ({ id: r.id, t: clip(r.t, 80) })) : []);

const UA = 'Mozilla/5.0 (compatible; LivingMuslimNews/1.0; +https://living-muslim.app/news)';
const JUNK = /cookie|subscribe|newsletter|all rights reserved|javascript|sign up|log in|advertis|©|follow us|read more:|related:/i;
/** The text of an article page: the paragraphs of its biggest <article> (or of the page). */
export function articleOf(html) {
  const h = String(html || '').replace(/<(script|style|noscript|svg|header|footer|nav|aside|form|figure|figcaption|button)\b[\s\S]*?<\/\1>/gi, ' ');
  const arts = [...h.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map((m) => m[0]).sort((a, b) => (b.match(/<p\b/gi) || []).length - (a.match(/<p\b/gi) || []).length);
  const body = arts[0] && (arts[0].match(/<p\b/gi) || []).length >= 3 ? arts[0] : h;
  const ps = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => strip(m[1])).filter((t) => t.length > 50 && !JUNK.test(t));
  const out = [];
  for (const t of ps) if (!out.includes(t)) out.push(t);
  return out.join('\n').slice(0, 6000);
}
/** Open one article (not Google News: its links are a script page). '' if it does not open or has no text. */
export async function readArticle(u) {
  if (!/^https?:\/\//.test(String(u)) || /news\.google\./.test(u)) return '';
  try {
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en,ru;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(9000) });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return '';
    const t = articleOf((await r.text()).slice(0, 2000000));
    return t.length >= 400 ? t : '';
  } catch { return ''; }
}
/** The first source of a story that opens (official ones first). */
async function readStory(srcs) {
  const list = [...srcs].sort((a, b) => Number(Boolean(b.official)) - Number(Boolean(a.official))).slice(0, 2);
  for (const s of list) {
    const t = await readArticle(s.u);
    if (t) return { n: s.n, t: t.slice(0, 4500), w: t.split(/\s+/).length };
  }
  return null;
}

const NEWS_TOOL = {
  name: 'save_news',
  description: 'Save the news you picked and the verdict for the rest.',
  input_schema: {
    type: 'object',
    properties: {
      news: {
        type: 'array',
        description: 'The stories worth bringing, most important first. One story may come from several sources: list all their ids.',
        items: {
          type: 'object',
          properties: {
            ids: { type: 'array', items: { type: 'integer' }, description: 'ids of the candidates that tell this same story' },
            tag: { type: 'string', enum: TAGS, description: 'ummah = Muslims and communities; umrah = Hajj, Umrah, the Two Holy Mosques; help = Muslims in trouble and aid; mosque = mosques; culture = culture, learning, Quran; science = science, achievements' },
            title: { type: 'string' }, text: { type: 'string' },
            title_en: { type: 'string' }, text_en: { type: 'string' },
            mean: { type: 'string', description: 'Russian «Что это значит для тебя», one line, or empty' },
            mean_en: { type: 'string' },
            dua: { type: 'object', properties: { ar: { type: 'string' }, ru: { type: 'string' }, en: { type: 'string' } }, description: 'Only for people in trouble' },
            button: { type: 'object', properties: { label: { type: 'string', description: 'Russian, 2–3 words' }, label_en: { type: 'string' }, url: { type: 'string', description: 'One of the allowed links' } }, description: 'Only if a section of the app really fits (Umrah news → Umrah). Never a sadaqa or donation button.' },
            useful: {
              type: 'object',
              description: 'Only for a «useful» story (see USEFUL in the task): what a reader can do with it. Leave out for other news.',
              properties: {
                topic: { type: 'string', enum: UTOPICS },
                country: { type: 'string', description: 'ISO code of the country it is about, e.g. RU, KZ, DE, or empty if worldwide' },
                city: { type: 'string', description: 'A city slug from the list in the task if the story is about one of those cities (a new mosque), else empty' },
                fact: { type: 'string', description: 'Russian: the one practical fact in a few words, e.g. «Начало Рамадана в Казахстане: 8 февраля»' },
                fact_en: { type: 'string' },
                todo: { type: 'array', items: { type: 'string' }, description: 'Russian «Что делать»: 1–3 short practical steps from the facts (check the date in your mosque, renew the passport before applying). No rulings, no money.' },
                todo_en: { type: 'array', items: { type: 'string' } },
              },
              required: ['topic', 'fact', 'fact_en', 'todo', 'todo_en'],
            },
            careful: { type: 'string', description: 'If the story is sensitive (politics close, a dispute possible), say why in Russian in a few words; it will wait aside for the owner.' },
            rules_used: { type: 'array', items: { type: 'string' }, description: 'ids of the owner\'s rules you applied to this item' },
          },
          required: ['ids', 'tag', 'title', 'text', 'title_en', 'text_en', 'mean', 'mean_en'],
        },
      },
      skip: {
        type: 'array',
        description: 'Verdicts for candidates you did not pick (others count as «off»).',
        items: { type: 'object', properties: { id: { type: 'integer' }, v: { type: 'string', enum: ['off', 'politics', 'dup', 'fiqh', 'blood', 'weak'] } }, required: ['id', 'v'] },
      },
    },
    required: ['news'],
  },
};

/** Open the article of each picked story and write it again from the full text at the owner's length. */
async function deepen(client, items, len, rules, all = true) {
  const got = await Promise.all(items.map((it) => (it._src?.length && ((all && len !== 's') || it.official) ? readStory(it._src) : null)));
  items.forEach((it, i) => { if (!got[i] && all && len !== 's' && it._src?.length) it.meta.snip = true; });
  const todo = items.map((it, i) => ({ it, a: got[i], n: i + 1 })).filter((x) => x.a);
  if (!todo.length || !client) return;
  const r = await askTool(client, {
    task: 'khabar.write', model: SONNET, max_tokens: 9000, system: VOICE,
    tools: [DEEP_TOOL],
    messages: [{ role: 'user', content: `You picked these stories from the feeds' short teasers. Here is now the full article of a source of each. Write each story again from its article: same story, the facts only from the article (never add anything), your own words, Russian and English.
Length (this wins over the style above): ${LENS[len]}
${rulesTask(rules)}
${todo.map(({ it, a, n }) => `--- Item ${n}
Now: ${JSON.stringify({ title: it.body.split('\n')[0], text: it.body.split('\n').slice(1).join('\n'), mean: it.mean })}
Article (${a.n}):
${a.t}`).join('\n\n')}` }],
  }, 'save_texts');
  logUsage('khabar-deep', SONNET, r.usage);
  const out = r.content.find((c) => c.type === 'tool_use')?.input || {};
  for (const x of Array.isArray(out.items) ? out.items : []) {
    const t = todo.find((y) => y.n === Number(x.n));
    if (!t || !x.title || !x.text) continue;
    const { it, a } = t;
    it.body = `${clip(x.title, 90)}\n${clip(x.text, TEXT_MAX[len])}`;
    if (x.title_en && x.text_en) it.en = `${clip(x.title_en, 90)}\n${clip(x.text_en, TEXT_MAX[len])}`;
    if (typeof x.mean === 'string') { it.mean = clip(x.mean, 300); it.mean_en = clip(x.mean_en, 300); }
    const used = usedOf(x.rules_used, rules);
    for (const u0 of used) if (!it.meta.rules.some((q) => q.id === u0.id)) it.meta.rules.push(u0);
    it.meta.full = { n: a.n, w: a.w };
  }
}

const DEEP_TOOL = {
  name: 'save_texts',
  description: 'Save the fuller texts written from the articles.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            n: { type: 'integer', description: 'the number of the item' },
            title: { type: 'string' }, text: { type: 'string' }, title_en: { type: 'string' }, text_en: { type: 'string' },
            mean: { type: 'string' }, mean_en: { type: 'string' },
            rules_used: { type: 'array', items: { type: 'string' } },
          },
          required: ['n', 'title', 'text', 'title_en', 'text_en', 'mean', 'mean_en'],
        },
      },
    },
    required: ['items'],
  },
};

/** One round: read the feeds, let the model pick and write, save. force: the owner pressed «Искать сейчас». */
export async function khabarRun(secret, client, { force = false } = {}) {
  const data = await rpc('lm_khabar_data', { p_secret: secret });
  if (!data) return 'no secret';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  if (cfg.off && !force) return 'paused';
  const every = [2, 4, 6, 12].includes(Number(cfg.every)) ? Number(cfg.every) : 4;
  const last = Date.parse(data.st?.last || 0) || 0;
  if (!force && Date.now() - last < every * 3600000 - 10 * 60000) return 'later';
  const a = amsterdam();
  // 2–3 a day: one draft over the quota, since Рашид or the owner may drop one. «Искать сейчас» still brings some.
  const made = data.st?.made?.day === a.day ? Number(data.st.made.n) || 0 : 0;
  const room = perDay(cfg) + 1 - made;
  if (room <= 0 && !force) return 'enough today';
  const seen = new Set(data.seen || []);
  const uc = usefulCfg(cfg);
  const srcs = [...SOURCES.filter((s) => srcOn(cfg, s)), ...usefulSources(cfg)];
  const feeds = await Promise.all(srcs.map(getFeed));
  const since = Date.now() - 30 * 3600000;
  const cand = [];
  const errors = {};
  feeds.forEach((f, i) => {
    if (f.error) errors[f.k] = f.error;
    for (const it of f.items.filter((x) => !x.at || x.at > (srcs[i].topic ? since - 42 * 3600000 : since)).slice(0, srcs[i].topic ? 8 : 15)) {
      const k = keyOf(it.link);
      if (seen.has(k) || cand.some((c) => c.k === k)) continue;
      cand.push({ ...it, k, src: srcs[i] });
    }
  });
  cand.sort((a, b) => (b.at || 0) - (a.at || 0));
  // Useful candidates have their own place: the general news must not push them out (and back).
  const gen = cand.filter((c) => !c.src.topic).slice(0, 90);
  const use = uc.on.length ? cand.filter((c) => c.src.topic).slice(0, 40) : [];
  const list = [...gen, ...use].map((c, i) => ({ ...c, id: i + 1 }));
  const left = Math.max(0, uc.per - (Number(data.useful_today) || 0));
  const st = { last: new Date().toISOString(), errors, read: list.length, error: null };
  if (!list.length) { await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: [], p_seen: [], p_st: st }); return 'nothing new'; }
  if (!client) return 'no ai';
  const max = Math.max(1, Math.min(Math.max(2, Math.min(10, Number(cfg.max) || 6)), force ? Math.max(room, 2) : room));
  const cap = force ? max + left : Math.max(1, room);
  const len = lenOf(cfg);
  const rules = rulesOf(cfg);
  const input = `Candidates (id. [source] title — snippet). Pick at most ${max} stories for the Ummah; often fewer is right. Several candidates about the same event are ONE story: list all their ids (that is how we know 2 sources agree).
Do not bring again what was brought lately (titles below).
Be strict: the app publishes only ${perDay(cfg)} news a day, so bring only what concerns Muslims DIRECTLY (their life, worship, rights, communities, Hajj and Umrah, mosques, Muslims in need, real achievements of Muslims). A world or political story where Muslims are only the background: skip it with verdict «off». A story you can only retell, with nothing to say what it means for a Muslim: skip it with verdict «weak». For each story you bring, «mean» is your own view as Living Muslim's editor: why it matters to a Muslim reader and what he can take from it (a dua, a lesson, a practical step), in one or two calm sentences, never a ruling and never an opinion on politics. No bare retelling: «mean» is never empty.

${list.map((c) => `${c.id}. [${c.src.topic ? `useful:${c.src.topic}, ${c.by || 'Google News'}` : c.src.n}${c.src.official ? ', official' : ''}] ${c.title}${c.text ? ` — ${c.text}` : ''}`).join('\n')}
${usefulTask(uc, left)}

Brought lately (do not repeat):
${(data.recent || []).slice(0, 40).join('\n') || '(none)'}

Length (this wins over the style above): ${LENS[len]}
${rulesTask(rules)}
Allowed button links:
${LINKS.join('\n')}`;
  let r;
  try {
    r = await askTool(client, {
      task: 'khabar.pick', model: SONNET, max_tokens: 8000, system: VOICE,
      tools: [NEWS_TOOL],
      messages: [{ role: 'user', content: input }],
    }, 'save_news');
  } catch (e) {
    // Not again in 10 minutes: the next round is at its time.
    await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: [], p_seen: [], p_st: { ...st, error: String(e?.message || e).slice(0, 160) } }).catch(() => {});
    throw e;
  }
  logUsage('khabar', SONNET, r.usage);
  const out = r.content.find((x) => x.type === 'tool_use')?.input || {};
  const byId = new Map(list.map((c) => [c.id, c]));
  const verdict = new Map();
  for (const s of Array.isArray(out.skip) ? out.skip : []) if (byId.has(s.id)) verdict.set(s.id, s.v);
  const items = [];
  let nu = 0;
  for (const n of (Array.isArray(out.news) ? out.news : []).slice(0, max + left)) {
    if (items.length >= cap) break;
    const ids = (Array.isArray(n.ids) ? n.ids : []).filter((id) => byId.has(id));
    if (!ids.length || !n.title || !n.text) continue;
    // No own view = a bare retelling: not brought (useful news have their «Что делать» instead).
    if (!String(n.mean || '').trim() && !n.useful) { ids.forEach((id) => verdict.set(id, 'weak')); continue; }
    ids.forEach((id) => verdict.set(id, 'pick'));
    const cs = ids.map((id) => byId.get(id));
    const uniq = [];
    for (const c of cs) if (!uniq.some((u) => u.src.k === c.src.k)) uniq.push(c);
    const official = uniq.some((c) => c.src.official);
    const u = nu < left ? usefulOf(n.useful) : null;
    if (u) nu += 1;
    else if (items.length - nu >= max) continue;
    let b = n.button && linkOk(n.button.url) ? { l: clip(n.button.label, 30), l_en: clip(n.button.label_en, 30), u: n.button.url } : null;
    if (u && !b) b = usefulButton(u);
    const dua = n.dua?.ar ? { ar: clip(n.dua.ar, 200), ru: clip(n.dua.ru, 200), en: clip(n.dua.en, 200) } : null;
    items.push({
      tag: TAGS.includes(n.tag) ? n.tag : 'ummah',
      body: `${clip(n.title, 90)}\n${clip(n.text, TEXT_MAX[len])}`, en: `${clip(n.title_en, 90)}\n${clip(n.text_en, TEXT_MAX[len])}`,
      mean: clip(n.mean, 300), mean_en: clip(n.mean_en, 300), dua, link: b, official,
      srcs: uniq.slice(0, 4).map((c) => ({ n: c.src.n, u: c.link })),
      status: n.careful ? 'held' : 'draft', why: clip(n.careful, 200), k: cs[0].k, u,
      meta: { rules: usedOf(n.rules_used, rules) },
      _src: uniq.filter((c) => !/news\.google\./.test(c.link)).map((c) => ({ n: c.src.n, u: c.link, official: Boolean(c.src.official) })),
    });
  }
  // The article itself (07.12): the feed gives a teaser; for the stories he picked he opens the source and writes fuller.
  if (items.length && (cfg.full !== false || cfg.full_off !== false)) await deepen(client, items, len, rules, cfg.full !== false).catch((e) => console.error('khabar deepen', e?.message));
  for (const it of items) delete it._src;
  const ruleN = { ...(data.st?.rule_n || {}) };
  for (const it of items) for (const r0 of it.meta?.rules || []) ruleN[r0.id] = (ruleN[r0.id] || 0) + 1;
  if (rules.length) st.rule_n = ruleN;
  st.made = { day: a.day, n: made + items.length };
  // The rest is seen too, with why he left it («Отклонил сам»).
  const seenList = list.map((c) => ({ k: c.k, v: verdict.get(c.id) || 'off' }));
  const saved = await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: items, p_seen: seenList, p_st: st });
  const fresh = items.filter((x) => x.status === 'draft').length;
  if (saved > 0 && fresh > 0 && cfg.push !== false && a.hh >= 8 && a.hh < 22) {
    await notify(secret, 'Хабар', `Новости на проверку: ${fresh}. ${items[0].body.split('\n')[0]}`, { url: '/app/?go=khabar', agent: 'khabar', kind: 'ask' }).catch(() => {});
  }
  return `read ${list.length}, saved ${saved}`;
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const isFriday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 5;

/** «Главное за неделю» (09.12): on Friday, the week's main news in one post, instead of a digest every day. */
async function khabarWeek(secret, a, cfg, force) {
  const all = await fetch(`${SB}/rest/v1/rpc/lm_news_public`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: 60 }),
    signal: AbortSignal.timeout(15000),
  }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  const since = Date.now() - 7 * 86400000;
  const week = (Array.isArray(all) ? all : []).filter((n) => Date.parse(n.at) > since);
  if (week.length < (force ? 1 : 3)) return 'few';
  // Official news and news with a dua first (what mattered most), then by date; at most 7.
  const top = [...week].sort((x, y) => (Number(Boolean(y.official || y.dua?.ar)) - Number(Boolean(x.official || x.dua?.ar))) || (Date.parse(y.at) - Date.parse(x.at)))
    .slice(0, 7).sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const dm = (t, M) => { const p = amsterdam(new Date(t)).day.split('-').map(Number); return `${p[2]} ${M[p[1] - 1]}`; };
  const t1 = (s) => String(s || '').split('\n')[0];
  const help = top.find((n) => n.dua?.ar);
  const from = since + 86400000;
  const body = `Главное за неделю · ${dm(from, MONTHS)} – ${dm(Date.now(), MONTHS)}\n${top.map((n, i) => `${i + 1}. ${t1(n.body)}`).join('\n')}${help ? `\n\nДуа недели: ${help.dua.ru || 'за тех, кто в беде'}` : ''}\n\nДжума мубарак!`;
  const en = `The week in the Ummah · ${dm(from, MONTHS_EN)} – ${dm(Date.now(), MONTHS_EN)}\n${top.map((n, i) => `${i + 1}. ${t1(n.en || n.body)}`).join('\n')}${help ? `\n\nDua of the week: ${help.dua.en || 'for those in need'}` : ''}\n\nJumu'ah Mubarak!`;
  const srcs = [];
  for (const n of top) for (const s of n.srcs || []) if (!srcs.some((x) => x.n === s.n)) srcs.push(s);
  const time = /^\d{1,2}:\d{2}$/.test(cfg.digest_at || '') ? cfg.digest_at : '19:30';
  let at = atAmsterdam(a.day, time);
  if (Date.parse(at) < Date.now()) at = new Date(Date.now() + 2 * 60000).toISOString();
  const id = await rpc('lm_khabar_digest', { p_secret: secret, p_day: a.day, p_d: { body, en, dua: help?.dua || null, srcs: srcs.slice(0, 8), link: { l: 'Все новости', l_en: 'All news', u: '/app/?news=1' }, at } });
  if (id > 0 && cfg.push !== false) await notify(secret, 'Хабар · Главное за неделю', `Сводка недели из ${top.length} новостей готова. Утверди до ${time}, иначе она не уйдёт.`, { url: '/app/?go=khabar', agent: 'khabar', kind: 'ask', due: at }).catch(() => {});
  return `week ${id}`;
}

/** The digest: «Главное за неделю» on Friday; «Умма за день» only if the owner turned the daily one on (cfg.digest_daily). */
export async function khabarDigest(secret, { force = false } = {}) {
  const a = amsterdam();
  const d = await rpc('lm_khabar_day', { p_secret: secret, p_day: a.day });
  if (!d) return 'no secret';
  const cfg = d.cfg || {};
  if (!cfg.hired || (cfg.digest === false && !force)) return 'off';
  if (d.have) return 'have';
  if (isFriday(a.day) && cfg.week !== false) return khabarWeek(secret, a, cfg, force);
  if (cfg.digest_daily !== true && !force) return 'weekly only';
  const news = d.news || [];
  if (news.length < (force ? 1 : 2)) return 'few';
  // The most read first, at most 5.
  const top = [...news].sort((x, y) => (y.views + y.rx * 3) - (x.views + x.rx * 3)).slice(0, 5);
  const [, mm, dd] = a.day.split('-').map(Number);
  const t1 = (s) => String(s || '').split('\n')[0];
  const help = top.find((n) => n.dua?.ar);
  const body = `Умма за день · ${dd} ${MONTHS[mm - 1]}\n${top.map((n, i) => `${i + 1}. ${t1(n.body)}`).join('\n')}${help ? `\n\nДуа дня: ${help.dua.ru || 'за тех, кто в беде'}` : ''}`;
  const en = `The Ummah today · ${dd} ${MONTHS_EN[mm - 1]}\n${top.map((n, i) => `${i + 1}. ${t1(n.en || n.body)}`).join('\n')}${help ? `\n\nDua of the day: ${help.dua.en || 'for those in need'}` : ''}`;
  const srcs = [];
  for (const n of top) for (const s of n.srcs || []) if (!srcs.some((x) => x.n === s.n)) srcs.push(s);
  const time = /^\d{1,2}:\d{2}$/.test(cfg.digest_at || '') ? cfg.digest_at : '19:30';
  let at = atAmsterdam(a.day, time);
  if (Date.parse(at) < Date.now()) at = new Date(Date.now() + 2 * 60000).toISOString();
  const id = await rpc('lm_khabar_digest', { p_secret: secret, p_day: a.day, p_d: { body, en, dua: help?.dua || null, srcs: srcs.slice(0, 8), link: { l: 'Все новости', l_en: 'All news', u: '/app/?news=1' }, at } });
  if (id > 0 && cfg.push !== false) await notify(secret, 'Хабар · Умма за день', `Сводка из ${top.length} новостей готова. Утверди до ${time}, иначе она не уйдёт.`, { url: '/app/?go=khabar', agent: 'khabar', kind: 'ask', due: at }).catch(() => {});
  return `digest ${id}`;
}

/** Minute cron from api/push-tick.js: the round every few hours (06:00–23:00), the digest at 18:30. */
export async function khabarCron(secret, client) {
  const a = amsterdam();
  const out = [];
  if (a.hh >= 6 && a.hh < 23 && a.mm % 10 === 7) out.push(await khabarRun(secret, client).catch((e) => `run error: ${String(e?.message || e).slice(0, 160)}`));
  if (a.hh === 18 && a.mm >= 30 && a.mm % 10 === 3) out.push(await khabarDigest(secret).catch((e) => `digest error: ${String(e?.message || e).slice(0, 120)}`));
  // «Доверие» (08.12): what the owner trusts goes out by itself, 07:00–23:00.
  if (a.hh >= 7 && a.hh < 23 && a.mm % 5 === 1) {
    // «После Рашида» (08.12): Рашид checks the new drafts, Хабар fixes what he returned; then what may go out, goes.
    out.push(await rvTick(secret, client).catch((e) => `rv error: ${String(e?.message || e).slice(0, 120)}`));
    out.push(await trustCron(secret).catch((e) => `trust error: ${String(e?.message || e).slice(0, 120)}`));
  }
  return out.join('; ') || 'skip';
}

// ===== the owner: «Поправить», «Искать сейчас», «Собрать сводку», «Проверить источники» (api/ask.js op 'khabar') =====

const REWRITE_TOOL = {
  name: 'save_news',
  description: 'Save the changed news item.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string' }, text: { type: 'string' }, title_en: { type: 'string' }, text_en: { type: 'string' },
      mean: { type: 'string' }, mean_en: { type: 'string' },
      dua: { type: 'object', properties: { ar: { type: 'string' }, ru: { type: 'string' }, en: { type: 'string' } } },
      button: { type: 'object', properties: { label: { type: 'string' }, label_en: { type: 'string' }, url: { type: 'string' } } },
      look: {
        type: 'object',
        description: 'How the card looks. Change only what he asked about the look; else send it back as it is.',
        properties: {
          size: { type: 'string', enum: ['s', 'm', 'l'], description: 'headline size' },
          color: { type: 'string', enum: ['tag', 'gr', 'hj', 'hu', 'li', 'nt'], description: 'tag = by section, gr green, hj gold, hu terracotta, li light, nt night' },
          cover: { type: 'string', enum: ['icon', 'photo', 'none'] },
          icon: { type: 'string', enum: LOOK_ICONS },
          label: { type: 'string', enum: ['tag', 'urgent', 'good', 'official'], description: 'the small line above the headline' },
          space: { type: 'string', enum: ['tight', 'normal', 'loose'], description: 'space between paragraphs' },
        },
      },
      reply: { type: 'string', description: 'One short line to the owner in Russian about what you changed' },
      rule: { type: 'string', description: 'If his words are a lasting wish for all future news (he says «всегда», «каждый раз», «впредь», «во всех новостях», or it is clearly about how every news item should be, like a country flag in titles or numbers in digits): that rule as one short Russian imperative line, e.g. «Ставь флаг страны в начале заголовка». Else empty.' },
      rules_used: { type: 'array', items: { type: 'string' }, description: 'ids of the owner\'s rules applied to this item' },
    },
    required: ['title', 'text', 'title_en', 'text_en', 'mean', 'mean_en', 'reply'],
  },
};
// The card editor's look (src/newsLook.tsx): only known values.
export function lookOf(x) {
  const o = x && typeof x === 'object' ? x : {};
  const out = {};
  if (['s', 'm', 'l'].includes(o.size)) out.size = o.size;
  if (['tag', 'gr', 'hj', 'hu', 'li', 'nt'].includes(o.color)) out.color = o.color;
  if (['icon', 'photo', 'none'].includes(o.cover)) out.cover = o.cover;
  if (LOOK_ICONS.includes(o.icon)) out.icon = o.icon;
  if (['tag', 'urgent', 'good', 'official'].includes(o.label)) out.label = o.label;
  if (['tight', 'normal', 'loose'].includes(o.space)) out.space = o.space;
  return out;
}
const TR_TOOL = { name: 'save_translation', description: 'Save the translation.', input_schema: { type: 'object', properties: { title: { type: 'string' }, text: { type: 'string' }, mean: { type: 'string' } }, required: ['title', 'text', 'mean'] } };
/** «↻ перевести»: the owner changed one language by hand; the other follows. Keeps the small markdown. */
export async function khabarTranslate(client, b) {
  const to = b.to === 'ru' ? 'Russian' : 'English';
  const src = { title: clip(b.title, 120), text: clip(b.text, 1800), mean: clip(b.mean, 400) };
  const r = await askTool(client, {
    task: 'khabar.edit', model: SONNET, max_tokens: 1500, system: VOICE,
    tools: [TR_TOOL],
    messages: [{ role: 'user', content: `Translate this news item into natural ${to} for Muslim readers. Keep the meaning and facts exactly, the line breaks, «- » and «1. » list lines, **bold**, *italic* and [links](url). An empty field stays empty.

${JSON.stringify(src)}` }],
  }, 'save_translation');
  logUsage('khabar-translate', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  return u ? { title: clip(u.title, 90), text: clip(u.text, 1500), mean: clip(u.mean, 300) } : { error: 'model' };
}
const split = (s) => { const t = String(s || ''); const i = t.indexOf('\n'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };

export const MORE_RE = /подробн|из источник|целиком|больше (информац|деталей|фактов)|полн(ее|ый текст)|more detail|full article/i;
export async function khabarRewrite(token, client, id, ask, { full = false } = {}) {
  const st = await rpc('lm_khabar_state', { p_days: 30 }, token);
  if (!st) return { error: 'owner' };
  const d = (st.items || []).find((x) => x.id === Number(id));
  if (!d || d.status === 'published') return { error: 'none' };
  const [t, x] = split(d.body); const [te, xe] = split(d.en);
  const cfg = st.cfg || {};
  const rules = rulesOf(cfg);
  const more = full || MORE_RE.test(String(ask));
  const art = more ? await readStory((d.srcs || []).map((s0) => ({ ...s0, official: d.official }))) : null;
  const len = more ? 'l' : lenOf(cfg);
  // Рашид's notes on this draft (09.12: Хабар did not see them and said «их мне не передавали»)
  const notes = rashidNotes(d);
  const byNotes = notes.length > 0 && RASHID_RE.test(String(ask));
  const r = await askTool(client, {
    task: 'khabar.edit', model: SONNET, max_tokens: 2000, system: VOICE,
    tools: [REWRITE_TOOL],
    messages: [{ role: 'user', content: `${notes.length ? `Рашид (SEO/GEO) checked this item. His notes:\n${notes.map((s0) => `- ${s0}`).join('\n')}\n${byNotes ? 'The owner asks you to fix the item by these notes: do every note you can, in both languages; facts only from the item and its sources. In reply say briefly what you changed by which note, and which note you could not do and why.\n' : 'You can see them; fix by them only if the owner asks.\n'}\n` : ''}The owner asks to change this news item: «${String(ask).slice(0, 600)}».
Keep what he did not ask to change. Change both languages the same way. Do not add facts that are not in the item or in his words.
You can change the look too, never say it is «set by the design»: headline size (look.size s/m/l), colour, icon, the label above the headline, the space between paragraphs (look.space tight/normal/loose).
The text may use a small markdown: each line is its own paragraph, «- » starts a list item, «1. » a numbered one, **bold**, *italic*. «Разбей на абзацы» = put each thought on its own line; «больше воздуха / расстояние» = look.space loose; «крупнее заголовок» = look.size l.
${more ? (art ? `He wants more from the source. The full article (${art.n}) is below: write the text fuller from it, facts only from it. ${LENS[len]}\n\nArticle:\n${art.t}\n` : 'He wants more from the source, but the source pages did not open: keep the facts you have and say in reply that the article could not be opened.\n') : ''}${rulesTask(rules)}
Allowed button links:\n${LINKS.join('\n')}

Item now:
${JSON.stringify({ title: t, text: x, title_en: te, text_en: xe, mean: d.mean, mean_en: d.mean_en, dua: d.dua, button: d.link ? { label: d.link.l, label_en: d.link.l_en, url: d.link.u } : null, look: d.look || {}, sources: d.srcs })}` }],
  }, 'save_news');
  logUsage('khabar-rewrite', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u) return { error: 'model' };
  const patch = {
    body: `${clip(u.title, 90)}\n${clip(u.text, 1500)}`.trim(), en: `${clip(u.title_en, 90)}\n${clip(u.text_en, 1500)}`.trim(),
    mean: clip(u.mean, 300), mean_en: clip(u.mean_en, 300),
  };
  if (u.dua && 'ar' in u.dua) patch.dua = u.dua.ar ? { ar: clip(u.dua.ar, 200), ru: clip(u.dua.ru, 200), en: clip(u.dua.en, 200) } : null;
  if (u.button && linkOk(u.button.url)) patch.link = { l: clip(u.button.label, 30), l_en: clip(u.button.label_en, 30), u: u.button.url };
  if (u.look && typeof u.look === 'object') patch.look = lookOf({ ...(d.look || {}), ...u.look });
  const used = usedOf(u.rules_used, rules);
  const meta = {};
  if (used.length) meta.rules = [...(d.meta?.rules || []).filter((q) => !used.some((y) => y.id === q.id)), ...used];
  if (art) { meta.full = { n: art.n, w: art.w }; meta.snip = false; }
  // fixed by Рашид's notes → back to Рашид; once he approves, it goes out by itself (api/_trust.js sentRv)
  if (byNotes) meta.rv = toRashid(d, notes);
  if (Object.keys(meta).length) patch.meta = meta;
  const saved = await rpc('lm_khabar_edit', { p_id: d.id, p_patch: patch }, token);
  const rule = clip(u.rule, 200);
  const reply = clip(u.reply, byNotes ? 400 : 200) || 'Готово.';
  return { item: saved, reply: byNotes ? `${reply} ${sentLine(cfg)}` : reply, rule: rule && !rules.some((r0) => r0.t === rule) ? rule : '', sent: byNotes };
}

const RASHID_RE = /рашид|замечани|rashid/i;
const SEO_NOTE = {
  заголовок: 'Заголовок 25–90 знаков, с главным словом, которое ищут (место, люди, событие).',
  'что значит': 'Добавь «Что это значит для тебя»: одна полезная строка для читателя (от 40 знаков).',
  источник: 'Нужна ссылка на источник.',
  ссылка: 'Добавь кнопку в раздел приложения.',
  EN: 'Нужна английская версия с теми же фактами.',
};
/** Рашид's notes on a draft: his own review (meta.rv), else his checklist without AI (seoBad). */
function rashidNotes(d) {
  const rv = d.meta?.rv;
  if (rv) return rv.st === 'ok' ? [] : (rv.notes || []).filter(Boolean);
  return seoBad(d).map((k) => SEO_NOTE[k] || k);
}
/** meta.rv that hands the draft back to Рашид (he checks the fix; his returns count from 0 again). */
function toRashid(d, notes) {
  const rv = d.meta?.rv || {};
  const at = new Date().toISOString();
  return { ...rv, st: 'fixed', sent: true, n: 0, tries: 0, err: undefined, at, notes, hist: [...(rv.hist || []), { st: 'owner-fixed', at }].slice(-6) };
}
const sentLine = (cfg) => ((cfg.trust?.lvl || 'ask') === 'ask'
  ? 'Отправил Рашиду на проверку. Когда он одобрит, нажми «Опубликовать» (или включи «После проверки Рашида», тогда такие новости будут выходить сами).'
  : 'Отправил Рашиду на проверку. Одобрит — новость выйдет сама через 10 минут. Вернёт — поправлю по его замечаниям ещё раз.');

/** «Отправить Рашиду» on the card: the owner (or Хабар after his own edit) hands the draft to Рашид again. */
export async function khabarToRashid(token, id) {
  const st = await rpc('lm_khabar_state', { p_days: 2 }, token);
  if (!st) return { error: 'owner' };
  const d = (st.items || []).find((x) => x.id === Number(id));
  if (!d || d.status !== 'draft' || d.kind !== 'news') return { error: 'none' };
  const saved = await rpc('lm_khabar_edit', { p_id: d.id, p_patch: { meta: { rv: toRashid(d, rashidNotes(d)) } } }, token);
  return { item: saved, reply: sentLine(st.cfg || {}) };
}

/** api/ask.js op 'khabar'. */
export async function khabarOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    if (b.act === 'rewrite') {
      const r = await khabarRewrite(token, client, b.id, String(b.ask || '').slice(0, 600), { full: Boolean(b.full) });
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'to_rashid') {
      const r = await khabarToRashid(token, b.id);
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'translate') {
      const r = await khabarTranslate(client, b);
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'check') {
      const st = await rpc('lm_khabar_state', { p_days: 1 }, token);
      return res.status(200).json({ feeds: await checkFeeds(st?.cfg || {}) });
    }
    if (b.act === 'run' || b.act === 'digest') {
      if (!secret) return res.status(400).json({ error: 'nosecret' });
      const r = b.act === 'run' ? await khabarRun(secret, client, { force: true }) : await khabarDigest(secret, { force: true });
      return res.status(200).json({ r });
    }
  } catch (e) {
    console.error('khabar', e?.status, e?.message);
    return res.status(502).json({ error: 'model', detail: String(e?.message || e).slice(0, 200) });
  }
  return res.status(400).json({ error: 'act' });
}
