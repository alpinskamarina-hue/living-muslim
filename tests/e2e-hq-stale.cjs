// «Старые заготовки» in the Штаб (28.12.2026): a tick only on what can be shipped, «Подготовить» gives the rest to Claude.
// No database needed, the server is played here. Run: npm run build; LM_DIST=$PWD/dist node tests/e2e-hq-stale.cjs
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || path.join(__dirname, '../dist'); const SHOTS = process.env.LM_SHOTS || '';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const MAIL = 'owner@test.dev'; const jwt = `h.${b64({ sub: 'u1', email: MAIL, exp: Math.floor(Date.now() / 1000) + 3600 })}.s`;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/hq' || p.endsWith('/app/')) p = '/app/index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[f.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(5249);
const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
const A = { n: 51, t: 'Учёба: предмет по названию круга', at: ago(35), br: 'claude/a', url: 'https://github.com/x', conf: false, prev: 'https://test.example/' };
const B = { n: 52, t: '«С возвращением»: тёплая шторка после перерыва', at: ago(35), br: 'claude/b', url: 'https://github.com/x', conf: true };
(async () => {
  const br = await chromium.launch(); let stale = [A, B]; const calls = []; let ship = { ok: true, merged: [51], failed: [] };
  const run = async (dark, w) => {
    const ctx = await br.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', locale: 'ru-RU', colorScheme: dark ? 'dark' : 'light' });
    await ctx.route(/supabase\.co/, async (rt) => {
      const u = new URL(rt.request().url()); const send = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.pathname === '/auth/v1/user') return send({ user_metadata: { lm_pw_at: 'x' }, identities: [] });
      if (u.pathname.endsWith('/lm_team_me')) return send({ fresh: true, email: MAIL, name: 'Ильгиз', role: 'super', countries: [], perms: {} });
      if (u.pathname.endsWith('/lm_is_admin')) return send(true);
      if (u.pathname.endsWith('/lm_admin_hakim')) return send({ settings: { stale_prs: stale }, last: [], incidents: [], reports: [], checks: [] });
      return send(null);
    });
    await ctx.route('**/api/**', (r) => {
      const b = r.request().postDataJSON?.() || {}; let out = {};
      if (b.op === 'site_ship') { calls.push(b); if (b.act === 'prep') stale = stale.map((x) => (b.prs.includes(x.n) ? { ...x, prep: new Date().toISOString(), tid: 't' } : x)); if (b.act === 'close') stale = stale.filter((x) => !b.prs.includes(x.n)); out = { ok: true, closed: b.prs }; }
      if (b.op === 'task_ship') { calls.push(b); out = ship; stale = stale.filter((x) => !ship.merged.includes(x.n)).map((x) => (ship.failed.some((f) => f.n === x.n) ? { ...x, conf: true, prep: new Date().toISOString() } : x)); }
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
    });
    await ctx.addInitScript(([t, m, d]) => { localStorage.setItem('lm.theme', d ? 'dark' : 'light'); localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 3e6, user: { id: 'u1', email: m } })); }, [jwt, MAIL, dark]);
    const p = await ctx.newPage(); p.on('pageerror', (e) => ok(false, 'page error ' + e.message)); await p.goto('http://localhost:5249/hq'); await p.locator('.hqx-tabs').waitFor({ timeout: 25000 });
    const box = p.locator('[data-need="claude-stale"]'); await box.waitFor(); if (!(await p.locator('.shp-card').count())) await box.locator('.need-b button').click();
    await p.locator('.shp-card').first().waitFor(); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(400); await p.locator('.shp-card').first().screenshot({ path: `${SHOTS}/stale-${n}.png` }); await p.screenshot({ path: `${SHOTS}/stale-${n}-page.png` }); } };
  try {
    const p = await run(false, 390); const c = p.locator('.shp-card').first();
    ok((await c.locator('input[type=checkbox]').count()) === 1, 'only what is ready has a tick');
    ok(/Сайт с тех пор изменился, надо соединить · 35 дней/.test(await c.innerText()), 'the other says why, 35 дней'); await shot(p, 1);
    await c.locator('text=Подготовить').click(); await c.locator('text=Claude готовит').waitFor();
    ok(calls.at(-1).act === 'prep' && calls.at(-1).prs.join() === '52', '«Подготовить» sends only this one');
    ok(/Передано сегодня в \d\d:\d\d/.test(await c.innerText()) && !(await c.locator('text=Подготовить').count()), 'with Claude: when, and no button'); await shot(p, 2);
    ship = { ok: true, merged: [], failed: [{ n: 51, why: 'сайт с тех пор изменился. Передал Claude, вернётся сюда, когда будет готово', prep: true }] };
    await c.locator('input').check(); await c.locator('text=Выложить отмеченные 1').click(); await p.locator('text=От тебя ничего не нужно').waitFor(); ok((await p.locator('text=Нужно от тебя').count()) === 0, 'all with Claude: not counted as waiting for him');
    ok(!(await c.locator('input').count()) && !(await c.locator('text=Не выложено').count()), 'a new conflict goes to Claude, no dead end'); await shot(p, 3);
    stale = [{ ...B, conf: false, prev: 'https://test.example/', prep: ago(0.1), ready: new Date().toISOString() }]; ship = { ok: true, merged: [52], failed: [] };
    const d = await run(true, 390); const e = d.locator('.shp-card').first();
    ok(/✓ Claude соединил с сайтом сегодня в/.test(await e.innerText()), 'ready: it is back with a tick'); await e.locator('input').check(); await shot(d, 4);
    await e.locator('text=Выложить отмеченные 1').click(); await d.locator('.shp-card').waitFor({ state: 'detached' }); ok(true, 'shipped: the card goes away');
    stale = [B]; const w = await run(false, 1200); await shot(w, 5); await w.locator('.shp-card >> text=Не нужно').click(); await w.locator('.shp-card').waitFor({ state: 'detached' }); ok(calls.at(-1).act === 'close', '«Не нужно» closes one that does not fit');
  } catch (e) { console.error(e.message.slice(0, 900)); fails++; if (SHOTS) for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: SHOTS + '/fail.png' }); } finally { await br.close(); srv.close(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
