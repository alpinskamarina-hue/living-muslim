// Run: npm run build, npx vite preview --port 5191, then node tests/e2e-ipplace.cjs [outdir]
// A new person never starts in Amsterdam: the city comes roughly from the internet (/api/hit?ip=1),
// the helper says it is a guess, the phone's location replaces it; denied location explains how to allow it.
const { chromium } = require('playwright');
const BASE = 'http://localhost:5191';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
async function fresh(b, { geo, ip }) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', timezoneId: 'Europe/Moscow' });
  if (geo) { await ctx.setGeolocation({ latitude: geo.lat, longitude: geo.lng, accuracy: 20 }); await ctx.grantPermissions(['geolocation'], { origin: BASE }); }
  await ctx.route(/nominatim\.openstreetmap\.org/, (r) => {
    const u = new URL(r.request().url()); const lat = Number(u.searchParams.get('lat'));
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ address: { city: lat > 55 ? 'Москва' : 'Алмере' } }) });
  });
  await ctx.route(/overpass|open-meteo/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/\/api\/hit\?ip=1/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ip ? { ok: true, ...ip } : { ok: false }) }));
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/app/');
  return { ctx, pg };
}
const settings = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1') || '{}').settings || {});
async function openStep1(pg) {
  await pg.locator('.onb button', { hasText: 'Я брат' }).click();
  await wait(400);
  await pg.locator('.onb .onb-go.wide').click();
  await pg.locator('.onb-sheet').waitFor();
}
(async () => {
  const b = await chromium.launch();
  // 1. Location not allowed, internet says Moscow: Today and the helper say Moscow, not Amsterdam.
  let { ctx, pg } = await fresh(b, { ip: { lat: 55.75, lng: 37.62, city: 'Moscow', country: 'RU' } });
  await pg.waitForFunction(() => JSON.parse(localStorage.getItem('qadam.v1') || '{}').settings?.placeBy === 'ip', null, { timeout: 10000 });
  let s = await settings(pg);
  ok(s.place === 'Москва' && s.placeBy === 'ip', 'new person: city from the internet = Москва');
  await openStep1(pg);
  await wait(500);
  let txt = await pg.locator('.onb-sheet').innerText();
  ok(txt.includes('Похоже, ты в городе Москва') && !txt.includes('Амстердам'), 'helper: «Похоже, ты в городе Москва», no Amsterdam');
  await pg.screenshot({ path: OUT + 'ip-1-guess.png' });
  // Phone location is denied: explains how to allow, offers the internet guess.
  await pg.locator('.onb-sheet button', { hasText: 'Определить по телефону' }).click();
  await pg.locator('.onb-sheet', { hasText: 'Браузер не дал доступ' }).waitFor({ timeout: 15000 });
  txt = await pg.locator('.onb-sheet').innerText();
  ok(txt.includes('Москва. Это верно?'), 'denied: explains and asks «Москва, верно?»');
  await pg.screenshot({ path: OUT + 'ip-2-denied.png' });
  await pg.locator('.onb-sheet button', { hasText: 'Москва, верно' }).last().click();
  await pg.locator('.onb-sheet', { hasText: 'А мазхаб?' }).waitFor();
  ok((await settings(pg)).placeBy === 'me', 'confirmed by hand');
  await ctx.close();

  // 2. Location allowed (Almere), internet says Amsterdam: the phone wins, button works.
  ({ ctx, pg } = await fresh(b, { geo: { lat: 52.3508, lng: 5.2647 }, ip: { lat: 52.37, lng: 4.9, city: 'Amsterdam' } }));
  await pg.waitForFunction(() => JSON.parse(localStorage.getItem('qadam.v1') || '{}').settings?.placeBy, null, { timeout: 10000 });
  s = await settings(pg);
  ok(s.place === 'Алмере' && s.placeBy === 'phone', 'allowed: city from the phone = Алмере');
  await openStep1(pg);
  await wait(500);
  txt = await pg.locator('.onb-sheet').innerText();
  ok(txt.includes('считается для города Алмере'), 'helper names Алмере');
  await pg.screenshot({ path: OUT + 'ip-3-phone.png' });
  await ctx.close();

  // 3. Nothing known (no internet guess, location denied): no city named, «Выбрать город».
  ({ ctx, pg } = await fresh(b, { ip: null }));
  await wait(2500);
  await openStep1(pg);
  await wait(800);
  txt = await pg.locator('.onb-sheet').innerText();
  ok(!txt.includes('Амстердам') && txt.includes('Выбрать город'), 'unknown: no Amsterdam, «Выбрать город»');
  await pg.screenshot({ path: OUT + 'ip-4-unknown.png' });
  await ctx.close();
  await b.close();
  console.log('ALL OK');
})().catch((e) => { console.error(e); process.exit(1); });
