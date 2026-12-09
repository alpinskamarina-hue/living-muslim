// Run: npx vite --port 5199 (or vite preview), then node tests/e2e-basket.cjs [outdir]
// «Корзина»: start with a budget, dua, add items by hand with deals, the over-budget sheet, till with sadaqa round-up,
// the list and the month view; English labels.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
async function open(b, { lang = 'ru', extra = {} } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo|supabase/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.clock.install({ time: new Date('2026-12-03T15:00:00+01:00') });
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate(([lang, extra]) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang, theme: 'light' };
    Object.assign(r, extra);
    localStorage.setItem('qadam.v1', JSON.stringify(r));
  }, [lang, extra]);
  await pg.reload(); await wait(1500);
  return { ctx, pg };
}
const st = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
async function toBasket(pg, tab = 'Практика', row = 'Корзина') {
  await pg.getByRole('button', { name: tab, exact: true }).last().click(); await wait(400);
  await pg.locator('.prow', { hasText: row }).first().click(); await wait(500);
}
async function addItem(pg, name, price, { qty = 1, deal } = {}) {
  await pg.locator('.bsk-add button', { hasText: 'Вручную' }).click();
  await pg.locator('.bk-sheet input').first().fill(name);
  await pg.locator('.bk-sheet input[type=number]').first().fill(String(price));
  for (let i = 1; i < qty; i++) await pg.locator('.bk-sheet .bk-q.big button').last().click();
  if (deal) await pg.locator('.bk-sheet .choices button', { hasText: deal }).first().click();
  await pg.locator('.bk-sheet .bk-btns .pri-btn').click(); await wait(200);
}
(async () => {
  const b = await chromium.launch();
  let { ctx, pg } = await open(b, { extra: { basket: { cur: '€', budget: 50, shops: [], dua: true, useList: true, trip: null, prices: { 'хлеб': 1.2 }, list: [{ id: 'l1', name: 'Хлеб', qty: 1 }, { id: 'l2', name: 'Финики', qty: 1 }],
    history: [{ id: 'h1', date: '2026-11-20', shop: 'Jumbo', budget: 60, items: [{ id: 'x', name: 'Курица', price: 30, qty: 1, planned: true }, { id: 'y', name: 'Шоколад', price: 12, qty: 1 }], total: 42, saved: 0, sadaqa: 3 }] } } });
  await toBasket(pg);
  ok(await pg.locator('.bk').count() === 1, 'basket opens from Practice');
  await pg.locator('.bk-sw input[type=text], .bk-field input').first().fill('Albert Heijn');
  await pg.screenshot({ path: OUT + 'bk-1-start.png' });
  await pg.locator('.bk-big', { hasText: 'Начать покупки' }).click(); await wait(300);
  ok(await pg.locator('.bk-dua').count() === 1, 'market dua shown at start');
  await pg.screenshot({ path: OUT + 'bk-2-dua.png' });
  await pg.locator('.bk-dua .icon-btn').click();
  await addItem(pg, 'Молоко Campina 1 л', '1.49', { qty: 2, deal: '2 по цене 1' });
  await addItem(pg, 'Курица филе', '7.99');
  await addItem(pg, 'Финики Medjool', '5.99', { deal: 'Скидка %' });
  await pg.locator('.bk-it .bk-t', { hasText: 'Финики' }).click();
  await pg.locator('.bk-sheet .bk-own').fill('30'); await pg.locator('.bk-sheet .bk-btns .pri-btn').click(); await wait(200);
  await pg.locator('.bk-from button', { hasText: 'Хлеб' }).click(); await wait(200);
  ok((await pg.locator('.bk-sheet input[type=number]').first().inputValue()) === '1.2', 'list item prefilled with the last price');
  await pg.locator('.bk-sheet .bk-btns .pri-btn').click(); await wait(200);
  let s = await st(pg);
  ok(s.basket.trip.items.length === 4, '4 items in the basket');
  const total = await pg.locator('.bk-bud > b').innerText();
  ok(total.startsWith('€14.87'), 'total with deals: 1.49 + 7.99 + 4.19 + 1.20 = 14.87 (' + total + ')');
  await pg.screenshot({ path: OUT + 'bk-3-cart.png' });
  await addItem(pg, 'Подгузники', '30.99');
  ok(await pg.locator('.bk-bud.warn').count() === 1, 'gold bar at 90%');
  await addItem(pg, 'Шоколад', '4.49');
  await wait(300);
  ok(await pg.locator('.bk-sheet .bk-bud.over').count() === 1, 'over-budget sheet opens by itself');
  await pg.screenshot({ path: OUT + 'bk-4-over.png' });
  await pg.locator('.bk-sheet .pri-btn', { hasText: 'Убрать отмеченное' }).click(); await wait(200);
  s = await st(pg);
  ok(!s.basket.trip.items.some((x) => x.name === 'Шоколад'), 'chocolate (not on the list, newest) put back');
  await pg.locator('.gold-btn', { hasText: 'К кассе' }).click(); await wait(200);
  await pg.screenshot({ path: OUT + 'bk-5-till.png' });
  // Share the shopping (the share sheet is caught here).
  await pg.evaluate(() => { window.__shared = []; navigator.share = async (d) => { window.__shared.push(d.text); }; });
  ok(await pg.locator('.bk-share-trip').count() === 1, 'till: «Поделиться покупками» button');
  await pg.locator('.bk-share-trip').click(); await wait(200);
  let txt = await pg.evaluate(() => window.__shared[0] || '');
  ok(txt.includes('Подгузники') && txt.includes('Итого €45.86') && txt.includes('Садака округлением €4.14'), 'shared text: items, total, sadaqa');
  await pg.locator('.bk-big', { hasText: 'Завершить поход' }).click(); await wait(300);
  ok(await pg.locator('.bk-done .bk-share-trip').count() === 1, 'after finishing: «Поход завершён» card with share');
  await pg.screenshot({ path: OUT + 'bk-6-done.png' });
  await pg.locator('.bk-done .bk-share-trip').click(); await wait(200);
  txt = await pg.evaluate(() => window.__shared[1] || '');
  ok(txt.includes('Подгузники'), 'shared again from the done card');
  s = await st(pg);
  ok(s.basket.trip === null && s.basket.history.length === 2, 'trip saved to history');
  ok(Math.abs(s.basket.history[0].sadaqa - 4.14) < 0.001, 'rounded 45.86 → 50, 4.14 to sadaqa');
  ok(s.sadaqa.days['2026-12-03'].money && Math.abs(s.sadaqa.days['2026-12-03'].amt - 4.14) < 0.001, 'sadaqa day marked with the amount');
  ok(s.basket.list.length === 0, 'bought list items left the list');
  await pg.locator('.seg button', { hasText: 'Месяц' }).click(); await wait(300);
  await pg.locator('.link-btn', { hasText: 'Поставить лимит' }).click();
  await pg.locator('.h-card .task-add input').fill('400'); await pg.locator('.h-card .task-add .pri-btn').click(); await wait(200);
  await pg.screenshot({ path: OUT + 'bk-6-month.png', fullPage: true });
  await pg.locator('.seg button', { hasText: 'Список' }).click(); await wait(200);
  await pg.locator('.task-add input').fill('молоко 2, хлеб, лук'); await pg.locator('.task-add .pri-btn').click(); await wait(200);
  s = await st(pg);
  ok(s.basket.list.length === 3 && s.basket.list[0].qty === 2, 'list: three items, milk ×2');
  await pg.screenshot({ path: OUT + 'bk-7-list.png' });
  await ctx.close();
  ({ ctx, pg } = await open(b, { lang: 'en' }));
  await toBasket(pg, 'Practice', 'Basket');
  ok((await pg.locator('.bk').innerText()).includes('Budget for this trip'), 'English labels');
  await pg.screenshot({ path: OUT + 'bk-8-en.png' });
  await ctx.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
