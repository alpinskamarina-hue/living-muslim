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
    if (title && /^https?:\/\//.test(link)) out.push({ title: title.slice(0, 220), link: unent(link), at: Number.isFinite(at) ? at : null, text });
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
  const list = await Promise.all(SOURCES.map(async (s) => ({ s, f: await getFeed(s) })));
  return list.map(({ s, f }) => ({ k: s.k, n: s.n, on: srcOn(cfg, s), items: f.items.length, error: f.error || null, url: f.url || null }));
}

// Sections of the app a news item may lead to.
const LINKS = [
  '/umrah — Умра (поездки, «Ищут людей»)', '/app/?umrah=open — Умра: собрать круг и поехать вместе', '/app/?go=sadaqa — Садака',
  '/quran — Коран', '/prayer — время намаза', '/mosques — мечети рядом', '/ramadan — Рамадан', '/zakat — закят', '/halal — халяль-сканер',
  '/app/?news=1 — круг Living Muslim News', '/app/?common=1 — главный круг', '/new — «Новый путь» для новых мусульман', '/courses — курсы',
];
const linkOk = (u) => typeof u === 'string' && /^\/[a-z0-9/_?=&.-]*$/i.test(u) && u.length < 120;
const TAGS = ['ummah', 'umrah', 'help', 'mosque', 'culture', 'science'];
const clip = (s, n) => String(s || '').trim().slice(0, n);

const VOICE = `You are «Хабар» (Khabar), the news editor of Living Muslim (living-muslim.app), an app for Russian- and English-speaking Muslims around the world. You pick the news that matters to the Ummah and write it short for the main circle of the app. The owner, Ильгиз, approves each item before it goes out.
Rules you never break:
- Facts only, as written in the sources given to you. Never add facts, numbers, names, dates or quotes that are not in them. If the snippets are too thin to tell what happened, do not pick it.
- No opinions, no blame, no political sides, no calls to action against anyone; neutral words for every country and group. War and conflict: only when Muslims are directly affected (people killed or in need, mosques, aid), told as the human fact plus aid, without who is right.
- Nothing about disputes between madhhabs, sects or groups (Sunni/Shia polemics, «who is a true Muslim»), no fatwas or rulings, no takfir. Such stories: skip with verdict «fiqh».
- No blood, no graphic details, no crime gossip, no celebrity gossip.
- Your own words, never copy the source text.
What to pick (the Ummah): Hajj and Umrah, the Two Holy Mosques, mosques and Muslim communities in any country, Muslims in need (disasters, refugees, aid), Islamic culture, learning, Quran, science and achievements of Muslims, Ramadan/Eid news, halal, important decisions about Muslims' daily life (visas for Umrah, rights, bans), good news.
Style: calm and warm, «ты» is not needed (news style), Russian first, then a natural English version for English-speaking Muslims. Title up to 70 characters, no emoji, no capital letters for emphasis. Text: 1–3 short sentences, up to 300 characters, who/what/where/when. «Что это значит для тебя» (mean): one line, a practical meaning for a Muslim reader or how to help, never a ruling; empty if there is none. Dua: only for people in trouble (disaster, war, illness, refugees): a short well-known dua in Arabic with its Russian and English meaning, e.g. «اللَّهُمَّ ارْحَمْهُمْ وَاحْفَظْهُمْ».`;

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
            button: { type: 'object', properties: { label: { type: 'string', description: 'Russian, 2–3 words' }, label_en: { type: 'string' }, url: { type: 'string', description: 'One of the allowed links' } }, description: 'Only if a section of the app really fits (Umrah news → Umrah, aid → Садака)' },
            careful: { type: 'string', description: 'If the story is sensitive (politics close, a dispute possible), say why in Russian in a few words; it will wait aside for the owner.' },
          },
          required: ['ids', 'tag', 'title', 'text', 'title_en', 'text_en', 'mean', 'mean_en'],
        },
      },
      skip: {
        type: 'array',
        description: 'Verdicts for candidates you did not pick (others count as «off»).',
        items: { type: 'object', properties: { id: { type: 'integer' }, v: { type: 'string', enum: ['off', 'politics', 'dup', 'fiqh', 'blood'] } }, required: ['id', 'v'] },
      },
    },
    required: ['news'],
  },
};

/** One round: read the feeds, let the model pick and write, save. force: the owner pressed «Искать сейчас». */
/** The model answers through a tool. Sonnet 5.5 refuses a forced tool_choice, so ask for it in words (auto) and try once more if it wrote text. */
async function askTool(client, params, name) {
  const msgs = params.messages;
  const nudge = `\n\nAnswer only by calling the ${name} tool, once, with every field filled. No text outside the tool call.`;
  const last = msgs[msgs.length - 1];
  const withNudge = [...msgs.slice(0, -1), { ...last, content: String(last.content) + nudge }];
  let r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: withNudge });
  if (!r.content.some((x) => x.type === 'tool_use' && x.name === name)) {
    r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: [...withNudge, { role: 'assistant', content: r.content.filter((x) => x.type === 'text' && x.text.trim()).length ? r.content.filter((x) => x.type === 'text') : [{ type: 'text', text: '…' }] }, { role: 'user', content: `Call the ${name} tool now.` }] });
  }
  return r;
}

export async function khabarRun(secret, client, { force = false } = {}) {
  const data = await rpc('lm_khabar_data', { p_secret: secret });
  if (!data) return 'no secret';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  if (cfg.off && !force) return 'paused';
  const every = [2, 4, 6, 12].includes(Number(cfg.every)) ? Number(cfg.every) : 4;
  const last = Date.parse(data.st?.last || 0) || 0;
  if (!force && Date.now() - last < every * 3600000 - 10 * 60000) return 'later';
  const seen = new Set(data.seen || []);
  const srcs = SOURCES.filter((s) => srcOn(cfg, s));
  const feeds = await Promise.all(srcs.map(getFeed));
  const since = Date.now() - 30 * 3600000;
  const cand = [];
  const errors = {};
  feeds.forEach((f, i) => {
    if (f.error) errors[f.k] = f.error;
    for (const it of f.items.filter((x) => !x.at || x.at > since).slice(0, 15)) {
      const k = keyOf(it.link);
      if (seen.has(k) || cand.some((c) => c.k === k)) continue;
      cand.push({ ...it, k, src: srcs[i] });
    }
  });
  cand.sort((a, b) => (b.at || 0) - (a.at || 0));
  const list = cand.slice(0, 100).map((c, i) => ({ ...c, id: i + 1 }));
  const st = { last: new Date().toISOString(), errors, read: list.length, error: null };
  const a = amsterdam();
  if (!list.length) { await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: [], p_seen: [], p_st: st }); return 'nothing new'; }
  if (!client) return 'no ai';
  const max = Math.max(2, Math.min(10, Number(cfg.max) || 6));
  const input = `Candidates (id. [source] title — snippet). Pick at most ${max} stories for the Ummah; often fewer is right. Several candidates about the same event are ONE story: list all their ids (that is how we know 2 sources agree).
Do not bring again what was brought lately (titles below).

${list.map((c) => `${c.id}. [${c.src.n}${c.src.official ? ', official' : ''}] ${c.title}${c.text ? ` — ${c.text}` : ''}`).join('\n')}

Brought lately (do not repeat):
${(data.recent || []).slice(0, 40).join('\n') || '(none)'}

Allowed button links:
${LINKS.join('\n')}`;
  let r;
  try {
    r = await askTool(client, {
      model: SONNET, max_tokens: 8000, system: VOICE,
      tools: [NEWS_TOOL],
      messages: [{ role: 'user', content: input }],
    }, 'save_news');
  } catch (e) {
    // Not again in 10 minutes: the next round is at its time.
    await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: [], p_seen: [], p_st: { ...st, error: String(e?.message || e).slice(0, 160) } }).catch(() => {});
    throw e;
  }
  logUsage('khabar', SONNET, r.usage);
  const use = r.content.find((x) => x.type === 'tool_use')?.input || {};
  const byId = new Map(list.map((c) => [c.id, c]));
  const verdict = new Map();
  for (const s of Array.isArray(use.skip) ? use.skip : []) if (byId.has(s.id)) verdict.set(s.id, s.v);
  const items = [];
  for (const n of (Array.isArray(use.news) ? use.news : []).slice(0, max)) {
    const ids = (Array.isArray(n.ids) ? n.ids : []).filter((id) => byId.has(id));
    if (!ids.length || !n.title || !n.text) continue;
    ids.forEach((id) => verdict.set(id, 'pick'));
    const cs = ids.map((id) => byId.get(id));
    const uniq = [];
    for (const c of cs) if (!uniq.some((u) => u.src.k === c.src.k)) uniq.push(c);
    const official = uniq.some((c) => c.src.official);
    const b = n.button && linkOk(n.button.url) ? { l: clip(n.button.label, 30), l_en: clip(n.button.label_en, 30), u: n.button.url } : null;
    const dua = n.dua?.ar ? { ar: clip(n.dua.ar, 200), ru: clip(n.dua.ru, 200), en: clip(n.dua.en, 200) } : null;
    items.push({
      tag: TAGS.includes(n.tag) ? n.tag : 'ummah',
      body: `${clip(n.title, 90)}\n${clip(n.text, 420)}`, en: `${clip(n.title_en, 90)}\n${clip(n.text_en, 420)}`,
      mean: clip(n.mean, 300), mean_en: clip(n.mean_en, 300), dua, link: b, official,
      srcs: uniq.slice(0, 4).map((c) => ({ n: c.src.n, u: c.link })),
      status: n.careful ? 'held' : 'draft', why: clip(n.careful, 200), k: cs[0].k,
    });
  }
  // The rest is seen too, with why he left it («Отклонил сам»).
  const seenList = list.map((c) => ({ k: c.k, v: verdict.get(c.id) || 'off' }));
  const saved = await rpc('lm_khabar_save', { p_secret: secret, p_day: a.day, p_items: items, p_seen: seenList, p_st: st });
  const fresh = items.filter((x) => x.status === 'draft').length;
  if (saved > 0 && fresh > 0 && cfg.push !== false && a.hh >= 8 && a.hh < 22) {
    await notify(secret, 'Хабар', `Новости на проверку: ${fresh}. ${items[0].body.split('\n')[0]}`, { url: '/app/?go=khabar' }).catch(() => {});
  }
  return `read ${list.length}, saved ${saved}`;
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** «Умма за день»: today's published news in one post (no model: the titles as they are). */
export async function khabarDigest(secret, { force = false } = {}) {
  const a = amsterdam();
  const d = await rpc('lm_khabar_day', { p_secret: secret, p_day: a.day });
  if (!d) return 'no secret';
  const cfg = d.cfg || {};
  if (!cfg.hired || (cfg.digest === false && !force)) return 'off';
  if (d.have) return 'have';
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
  if (id > 0 && cfg.push !== false) await notify(secret, 'Хабар · Умма за день', `Сводка из ${top.length} новостей готова. Утверди до ${time}, иначе она не уйдёт.`, { url: '/app/?go=khabar' }).catch(() => {});
  return `digest ${id}`;
}

/** Minute cron from api/push-tick.js: the round every few hours (06:00–23:00), the digest at 18:30. */
export async function khabarCron(secret, client) {
  const a = amsterdam();
  const out = [];
  if (a.hh >= 6 && a.hh < 23 && a.mm % 10 === 7) out.push(await khabarRun(secret, client).catch((e) => `run error: ${String(e?.message || e).slice(0, 160)}`));
  if (a.hh === 18 && a.mm >= 30 && a.mm % 10 === 3) out.push(await khabarDigest(secret).catch((e) => `digest error: ${String(e?.message || e).slice(0, 120)}`));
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
      reply: { type: 'string', description: 'One short line to the owner in Russian about what you changed' },
    },
    required: ['title', 'text', 'title_en', 'text_en', 'mean', 'mean_en', 'reply'],
  },
};
const split = (s) => { const t = String(s || ''); const i = t.indexOf('\n'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };

export async function khabarRewrite(token, client, id, ask) {
  const st = await rpc('lm_khabar_state', { p_days: 30 }, token);
  if (!st) return { error: 'owner' };
  const d = (st.items || []).find((x) => x.id === Number(id));
  if (!d || d.status === 'published') return { error: 'none' };
  const [t, x] = split(d.body); const [te, xe] = split(d.en);
  const r = await askTool(client, {
    model: SONNET, max_tokens: 2000, system: VOICE,
    tools: [REWRITE_TOOL],
    messages: [{ role: 'user', content: `The owner asks to change this news item: «${String(ask).slice(0, 600)}».
Keep what he did not ask to change. Change both languages the same way. Do not add facts that are not in the item or in his words. Allowed button links:\n${LINKS.join('\n')}

Item now:
${JSON.stringify({ title: t, text: x, title_en: te, text_en: xe, mean: d.mean, mean_en: d.mean_en, dua: d.dua, button: d.link ? { label: d.link.l, label_en: d.link.l_en, url: d.link.u } : null, sources: d.srcs })}` }],
  }, 'save_news');
  logUsage('khabar-rewrite', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u) return { error: 'model' };
  const patch = {
    body: `${clip(u.title, 90)}\n${clip(u.text, 420)}`.trim(), en: `${clip(u.title_en, 90)}\n${clip(u.text_en, 420)}`.trim(),
    mean: clip(u.mean, 300), mean_en: clip(u.mean_en, 300),
  };
  if (u.dua && 'ar' in u.dua) patch.dua = u.dua.ar ? { ar: clip(u.dua.ar, 200), ru: clip(u.dua.ru, 200), en: clip(u.dua.en, 200) } : null;
  if (u.button && linkOk(u.button.url)) patch.link = { l: clip(u.button.label, 30), l_en: clip(u.button.label_en, 30), u: u.button.url };
  const saved = await rpc('lm_khabar_edit', { p_id: d.id, p_patch: patch }, token);
  return { item: saved, reply: clip(u.reply, 200) || 'Готово.' };
}

/** api/ask.js op 'khabar'. */
export async function khabarOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    if (b.act === 'rewrite') {
      const r = await khabarRewrite(token, client, b.id, String(b.ask || '').slice(0, 600));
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
