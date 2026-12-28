// «Уже заходил сюда раньше?» (28.12.2026): a new account made by accident → back into the earlier one, and no third one by a typo.
// Run: npm run build; node tests/e2e-prev-account.cjs [part…]   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5233, BASE = `http://localhost:${PORT}`, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const jwt = (id, email, via) => `${b64({ alg: 'none' })}.${b64({ sub: id, email, exp: Math.floor(Date.now() / 1000) + 3600, user_metadata: { name: 'Умар' }, app_metadata: { provider: via } })}.x`;
const NEW = 'a0000000-0000-4000-8000-000000000001', OLD = 'a0000000-0000-4000-8000-000000000002';
const LSID = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];

async function phone(br, { me = 'm', fresh = true, dark = false, locale = 'ru-RU', small = false, guest = false, tg = false, url = '', acct = null, dev = '' } = {}) {
  const ctx = await br.newContext({ ...devices[dev || (small ? 'iPhone SE' : 'iPhone 13')], defaultBrowserType: undefined, locale, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const s = { otp: [], google: '', claims: 0, errs: [], ids: acct, link: '', linkBy: '', unlink: '' };
  await ctx.route('**/*', async (rt) => {
    const u = new URL(rt.request().url()), body = () => JSON.parse(rt.request().postData() || '{}');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const j = (b, st = 200) => rt.fulfill({ status: st, headers: H, contentType: 'application/json', body: JSON.stringify(b) });
    if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    const old = (() => { try { return JSON.parse(Buffer.from(rt.request().headers().authorization.split('.')[1], 'base64url')).sub === OLD; } catch { return false; } })();
    if (u.pathname === '/api/invest') return j({ created_at: new Date(Date.now() - (old || !fresh ? 24 * 864e5 : 5000)).toISOString(), fresh: !old && fresh, sent: false });
    if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? j({}) : rt.continue();
    if (/turnstile|challenges\.cloudflare/.test(u.href)) return rt.fulfill({ status: 200, contentType: 'text/javascript', body: `window.turnstile={render:(e,o)=>{setTimeout(()=>o.callback&&o.callback('t'),20);return '1'},execute(){},reset(){},remove(){},ready:(f)=>f(),getResponse:()=>'t'};for(const k of new URLSearchParams(document.currentScript.src.split('?')[1]||'').getAll('onload'))window[k]&&window[k]();` });
    if (/identities\/authorize/.test(u.pathname)) { s.link = u.search; s.linkBy = JSON.parse(Buffer.from(rt.request().headers().authorization.split('.')[1], 'base64url')).sub; return j({ url: 'https://accounts.google.com/authorize' }); }
    if (/\/user\/identities\//.test(u.pathname)) { s.unlink = u.pathname.split('/').pop(); return j({}); }
    if (/auth\/v1\/user$/.test(u.pathname)) return j({ email: 'umar@mail.com', identities: (s.ids || ['email']).map((p) => ({ provider: p, identity_id: p === 'google' ? 'g1' : 'e1', identity_data: { email: p === 'google' ? 'umar@gmail.com' : 'umar@mail.com' } })), app_metadata: { providers: s.ids || ['email'] }, user_metadata: {}, last_sign_in_at: new Date().toISOString() });
    if (u.hostname === 'accounts.google.com') return rt.fulfill({ status: 200, contentType: 'text/html', body: 'google' });
    if (/auth\/v1\/authorize/.test(u.pathname)) { s.google = u.search; return rt.fulfill({ status: 200, contentType: 'text/html', body: 'google' }); }
    if (/auth\/v1\/otp/.test(u.pathname)) { const b = body(); s.otp.push(b); return b.email === 'umar@mail.com' ? j({}) : j({ code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }, 422); }
    if (/auth\/v1\/verify/.test(u.pathname)) return j({ access_token: jwt(OLD, 'umar@mail.com', 'email'), refresh_token: 'r2', expires_in: 3600 });
    if (/rpc\/lm_claim$/.test(u.pathname)) { s.claims++; return j(old ? { uid: OLD, token: 'told', name: 'Умар', same: false } : { uid: NEW, token: 'tnew', name: 'Умар', same: true }); }
    if (/rpc\/lm_circles$/.test(u.pathname)) return j(body().p_uid === OLD ? [{ code: 'abcd1234', title: 'Семья', kind: 'family' }] : []);
    if (/rpc\/lm_inbox$/.test(u.pathname)) return j(body().p_uid === OLD ? [{ id: 'i1', code: 'zzzz1111', title: 'Команда', kind: 'other', created: new Date().toISOString(), count: 2, from: { uid: NEW, name: 'Омар', nick: 'omar', color: '#1f7a4d', avatar: {}, photo: '' } }] : []);
    if (/supabase\.co/.test(u.hostname)) return j(null);
    return rt.abort();
  });
  if (tg) await ctx.addInitScript(() => { window.TelegramWebviewProxy = {}; });
  if (!guest) await ctx.addInitScript((x) => {
    if (location.hostname !== 'localhost') return;
    if (localStorage.getItem('t.once')) return; localStorage.setItem('t.once', '1');
    localStorage.setItem('qadam.v1', JSON.stringify({ version: 1, habits: [], log: {}, prayers: {}, notes: {}, sessions: [], books: [], goals: [], settings: { name: 'Умар', me: x.me, theme: x.dark ? 'dark' : 'light', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', method: 'MuslimWorldLeague', madhab: 'shafi' } }));
    localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: 'tnew', name: 'Умар', circles: [] }));
  }, { me, dark, key: LSID, uid: NEW });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => s.errs.push(String(e)));
  if (acct) await ctx.addInitScript((x) => { if (location.hostname !== 'localhost') return; if (localStorage.getItem('t.acct')) return; localStorage.setItem('t.acct', '1'); localStorage.setItem('lm.auth', JSON.stringify(x.a)); localStorage.setItem(x.key, JSON.stringify({ uid: x.a.user.id, token: 'told', name: 'Умар', circles: [] })); }, { key: LSID, a: { access_token: jwt(OLD, 'umar@mail.com', 'email'), refresh_token: 'r2', expires_at: Date.now() + 3.5e6, user: { id: OLD, email: 'umar@mail.com', name: 'Умар', via: 'email' } } });
  await pg.goto(guest || acct ? BASE + (url || '/app/') : `${BASE}/app/#access_token=${jwt(NEW, 'umar@gmail.com', 'google')}&refresh_token=r1&expires_in=3600`);
  const shot = async (n) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(SHOT, n + '.png') }); } };
  return { pg, s, shot };
}

/** The consent sheet of the first sign-in, when it comes. */
async function consent(pg) { await pg.waitForTimeout(900); const c = pg.locator('[role=dialog] input[type=checkbox]:visible'); if (await pg.locator('.em-in').count()) return; for (let i = 0; i < await c.count(); i++) await c.nth(i).check({ force: true }); await pg.locator('[role=dialog] .pri-btn:visible').last().click(); }

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch();
  const runs = {
    async way() {
      const { pg, s, shot } = await phone(br);
      await pg.locator('.rg-prev').waitFor({ timeout: 15000 }); await shot('1-new');
      ok(/Уже заходил сюда раньше/.test(await pg.textContent('.rg-prev')), 'a new account: the question is there');
      await pg.click('.rg-prev button'); await pg.locator('.em-prev').waitFor(); await shot('2-sheet');
      ok(await pg.evaluate(() => { const e = document.querySelector('.em-prev .em-in').getBoundingClientRect(); return document.elementFromPoint(e.left + 20, e.top + 10)?.classList.contains('em-in'); }), 'the sheet lies above the welcome screen');
      await pg.fill('.em-prev .em-in', 'UMAR@gmail.com'); await pg.click('.em-prev .pri-btn');
      ok(/ты уже в нём/.test(await pg.textContent('.em-err')) && !s.otp.length, 'the email of the new account: said at once, no letter');
      await pg.fill('.em-prev .em-in', 'umra@mail.com'); await pg.click('.em-prev .pri-btn'); await pg.locator('.em-err', { hasText: 'аккаунта нет' }).waitFor({ timeout: 15000 }); await shot('3-typo');
      ok(s.otp.length === 1 && s.otp[0].create_user === false, 'a typo makes no third account');
      await pg.fill('.em-prev .em-in', 'umar@mail.com'); await pg.click('.em-prev .pri-btn'); await pg.locator('.em-code').waitFor({ timeout: 15000 }); await shot('4-code');
      await pg.fill('.em-code', '123456'); await pg.click('.em-prev .pri-btn');
      await pg.locator('.rg-h', { hasText: 'С возвращением' }).waitFor({ timeout: 15000 }); await pg.waitForTimeout(2500); await shot('5-back');
      const t = await pg.textContent('.rg-welcome');
      ok(/umar@mail\.com/.test(t) && /Твои круги и ник на месте/.test(t) && /Приглашения ждут/.test(t), 'the earlier account with its circles and invitations');
      ok(!(await pg.$('.rg-prev')), 'the question is not asked again');
      ok((await pg.evaluate((k) => JSON.parse(localStorage.getItem(k)).uid, LSID)) === OLD, 'the phone belongs to the earlier profile');
      await pg.click('.rg-wbox .pri-btn'); await pg.reload(); await pg.waitForTimeout(2000);
      ok(!(await pg.$('.rg-welcome')), 'the screen is shown once'); ok(!s.errs.length, `no errors ${s.errs}`);
    },
    async google() {
      const { pg, s } = await phone(br, { me: 'f' });
      await pg.locator('.rg-prev').waitFor({ timeout: 15000 });
      ok(/Уже заходила сюда раньше/.test(await pg.textContent('.rg-prev')), 'a sister is asked as a sister');
      await pg.click('.rg-prev button'); await pg.click('.em-prev .em-later'); ok(!(await pg.$('.em-prev')) && !!(await pg.$('.rg-prev')), '«Остаться в новом» closes only the sheet');
      await pg.click('.rg-prev button'); await pg.click('.em-prev .g-btn'); await pg.waitForURL(/authorize/);
      ok(/prompt=select_account/.test(s.google), 'Google shows the list of accounts');
    },
    // «Уже есть аккаунт? Войти» on the first screen
    async login() {
      const { pg, s, shot } = await phone(br, { guest: true });
      await pg.locator('.lmm-in').waitFor({ timeout: 15000 }); await shot('7-first');
      ok(await pg.evaluate(() => { const r = document.querySelector('.lmm-in').getBoundingClientRect(); return r.bottom <= innerHeight && document.querySelector('.lmm-av').getBoundingClientRect().top >= 0; }), 'the line is seen, nothing is cut off');
      await pg.click('.lmm-in'); await consent(pg); await pg.locator('.em-sheet .em-in').waitFor(); await shot('8-login');
      ok(/Войти в свой аккаунт/.test(await pg.textContent('.em-sheet')) && /hello@living-muslim\.app/.test(await pg.textContent('.em-tip')), 'the sheet with the tip about a forgotten email');
      await pg.fill('.em-in', 'umra@mail.com'); await pg.click('.em-sheet .pri-btn'); await pg.locator('.em-make').waitFor({ timeout: 15000 }); await shot('9-none');
      ok(s.otp[0].create_user === false, 'an unknown email makes no account by itself');
      await pg.fill('.em-in', 'umar@mail.com'); ok(!(await pg.$('.em-make')), 'another email: the offer is gone');
      await pg.click('.em-sheet .pri-btn'); await pg.locator('.em-code').waitFor({ timeout: 15000 }); await pg.fill('.em-code', '123456'); await pg.click('.em-sheet .pri-btn');
      await pg.locator('.rg-h', { hasText: 'С возвращением' }).waitFor({ timeout: 15000 }); ok(!s.errs.length, `back in the account, no errors ${s.errs}`);
    },
    async make() {
      const { pg, s } = await phone(br, { guest: true, url: '/app/?go=login' });
      await consent(pg); await pg.locator('.em-in').waitFor({ timeout: 15000 }); ok(!(await pg.$('.lmm')), '?go=login opens the sign-in at once, no meeting over it');
      await pg.fill('.em-in', 'new@mail.com'); await pg.click('.em-sheet .pri-btn'); await pg.locator('.em-make').waitFor({ timeout: 15000 }); await pg.click('.em-make');
      await pg.waitForTimeout(1500); ok(s.otp.length === 2 && s.otp[1].create_user === true, 'a new account only by a tap');
    },
    async telegram() {
      for (const [n, o] of [['ios', {}], ['android', { dev: 'Pixel 7' }], ['small', { small: true }]]) {
        const { pg, shot } = await phone(br, { guest: true, tg: true, ...o });
        await pg.locator('#lm-tg').waitFor({ timeout: 15000 }); await pg.locator('.lmm-in').waitFor({ timeout: 15000 }); await shot('10-tg-' + n);
        ok(await pg.evaluate(() => { const b = document.querySelector('#lm-tg button').getBoundingClientRect(); const t = document.elementFromPoint(b.left + 9, b.top + 9); return !!t?.closest('#lm-tg') && document.querySelector('.lmm-av').getBoundingClientRect().top >= document.querySelector('#lm-tg').getBoundingClientRect().bottom; }), `${n}: the strip is over the meeting and covers nothing`);
        ok((await pg.textContent('#lm-tg button')) === (n === 'android' ? 'Открыть в браузере' : 'Открыть в Safari'), `${n}: the right browser is named`);
        if (n !== 'ios') continue;
        await pg.click('.lmm-in'); await consent(pg); await pg.locator('.em-sheet .em-in').waitFor(); await shot('11-tg-login');
        ok(/Google: открыть в Safari/.test(await pg.textContent('.em-sheet .g-btn')), 'Google goes through Safari');
        await pg.click('.em-sheet .em-later'); await pg.click('#lm-tg button'); await pg.waitForTimeout(2300);
        ok(/Не открылось/.test(await pg.textContent('#lm-tg')), 'it did not open: how to do it by hand'); await shot('12-tg-hand');
        await pg.click('#lm-tg button'); await pg.reload(); await pg.waitForTimeout(2500); ok(!(await pg.$('#lm-tg')), 'closed once, stays closed');
      }
      const a = await phone(br, { tg: true, fresh: false }); await a.pg.waitForTimeout(2500); ok(!(await a.pg.$('#lm-tg')), 'signed in inside Telegram: no strip');
      const b = await phone(br, { guest: true }); await b.pg.waitForTimeout(2500); ok(!(await b.pg.$('#lm-tg')), 'an ordinary browser: no strip');
      const l = await phone(br, { guest: true, tg: true, url: '/' }); await l.pg.locator('.lmm-in').waitFor({ timeout: 15000 }); await l.shot('13-landing'); ok(!!(await l.pg.$('#lm-tg')), 'the landing has the strip');
      await l.pg.click('.lmm-in'); await l.pg.locator('.li-sheet').waitFor(); ok(true, 'the landing opens its own sign-in');
    },
    // «Привязать Google»
    async link() {
      const { pg, s, shot } = await phone(br, { acct: ['email'] });
      const page = async (h) => { await pg.goto('about:blank'); await pg.goto(`${BASE}/app/${h}`); };
      const start = async () => { await pg.locator('.lw-row .ds-mini', { hasText: 'Привязать' }).click(); await pg.locator('.em-sheet .g-btn').click(); await pg.waitForURL(/authorize/); };
      await page('?tab=profile'); await pg.getByText('Аккаунт и вход').first().click(); await pg.locator('.lw-row .ds-mini', { hasText: 'Привязать' }).waitFor({ timeout: 15000 }); await shot('14-link');
      await pg.locator('.lw-row .ds-mini', { hasText: 'Привязать' }).click(); await shot('15-ask'); await pg.click('.em-later');
      await start(); ok(/prompt=select_account/.test(s.link) && s.linkBy === OLD, 'Google is asked for this very account');
      await page('#error=invalid_request&error_code=identity_already_exists&error_description=Identity+is+already+linked+to+another+user');
      await pg.locator('.em-h', { hasText: 'Этот Google уже занят' }).waitFor({ timeout: 15000 }); await shot('16-busy');
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('lm.auth')).user.id)) === OLD && !/error/.test(pg.url()), 'taken Google: said so, the account stays');
      await pg.locator('.em-sheet .g-btn').click(); await pg.waitForURL(/authorize/); s.ids = ['email', 'google'];
      await page(`#access_token=${jwt(OLD, 'umar@mail.com', 'email')}&refresh_token=r3&expires_in=3600`);
      await pg.locator('.lw-msg', { hasText: 'Google привязан' }).waitFor({ timeout: 15000 }); await pg.getByText('umar@gmail.com').waitFor(); await shot('17-done');
      ok(!(await pg.$('.rg-welcome')), 'linked, no welcome screen');
      pg.on('dialog', (d) => d.accept()); await pg.locator('.lw-row .ds-mini', { hasText: 'Отвязать' }).click(); await pg.locator('.lw-msg', { hasText: 'Google отвязан' }).waitFor(); ok(s.unlink === 'g1', 'unlinked');
      s.ids = ['email']; await pg.reload(); await pg.waitForTimeout(500); await page('?tab=profile'); await pg.getByText('Аккаунт и вход').first().click(); await start();
      await page(`#access_token=${jwt(NEW, 'x@gmail.com', 'google')}&refresh_token=r4&expires_in=3600`); await pg.waitForTimeout(1500);
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('lm.auth')).user.id)) === OLD, 'never into somebody else\'s account'); ok(!s.errs.length, `no errors ${s.errs}`);
    },
    async returning() {
      const { pg } = await phone(br, { fresh: false });
      await pg.locator('.rg-h', { hasText: 'С возвращением' }).waitFor({ timeout: 15000 });
      ok(!(await pg.$('.rg-prev')), 'who came back into an old account is not asked');
    },
    async looks() {
      for (const [n, o] of [['dark', { dark: true }], ['en', { locale: 'en-US' }], ['small', { small: true }]]) {
        const { pg, shot } = await phone(br, o); await pg.locator('.rg-prev').waitFor({ timeout: 15000 });
        await pg.locator('.rg-prev button').scrollIntoViewIfNeeded(); await shot('6-' + n);
        ok(await pg.evaluate(() => { const r = document.querySelector('.rg-prev button').getBoundingClientRect(); return r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }), `${n}: the button can be reached`);
        if (n === 'dark') ok(await pg.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'the dark look is on');
        if (n === 'en') ok(!/[а-яё]/i.test((await pg.textContent('.rg-prev'))), 'English without Russian words');
      }
    },
  };
  const only = process.argv.slice(2);
  for (const [k, f] of Object.entries(runs)) if (!only.length || only.includes(k)) try { await f(); } catch (e) { bad++; console.log('✗ FAIL', k, e.message.split('\n').slice(0, 5).join(' ')); }
  await br.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();
