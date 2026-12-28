// The way into «Штаб» for a person of the team (26.12.2026): first code → password, password → code, forgotten password, switched off.
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-hq-login.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/hq-login/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5232, BASE = `http://localhost:${PORT}`; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const K = 'karina@test.dev', O = 'owner@test.dev', CODE = '12345678';
const users = {}; const calls = []; let otp429 = false; // the sign-in server
(async () => {
  await L.db.connect(); const q = L.q;
  await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, until) values ($1, 'Карина', 'smm', '{"safir":"do"}', now() + interval '90 days')`, [K]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  const device = async (label, size = { width: 390, height: 844 }) => {
    const pg = await L.phone(br, label); await pg.setViewportSize(size); pg.setDefaultTimeout(8000);
    await pg.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
    await pg.route(/challenges\.cloudflare/, (r) => r.fulfill({ contentType: 'text/javascript', body: `window.turnstile={n:0,render:(b,o)=>{setTimeout(()=>o.callback('human'+(++window.turnstile.n)),20);return 'x'},remove(){}};window.lmTsOnload&&window.lmTsOnload()` }));
    await pg.route(/\/auth\/v1\//, async (r) => {
      const rq = r.request(); const u = new URL(rq.url()); const b = JSON.parse(rq.postData() || '{}'); const p = u.pathname.replace('/auth/v1/', '') + u.search;
      calls.push([label, rq.method(), p.replace(/redirect_to=.*/, ''), b]); const send = (s, x) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
      const tok = (email, method) => { const id = L.uidOf(email); users[email] ??= { meta: {} }; const now = Math.floor(Date.now() / 1000);
        return { access_token: `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 3600, amr: [{ method, timestamp: now }] })}.s`, refresh_token: 'r', expires_in: 3600 }; };
      if (p.startsWith('otp')) return b.gotrue_meta_security?.captcha_token ? (otp429 ? send(429, { msg: 'wait' }) : send(200, {})) : send(400, { msg: 'captcha' });
      if (p.startsWith('verify')) { if (b.token !== CODE) return send(403, { msg: 'invalid' }); await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [L.uidOf(b.email), b.email]); return send(200, tok(b.email, 'otp')); }
      if (p.includes('grant_type=password')) return users[b.email]?.pw && users[b.email].pw === b.password ? send(200, tok(b.email, 'password')) : send(400, { msg: 'Invalid login credentials' });
      const c = JSON.parse(Buffer.from((rq.headers().authorization || '').split('.')[1] || 'e30', 'base64url').toString()); const me = users[c.email];
      if (p === 'user' && rq.method() === 'PUT') { if (me.pw === b.password) return send(422, { error_code: 'same_password' }); me.pw = b.password; Object.assign(me.meta, b.data); return send(200, {}); }
      if (p === 'user') return send(200, { user_metadata: me?.meta || {}, identities: [], last_sign_in_at: new Date().toISOString() });
      return send(200, {});
    });
    await pg.goto(BASE + '/hq'); await pg.locator('.hqx-login').waitFor(); return pg;
  };
  const btn = (p, t) => p.locator('button', { hasText: t }); const f = (p, i) => p.locator('.hqx-field input').nth(i);
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` }); const inHq = (p) => p.locator('.hqx-tabs').waitFor();
  try {
    let p = await device('first');
    ok(await p.evaluate(() => document.querySelector('link[rel=manifest]').getAttribute('href')) === '/hq.webmanifest', '«Штаб» has its own icon'); await shot(p, '1-login');
    await btn(p, 'Первый вход').click(); ok(await p.locator('text=Сначала введи почту').count() === 1, 'the email first');
    await f(p, 0).fill(K); await btn(p, 'Первый вход').click(); await p.locator('.hqx-code').fill('00000000'); await btn(p, 'Войти в Штаб').click(); await p.locator('text=Код не подошёл').waitFor(); ok(true, 'a wrong code is refused');
    await shot(p, '2-code'); await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await p.locator('text=Придумай пароль').waitFor();
    ok(await p.locator('.hqx-tabs').count() === 0 && await btn(p, 'Позже').count() === 0, 'no Штаб without a password, no way around');
    await p.reload(); await p.locator('text=Придумай пароль').waitFor(); ok(true, 'the same after a reload'); await shot(p, '3-password');
    await f(p, 0).fill('karina2026'); await f(p, 1).fill('karina2026'); await btn(p, 'Сохранить').click(); ok(await p.locator('text=похож на почту').count() === 1, 'a password like the email is refused');
    await f(p, 0).fill('Zeytun-2026'); await f(p, 1).fill('Zeytun-2027'); await btn(p, 'Сохранить').click(); ok(await p.locator('text=Пароли не совпадают').count() === 1, 'two different are refused');
    await f(p, 1).fill('Zeytun-2026'); await btn(p, 'Сохранить').click(); await inHq(p); ok(true, 'she is in');
    await p.reload(); await inHq(p); ok(true, 'the device is remembered');
    await btn(p, 'Настройки').click(); await p.locator('text=Сменить пароль').waitFor(); ok(await p.locator('text=Штаб отдельным значком').count() === 1, 'settings: password, icon'); await wait(400); await shot(p, '4-settings');
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'the phone: nothing is wider than the screen');

    p = await device('second', { width: 1360, height: 860 });
    await f(p, 0).fill(K); await f(p, 1).fill('wrong-pass'); await btn(p, 'Дальше').click(); await p.locator('text=не подошли').waitFor(); ok(await p.locator('.hqx-code').count() === 0, 'a wrong password: no code is sent');
    await f(p, 1).fill('Zeytun-2026'); await btn(p, 'Дальше').click(); await p.locator('text=Шаг 2').waitFor();
    ok(!(await p.evaluate(() => localStorage.getItem('lm.auth'))), 'the password alone opens nothing');
    await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await inHq(p); ok(await p.locator('text=Придумай пароль').count() === 0, 'password + code: straight in');

    p = await device('forgot'); await f(p, 0).fill(K); otp429 = true; await btn(p, 'Забыли пароль?').click(); await p.locator('.hqx-code').waitFor(); ok(await p.locator('text=Письмо уже в пути').count() === 1, 'asked too often: the field for the code is still there'); otp429 = false;
    await btn(p, 'Прислать код ещё раз').click(); await wait(300);
    await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await p.locator('h1', { hasText: 'Новый пароль' }).waitFor(); await shot(p, '5-forgot');
    await f(p, 0).fill('Zeytun-2026'); await f(p, 1).fill('Zeytun-2026'); await btn(p, 'Сохранить').click(); await p.locator('text=прежний пароль').waitFor(); ok(true, 'the old password is refused');
    await f(p, 0).fill('Granat-7788'); await f(p, 1).fill('Granat-7788'); await btn(p, 'Сохранить').click(); await inHq(p);
    ok(users[K].pw === 'Granat-7788' && calls.some(([l, , x]) => l === 'forgot' && x === 'logout?scope=others'), 'a new password, other devices are signed out');

    p = await device('stranger'); await f(p, 0).fill('x@test.dev'); await btn(p, 'Первый вход').click(); await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await p.locator('text=Нет доступа').waitFor(); ok(true, 'a stranger: no access');
    p = await device('owner'); await f(p, 0).fill(O); await btn(p, 'Первый вход').click(); await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await btn(p, 'Позже').click(); await inHq(p); ok(true, 'the owner may do it later');
    await wait(1000); await q('update lm_team set active = false where email = $1', [K]); p = await device('off'); await f(p, 0).fill(K); await f(p, 1).fill('Granat-7788'); await btn(p, 'Дальше').click(); await p.locator('.hqx-code').fill(CODE); await btn(p, 'Войти в Штаб').click(); await p.locator('text=Нет доступа').waitFor(); ok(true, 'switched off: the password and the code do not help');
    const er = L.errors.filter((e) => /PAGEERR/.test(e)); ok(!er.length, `no errors ${er.slice(0, 3)}`);
  } catch (e) { console.error(e.message.slice(0, 500)); fails++; } finally { await br.close(); srv.close(); await wait(200); await L.db.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
