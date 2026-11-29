// Run: npm run build, npx vite preview --port 5191, then node tests/e2e-autoplace.cjs [outdir]
// Auto place: >10 km moves city + times with a header line; >80 km offers Safar; switch off = no change.
const { chromium } = require('playwright');
const BASE = 'http://localhost:5191';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };
const AMS = { place: 'Амстердам', lat: 52.3676, lng: 4.9041 };
async function page(b, at, settings = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.setGeolocation({ latitude: at.lat, longitude: at.lng, accuracy: 20 });
  await ctx.route(/nominatim\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ address: { city: at.city } }) }));
  await ctx.route(/overpass|open-meteo/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 8000 });
  await pg.evaluate(([s]) => {
    const raw = JSON.parse(localStorage.getItem('qadam.v1') || 'null');
    localStorage.setItem('lm.onb', 'done');
    if (raw) { raw.settings = { ...raw.settings, ...s }; localStorage.setItem('qadam.v1', JSON.stringify(raw)); }
    localStorage.removeItem('lm.place.at');
  }, [{ ...AMS, ...settings }]);
  await ctx.grantPermissions(['geolocation'], { origin: BASE });
  await pg.reload();
  return { ctx, pg };
}
const settings = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')).settings);
(async () => {
  const b = await chromium.launch();
  // 1. Almere, 25 km: moves by itself, header says so.
  let { ctx, pg } = await page(b, { lat: 52.3508, lng: 5.2647, city: 'Алмере' });
  await pg.locator('.placed').waitFor({ timeout: 8000 });
  ok((await pg.locator('.placed').innerText()).includes('Время намаза: Алмере'), 'header line «Время намаза: Алмере»');
  await wait(600); await pg.screenshot({ path: OUT + 'ap-1-header.png' });
  let s = await settings(pg);
  ok(s.place === 'Алмере' && Math.abs(s.lat - 52.3508) < 0.01, 'settings moved to Almere');
  await wait(5000);
  ok(!(await pg.locator('.placed').count()), 'header line goes away');
  await ctx.close();
  // 2. 3 km away: nothing.
  ({ ctx, pg } = await page(b, { lat: 52.38, lng: 4.94, city: 'Амстердам' }));
  await wait(4000);
  ok(!(await pg.locator('.placed').count()) && (await settings(pg)).lat === AMS.lat, 'under 10 km: nothing changes');
  await ctx.close();
  // 3. Paris: offer Safar, home stays.
  ({ ctx, pg } = await page(b, { lat: 48.8566, lng: 2.3522, city: 'Париж' }));
  await pg.locator('.place-ask').waitFor({ timeout: 8000 });
  ok((await pg.locator('.place-ask').innerText()).includes('Париж'), 'far offer names Paris');
  ok((await settings(pg)).place === 'Амстердам', 'home not moved while asking');
  await wait(600); await pg.screenshot({ path: OUT + 'ap-2-far.png' });
  await pg.locator('.place-ask button', { hasText: 'Включить «Сафар»' }).click();
  await wait(800);
  await pg.screenshot({ path: OUT + 'ap-3-safar.png' });
  await pg.locator('button', { hasText: 'Начать поездку' }).click();
  await wait(800);
  const st = await pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
  ok(st.trip && st.trip.place === 'Париж' && st.settings.place === 'Амстердам', 'trip started in Paris, home kept');
  await ctx.close();
  // 4. Switch off: Almere does not move.
  ({ ctx, pg } = await page(b, { lat: 52.3508, lng: 5.2647, city: 'Алмере' }, { autoPlace: false }));
  await wait(4000);
  ok((await settings(pg)).place === 'Амстердам', 'switch off: place stays');
  await ctx.close();
  // 5. Saved as «Моё место» at the same spot: gets the city name, no move needed.
  ({ ctx, pg } = await page(b, { lat: 52.3510, lng: 5.2650, city: 'Алмере' }, { place: 'Моё место', lat: 52.3508, lng: 5.2647 }));
  await pg.locator('.placed').waitFor({ timeout: 8000 });
  ok((await settings(pg)).place === 'Алмере', '«Моё место» renamed to Алмере');
  await ctx.close();
  // 6. Nominatim down: our list still names it.
  ({ ctx, pg } = await page(b, { lat: 52.3510, lng: 5.2650, city: '' }, { place: 'Моё место', lat: 52.3508, lng: 5.2647 }));
  await pg.locator('.placed').waitFor({ timeout: 8000 });
  ok((await settings(pg)).place === 'Алмере', 'fallback list names Алмере');
  await ctx.close();
  await b.close();
  console.log('ALL OK');
})().catch((e) => { console.error(e); process.exit(1); });
