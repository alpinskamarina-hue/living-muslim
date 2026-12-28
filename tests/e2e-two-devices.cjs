// One account on the phone and the laptop at the same time (28.12.2026). Two browsers, one mocked server.
// Run: npm run build; node tests/e2e-two-devices.cjs [part…]   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5241, BASE = `http://localhost:${PORT}`, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const UID = 'a0000000-0000-4000-8000-000000000001';
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: UID, email: 'umar@mail.com', exp: Math.floor(Date.now() / 1000) + 7200 })}.x`;
const LSID = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];
const day = new Date().toISOString().slice(0, 10);
const EMPTY = { version: 1, habits: [], log: {}, prayers: {}, notes: {}, sessions: [], books: [], goals: [], settings: { name: 'Умар', me: 'm', theme: 'light', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', method: 'MuslimWorldLeague', madhab: 'shafi' } };
const FULL = { ...EMPTY, notes: { [day]: 'заметка с телефона' }, prayers: { [day]: { fajr: 'ontime' } }, habits: [{ id: 'h1', action: 'Читать Коран', min: 'один аят', anchor: 'fajr', sphere: 'quran', status: 'active', createdAt: day }], log: { [day]: { h1: 'done' } }, sis: { past: [{ from: day, to: day }], secret: 'cycle-secret' } };

const world = () => ({ row: null, n: 0, puts: [], circles: [{ code: 'fam11111', title: 'Семья', kind: 'family' }], kicked: [], refuse: false });

async function device(br, w, { laptop = false, state = EMPTY, circles = [], extra = {} } = {}) {
  const ctx = await br.newContext({ ...(laptop ? { viewport: { width: 1366, height: 820 } } : devices['iPhone 13']), defaultBrowserType: undefined, locale: 'ru-RU', serviceWorkers: 'block' });
  const s = { errs: [], loads: 0 };
  await ctx.route('**/*', async (rt) => {
    const u = new URL(rt.request().url()), body = () => JSON.parse(rt.request().postData() || '{}');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const j = (b, st = 200) => rt.fulfill({ status: st, headers: H, contentType: 'application/json', body: JSON.stringify(b) });
    if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? j({}) : rt.continue();
    const fn = u.pathname.split('/rpc/')[1];
    if (/auth\/v1\/user$/.test(u.pathname)) return j({ id: UID, email: 'umar@mail.com', identities: [], app_metadata: { providers: ['email'] }, user_metadata: {} });
    if (fn === 'lm_claim') return j({ uid: UID, token: 't1', name: 'Умар', same: true });
    if (fn === 'lm_circles') return j(w.refuse ? [] : w.circles);
    if (fn === 'lm_kicked') return j(w.kicked.includes(body().p_code));
    if (fn === 'lm_dm_list') return j([]);
    if (fn === 'lm_inbox' || /_(pending|mine|asked|requests|list|log|deleted)$/.test(fn ?? '')) return j(fn === 'lm_chat_list' ? { msgs: [], owner: '', voice: true } : []);
    if (process.env.DEBUG && fn) s.rpc = (s.rpc ?? new Set()).add(fn);
    if (fn === 'lm_backup_peek') return j(w.row && { stats: w.row.stats, updated_at: w.row.at });
    if (fn === 'lm_backup_get') return j(w.row && { data: w.row.data });
    if (fn === 'lm_backup_put') { const b = body(); w.n++; w.row = { data: b.p_data, stats: b.p_stats, at: new Date(Date.now() + w.n).toISOString() }; w.puts.push(JSON.stringify(b.p_data)); return j(w.row.at); }
    if (/supabase\.co/.test(u.hostname)) return j(null);
    return rt.abort();
  });
  await ctx.addInitScript((x) => {
    if (location.hostname !== 'localhost' || localStorage.getItem('t.once')) return; localStorage.setItem('t.once', '1');
    localStorage.setItem('qadam.v1', JSON.stringify(x.state)); localStorage.setItem('lm.ai.hint', '1');
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.auth', JSON.stringify({ access_token: x.token, refresh_token: 'r', expires_at: Date.now() + 7e6, user: { id: x.uid, email: 'umar@mail.com', name: 'Умар', via: 'email' } }));
    localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: 't1', name: 'Умар', circles: x.circles, circle: x.circles[0]?.code }));
    for (const [k, v] of Object.entries(x.extra)) localStorage.setItem(k, v);
  }, { state, circles, extra, token: TOKEN, uid: UID, key: LSID });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => { s.errs.push(String(e)); if (process.env.DEBUG) console.log(e.stack.slice(0, 500)); }); pg.on('load', () => s.loads++);
  await pg.goto(`${BASE}/app/`); await pg.locator('.app').first().waitFor({ timeout: 20000 });
  const get = (k) => pg.evaluate((q) => localStorage.getItem(q), k);
  const st = async () => JSON.parse(await get('qadam.v1'));
  const names = async () => JSON.parse(await get(LSID)).circles.map((c) => c.title).join();
  const until = async (f, ms = 50000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return Date.now() - t || 1; } catch { /* the page is loading */ } await pg.waitForTimeout(300); } return 0; };
  const shot = async (n) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(SHOT, n + '.png') }); } };
  return { pg, s, get, st, names, until, shot };
}
const sec = (ms) => `${Math.round(ms / 1000)} s`;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const br = await chromium.launch();
  const runs = {
    async data() {
      const w = world(), chat = [{ role: 'user', content: 'Салям, Юсуф', at: 1000 }, { role: 'assistant', content: 'Ва алейкум салям', at: 1001 }];
      const a = await device(br, w, { state: FULL, circles: w.circles, extra: { 'lm.onb': 'done', 'lm.ai.chat': JSON.stringify(chat), 'lm_city_1': '{"lv":3}' } });
      ok(await a.until(() => w.row), 'the phone sends its copy');
      const b = await device(br, w, { laptop: true });
      ok(await b.until(async () => (await b.st()).habits.length === 1), 'the laptop shows what the phone has');
      await b.pg.waitForTimeout(1500);
      const s = await b.st();
      ok(s.notes[day] === 'заметка с телефона' && s.prayers[day]?.fajr === 'ontime', 'the note and the prayer too');
      ok(!(await b.pg.$('.onb')) && /done|skip/.test(await b.get('lm.onb') ?? ''), 'no acquaintance from the beginning');
      ok(JSON.parse(await b.get('lm.ai.chat')).length === 2, 'the conversation with the assistant'); ok((await b.get('lm_city_1')) === '{"lv":3}', 'the game goes on');
      ok(!s.sis && !w.puts.some((p) => /cycle-secret|"sis/.test(p)), '«Мой цикл» never goes to the server'); ok((await a.st()).sis?.secret === 'cycle-secret', 'and stays on its phone');
      await b.shot('laptop');
      if (process.env.DEBUG) { await b.pg.waitForTimeout(6000); await b.pg.getByText('Не сейчас').click({ timeout: 3000 }).catch(() => {}); await b.pg.waitForTimeout(800); console.log(await b.pg.evaluate(() => [...document.querySelectorAll('.td-side > *, .td-main > *')].map((e) => e.className + ' | ' + e.innerText.slice(0, 200).replace(/\n/g, ' / ')).join('\n'))); await b.shot('laptop2'); }
      // both write at the same time
      await a.pg.evaluate(() => { const l = JSON.parse(localStorage.getItem('lm.ai.chat')); l.push({ role: 'user', content: 'с телефона', at: Date.now() }); localStorage.setItem('lm.ai.chat', JSON.stringify(l)); });
      await b.pg.evaluate(() => { const l = JSON.parse(localStorage.getItem('lm.ai.chat')); l.push({ role: 'user', content: 'с ноутбука', at: Date.now() + 1 }); localStorage.setItem('lm.ai.chat', JSON.stringify(l)); localStorage.setItem('lm.chatFont', 'serif'); });
      const both = async (d) => { const t = await d.get('lm.ai.chat'); return /с телефона/.test(t) && /с ноутбука/.test(t); };
      const ms = await a.until(async () => (await both(a)) && (await both(b)) && (await a.get('lm.chatFont')) === 'serif', 70000);
      ok(ms, `lines written on both sides are on both (${sec(ms)})`);
      const n = w.n; await a.pg.waitForTimeout(24000); ok(w.n - n <= 1, `at rest nobody sends anything back and forth (${w.n - n})`);
      ok(!a.s.errs.length && !b.s.errs.length, `no errors ${a.s.errs} ${b.s.errs}`);
    },
    async old() {
      const w = world(); w.row = { data: { ...FULL, __sync: { c: { 'sis': 5 } } }, stats: {}, at: new Date().toISOString() };
      const b = await device(br, w, { laptop: true });
      ok(await b.until(() => w.puts.length), 'an old copy that held «Мой цикл» is written again'); ok(w.row && !/cycle-secret|"sis/.test(JSON.stringify(w.row.data)), 'without it'); ok(!(await b.st()).sis, 'and it is not taken to the laptop');
    },
    async circles() {
      const w = world(), a = await device(br, w, { laptop: true, state: FULL, circles: [...w.circles], extra: { 'lm.onb': 'done' } });
      await a.pg.waitForTimeout(3500); const l0 = a.s.loads;
      w.circles.push({ code: 'work2222', title: 'Работа', kind: 'other' });
      let ms = await a.until(async () => /Работа/.test(await a.names())); ok(ms, `made on the phone, appears on the laptop (${sec(ms)})`);
      w.circles[1].title = 'Команда'; ms = await a.until(async () => /Команда/.test(await a.names())); ok(ms, `renamed (${sec(ms)})`);
      ok(a.s.loads === l0, 'the page is not loaded again');
      w.refuse = true; await a.pg.waitForTimeout(32000); ok(/Семья,Команда/.test(await a.names()), 'an empty answer takes nothing away'); w.refuse = false;
      w.circles.pop(); ms = await a.until(async () => (await a.names()) === 'Семья'); ok(ms, `left on the phone, gone from the laptop (${sec(ms)})`);
      ok(!a.s.errs.length, `no errors ${a.s.errs}`);
    },
    async first() {
      const w = world(), b = await device(br, w, { laptop: true, state: FULL, extra: { 'lm.onb': 'done' } });
      ok(await b.until(async () => (await b.names()) === 'Семья'), 'no circles here yet: they come by themselves');
      await b.pg.waitForTimeout(2500); await b.pg.goto(`${BASE}/app/?tab=circle`); await b.pg.getByText('Чаты', { exact: true }).first().click(); await b.pg.waitForTimeout(1500); await b.shot('circles'); if (process.env.DEBUG) console.log([...(b.s.rpc ?? [])].join(' ')); ok(/Семья/.test(await b.pg.textContent('body')), 'and are seen in the tab');
    },
  };
  const only = process.argv.slice(2);
  await Promise.all(Object.entries(runs).filter(([k]) => !only.length || only.includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log('✗ FAIL', k, e.message.split('\n').slice(0, 5).join(' '), e.stack.split('\n').slice(-3).join(' ')); } }));
  await br.close(); srv.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();
