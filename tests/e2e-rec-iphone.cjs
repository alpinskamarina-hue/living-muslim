// Holding the mic on an iPhone (27.12.2026): the microphone answers late, or the phone's own «Allow?» window takes the
// finger and the page is not told. The recording must go on with buttons and must not be thrown away.
// Run: local Postgres lmtest as for tests/e2e-dm.cjs, npm run build, LM_DIST=dist node tests/e2e-rec-iphone.cjs
const L = require('./e2e-lib.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const U = '00000000-0000-4000-a000-000000000001', V = '00000000-0000-4000-a000-000000000002';
(async () => {
  await L.db.connect();
  const Q = L.q;
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const u of [U, V]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, created) values ($1, 'nick' || $2, true, 'x', 'Karina', 'f', now() - interval '9 days')`, [u, u.slice(-1)]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q(`insert into circles(code, owner) values ('circle01', $1)`, [U]);
  for (const u of [U, V]) await Q(`insert into members(code, uid, title, kind) values ('circle01', $1, 'Круг', 'friends')`, [u]);
  for (const u of [U, V]) await Q(`insert into docs(code, coll, key, data) values ('circle01', 'circle', $1, $2)`, [u, { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  const srv = L.server(5197);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const A = await L.phone(br, 'A');
  await A.context().routeWebSocket(/supabase\.co/, (w) => w.close());
  await A.context().addInitScript(([u]) => {
    localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Karina', circle: 'circle01', circles: [{ code: 'circle01', title: 'Круг', kind: 'friends' }] }));
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.micWait = 0;
    navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => setTimeout(r, window.micWait)); return (window.lastMic = await g(c)); };
  }, [U]);
  await A.goto('http://localhost:5197/app/?chat=circle01'); await A.locator('.cc-mic').waitFor({ timeout: 20000 }); await wait(1500);
  const cdp = await A.context().newCDPSession(A);
  const at = async () => { const b = await A.locator('.cc-mic').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  const voices = async () => Number((await Q(`select count(*) n from chat_msgs where kind = 'voice'`))[0].n);
  const slow = (ms) => A.evaluate((x) => { window.micWait = x; }, ms);
  const buttons = () => A.locator('.cc-rec .cc-send').count();
  const drop = async () => { await A.locator('.cc-rec .link-btn').click(); await wait(300); };

  let p = await at(); await touch('touchStart', p); await wait(2200); await touch('touchEnd'); await wait(900);
  ok(await voices() === 1, 'an ordinary hold: released and sent');

  await slow(800); p = await at(); await touch('touchStart', p); await wait(1500); await touch('touchEnd'); await wait(500);
  ok(await buttons() === 1, 'the microphone woke late, half a second of sound: not thrown away, goes on with buttons');
  await drop();

  await slow(800); p = await at(); await touch('touchStart', p); await wait(2700); await touch('touchEnd'); await wait(900);
  ok(await voices() === 2, 'woke late but held on: sent on release');

  // the «Allow?» window: the page hears nothing about the finger until the next touch
  await slow(2000); p = await at(); await touch('touchStart', p); await wait(2600);
  ok(await buttons() === 1, 'the permission window was there: recording goes on with buttons');
  await touch('touchEnd'); await wait(1300);
  ok(await buttons() === 1 && await voices() === 2, 'a late «finger up» does not cut it');
  await A.locator('.cc-rec .cc-send').click(); await wait(900);
  ok(await voices() === 3, '«Отправить» sends it');

  // a quick «Allow»: the finger is gone, the page thinks it is held; the next touch must not end the recording
  await slow(600); p = await at();
  await A.locator('.cc-mic').dispatchEvent('pointerdown', { clientX: p.x, clientY: p.y, bubbles: true }); await wait(1900);
  ok(await A.locator('.cc-mic.big').count() === 1, 'the finger was lost without a word');
  await touch('touchStart', p); await wait(60); await touch('touchEnd'); await wait(500);
  ok(await buttons() === 1 && await voices() === 3, 'the next touch keeps the recording, with buttons');
  await drop(); ok(await A.locator('.cc-rec').count() === 0 && await voices() === 3, '«Отменить» drops it');

  // another app takes the microphone in the first second
  await slow(0); p = await at(); await touch('touchStart', p); await wait(600); await A.evaluate(() => window.lastMic.getTracks().forEach((t) => t.stop())); await wait(500); await touch('touchEnd');
  ok(/Телефон прервал запись/.test(await A.locator('.cc-note').innerText()), 'cut by the phone: the reason is said');
  await br.close(); srv.close(); await L.db.end(); console.log('ALL OK'); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message, L.errors.slice(0, 5)); process.exit(1); });
