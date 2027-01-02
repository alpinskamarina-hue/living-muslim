// «Входить без письма?» (02.01.2027): who came back by a code is offered Google or a password; twice at most; nobody else.
// Run: npm run build; node tests/e2e-easy-in.cjs [part…]   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5247, BASE = `http://localhost:${PORT}`, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const ID = 'a0000000-0000-4000-8000-000000000002', MAIL = 'umar@mail.com';
const jwt = (how, at) => `${b64({ alg: 'none' })}.${b64({ sub: ID, email: MAIL, exp: now() + 3600, amr: [{ method: how, timestamp: at }], user_metadata: { name: 'Умар' }, app_metadata: { provider: 'email' } })}.x`;
const LSID = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];

/** A phone that has just signed in. how: the way; ago: seconds since; confirmed: seconds since the first code of the account. */
async function phone(br, { how = 'otp', ago = 5, confirmed = 5 * 86400, ids = ['email'], meta = {}, me = 'm', dark = false, locale = 'ru-RU', small = false, tg = false, fresh = false, guest = false } = {}) {
  const ctx = await br.newContext({ ...devices[small ? 'iPhone SE' : 'iPhone 13'], defaultBrowserType: undefined, locale, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const at = now() - ago;
  const s = { ids, meta: { ...meta }, puts: [], errs: [], link: '', logout: 0, pwdone: null, persist: 0, gets: 0, at };
  await ctx.route('**/*', async (rt) => {
    const u = new URL(rt.request().url()), body = () => JSON.parse(rt.request().postData() || '{}');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const j = (b, st = 200) => rt.fulfill({ status: st, headers: H, contentType: 'application/json', body: JSON.stringify(b) });
    if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    if (u.pathname === '/api/invest') { if (/pwdone/.test(u.search)) s.pwdone = body(); return j({ created_at: new Date(Date.now() - confirmed * 1000).toISOString(), fresh, sent: false }); }
    if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? j({}) : rt.continue();
    if (/identities\/authorize/.test(u.pathname)) { s.link = u.search; return j({ url: 'https://accounts.google.com/authorize' }); }
    if (u.hostname === 'accounts.google.com') return rt.fulfill({ status: 200, contentType: 'text/html', body: 'google' });
    if (/auth\/v1\/logout/.test(u.pathname)) { s.logout++; return j({}); }
    if (/auth\/v1\/user$/.test(u.pathname)) {
      if (rt.request().method() === 'PUT') { const b = body(); s.puts.push(b); Object.assign(s.meta, b.data); return j({ id: ID }); }
      s.gets++;
      return j({ id: ID, email: MAIL, email_confirmed_at: new Date(Date.now() - confirmed * 1000).toISOString(), last_sign_in_at: new Date(at * 1000).toISOString(), user_metadata: s.meta, app_metadata: { providers: s.ids }, identities: s.ids.map((p) => ({ provider: p, identity_id: p, identity_data: { email: MAIL } })) });
    }
    if (/rpc\/lm_claim$/.test(u.pathname)) return j({ uid: ID, token: 't', name: 'Умар', same: true });
    if (/supabase\.co/.test(u.hostname)) return j(/rpc\/lm_(circles|inbox)$/.test(u.pathname) ? [] : null);
    return rt.abort();
  });
  if (tg) await ctx.addInitScript(() => { window.TelegramWebviewProxy = {}; });
  await ctx.addInitScript((x) => {
    if (location.hostname !== 'localhost') return;
    navigator.storage.persisted = async () => false; navigator.storage.persist = async () => { localStorage.setItem('t.persist', '1'); return true; };
    if (x.guest || localStorage.getItem('t.once')) return; localStorage.setItem('t.once', '1');
    localStorage.setItem('qadam.v1', JSON.stringify({ version: 1, habits: [], log: {}, prayers: {}, notes: {}, sessions: [], books: [], goals: [], settings: { name: 'Умар', me: x.me, theme: x.dark ? 'dark' : 'light', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', method: 'MuslimWorldLeague', madhab: 'shafi' } }));
    localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem(x.key, JSON.stringify({ uid: x.id, token: 't', name: 'Умар', circles: [] }));
  }, { me, dark, key: LSID, id: ID, guest });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => s.errs.push(String(e)));
  const enter = async (h = how, t = at) => { await pg.goto('about:blank'); await pg.goto(`${BASE}/app/#access_token=${jwt(h, t)}&refresh_token=r1&expires_in=3600`); };
  if (guest) await pg.goto(`${BASE}/app/?go=login`); else await enter();
  const shot = async (n) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.waitForTimeout(600); await pg.screenshot({ path: path.join(SHOT, n + '.png') }); } };
  return { pg, s, shot, enter };
}
/** «С возвращением» first, then the offer. */
async function offer(pg) {
  const w = pg.locator('.rg-wbox .pri-btn'); await w.waitFor({ timeout: 15000 });
  const early = await pg.locator('.ez').count(); await pg.waitForTimeout(2600);
  ok(!early && !(await pg.locator('.ez').count()), 'not over «С возвращением»');
  await w.click(); await pg.locator('.ez').waitFor({ timeout: 8000 });
}
const quiet = async (name, br, o) => {
  const { pg, s } = await phone(br, o); await pg.locator('.rg-wbox .pri-btn').waitFor({ timeout: 15000 });
  const w = pg.locator('.rg-wbox .pri-btn'); if (await w.count()) await w.click(); await pg.waitForTimeout(4000);
  ok(!s.errs.length && !(await pg.locator('.ez').count()) && !s.puts.some((p) => 'lm_easy' in (p.data || {})), `not asked: ${name}`); await pg.context().close();
};

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch();
  const runs = {
    async password() {
      const { pg, s, shot } = await phone(br); await offer(pg); await shot('1-ask');
      ok(/Ты снова вошёл по коду/.test(await pg.textContent('.ez')) && s.meta.lm_easy === 1, 'asked, and counted in the account');
      ok(await pg.evaluate(() => localStorage.getItem('t.persist') === '1'), 'the browser is asked to keep the data');
      await pg.click('.ez-pw'); const box = pg.locator('.em-sheet input[type=checkbox]'); await box.waitFor(); await shot('2-password');
      ok(!(await box.isChecked()) && !(await pg.locator('.em-code').count()), 'no second code, other devices stay by default');
      const f = pg.locator('.em-sheet input:not([type=checkbox]):visible'); await f.nth(0).fill('Long-word-77'); await f.nth(1).fill('Long-word-77');
      await pg.click('.em-sheet .pri-btn'); await pg.locator('.ez-ok').waitFor(); await shot('3-done');
      ok(/Пароль сохранён/.test(await pg.textContent('.ez')) && s.puts.some((p) => p.password && p.data.lm_pw_at), 'the password is saved');
      ok(s.logout === 0 && s.pwdone && s.pwdone.others === false, 'others stay signed in, and the letter knows it');
      await pg.click('.ez .pri-btn'); await pg.reload(); await pg.waitForTimeout(4500); ok(!(await pg.locator('.ez').count()), 'over'); ok(!s.errs.length, `no errors ${s.errs}`);
    },
    async google() {
      const { pg, s, shot, enter } = await phone(br, { me: 'f', dark: true }); await offer(pg); await shot('4-sister-dark');
      ok(/Ты снова вошла по коду/.test(await pg.textContent('.ez')), 'a sister is spoken to as a sister');
      await pg.locator('.ez .g-btn', { hasText: 'Привязать Google' }).click(); await pg.waitForURL(/accounts\.google/); s.ids = ['email', 'google'];
      await enter(); await pg.locator('.ez-ok').waitFor({ timeout: 15000 }); await shot('5-google');
      ok(/Google привязан/.test(await pg.textContent('.ez')) && !(await pg.locator('.lw-row').count()), 'linked: said at once, no trip to the profile');
      await pg.click('.ez .pri-btn'); await pg.reload(); await pg.waitForTimeout(4000); ok(!(await pg.locator('.ez').count()), 'said once'); ok(!s.errs.length, `no errors ${s.errs}`);
    },
    async later() {
      const { pg, s, enter } = await phone(br, { ago: 300 }); await offer(pg); await pg.click('.ez .em-later'); ok(!(await pg.locator('.ez').count()), '«Не сейчас» closes');
      await pg.reload(); await pg.waitForTimeout(4500); ok(!(await pg.locator('.ez').count()), 'the same sign-in: not again');
      await enter('otp', now() - 100); await pg.locator('.ez').waitFor({ timeout: 15000 }); ok(s.meta.lm_easy === 2, 'the next sign-in by a code: once more'); await pg.click('.ez .em-later');
      await enter('otp', now() - 5); await pg.waitForTimeout(5000); ok(!(await pg.locator('.ez').count()), 'then never');
    },
    async who() {
      await Promise.all([['a newcomer', { confirmed: 5, fresh: true }], ['has a password', { meta: { lm_pw_at: '2026-12-01T00:00:00Z' } }], ['has Google', { ids: ['email', 'google'] }],
        ['signed in by a password', { how: 'password' }], ['signed in two days ago', { ago: 2 * 86400 }], ['asked twice already', { meta: { lm_easy: 2 } }]].map(([n, o]) => quiet(n, br, o)));
    },
    async places() {
      const a = await phone(br, { tg: true }); await offer(a.pg); await a.shot('6-telegram');
      ok(!(await a.pg.locator('.ez .g-btn', { hasText: 'Google' }).count()) && await a.pg.locator('.ez-pw').isVisible(), 'inside Telegram only the password');
      const b = await phone(br, { small: true, locale: 'en-GB' }); await offer(b.pg); await b.shot('7-small-en');
      ok(!/[А-Яа-я]/.test(await b.pg.textContent('.ez')), 'English has no Russian'); ok(await b.pg.evaluate(() => document.querySelector('.ez').getBoundingClientRect().top >= 0 && document.documentElement.scrollWidth <= innerWidth), 'fits a small phone');
    },
    async login() {
      const { pg, shot } = await phone(br, { guest: true }); await pg.waitForTimeout(1500);
      const c = pg.locator('[role=dialog] input[type=checkbox]:visible'); if (!(await pg.locator('.em-pw').count())) { for (let i = 0; i < await c.count(); i++) await c.nth(i).check({ force: true }); await pg.locator('[role=dialog] .pri-btn:visible').first().click(); }
      await pg.locator('.em-pw').waitFor({ timeout: 10000 }); await shot('8-login'); await pg.click('.em-pw');
      await pg.locator('.li-sheet .m-in [name=password]').waitFor({ timeout: 15000 }); await shot('9-by-password'); ok(true, '«Войти по паролю» opens the sign-in with a password');
    },
  };
  const want = process.argv.slice(2);
  for (const [n, f] of Object.entries(runs)) if (!want.length || want.includes(n)) { console.log('—', n); try { await f(); } catch (e) { ok(false, `${n}: ${String(e).slice(0, 300)}`); } }
  await br.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
