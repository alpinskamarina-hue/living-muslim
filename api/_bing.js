// Bing Webmaster Tools for Рашид (08.12.2026, Ильгиз: «Дай сейчас этот доступ Рашиду»). Not a Vercel function (the «_»).
// READ ONLY: only Get* methods of the Bing Webmaster JSON API are called, never Add*/Remove*.
// One exception (26.12.2026, Ильгиз: «давай делать» on «what else for Bing»): SubmitUrlBatch, the daily «URL Submission»
// quota (100 a day). Bing knew 1 700 of our addresses but had crawled 3 («Discovered but not crawled»); a submitted
// address is crawled first. It only asks Bing to crawl our own pages; it changes nothing in the site or the account.
// The key is the owner's Bing Webmaster API key in the Vercel env BING_WMT_KEY (Bing → Settings → API access).
// Site in Bing: https://living-muslim.app/ (imported from Search Console on 08.12).
// Bing has no API for «AI Performance» (Copilot citations) yet; Рашид links to that page in Bing instead.
const BASE = 'https://ssl.bing.com/webmaster/api.svc/json/';
export const BING_SITE = 'https://living-muslim.app/';
const READ = new Set(['GetQueryStats', 'GetRankAndTrafficStats', 'GetPageStats', 'GetCrawlStats', 'GetCrawlIssues', 'GetUrlInfo', 'GetUrlSubmissionQuota']);
export const bingOn = () => Boolean(process.env.BING_WMT_KEY);
export const BING_AI_URL = `https://www.bing.com/webmasters/aiperformance?siteUrl=${encodeURIComponent(BING_SITE)}`; // checked 08.12

/** Ask Bing to crawl these addresses now (POST SubmitUrlBatch; at most `quota` of them). Returns how many were sent. */
export async function bingSubmit(urls, fetcher = fetch) {
  const key = process.env.BING_WMT_KEY;
  if (!key || !urls.length) return 0;
  const r = await fetcher(`${BASE}SubmitUrlbatch?apikey=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ siteUrl: BING_SITE, urlList: urls }), signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`bing SubmitUrlBatch ${r.status} ${(await r.text()).slice(0, 160).replace(key, '***')}`);
  return urls.length;
}
/** Addresses Bing still lets us submit today (URL Submission). */
export async function bingQuota(fetcher = fetch) {
  const d = await call('GetUrlSubmissionQuota', {}, fetcher);
  return Number(d?.DailyQuota ?? 0);
}

async function call(method, params = {}, fetcher = fetch) {
  if (!READ.has(method)) throw new Error(`bing: ${method} is not a read method`);
  const key = process.env.BING_WMT_KEY;
  if (!key) throw new Error('bing: no BING_WMT_KEY');
  const qs = new URLSearchParams({ siteUrl: BING_SITE, ...params, apikey: key });
  const r = await fetcher(`${BASE}${method}?${qs}`, { headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(`bing ${method} ${r.status} ${(await r.text()).slice(0, 160).replace(key, '***')}`);
  const j = await r.json();
  return j?.d ?? null;
}

/** «/Date(1733616000000-0800)/» → «2024-12-08». */
export function bingDay(s) {
  const m = String(s || '').match(/\/Date\((-?\d+)/);
  return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : String(s || '').slice(0, 10);
}
const r1 = (n) => Math.round(Number(n || 0) * 10) / 10;
const pathOf = (u) => String(u || '').replace(/^https?:\/\/(www\.)?living-muslim\.app/, '') || '/';

// Bing's crawl issue flags (UrlWithCrawlIssues.Issues).
const ISSUE = [[1, 'Code301'], [2, 'Code302'], [4, 'Code4xx'], [8, 'Code5xx'], [16, 'BlockedByRobotsTxt'], [32, 'ContainsMalware'], [64, 'ImportantUrlBlockedByRobotsTxt'], [128, 'DnsErrors'], [256, 'TimeOutErrors']];
export const issuesOf = (n) => ISSUE.filter(([b]) => (Number(n) & b) === b).map(([, t]) => t);

/** What Bing sees: clicks/impressions by day (7 vs 7), queries, pages, crawl and crawl errors. Each part may fail alone. */
export async function bingNumbers(today, fetcher = fetch) {
  const safe = (p) => p.catch((e) => ({ error: String(e?.message || e).slice(0, 200) }));
  const [traffic, queries, pages, crawl, issues] = await Promise.all([
    safe(call('GetRankAndTrafficStats', {}, fetcher)),
    safe(call('GetQueryStats', {}, fetcher)),
    safe(call('GetPageStats', {}, fetcher)),
    safe(call('GetCrawlStats', {}, fetcher)),
    safe(call('GetCrawlIssues', {}, fetcher)),
  ]);
  const errors = [traffic, queries, pages, crawl, issues].filter((x) => x && x.error).map((x) => x.error);
  const arr = (x) => (Array.isArray(x) ? x : []);
  const days = arr(traffic).map((x) => ({ d: bingDay(x.Date), clicks: Number(x.Clicks || 0), impr: Number(x.Impressions || 0) })).sort((a, b) => (a.d < b.d ? -1 : 1));
  const last = days.length ? days[days.length - 1].d : today;
  const back = (n) => { const d = new Date(`${last}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const sum = (from, to) => days.filter((x) => x.d >= from && x.d <= to).reduce((s, x) => ({ clicks: s.clicks + x.clicks, impr: s.impr + x.impr }), { clicks: 0, impr: 0 });
  // Query and page stats come as weekly rows: keep the newest row per query/page.
  const newest = (rows, key) => {
    const m = new Map();
    for (const x of arr(rows)) { const k = x[key]; const d = bingDay(x.Date); if (!m.has(k) || m.get(k).d < d) m.set(k, { ...x, d }); }
    return [...m.values()];
  };
  const qs = newest(queries, 'Query').map((x) => ({ q: x.Query, clicks: Number(x.Clicks || 0), impr: Number(x.Impressions || 0), pos: r1(x.AvgImpressionPosition) })).sort((a, b) => b.impr - a.impr);
  const pg = newest(pages, 'Query').map((x) => ({ url: pathOf(x.Query), clicks: Number(x.Clicks || 0), impr: Number(x.Impressions || 0) })).sort((a, b) => b.impr - a.impr);
  const cr = arr(crawl).map((x) => ({ d: bingDay(x.Date), crawled: Number(x.CrawledPages || 0), errors: Number(x.CrawlErrors || 0), index: Number(x.InIndex || 0), c4: Number(x.Code4xx || 0), c5: Number(x.Code5xx || 0), robots: Number(x.BlockedByRobotsTxt || 0) })).sort((a, b) => (a.d < b.d ? -1 : 1));
  const lastCrawl = cr[cr.length - 1] || null;
  const iss = arr(issues).slice(0, 30).map((x) => ({ url: pathOf(x.Url), code: Number(x.HttpCode || 0), issues: issuesOf(x.Issues) }));
  return {
    at: new Date().toISOString(), until: last,
    week: sum(back(6), last), prev: sum(back(13), back(7)),
    spark: days.slice(-14),
    queries: qs.slice(0, 60), near: qs.filter((x) => x.pos > 8 && x.pos <= 20 && x.impr >= 3).slice(0, 8),
    pages: pg.slice(0, 30), pages_n: pg.length,
    index: lastCrawl ? lastCrawl.index : null, crawl: lastCrawl, crawl7: cr.slice(-7).reduce((s, x) => s + x.crawled, 0),
    issues: iss, errors,
  };
}

/** One line for the models: short, only numbers. */
export function bingLine(b) {
  if (!b) return 'Bing: ключ ещё не подключён.';
  if (b.errors?.length === 5) return `Bing: не ответил (${b.errors[0]}).`;
  return `Bing (данные до ${b.until}): неделя показов ${b.week.impr}, кликов ${b.week.clicks}; неделя до: показов ${b.prev.impr}, кликов ${b.prev.clicks}. В индексе Bing: ${b.index ?? '—'} страниц, просканировано за 7 дней ${b.crawl7}. Ошибки сканирования: ${JSON.stringify(b.issues.slice(0, 10))}. Почти в топ-10 в Bing: ${JSON.stringify(b.near)}. Главные запросы в Bing: ${JSON.stringify(b.queries.slice(0, 20))}. Страницы с показами в Bing: ${JSON.stringify(b.pages.slice(0, 10))}.`;
}
