// «Идеи недели» Муаллима по реальному спросу (13.12.2026, Ильгиз: «чтобы он искал реальные запросы в Google, в Bing,
// какие курсы сейчас ищут мусульмане»; макет /mnt/project-files/courses-demand, экраны 1–4 «Утверждаю»).
// Not a Vercel function (the «_»). Called from api/_muallim.js (the Monday cron and the «Найти идеи сейчас» button).
//
// 1. Claude proposes up to 12 course topics, each with the phrases people really type (RU and EN), and which of the
//    queries people find our site by (Search Console + Bing Webmaster, saved by Рашид, free) belong to it.
// 2. Google autocomplete adds what Google itself suggests for the first phrases (≈$0.001 a call).
// 3. Google search volume (DataForSEO through Treg, one call per language and country, ≈$0.06): number a month,
//    12 months of history (the trend), competition. Google Ads has no data for Russia: Russian is counted worldwide.
// 4. Bing search volume for the 10 best topics (English only: Bing gives RU no data), ≈$0.09 a call.
// Every paid call is counted for Хазин (kz_spend 'treg' / 'muallim') and stops at the weekly limit of the rules.
import { kzSpend } from './_kzspend.js';
import { guardBudget } from './_budget.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const DM_DEF = { g: true, bing: true, site: true, sug: true, langs: ['ru', 'en'], geo: 'world', limit: 2 };
export const dmOf = (c) => {
  const d = { ...DM_DEF, ...(c?.dm || {}) };
  d.langs = (Array.isArray(d.langs) ? d.langs : DM_DEF.langs).filter((l) => ['ru', 'en', 'tr'].includes(l));
  if (!d.langs.length) d.langs = ['ru'];
  if (!['world', 'us', 'ru', 'eu'].includes(d.geo)) d.geo = 'world';
  d.limit = Math.min(Math.max(Number(d.limit) || 2, 0.5), 20);
  return d;
};
/** Countries of the volume calls (Google Ads codes). Russia is not served by Google Ads, so RU goes to KZ/DE. */
export const GEO = {
  world: { en: [[2840, 'США'], [2826, 'Великобритания']], ru: [[2398, 'Казахстан'], [2276, 'Германия']], tr: [[2792, 'Турция']] },
  us: { en: [[2840, 'США']], ru: [], tr: [] },
  ru: { en: [], ru: [[2398, 'Казахстан'], [2860, 'Узбекистан']], tr: [] },
  eu: { en: [[2826, 'Великобритания'], [2276, 'Германия']], ru: [[2276, 'Германия']], tr: [[2276, 'Германия']] },
};
/** The ISO week, «2026-W50»: the weekly limit counts in it. */
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

/** Trend in % from 12 months of history (the newest first, as DataForSEO gives it): the last 3 months vs the 3 before. */
export function trendOf(months) {
  const m = (months || []).filter((x) => x && Number.isFinite(Number(x.search_volume)))
    .sort((a, b) => (b.year - a.year) || (b.month - a.month)).map((x) => Number(x.search_volume));
  if (m.length < 6) return null;
  const a = m.slice(0, 3).reduce((s, x) => s + x, 0), b = m.slice(3, 6).reduce((s, x) => s + x, 0);
  if (b <= 0) return a > 0 ? 100 : null;
  return Math.round(((a - b) / b) * 100);
}
/** Sums the monthly history of several phrases month by month. */
function sumMonths(list) {
  const by = new Map();
  for (const ms of list) for (const x of ms || []) { const k = `${x.year}-${x.month}`; const o = by.get(k) || { year: x.year, month: x.month, search_volume: 0 }; o.search_volume += Number(x.search_volume || 0); by.set(k, o); }
  return [...by.values()];
}
const COMP = { LOW: 'низкая', MEDIUM: 'средняя', HIGH: 'высокая' };
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

/**
 * Builds the ideas from the topics and the numbers (pure; the tests call it).
 * topics: [{ t, t_en, kind, n, why, ru[], en[], tr[], site[] }]; vol: { 'lg|phrase': { v, ms, comp } } worldwide;
 * geo: { 'lg|code|phrase': v }, geoName: { code: name }; bing: { phrase: { v, ms } }; site: [{ q, impr, src }]; sug: { topicIndex: [{ q, lg }] }.
 */
export function buildIdeas(topics, { vol = {}, geo = {}, geoName = {}, bing = {}, site = [], sug = {} } = {}, top = 6) {
  const siteBy = new Map(site.map((x) => [norm(x.q), x]));
  const out = topics.map((t, i) => {
    const q = [], months = [], byLg = { ru: 0, en: 0, tr: 0 }, comps = [];
    const seen = new Set();
    const phrases = ['ru', 'en', 'tr'].flatMap((lg) => (t[lg] || []).map((p) => ({ p, lg, s: 'g' })))
      .concat((sug[i] || []).map((x) => ({ p: x.q, lg: x.lg, s: 'sug' })));
    for (const { p, lg, s } of phrases) {
      const k = `${lg}|${norm(p)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const g = vol[k];
      if (!g || !(g.v > 0)) continue;
      byLg[lg] += g.v;
      months.push(g.ms);
      if (g.comp) comps.push(g.comp);
      q.push({ s: s === 'sug' ? 'sug' : 'g', q: clip(p, 80), v: g.v, lg });
    }
    let bingV = 0;
    for (const p of t.en || []) { const b = bing[norm(p)]; if (b?.v > 0) { bingV += b.v; q.push({ s: 'b', q: clip(p, 80), v: b.v, lg: 'en' }); } }
    let siteV = 0;
    for (const p of t.site || []) { const x = siteBy.get(norm(p)); if (x) { siteV += Number(x.impr || 0); q.push({ s: 'site', q: clip(x.q, 80), v: Number(x.impr || 0), lg: '' }); } }
    const countries = {};
    for (const [k, v] of Object.entries(geo)) {
      const [lg, code, p] = k.split('|');
      if (!(t[lg] || []).some((x) => norm(x) === p)) continue;
      countries[code] = (countries[code] || 0) + Number(v || 0);
    }
    const g = Object.entries(countries).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, v]) => ({ c: geoName[c] || c, v }));
    const total = byLg.ru + byLg.en + byLg.tr + bingV;
    const rank = ['HIGH', 'MEDIUM', 'LOW'];
    const comp = comps.length ? COMP[rank.find((r) => comps.includes(r))] : '';
    return {
      t: clip(t.t, 60), t_en: clip(t.t_en, 60), kind: t.kind === 'faith' ? 'faith' : 'skill', n: Math.min(Math.max(Number(t.n) || 5, 3), 8),
      why: clip(t.why, 160), have: clip(t.have, 60), vol: total, ru: byLg.ru, en: byLg.en + bingV, tr: byLg.tr, bing: bingV, site: siteV,
      trend: trendOf(sumMonths(months)), comp, geo: g, q: q.sort((a, b) => b.v - a.v).slice(0, 10), src: clip(t.src, 120),
    };
  });
  // only topics that people really search (or find us by); the best first
  return out.filter((x) => x.vol > 0 || x.site > 0).sort((a, b) => (b.vol + b.site) - (a.vol + a.site)).slice(0, top);
}

const TOPICS_TOOL = {
  name: 'save_topics',
  description: 'Save the candidate course topics with the search phrases people type.',
  input_schema: {
    type: 'object',
    properties: {
      topics: {
        type: 'array', maxItems: 12,
        items: {
          type: 'object',
          properties: {
            t: { type: 'string', description: 'the course title, Russian, up to 50 characters' },
            t_en: { type: 'string', description: 'the same title in English' },
            kind: { type: 'string', enum: ['faith', 'skill'] },
            n: { type: 'integer', description: 'lessons, 3–8' },
            why: { type: 'string', description: 'one short line, Russian: the advice (lessons, length, which source from the list fits)' },
            src: { type: 'string', description: 'the best source from the owner\'s list of books for this course, or empty' },
            have: { type: 'string', description: 'if we already have a course on it: «есть свой курс» or «есть YouTube-плейлист», else empty' },
            ru: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'Russian search phrases people really type into Google, short, lowercase' },
            en: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'English search phrases, short, lowercase' },
            tr: { type: 'array', items: { type: 'string' }, maxItems: 4, description: 'Turkish phrases, only if asked' },
            site: { type: 'array', items: { type: 'string' }, maxItems: 6, description: 'which of the given queries of our site belong to this topic (copied exactly)' },
          },
          required: ['t', 't_en', 'kind', 'n', 'why', 'ru', 'en'],
        },
      },
    },
    required: ['topics'],
  },
};

async function sb(path, secret) {
  const r = await fetch(`${SB}${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(15000) });
  return r.ok ? r.json() : null;
}
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** What people find our site by: Search Console and Bing queries Рашид saved (free). */
export async function siteQueries(secret) {
  const r = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 3 }).catch(() => null);
  const v = r?.days?.[0]?.v || {};
  const g = (v.gsc?.queries || []).map((x) => ({ q: x.q || x.query || x.keys?.[0], impr: Number(x.impr ?? x.impressions ?? 0), src: 'g' }));
  const b = (v.bing?.queries || []).map((x) => ({ q: x.q, impr: Number(x.impr || 0), src: 'b' }));
  return [...g, ...b].filter((x) => x.q).sort((a, b) => b.impr - a.impr).slice(0, 80);
}

/** A paid call through Treg, counted for Хазин; refused before it starts when the week's limit would be passed. */
function tregCaller(wallet) {
  return async function treg(endpoint, params, max) {
    const tok = process.env.TREG_TOKEN;
    if (!tok) throw new Error('notoken');
    if (wallet.used + max > wallet.limit) { wallet.skipped++; return null; }
    await guardBudget('muallim', 'muallim.ideas');
    const r = await fetch(`https://treg.to/call/${endpoint}`, {
      method: 'POST', headers: { 'X-Treg-Token': tok, 'X-Treg-Route-Max-Cost': String(max), 'Content-Type': 'application/json' },
      body: JSON.stringify(params), signal: AbortSignal.timeout(60000),
    });
    const c = Number(r.headers.get('x-treg-cost-usd') || r.headers.get('x-treg-charged-usd') || 0);
    const usd = Number.isFinite(c) && c > 0 ? c : max / 2;
    wallet.used += usd;
    wallet.calls++;
    await kzSpend('treg', 'muallim', usd);
    if (!r.ok) throw new Error(`${endpoint} ${r.status}`);
    const j = await r.json();
    return j && typeof j === 'object' && 'body' in j && j.status ? j.body : j;
  };
}
const dfsRows = (b) => (b?.tasks?.[0]?.result || []);

/**
 * The whole scan. have: titles of our courses (own and YouTube); books: titles of the owner's sources.
 * Returns { ideas, usd, n (phrases looked up), src: which sources answered, note }.
 */
export async function demandScan({ client, askTool, model, secret, cfg, have = [], books = [], spentWeek = 0 }) {
  const dm = dmOf(cfg);
  const wallet = { limit: Math.max(0, dm.limit - spentWeek), used: 0, calls: 0, skipped: 0 };
  const treg = tregCaller(wallet);
  const src = [];
  const site = dm.site ? await siteQueries(secret).catch(() => []) : [];
  if (site.length) src.push('site');
  const langs = dm.langs;
  const r = await askTool(client, {
    model, task: 'muallim.ideas', max_tokens: 4000, tools: [TOPICS_TOOL],
    system: `You are «Муаллим», the teacher of Living Muslim (a free app for Russian- and English-speaking Muslims: prayer, Quran, habits, courses). You look for short courses (3–8 lessons of 5–7 minutes) that Muslims really search for now. Faith courses are free; life skills (business, halal money, family, health, self-development, languages, study) cost €1 and must be really useful.
Halal only: no music, no riba (except explaining why to avoid it), no dating without a wali, no gambling, no politics, no disputes between madhhabs or sects, no fatwas.
The search phrases must be what people really type into Google: short, natural, lowercase, in the language (${langs.join(', ')}). Mix broad («таджвид для начинающих») and concrete («как читать намаз женщине»). Do not repeat a topic we already have unless people search it a lot (then say it in «have»).`,
    messages: [{ role: 'user', content: `Our courses now: ${JSON.stringify(have.slice(0, 60))}.
Books and sources the owner has: ${JSON.stringify(books.slice(0, 40))}.
${site.length ? `Queries people find our site by in Google and Bing (query, impressions): ${JSON.stringify(site.slice(0, 60).map((x) => [x.q, x.impr]))}.` : 'No data of our site this week.'}
Propose 12 course topics (about half faith, half skills), each with ${langs.map((l) => `${l}`).join(' and ')} search phrases.` }],
  }, 'save_topics');
  const topics = (r.content.find((x) => x.type === 'tool_use' && x.name === 'save_topics')?.input?.topics || []).slice(0, 12)
    .map((t) => ({ ...t, ru: langs.includes('ru') ? (t.ru || []).map(norm).filter(Boolean).slice(0, 5) : [], en: langs.includes('en') ? (t.en || []).map(norm).filter(Boolean).slice(0, 5) : [], tr: langs.includes('tr') ? (t.tr || []).map(norm).filter(Boolean).slice(0, 4) : [] }));
  if (!topics.length) return { ideas: [], usd: 0, n: 0, src, note: 'Claude не дал тем' };

  // Google autocomplete for the first phrase of the first 6 topics in each language
  const sug = {};
  if (dm.sug && process.env.TREG_TOKEN) {
    const jobs = [];
    topics.slice(0, 6).forEach((t, i) => { for (const lg of langs) { const p = t[lg]?.[0]; if (p) jobs.push({ i, lg, p }); } });
    const res = await Promise.all(jobs.map((j) => treg('anyapi.google.keywords.ideas', { query: j.p, hl: j.lg, gl: j.lg === 'ru' ? 'kz' : j.lg === 'tr' ? 'tr' : 'us' }, 0.002).then((b) => ({ j, b })).catch(() => null)));
    for (const x of res.filter(Boolean)) {
      const list = (x.b?.output?.data?.suggestions || []).map((s) => norm(s.value)).filter((s) => s && s !== x.j.p).slice(0, 4);
      (sug[x.j.i] ||= []).push(...list.map((q) => ({ q, lg: x.j.lg })));
    }
    if (Object.keys(sug).length) src.push('sug');
  }

  // Google volume: worldwide per language, then the countries of the rules
  const vol = {}, geo = {}, geoName = {};
  let n = 0;
  if (dm.g && process.env.TREG_TOKEN) {
    const byLg = {};
    topics.forEach((t, i) => { for (const lg of langs) { byLg[lg] ||= new Set(); for (const p of t[lg] || []) byLg[lg].add(p); for (const s of sug[i] || []) if (s.lg === lg) byLg[lg].add(s.q); } });
    const calls = [];
    for (const lg of langs) {
      const kw = [...(byLg[lg] || [])].slice(0, 300);
      if (!kw.length) continue;
      n += kw.length;
      calls.push(treg('dataforseo.google.keywords.volume', [{ language_code: lg, keywords: kw }], 0.1).then((b) => { for (const x of dfsRows(b)) vol[`${lg}|${norm(x.keyword)}`] = { v: Number(x.search_volume || 0), ms: x.monthly_searches || [], comp: x.competition || '' }; }).catch(() => null));
      for (const [code, name] of GEO[dm.geo]?.[lg] || []) {
        geoName[code] = name;
        calls.push(treg('dataforseo.google.keywords.volume', [{ language_code: lg, location_code: code, keywords: kw }], 0.1).then((b) => { for (const x of dfsRows(b)) geo[`${lg}|${code}|${norm(x.keyword)}`] = Number(x.search_volume || 0); }).catch(() => null));
      }
    }
    await Promise.all(calls);
    if (Object.keys(vol).length) src.push('google');
  }

  // Bing: English phrases of the 10 best topics by Google
  const bing = {};
  if (dm.bing && langs.includes('en') && process.env.TREG_TOKEN) {
    const score = (t) => (t.en || []).reduce((s, p) => s + (vol[`en|${p}`]?.v || 0), 0) + (t.ru || []).reduce((s, p) => s + (vol[`ru|${p}`]?.v || 0), 0);
    const best = [...topics].sort((a, b) => score(b) - score(a)).slice(0, 10);
    const kw = [...new Set(best.flatMap((t) => t.en || []))].slice(0, 100);
    if (kw.length) {
      const b = await treg('dataforseo.x.keywords-data-bing-search-volume-live', [{ location_code: 2840, language_code: 'en', keywords: kw }], 0.1).catch(() => null);
      for (const x of dfsRows(b)) bing[norm(x.keyword)] = { v: Number(x.search_volume || 0), ms: x.monthly_searches || [] };
      if (Object.keys(bing).length) src.push('bing');
    }
  }

  const ideas = buildIdeas(topics, { vol, geo, geoName, bing, site, sug });
  const note = wallet.skipped ? `Часть поиска пропущена: лимит $${dm.limit} в неделю` : '';
  return { ideas, usd: +wallet.used.toFixed(3), n: n + site.length, src, note, calls: wallet.calls };
}

/** Titles of all our courses (own and YouTube) for «есть ли у нас уже курс». */
export async function courseTitles() {
  const rows = await sb('/rest/v1/lm_courses?select=title,kind,hidden&limit=300').catch(() => null);
  return (rows || []).filter((x) => !x.hidden).map((x) => `${x.title}${x.kind === 'lm' ? '' : ' (YouTube)'}`);
}
