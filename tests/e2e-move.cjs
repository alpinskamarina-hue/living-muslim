// Moving from living-muslim.vercel.app to living-muslim.app: phone data follows the person.
// Both hosts are served from dist/ by request interception; the network is not used.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function file(u) {
  let p = decodeURIComponent(new URL(u).pathname);
  if (p.endsWith('/')) p += 'index.html';
  let f = path.join(DIST, p);
  if (!fs.existsSync(f) && fs.existsSync(f + '/index.html')) f += '/index.html';
  return fs.existsSync(f) ? f : null;
}
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (/^https:\/\/living-muslim\.(app|vercel\.app)\//.test(u) && !u.includes('/api/')) {
      const f = file(u);
      return f ? r.fulfill({ path: f, contentType: types[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
    }
    if (u.includes('/api/') || u.includes('supabase.co')) return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    if (u.startsWith('data:')) return r.continue();
    return r.fulfill({ status: 200, body: '' });
  });
  const old = await ctx.newPage(); old.on('pageerror', (e) => console.log('PAGEERR', e.message)); old.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)));
  // Old address: someone with a week of habits and the helper done.
  await old.goto('https://living-muslim.vercel.app/robots.txt').catch(() => {});
  await old.evaluate(() => {
    const st = { version: 1, habits: [{ id: 'h1', action: 'Читать Коран', min: '1 страница', sphere: 'faith', anchor: 'fajr', status: 'active', createdAt: '2026-11-20' }], log: { '2026-11-30': { h1: 'done' }, '2026-12-01': { h1: 'done' } }, hard: {}, notes: {}, prayers: { '2026-12-01': { fajr: 'ontime' } }, settings: { place: 'Бяла', lat: 43.45, lng: 25.73, method: 'MuslimWorldLeague', madhab: 'hanafi', name: 'Ильгиз', placeBy: 'phone' } };
    localStorage.setItem('qadam.v1', JSON.stringify(st));
    localStorage.setItem('lm.onb', 'done');
    localStorage.setItem('lm.goals', 'x'.repeat(50000));
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: 'u1', token: 't-old', name: 'Ильгиз', circles: [{ code: 'aaa', title: 'Семья' }] }));
    localStorage.setItem('lm.vid', 'old-visitor');
  });
  // New address already has a fresh login from today (the case in the screenshots).
  const nw = await ctx.newPage();
  await nw.goto('https://living-muslim.app/robots.txt').catch(() => {});
  await nw.evaluate(() => {
    localStorage.setItem('qadam.v1', JSON.stringify({ version: 1, habits: [], log: {}, hard: {}, notes: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.3, lng: 4.9 } }));
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: 'u1', token: 't-new', name: 'Ильгиз', circles: [{ code: 'bbb', title: 'Бизнес' }] }));
    localStorage.setItem('lm.auth', 'new-session');
  });
  await nw.close();

  await old.goto('https://living-muslim.vercel.app/app/?tab=goals');
  await old.waitForURL(/^https:\/\/living-muslim\.app\/app\/\?tab=goals$/, { timeout: 15000 });
  ok(true, 'old /app/ opens the new address, same path, link cleaned: ' + old.url());
  await old.waitForTimeout(1500);
  const s = await old.evaluate(() => ({ st: JSON.parse(localStorage.getItem('qadam.v1')), onb: localStorage.getItem('lm.onb'), goals: (localStorage.getItem('lm.goals') || '').length, cloud: JSON.parse(localStorage.getItem('lm.cloud')), auth: localStorage.getItem('lm.auth'), vid: localStorage.getItem('lm.vid'), moved: localStorage.getItem('lm.movedIn') }));
  ok(s.st?.habits?.length === 1 && s.st.settings.place === 'Бяла', 'habits and city came over');
  ok(Object.keys(s.st?.log || {}).length === 2 && s.st.prayers['2026-12-01'], 'marks and prayers came over');
  ok(s.onb && s.onb.includes('done'), 'helper is not shown again');
  ok(s.goals === 50000, 'other sections came over');
  ok(s.cloud.token === 't-new' && s.cloud.circles.map((c) => c.code).join() === 'bbb,aaa', 'new login kept, circles joined');
  ok(s.auth === 'new-session', 'login on the new address kept');
  ok(s.vid !== 'old-visitor', 'visit id not copied');
  ok(Boolean(s.moved), 'move noted');
  await old.waitForTimeout(3000); const body = await old.evaluate(() => document.body.innerText);
  ok(/Fajr|Фаджр/.test(body) && /Бяла/.test(body) && !/Я брат|brother/i.test(body), 'app is open, no newcomer greeting on Today');

  // Later the new address has newer marks; an old link opened again must not undo them.
  await old.evaluate(() => { const st = JSON.parse(localStorage.getItem('qadam.v1')); st.log['2026-12-02'] = { h1: 'done' }; localStorage.setItem('qadam.v1', JSON.stringify(st)); });
  await old.goto('https://living-muslim.vercel.app/');
  await old.waitForURL(/^https:\/\/living-muslim\.app\/(app\/)?$/, { timeout: 15000 });
  ok(true, 'old landing opens the new address: ' + old.url());
  await old.waitForTimeout(800);
  const s2 = await old.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('qadam.v1')).log).length);
  ok(s2 === 3, 'second visit to the old landing does not overwrite newer data');

  // A broken link does not break the app.
  await old.goto('https://living-muslim.app/robots.txt').catch(() => {});
  await old.goto('https://living-muslim.app/app/#lmmove=zBROKEN');
  await old.waitForTimeout(2500);
  ok(!old.url().includes('lmmove') && /\/app\//.test(old.url()), 'broken data link opens the app normally');
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
