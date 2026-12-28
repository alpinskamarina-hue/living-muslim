// «Поставить на телефон» (28.12.2026): the right steps for every phone, the way out of Instagram, the landing button, the manifests.
// Run: npm run build; node tests/e2e-install.cjs   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5241, BASE = `http://localhost:${PORT}`, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/en/') p = '/'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)', A = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko)';
const UA = {
  i27: `${I} Version/27.0 Mobile/15E148 Safari/604.1`, i26: `${I} Version/26.1 Mobile/15E148 Safari/604.1`, i18: `${I} Version/18.5 Mobile/15E148 Safari/604.1`,
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  chrome: `${I} CriOS/143.0 Mobile/15E148 Safari/604.1`, ig: `${I} Mobile/22H20 Instagram 410.0.0.0 (iPhone17,1; iOS 26_1; ru_RU)`, fb: `${I} Mobile/22H20 [FBAN/FBIOS;FBAV/540.0]`,
  andr: `${A} Chrome/143.0.0.0 Mobile Safari/537.36`, igA: `${A} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 410.0.0.0 Android`,
};
(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const br = await chromium.launch();
  const open = async (ua, url, { locale = 'ru-RU', dark = false, w = ua === 'ipad' ? 820 : 390, h = ua === 'ipad' ? 1180 : 760, ls = {}, desk = false } = {}) => {
    const ctx = await br.newContext({ userAgent: UA[ua], viewport: { width: w, height: h }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: !desk, hasTouch: !desk, locale, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return u.hostname !== 'localhost' ? (/supabase/.test(u.hostname) ? rt.fulfill({ status: 200, contentType: 'application/json', body: 'null' }) : rt.abort()) : u.pathname.startsWith('/api/') ? rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) : rt.continue(); });
    await ctx.addInitScript((x) => { for (const k in x) localStorage.setItem(k, x[k]); }, ls);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    if (ua === 'ipad') await pg.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    await pg.goto(BASE + url); await pg.waitForLoadState('load');
    return { pg, errs, end: () => ctx.close(), text: () => pg.locator('#lm-inst').innerText().catch(() => ''), shot: async (n) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.waitForTimeout(300); await pg.screenshot({ path: path.join(SHOT, n + '.png') }); } } };
  };
  const cases = [
    async () => { for (const [ua, words, n] of [['i27', /три полоски слева/, 3], ['i26', /три точки справа/, 3], ['i18', /«Поделиться» внизу/, 2], ['ipad', /вверху справа/, 2]]) {
      const a = await open(ua, '/'); await a.shot(`${ua}-hero`); await a.pg.click('.hero-inst'); const t = await a.text();
      ok(words.test(t) && await a.pg.locator('#lm-inst li').count() === n, `${ua}: its own steps`);
      const fit = await a.pg.evaluate(() => { const s = document.querySelector('#lm-inst .li-sh'), r = s.getBoundingClientRect(); return s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth && r.top >= 0 && r.bottom <= innerHeight; }); ok(fit, `${ua}: the whole sheet is on the screen`);
      const x = await a.pg.evaluate(() => { const r = document.querySelector('#lm-inst .li-ar svg').getBoundingClientRect(); return (r.left + r.width / 2) / innerWidth; });
      ok({ i27: x > .15 && x < .35, i26: x > .85, i18: Math.abs(x - .5) < .02, ipad: x > .9 }[ua], `${ua}: the arrow points at the real button (${x.toFixed(2)})`);
      await a.shot(ua); await a.pg.keyboard.press('Escape'); ok(!await a.pg.locator('#lm-inst').count() && !a.errs.length, `${ua}: closes, no errors ${a.errs}`); await a.end(); } },
    async () => { const a = await open('i27', '/', { w: 320, h: 568 }); await a.pg.click('.hero-inst'); await a.shot('small'); ok(await a.pg.evaluate(() => { const s = document.querySelector('#lm-inst .li-sh'); return s.getBoundingClientRect().top >= 0 && s.scrollWidth <= s.clientWidth; }), 'small phone: nothing cut off'); await a.end(); },
    async () => { const a = await open('i26', '/en/', { locale: 'en-GB', dark: true }); await a.pg.click('.hero-inst'); ok(/three dots/.test(await a.text()) && !/[а-я]/i.test(await a.text()), 'English steps, no Russian'); ok(/manifest\.en/.test(await a.pg.getAttribute('link[rel=manifest]', 'href')), 'English manifest'); await a.shot('en-dark'); await a.end(); },
    async () => { const a = await open('chrome', '/'); await a.pg.click('.hero-inst'); ok(/Скопировать ссылку/.test(await a.text()), 'Chrome on iPhone: the link for Safari'); await a.shot('chrome'); await a.end(); },
    async () => { for (const [ua, name, btn] of [['ig', 'Instagram', 'Открыть в Safari'], ['fb', 'Facebook', 'Открыть в Safari'], ['igA', 'Instagram', 'Открыть в браузере']]) {
      const a = await open(ua, '/'); const s = a.pg.locator('#lm-tg'); await s.waitFor(); const t = await s.innerText(); ok(t.includes(`Это браузер ${name}`) && t.includes(btn), `${ua}: the strip`); await a.shot(`${ua}-strip`);
      await s.getByRole('button', { name: btn }).click(); await a.pg.waitForTimeout(2300);
      ok(/не отпустил сам/.test(await a.text()) && /install=1/.test(a.pg.url()) && !await a.pg.locator('.lmm').count(), `${ua}: by hand, and the address carries the steps`); await a.shot(`${ua}-hand`); await a.end(); } },
    async () => { const a = await open('ig', '/'); await a.pg.click('.hero-inst'); ok(/Отсюда приложение не поставить/.test(await a.text()), 'Instagram: the button leads out'); await a.end(); },
    async () => { const a = await open('i27', '/?install=1'); await a.pg.waitForTimeout(4500); ok(/три полоски/.test(await a.text()) && !/install/.test(a.pg.url()), '?install=1: the steps by themselves'); ok(!await a.pg.locator('.lmm').count(), 'the meeting does not cover them'); await a.end(); },
    async () => { const a = await open('i27', '/?install=1', { ls: { 'lm.signup': '{}' } }); await a.pg.waitForURL(/\/app\//); await a.pg.locator('#lm-inst').waitFor(); ok(true, 'someone who was here before: the steps in the app'); await a.pg.waitForTimeout(4000); ok(await a.pg.locator('#lm-inst').count() === 1, '…and they stay'); ok(await a.pg.evaluate(() => [...document.querySelectorAll('#lm-inst .li-pic')].every((p) => p.firstChild.offsetWidth > p.offsetWidth * .85)), 'the pictures keep their shape in the app'); await a.shot('app'); await a.end(); },
    async () => { const a = await open('andr', '/'); await a.pg.click('.hero-inst'); ok(/меню браузера/.test(await a.text()), 'Android without the window: the menu'); await a.shot('andr-menu');
      await a.pg.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
      await a.pg.locator('#lm-inst .li-go').click(); await a.pg.waitForTimeout(200); ok(await a.pg.evaluate(() => window.asked === 1) && !await a.pg.locator('.js-install').count(), 'Android: the system window, then the buttons go'); await a.end(); },
    async () => { const a = await open('andr', '/', { w: 1280, h: 800, desk: true }); ok(!await a.pg.locator('.hero-inst').isVisible(), 'computer: no button in the hero'); await a.end(); },
    async () => { const m = ['manifest', 'manifest.en'].map((n) => JSON.parse(fs.readFileSync(`${ROOT}/${n}.webmanifest`, 'utf8'))); ok(m.every((x) => x.id === '/app/' && x.start_url === '/app/' && x.screenshots.length === 3 && x.screenshots.every((s) => fs.existsSync(ROOT + s.src))), 'manifests: one app, pictures in place'); },
  ];
  await Promise.all(cases.map((f) => f().catch((e) => ok(false, String(e).slice(0, 300)))));
  await br.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
