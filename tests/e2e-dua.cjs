// Run: npm run build, npx vite preview --port 5191, then node tests/e2e-dua.cjs [outdir]
// «Дуа» in «Сервисы» → «Намаз и Коран»: the shelf, its page, the list, one dua and back, without leaving the app; English; search.
const { chromium } = require('playwright');
const BASE = 'http://localhost:5191';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
async function open(b, lang, theme = 'light') {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(String(e)));
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 8000 });
  await pg.evaluate(([lang, theme]) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang, theme };
    localStorage.setItem('qadam.v1', JSON.stringify(r));
  }, [lang, theme]);
  await pg.goto(BASE + '/app/?tab=services'); await wait(1200);
  await pg.addStyleTag({ content: '.ai-nudge{display:none!important}' });
  if (!(await pg.locator('section[data-cat]').count())) await pg.locator('nav button', { hasText: lang === 'en' ? /Services|Tools/ : 'Сервисы' }).first().click();
  await pg.locator('section[data-cat="pray"] .link-btn').click();
  return { ctx, pg };
}
async function ru(b) {
  const { ctx, pg } = await open(b, 'ru');
  const tile = pg.locator('.svs-row').filter({ has: pg.getByText('Дуа', { exact: true }) });
  ok(await tile.count() === 1, '«Дуа» is on the shelf «Намаз и Коран»');
  await pg.screenshot({ path: OUT + 'dua-1-free.png' });
  await tile.locator('.svs-rt').click();
  ok((await pg.locator('.svs-top').innerText()).includes('Бесплатно навсегда'), 'service page says free forever');
  await wait(300); await pg.screenshot({ path: OUT + 'dua-2-page.png' });
  await pg.locator('.svs-cta .svs-b1').click();
  await pg.locator('.du-app .du-cat').first().waitFor();
  ok(await pg.locator('.du-cat').count() === 10, '10 sections');
  await wait(300); await pg.screenshot({ path: OUT + 'dua-3-list.png' });
  await pg.locator('.du-cat-h').nth(2).click();
  await pg.locator('.du-cat').nth(2).locator('.du-list a').first().click();
  await pg.locator('.du-card').waitFor();
  ok(new URL(pg.url()).pathname === '/app/', 'one dua opens inside the app');
  await wait(300); await pg.screenshot({ path: OUT + 'dua-4-one.png' });
  await pg.locator('.pro-back').click();
  ok(await pg.locator('.du-cat').nth(2).locator('.du-list').isVisible(), 'back to the list, the section is still open');
  for (const q of ['перед едой', 'дорога', 'тревога']) {
    await pg.locator('.ct-find').fill(q);
    ok(await pg.locator('.h-card.du-list a').count() > 0, `search finds «${q}» (the placeholder suggests it)`);
  }
  await pg.locator('.ct-find').fill('');
  await pg.locator('.du-app .sv-link').click(); await wait(600);
  ok(new URL(pg.url()).pathname === '/app/' && !(await pg.locator('.du-app').count()), 'azkar link opens azkar in the app');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join());
  await ctx.close();
}
async function en(b) {
  const { ctx, pg } = await open(b, 'en', 'dark');
  await pg.locator('.svs-row').filter({ has: pg.getByText('Dua', { exact: true }) }).locator('.svs-rt').click();
  ok(!/[а-яё]/i.test(await pg.locator('.svs-page').innerText()), 'no Russian on the English service page');
  await pg.locator('.svs-cta .svs-b1').click(); await pg.locator('.du-cat').first().waitFor();
  ok(!/[а-яё]/i.test(await pg.locator('.du-app').innerText()), 'no Russian on the English list');
  await wait(300); await pg.screenshot({ path: OUT + 'dua-5-en-dark.png' });
  await pg.locator('.pro-back').click(); await wait(300);
  ok(await pg.locator('section[data-cat], .svs-row').count() > 0, 'back to «Сервисы»');
  await ctx.close();
}
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  try { await Promise.all([ru(b), en(b)]); } finally { await b.close(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
