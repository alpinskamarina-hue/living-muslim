// Yandex Webmaster for Рашид (08.12.2026, Ильгиз: «дай это Рашиду, Рашид же за это отвечает»). Not a Vercel function.
// API v4 (https://api.webmaster.yandex.net/v4), header «Authorization: OAuth <token>», token in env YANDEX_WM_TOKEN
// (Ильгиз's own app on oauth.yandex.ru, scopes webmaster:hostinfo + webmaster:verify; lives 6 months).
// Рашид may: read the summary and the diagnostics, add the two sitemaps, send pages to recrawl within the daily quota.
// He never deletes a site, a sitemap or anything else (only GET and these two POSTs are allowed below).
const API = 'https://api.webmaster.yandex.net/v4';
export const YA_HOST = 'https:living-muslim.app:443';
export const YA_SITEMAPS = ['https://living-muslim.app/sitemap.xml', 'https://living-muslim.app/news-sitemap.xml'];
// The pages that matter most, sent to recrawl first (then the new addresses of the day).
// 14.12 Ильгиз: Яндекс — для русскоязычных (Россия, СНГ), английские страницы (/en/...) туда не отправлять.
export const isRuUrl = (u) => { try { const p = new URL(u).pathname; return p !== '/en' && !p.startsWith('/en/'); } catch { return false; } };
export const YA_KEY_PAGES = ['/', '/services', '/prayer', '/qibla', '/quran', '/halal', '/zakat', '/azkar', '/ramadan', '/nikah', '/blog/']
  .map((p) => `https://living-muslim.app${p}`);
export const yandexOn = () => Boolean(process.env.YANDEX_WM_TOKEN);
const POST_OK = [/\/user-added-sitemaps$/, /\/recrawl\/queue$/];

async function call(path, { method = 'GET', body, fetcher = fetch } = {}) {
  if (method !== 'GET' && !POST_OK.some((re) => re.test(path))) throw new Error(`yandex: ${method} ${path} not allowed`);
  const tok = process.env.YANDEX_WM_TOKEN;
  if (!tok) throw new Error('yandex: no YANDEX_WM_TOKEN');
  const r = await fetcher(`${API}${path}`, {
    method, headers: { Authorization: `OAuth ${tok}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  let j = null; try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text.slice(0, 160) }; }
  if (!r.ok) {
    const e = new Error(`yandex ${r.status} ${j?.error_code || ''} ${(j?.error_message || j?.raw || '').slice(0, 140)}`.trim());
    e.status = r.status; e.code = j?.error_code || '';
    throw e;
  }
  return j;
}

const msg = (e) => String(e?.message || e).slice(0, 200).replace(process.env.YANDEX_WM_TOKEN || '\u0000', '***');

/**
 * The daily round: summary + problems, add the sitemaps if missing (Yandex had them read-only in Dec 2026, so retry
 * each day), recrawl the key pages once and then the new addresses (Russian only, no /en/), within today's quota (max 20 a day from us).
 * `seen` = what was recrawled before ({url: iso}), so a page is not sent again within 14 days.
 */
export async function yandexRound({ fresh = [], seen = {}, fetcher = fetch, max = 20 } = {}) {
  const out = { at: new Date().toISOString(), errors: [] };
  const uid = (await call('/user', { fetcher })).user_id;
  const base = `/user/${uid}/hosts/${encodeURIComponent(YA_HOST)}`;
  try {
    const s = await call(`${base}/summary`, { fetcher });
    out.searchable = Number(s.searchable_pages_count ?? 0); out.excluded = Number(s.excluded_pages_count ?? 0);
    out.sqi = s.sqi ?? null; out.problems_n = s.site_problems || {};
  } catch (e) { out.errors.push(`summary: ${msg(e)}`); }
  try {
    const d = await call(`${base}/diagnostics`, { fetcher });
    out.problems = Object.entries(d?.problems || {}).filter(([, p]) => p?.state === 'PRESENT').map(([code, p]) => ({ code, severity: p.severity || '' })).slice(0, 20);
  } catch (e) { out.errors.push(`diagnostics: ${msg(e)}`); }
  // sitemaps
  out.sitemaps = [];
  try {
    const have = new Set(((await call(`${base}/user-added-sitemaps`, { fetcher }))?.sitemaps || []).map((x) => x.sitemap_url));
    for (const u of YA_SITEMAPS) {
      if (have.has(u)) { out.sitemaps.push({ url: u, st: 'есть' }); continue; }
      try { await call(`${base}/user-added-sitemaps`, { method: 'POST', body: { url: u }, fetcher }); out.sitemaps.push({ url: u, st: 'добавил' }); }
      catch (e) { out.sitemaps.push({ url: u, st: 'не дал', why: msg(e) }); }
    }
  } catch (e) { out.errors.push(`sitemaps: ${msg(e)}`); }
  // recrawl
  out.sent = [];
  try {
    const q = await call(`${base}/recrawl/quota`, { fetcher });
    out.quota = { daily: Number(q.daily_quota ?? 0), left: Number(q.quota_remainder ?? 0) };
    const recent = (u) => seen[u] && Date.now() - Date.parse(seen[u]) < 14 * 86400000;
    const list = [...new Set([...YA_KEY_PAGES, ...fresh])].filter((u) => isRuUrl(u) && !recent(u)).slice(0, Math.min(max, out.quota.left));
    for (const u of list) {
      try { await call(`${base}/recrawl/queue`, { method: 'POST', body: { url: u }, fetcher }); out.sent.push(u); }
      catch (e) { out.errors.push(`recrawl ${u}: ${msg(e)}`); if (e.code === 'QUOTA_EXCEEDED') break; }
    }
  } catch (e) { out.errors.push(`recrawl: ${msg(e)}`); }
  return out;
}

// HOST_NOT_LOADED on summary/sitemaps = Yandex's own outage (Dec 2026: «Сводка» frozen, «Файлы Sitemap» read-only for
// every site). The site itself is added right, recrawl works. 14.12 Рашид misread it and asked Ильгиз to re-create
// the site, so the models get this spelled out and never turn it into a task.
const YA_NOTE = ' ВАЖНО: ошибка 404 HOST_NOT_LOADED у «summary» и «sitemaps» = сбой на стороне Яндекса (у них «Сводка» не обновляется и «Файлы Sitemap» только для чтения у всех сайтов). Сайт заведён правильно: «https:living-muslim.app:443» — это обычный формат адреса в API Яндекса, переобход работает. Пересоздавать сайт, удалять его или менять адрес НЕЛЬЗЯ (потеряется подтверждение и история). Задачу Ильгизу из-за этой ошибки не ставить, просто ждать: Рашид сам добавит карты, когда Яндекс откроет инструмент.';

const YA_DOWN = ' ВАЖНО: «yandex 5xx» (например 504) = не ответил сам API Яндекса, а не наш сайт и не наши карты. Карты сайта Хаким проверяет отдельно. Задач из-за этого не ставить, завтра Рашид спросит снова.';

/** One line for the models. */
export function yandexLine(y) {
  if (!y) return 'Яндекс: токен ещё не подключён.';
  const outage = (y.errors || []).some((e) => /HOST_NOT_LOADED/.test(e)) || (y.sitemaps || []).some((s) => /HOST_NOT_LOADED/.test(s.why || ''));
  // «yandex 5xx» is the answer of Yandex's own API, not of our sitemaps (21.12 Рашид took a 504 for our site failing YandexBot).
  const down = [...(y.errors || []), ...(y.sitemaps || []).map((s) => s.why || '')].some((e) => /yandex 5\d\d/.test(e));
  const cities = y.cities ? ` Города для Яндекса открываем постепенно, по 10 в день, только русские страницы: открыто ${y.cities.open} из ${y.cities.of}; остальные закрыты noindex намеренно, это не ошибка, порядок и темп не менять.` : '';
  return `Яндекс (${y.at.slice(0, 10)}): в поиске ${y.searchable ?? '—'} страниц, исключено ${y.excluded ?? '—'}, ИКС ${y.sqi ?? '—'}.${cities} Проблемы: ${JSON.stringify(y.problems || [])}. Карты сайта: ${JSON.stringify((y.sitemaps || []).map((s) => `${s.url.replace('https://living-muslim.app', '')} ${s.st}`))}. На переобход отправлено сегодня: ${y.sent?.length || 0}${y.quota ? ` (лимит ${y.quota.daily}/день)` : ''}.${y.errors?.length ? ` Ошибки: ${y.errors.slice(0, 3).join('; ')}` : ''}${outage ? YA_NOTE : ''}${down ? YA_DOWN : ''}`;
}
