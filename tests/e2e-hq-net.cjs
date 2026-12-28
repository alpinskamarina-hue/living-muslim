// No answer from the server is not «Нет доступа» (28.12.2026). No database needed, the server is played here.
// Run: npm run build; LM_DIST=$PWD/dist node tests/e2e-hq-net.cjs
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || path.join(__dirname, '../dist'); const SHOTS = process.env.LM_SHOTS || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const MAIL = 'owner@test.dev'; const now = () => Math.floor(Date.now() / 1000);
const jwt = (n, exp = now() + 3600) => `h.${b64({ sub: 'u1', email: MAIL, n, exp })}.s`;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/hq' || p.endsWith('/app/')) p = '/app/index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[f.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(5247);
const SUPER = { fresh: true, email: MAIL, name: 'Ильгиз', role: 'super', countries: [], perms: {} };
(async () => {
  const br = await chromium.launch();
  const open = async (st, { expired = true, tabs = 1, url = '/hq' } = {}) => {
    const ctx = await br.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' }); st.n = { token: 0, me: 0 }; st.live = 'r0';
    await ctx.route(/supabase\.co/, async (rt) => {
      const u = new URL(rt.request().url()); const send = (s, x) => rt.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
      if (st.down) return rt.abort('internetdisconnected');
      if (u.pathname === '/auth/v1/token') {
        st.n.token++; if (st.tokenFail) return send(st.tokenFail, {});
        const got = JSON.parse(rt.request().postData()).refresh_token; await wait(150);
        if (got !== st.live) return send(400, { error_code: 'refresh_token_already_used' });
        st.live = 'r' + st.n.token; return send(200, { access_token: jwt(st.n.token), refresh_token: st.live, expires_in: 3600 });
      }
      if (u.pathname === '/auth/v1/user') return send(200, { user_metadata: { lm_pw_at: 'x' }, identities: [] });
      if (u.pathname.endsWith('/lm_team_me')) {
        st.n.me++; if (st.me5xx) return send(503, {});
        const c = JSON.parse(Buffer.from(rt.request().headers().authorization.split('.')[1], 'base64url')); if (st.bad && c.n === 0) return send(401, { message: 'JWT expired' });
        return send(200, 'who' in st ? st.who : SUPER);
      }
      if (u.pathname.endsWith('/lm_is_admin')) return send(200, true);
      return send(200, null);
    });
    await ctx.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
    await ctx.addInitScript(([t, e, m]) => { if (!localStorage.getItem('t')) { localStorage.setItem('t', '1'); localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r0', expires_at: e, user: { id: 'u1', email: m } })); } }, [jwt(0), expired ? Date.now() - 1000 : Date.now() + 3e6, MAIL]);
    const pages = []; for (let i = 0; i < tabs; i++) pages.push(await ctx.newPage());
    await Promise.all(pages.map((p) => p.goto('http://localhost:5247' + url))); return pages;
  };
  const inHq = (p) => p.locator('.hqx-tabs').waitFor({ timeout: 25000 }); const denied = (p) => p.locator('text=Нет доступа').count();
  try {
    let st = { down: true }; let [p] = await open(st); await p.locator('text=Нет связи с сервером').waitFor();
    ok(!(await denied(p)), 'no network: «Нет связи», not «Нет доступа»'); if (SHOTS) await p.screenshot({ path: SHOTS + '/net.png' });
    st.down = false; await inHq(p); ok(true, 'the network is back: Штаб opens by itself');
    st = { tokenFail: 503 }; [p] = await open(st); await p.locator('text=Нет связи с сервером').waitFor(); st.tokenFail = 0; await inHq(p); ok(true, 'the sign-in server is ill for a while: the same');
    st = { me5xx: true }; [p] = await open(st, { expired: false }); await p.locator('text=Нет связи с сервером').waitFor(); st.me5xx = false; await p.locator('text=Повторить сейчас').click(); await inHq(p); ok(true, 'the base is ill for a while: «Повторить» works');
    st = { bad: true }; [p] = await open(st, { expired: false }); await inHq(p); ok(st.n.token === 1, 'an old token (wrong clock): a new one is taken');
    st = {}; let ps = await open(st, { tabs: 3 }); await Promise.all(ps.map(inHq)); ok(st.n.token === 1, `three tabs at once: one refresh (${st.n.token})`);
    st = { who: null }; [p] = await open(st, { expired: false }); await p.locator('text=Нет доступа').waitFor(); ok(true, 'a stranger still gets «Нет доступа»');
    st = { tokenFail: 400 }; [p] = await open(st); await p.locator('text=Первый вход').waitFor(); ok(true, 'the session is really over: the sign-in form');
  } catch (e) { console.error(e.message.slice(0, 600)); fails++; } finally { await br.close(); srv.close(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
