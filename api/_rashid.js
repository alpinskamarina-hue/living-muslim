// «Рашид · SEO и GEO» (07.12.2026, mockup /mnt/project-files/rashid approved by Ильгиз). Not a Vercel function (the «_»).
// He answers for how people find Living Muslim in Google and in AI search. Every model call is Claude Opus 5.5 (Ильгиз:
// «пускай все будет качественно»); simple checks (is a page in Google, does it answer) are plain code.
//
// The minute cron (api/push-tick.js → rashidCron), Amsterdam time:
//   07:20 daily  — sitemaps: new addresses → IndexNow (Bing, Yandex; ChatGPT searches through Bing).
//   every 10 min, 07:25–21:00 — Search Console URL Inspection for new addresses (8 per round), until Google has them.
//   07:45 daily  — the day: Search Console queries (7 days vs the 7 before), pages with impressions, «почти в топ-10»,
//                  his advice for the day (Opus). A line for Хадиджа's digest when there is something to do.
//   :09 every 15 min — a blog article of the project «Living Muslim SEO Geo» waiting for the owner: review (Opus) with a
//                  score and points for the authors. The owner sends them with «Вернуть с замечаниями Рашида».
//   Monday 07:30 — places in Google for the followed queries (Treg → DataForSEO).
//   Monday 07:50 — the weekly report (Opus, deep): what grew, what fell, steps for the team, new skills to propose.
//   Sunday from 10:00, every 5 min — AI search: the questions our people ask, put to ChatGPT, Perplexity, Google AI
//                  (Treg) and Claude (web search); is living-muslim.app named or cited, who is named instead.
// He never changes the site, the base or an article. Data: supabase/rashid.sql. Owner: api/ask.js op 'rashid'.
import { guardBudget } from './_budget.js';
import { notify } from './_hakim.js';
import { googleToken } from './_ga.js';
import { GSC_SCOPES, googleIndexed, indexNow, parseArticle, rawFile, resubmitSitemap } from './_blog.js';
import { costOf } from './_aicost.js';
import { bingNumbers, bingOn, bingLine, bingSubmit, bingQuota } from './_bing.js';
import { yandexOn, yandexRound, yandexLine } from './_yandex.js';
import { kzSpend } from './_kzspend.js';
import { BASE, BRANDS, DEFAULT_QS, DEFAULT_TRACK, ENGINES, LOC, SEC, ownName, secOf } from '../src/rashidBase.js';
import { taskPrompt, taskOf, teamTaskAdd, teamTasksSave, tasksTrim, canLine } from './_rashid_tasks.js';
import { SVC, svcRpc } from './_svc_owner.js';
import { techWork } from './_task_check.js';
import { PLAIN_RULE } from './_plain.js';
import { linkOn, links } from './_link_task.js';
import { aiRefs, refQuestions } from './_ai_refs.js';
import { ruleChecks, ruleText } from '../src/articleRule.js';
import { bingBatch, openCount, BING_ORDER } from '../src/bingOpen.js';
import { yaBatch, yaCount, YA_ORDER } from '../src/yandexOpen.js';

// Google's coverage states that are a technical breakage of the site (Хаким's area), in English and Russian.
export const TECH_RE = /404|5xx|robots\.txt|noindex|redirect error|ошибка переадресации|server error|ошибка сервера/i;

export const OPUS = 'claude-opus-5-5';
// 08.12.2026 (Ильгиз, разбор команды): daily work on Sonnet 5.5, Opus only for the weekly report and the weekly
// GEO summary. Rashid was more than half of the team's AI spending.
export const SONNET = 'claude-sonnet-5-5';
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const HOST = 'living-muslim.app';
const GSC_SITE = 'sc-domain:living-muslim.app';
const TZ = 'Europe/Amsterdam';
export const LIMIT_USD = 60;      // all of Рашид in a month (AI + Treg), the owner may change it
export const TREG_USD = 15;       // of it, Treg

async function rpc(fn, args, token) {
  if (token === SVC) return svcRpc(fn, args); // «Связи»: the server answers a task as the owner (api/_svc_owner.js)
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
export function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return { day, hh: +p.hour, mm: +p.minute, dow, monday: addDays(day, -dow) };
}
export const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const hours = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 3600000 : Infinity);
const err = (e) => String(e?.message || e).slice(0, 160);

// ---------- money: what he spent this month ----------
let spentAi = 0;
let spentTreg = 0;
const month = () => amsterdam().day.slice(0, 7);
/** Spent this month from st plus what this run spent. */
function spentOf(st) {
  const m = st?.spent?.m === month() ? st.spent : { m: month(), ai: 0, treg: 0 };
  return { m: m.m, ai: Number(m.ai || 0) + spentAi, treg: Number(m.treg || 0) + spentTreg };
}
const limitOf = (cfg) => Math.max(5, Number(cfg?.limit) || LIMIT_USD);
const tregLimitOf = (cfg) => Math.max(1, Number(cfg?.treg) || TREG_USD);

// ---------- Claude Opus 5.5 ----------
/** One answer of Opus. With a schema the answer is JSON by structured outputs (no forced tool use on Opus 5.5). */
export async function opus(client, { system, user, schema, effort = 'medium', max = 12000, tools, model = SONNET, task }) {
  const r = await client.messages.create({
    ...(task ? { task } : {}), model, max_tokens: max, system, messages: [{ role: 'user', content: user }],
    output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
    ...(tools ? { tools } : {}),
  });
  spentAi += costOf(r.model || model, r.usage);
  if (r.stop_reason === 'refusal') throw new Error('refusal');
  const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
  if (!schema) return { text, r };
  try { return { json: JSON.parse(text), r }; } catch { throw new Error(`bad json: ${text.slice(0, 80)}`); }
}

// What he knows and what Ильгиз taught him: in every task.
export function skillsText(cfg) {
  const off = cfg?.base_off || {};
  const base = BASE.filter((g) => !off[g.id]).map((g) => `${g.t}:\n${g.rules.map((r) => `- ${r}`).join('\n')}`).join('\n');
  const own = (Array.isArray(cfg?.rules) ? cfg.rules : []).filter((r) => r && r.on !== false && r.t).map((r) => `- ${r.t}`).join('\n');
  return `${base}${own ? `\n\nRULES FROM ИЛЬГИЗ (always follow them; they are stronger than the base):\n${own}` : ''}`;
}
const VOICE = `You are «Рашид» (Rashid), the SEO and GEO specialist of Living Muslim (living-muslim.app): a free app for Russian- and English-speaking Muslims around the world (habits, prayer times, qibla, Quran with translation and transliteration, azkar, Ramadan, Umrah, halal scanner, zakat, courses, circles, news). The site has a landing, /app, about 25 service pages (/prayer, /qibla, /quran, /azkar, /halal, /zakat, /ramadan, /umrah, /mosques, /new …), 1000+ city pages (/prayer/<city>, /qibla/<city>, /ramadan-2027/<city>), surah pages /quran/<n>, a blog (/blog, /en/blog; articles written by the project «Living Muslim SEO Geo», each approved by the owner) and news (/news, written by Хабар). Domain since end of November 2026: young, Google adds pages slowly.
The owner is Ильгиз. The team: Хаким (tech: the site works; technical SEO fixes go to him and to Claude, who writes the code), Хабар (news), Башир (social media and mentions on other sites), Марьям Катиба (main circle), Хадиджа (the owner's secretary). You never change the site, the base or an article yourself: you find, explain and propose; the owner decides.
Write in Russian, plainly, short sentences, no jargon without a one-line explanation, numbers as digits. Be honest: if data is thin or late (Search Console is 2–3 days behind), say so. Never invent numbers.`;
const system = (cfg) => `${VOICE}\n\nWHAT YOU KNOW:\n${skillsText(cfg)}`;

// ---------- Google ----------
async function gsc(tok, body) {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`gsc ${r.status} ${(await r.text()).slice(0, 160)}`);
  return (await r.json()).rows || [];
}
const r1 = (n) => Math.round(Number(n || 0) * 10) / 10;

/** Search Console for the last 7 days with data, the 7 before, and 14 days by date. */
export async function searchNumbers(tok, today) {
  const end = addDays(today, -2); // Search Console is 2–3 days late
  const w0 = { startDate: addDays(end, -6), endDate: end };
  const w1 = { startDate: addDays(end, -13), endDate: addDays(end, -7) };
  const [byDate, q0, q1, pages, c0] = await Promise.all([
    gsc(tok, { startDate: addDays(end, -27), endDate: end, dimensions: ['date'], rowLimit: 40 }),
    gsc(tok, { ...w0, dimensions: ['query'], rowLimit: 250 }),
    gsc(tok, { ...w1, dimensions: ['query'], rowLimit: 250 }),
    gsc(tok, { startDate: addDays(end, -27), endDate: end, dimensions: ['page'], rowLimit: 5000 }),
    gsc(tok, { ...w0, dimensions: ['country'], rowLimit: 8 }),
  ]);
  const sum = (rows, from, to) => rows.filter((x) => x.keys[0] >= from && x.keys[0] <= to).reduce((s, x) => ({ clicks: s.clicks + x.clicks, impr: s.impr + x.impressions }), { clicks: 0, impr: 0 });
  const t0 = sum(byDate, w0.startDate, w0.endDate);
  const t1 = sum(byDate, w1.startDate, w1.endDate);
  const prev = Object.fromEntries(q1.map((x) => [x.keys[0], x]));
  const queries = q0.map((x) => ({ q: x.keys[0], clicks: x.clicks, impr: x.impressions, pos: r1(x.position), was: prev[x.keys[0]] ? r1(prev[x.keys[0]].position) : null }));
  const near = queries.filter((x) => x.pos > 8 && x.pos <= 20 && x.impr >= 3).sort((a, b) => b.impr - a.impr).slice(0, 8);
  const spark = byDate.slice(-14).map((x) => ({ d: x.keys[0], impr: x.impressions, clicks: x.clicks }));
  const secs = {};
  for (const p of pages) { const s = secOf(p.keys[0]); secs[s] = (secs[s] || 0) + 1; }
  return {
    until: end, week: { ...t0, from: w0.startDate }, prev: t1, spark, pages: pages.length, pages_by: secs,
    queries: queries.sort((a, b) => b.impr - a.impr).slice(0, 60), near,
    countries: c0.map((x) => ({ c: x.keys[0], impr: x.impressions, clicks: x.clicks })),
  };
}

// ---------- the sitemaps ----------
const locs = (xml) => [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
async function sitemapUrls() {
  const get = async (p) => { const r = await fetch(`${SITE}${p}`, { headers: { 'user-agent': 'LivingMuslim-Rashid' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.text(); };
  const [a, b] = await Promise.all([get('/sitemap.xml'), get('/news-sitemap.xml').catch(() => '')]);
  const list = [...new Set([...locs(a), ...locs(b)])].filter((u) => u.startsWith(`${SITE}/`) || u === SITE);
  return list.map((url) => ({ url, sec: secOf(url) }));
}

// ---------- Treg (one token TREG_TOKEN, like Башир) ----------
async function treg(endpoint, params, { max = 0.05, timeout = 70000, prefer = '' } = {}) {
  const tok = process.env.TREG_TOKEN;
  if (!tok) throw new Error('notoken');
  await guardBudget('rashid', 'rashid.day'); // «Доли бюджета»: Treg is in the share too
  const r = await fetch(`https://treg.to/call/${endpoint}`, {
    method: 'POST', headers: { 'X-Treg-Token': tok, 'X-Treg-Route-Max-Cost': String(max), ...(prefer ? { 'X-Treg-Route-Prefer': prefer } : {}), 'Content-Type': 'application/json' },
    body: JSON.stringify(params), signal: AbortSignal.timeout(timeout),
  });
  const c = Number(r.headers.get('x-treg-cost-usd') || r.headers.get('x-treg-charged-usd') || 0);
  spentTreg += Number.isFinite(c) && c > 0 ? c : 0.004;
  await kzSpend('treg', 'rashid', Number.isFinite(c) && c > 0 ? c : 0.004);
  if (!r.ok) throw new Error(`${endpoint} ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`);
  const j = await r.json();
  return j && typeof j === 'object' && 'body' in j && j.status ? j.body : j;
}
const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };

/**
 * DataForSEO now often gives an organic result as a google.com/goto wrapper (domain «google.com»), the real site is
 * then only in the breadcrumb «https://site › path» (Treg's note, 14.12.2026: Рашид saw «google.com» on top and our
 * place empty for every query). Take the destination from the breadcrumb; unknown when there is none.
 */
export function realItem(x) {
  const d = String(x.domain || '').replace(/^www\./, '');
  if (!/^google\.[a-z.]+$/.test(d) && !/google\.[a-z.]+\/goto/.test(String(x.url || ''))) return x;
  const bc = String(x.breadcrumb || '');
  const m = bc.match(/^https?:\/\/([^\s›/]+)(.*)$/);
  if (!m) return { ...x, domain: '', url: '' };
  const path = m[2].split('›').map((p) => p.trim()).filter(Boolean).join('/');
  return { ...x, domain: m[1].replace(/^www\./, ''), url: `https://${m[1]}${path ? `/${path}` : ''}` };
}

/**
 * Google in Russia (28.12.2026). DataForSEO does not serve Russia: it refuses location 2643 («Invalid Field:
 * location_code») inside a 200 answer, so every Russian query had an empty top. cloro does serve it (checked 28.12:
 * «калькулятор закята» gives zakatfund.ru, umma.ru, islamnews.ru…). About $0.003 for three pages (top 30), phone.
 */
const RU_LOC = 2643;
async function googleRu(q, pages = 1) {
  const b = await treg('cloro.google.serp.organic', { query: q, gl: 'RU', hl: 'ru', device: 'mobile', pages }, { max: 0.01, timeout: 60000 });
  const r = b?.result;
  if (!Array.isArray(r?.organicResults) || !r.organicResults.length) throw new Error('Google (Россия): пустой ответ');
  return {
    items: r.organicResults.map((x, i) => ({ pos: x.position || i + 1, url: x.link || '', domain: hostOf(x.link) })),
    asks: (r.peopleAlsoAsk || []).map((x) => x?.question).filter(Boolean),
  };
}

/** Our place for one query in Google (top 30) and who is above. */
async function serpOne(t) {
  if (t.loc === RU_LOC) {
    const items = (await googleRu(t.q, 3)).items;
    const ours = items.find((x) => x.domain.includes(HOST));
    return { q: t.q, lang: t.lang, c: LOC[t.loc], pos: ours ? ours.pos : null, url: ours?.url || null, top: items.slice(0, 3).map((x) => x.domain || '?') };
  }
  const b = await treg('dataforseo.google.serp.organic', [{ keyword: t.q, location_code: t.loc, language_code: t.lang, depth: 30, device: 'mobile' }], { max: 0.01, timeout: 40000 });
  // The provider answers 200 with its own error inside the task: an error must never look like an empty top.
  const task = b?.tasks?.[0];
  if (task?.status_code && task.status_code !== 20000) throw new Error(`Google: ${task.status_code} ${task.status_message || ''}`);
  const items = (b?.tasks?.[0]?.result?.[0]?.items || []).filter((x) => x.type === 'organic').map(realItem);
  const ours = items.find((x) => String(x.domain || '').includes(HOST) || String(x.url || '').includes(HOST));
  return { q: t.q, lang: t.lang, c: LOC[t.loc] || String(t.loc), pos: ours ? ours.rank_group : null, url: ours?.url || null, top: items.slice(0, 3).map((x) => x.domain || '?') };
}

// ---------- AI search (GEO) ----------
/** Every "url" field anywhere in an object (provider answers keep links in different places). */
function urlsDeep(o, out = [], d = 0) {
  if (!o || typeof o !== 'object' || d > 6) return out;
  if (Array.isArray(o)) { for (const x of o) urlsDeep(x, out, d + 1); return out; }
  for (const [k, v] of Object.entries(o)) {
    if (k === 'url' && typeof v === 'string' && /^https?:/.test(v)) out.push(v);
    else if (v && typeof v === 'object') urlsDeep(v, out, d + 1);
  }
  return out;
}
const urlsIn = (s) => [...String(s || '').matchAll(/https?:\/\/[^\s)\]"'<>]+/g)].map((m) => m[0]);
function judge(text, urls) {
  const all = `${text}\n${urls.join('\n')}`;
  const cited = urls.some((u) => u.includes(HOST));
  const named = /living[\s-]*muslim/i.test(text) || cited;
  const brands = BRANDS.filter(([n, re]) => n !== 'Living Muslim' && re.test(all)).map(([n]) => n);
  const hosts = [...new Set(urls.map(hostOf).filter(Boolean))].slice(0, 6);
  return { named, cited, brands, hosts };
}
const ENGINE = {
  async chatgpt(q, ru) {
    // treg routed answer: { output: { answer, markdown, sources }, raw, _treg }
    // 14.12.2026: on 07.12 all 30 answers came back empty. Read every place the text can be in, try the other
    // provider once when it is still empty, and say so instead of counting an empty answer as «not named».
    const one = async (prefer) => {
      const b = await treg('treg.ai-search.chatgpt.scrape', { q, country: ru ? 'NL' : 'US' }, { max: 0.02, ...(prefer ? { prefer } : {}) });
      const o = b?.body && typeof b.body === 'object' && !b.output ? b.body : b;
      const r = o?.output || o?.raw?.result || o?.result || o;
      const md = r?.markdown || o?.raw?.result?.markdown || '';
      const text = r?.answer || r?.text || o?.raw?.result?.text || md || '';
      const urls = [...(r?.sources || []).map((x) => x?.url).filter(Boolean), ...urlsIn(md), ...urlsDeep(o?.raw)];
      return { text, urls };
    };
    let a = await one();
    if (!String(a.text).trim()) a = await one('dataforseo');
    if (!String(a.text).trim()) throw new Error('ChatGPT: пустой ответ');
    return a;
  },
  async perplexity(q) {
    const b = await treg('perplexity.web.answer.fast', { preset: 'fast', input: q, max_steps: 1, max_output_tokens: 512 }, { max: 0.03, timeout: 40000 });
    const out = (b?.output || []).flatMap((o) => o.content || []);
    const text = out.map((c) => c.text || '').join('\n');
    // links can sit in annotations, citations, search_results or in separate search output items
    // the sources sit in the search item of output (type search_results → results[].url), not in the text (14.12.2026)
    const found = (b?.output || []).flatMap((o) => (o.type === 'search_results' ? (o.results || []).map((x) => x.url) : [])).filter(Boolean);
    const urls = [...out.flatMap((c) => (c.annotations || []).map((a) => a.url).filter(Boolean)), ...(b?.citations || []), ...(b?.search_results || []).map((x) => x.url), ...found, ...urlsIn(text), ...urlsDeep(b?.output)];
    if (!text.trim()) throw new Error('Perplexity: пустой ответ');
    return { text, urls, cut: b?.status === 'incomplete' };
  },
  async google(q, ru) {
    const b = await treg('cloro.google.serp.ai_mode', { prompt: q, gl: ru ? 'NL' : 'US', hl: ru ? 'ru' : 'en', include: { markdown: true } }, { max: 0.02 });
    const r = b?.result || b;
    const urls = [...(r?.sources || []).map((x) => x.url), ...urlsIn(r?.markdown)];
    return { text: r?.text || r?.markdown || '', urls };
  },
  async claude(q, ru, client) {
    const r = await client.messages.create({
      task: 'rashid.engine', model: OPUS, max_tokens: 3000, output_config: { effort: 'low' },
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }],
      messages: [{ role: 'user', content: `${q}\n\n${ru ? 'Ответь кратко, как обычному человеку, найди ответ в интернете.' : 'Answer briefly, as to an ordinary person, using a web search.'}` }],
    });
    spentAi += costOf(OPUS, r.usage);
    const urls = [];
    let text = '';
    for (const c of r.content || []) {
      if (c.type === 'web_search_tool_result' && Array.isArray(c.content)) for (const x of c.content) if (x.url) urls.push(x.url);
      if (c.type === 'text') { text += c.text; for (const ci of c.citations || []) if (ci.url) urls.push(ci.url); }
    }
    return { text, urls };
  },
};
/** «Полный ответ» (30.12.2026, «Стратегия» 6.2): the whole answer of every engine with its links. It is kept in its own row
 * rashid_kv 'said:<day of the round>:<n>', not in 'geo:…': that row is loaded with every screen of Штаб, and 40 questions
 * with full texts would add half a megabyte to it. Read by one tap: supabase/rashid-said.sql. */
export const saidRow = (a) => ({ text: String(a.text || '').trim().slice(0, 12000), urls: [...new Set((a.urls || []).filter((u) => /^https?:\/\//.test(u)))].slice(0, 15).map((u) => u.slice(0, 500)), ...(a.cut ? { cut: true } : {}) });
/** One question to all four engines. */
async function askEngines(q, client, cfg) {
  const ru = /[а-яё]/i.test(q);
  const on = Object.keys(ENGINES).filter((e) => !(cfg?.engines_off || {})[e] && (e !== 'claude' || client) && (e === 'claude' || process.env.TREG_TOKEN));
  const full = {};
  const res = await Promise.all(on.map(async (e) => {
    try {
      const a = await ENGINE[e](q, ru, client);
      if (String(a.text || '').trim()) full[e] = saidRow(a);
      return [e, { ...judge(a.text, a.urls), said: clip(a.text, 400) }];
    } catch (x) { return [e, { error: err(x) }]; }
  }));
  return { r: { q, ru, at: new Date().toISOString(), by: Object.fromEntries(res) }, full };
}

// ---------- the blog: review before it goes out ----------
const REVIEW = {
  type: 'object', additionalProperties: false, required: ['score', 'checks', 'fixes', 'summary'],
  properties: {
    score: { type: 'integer', description: '0–100: how ready the article is for Google and AI search' },
    checks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['st', 't'], properties: { st: { type: 'string', enum: ['ok', 'warn', 'bad'] }, t: { type: 'string' } } } },
    fixes: { type: 'array', items: { type: 'string' }, description: 'Concrete points for the authors, in Russian, imperative, each one action' },
    summary: { type: 'string', description: 'One sentence for Ильгиз' },
  },
};
/** Facts the code can see in the file (the model gets them too). */
export function factsOf(fm, body, lang) {
  const title = String(fm.title || '');
  const descr = String(fm.description || fm.descr || '');
  const links = [...String(body).matchAll(/\]\((\/[^)\s]*|https:\/\/living-muslim\.app[^)\s]*)\)/g)].map((m) => m[1].replace('https://living-muslim.app', ''));
  const heads = [...String(body).matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].trim());
  const faq = heads.some((h) => /вопрос|faq|questions/i.test(h)) || Array.isArray(fm.faq);
  // the field answer: is shown on top as «Коротко» / «In short» by scripts/blog.mjs (08.12: it was flagged as missing)
  const short = Boolean(String(fm.answer || '').trim()) || /^(\*\*)?(коротко|кратко|in short|tl;?dr|short answer)/im.test(String(body).slice(0, 1200));
  const words = String(body).split(/\s+/).filter(Boolean).length;
  return { lang, title, title_len: title.length, descr_len: descr.length, words, links: [...new Set(links)].slice(0, 20), h2: heads.slice(0, 14), faq, short, pair: Boolean(fm.pair || fm.translation), date: fm.date || null };
}
async function reviewArticle(client, cfg, a) {
  const p = parseArticle(await rawFile(a.path));
  if (!p) throw new Error('parse');
  const f = factsOf(p.fm, p.body, a.lang);
  // «Мнение автора» (17.12.2026): is the owner's voice already there (supabase/author-voice.sql)
  const qs = await rpc('lm_bq_cron', { p_secret: process.env.PUSH_SECRET }).catch(() => null);
  const vq = (qs || []).find((x) => (p.fm.question && x.id === String(p.fm.question)) || (a.lang === 'en' ? x.slug_en === a.slug : x.slug === a.slug));
  f.question = vq ? vq.q : ''; f.author_voice = vq?.vst === 'ok';
  // «Одно требование ко всем статьям» (28.12.2026): these lines the code checks itself, they always stand first
  const rule = ruleChecks(p.fm, { voice: f.author_voice, live: Boolean(a.live_at) }).map((c) => ({ st: c.ok ? 'ok' : 'warn', t: c.t }));
  const { json } = await opus(client, {
    task: 'rashid.article', system: system(cfg), effort: 'high', max: 16000, schema: REVIEW,
    user: `Проверь статью блога до выхода. Она ждёт «Утвердить» Ильгиза; твои замечания он может отправить авторам (проект «Living Muslim SEO Geo»).
Оцени: заголовок и описание (длина, главный запрос), структура (H2 как вопросы), блок «Коротко» в начале, вопросы-ответы в конце, внутренние ссылки на сервисы и города (что именно подходит этой статье: /prayer, /qibla, /quran, /azkar, /halal, /zakat, /ramadan, /umrah, /mosques, /new, /prayer/<город> …), пара на другом языке, источники хадисов и аятов (сборник и номер, сура и аят), факты с цифрами, честность, всё ли понятно новичку. Ничего не выдумывай про статью.
С 17.12 статьи пишутся под реальные вопросы людей. Проверь отдельными строками: (1) заголовок звучит как вопрос, который человек задал бы Google или ChatGPT; первые два предложения «Коротко» прямо отвечают на него; (2) в статье есть мысль, пример или угол, которого нет в обычных статьях первой десятки Google на эту тему (не пересказ того же, что везде).
ОДНО ТРЕБОВАНИЕ КО ВСЕМ СТАТЬЯМ:
${ruleText()}
Это код уже проверил и покажет сам, в checks не повторяй: ${JSON.stringify(rule)}. Если там warn про «Коротко», источники или дату, напиши в fixes, что именно исправить. «Мнение автора» делает Ильгиз, не авторы: в fixes его не пиши. Хадис, аят или цифра в тексте без источника: строка bad и пункт в fixes.
checks: 4–7 строк (ok/warn/bad), коротко. fixes: только то, что стоит исправить, по одному действию, понятно авторам. score: честно.

Что видит код: ${JSON.stringify(f)}

СТАТЬЯ (${a.lang}, ${a.path}):
---
${JSON.stringify(p.fm)}
---
${String(p.body).slice(0, 40000)}`,
  });
  return {
    sha: a.sha, lang: a.lang, slug: a.slug, title: clip(a.title || p.fm.title, 160), at: new Date().toISOString(), facts: f,
    score: Math.max(0, Math.min(100, Number(json.score) || 0)),
    checks: [...rule, ...(json.checks || []).slice(0, 8).map((c) => ({ st: ['ok', 'warn', 'bad'].includes(c.st) ? c.st : 'warn', t: clip(c.t, 200) }))],
    fixes: (json.fixes || []).slice(0, 8).map((x) => clip(x, 300)).filter(Boolean),
    summary: clip(json.summary, 300),
  };
}

// ---------- the day, the week, the AI-search summary ----------
const ADVICE = {
  type: 'object', additionalProperties: false, required: ['summary', 'advice'],
  properties: {
    summary: { type: 'string', description: '1–2 sentences for Ильгиз: the day in search' },
    advice: {
      type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['t', 'why', 'to', 'url'],
        properties: { t: { type: 'string' }, why: { type: 'string' }, to: { type: 'string', enum: ['hakim', 'blog', 'khabar', 'bashir', 'owner'] }, url: { type: 'string', description: 'the page it is about, or empty' } },
      },
    },
  },
};
const WEEK = {
  type: 'object', additionalProperties: false, required: ['head', 'best', 'worst', 'steps', 'props', 'task_check'],
  properties: {
    head: { type: 'string', description: 'The week in one or two sentences, with the main numbers' },
    best: { type: 'string' }, worst: { type: 'string' },
    steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['to', 't', 'why'], properties: { to: { type: 'string', enum: ['hakim', 'blog', 'khabar', 'bashir', 'owner'] }, t: { type: 'string' }, why: { type: 'string' } } } },
    props: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t', 'why', 'q'], properties: { q: { type: 'string', description: 'The same as a short question to Ильгиз in plain Russian, up to 70 characters' }, t: { type: 'string', description: 'A new lasting rule (skill) for Рашид, «всегда …» / «не …»' }, why: { type: 'string' } } } },
    task_check: { type: 'array', description: 'For each open task given: is it done, judging by the data (new pages in Google, articles, numbers)', items: { type: 'object', additionalProperties: false, required: ['id', 'done', 'res'], properties: { id: { type: 'string' }, done: { type: 'boolean' }, res: { type: 'string', description: 'One short line in Russian: what it gave, or what is still missing' } } } },
  },
};
const GEOSUM = {
  type: 'object', additionalProperties: false, required: ['summary', 'actions'],
  properties: {
    summary: { type: 'string' },
    actions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['to', 't'], properties: { to: { type: 'string', enum: ['hakim', 'blog', 'khabar', 'bashir', 'owner'] }, t: { type: 'string' } } } },
  },
};

async function daySummary(client, cfg, oidc, a, data) {
  const tok = await googleToken(oidc, GSC_SCOPES);
  const [g, bing] = await Promise.all([searchNumbers(tok, a.day), bingOn() ? bingNumbers(a.day).catch(() => null) : null]);
  const view = await rpc('lm_rashid_recent', { p_secret: process.env.PUSH_SECRET, p_days: 2 }).catch(() => null);
  const fresh = (view?.urls?.fresh || []).filter((u) => hours(u.first_seen) < 24 * 30);
  const day = (u) => hours(u.first_seen) < 30;
  const bySec = {};
  for (const u of fresh.filter(day)) { const s = (bySec[u.sec] ||= { n: 0, yes: 0, no: 0, sent: 0 }); s.n++; if (u.google === 'yes') s.yes++; if (u.google === 'no') s.no++; if (u.sent) s.sent++; }
  const stuck = fresh.filter((u) => u.google === 'no' && hours(u.first_seen) > 72).slice(0, 12).map((u) => ({ url: u.url.replace(SITE, ''), note: u.note }));
  let ai = { summary: '', advice: [] };
  if (client) {
    const { json } = await opus(client, {
      task: 'rashid.day', system: system(cfg), effort: 'medium', max: 10000, schema: ADVICE,
      user: `Утренний разбор поиска за ${a.day}. Данные Search Console отстают на 2–3 дня (последний день с данными ${g.until}).
Новые адреса за сутки по разделам: ${JSON.stringify(bySec)}.
Новые адреса, которых Google не взял за 3+ дня (с тем, что пишет Google): ${JSON.stringify(stuck)}.
Неделя ${g.week.from}…${g.until}: показов ${g.week.impr}, кликов ${g.week.clicks}; неделя до: показов ${g.prev.impr}, кликов ${g.prev.clicks}. Страниц с показами за 28 дней: ${g.pages}.
Почти в топ-10 (места 9–20): ${JSON.stringify(g.near)}.
Главные запросы (q, клики, показы, место, место неделю назад): ${JSON.stringify(g.queries.slice(0, 30))}.
${bingLine(bing)} (Через Bing ищут ChatGPT и Copilot, поэтому Bing важен для ИИ-поиска.)
${yandexOn() ? yandexLine(data.st?.yandex || null) : ''}
Напиши summary (1–2 предложения) и до 4 советов на сегодня: только то, что реально сдвинет поиск. Кому: hakim (техника, текст на странице сервиса, ссылки), blog (тема или правка для проекта SEO Geo), khabar (новости), bashir (упоминания на других сайтах), owner (решает сам). ${PLAIN_RULE} Если сказать нечего, советов нет.`,
    });
    ai = { summary: clip(json.summary, 400), advice: (json.advice || []).slice(0, 4).map((x) => ({ t: clip(x.t, 1500), why: clip(x.why, 800), to: x.to, url: clip(x.url, 200) })) };
  }
  const v = { at: new Date().toISOString(), gsc: g, bing, fresh: bySec, stuck, known: data.known, ...ai };
  await rpc('lm_rashid_save', { p_secret: process.env.PUSH_SECRET, p_kv: [{ k: `day:${a.day}`, v }], p_st: { day: a.day } });
  if (ai.summary && (ai.advice.length || stuck.length)) {
    await notify(process.env.PUSH_SECRET, 'Рашид', `${ai.summary}${ai.advice.length ? ` Советов на сегодня: ${ai.advice.length}.` : ''}`, { agent: 'rashid', kind: 'info', url: '/app/?go=rashid' }).catch(() => 0);
  }
  return `day ${g.week.impr}/${g.week.clicks}`;
}

async function weekReport(client, cfg, oidc, a) {
  const secret = process.env.PUSH_SECRET;
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 8 });
  const tok = oidc ? await googleToken(oidc, GSC_SCOPES).catch(() => null) : null;
  const g = tok ? await searchNumbers(tok, a.day).catch(() => null) : (view?.days?.[0]?.v?.gsc || null);
  const geo = view?.geo?.[0]?.v || null;
  const geoPrev = view?.geo?.[1]?.v || null;
  const serp = view?.serp?.[0]?.v || null;
  const revs = Object.values(view?.reviews || {}).filter((x) => hours(x.at) < 24 * 8).map((x) => ({ title: x.title, score: x.score, fixes: x.fixes?.length || 0 }));
  const by = view?.urls?.by || {};
  const numbers = {
    impr: g?.week?.impr ?? null, clicks: g?.week?.clicks ?? null, impr_prev: g?.prev?.impr ?? null, clicks_prev: g?.prev?.clicks ?? null, pages: g?.pages ?? null,
    new_urls: Object.values(by).reduce((s, x) => s + Number(x.n || 0), 0), new_in_google: Object.values(by).reduce((s, x) => s + Number(x.yes || 0), 0),
    geo: geo ? { named: geo.named, total: geo.total } : null, geo_prev: geoPrev ? { named: geoPrev.named, total: geoPrev.total } : null,
  };
  const open = (view?.tasks?.list || []).filter((x) => x.st === 'ok' || x.st === 'took').slice(0, 20);
  const { json } = await opus(client, {
    task: 'rashid.week', system: system(cfg), effort: 'high', max: 20000, schema: WEEK, model: OPUS,
    user: `Недельный отчёт для Ильгиза (его прочитает Хадиджа в утренней сводке). Неделя до ${a.day}.
Цифры (посчитаны кодом, используй только их): ${JSON.stringify(numbers)}.
Search Console: запросы ${JSON.stringify(g?.queries?.slice(0, 40) || [])}; почти в топ-10 ${JSON.stringify(g?.near || [])}; страны ${JSON.stringify(g?.countries || [])}; страниц с показами по разделам ${JSON.stringify(g?.pages_by || {})}.
Новые адреса за 30 дней по разделам (n, в Google, не взял): ${JSON.stringify(by)}.
${bingLine(view?.days?.[0]?.v?.bing || null)}
${yandexOn() ? yandexLine((await rpc('lm_rashid_data', { p_secret: secret }).catch(() => null))?.st?.yandex || null) : ''}
Места в Google по запросам, которые мы отслеживаем (Treg): ${JSON.stringify(serp?.rows || [])}.
ИИ-поиск: ${geo ? JSON.stringify({ named: geo.named, total: geo.total, by: geo.by_engine, summary: geo.summary }) : 'ещё не проверяли'}.
Статьи, которые я проверил: ${JSON.stringify(revs)}.
Советы прошлых дней: ${JSON.stringify((view?.days || []).slice(0, 7).map((d) => d.v?.advice || []).flat().slice(0, 12).map((x) => x.t))}.
Задачи команде, которые уже отправлены и ещё не сделаны (id, кому, что, статус, дней прошло): ${JSON.stringify(open.map((x) => ({ id: x.id, to: x.to, t: x.t, st: x.st === 'took' ? 'взял' : 'ждёт', days: Math.floor(hours(x.sent || x.at) / 24) })))}.
Статьи, которые недавно вышли: ${JSON.stringify(revs.map((x) => x.title))}.
task_check: по каждой отправленной задаче выше — сделана ли она, судя по данным, и что это дало (или чего не хватает); не придумывай: если данных нет, done=false и res «пока не видно». head: неделя в 1–2 предложениях с главными цифрами. best и worst: по одной строке. steps: 3 (максимум 5) шага на неделю, каждый кому (hakim, blog, khabar, bashir, owner), что сделать и зачем; не повторяй задачи, которые уже есть. ${PLAIN_RULE} props: 0–2 новых навыка для тебя самого (правило «всегда/не…»), только если неделя чему-то научила; Ильгиз включит их сам, поэтому q: тот же навык коротким вопросом ему, до 70 знаков, простыми словами («Не сравнивать недели, если данных мало?»), а why без технических слов.`,
  });
  const iso = new Date().toISOString();
  // «Связи» (08.12): a step for Хабар (a topic people search and we have no news about) goes to him at once, if the
  // owner keeps the switch «Рашид → Хабар» on; the rest waits for his «Подтвердить» as before.
  const toKhabar = linkOn(await links(secret).catch(() => ({})), 'rashid_khabar');
  const steps = (json.steps || []).slice(0, 5).map((x, i) => (x.to === 'khabar' && toKhabar
    ? { id: `w${a.monday}-${i}`, to: x.to, t: clip(x.t, 1500), why: clip(x.why, 800), st: 'ok', at: iso, sent: iso, from: 'rashid:auto' }
    : { id: `w${a.monday}-${i}`, to: x.to === 'owner' && techWork(x.t) ? 'hakim' : x.to, t: clip(x.t, 1500), why: clip(x.why, 800), st: 'new', at: iso, from: `week:${a.monday}` }));
  // His check of the tasks sent before: done ones by the data, a reminder once for those waiting over 7 days.
  const chk = Object.fromEntries((json.task_check || []).filter((x) => open.some((y) => y.id === x.id)).map((x) => [x.id, x]));
  let remind = 0;
  const old = (view?.tasks?.list || []).map((x) => {
    const c = chk[x.id];
    if (c?.done) return { ...x, st: 'done', done: iso, by: 'Рашид увидел результат', res: clip(c.res, 300) };
    if (c) x = { ...x, res: clip(c.res, 300) };
    if ((x.st === 'ok' || x.st === 'took') && !x.rem && hours(x.sent || x.at) > 24 * 7) { remind++; return { ...x, rem: iso }; }
    return x;
  });
  const lastWeek = old.filter((x) => x.st !== 'new' && x.st !== 'no' && hours(x.sent || x.at) < 24 * 8);
  const sum = { done: lastWeek.filter((x) => x.st === 'done').length, ok: lastWeek.filter((x) => x.st === 'done' && (x.proof?.st === 'ok' || x.pr?.st === 'live' || /Google видит|проверено/.test(x.by || x.res || ''))).length, total: lastWeek.length, lines: lastWeek.slice(0, 10).map((x) => ({ to: x.to, t: clip(x.t, 140), st: x.st, res: x.res || '' })) };
  const v = { at: iso, numbers, head: clip(json.head, 500), best: clip(json.best, 300), worst: clip(json.worst, 300), steps, tasks: sum };
  const tasks = { list: tasksTrim([...steps, ...old]) };
  const props = [...(Array.isArray(cfg.props) ? cfg.props : []), ...(json.props || []).slice(0, 2).map((x, i) => ({ id: `p${a.monday}-${i}`, t: clip(x.t, 300), why: clip(x.why, 300), q: clip(x.q, 90), at: new Date().toISOString() }))].slice(-6);
  await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: `week:${a.monday}`, v }], p_st: { week: a.monday }, p_cfg: { props } });
  await teamTasksSave(secret, view?.tasks?.list || [], tasks.list, 'Рашид · неделя');
  await notify(secret, 'Рашид', `Неделя в поиске: ${v.head}${sum.total ? ` Задачи прошлой недели: сделано ${sum.done} из ${sum.total}.` : ''}${remind ? ` Ждут больше недели: ${remind}.` : ''}${steps.length ? ` Новых задач: ${steps.length}, ждут твоего «Отправить».` : ''}`, { agent: 'rashid', kind: 'ask', url: '/app/?go=rashid&tab=rep' }).catch(() => 0);
  return `week ${steps.length} steps`;
}

/** A round stopped by the day's budget: goes on when the budget has a new day (UTC), from 10:00 in Amsterdam. */
export const geoWaits = (g, budDay, hh) => Boolean(g?.stop && (g.stop === budDay || hh < 10));

async function geoFinish(client, cfg, g) {
  const res = g.res || [];
  const engines = Object.keys(ENGINES);
  const by_engine = Object.fromEntries(engines.map((e) => [e, { named: res.filter((r) => r.by?.[e]?.named).length, cited: res.filter((r) => r.by?.[e]?.cited).length, asked: res.filter((r) => r.by?.[e] && !r.by[e].error && String(r.by[e].said || '').trim()).length }]));
  const named = res.filter((r) => engines.some((e) => r.by?.[e]?.named)).length;
  const brands = {};
  for (const r of res) for (const e of engines) for (const b of r.by?.[e]?.brands || []) brands[b] = (brands[b] || 0) + 1;
  const top = Object.entries(brands).sort((x, y) => y[1] - x[1]).slice(0, 8);
  let ai = { summary: '', actions: [] };
  if (client) {
    const { json } = await opus(client, {
      task: 'rashid.geo', system: system(cfg), effort: 'high', max: 12000, schema: GEOSUM, model: OPUS,
      user: `Итог недельной проверки ИИ-поиска. Вопросов ${res.length}, нас назвали хотя бы один раз в ${named}.
По движкам: ${JSON.stringify(by_engine)}. Кого называют вместо нас (сколько раз): ${JSON.stringify(top)}.
Ответы (вопрос → по каждому движку: назвали ли нас, процитировали ли сайт, кого назвали, какие сайты в источниках): ${JSON.stringify(res.map((r) => ({ q: r.q, ...(r.ref ? { ref: r.ref.p } : {}), by: Object.fromEntries(Object.entries(r.by || {}).map(([k, x]) => [k, x.error ? 'ошибка' : { named: x.named, cited: x.cited, brands: x.brands, hosts: x.hosts }])) })))}.
${g.refs ? `Настоящие переходы из ИИ-помощников за 7 дней по Google Analytics (${g.refs.from}…${g.refs.to}): всего ${g.refs.total}, по источникам ${JSON.stringify(g.refs.by)}, по страницам входа ${JSON.stringify(g.refs.pages.slice(0, 30))}. Вопросы с пометкой ref в ответах построены из этих страниц. Сверь: где ИИ реально присылает людей, а наша проверка нас не находит (люди спрашивают другими словами или из другой страны), и наоборот. Поле noindex у страницы: 'google' = закрыта только для Google и Яндекса, а для Bing (и значит ChatGPT) открыта по плану с 26.12, по 40 городов в день, это нормально и не проблема; 'all' = закрыта для всех, откроется для Bing позже по тому же плану. НЕ предлагай открывать или закрывать страницы (правило Ильгиза).
` : ''}summary: 2–3 предложения, честно${g.refs ? ', одним предложением про реальные переходы из ИИ' : ''}. actions: 3–5 действий, чтобы нас чаще называли и цитировали (кому: hakim, blog, khabar, bashir, owner). ${PLAIN_RULE}`,
    });
    ai = { summary: clip(json.summary, 600), actions: (json.actions || []).slice(0, 5).map((x) => ({ to: x.to, t: clip(x.t, 1500) })) };
  }
  return { at: new Date().toISOString(), total: res.length, named, by_engine, brands: top, res, ...(g.refs ? { refs: g.refs } : {}), ...ai };
}

// ---------- the cron ----------
/** Minute cron from api/push-tick.js. Every step is cheap to skip; force = one step by the owner's button. */
// ---------- «Вопросы недели»: the questions people really ask, for new articles (17.12.2026) ----------
// Sources: Google «People also ask» for the main topics (Treg → DataForSEO, about $0.08 a week), Search Console and
// Bing queries that are questions, the AI-search questions where we are not named. What the assistants Юсуф/Марьям
// are asked is NOT kept anywhere (people's privacy), so it is not a source. Saved into blog_voice (supabase/author-voice.sql).
const PAA_SEEDS = ['намаз', 'никах', 'умра', 'халяль', 'арабский язык', 'рамадан', 'коран', 'закят'];
const Q_RE = /^(как|что|можно|почему|зачем|когда|сколько|где|кто|какой|какая|какие|нужно|ли|how|what|can|why|when|where|is|do|does|should)\b|\?$/i;
const QUESTIONS_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['list'],
  properties: {
    list: {
      type: 'array', description: '10 to 15 questions, best first',
      items: {
        type: 'object', additionalProperties: false, required: ['q', 'q_en', 'tag', 'src', 'gap', 'why', 'hints', 'n', 'pick'],
        properties: {
          q: { type: 'string', description: 'The question in Russian, the way a Muslim would type or ask it, ends with «?»' },
          q_en: { type: 'string', description: 'The same question in English' },
          tag: { type: 'string', description: 'One of: Намаз, Коран, Рамадан, Никах, Умра, Халяль, Закят, Арабский, Семья, Работа, Новый мусульманин, Другое' },
          src: { type: 'array', items: { type: 'string', enum: ['paa', 'gsc', 'bing', 'geo'] }, description: 'Where it came from (only sources given in the data)' },
          gap: { type: 'boolean', description: 'true if the data shows no good answer on the web or we are not named in AI search' },
          why: { type: 'string', description: 'One short line in Russian: why this question' },
          hints: { type: 'array', items: { type: 'string' }, description: 'Exactly 3 short prompts in Russian, to the owner as «ты»: what of his own life or view he can tell (a case, a mistake people make, advice to a brother)' },
          n: { type: 'integer', description: 'Impressions a month if the data has them, else 0' },
          pick: { type: 'boolean', description: 'true for the 4 best to write this week' },
        },
      },
    },
  },
};
async function weekQuestions(secret, client, cfg, a, tregOver) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 2 }).catch(() => null);
  const dayV = view?.days?.[0]?.v || {};
  const gsc = (dayV.gsc?.queries || []).filter((x) => Q_RE.test(String(x.q).trim())).slice(0, 25).map((x) => ({ q: x.q, impr: x.impr, pos: x.pos }));
  const bing = (dayV.bing?.queries || []).filter((x) => Q_RE.test(String(x.q || '').trim())).slice(0, 15).map((x) => ({ q: x.q, impr: x.impr }));
  const geo = (view?.geo?.[0]?.v?.res || []).filter((r) => !Object.values(r.by || {}).some((e) => e?.named)).map((r) => r.q).slice(0, 20);
  const paa = [];
  if (!tregOver && process.env.TREG_TOKEN) {
    for (const kw of PAA_SEEDS) {
      try {
        for (const x of (await googleRu(kw)).asks) paa.push({ topic: kw, q: String(x).slice(0, 200) });
      } catch (e) { console.log(`[rashid] paa ${kw}: ${err(e)}`); }
    }
  }
  const blog = await rpc('lm_blog_cron', { p_secret: secret }).catch(() => null);
  const have = await rpc('lm_bq_cron', { p_secret: secret }).catch(() => null);
  if (have === null) return 'questions: author-voice.sql not run';
  const titles = (blog?.list || []).filter((x) => x.lang === 'ru').map((x) => x.title).slice(0, 80);
  const asked = (have || []).map((x) => x.q).slice(0, 120);
  if (!paa.length && !gsc.length && !bing.length && !geo.length) return 'questions: no data';
  const { json } = await opus(client, {
    task: 'rashid.questions', model: SONNET, effort: 'medium', max: 8000, schema: QUESTIONS_SCHEMA,
    system: `${system(cfg)}\n\nThis week you choose the questions for new blog articles of Living Muslim. An article answers ONE real question of Muslims (Russian-speaking first, also English). The owner Ильгиз adds his own experience to each by voice, so prefer questions where a personal view helps (practice, family, work, living as a Muslim in Europe, new Muslims, Umrah, nikah), and questions an app section can help with. Never a question that needs a fatwa on a disputed matter. Do not repeat an existing article or a question already chosen before. Use only questions found in the data (you may word them more naturally, but keep their meaning).`,
    user: `DATA (JSON): ${JSON.stringify({ paa, search_console: gsc, bing, ai_search_not_named: geo, existing_articles: titles, chosen_before: asked })}`,
  });
  const list = (json?.list || []).slice(0, 15).map((x) => ({
    id: `q-${a.day.replace(/-/g, '').slice(2)}-${Math.random().toString(36).slice(2, 7)}`, q: clip(x.q, 300), q_en: clip(x.q_en, 300), tag: clip(x.tag, 40),
    src: (x.src || []).filter((v) => ['paa', 'gsc', 'bing', 'geo'].includes(v)).slice(0, 4), gap: Boolean(x.gap), why: clip(x.why, 300),
    hints: (x.hints || []).map((h) => clip(h, 160)).filter(Boolean).slice(0, 3), n: Math.max(0, Number(x.n) || 0), pick: Boolean(x.pick),
  }));
  const k = await rpc('lm_bq_add', { p_secret: secret, p_list: list, p_week: a.monday });
  if (k) await notify(secret, 'Рашид', `Вопросы недели готовы: ${k}. Отметил 4 лучших, посмотри и отдай авторам.`, { agent: 'rashid', kind: 'ask', url: '/app/?go=rashid&tab=vq' }).catch(() => 0);
  return `questions +${k} (paa ${paa.length}, gsc ${gsc.length}, bing ${bing.length}, geo ${geo.length})`;
}

export async function rashidCron(secret, client, oidc, { force = '' } = {}) {
  spentAi = 0; spentTreg = 0;
  const data = await rpc('lm_rashid_data', { p_secret: secret });
  if (!data) return 'no secret or no sql';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  if (cfg.off && !force) return 'paused';
  const st = data.st || {};
  const a = amsterdam();
  const out = [];
  const stPatch = {};
  const money = spentOf(st);
  const over = money.ai + money.treg >= limitOf(cfg);
  const tregOver = money.treg >= tregLimitOf(cfg);
  const ai = over ? null : client;
  const is = (k, when) => force === k || (!force && when);
  const day = !force && a.hh >= 7 && a.hh < 21;

  // 1) sitemaps → new addresses → IndexNow (daily 07:20; at once on the first run)
  if (is('sitemap', (a.hh === 7 && a.mm === 20) || (!data.known && a.mm % 10 === 0))) {
    try {
      const list = await sitemapUrls();
      const add = await rpc('lm_rashid_urls_add', { p_secret: secret, p_urls: list });
      const fresh = add?.fresh || [];
      if (fresh.length) {
        const ok = await indexNow(fresh.slice(0, 500).map((x) => x.url));
        if (ok) await rpc('lm_rashid_urls_mark', { p_secret: secret, p_marks: fresh.slice(0, 500).map((x) => ({ url: x.url, sent: true })) });
        if (oidc && (!st.sitemap_sent || hours(st.sitemap_sent) > 20)) {
          const tok = oidc ? await googleToken(oidc, GSC_SCOPES).catch(() => null) : null;
          if (tok && await resubmitSitemap(tok)) stPatch.sitemap_sent = new Date().toISOString();
        }
      }
      stPatch.sitemap = { at: new Date().toISOString(), n: list.length, fresh: fresh.length, seed: Boolean(add?.seed) };
      out.push(`sitemap ${list.length}${add?.seed ? ' seed' : ` +${fresh.length}`}`);
    } catch (e) { stPatch.sitemap_err = err(e); out.push(`sitemap error: ${err(e)}`); }
  }

  // 1b) 26.12.2026 (src/bingOpen.js): the generated cities that open for Bing today → IndexNow (Bing), once a day at 07:22
  if (is('sitemap', a.hh === 7 && a.mm === 22) && st.bing_open !== a.day) {
    const batch = bingBatch(a.day);
    if (batch.length) {
      const urls = batch.flatMap((c) => ['prayer', 'qibla', 'ramadan-2027'].flatMap((k) => [`${SITE}/${k}/${c}`, `${SITE}/en/${k}/${c}`]));
      const ok = await indexNow(urls).catch(() => false);
      stPatch.bing_open = a.day;
      stPatch.bing_cities = { day: a.day, open: openCount(a.day), of: BING_ORDER.length, sent: ok ? urls.length : 0 };
      out.push(`bing cities ${openCount(a.day)}/${BING_ORDER.length}, indexnow ${ok ? urls.length : 'fail'}`);
    }
  }

  // 1c) 26.12.2026: Bing «URL Submission», once a day at 07:24 — the most useful addresses Bing has not been asked about yet:
  // home and the blog first, then the services, the cities open for Bing (src/bingOpen.js), the main cities, the rest.
  if (bingOn() && is('sitemap', a.hh === 7 && a.mm === 24) && st.bing_sub_day !== a.day) {
    try {
      const quota = Math.min(100, await bingQuota());
      const done = new Set(st.bing_sub || []);
      const site = (await sitemapUrls()).map((x) => x.url);
      const open = BING_ORDER.slice(0, openCount(a.day)).flatMap((c) => ['prayer', 'qibla', 'ramadan-2027'].flatMap((k) => [`${SITE}/${k}/${c}`, `${SITE}/en/${k}/${c}`]));
      const rank = (u) => (u === SITE || u === `${SITE}/` || u === `${SITE}/en/` ? 0 : { blog: 1, pages: 2, cities: 4, quran: 5, news: 6 }[secOf(u)] ?? 7);
      const list = [...new Set([...site.filter((u) => rank(u) <= 2), ...open, ...site.filter((u) => rank(u) > 2)])].filter((u) => !done.has(u))
        .sort((x, y) => (rank(x) <= 2 ? rank(x) : 3) - (rank(y) <= 2 ? rank(y) : 3)).slice(0, quota);
      const n = await bingSubmit(list);
      stPatch.bing_sub = [...done, ...list].slice(-3000);
      stPatch.bing_sub_day = a.day;
      out.push(`bing submit ${n} (quota ${quota})`);
    } catch (e) { stPatch.bing_sub_err = err(e); stPatch.bing_sub_day = a.day; out.push(`bing submit error: ${err(e)}`); }
  }

  // 2) Search Console: is each new address in Google? (8 per round, every 10 minutes in the daytime)
  if (oidc && is('inspect', day && a.mm % 10 === 5 && !(a.hh === 7 && a.mm < 25))) {
    const due = (data.due || []).filter((u) => !u.checked || hours(u.checked) > 20).slice(0, force ? 12 : 8);
    // Tasks given to Рашид about a page (from Хаким or the owner): check it in Google and close the task when it is in.
    try {
      const list = (await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }))?.tasks?.list || [];
      const before = JSON.parse(JSON.stringify(list));
      const mine = list.filter((x) => x.to === 'rashid' && x.url && (x.st === 'ok' || x.st === 'took') && (!x.chk || hours(x.chk) > 6)).slice(0, 3);
      if (mine.length) {
        const tok = await googleToken(oidc, GSC_SCOPES);
        const iso = new Date().toISOString();
        for (const x of mine) {
          const g = await googleIndexed(tok, x.url).catch((e) => ({ err: err(e) }));
          if (g.err) continue;
          Object.assign(x, { chk: iso, took: x.took || iso }, g.yes ? { st: 'done', done: iso, by: 'Рашид', res: 'Google видит страницу' } : { st: 'took', res: `Пока не в Google: ${g.note || 'нет данных'}` });
          if (!g.yes) await indexNow([x.url]).catch(() => false);
        }
        await teamTasksSave(secret, before, list, 'Рашид');
        out.push(`my tasks ${mine.length} (${mine.filter((x) => x.st === 'done').length} done)`);
      }
    } catch (e) { out.push(`my tasks error: ${err(e)}`); }
    if (due.length) {
      try {
        const tok = await googleToken(oidc, GSC_SCOPES);
        const marks = [];
        for (const u of due) {
          try { const g = await googleIndexed(tok, u.url); marks.push({ url: u.url, google: g.yes ? 'yes' : 'no', note: g.note }); }
          catch (e) { marks.push({ url: u.url, google: 'err', note: err(e) }); if (/429|quota/i.test(String(e?.message))) break; }
        }
        await rpc('lm_rashid_urls_mark', { p_secret: secret, p_marks: marks });
        out.push(`inspect ${marks.length} (${marks.filter((m) => m.google === 'yes').length} yes)`);
        // Own area (07.12.2026): a technical breakage goes to Хаким by itself (once per open task and address).
        for (const m of marks.filter((x) => x.google === 'no' && TECH_RE.test(x.note || '')).slice(0, 3)) {
          const path = m.url.replace(SITE, '') || '/';
          if (await teamTaskAdd(secret, { to: 'hakim', url: m.url, from: 'rashid:auto', t: `Google не может взять страницу ${path}: «${m.note}». Посмотри, что с ней (ответ сервера, robots.txt, noindex, переадресация), и почини.`, why: 'Рашид увидел это в Search Console при проверке индексации.' }).catch(() => false)) out.push(`task hakim ${path}`);
        }
      } catch (e) { out.push(`inspect error: ${err(e)}`); }
    }
  }

  // 2b) Yandex Webmaster (07:35 daily): summary, problems, add the sitemaps until Yandex lets us, recrawl key + new pages
  if (yandexOn() && is('yandex', a.hh === 7 && a.mm === 35 && st.yandex?.at?.slice(0, 10) !== new Date().toISOString().slice(0, 10))) {
    try {
      const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
      const fresh = (view?.urls?.fresh || []).filter((u) => hours(u.first_seen) < 30).map((u) => u.url);
      const seen = Object.fromEntries(Object.entries(st.ya_seen || {}).filter(([, t]) => hours(t) < 24 * 14));
      // 31.12.2026 (src/yandexOpen.js): the cities that opened for Yandex today and in the two days before (if a round was missed)
      const cities = [0, 1, 2].flatMap((n) => yaBatch(new Date(Date.parse(`${a.day}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10)))
        .flatMap((c) => ['prayer', 'qibla', 'ramadan-2027'].map((k) => `${SITE}/${k}/${c}`)).filter((u) => !seen[u]);
      const y = await yandexRound({ fresh: [...cities, ...fresh], seen, max: 20 + cities.length });
      y.cities = { open: yaCount(a.day), of: YA_ORDER.length };
      for (const u of y.sent) seen[u] = y.at;
      stPatch.yandex = y; stPatch.ya_seen = seen;
      out.push(`yandex ${y.searchable ?? '?'} in search, sent ${y.sent.length}${y.errors.length ? `, ${y.errors.length} skipped` : ''}`);
    } catch (e) { stPatch.yandex_err = err(e); out.push(`yandex error: ${err(e)}`); }
  }

  // 3) the day (07:45)
  if (oidc && is('day', a.hh === 7 && a.mm === 45 && st.day !== a.day)) {
    try { out.push(await daySummary(ai, cfg, oidc, a, data)); } catch (e) { stPatch.day_err = err(e); out.push(`day error: ${err(e)}`); }
  }

  // 4) blog articles waiting for the owner: review (one per round, at :09 :24 :39 :54)
  if (ai && is('rev', a.mm % 15 === 9 && a.hh >= 7 && a.hh < 23)) {
    try {
      const have = await rpc('lm_blog_cron', { p_secret: secret });
      const list = (have?.list || []).filter((x) => (x.status === 'pending' || x.status === 'fix' || (x.status === 'approved' && !x.live_at)) && x.path && x.sha);
      const next = list.find((x) => (data.reviews || {})[`rev:${x.lang}:${x.slug}`] !== x.sha);
      if (next) {
        const v = await reviewArticle(ai, cfg, next);
        await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: `rev:${next.lang}:${next.slug}`, v }], p_st: {} });
        out.push(`rev ${next.lang}/${next.slug} ${v.score}`);
      }
    } catch (e) { out.push(`rev error: ${err(e)}`); }
  }

  // 5) places in Google (Monday 07:30)
  if (!tregOver && is('serp', a.dow === 0 && a.hh === 7 && a.mm === 30) && process.env.TREG_TOKEN) {
    const track = (Array.isArray(cfg.track) && cfg.track.length ? cfg.track : DEFAULT_TRACK).slice(0, 20);
    const rows = await Promise.all(track.map((t) => serpOne(t).catch((e) => ({ q: t.q, lang: t.lang, c: LOC[t.loc] || '', pos: null, error: err(e) }))));
    const prev = (await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null))?.serp?.[0]?.v?.rows || [];
    for (const r of rows) { const p = prev.find((x) => x.q === r.q && x.c === r.c); r.was = p ? p.pos : null; }
    await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: `serp:${a.day}`, v: { at: new Date().toISOString(), rows } }], p_st: { serp: a.day } });
    out.push(`serp ${rows.length}`);
  }

  // 6) the weekly report (Monday 07:50)
  if (ai && is('week', a.dow === 0 && a.hh === 7 && a.mm === 50 && st.week !== a.monday)) {
    try { out.push(await weekReport(ai, cfg, oidc, a)); } catch (e) { stPatch.week_err = err(e); out.push(`week error: ${err(e)}`); }
  }

  // 6b) «Вопросы недели» (17.12.2026, mockup /mnt/project-files/author-voice): Monday 08:10, after the weekly report
  if (ai && is('questions', a.dow === 0 && a.hh === 8 && a.mm === 10 && st.qweek !== a.monday)) {
    try { out.push(await weekQuestions(secret, ai, cfg, a, tregOver)); stPatch.qweek = a.monday; } catch (e) { stPatch.q_err = err(e); out.push(`questions error: ${err(e)}`); }
  }

  // 7) AI search: Sunday from 10:00 a new round; one question every 5 minutes until the list is done
  const base = (Array.isArray(cfg.qs) && cfg.qs.length ? cfg.qs : DEFAULT_QS).filter((q) => !ownName(q)).slice(0, 40);
  let g = st.geo && st.geo.on ? st.geo : null;
  // 26.12.2026: a round that ended with questions lost to the day's budget runs again the next day (redo).
  const redo = Boolean(st.geo?.redo && String(st.geo.done || '').slice(0, 10) !== a.day && a.hh >= 10 && a.hh < 18);
  if (!g && (force === 'geo' || (!force && ((a.dow === 6 && a.hh >= 10 && a.hh < 18 && st.geo_week !== a.monday) || redo)))) {
    g = { on: true, week: a.monday, i: 0, res: [], at: new Date().toISOString() };
    // 26.12.2026: real visits from AI assistants in Google Analytics for the last 7 days, and their pages as extra
    // questions of this round (the topics people really asked ChatGPT about). See api/_ai_refs.js.
    if (oidc) {
      try {
        g.refs = await aiRefs(oidc, addDays(a.day, -7), addDays(a.day, -1));
        const blog = await rpc('lm_blog_cron', { p_secret: secret }).catch(() => null);
        const title = (lang, slug) => (blog?.list || []).find((x) => x.lang === lang && x.slug === slug)?.title || '';
        g.extra = refQuestions(g.refs.pages, base, 8, title);
        out.push(`ai refs ${g.refs.total}, +${g.extra.length} questions`);
      } catch (e) { g.refs_err = err(e); out.push(`ai refs error: ${err(e)}`); }
    }
    // 27.12.2026: a manual run (Штаб, 26.12 Saturday) marked the week as done, and Sunday's round never started.
    // Only the Sunday round marks the week now; a manual run is an extra one.
    if (force !== 'geo') stPatch.geo_week = a.monday;
    // 21.12.2026: the round was only saved on a minute with mm % 5 === 2. Started on any other minute, it was lost
    // while geo_week was already marked, so the weekly check never ran after 07.12. Save it the moment it starts.
    stPatch.geo = g;
  }
  const qs = [...base, ...(g?.extra || []).map((x) => x.q)];
  // 26.12.2026: on 26.12 the day's budget ran out mid-round and 24 of 39 questions were saved as «ошибка» at all 4 engines.
  // Now a question every engine refused for the budget is not saved: the round waits for the next day (g.stop).
  // 28.12.2026: the budget's day is UTC (kz-budget.sql), but the pause was kept by the Amsterdam day. At 00:02 in
  // Amsterdam yesterday's budget still counted, so the round was paused again for the whole new day and never went on.
  // Now the pause holds the budget's own day, and a paused round goes on from 10:00, after the morning work is paid.
  const budDay = new Date().toISOString().slice(0, 10);
  if (g) delete g.pause; // the old field
  const waits = geoWaits(g, budDay, a.hh);
  if (g && !over && !(waits && force !== 'geo') && (force === 'geo' || (!force && a.mm % 5 === 2))) {
    if (g.i < qs.length && !tregOver) {
      const ref = (g.extra || []).find((x) => x.q === qs[g.i]);
      const { r, full } = await askEngines(qs[g.i], ai, cfg);
      const by = Object.values(r.by || {});
      if (by.length && by.every((x) => /^budget/.test(String(x?.error || '')))) {
        g.stop = budDay;
        out.push(`geo paused at ${g.i}/${qs.length}: day budget`);
      } else {
        const k = `said:${String(g.at || a.day).slice(0, 10)}:${g.i}`;
        const kept = Object.keys(full).length > 0 && await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k, v: { q: r.q, at: r.at, by: full } }], p_st: {} }).catch((e) => { out.push(`said error: ${err(e)}`); return false; });
        g.res = [...(g.res || []), { ...r, ...(kept ? { full: k } : {}), ...(ref ? { ref: { p: ref.p, src: ref.src } } : {}) }];
        g.i += 1;
        out.push(`geo ${g.i}/${qs.length}`);
      }
    }
    if (g.i >= qs.length || tregOver) {
      try {
        const v = await geoFinish(ai, cfg, g);
        await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: `geo:${a.day}`, v }], p_st: {} });
        const refLine = v.refs ? ` Переходов из ИИ за неделю (Google Analytics): ${v.refs.total}${v.refs.total ? ` (${Object.entries(v.refs.by).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}.` : '';
        await notify(secret, 'Рашид', `ИИ-поиск: нас называют в ${v.named} из ${v.total} вопросов.${refLine} ${v.summary}`.slice(0, 500), { agent: 'rashid', kind: 'info', url: '/app/?go=rashid&tab=geo' }).catch(() => 0);
        const lost = (g.res || []).filter((r) => { const b = Object.values(r.by || {}); return b.length && b.every((x) => /^budget/.test(String(x?.error || ''))); }).length;
        g = { on: false, week: g.week, done: new Date().toISOString(), ...(lost ? { redo: true } : {}) };
        out.push('geo done');
      } catch (e) { out.push(`geo finish error: ${err(e)}`); }
    }
    stPatch.geo = g;
  }

  // money: what this run spent; at the limit Хадиджа tells the owner once a month
  if (spentAi || spentTreg) {
    const m = spentOf(st);
    stPatch.spent = { m: m.m, ai: Number(m.ai.toFixed(4)), treg: Number(m.treg.toFixed(4)) };
    if (m.ai + m.treg >= limitOf(cfg) && st.limit_told !== m.m) {
      stPatch.limit_told = m.m;
      await notify(secret, 'Рашид', `Рашид дошёл до лимита $${limitOf(cfg)} в этом месяце и остановил проверки ИИ. Поднять лимит можно в его настройках.`, { agent: 'rashid', kind: 'spend', url: '/app/?go=rashid' }).catch(() => 0);
    }
  }
  if (Object.keys(stPatch).length) await rpc('lm_rashid_save', { p_secret: secret, p_kv: [], p_st: { ...stPatch, last: new Date().toISOString() } }).catch(() => null);
  return out.join('; ') || 'ok';
}

// ---------- the owner: chat and buttons (api/ask.js op 'rashid') ----------
const RULE_RE = /(всегда|никогда|каждый раз|не\s+(пиши|бери|ставь|делай|предлагай)|запомни|впредь|отныне|always|never|remember)/i;

export async function rashidOwner(res, b, token, client, secret, oidc) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  spentAi = 0; spentTreg = 0;
  try {
    if (b.act === 'run') {
      const what = ['sitemap', 'inspect', 'yandex', 'day', 'rev', 'serp', 'week', 'geo', 'questions'].includes(b.what) ? b.what : '';
      if (!what) return res.status(400).json({ error: 'what' });
      return res.status(200).json({ r: await rashidCron(secret, client, oidc, { force: what }) });
    }
    if (b.act === 'chat') {
      const q = clip(b.q, 1500);
      if (!q) return res.status(400).json({ error: 'q' });
      const view = await rpc('lm_rashid_state', { p_days: 3 }, token);
      const cfg = view?.cfg || {};
      const ctx = {
        day: view?.days?.[0]?.v ? { day: view.days[0].k, summary: view.days[0].v.summary, week: view.days[0].v.gsc?.week, prev: view.days[0].v.gsc?.prev, near: view.days[0].v.gsc?.near, queries: view.days[0].v.gsc?.queries?.slice(0, 25), advice: view.days[0].v.advice, stuck: view.days[0].v.stuck } : null,
        week: view?.weeks?.[0]?.v ? { head: view.weeks[0].v.head, best: view.weeks[0].v.best, worst: view.weeks[0].v.worst } : null,
        geo: view?.geo?.[0]?.v ? { named: view.geo[0].v.named, total: view.geo[0].v.total, summary: view.geo[0].v.summary, brands: view.geo[0].v.brands, ai_visits_ga: view.geo[0].v.refs || null } : null,
        yandex: view?.st?.yandex ? (({ at, searchable, excluded, sqi, problems, sitemaps, sent, quota, errors }) => ({ at, searchable, excluded, sqi, problems, sitemaps, sent: sent?.length || 0, quota, errors }))(view.st.yandex) : null,
        bing: view?.days?.[0]?.v?.bing ? (({ until, week, prev, index, crawl7, near, issues, queries, pages }) => ({ until, week, prev, index, crawl7, near, issues: issues.slice(0, 10), queries: queries.slice(0, 25), pages: pages.slice(0, 10) }))(view.days[0].v.bing) : null,
        serp: view?.serp?.[0]?.v?.rows || null,
        urls: view?.urls?.by || null,
        reviews: Object.values(view?.reviews || {}).slice(0, 6).map((x) => ({ title: x.title, score: x.score, summary: x.summary })),
      };
      const hist = (Array.isArray(b.hist) ? b.hist : []).slice(-8).map((m) => ({ role: m.me ? 'user' : 'assistant', content: clip(m.t, 1500) })).filter((m) => m.content);
      const msgs = [...hist, { role: 'user', content: q }];
      while (msgs.length && msgs[0].role !== 'user') msgs.shift();
      const r = await client.messages.create({
        task: 'rashid.chat', model: SONNET, max_tokens: 8000, output_config: { effort: 'medium' },
        system: `${system(cfg)}\n\nYou talk with Ильгиз in «Штаб». Answer his question from the data below; if the data has no answer, say what you would check and when. 2–6 short paragraphs or a short list, no tables.
${b.task ? '' : canLine('rashid')}
If his message is a lasting instruction for your work (always/never/from now on) that you can follow with what you really can do, answer, and put on the very last line: «ПРАВИЛО: <the rule in one short sentence, in Russian>». If it needs a new ability, no such line: say it must be built. Otherwise no such line.
${b.task ? `${b.task.rules}\n<live_checks>${JSON.stringify(b.task.facts || {}).slice(0, 12000)}</live_checks>` : taskPrompt('rashid')}
DATA (JSON): ${JSON.stringify(ctx)}`,
        messages: msgs,
      });
      spentAi += costOf(SONNET, r.usage);
      let say = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
      const tk = taskOf(say); say = tk.text;
      let rule = '';
      const m = say.match(/\n?ПРАВИЛО:\s*(.+)\s*$/);
      if (m) { rule = clip(m[1], 300); say = say.slice(0, m.index).trim(); }
      else if (RULE_RE.test(q) && q.length < 300) rule = '';
      await addSpent(secret);
      return res.status(200).json({ say: say || 'Не получилось ответить, попробуй ещё раз.', rule, task: tk.task });
    }
  } catch (e) {
    console.error('rashid owner', e?.message);
    await addSpent(secret);
    return res.status(502).json({ error: 'server', detail: err(e) });
  }
  return res.status(400).json({ error: 'act' });
}
async function addSpent(secret) {
  if (!secret || !(spentAi || spentTreg)) return;
  const data = await rpc('lm_rashid_data', { p_secret: secret }).catch(() => null);
  const m = spentOf(data?.st || {});
  await rpc('lm_rashid_save', { p_secret: secret, p_kv: [], p_st: { spent: { m: m.m, ai: Number(m.ai.toFixed(4)), treg: Number(m.treg.toFixed(4)) } } }).catch(() => null);
  spentAi = 0; spentTreg = 0;
}

/** A line for the team chat and Хаким: what Рашид sees now (no model). */
export { SEC };
