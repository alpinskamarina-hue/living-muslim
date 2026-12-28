// Муаллим: спрос (Google/Bing/наш сайт) и сбор бесплатных курсов из YouTube. node tests/unit-muallim-demand.mjs
import assert from 'node:assert/strict';
import { buildIdeas, trendOf, dmOf, isoWeek, demandScan } from '../api/_muallim_demand.js';
import { pickCandidates, modulesOf, isKnown, ytbOf, ytBatchStep, YT_CHANNELS } from '../api/_muallim_yt.js';

let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log('✓', name); };

const ms = (vals) => vals.map((v, i) => ({ year: 2026, month: 12 - i, search_volume: v }));

await t('trend: the last 3 months vs the 3 before', () => {
  assert.equal(trendOf(ms([120, 120, 120, 100, 100, 100, 1, 1])), 20);
  assert.equal(trendOf(ms([50, 50, 50, 100, 100, 100])), -50);
  assert.equal(trendOf(ms([1, 2])), null);
  assert.equal(trendOf(ms([10, 0, 0, 0, 0, 0])), 100);
});
await t('rules: defaults and bounds', () => {
  const d = dmOf({});
  assert.deepEqual(d.langs, ['ru', 'en']);
  assert.equal(d.limit, 2);
  assert.equal(dmOf({ dm: { limit: 999, geo: 'mars', langs: ['xx'] } }).limit, 20);
  assert.equal(dmOf({ dm: { geo: 'mars' } }).geo, 'world');
  assert.deepEqual(dmOf({ dm: { langs: ['xx'] } }).langs, ['ru']);
  assert.match(isoWeek(new Date('2026-12-14T09:00:00Z')), /^2026-W51$/);
});
await t('ideas: sums Google RU+EN, Bing, our site; sorts; drops topics nobody searches', () => {
  const topics = [
    { t: 'Как вставать на Фаджр', t_en: 'Waking up for Fajr', kind: 'faith', n: 5, why: 'w', ru: ['как просыпаться на фаджр'], en: ['how to wake up for fajr'], site: ['фаджр будильник'] },
    { t: 'Халяльные инвестиции', kind: 'skill', n: 6, ru: ['халяльные инвестиции'], en: ['halal investing'] },
    { t: 'Никто не ищет', kind: 'skill', ru: ['абвгд'], en: ['zzz'] },
  ];
  const vol = {
    'ru|как просыпаться на фаджр': { v: 3600, ms: ms([400, 400, 400, 300, 300, 300]), comp: 'LOW' },
    'en|how to wake up for fajr': { v: 5400, ms: ms([600, 600, 600, 500, 500, 500]), comp: 'MEDIUM' },
    'ru|халяльные инвестиции': { v: 320, ms: [] },
    'en|halal investing': { v: 9900, ms: [] },
  };
  const ideas = buildIdeas(topics, {
    vol, bing: { 'how to wake up for fajr': { v: 1300 } }, site: [{ q: 'Фаджр будильник', impr: 38 }],
    geo: { 'en|2840|how to wake up for fajr': 3000, 'en|2826|how to wake up for fajr': 900, 'ru|2398|как просыпаться на фаджр': 50 }, geoName: { 2840: 'США', 2826: 'Великобритания', 2398: 'Казахстан' },
    sug: { 0: [{ q: 'как просыпаться на фаджр', lg: 'ru' }] },
  });
  assert.equal(ideas.length, 2);
  assert.equal(ideas[0].t, 'Как вставать на Фаджр'); // 3600 + 5400 + 1300 + 38 site
  assert.equal(ideas[0].vol, 10300);
  assert.equal(ideas[0].ru, 3600);
  assert.equal(ideas[0].en, 6700);
  assert.equal(ideas[0].bing, 1300);
  assert.equal(ideas[0].site, 38);
  assert.equal(ideas[0].comp, 'средняя');
  assert.equal(ideas[0].trend, 25);
  assert.deepEqual(ideas[0].geo.map((x) => x.c), ['США', 'Великобритания', 'Казахстан']);
  assert.deepEqual(ideas[0].q.map((x) => x.s), ['g', 'g', 'b', 'site']); // the autocomplete duplicate is counted once
  assert.equal(ideas[1].vol, 10220);
  assert.equal(ideas[1].kind, 'skill');
});

// the whole scan with Treg and Claude mocked
await t('scan: Claude topics → autocomplete → Google volume per language and country → Bing → ideas, spend counted', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  process.env.TREG_TOKEN = 'x';
  delete process.env.PUSH_SECRET; // kzSpend and guardBudget do nothing without it
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('lm_rashid_recent')) return new Response(JSON.stringify({ days: [{ v: { gsc: { queries: [{ q: 'таджвид онлайн', impr: 120 }] }, bing: { queries: [{ q: 'tajweed course', impr: 40 }] } } }] }));
    if (u.startsWith('https://treg.to/call/')) {
      const ep = u.split('/call/')[1];
      const body = JSON.parse(init.body);
      calls.push({ ep, body, max: init.headers['X-Treg-Route-Max-Cost'] });
      const h = { 'x-treg-cost-usd': ep.includes('anyapi') ? '0.001' : '0.063' };
      if (ep.includes('anyapi')) return new Response(JSON.stringify({ output: { data: { suggestions: [{ value: `${body.query} дома` }] } } }), { headers: h });
      const kw = body[0].keywords;
      const v = (k) => (body[0].location_code ? 100 : k.length * 10);
      return new Response(JSON.stringify({ tasks: [{ result: kw.map((k) => ({ keyword: k, search_volume: v(k), monthly_searches: ms([1, 1, 1, 1, 1, 1]), competition: 'LOW' })) }] }), { headers: h });
    }
    throw new Error(`unexpected ${u}`);
  };
  const askTool = async (_c, p) => {
    assert.match(p.messages[0].content, /таджвид онлайн/); // our site queries go to Claude
    return { content: [{ type: 'tool_use', name: 'save_topics', input: { topics: [
      { t: 'Таджвид с нуля', t_en: 'Tajweed from zero', kind: 'faith', n: 5, why: 'w', ru: ['таджвид для начинающих'], en: ['tajweed for beginners'], site: ['таджвид онлайн', 'tajweed course'] },
      { t: 'Свой бизнес', t_en: 'Own business', kind: 'skill', n: 6, why: 'w', ru: ['свой бизнес по исламу'], en: ['halal business'] },
    ] } }] };
  };
  const r = await demandScan({ client: {}, askTool, model: 'm', secret: 's', cfg: {}, have: [], books: [] });
  globalThis.fetch = realFetch;
  const g = calls.filter((c) => c.ep === 'dataforseo.google.keywords.volume');
  assert.equal(g.length, 2 + 4); // RU and EN worldwide + US, UK, KZ, DE
  assert.ok(g.every((c) => !c.body[0].location_code || c.body[0].location_code !== 2643)); // never Russia (no data in Google Ads)
  assert.equal(calls.filter((c) => c.ep.includes('bing')).length, 1);
  assert.equal(calls.filter((c) => c.ep.includes('anyapi')).length, 4); // 2 topics × 2 languages
  assert.ok(g[0].body[0].keywords.some((k) => k.endsWith('дома'))); // autocomplete phrases get their volume too
  assert.equal(r.ideas.length, 2);
  assert.ok(r.ideas[0].site > 0);
  assert.deepEqual(r.src.sort(), ['bing', 'google', 'site', 'sug']);
  assert.ok(r.usd > 0.4 && r.usd < 0.6, `usd ${r.usd}`);
});
await t('scan: the weekly limit stops paid calls before they start', async () => {
  const realFetch = globalThis.fetch;
  let paid = 0;
  globalThis.fetch = async (url) => { if (String(url).includes('treg.to')) paid++; return new Response(JSON.stringify({ days: [] })); };
  const askTool = async () => ({ content: [{ type: 'tool_use', name: 'save_topics', input: { topics: [{ t: 'Т', kind: 'faith', n: 5, why: '', ru: ['а'], en: ['b'] }] } }] });
  const r = await demandScan({ client: {}, askTool, model: 'm', secret: 's', cfg: { dm: { limit: 1 } }, spentWeek: 1 });
  globalThis.fetch = realFetch;
  assert.equal(paid, 0);
  assert.match(r.note, /лимит \$1/);
});

await t('youtube: known channels, length, not ours already', () => {
  assert.ok(isKnown('Yaqeen Institute for Islamic Research', YT_CHANNELS));
  assert.ok(!isKnown('Random Vlogs', YT_CHANNELS));
  const found = [
    { id: 'PLa', channel: 'Random', count: 6 }, { id: 'PLb', channel: 'Yaqeen Institute', count: 8 },
    { id: 'PLc', channel: 'Omar Suleiman', count: 60 }, { id: 'PLd', channel: 'Mufti Menk', count: 5 }, { id: 'PLb', channel: 'Yaqeen Institute', count: 8 },
  ];
  assert.deepEqual(pickCandidates(found, { have: new Set(['PLd']) }).map((x) => x.id), ['PLb']);
  assert.deepEqual(pickCandidates(found, { known: false }).map((x) => x.id), ['PLb', 'PLd', 'PLa']);
  assert.deepEqual(modulesOf(4), [4]);
  assert.deepEqual(modulesOf(9), [3, 3, 3]);
  assert.equal(modulesOf(13).reduce((a, b) => a + b, 0), 13);
  assert.equal(ytbOf({ ytb: { n: 99 } }).n, 20);
});
await t('youtube batch: a step makes courses, skips what is not found, ends at the wanted number', async () => {
  const put = [];
  const mod = await import('../api/_ytdata.js');
  // search and playlist read YouTube pages: replaced by a fake fetch that serves ytInitialData
  const realFetch = globalThis.fetch;
  const page = (d) => new Response(`<script>var ytInitialData = ${JSON.stringify(d)};</script>`);
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/results?')) {
      if (u.includes('Пусто')) return page({});
      return page({ a: [{ playlistRenderer: { playlistId: u.includes('course') ? 'PLen1234567' : 'PLru1234567', title: { simpleText: 'Курс' }, videoCount: '6', shortBylineText: { runs: [{ text: 'Yaqeen Institute' }] } } }] });
    }
    if (u.includes('/playlist?list=')) return page({ b: Array.from({ length: 6 }, (_, i) => ({ playlistVideoRenderer: { videoId: `vid${i}xxxxxx`, title: { simpleText: `Урок ${i + 1}` }, lengthSeconds: '600' } })), h: { playlistMetadataRenderer: { title: 'Курс таджвида' }, playlistHeaderRenderer: { ownerText: { runs: [{ text: 'Yaqeen Institute' }] } } } });
    throw new Error(u);
  };
  assert.ok(mod.search);
  const askTool = async (_c, p) => {
    if (p.tools[0].name === 'choose') return { content: [{ type: 'tool_use', name: 'choose', input: { id: 'PLru1234567', why: '' } }] };
    return { content: [{ type: 'tool_use', name: 'save_course', input: { title: 'Таджвид с нуля', kind: 'faith', cat: 'faith', about: 'О курсе', outcomes: ['a', 'b', 'c'], lessons: Array.from({ length: 6 }, () => ({ sum: ['x'], act: 'y' })), modules: [{ title: 'Часть 1', quiz: [{ q: 'q', opts: ['1', '2', '3'], a: 1 }] }, { title: 'Часть 2', quiz: [] }] } }] };
  };
  const b0 = { id: 1, status: 'work', want: 2, topics: [{ t: 'Таджвид', t_en: 'Tajweed' }, { t: 'Пусто' }, { t: 'Таджвид', t_en: 'Tajweed' }], i: 0, items: [], skipped: [] };
  const deps = { askTool, client: {}, model: 'm', captions: async () => ({ text: 'субтитры' }), put: async (rows) => { put.push(...rows); }, have: [] };
  const opt = { ...ytbOf({}), channels: YT_CHANNELS };
  const b1 = await ytBatchStep(b0, opt, deps, { per: 2 });
  assert.equal(b1.items.length, 1);
  assert.equal(b1.skipped.length, 1);
  assert.equal(b1.status, 'work');
  assert.equal(put[0].yt, 'PLru1234567');
  assert.equal(put[0].plan.by, 'muallim');
  assert.equal(put[0].plan.checked, false);
  assert.deepEqual(put[0].plan.modules.map((m) => m.n), [3, 3]);
  assert.equal(Object.keys(put[0].plan.lessons).length, 6);
  const b2 = await ytBatchStep(b1, opt, deps, { per: 2 });
  globalThis.fetch = realFetch;
  // the same topic again gives a new playlist (the Russian one is taken now)
  assert.equal(b2.items.length, 2);
  assert.equal(b2.items[1].yt, 'PLen1234567');
  assert.equal(b2.status, 'ready');
  assert.equal(b2.items[0].sec, 3600);
});

console.log(`\n${ok} passed`);
