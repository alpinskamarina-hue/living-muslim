// Real visits from AI assistants (26.12.2026, Ильгиз: GA showed 7 people from ChatGPT while Рашид's own check said
// «не называют»). Рашид's check asks his ~30 fixed questions; people ask ChatGPT their own. So every week, before his
// Sunday AI-search round, he reads in Google Analytics which pages AI assistants sent people to, turns those pages into
// questions (the same topic in people's words) and asks them in the same round. Then the report shows both:
// real visits from AI (GA) and whether AI names us for those topics (his check).
import { googleToken, report } from './_ga.js';
import { CITIES } from '../src/cities.js';
import { bingOpen } from '../src/bingOpen.js';
import { ownName } from '../src/rashidBase.js';

/** GA «session source» of AI assistants. */
export const AI_SRC_RE = 'chatgpt|openai|perplexity|gemini\\.google|bard\\.google|copilot|bing\\.com/chat|claude\\.ai|deepseek|grok|meta\\.ai|you\\.com|phind|mistral';

/** Short name for a GA source. */
export function aiName(src) {
  const s = String(src || '').toLowerCase();
  if (/chatgpt|openai/.test(s)) return 'ChatGPT';
  if (/perplexity/.test(s)) return 'Perplexity';
  if (/gemini|bard/.test(s)) return 'Gemini';
  if (/copilot|bing\.com\/chat/.test(s)) return 'Copilot';
  if (/claude/.test(s)) return 'Claude';
  if (/deepseek/.test(s)) return 'DeepSeek';
  if (/grok/.test(s)) return 'Grok';
  return s || '?';
}

/** Sessions that came from AI assistants, by landing page, for the days from..to (YYYY-MM-DD, inclusive). */
export async function aiRefs(oidc, from, to) {
  const tok = await googleToken(oidc);
  const rep = await report(tok, {
    dateRanges: [{ startDate: from, endDate: to }],
    dimensions: [{ name: 'landingPage' }, { name: 'sessionSource' }],
    metrics: [{ name: 'sessions' }],
    dimensionFilter: { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'PARTIAL_REGEXP', value: AI_SRC_RE, caseSensitive: false } } },
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit: 100,
  });
  const pages = (rep.rows || []).map((r) => {
    const p = r.dimensionValues?.[0]?.value || '/';
    const c = closedOf(p);
    return { p, src: aiName(r.dimensionValues?.[1]?.value), n: Number(r.metricValues?.[0]?.value || 0), ...(c ? { noindex: c } : {}) };
  }).filter((x) => x.n > 0);
  const by = {};
  for (const x of pages) by[x.src] = (by[x.src] || 0) + x.n;
  return { from, to, total: pages.reduce((s, x) => s + x.n, 0), by, pages };
}

const city = (slug) => CITIES.find((c) => c.slug === slug);

/** A generated city page (noindex since 17.12.2026, api/_svc.js): '' (open), 'all' (closed for every search engine) or
 * 'google' (26.12.2026, src/bingOpen.js: closed for Google and Yandex only, open for Bing and so for ChatGPT). */
export function closedOf(path, day) {
  const m = String(path || '').split('?')[0].match(/^(?:\/en)?\/(?:prayer|qibla|ramadan-2027)\/([a-z0-9-]+)\/?$/);
  if (!m || !city(m[1])?.extra) return '';
  return bingOpen(m[1], day) ? 'google' : 'all';
}

/** One question in people's words for a landing page, or '' when the page says nothing about a topic (the app itself). */
export function questionOf(path, blogTitle = () => '') {
  const p = String(path || '').split('?')[0].replace(/\/+$/, '') || '/';
  const en = p.startsWith('/en/') || p === '/en';
  const rest = en ? p.slice(3) || '/' : p;
  const m = rest.match(/^\/(prayer|qibla|ramadan-2027)\/([a-z0-9-]+)$/);
  if (m) {
    const c = city(m[2]);
    if (!c) return '';
    if (m[1] === 'prayer') return en ? `prayer times in ${c.en} today` : `Время намаза ${c.inRu} сегодня`;
    if (m[1] === 'qibla') return en ? `qibla direction in ${c.en}` : `Направление киблы ${c.inRu}`;
    return en ? `Ramadan 2027 timetable ${c.en}` : `Расписание Рамадана 2027 ${c.inRu}`;
  }
  const svc = {
    '/nikah': ['Где мусульманину найти жену для никаха с участием вали?', 'muslim marriage app with wali'],
    '/mosques': ['Как найти мечеть рядом?', 'find mosques near me app'],
    '/halal': ['Как проверить, халяль ли продукт, по штрихкоду?', 'halal barcode scanner app'],
    '/quran': ['Коран онлайн с переводом и транскрипцией', 'read quran online with transliteration'],
    '/azkar': ['Утренние и вечерние азкары онлайн', 'morning and evening adhkar online'],
    '/zakat': ['Калькулятор закята онлайн', 'zakat calculator online'],
    '/umrah': ['Чек-лист для первой умры', 'umrah checklist'],
    '/khutba': ['Перевод хутбы в мечети онлайн', 'live khutbah translation app'],
    '/how-to-pray': ['Как правильно совершать намаз пошагово?', 'how to pray salah step by step'],
    '/prayer': ['Время намаза по моему городу', 'prayer times for my city'],
    '/qibla': ['Как найти направление киблы онлайн?', 'qibla finder online'],
  }[rest];
  if (svc) return svc[en ? 1 : 0];
  const b = rest.match(/^\/blog\/([a-z0-9-]+)$/);
  // A blog article: its title is the question people asked (titles are written as questions since 17.12).
  if (b) return String(blogTitle(en ? 'en' : 'ru', b[1]) || '').trim();
  return '';
}

/** Up to `max` new questions from the pages AI assistants sent people to (most visited first), not already asked. */
export function refQuestions(pages, have = [], max = 8, blogTitle = () => '') {
  const seen = new Set(have.map((q) => q.toLowerCase()));
  const out = [];
  for (const x of pages || []) {
    const q = questionOf(x.p, blogTitle);
    if (!q || ownName(q) || seen.has(q.toLowerCase())) continue; // an article title may hold our name
    seen.add(q.toLowerCase());
    out.push({ q, p: x.p, src: x.src });
    if (out.length >= max) break;
  }
  return out;
}
