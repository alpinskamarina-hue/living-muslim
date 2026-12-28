// Yandex Webmaster for Рашид: allowed calls only, sitemaps retried, recrawl within quota. Run: node tests/unit-yandex.mjs
import assert from 'assert';
process.env.YANDEX_WM_TOKEN = 'tok';
const { yandexRound, yandexLine, YA_KEY_PAGES } = await import('../api/_yandex.js');
const mk = ({ sitemapsRO = false, left = 5, have = [] } = {}) => {
  const log = [];
  const f = async (url, o = {}) => {
    const u = new URL(url); const m = o.method || 'GET'; log.push(`${m} ${u.pathname}`);
    assert.equal(o.headers.Authorization, 'OAuth tok');
    const res = (st, j) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(j) });
    const p = u.pathname.replace('/v4', '');
    if (p === '/user') return res(200, { user_id: 7 });
    assert.ok(p.startsWith('/user/7/hosts/https%3Aliving-muslim.app%3A443') || p.startsWith('/user/7/hosts/https:living-muslim.app:443'), p);
    if (p.endsWith('/summary')) return res(200, { sqi: 0, searchable_pages_count: 3, excluded_pages_count: 1, site_problems: {} });
    if (p.endsWith('/diagnostics')) return res(200, { problems: { NO_SITEMAPS: { severity: 'POSSIBLE_PROBLEM', state: 'PRESENT' }, X: { state: 'ABSENT' } } });
    if (p.endsWith('/user-added-sitemaps') && m === 'GET') return res(200, { sitemaps: have.map((x) => ({ sitemap_url: x })) });
    if (p.endsWith('/user-added-sitemaps') && m === 'POST') return sitemapsRO ? res(503, { error_code: 'READ_ONLY', error_message: 'read only' }) : res(202, { sitemap_id: 'a' });
    if (p.endsWith('/recrawl/quota')) return res(200, { daily_quota: 30, quota_remainder: left });
    if (p.endsWith('/recrawl/queue')) return res(202, { task_id: 't' });
    return res(404, { error_code: 'NO' });
  };
  return { f, log };
};
// Yandex read-only: sitemaps refused, recrawl still goes, quota respected
let { f, log } = mk({ sitemapsRO: true, left: 5 });
let y = await yandexRound({ fresh: ['https://living-muslim.app/new'], fetcher: f });
assert.equal(y.searchable, 3); assert.equal(y.excluded, 1);
assert.deepEqual(y.problems, [{ code: 'NO_SITEMAPS', severity: 'POSSIBLE_PROBLEM' }]);
assert.ok(y.sitemaps.every((s) => s.st === 'не дал'));
assert.equal(y.sent.length, 5); assert.equal(y.sent[0], YA_KEY_PAGES[0]);
assert.ok(log.every((l) => l.startsWith('GET') || /user-added-sitemaps$|recrawl\/queue$/.test(l)), 'only allowed writes');
assert.ok(!log.some((l) => l.startsWith('DELETE')));
// working: sitemap added, one already there; seen pages skipped; fresh included
({ f, log } = mk({ left: 30, have: ['https://living-muslim.app/news-sitemap.xml'] }));
const seen = Object.fromEntries(YA_KEY_PAGES.map((u) => [u, new Date().toISOString()]));
y = await yandexRound({ fresh: ['https://living-muslim.app/new'], seen, fetcher: f });
assert.deepEqual(y.sitemaps.map((s) => s.st), ['добавил', 'есть']);
assert.deepEqual(y.sent, ['https://living-muslim.app/new']);
assert.ok(yandexLine(y).includes('в поиске 3'));
assert.ok(yandexLine(null).includes('не подключён'));
console.log('unit-yandex ok');

// A 504 of Yandex's own API is explained to the models, a clean round is not
{
  const { yandexLine: line } = await import('../api/_yandex.js');
  const base = { at: '2026-12-20T06:35:56Z', errors: [], sitemaps: [{ url: 'https://living-muslim.app/sitemap.xml', st: 'не дал', why: 'yandex 504' }] };
  if (!/не ответил сам API Яндекса/.test(line(base))) throw new Error('504 note is missing');
  if (/не ответил сам API/.test(line({ ...base, sitemaps: [] }))) throw new Error('504 note on a clean round');
  console.log('ok yandex 5xx note');
}
