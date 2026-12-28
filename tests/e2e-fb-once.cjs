// «Мы это починили» is told once (27.12.2026): lm_fb_seen fails like the live database did (PGRST203, two copies of the
// function), and the chat already holds copies from before. No database needed.
// Run: npm run build; node tests/e2e-fb-once.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = 5199, BASE = `http://localhost:${PORT}`;
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(PORT);
const NEWS = [{ id: 8, kind: 'bug', sec: 'me', title: 'Пригласить друга', status: 'done', reply: '' }];
const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@test.dev', role: 'authenticated', exp: 4e9 })).toString('base64url')}.s`;

async function phone(br, copies) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block' });
  const s = { news: NEWS, seenOk: false, seen: 0 };
  await ctx.route(/supabase\.co/, (rt) => {
    const fn = new URL(rt.request().url()).pathname.split('/').pop();
    const j = (status, b) => rt.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (fn === 'lm_fb_news') return j(200, s.news);
    if (fn === 'lm_fb_work') return s.work ? j(200, s.work) : j(404, { code: 'PGRST202' });
    if (fn === 'lm_fb_work_told') { if (s.seenOk) { s.work = []; return rt.fulfill({ status: 204 }); } return j(500, {}); }
    if (fn === 'lm_fb_seen') { s.seen++; if (s.seenOk) { s.news = []; return rt.fulfill({ status: 204 }); } return j(300, { code: 'PGRST203' }); }
    return j(404, {});
  });
  await ctx.addInitScript(([tok, n]) => {
    if (localStorage.getItem('t.init')) return;
    localStorage.setItem('t.init', '1');
    localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'a@test.dev' } }));
    if (n) {
      const m = { role: 'assistant', content: 'хорошая новость. Мы это починили', fb: { id: 8, kind: 'bug' } };
      localStorage.setItem('lm.ai.chat', JSON.stringify([{ role: 'user', content: 'Салам', at: 1 }, ...Array.from({ length: n }, (_, i) => ({ ...m, at: i + 2 }))]));
      localStorage.setItem('lm.ai.unread', String(n));
    }
  }, [jwt, copies]);
  const pg = await ctx.newPage();
  const open = async () => { await pg.goto(BASE + '/app/'); await wait(3500); };
  const state = () => pg.evaluate(() => { const c = JSON.parse(localStorage.getItem('lm.ai.chat') || '[]'); return { all: c.length, fb: c.filter((m) => m.fb).length, unread: Number(localStorage.getItem('lm.ai.unread') || 0) }; });
  const texts = () => pg.evaluate(() => JSON.parse(localStorage.getItem('lm.ai.chat') || '[]').map((m) => m.content));
  return { s, open, state, texts, pg };
}
async function newcomer(br) {
  const p = await phone(br, 0);
  await p.open(); ok((await p.state()).fb === 1, 'new news is told');
  await p.open(); await p.open();
  let x = await p.state(); ok(x.fb === 1 && x.unread === 1, 'opened twice more, the server still offers it: not told again');
  ok(p.s.seen === 3, '«told» is sent to the server every time until it is kept');
  p.s.seenOk = true; await p.open(); await p.open();
  ok((await p.state()).fb === 1, 'the server keeps the mark: quiet');
  p.s.news = NEWS; await p.open();
  ok((await p.state()).fb === 2, 'fixed a second time: told again');
}
async function karina(br) {
  const p = await phone(br, 7);
  await p.open(); let x = await p.state();
  ok(x.fb === 1 && x.all === 2 && x.unread === 1, 'seven copies in the chat become one, other messages stay');
  await p.open(); ok((await p.state()).fb === 1, 'and no new copy comes');
}
// «Заявка принята, уже чиним» (feedback-work.sql), then «починили»: each once.
async function work(br) {
  const p = await phone(br, 0);
  p.s.news = []; p.s.work = [{ id: 9, kind: 'bug', title: 'Не открывается Кибла', at: '2026-12-27T12:00:00Z' }, { id: 10, kind: 'idea', title: 'Тёмный виджет', at: '2026-12-27T12:00:00Z' }];
  await p.open();
  const txt = await p.texts();
  ok(txt.length === 2 && /заявка принята, команда уже чинит: «Не открывается Кибла»/.test(txt[0]) && /идею взяли в работу: «Тёмный виджет»/.test(txt[1]), 'told that both are in work');
  await p.open(); ok((await p.state()).all === 2, 'the server did not keep the mark: still told once');
  p.s.seenOk = true; await p.open();
  p.s.news = [{ id: 9, kind: 'bug', sec: 'qibla', title: 'Не открывается Кибла', status: 'done', reply: '' }];
  await p.open(); await p.open();
  const all = await p.texts();
  ok(all.length === 3 && /Мы это починили/.test(all[2]), 'then «починили», once');
  if (process.env.SHOT) { await p.pg.evaluate(() => { localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); }); await p.open(); await p.pg.evaluate(() => window.dispatchEvent(new CustomEvent('lm:ai', { detail: '' }))); await wait(2500); await p.pg.screenshot({ path: process.env.SHOT }); }
}
(async () => {
  const br = await chromium.launch();
  try { await Promise.all([newcomer(br), karina(br), work(br)]); } finally { await br.close(); srv.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
