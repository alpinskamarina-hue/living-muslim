// A tap on the quote in a reply goes to the message it answers, in a personal chat and in a circle (27.12.2026).
// Run: npm run build; node tests/e2e-chat-quote-jump.cjs  (no database: the chat's server is played here)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || path.join(__dirname, '../dist');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const DM = 'dmquote1', CIRCLE = 'circle01';
const PEOPLE = [[uid(1), 'Ильгиз'], [uid(2), 'Карина']];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (p.startsWith('/api/') || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  if (types[path.extname(f)]) r.setHeader('content-type', types[path.extname(f)]);
  r.end(fs.readFileSync(f));
});

// 200 messages: 3 is far above the first page (141…200), 150 is a voice message, 160 is gone from the server
const msgs = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, uid: uid(i % 2 ? 1 : 2), kind: 'text', body: `Сообщение ${i + 1}`, ref: null, sec: null, bars: null, reacts: {}, deleted: false, at: new Date(Date.now() - (200 - i) * 60000).toISOString(), voice: false }));
Object.assign(msgs[149], { kind: 'voice', body: '', sec: 10, voice: true, uid: uid(1), bars: [3, 8, 5, 9, 4, 7] });
const last = msgs.splice(159, 1) && msgs.slice(-3);
Object.assign(last[0], { uid: uid(2), body: 'Аа точно! Идея огонь', ref: { r: 150 } });
Object.assign(last[1], { uid: uid(2), body: 'Помню, помню', ref: { r: 3 } });
Object.assign(last[2], { uid: uid(1), body: 'Ответ на пропавшее', ref: { r: 160 } });

async function run(br, code) {
  const ok = (c, m) => { if (!c) throw new Error(`[${code}] ${m}`); console.log('✓', `[${code}]`, m); };
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ru-RU', serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, async (rt) => {
    const fn = new URL(rt.request().url()).pathname.split('/').pop(), a = JSON.parse(rt.request().postData() || '{}');
    const send = (b, status = 200) => rt.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (fn === 'lm_chat_list') {
      const l = a.p_before ? msgs.filter((m) => m.id < a.p_before).slice(-60) : a.p_after ? msgs.filter((m) => m.id > a.p_after) : msgs.slice(-60);
      if (a.p_before) await wait(150);
      return send({ msgs: l, seen: 200, voice: true, owner: uid(1) });
    }
    if (fn === 'lm_state') return send({ owner: uid(1), members: PEOPLE.map(([u, name]) => ({ uid: u, name, color: '#2f7f7a' })), docs: PEOPLE.map(([u, name]) => ({ coll: 'circle', key: u, data: { name, day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() } })) });
    return send(fn === 'lm_chat_seen' || fn === 'lm_write' ? true : null);
  });
  await ctx.addInitScript(([u, dm, circle, code]) => {
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ильгиз', circle: code, circles: [{ code: dm, title: 'Карина', kind: 'friends' }, { code: circle, title: 'Семья', kind: 'family' }] }));
    for (const [k, v] of [['lm.consent', 'no'], ['lm.rw.met', '1'], ['lm.onb', 'done'], ['lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })]]) localStorage.setItem(k, v);
    localStorage.setItem('lm.dm', JSON.stringify([dm])); localStorage.setItem('lm.gender', 'm');
  }, [uid(1), DM, CIRCLE, code]);
  const pg = await ctx.newPage(); pg.setDefaultTimeout(9000);
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
  await pg.goto(`http://localhost:${srv.address().port}/app/?chat=${code}`);
  await pg.locator('.cc-in').waitFor({ timeout: 20000 }); await pg.locator('[data-mid="200"]').waitFor(); await wait(6000);
  await pg.locator('.cc-in').hover(); // the consent sheet that opens by itself is put off here
  const quote = (id) => pg.locator(`[data-mid="${id}"] .cc-q`);
  const seen = (id) => pg.evaluate((id) => { const e = document.querySelector(`[data-mid="${id}"]`); if (!e) return false; const r = e.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 100; }, id);
  const come = async (id) => { for (let i = 0; i < 60; i++) { if (await seen(id)) return true; await wait(100); } return false; };
  const settled = async (id) => { let y = -1; for (let i = 0; i < 40; i++) { const n = await pg.evaluate(() => scrollY); if (n === y) break; y = n; await wait(200); } return seen(id); };

  ok(/Голосовое/.test(await quote(198).innerText()), 'a reply to a voice message shows the quote');
  ok(!(await seen(150)), 'the voice message is off the screen');
  await quote(198).tap();
  await pg.locator('[data-mid="150"].cc-flash').waitFor();
  ok(await come(150) && await settled(150), 'a tap goes to it and marks it');
  await pg.screenshot({ path: `${OUT}quote-${code}-voice.png` });

  ok(await pg.locator('[data-mid="3"]').count() === 0, 'message 3 is not loaded');
  ok(/Нажми, чтобы показать/.test(await quote(199).innerText()), 'a reply to it still shows a quote');
  await quote(199).scrollIntoViewIfNeeded(); await wait(500);
  await pg.screenshot({ path: `${OUT}quote-${code}-far.png` });
  await quote(199).tap();
  ok(await come(3) && await settled(3), 'a tap loads the older messages and goes to it');
  ok(/Сообщение 3/.test(await quote(199).innerText()), 'the quote has its words now');
  await wait(3500); ok(await seen(3), 'the refresh of the chat does not take me away');
  ok(await quote(200).count() === 0, 'an original that is gone: no quote, as before');

  await quote(198).scrollIntoViewIfNeeded(); await wait(600);
  const y = await pg.evaluate(() => scrollY), b = await quote(198).boundingBox();
  const cdp = await ctx.newCDPSession(pg), at = [{ x: b.x + 30, y: b.y + 12 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); await wait(700);
  const menu = await pg.locator('.cc-menu').isVisible();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(1200);
  ok(menu && Math.abs(await pg.evaluate(() => scrollY) - y) < 5, 'a long press on the quote opens the menu and goes nowhere');
  ok(!errs.length, 'no errors on the page ' + errs.join('; '));
  await ctx.close();
}

(async () => {
  await new Promise((r) => srv.listen(0, r));
  const br = await chromium.launch();
  const res = await Promise.allSettled([run(br, DM), run(br, CIRCLE)]);
  await br.close(); srv.close();
  const bad = res.filter((r) => r.status === 'rejected');
  bad.forEach((r) => console.error('✗', r.reason.message));
  process.exit(bad.length ? 1 : 0);
})();
