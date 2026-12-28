// Run: npx vite --port 5199, then node tests/e2e-basket2.cjs [outdir]
// «Корзина», step 2: price tag photo (AI mocked), barcode typed by hand with the halal check (open database mocked),
// receipt photo compared with the basket (a double scan is found), and the sign-in message without an account.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const IMG = path.join(__dirname, '..', 'public', 'icon-192.png');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
const CODE = '8710398500021';
async function open(b, { auth = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo|supabase/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
  await ctx.route(/openfoodfacts/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 1, product: {
    product_name: 'Haribo Goldbären', brands: 'Haribo', ingredients_text: 'Glucosesiroop, suiker, gelatine, dextrose, citroenzuur', ingredients_tags: ['en:gelatin'], labels_tags: [], additives_tags: [], categories_tags: ['en:candies'] } }) }));
  await ctx.route('**/api/food-photo', async (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.task === 'price') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, name: 'Молоко Campina 1 л', price: 1.49, old: 0, deal: '2for1', pct: 0 }) });
    if (b.task === 'receipt') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, shop: 'AH', total: 19.96, left: 9, lines: [
      { name: 'CAMPINA MELK', qty: 2, amount: 2.98 }, { name: '1+1 GRATIS', qty: 1, amount: -1.49 }, { name: 'KIPFILET', qty: 1, amount: 7.99 }, { name: 'KIPFILET', qty: 1, amount: 7.99 }, { name: 'HARIBO', qty: 1, amount: 2.49 }] }) });
    return r.fulfill({ status: 400, body: '{}' });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.clock.install({ time: new Date('2026-12-03T15:00:00+01:00') });
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate((auth) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang: 'ru', theme: 'light' };
    r.basket = { cur: '€', budget: 50, shops: ['AH'], dua: false, useList: true, trip: { id: 't', date: '2026-12-03', shop: 'AH', budget: 50, items: [{ id: 'k', name: 'Курица филе', price: 7.99, qty: 1 }] }, history: [], list: [], prices: {} };
    localStorage.setItem('qadam.v1', JSON.stringify(r));
    if (auth) localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3 * 24 * 30, user: { id: 'u1', email: 't@test.dev' } }));
  }, auth);
  await pg.reload(); await wait(1500);
  await pg.getByRole('button', { name: 'Практика', exact: true }).last().click(); await wait(400);
  await pg.locator('.prow', { hasText: 'Корзина' }).first().click(); await wait(500);
  return { ctx, pg };
}
const st = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
(async () => {
  const b = await chromium.launch();
  let { ctx, pg } = await open(b);
  // price tag
  await pg.locator('.bk input[type=file]').first().setInputFiles(IMG);
  await pg.locator('.bk-sheet .bk-sh-h', { hasText: 'ИИ прочитал ценник' }).waitFor({ timeout: 5000 });
  ok((await pg.locator('.bk-sheet input').first().inputValue()) === 'Молоко Campina 1 л', 'price tag: name filled');
  ok(await pg.locator('.bk-sheet .choices button[aria-pressed=true]', { hasText: '2 по цене 1' }).count() === 1, 'price tag: deal 2 for 1');
  await pg.locator('.bk-sheet .bk-q.big button').last().click();
  await pg.screenshot({ path: OUT + 'bk2-1-price.png' });
  await pg.locator('.bk-sheet .bk-btns .pri-btn').click(); await wait(200);
  // barcode
  await pg.locator('.bsk-add button', { hasText: 'Штрихкод' }).click(); await wait(300);
  await pg.locator('.bk-sheet .task-add input').fill(CODE);
  await pg.screenshot({ path: OUT + 'bk2-2-scan.png' });
  await pg.locator('.bk-sheet .task-add .pri-btn').click();
  await pg.locator('.bk-sheet .bk-hv').waitFor({ timeout: 5000 });
  ok((await pg.locator('.bk-sheet .bk-hv').innerText()).includes('сомнительное'), 'barcode: gelatine flagged as doubtful');
  ok((await pg.locator('.bk-sheet input').first().inputValue()).includes('Haribo'), 'barcode: product name');
  await pg.locator('.bk-sheet input[type=number]').first().fill('2.49');
  await pg.screenshot({ path: OUT + 'bk2-3-code.png' });
  await pg.locator('.bk-sheet .bk-btns .pri-btn').click(); await wait(200);
  let s = await st(pg);
  const h = s.basket.trip.items.find((x) => x.code === CODE);
  ok(h && h.hv === 'yellow', 'barcode item saved with verdict');
  await pg.screenshot({ path: OUT + 'bk2-4-cart.png' });
  // receipt
  await pg.locator('.gold-btn', { hasText: 'К кассе' }).click(); await wait(200);
  await pg.locator('.bk-rec input[type=file]').setInputFiles(IMG);
  await pg.locator('.bk-rec .bk-sum').waitFor({ timeout: 5000 });
  ok((await pg.locator('.bk-rec').innerText()).includes('пробили дважды: KIPFILET'), 'receipt: double scan found');
  await pg.screenshot({ path: OUT + 'bk2-5-receipt.png', fullPage: true });
  await pg.locator('.bk-big', { hasText: 'Завершить поход' }).click(); await wait(300);
  s = await st(pg);
  ok(s.basket.prices[CODE] === 2.49, 'price remembered by barcode');
  await ctx.close();
  // no account
  ({ ctx, pg } = await open(b, { auth: false }));
  await pg.locator('.bk input[type=file]').first().setInputFiles(IMG);
  await pg.locator('.bk-sheet', { hasText: 'войди в аккаунт' }).waitFor({ timeout: 5000 });
  ok(true, 'without an account: sign-in message and «Ввести вручную»');
  await ctx.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
