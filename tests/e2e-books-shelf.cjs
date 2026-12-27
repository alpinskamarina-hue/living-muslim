// Run: npx vite preview --port 5199, then node tests/e2e-books-shelf.cjs [outdir]
// «Книги → Полка» (27.12.2026, mockup books-shelf-v2): one search, «Кому» + «О чём» together, «Библиотека» / «Мои книги».
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = process.argv[2]; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? 'OK' : 'FAIL', m); };
const LIB = [
  ['Абу Бакр ас-Сыддик', 'Первый праведный халиф', 'sira', []], ['Недуги сердца', 'Мухаммад аль-Мунаджид', 'heart', []], ['Женщина в Исламе', '', 'aqida', ['sisters']],
  ['Женские кровяные выделения', 'Сулейман ар-Рухайли', 'fiqh', ['sisters']], ['О чрезмерном завышении махра', 'Мухаммад ибн Ибрахим', 'fiqh', ['sisters', 'parents']],
  ['Книга для супругов', '', 'fiqh', ['spouses']], ['Двадцать ключей к уделу', '', 'money', []], ['Мусульманская Сицилия', '', 'history', []], ['Мышление', '', 'mind', []], ['Без темы', '', '', []],
].map(([title, author, topic, aud], i) => ({ id: i + 1, title, author, topic, aud, year: null, lang: 'ru', genre: 'islam', about: '', url: `https://blob.test/${i}.txt`, kind: 'txt', size: 9000 }));
const TXT = Array.from({ length: 6 }, (_, i) => `Глава ${i + 1}\n\n${'Слово за словом. '.repeat(200)}${i === 3 ? 'власть халифов росла. ' : ''}`).join('\n\n');
async function open(b, { lang = 'ru', theme = 'light', w = 390, books = [], lib = LIB } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true, isMobile: true, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await ctx.route(/nominatim|overpass|open-meteo|supabase/, (r) => (/lm_books_lib/.test(r.request().url()) ? r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: r.request().method() === 'OPTIONS' ? '' : JSON.stringify(lib) }) : r.abort()));
  await ctx.route(/blob\.test/, (r) => r.fulfill({ status: 200, headers: cors, contentType: 'text/plain; charset=utf-8', body: TXT }));
  const pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
  pg.on('pageerror', (e) => ok(false, `page error ${e.message}`));
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate(([lang, theme, books]) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang, theme };
    r.booksApp = { on: true, mins: 15, genres: ['self'], days: [] }; r.books = books;
    localStorage.setItem('qadam.v1', JSON.stringify(r));
  }, [lang, theme, books]);
  await pg.goto(BASE + '/app/?go=books');
  await pg.locator('.la-nav button').nth(1).click();
  await pg.locator('.bks-grid').first().waitFor({ state: 'attached' }); await wait(600);
  await pg.addStyleTag({ content: '.ai-nudge,.wd{display:none!important}' });
  return pg;
}
const shot = (pg, n) => (OUT ? pg.screenshot({ path: `${OUT}/${n}.png` }) : null);
const chip = (pg, t) => pg.locator('.bks-chips button', { hasText: new RegExp(`^${t}$`) }).click();
const titles = (pg) => pg.locator('.bks-grid .bks-it > b').allTextContents();
const fits = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.bks-chips button, .bks-grid .bks-it')].every((e) => e.getBoundingClientRect().right <= innerWidth));
const MINE = [
  { id: 'm1', title: 'Фаваид', author: 'Ибн аль-Каййим', kind: 'pdf', pages: 480, page: 19, topic: 'heart', added: '2026-12-01' },
  { id: 'm2', title: 'Недуги сердца', kind: 'pdf', pages: 98, page: 1, libId: 2, topic: 'heart', added: '2026-12-02' },
];
async function main(b) {
  const pg = await open(b, { books: MINE });
  ok(await pg.locator('.bks-search input').count() === 1, 'one search box');
  ok((await titles(pg)).length === 10, 'the library shows every book at once');
  ok(await fits(pg), 'nothing sticks out of the screen');
  ok(await pg.locator('.bks-it', { hasText: 'Недуги сердца' }).locator('.bkc-ok').count() === 1, 'a book from my shelf has ✓✓ in the library');
  await shot(pg, '1-library');
  await chip(pg, 'Сёстрам');
  ok(await pg.locator('.bks-chips button', { hasText: 'Деньги' }).count() === 0, '«Сёстрам»: themes without books are gone');
  await chip(pg, 'Фикх');
  ok((await titles(pg)).join() === 'Женские кровяные выделения,О чрезмерном завышении махра', '«Сёстрам» + «Фикх» together');
  await shot(pg, '2-sisters-fiqh');
  await pg.getByText('Сбросить', { exact: true }).click();
  ok((await titles(pg)).length === 10, '«Сбросить» brings everything back');
  await chip(pg, 'Деньги'); await chip(pg, 'Сёстрам');
  ok((await titles(pg)).length === 3, 'a theme these readers do not have falls back to «Всё»');
  await chip(pg, 'Детям');
  ok(await pg.locator('.bks-empty').count() === 1 && !(await titles(pg)).length, '«Детям»: empty, never «Супругам 18+»');
  await pg.locator('.bks-search input').fill('сердце');
  ok(await pg.locator('.bks-row', { hasText: 'Фаваид' }).count() === 1 && await pg.locator('.bks-row', { hasText: 'Недуги' }).count() === 1, 'search by theme finds my books, without doubles');
  ok(await pg.locator('.bks-flt').count() === 0, 'filters are hidden while searching');
  await pg.locator('.bks-search input').fill('сицилия');
  await pg.locator('.bks-plus').click(); await pg.locator('.bk-add .bk-go').click(); await wait(500);
  ok(await pg.locator('.bks-seg button[aria-pressed=true]', { hasText: 'Мои книги' }).count() === 1 && (await titles(pg)).includes('Мусульманская Сицилия'), '«+» in the search puts the book on my shelf');
  await shot(pg, '4-mine');
  ok(await pg.locator('.bks-now', { hasText: 'Фаваид' }).count() === 1, '«Продолжить» shows the book I am reading');
  await chip(pg, 'Читаю · 1'); ok((await titles(pg)).join() === 'Фаваид', '«Читаю» filters'); await chip(pg, 'Все · 3');
  await pg.locator('.bks-search input').fill('халиф');
  await pg.locator('.bks-row mark').waitFor();
  ok(await pg.locator('.bks-row', { hasText: 'Абу Бакр' }).count() === 1 && await pg.locator('.bks-row', { hasText: 'Сицилия' }).locator('mark').count() === 1, 'the search looks in the library and inside my books by itself');
  await shot(pg, '3-search');
  await pg.locator('.bks-search button').click();
  await pg.locator('.bks-cell', { hasText: 'Сицилия' }).locator('.bks-more').click(); await wait(300); await shot(pg, '6-menu');
  await pg.locator('.bks-menu button', { hasText: 'Убрать с полки' }).click();
  await pg.locator('.bks-cell', { hasText: 'Сицилия' }).waitFor({ state: 'detached' }).catch(() => {});
  ok(!(await titles(pg)).includes('Мусульманская Сицилия'), '⋯ → «Убрать с полки»');
  await pg.locator('.la-nav button').first().click(); await wait(300);
  ok(await pg.locator('.bk-year').count() === 1, 'the year goal is in «Сегодня»');
  if (OUT) await pg.screenshot({ path: `${OUT}/7-today.png`, fullPage: true });
}
async function others(b) {
  const d = await open(b, { theme: 'dark', books: MINE }); await chip(d, 'Сира'); await shot(d, '5-dark');
  await d.locator('.bks-seg button').nth(1).click(); await shot(d, '5b-dark-mine');
  const n = await open(b, { w: 320 }); ok(await fits(n), '320 px: fits'); await shot(n, '8-320');
  const e = await open(b, { lang: 'en' }); const t = await e.locator('.bk-embed').innerText(); await shot(e, '9-en');
  ok(!/Кому|О чём|Библиотека|Все книги|Всем/.test(t), 'English: no Russian labels');
  await n.goto(BASE + '/app/?go=books&b=4'); ok(await n.locator('.bks-card', { hasText: 'Женские кровяные' }).waitFor().then(() => true, () => false), 'a shared link opens the card of the book');
  const x = await open(b, { lib: [] }); ok(await x.locator('.bks-seg').count() === 0 && await x.locator('.upload').count() === 1, 'no library (offline): «Мои книги» with «Добавить книгу»'); await shot(x, '10-empty');
}
(async () => {
  const b = await chromium.launch();
  await Promise.all([main(b), others(b)]);
  await b.close();
  console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
