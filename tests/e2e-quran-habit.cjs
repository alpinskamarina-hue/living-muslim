// Run: npx vite preview --port 5199, then node tests/e2e-quran-habit.cjs [outdir]
// «Закончить» in the Quran offers only a Quran habit (05.12.2026: it offered «Английский 20 минут»), or none.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
const H = (id, action) => ({ id, action, min: '2 минуты', anchor: 'fajr', sphere: 'deen', status: 'active', createdAt: '2026-11-20' });
async function run(b, habits, shot) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo|supabase/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate((habits) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang: 'ru', theme: 'light' };
    r.habits = habits; localStorage.setItem('qadam.v1', JSON.stringify(r));
  }, habits);
  await pg.goto(BASE + '/app/?tab=practice'); await wait(1500); const gi = pg.getByRole('button', { name: 'Понятно' }); if (await gi.count()) await gi.first().click();
  await pg.getByText('Текст и перевод смыслов').first().click(); await wait(1500);
  await pg.getByText(/Аль-Фатиха|Al-Fatiha|Открывающая/).first().click();
  await wait(1500);
  await pg.getByRole('button', { name: 'Закончить' }).click(); await wait(500);
  const txt = await pg.locator('.finish-sheet').innerText();
  await pg.screenshot({ path: OUT + shot });
  await ctx.close();
  return txt;
}
(async () => {
  const b = await chromium.launch();
  require('fs').mkdirSync(OUT, { recursive: true });
  let t = await run(b, [H('a', 'Английский 20 минут'), H('q', 'Читать Коран 1 страницу')], 'quran-habit-1.png');
  ok(t.includes('Читать Коран') && !t.includes('Английский'), 'offers the Quran habit, not English');
  t = await run(b, [H('a', 'Английский 20 минут')], 'quran-habit-2.png');
  ok(!t.includes('Английский') && t.includes('Закладка сохранена'), 'no Quran habit: nothing offered');
  // 06.12.2026: a plain read does not tick a memorising habit («Учить суру…»).
  t = await run(b, [H('m', 'Учить суру: 30 минут после Фаджра'), H('a', 'Английский 20 минут')], 'quran-habit-3.png');
  ok(!t.includes('Учить суру') && t.includes('Закладка сохранена'), 'memorising habit is not offered for reading');
  t = await run(b, [H('m', 'Учить суру: 30 минут после Фаджра'), H('q', 'Читать Коран 1 страницу')], 'quran-habit-4.png');
  ok(t.includes('Читать Коран') && !t.includes('Учить суру'), 'reading habit offered, memorising one skipped');
  // 10.12.2026: a plain read does not tick «Смысл одного аята из намаза в день».
  t = await run(b, [H('s', 'Смысл одного аята из намаза в день'), H('q', 'Читать Коран 1 страницу')], 'quran-habit-5.png');
  ok(t.includes('Читать Коран') && !t.includes('Смысл'), 'reading habit offered, meaning one skipped');
  t = await run(b, [H('s', 'Смысл одного аята из намаза в день')], 'quran-habit-6.png');
  ok(!t.includes('Смысл') && t.includes('Закладка сохранена'), 'meaning habit alone is not offered for reading');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
