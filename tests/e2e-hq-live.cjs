// Штаб → «Аналитика» after visits-live.sql: living people, «Не люди», countries by the network and by the clock; the old
// answer of the server (no «live») still shows. The server is faked. Run: npm run build, then node tests/e2e-hq-live.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'hq-live') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const day = (i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
const kn = (o) => Object.entries(o).map(([k, n]) => ({ k, n }));
const old = { from: day(6), days: 7, ccs: null, super: true, mine: null, visitors: 110, visitors_prev: 80, app: 64, new_visitors: 90, returning: 21, active7: 64, accounts: 12, accounts_prev: 6, accounts_total: 42, mails: 9, guests_total: 20, news_total: 7,
  series: [54, 52, 66, 80, 84, 62, 82].map((v, i) => ({ d: day(6 - i), v, l: [38, 30, 46, 52, 60, 44, 56][i], s: i % 3 })),
  countries: [['DE', 26, 22], ['NL', 22, 17], ['UA', 15, 13], ['KZ', 14, 9], ['GB', 11, 8], ['US', 8, 2]].map(([k, n, l]) => ({ k, n, l })),
  cities: kn({ 'Berlin, DE': 9 }), refs: kn({ direct: 40, 'l.threads.com': 30 }), devices: kn({ mobile: 95, desktop: 15 }), langs: kn({ ru: 80, en: 20 }), sections: kn({ quran: 20 }), services: kn({ prayer: 18 }) };
const now = { ...old, live: 76, live_prev: 60, accounts_ok: 9, bots: { n: 96, why: kn({ wave: 61, fb: 14, dc: 11, robot: 7, me: 2, test: 1 }), places: kn({ 'Washington, US': 52, 'Roanoke, US': 21 }) },
  tz: { n: 70, vpn: 23, rows: [{ k: 'RU', n: 19, i: 2 }, { k: 'DE', n: 14, i: 22 }, { k: 'UA', n: 13, i: 13 }, { k: 'NL', n: 10, i: 17 }] } };

// «Сейчас в приложении» (supabase/online.sql): null = before the SQL.
const H = Math.floor(Date.now() / 36e5) * 36e5;
const online = { n: 7, site: 3, last: new Date(Date.now() - 30000).toISOString(), secs: kn({ today: 3, quran: 2, circle: 1, arabic: 1 }), countries: kn({ DE: 3, NL: 2, KZ: 2 }), hours: [4, 2, 1, 2, 3, 2, 4, 6, 4, 3, 5, 9, 6, 4, 7].map((n, i) => ({ h: new Date(H - (14 - i) * 36e5).toISOString(), n })) };

(async () => {
  await new Promise((r) => srv.listen(5198, r));
  const b = await chromium.launch();
  const open = async (st, vp, on = online) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.addInitScript(() => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })));
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url();
      const body = u.endsWith('lm_hq_stats') ? st : u.endsWith('lm_hq_online') ? on : u.endsWith('lm_team_me') ? { role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] } : null;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto('http://localhost:5198/hq?v=stats'); await p.locator('.hqx-st-tiles').waitFor({ timeout: 15000 }); await p.waitForTimeout(400); return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  let p = await open(now, { width: 390, height: 844 });
  ok((await p.locator('.hqx-st-hero b').innerText()) === '76' && (await p.locator('.hqx-st-tiles').innerText()).includes('34'), 'living 76, only opened 34');
  ok(await wide(p), 'phone: nothing sticks out'); await p.screenshot({ path: OUT + '1-obzor.png', fullPage: true });
  await p.locator('.hqx-st-tile.go').click();
  ok((await p.locator('.hqx-body').innerText()).includes('Пачки одинаковых заходов') && await p.locator('.hqx-st-hero').count() === 0, '«Не люди» opens'); ok(await wide(p), 'phone: fits');
  await p.screenshot({ path: OUT + '2-ne-lyudi.png', fullPage: true });
  await p.locator('.hqx-st-back').click(); ok(await p.locator('.hqx-st-hero').count() === 1, 'back to the overview');
  await p.locator('.hqx-st-more').click(); await p.locator('.hqx-st-seg button').nth(1).click();
  const t = await p.locator('.hqx-body').innerText(); ok(/Россия[\s\S]*по интернету: 2[\s\S]*19/.test(t) && t.includes('23'), 'Russia by the clock, VPN 23'); ok(await wide(p), 'phone: fits');
  await p.screenshot({ path: OUT + '3-strany.png', fullPage: true }); ok(!p.errs.length, 'no page errors ' + p.errs);
  await p.locator('.hqx-st-back').click(); ok((await p.locator('button.hqx-st-now').innerText()).replace(/\s+/g, ' ') === 'Сейчас в приложении 7 и ещё 3 на сайте', 'now: 7 in the app, 3 on the site');
  await p.locator('button.hqx-st-now').click(); const o = await p.locator('.hqx-body').innerText();
  ok(/Пик сегодня\s+\d/.test(o) && o.includes('Коран') && o.includes('Германия') && await p.locator('.hqx-st-chart > div').count() === 24 && await p.locator('.hqx-st-hero').count() === 0, 'now: sections, countries, peak, 24 hours'); ok(await wide(p), 'phone: fits');
  await p.screenshot({ path: OUT + '5-seychas.png', fullPage: true }); await p.locator('.hqx-st-back').click(); ok(await p.locator('.hqx-st-hero').count() === 1 && !p.errs.length, 'back to the overview');
  p = await open(now, { width: 390, height: 844 }, { ...online, n: 0, site: 0, last: new Date(Date.now() - 12 * 60000).toISOString(), secs: [], countries: [] });
  ok((await p.locator('.hqx-st-now').innerText()).includes('последний был 12 минут назад'), 'nobody: an honest zero'); await p.screenshot({ path: OUT + '6-nikogo.png' });
  await p.locator('.hqx-st-now').click(); ok(!p.errs.length && !(await p.locator('.hqx-body').innerText()).includes('Из каких стран'), 'nobody: the page opens too');
  p = await open(now, { width: 390, height: 844 }, null); ok(await p.locator('.hqx-st-now').count() === 0 && !p.errs.length, 'before online.sql: no card');
  p = await open({ ...now, tz: { n: 0, vpn: 0, rows: [] } }, { width: 1280, height: 850 }); await p.screenshot({ path: OUT + '4-laptop.png' }); ok(await wide(p) && !p.errs.length, 'laptop');
  p = await open(old, { width: 390, height: 844 }); ok(await p.locator('.hqx-st-hero').count() === 0 && (await p.locator('.hqx-st-tiles').innerText()).includes('110') && !p.errs.length, 'before the SQL: the old numbers');
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
