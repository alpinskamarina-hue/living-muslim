// What was heard or read goes pale, what is new stays bright: voice messages and texts, a personal chat and a circle (29.12.2026).
// Run: npm run build; node tests/e2e-chat-heard.cjs  (no database: the chat's server is played here)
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


// 3 seconds of a quiet tone
const WAV = (() => { const n = 24000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin(i / 5) * 3000, 44 + i * 2); return b.toString('base64'); })();
// 1 is older than the phone's memory of voices; 11 is the last one read before
const T = ['voice', 'Салам алейкум! Сейчас надиктую по Никаху', 'voice', 'voice', 'voice', 'voice', 'voice', 'me:Ва алейкум ассалам, слушаю', 'mevoice', 'Там ещё про анкеты', 'me:Хорошо', 'И посмотри, пожалуйста, макет до вечера', 'voice', 'Жду ответа, ин ша Аллах'];
const msgs = T.map((t, i) => { const v = t.endsWith('voice'); return { id: i + 1, uid: uid(t.startsWith('me') ? 1 : 2), kind: v ? 'voice' : 'text', body: v ? '' : t.replace('me:', ''), ref: null, sec: v ? 3 : null, bars: v ? Array.from({ length: 26 }, (_, k) => 2 + ((i * 5 + k * 7) % 9)) : null, reacts: {}, deleted: false, at: i ? new Date(Math.max(Date.now() - (30 - i) * 60000, Date.parse('2026-12-28T10:00:00Z'))).toISOString() : '2026-12-20T10:00:00Z', voice: v }; });

async function run(br, code, dark) {
  const ok = (c, m) => { if (!c) throw new Error(`[${code}] ${m}`); console.log('✓', `[${code}]`, m); };
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ru-RU', serviceWorkers: 'block' });
  await ctx.route(/supabase\.co/, async (rt) => {
    const fn = new URL(rt.request().url()).pathname.split('/').pop(), a = JSON.parse(rt.request().postData() || '{}');
    const send = (b, status = 200) => rt.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (fn === 'lm_chat_list') {
      const l = a.p_before ? msgs.filter((m) => m.id < a.p_before).slice(-60) : a.p_after ? msgs.filter((m) => m.id > a.p_after) : msgs.slice(-60);
      if (a.p_before) await wait(150);
      return send({ msgs: l, seen: 11, voice: true, owner: uid(1) });
    }
    if (fn === 'lm_state') return send({ owner: uid(1), members: PEOPLE.map(([u, name]) => ({ uid: u, name, color: '#2f7f7a' })), docs: PEOPLE.map(([u, name]) => ({ coll: 'circle', key: u, data: { name, day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() } })) });
    if (fn === 'lm_chat_voice') return send({ mime: 'audio/wav', b64: WAV });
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
  await pg.locator('.cc-in').waitFor({ timeout: 20000 }); await pg.locator('[data-mid="14"]').waitFor();
  await pg.locator('.cc-in').hover(); // the consent sheet that opens by itself is put off here
  const cls = (id) => pg.locator(`[data-mid="${id}"] .cc-voice`).getAttribute('class');
  const is = async (id, w, ms = 6000) => { for (let i = 0; i < ms / 100; i++) { if ((await cls(id)).split(' ').includes(w)) return true; await wait(100); } return false; };
  const play = (id) => pg.locator(`[data-mid="${id}"] .cc-play`).tap();
  const lit = (id) => pg.locator(`[data-mid="${id}"] .cc-fresh:not(.off)`).count();
  const name = `heard-${code}${dark ? '-dark' : ''}`;

  ok(await lit(12) === 1 && await lit(14) === 1 && await lit(10) === 0 && await lit(2) === 0, 'new texts have the light, read ones have not');
  await pg.screenshot({ path: `${OUT}${name}-1.png` });
  ok(await is(1, 'heard') && await is(3, 'new') && await is(13, 'new'), 'voices not heard are bright, one from before the memory of the phone is not');
  ok(!/ (new|heard)/.test(await cls(9)), 'my own voice message looks as always');
  await play(3); await wait(1200); ok(await is(3, 'new', 100), 'while it plays it is bright'); await play(3); await wait(300);
  ok(await is(3, 'new', 100), 'stopped in the middle: still bright');
  await play(3); ok(await is(3, 'heard'), 'heard to the end: pale');
  await play(4); ok(await is(4, 'heard'), 'the second one too'); ok(await is(5, 'new', 100), 'the next one stays bright');
  await play(3); await wait(500); ok(!/ (new|heard)/.test(await cls(3)), 'played again: not pale meanwhile'); await play(3); ok(await is(3, 'heard'), 'then pale again');
  await pg.locator('[data-mid="14"]').scrollIntoViewIfNeeded(); await wait(5500);
  ok(await lit(12) === 0 && await lit(14) === 0, 'the light on read texts went out by itself');
  await pg.screenshot({ path: `${OUT}${name}-2.png` });
  if (dark) await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await pg.locator('[data-mid="5"]').evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(700);
  await pg.screenshot({ path: `${OUT}${name}-3.png` });
  ok(await pg.evaluate(() => localStorage.getItem('lm.heard')) === '[3,4]', 'only the numbers are kept');
  await wait(500); await pg.evaluate(() => { localStorage.removeItem('lm.heard'); localStorage.removeItem('lm.heard.seed'); });
  await pg.goto(`http://localhost:${srv.address().port}/app/?chat=${code}`); await pg.locator('[data-mid="14"]').waitFor();
  ok(await is(3, 'heard') && await is(4, 'heard') && await is(5, 'new', 100), 'voices opened before this list existed are known from the memory of the phone');
  await pg.goto(`http://localhost:${srv.address().port}/app/?chat=${code}`); await pg.locator('[data-mid="14"]').waitFor(); ok(await is(3, 'heard') && await is(5, 'new', 100), 'and after opening the app again');
  ok(!errs.length, 'no errors on the page ' + errs.join('; '));
  await ctx.close();
}

(async () => {
  await new Promise((r) => srv.listen(0, r));
  const br = await chromium.launch();
  const res = await Promise.allSettled([run(br, DM), run(br, CIRCLE), run(br, DM, true)]);
  await br.close(); srv.close();
  const bad = res.filter((r) => r.status === 'rejected');
  bad.forEach((r) => console.error('✗', r.reason.message));
  process.exit(bad.length ? 1 : 0);
})();
