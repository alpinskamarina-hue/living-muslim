// The bubble of the assistant on the landing never lies on the sign-up form (02.01.2027).
// Run: npm run build; node tests/e2e-guest-bubble.cjs   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5248, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
async function one(br, n, dev, lang) {
  const ctx = await br.newContext(dev ? { ...devices[dev], defaultBrowserType: undefined } : { viewport: { width: 1366, height: 768 } });
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return u.hostname !== 'localhost' ? rt.abort() : u.pathname.startsWith('/api/') ? rt.fulfill({ json: {} }) : rt.continue(); });
  // a second visit: the meeting is over, so the bubble speaks; long pauses are eight times shorter
  await ctx.addInitScript(() => { localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.ga', 'no'); const s = setTimeout; window.setTimeout = (f, ms, ...a) => s(f, ms >= 2500 ? ms / 8 : ms, ...a); });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  const at = () => pg.evaluate(() => { const b = document.querySelector('.lmg-nudge')?.getBoundingClientRect(); return { up: !!b, on: !!b && [...document.querySelectorAll('.js-signup')].some((f) => { const r = f.getBoundingClientRect(); return r.width && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom; }) }; });
  const shot = async (k) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.screenshot({ path: path.join(SHOT, `${n}-${k}.png`) }); } };
  await pg.goto(`http://localhost:${PORT}/?home${lang === 'en' ? '&lang=en' : ''}`);
  await pg.locator('.lmg-dot').waitFor({ timeout: 15000 }); await pg.waitForTimeout(1600); await shot('1-open');
  ok(!(await at()).on, `${n}: opened, the form is free, «1» on the button`);
  await pg.evaluate(() => scrollTo({ top: scrollY + document.querySelector('.js-signup').getBoundingClientRect().bottom, behavior: 'instant' }));
  await pg.locator('.lmg-nudge').waitFor({ timeout: 10000 }); await pg.waitForTimeout(1500); await shot('2-below'); ok(!(await at()).on, `${n}: past the form the bubble speaks`);
  await pg.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await pg.waitForTimeout(400); ok(!(await at()).on, `${n}: back to the form, it gives way`);
  await pg.locator('.js-signup [name=email]').first().click(); await pg.waitForTimeout(300); await shot('3-typing');
  ok(!(await at()).up && await pg.locator('.lmg-dot').count() === 1, `${n}: the email is being written, no bubble, «1» stays`);
  ok(!errs.length, `${n}: no errors ${errs}`); await ctx.close();
}
(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch();
  await Promise.all([['phone ru', 'iPhone 13', 'ru'], ['phone en', 'iPhone 13', 'en'], ['small en', 'iPhone SE', 'en'], ['laptop en', null, 'en']].map((a) => one(br, ...a).catch((e) => ok(false, `${a[0]}: ${String(e).slice(0, 200)}`))));
  await br.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
