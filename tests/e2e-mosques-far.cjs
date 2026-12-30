// No mosque within 3 km (29.12.2026, Ильгиз in a small town): the nearest ones within 50 km; «Мечети рядом» and «Кибла» are two screens.
// The map services are answered here, nothing goes out. Run: npm run build; (node scripts/app-serve.mjs 5270 &); SITE=http://localhost:5270 node tests/e2e-mosques-far.cjs
const { chromium } = require('playwright'); const B = process.env.SITE || 'http://localhost:5270', OUT = process.env.LM_SHOTS || __dirname + '/shots/'; require('fs').mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const AT = { latitude: 42.87, longitude: 27.89 }, node = (id, name, dlat) => ({ type: 'node', id, lat: AT.latitude + dlat, lon: AT.longitude, tags: { name } });
(async () => {
  const br = await chromium.launch();
  const open = async (lang, go, places) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: lang, geolocation: AT, permissions: ['geolocation'], serviceWorkers: 'block' }); const asked = [];
    await c.route(/maps\.g|googleapis\.com\/maps/, (r) => r.abort());
    await c.route(/overpass/, (r) => { const m = +/around%3A(\d+)/.exec(r.request().url())[1]; asked.push(m); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ elements: places(m) }) }); });
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.asked = asked;
    await p.addInitScript(([lang]) => { const s = localStorage; if (s.getItem('lm.onb')) return; for (const [k, v] of Object.entries({ 'lm.consent': 'no', 'lm.onb': 'done', 'lm.ai.hint': '1', 'lm.installHide': String(Date.now() + 9e11), 'qadam.v1': JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Бяла', lat: 42.87, lng: 27.89, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'm', path: 'steady', onboarded: true, lang, theme: 'light' } }) })) s.setItem(k, v); }, [lang]);
    p.enter = async () => { await p.goto(`${B}/app/?tab=services${lang === 'en' ? '&lang=en' : ''}`); await p.locator('section[data-cat="pray"] .svt-sm', { hasText: { mosques: /Мечети|Mosques/, qibla: /Кибла|Qibla/ }[go] }).click(); await p.locator('.svs-cta .svs-b1').click(); await p.locator('.sess-top').waitFor(); }; await p.enter(); return p;
  };
  const far = [node(1, 'Дальняя', 0.4), node(2, 'Ближняя', 0.2), node(3, 'За 60 км', 0.55), ...[4, 5, 6, 7].map((i) => node(i, `М${i}`, 0.3 + i / 100))];
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await Promise.all([
    (async () => {
      const p = await open('ru', 'mosques', (m) => (m > 10000 ? far : [])); await p.locator('.mq-row').first().waitFor(); const t = await p.locator('.sess').innerText();
      ok(await p.locator('.mq-row').count() === 5 && /^\D*1\s+Ближняя/.test(await p.locator('.mq-row').first().innerText()), 'five nearest, the closest first'); ok(/Вот ближайшие к тебе/.test(t) && /22,2 км/.test(t) && !/За 60/.test(t), 'says so, with the distance');
      ok(!/Кибла/.test(t), 'no «Кибла» on this screen'); ok(await p.locator('.mq-route').first().getAttribute('href').then((h) => /travelmode=driving/.test(h)), 'the route is by car'); ok(await wide(p) <= 0 && !p.errs.length, `fits, no errors ${p.errs[0] || ''}`); await p.screenshot({ path: `${OUT}mosques-far.png` });
      const n = p.asked.length; await p.enter(); await p.locator('.mq-row').first().waitFor(); ok(p.asked.length === n, 'the second time from the phone, nobody is asked');
    })(),
    (async () => { const p = await open('ru', 'mosques', (m) => [node(9, 'Рядом', 0.01)]); await p.locator('.mq-row').first().waitFor(); await p.waitForTimeout(400); ok(p.asked.every((m) => m < 5000) && !/ближайшие к тебе/.test(await p.locator('.sess').innerText()), 'one within 3 km: nothing further is looked for'); })(),
    (async () => { const p = await open('ru', 'mosques', () => []); await p.getByText('В радиусе 50 км мечетей на карте нет').waitFor(); ok(true, 'none within 50 km: says it'); })(),
    (async () => { const p = await open('en', 'mosques', (m) => (m > 10000 ? [node(2, 'Near', 0.2)] : [])); await p.locator('.mq-row').first().waitFor(); const t = await p.locator('.sess').innerText(); ok(!/[а-яё]/i.test(t), 'English ' + (/[^\n]*[а-яё][^\n]*/i.exec(t) || [''])[0]); })(),
    (async () => { const p = await open('ru', 'qibla', () => []); ok(!/Мечети рядом/.test(await p.locator('.sess').innerText()) && await p.locator('.sess .seg').count() === 0, '«Кибла» stands alone'); })(),
  ]);
  await br.close(); console.log(bad ? `${bad} failed` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
