// Run: npx vite preview --port 5199, then node tests/e2e-books-bar.cjs [outdir]
// «Книги с ИИ»: the bottom bar stays under every sheet (add a book, «Ещё») and under the assistant (обращение №12).
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = process.argv[2]; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? 'OK' : 'FAIL', m); };
/** Is the middle of the element what a finger would hit there? */
const hit = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === el || el.contains(t)); });
const navTop = (pg) => pg.evaluate(() => { const n = document.querySelector('.la-nav'); if (!n) return false; const r = n.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return n.contains(t); });
(async () => {
  const b = await chromium.launch();
  for (const h of [844, 640]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
    await ctx.route(/nominatim|overpass|open-meteo|supabase/, (r) => r.abort());
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(8000);
    pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    const shot = (n) => (OUT ? pg.screenshot({ path: `${OUT}/${n}-${h}.png` }) : null);
    await pg.goto(BASE + '/app/');
    await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
    await pg.evaluate(() => {
      const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
      r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang: 'ru', theme: 'light' };
      r.booksApp = { on: true, mins: 15, genres: ['self'], days: [] };
      localStorage.setItem('qadam.v1', JSON.stringify(r));
    });
    await pg.reload(); await wait(1500);
    await pg.locator('nav.nav button', { hasText: 'Развитие' }).first().click(); await wait(400);
    await pg.getByText('Свои книги и пересказы ИИ').first().click(); await wait(900);
    await wait(5000); await shot('today');
    ok(await navTop(pg), `${h}: the bar works when nothing is open`);
    await pg.locator('.la-nav button', { hasText: 'Полка' }).click(); await wait(500);
    const text = Array.from({ length: 6 }, (_, i) => `Глава ${i + 1}\n\n${'Слово за словом. '.repeat(300)}`).join('\n\n');
    await pg.locator('input[type=file]').first().setInputFiles({ name: 'kniga.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
    await pg.locator('.bk-add').waitFor({ timeout: 15000 }); await wait(6000); await shot('sheet');
    await pg.locator('.bk-add .bk-mode.ai').evaluate((el) => el.click()); await wait(300);
    await pg.locator('.bk-add .bk-go').evaluate((el) => el.scrollIntoView({ block: 'end' })); await wait(200);
    await shot('add');
    ok(!(await navTop(pg)), `${h}: the bar is under the «add a book» sheet`);
    ok(await hit(pg.locator('.bk-add .bk-go')), `${h}: «Положить на полку» can be tapped`);
    await pg.locator('.bk-add .bk-go').evaluate((el) => el.click()); await wait(700);
    await shot('after');
    for (let i = 0; i < 3 && !(await pg.locator('.la-nav').count()); i++) { await pg.locator('.bk-app button', { hasText: /^(‹|✕|←|‹ .*)$/ }).first().evaluate((el) => el.click()); await wait(500); }
    await pg.locator('.la-nav button', { hasText: 'Спросить' }).click(); await wait(500);
    await pg.locator('.bk-inp input').fill('О чём первая глава?'); await shot('ask');
    ok(await hit(pg.locator('.bk-inp input')) && await hit(pg.locator('.bk-inp button')), `${h}: the question field and ↑ can be tapped`);
    const fab = pg.locator('.ai-fab');
    if (await fab.count()) {
      await fab.evaluate((el) => el.click()); await wait(1200); await shot('assistant');
      ok(!(await navTop(pg)), `${h}: the bar is under the assistant`);
    } else console.log(h, 'no assistant button here');
    await ctx.close();
  }
  await b.close();
  if (bad) { console.log(`${bad} failed`); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
