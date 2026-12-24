// Chats: the mic is held by a finger (touch) and sends on release, survives a touch the phone cuts, a tap records with
// buttons, a long message goes and can be sent again after a failure, seeking and speed; pinned messages for both people.
// Run: local Postgres lmtest as for tests/e2e-dm.cjs plus supabase/chat-long-voice-pins.sql, npm run build, node tests/e2e-chat-pins-voice.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5196', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name] of [[1, 'Ilgiz'], [2, 'Karina'], [3, 'Rustam']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - interval '9 days')`, [uid(n), name]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q(`insert into circles(code, owner) values ('dmdmdm01', $1), ('open0001', $1)`, [uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [uid(1), uid(2)]);
  await Q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'Karina', 'friends'), ('dmdmdm01', $2, 'Ilgiz', 'friends'), ('open0001', $1, 'Open', 'other'), ('open0001', $2, 'Open', 'other')`, [uid(1), uid(2)]);
  await Q(`update members set joined = now() - interval '9 days'`);
  await Q(`insert into circle_open(code, owner, title) values ('open0001', $1, 'Open')`, [uid(1)]);
  const first = (await Q(`insert into chat_msgs(code, uid, kind, body, created) values ('dmdmdm01', $1, 'text', 'Адрес встречи: улица Витоша, 15', now() - interval '3 days') returning id`, [uid(2)]))[0].id;
  await Q(`insert into chat_msgs(code, uid, kind, body, created) select 'dmdmdm01', $1, 'text', 'Сообщение ' || i, now() - interval '2 days' + i * interval '1 minute' from generate_series(1, 150) i`, [uid(1)]);
  const poll = (await Q(`insert into chat_msgs(code, uid, kind, body, ref) values ('dmdmdm01', $1, 'event', 'Когда встречаемся?', '{"t":"poll","o":["Утром","Вечером"]}') returning id`, [uid(2)]))[0].id;

  // the rules of the server
  const one = async (sql, a) => (await Q(`select ${sql} r`, a))[0].r;
  const om = (await Q(`insert into chat_msgs(code, uid, kind, body) values ('open0001', $1, 'text', 'x') returning id`, [uid(2)]))[0].id;
  ok(await one(`lm_chat_pin($1, 't2', $2, true)`, [uid(2), om]) === null, 'in an open circle a guest cannot pin');
  ok((await one(`lm_chat_pin($1, 't1', $2, true)`, [uid(1), om])).pins.length === 1, 'its owner can');
  ok(await one(`lm_chat_pins($1, 't3', 'dmdmdm01')`, [uid(3)]) === null && await one(`lm_chat_pin($1, 't3', $2, true)`, [uid(3), first]) === null, 'a stranger sees and pins nothing');
  const ids = (await Q(`select id from chat_msgs where code = 'dmdmdm01' and kind = 'text' order by id limit 7 offset 5`)).map((x) => x.id);
  for (const i of ids) await one(`lm_chat_pin($1, 't1', $2, true)`, [uid(1), i]);
  const five = (await one(`lm_chat_pins($1, 't2', 'dmdmdm01')`, [uid(2)])).pins.map((p) => String(p.id));
  ok(five.join() === ids.slice(2).reverse().join(), 'at most 5 pins, the newest first');
  await Q('delete from chat_pins');
  const big = Buffer.alloc(8_500_000, 7).toString('base64');
  const t = Date.now(); const bigR = await one(`lm_chat_voice_send($1, 't1', 'open0001', 'audio/mp4', $2, 1200, null)`, [uid(1), big]);
  ok(bigR.sec === 1200, `the server takes 20 minutes, 8.5 MB (${Date.now() - t} ms)`);
  ok((await one(`lm_chat_voice_send($1, 't1', 'open0001', 'audio/mp4', $2, 1200, null)`, [uid(1), 'A'.repeat(12_000_004)])).error === 'big', 'and refuses more than 9 MB');

  const srv = L.server(5196);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const person = async (n, other) => {
    const base = await L.phone(br, 'p' + n), ctx = base.context();
    await ctx.addInitScript(([u, n, other]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + n, name: 'Me', circle: 'dmdmdm01', circles: [{ code: 'dmdmdm01', title: other, kind: 'friends' }] }));
      localStorage.setItem('lm.dm', '["dmdmdm01"]');
    }, [uid(n), n, other]);
    await base.addLocatorHandler(base.locator('.cs-sheet'), async () => { await base.getByText('Позже', { exact: true }).click(); });
    base.setDefaultTimeout(8000);
    await base.goto(BASE + '/app/?chat=dmdmdm01'); await base.locator('.cc-in').waitFor({ timeout: 20000 }); await wait(6000);
    await base.locator('.cc-plus').hover();
    return base;
  };
  const [A, B] = await Promise.all([person(1, 'Karina'), person(2, 'Ilgiz')]);
  global.B1 = B;
  const cdp = await A.context().newCDPSession(A);
  const mic = async () => { const b = await A.locator('.cc-mic').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  const voices = async () => Number((await Q(`select count(*) n from chat_msgs where code = 'dmdmdm01' and kind = 'voice'`))[0].n);

  let p = await mic();
  await touch('touchStart', p); await wait(2600);
  ok(await A.locator('.cc-mic.big').count() === 1 && /0:0[12]/.test(await A.locator('.cc-rec-t').textContent()), 'held for 2.6 s: still recording under the finger');
  ok((await A.locator('.cc-rec-t').textContent()).includes('до 20 мин'), 'the limit shown is 20 minutes');
  await A.screenshot({ path: `${OUT}pv-hold.png` });
  await touch('touchMove', { x: p.x - 60, y: p.y - 10 }); await wait(500);
  ok(await A.locator('.cc-mic.big').count() === 1, 'a finger that drifts a little does not cancel');
  await touch('touchEnd'); await wait(1500);
  ok(await voices() === 1, 'released: sent');

  // a nervous finger: two presses before the microphone answers must not start two recordings (24.12: files without a beginning)
  await A.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.gum = 0; navigator.mediaDevices.getUserMedia = async (c) => { window.gum++; await new Promise((r) => setTimeout(r, 700)); return g(c); }; });
  p = await mic(); await touch('touchStart', p); await wait(90); await touch('touchEnd'); await wait(90); await touch('touchStart', p); await wait(2600); await touch('touchEnd'); await wait(1500);
  if (await A.locator('.cc-rec .cc-send').count()) { await A.locator('.cc-rec .cc-send').click(); await wait(1500); }
  const heads = await Q(`select encode(substring(v.data from 1 for 4), 'hex') h from chat_voice v join chat_msgs m on m.id = v.id where m.code = 'dmdmdm01' order by v.id`);
  ok(await A.evaluate(() => window.gum) === 1 && heads.length === 2 && heads.every((x) => x.h === '1a45dfa3'), 'two quick presses: one recording, the file has its beginning');
  await Q(`delete from chat_msgs where id = (select max(id) from chat_msgs where kind = 'voice' and code = 'dmdmdm01')`);

  p = await mic();
  await touch('touchStart', p); await wait(1500); await touch('touchCancel'); await wait(800);
  ok(await voices() === 1 && await A.locator('.cc-rec .cc-send').count() === 1, 'the phone cut the touch: nothing is sent, recording goes on with buttons');
  await A.locator('.cc-rec .link-btn').click(); await wait(600);
  ok(await voices() === 1 && await A.locator('.cc-rec').count() === 0, '«Отменить» drops it');

  p = await mic();
  await touch('touchStart', p); await wait(1200); await touch('touchMove', { x: p.x - 160, y: p.y }); await wait(200); await touch('touchEnd'); await wait(900);
  ok(await voices() === 1 && await A.locator('.cc-rec').count() === 0, 'a swipe to the left cancels');

  // a tap: hands-free; no internet at the moment of sending
  await A.route(/lm_chat_voice_send/, (r) => r.abort());
  p = await mic(); await touch('touchStart', p); await wait(80); await touch('touchEnd'); await wait(22500);
  await A.screenshot({ path: `${OUT}pv-tap.png` });
  await A.locator('.cc-rec .cc-send').click(); await wait(1500);
  ok(await voices() === 1 && await A.locator('.cc-lost').count() === 1, 'not sent without a connection, but kept');
  await A.screenshot({ path: `${OUT}pv-lost.png` });
  await A.unroute(/lm_chat_voice_send/);
  await A.locator('.cc-lost-go').click(); await wait(1500);
  ok(await voices() === 2 && await A.locator('.cc-lost').count() === 0, 'sent on the second try');

  // the other person: seek and speed
  await wait(3500);
  const v = B.locator('.cc-voice').last();
  await v.locator('.cc-play').click(); await wait(1300);
  const w = await v.locator('.cc-wave').boundingBox();
  await B.mouse.click(w.x + w.width * 0.6, w.y + w.height / 2); await wait(900);
  const at = await v.locator('small').textContent();
  ok(/0:1[2-6]/.test(at), `a tap on the wave jumps there (${at} of 0:22)`);
  await v.locator('.cc-rate').click(); ok((await v.locator('.cc-rate').textContent()) === '1,5×', 'speed 1,5×');
  await B.screenshot({ path: `${OUT}pv-play.png` });
  await v.locator('.cc-play').click();

  // pins
  await A.evaluate(() => window.scrollTo(0, 1e6)); await wait(300);
  const menu = async (pg, id) => { await pg.locator(`[data-mid="${id}"]`).dispatchEvent('contextmenu'); await wait(300); };
  await menu(A, poll); await A.screenshot({ path: `${OUT}pv-menu.png` });
  await A.getByText('Закрепить сверху').click(); await A.locator('.cc-pin').waitFor();
  ok((await A.locator('.cc-pin').textContent()).includes('Когда встречаемся?'), 'a card is pinned');
  await one(`lm_chat_pin($1, 't2', $2, true)`, [uid(2), first]);
  await B.goto(BASE + '/app/?chat=dmdmdm01'); await B.locator('.cc-pin').waitFor({ timeout: 20000 }); await wait(2500); await B.locator('.cc-plus').hover();
  ok((await B.locator('.cc-pin').textContent()).includes('Закреплено 1 из 2') && (await B.locator('.cc-pin').textContent()).includes('Витоша'), 'the other person sees both pins');
  await B.screenshot({ path: `${OUT}pv-pin.png` });
  ok(await B.locator(`[data-mid="${first}"]`).count() === 0, 'the pinned message is far above and not loaded');
  await B.locator('.cc-pin-go').click(); await wait(2500);
  const box = await B.locator(`[data-mid="${first}"]`).boundingBox();
  ok(box && box.y > 60 && box.y < 700, 'a tap loads and shows it');
  await B.screenshot({ path: `${OUT}pv-jump.png` });
  ok((await B.locator('.cc-pin').textContent()).includes('2 из 2'), 'the next tap offers the next pin');
  await B.locator('.cc-pin-x').click(); await wait(1000);
  ok((await Q('select msg_id from chat_pins where code = $1', ['dmdmdm01'])).map((x) => x.msg_id).join() === String(first), 'unpinned for everyone');
  await Q(`update chat_msgs set deleted = true where id = $1`, [first]);
  ok((await one(`lm_chat_pins($1, 't1', 'dmdmdm01')`, [uid(1)])).pins.length === 0, 'a deleted message leaves the pins');
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch(async (e) => { if (global.B1) await global.B1.screenshot({ path: OUT + 'pv-fail.png' }); console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
