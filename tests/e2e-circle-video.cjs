// Cameras and a shared screen in closed circles (28.12.2026): a computer and two phones with fake cameras really see each
// other, the screen goes from one to all, and the server allows only what it must (supabase/circle-video.sql).
// Run: the setup of tests/e2e-circle-calls.cjs plus circle-video.sql; npm run build; LM_DIST=dist node tests/e2e-circle-video.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5197';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Рустам', 4: 'Чужой' };
const C = 'ring01', T = 'Бизнес · Команда';
const rpc = async (fn, n, ...a) => (await Q(`select ${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;
const look = (n) => rpc('lm_room_look', n, C);
const enter = (n, dev, fresh = false) => rpc('lm_room_enter', n, C, dev, fresh, false, false);
const show = (n, room, dev, cam, scr) => rpc('lm_room_show', n, room, dev, cam, scr);
const set = (n, on, who = 'all') => rpc('lm_room_video_set', n, C, on, who);

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of Object.keys(NAMES)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', $4, now() - interval '9 days')`, [uid(n), NAMES[n], n, ['#8a5a2b', '#2f7f7a', '#5a5a9a', '#666666'][n - 1]]);
  await Q(`insert into circles(code, owner) values ($1, $2)`, [C, uid(1)]);
  for (const n of [1, 2, 3]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'biz')`, [C, uid(n), T]);

  // ---------- the rules, straight on the server ----------
  ok((await look(1)).video === false, 'a circle has voice only until its owner switches the pictures on');
  const r1 = (await enter(1, 'dev-1aaaa', true)).room; await enter(2, 'dev-2aaaa'); await enter(3, 'dev-3aaaa');
  ok(await show(2, r1.id, 'dev-2aaaa', true, false) === 'off', 'no camera there');
  ok(await set(2, true) === false && await set(4, true) === false && await set(1, true) === true, 'only the owner switches it on');
  ok(await show(4, r1.id, 'dev-4aaaa', true, false) === 'out' && await show(2, r1.id, 'dev-2zzzz', true, false) === 'out', 'a stranger or an old entry shows nothing');
  ok(await show(2, r1.id, 'dev-2aaaa', true, true) === 'ok' && await show(3, r1.id, 'dev-3aaaa', false, true) === 'busy', 'one screen at a time');
  const seat = async (n) => (await look(1)).room.seats.find((s) => s.uid === uid(n));
  ok((await seat(2)).cam && (await seat(2)).scr && !(await seat(3)).scr, 'everybody knows who shows what');
  await enter(2, 'dev-2bbbb');
  ok(!(await seat(2)).cam && !(await seat(2)).scr, 'coming in anew: the camera and the screen are off');
  ok(await show(3, r1.id, 'dev-3aaaa', false, true) === 'ok', 'and the screen is free for the next one');
  await set(1, true, 'owner');
  ok(!(await seat(3)).scr && await show(3, r1.id, 'dev-3aaaa', false, true) === 'owner' && await show(1, r1.id, 'dev-1aaaa', false, true) === 'ok', '«Только владелец»: a member stops, the owner shows');
  await set(1, false); ok(!(await seat(1)).scr && (await look(1)).room.video === false, 'switched off: every picture goes at once');
  await Q('delete from circle_rooms'); await Q('delete from chat_msgs'); await Q('delete from circle_talk');
  for (const [n, t] of [[3, 'Ролик когда будет?'], [2, 'К пятнице, иншаАллах. План: https://example.com/plan']]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [C, uid(n), t]);

  // ---------- a computer and two phones ----------
  const srv = L.server(5197);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const joined = new Map();
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const all = [];
  const open = async (n, size) => {
    const pg = await L.phone(br, NAMES[n]); all.push(pg);
    for (const [w, x] of [['.nkt-dim', '.nkt-dim'], ['.ai-nudge', '.ai-nudge button']]) await pg.addLocatorHandler(pg.locator(w), () => pg.locator(x).first().dispatchEvent('click')); // greetings of a new person
    if (size) await pg.setViewportSize(size);
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    await pg.context().addInitScript(([u, tk, name, c, t]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.profile', JSON.stringify({ nick: 'nick' + u.slice(-1), name })); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: [{ code: c, title: t, kind: 'biz' }] }));
    }, [uid(n), `t${n}`, NAMES[n], C, T]);
    await pg.goto(BASE + `/app/?chat=${C}`);
    await pg.getByRole('button', { name: 'Присоединиться' }).click({ timeout: 20000 });
    await pg.locator('.vcall-hb').waitFor({ timeout: 25000 });
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const btn = (p, t) => p.locator('.vmeet-bs .vcall-b', { hasText: t });
  const flows = (p, sel) => p.waitForFunction((s) => { const v = document.querySelector(s); return v && v.videoWidth > 0 && v.classList.contains('on') && v.currentTime > 0; }, sel, { timeout: 15000 });
  const tile = (p, n) => p.locator('.vmeet-tile', { hasText: n });
  try {
    const [A, B, D] = await Promise.all([open(1, { width: 1360, height: 820 }), open(2), open(3)]);
    ok(await A.locator('.vcall-hb').getAttribute('aria-label') === 'Начать разговор', 'before: the phone in the header, voice only');
    // a voice conversation first, then the owner switches the pictures on in the middle of it
    await B.locator('.vcall-hb').click(); await B.getByRole('button', { name: 'Начать разговор' }).last().click(); await B.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    ok(await B.locator('.vmeet').count() === 0, 'the voice room looks as it did');
    await D.locator('.vroom-card button').click({ timeout: 15000 }); await D.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    await D.waitForFunction(() => document.querySelectorAll('.vroom-seat.s-on').length === 2, null, { timeout: 15000 });
    await A.locator('.wa-hbtn', { hasText: '⋮' }).click(); await A.locator('.vroom-own summary').click();
    await A.locator('.vroom-own [role=switch]').check(); await wait(900); await A.locator('.vroom-own').scrollIntoViewIfNeeded(); await shot(A, 'video-1-owner.png');
    ok((await look(1)).video === true && /Кто может показать экран/.test(await A.locator('.vroom-own').innerText()), 'the owner switches it on in «Созвоны»');
    await Promise.all([B, D].map((p) => p.locator('.vmeet').waitFor({ timeout: 15000 })));
    await wait(1500); await btn(B, 'Камера').click();
    await flows(D, '.vmeet-tile .vmeet-v'); ok(true, 'in the middle of a talk: a camera switched on reaches the other one, nobody comes in again');
    await btn(B, 'Выйти').click(); await btn(D, 'Выйти').click();
    await wait(1500); ok((await look(1)).room === null, 'and it ends');
    // a meeting from the beginning
    await A.goto(BASE + `/app/?chat=${C}`); await A.locator('.vcall-hb[aria-label="Начать созвон"]').click({ timeout: 25000 });
    // a release came out while the page was open (01.01.2027): its old files are gone from the server, the meeting opens all the same
    await A.context().route('**/app/assets/*', (r) => r.fulfill({ status: 404, body: '' }));
    await A.locator('.vmeet-pre').waitFor(); await wait(400); await shot(A, 'video-2-ask.png');
    ok(await A.locator('.vmeet-pre button').last().getAttribute('aria-pressed') === 'false', 'the camera is off before coming in');
    await A.getByRole('button', { name: 'Начать созвон' }).last().click(); await A.locator('.vmeet.desk.p-in').waitFor({ timeout: 15000 });
    ok(await btn(A, 'Показать экран').isVisible() && await btn(A, 'Камера').isVisible(), 'a page older than the last release: the camera and «Показать экран» are there');
    await B.locator('.vroom-card button').click({ timeout: 15000 }); await B.locator('.vmeet-join .sheet').waitFor(); await wait(400); await shot(B, 'video-2b-join.png');
    ok(/Внутри: Ильгиз\./.test(await B.locator('.vmeet-join').innerText()), '«Войти» asks about the camera and says who is inside');
    await B.locator('.vmeet-join .dim').click({ position: { x: 20, y: 20 } }); ok(await B.locator('.vmeet').count() === 0, 'a tap beside it: nobody comes in');
    await B.locator('.vroom-card button').click(); await B.getByRole('button', { name: 'Войти без камеры' }).click();
    await D.locator('.vroom-card button').click({ timeout: 15000 }); await D.getByRole('button', { name: 'Войти без камеры' }).click();
    await Promise.all([A, B, D].map((p) => p.waitForFunction(() => document.querySelectorAll('.vmeet-tile.s-on').length === 3, null, { timeout: 20000 })));
    ok(await A.evaluate(() => document.querySelectorAll('.vmeet-v').length === 0), 'three inside, all cameras off');
    ok(/Тебя не видно/.test(await B.locator('.vmeet-off').innerText()) && await B.locator('.vmeet-dark').count() === 2, 'without a camera: «Тебя не видно», and the others are marked «камера выключена»');
    await wait(300); await shot(B, 'video-2c-dark.png');
    // no permission: the steps, and trying again
    await D.evaluate(() => { const m = navigator.mediaDevices; window.__gum = m.getUserMedia.bind(m); m.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await D.locator('.vmeet-off .go').click(); await D.locator('.vmeet-how').waitFor(); await wait(7500); await shot(D, 'video-2d-denied.png');
    ok(await D.locator('.vmeet-how li').count() >= 2, 'the camera is refused: the steps stay until they are answered');
    await D.evaluate(() => { navigator.mediaDevices.getUserMedia = window.__gum; });
    await D.getByRole('button', { name: 'Попробовать снова' }).click(); await flows(D, '.vmeet-tile .vmeet-v.mir'); await flows(A, '.vmeet-tile .vmeet-v');
    ok(await D.locator('.vmeet-how, .vmeet-off').count() === 0, 'allowed: «Попробовать снова» turns it on and the others see it');
    await btn(D, 'Камера').click(); await A.waitForFunction(() => !document.querySelector('.vmeet-v')); ok(await D.locator('.vmeet-off').count() === 0, 'switched off by himself: not reminded');
    await btn(D, 'Выйти').click(); await wait(800); await D.locator('.vroom-card button').click({ timeout: 15000 }); await D.getByRole('button', { name: 'Войти с камерой' }).click();
    await flows(A, '.vmeet-tile .vmeet-v'); ok(true, '«Войти с камерой»: the others see him at once');
    await btn(D, 'Камера').click(); await A.waitForFunction(() => !document.querySelector('.vmeet-v'));
    await B.locator('.vmeet-off .go').click(); await btn(A, 'Камера').click();
    await Promise.all([flows(A, '.vmeet-tile .vmeet-v:not(.mir)'), flows(D, '.vmeet-tile:nth-child(2) .vmeet-v'), flows(B, '.vmeet-tile .vmeet-v.mir'), flows(B, '.vmeet-tile .vmeet-v:not(.mir)')]);
    ok(await tile(D, 'Ты').locator('video').count() === 0, 'two cameras are seen by all three, the third one shows the profile picture');
    await wait(1200); await shot(B, 'video-3-tiles.png'); await shot(A, 'video-4-desk-tiles.png');
    // the screen
    await btn(A, 'Показать экран').click(); await A.locator('.vmeet-bar').waitFor({ timeout: 10000 });
    await Promise.all([B, D].map((p) => flows(p, '.vmeet-stage .vmeet-v')));
    await wait(1200); await shot(A, 'video-5-sharing.png'); await shot(B, 'video-6-phone-watch.png');
    const got = await B.evaluate(() => { const v = document.querySelector('.vmeet-stage video'); return [v.videoWidth, v.videoHeight]; });
    ok(got[0] >= 640, `the screen reaches both phones (${got.join('×')})`);
    ok(/Ильгиз показывает экран/.test(await B.locator('.vmeet-top').innerText()), 'and says whose it is');
    await btn(D, 'Экран').click();
    ok(/уже показывает/.test(await D.locator('.vmeet-notes').innerText()), 'a second screen: «уже показывает другой человек»');
    await B.locator('.vmeet-full').click(); await wait(400); await shot(B, 'video-7-full.png');
    const z = await B.evaluate(() => { const b = document.querySelector('.vmeet-stage.big video').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
    ok(z[0] === 390 && z[1] === 844, 'the whole phone, turned on its side');
    await B.locator('.vmeet-zoom').dblclick({ position: { x: 200, y: 400 } }); await wait(200);
    ok(/scale\(2\.5\)/.test(await B.locator('.vmeet-zoom > div').getAttribute('style')), 'a double tap makes it larger');
    await B.locator('.vmeet-full').click();
    // a phone on its side
    await B.setViewportSize({ width: 844, height: 390 }); await wait(500); await shot(B, 'video-8-landscape.png'); await B.setViewportSize({ width: 390, height: 844 });
    // the chat goes on
    await btn(B, 'Чат').click(); await B.locator('.vcall-tab').waitFor(); await B.locator('.vmeet-who').first().waitFor({ timeout: 10000 });
    await wait(500); await shot(B, 'video-9-card.png');
    await B.locator('.cc-field textarea').fill('Вижу план, всё ясно'); await B.locator('.cc-send').click();
    await A.locator('.vmeet-msg', { hasText: 'Вижу план' }).waitFor({ timeout: 10000 });
    await A.locator('.vmeet-chat input').fill('Вот файл с планом'); await A.locator('.vmeet-chat form button').click();
    await B.getByText('Вот файл с планом').first().waitFor({ timeout: 10000 });
    ok(await A.locator('.vmeet-msg a').count() === 1 && /Абдуллах/.test(await A.locator('.vmeet-msgs').innerText()), 'the chat next to the screen works both ways, with names and links');
    await B.locator('.vcall-tab-b').click(); await flows(B, '.vmeet-stage .vmeet-v'); ok(true, 'back from the chat: the screen is there');
    // folded on the computer: the strip keeps saying it
    await A.getByRole('button', { name: 'Свернуть' }).click(); await A.locator('.vcall-tab.amber').waitFor(); await wait(300); await shot(A, 'video-10-strip.png');
    await A.locator('.vcall-tab').hover(); await A.locator('.vcall-tab .stop').click(); await B.locator('.vmeet-stage').waitFor({ state: 'detached', timeout: 10000 });
    ok(true, '«Остановить» in the strip: the screen is gone for everybody');
    await A.locator('.vcall-tab-b').click(); await A.locator('.vmeet').waitFor();
    await D.evaluate(() => { const g = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getDisplayMedia = async (o) => (window.__scr = await g(o)); });
    await btn(D, 'Экран').click(); await flows(A, '.vmeet-stage .vmeet-v'); await wait(1000); await shot(A, 'video-11-desk-watch.png');
    ok(true, 'the next one shows his screen, the computer watches');
    await D.evaluate(() => { const t = window.__scr.getVideoTracks()[0]; t.stop(); t.onended?.(); }); await A.locator('.vmeet-stage').waitFor({ state: 'detached', timeout: 10000 });
    ok(true, 'stopped by the browser: gone too');
    // the owner leaves the screen to himself, then switches everything off
    await set(1, true, 'owner'); await wait(6000); await btn(D, 'Экран').click(); ok(/только владелец/.test(await D.locator('.vmeet-notes').innerText()), '«Только владелец»: a member is told so');
    // a phone that cannot show
    await D.evaluate(() => { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 15) Chrome/143 Mobile' }); });
    await btn(D, 'Экран').click(); await D.locator('.vmeet-sheet').waitFor(); await wait(300); await shot(D, 'video-12-android.png');
    ok(/Android/.test(await D.locator('.vmeet-sheet').innerText()), 'Android: why not, and a link for the computer');
    await D.getByRole('button', { name: 'Понятно' }).click();
    const cams = () => A.evaluate(() => document.querySelectorAll('.vmeet-tile video.mir').length);
    ok(await cams() === 1, 'my camera is on');
    await set(1, false); await A.locator('.vmeet').waitFor({ state: 'detached', timeout: 15000 });
    ok(await A.locator('.vroom.p-in').count() === 1, 'switched off in the middle: the voice goes on without pictures');
    await A.locator('.vcall-b', { hasText: 'Выйти' }).click();
    await wait(500); ok(await A.evaluate(() => window.__pcs.every((p) => p.signalingState === 'closed')), 'the connections are closed');
  } catch (e) { for (const [i, p] of all.entries()) if (!p.isClosed()) await shot(p, `video-fail-${i}.png`).catch(() => {}); console.error(L.errors.slice(0, 6)); throw e; }
  const errs = L.errors.filter((e) => /PAGEERR|console/.test(e)); if (errs.length) console.log('page errors:', errs.slice(0, 5));
  console.log('ALL OK'); await br.close(); srv.close?.(); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
