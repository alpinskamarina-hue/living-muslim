// Run: npm run build, npx vite preview --port 5191, then node tests/e2e-sunnah.cjs [outdir]
// Sunnah prayers: chips under prayers that have come, tap marks/clears with a line, Practice section, settings, English.
const { chromium } = require('playwright');
const BASE = 'http://localhost:5191';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
async function open(b, { time, lang = 'ru', prayers = {}, extra = {} }) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: lang === 'en' ? 'en-US' : 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  await pg.clock.install({ time: new Date(time) });
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 8000 });
  await pg.evaluate(([prayers, lang, extra]) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang, theme: 'light' };
    r.prayers = { '2026-12-01': prayers }; Object.assign(r, extra);
    localStorage.setItem('qadam.v1', JSON.stringify(r));
  }, [prayers, lang, extra]);
  await pg.reload(); await wait(1500);
  return { ctx, pg };
}
const st = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
(async () => {
  const b = await chromium.launch();
  let { ctx, pg } = await open(b, { time: '2026-12-01T13:20:00+01:00', prayers: { fajr: 'ontime' } });
  const rows = pg.locator('.dl-node .sn-row');
  ok(await rows.count() === 2, 'rows only at Fajr and Dhuhr (prayers that have come)');
  ok((await rows.nth(0).innerText()).includes('Духа'), 'Duha under Fajr by default');
  ok(!(await pg.locator('.sn', { hasText: 'Тахаджуд' }).count()), 'tahajjud off by default');
  await rows.nth(0).locator('.sn', { hasText: '2 до' }).click();
  await rows.nth(1).locator('.sn', { hasText: '4 до' }).click();
  await pg.locator('.sn-toast').waitFor();
  ok((await pg.locator('.sn-toast').innerText()).includes('Сунна Зухра ✓ · 6 из 12'), 'line after tap: 6 of 12');
  await wait(300); await pg.screenshot({ path: OUT + 'sn-1-today.png' });
  let s = await st(pg);
  ok(JSON.stringify(s.sunnah['2026-12-01']) === '["fajr_b","dhuhr_b"]', 'saved by day');
  await rows.nth(1).locator('.sn', { hasText: '4 до' }).click();
  s = await st(pg);
  ok(JSON.stringify(s.sunnah['2026-12-01']) === '["fajr_b"]', 'second tap clears');
  await wait(2200);
  ok(!(await pg.locator('.sn-toast').count()), 'line goes away');
  // Practice
  await pg.locator('nav.nav button', { hasText: 'Практика' }).click(); await wait(600);
  const row = pg.locator('.pmy-r', { hasText: 'Сунна-намазы' });
  ok(await row.count() === 1, 'in «Мои практики»');
  ok((await row.innerText()).includes('2 из 12'), 'practice line 2 of 12');
  await row.click(); await wait(500);
  ok((await pg.locator('.sx-big').innerText()).includes('2 из 12'), 'section today 2 of 12');
  await pg.screenshot({ path: OUT + 'sn-2-section.png', fullPage: true });
  await pg.locator('.nk-r', { hasText: 'Тахаджуд' }).locator('.switch').click();
  await pg.locator('.nk-r', { hasText: 'Духа' }).locator('.switch').click();
  s = await st(pg);
  ok(s.sunnahSet.tahajjud === true && s.sunnahSet.duha === false, 'settings saved');
  ok(await pg.locator('.sx-r .sn', { hasText: 'Тахаджуд' }).count() === 1, 'tahajjud appears in the section');
  await pg.locator('.pro-back').click(); await wait(300);
  await pg.locator('nav.nav button', { hasText: 'Сегодня' }).click(); await wait(500);
  ok(!(await pg.locator('.sn', { hasText: 'Духа' }).count()), 'duha off hides it on Today');
  await ctx.close();
  // Custom «Мои практики» gets it once; evening dark; sister no-prayer days: none.
  ({ ctx, pg } = await open(b, { time: '2026-12-01T21:10:00+01:00', prayers: { fajr: 'ontime', isha: 'ontime' }, extra: { practiceFav: ['quran', 'tasbih'] } }));
  ok((await pg.locator('.dl-node').nth(4).locator('.sn-row').innerText()).includes('Витр'), 'witr under Isha');
  await pg.locator('nav.nav button', { hasText: 'Практика' }).click(); await wait(600);
  s = await st(pg);
  ok(s.practiceFav[0] === 'sunnah' && s.sunnahFav, 'added once to a custom list');
  await ctx.close();
  // English
  ({ ctx, pg } = await open(b, { lang: 'en', time: '2026-12-01T13:20:00+01:00', prayers: { fajr: 'ontime' } }));
  const t = await pg.locator('.dl-node .sn-row').first().innerText();
  ok(/sunnah/i.test(t) && t.includes('2 before') && t.includes('Duha'), 'English chips');
  await pg.screenshot({ path: OUT + 'sn-3-en.png' });
  await ctx.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
