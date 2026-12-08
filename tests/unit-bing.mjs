// Bing Webmaster for Рашид: read-only calls, parsing, line for the model. Run: node tests/unit-bing.mjs
import assert from 'assert';
process.env.BING_WMT_KEY = 'testkey';
const { bingNumbers, bingDay, issuesOf, bingLine } = await import('../api/_bing.js');
const D = (s) => `/Date(${Date.parse(`${s}T08:00:00Z`)}-0800)/`;
const seen = [];
const data = {
  GetRankAndTrafficStats: Array.from({ length: 14 }, (_, i) => ({ Date: D(`2026-12-${String(i + 1).padStart(2, '0')}`), Clicks: i < 7 ? 1 : 2, Impressions: i < 7 ? 10 : 20 })),
  GetQueryStats: [
    { Query: 'время намаза амстердам', Date: D('2026-11-30'), Clicks: 0, Impressions: 3, AvgImpressionPosition: 30 },
    { Query: 'время намаза амстердам', Date: D('2026-12-07'), Clicks: 2, Impressions: 9, AvgImpressionPosition: 12.34 },
    { Query: 'qibla', Date: D('2026-12-07'), Clicks: 1, Impressions: 4, AvgImpressionPosition: 3 },
  ],
  GetPageStats: [{ Query: 'https://living-muslim.app/prayer', Date: D('2026-12-07'), Clicks: 3, Impressions: 13 }],
  GetCrawlStats: [{ Date: D('2026-12-06'), CrawledPages: 50, InIndex: 40, CrawlErrors: 1 }, { Date: D('2026-12-07'), CrawledPages: 70, InIndex: 44, CrawlErrors: 0 }],
  GetCrawlIssues: [{ Url: 'https://living-muslim.app/x', HttpCode: 404, Issues: 4 }],
};
const fake = async (url) => {
  const u = new URL(url); const m = u.pathname.split('/').pop(); seen.push(m);
  assert.equal(u.searchParams.get('siteUrl'), 'https://living-muslim.app/');
  assert.equal(u.searchParams.get('apikey'), 'testkey');
  return { ok: true, json: async () => ({ d: data[m] }) };
};
assert.equal(bingDay(D('2026-12-07')), '2026-12-07');
assert.deepEqual(issuesOf(4 | 16), ['Code4xx', 'BlockedByRobotsTxt']);
const b = await bingNumbers('2026-12-08', fake);
assert.ok(seen.every((m) => m.startsWith('Get')), 'only Get* methods');
assert.equal(b.until, '2026-12-14');
assert.deepEqual(b.week, { clicks: 14, impr: 140 });
assert.deepEqual(b.prev, { clicks: 7, impr: 70 });
assert.equal(b.queries[0].q, 'время намаза амстердам');
assert.equal(b.queries[0].impr, 9, 'newest week row wins');
assert.equal(b.near.length, 1);
assert.equal(b.pages[0].url, '/prayer');
assert.equal(b.index, 44); assert.equal(b.crawl7, 120);
assert.deepEqual(b.issues[0], { url: '/x', code: 404, issues: ['Code4xx'] });
assert.ok(bingLine(b).includes('показов 140'));
const bad = await bingNumbers('2026-12-08', async () => ({ ok: false, status: 401, text: async () => 'bad key testkey' }));
assert.equal(bad.errors.length, 5); assert.ok(!bad.errors[0].includes('testkey'), 'key hidden in errors');
assert.ok(bingLine(bad).startsWith('Bing: не ответил'));
assert.ok(bingLine(null).includes('не подключён'));
console.log('unit-bing ok');
