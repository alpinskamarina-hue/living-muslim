// Run: npx vite preview --port 5199, then node tests/e2e-meaning.cjs [outdir]
// «Смысл аята» (10.12.2026): the habit has its own ayah; «На сегодня» names it, its screen ticks the habit and moves on.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
(async () => {
  const b = await chromium.launch();
  require('fs').mkdirSync(OUT, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo|supabase|everyayah/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang: 'ru', theme: 'light' };
    r.habits = [
      { id: 's', action: 'Смысл одного аята из намаза в день', min: 'прочитать перевод', anchor: 'isha', sphere: 'faith', status: 'active', createdAt: '2026-11-20', study: { s: 1, a: 5, order: true, n: 4 } },
      { id: 'q', action: 'Читать Коран 1 страницу', min: '1 аят', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-11-20' },
    ];
    localStorage.setItem('qadam.v1', JSON.stringify(r));
  });
  await pg.goto(BASE + '/app/?tab=practice'); await wait(1500); const gi = pg.getByRole('button', { name: 'Понятно' }); if (await gi.count()) await gi.first().click();
  await pg.getByText(/Ещё на сегодня/).first().click(); await wait(500);
  const item = pg.getByText('Смысл аята: аль-Фатиха 1:5').first();
  ok(await item.count() > 0, '«На сегодня» names the ayah');
  await pg.screenshot({ path: OUT + 'meaning-1-today.png' });
  await item.click(); await wait(1500);
  ok(await pg.getByText('Смысл аята · 1:5').count() > 0, 'opens the ayah screen');
  ok(await pg.locator('.aym-ayah .ayah-ar').count() > 0, 'shows the ayah text');
  await pg.locator('.aym-note').fill('Сначала поклонение, потом просьба');
  await pg.screenshot({ path: OUT + 'meaning-2-screen.png' });
  const nx = pg.locator('.ai-nudge button[aria-label="Закрыть"]'); if (await nx.count()) await nx.first().click(); await wait(300);
  await pg.getByRole('button', { name: 'Понял смысл ✓' }).click(); await wait(500);
  ok(await pg.getByText('Завтра: аль-Фатиха 1:6').count() > 0, 'next ayah shown');
  await pg.screenshot({ path: OUT + 'meaning-3-done.png' });
  await wait(800);
  const st = await pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
  const h = st.habits.find((x) => x.id === 's');
  const day = Object.keys(st.log).sort().pop();
  ok(h.study.a === 6 && h.study.n === 5, 'study moved to 1:6');
  ok(st.log[day].s === 'done' && !st.log[day].q, 'only the meaning habit is ticked');
  ok(st.ayahNotes['1:5'] === 'Сначала поклонение, потом просьба', 'note saved');
  await ctx.close();
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
