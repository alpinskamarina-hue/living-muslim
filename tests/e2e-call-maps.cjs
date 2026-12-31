// A call over other apps (30.12.2026, src/callPip.ts, components/OnRoad.tsx): «Окошко» on Android really opens the browser's small
// window and its buttons work, an iPhone gives the advice «В дороге» and says «Тебя снова слышно» after another app.
// Run: the same database as for tests/e2e-dm-calls.cjs; the small window needs a real screen:
// npm run build; LM_DIST=dist xvfb-run -a node tests/e2e-call-maps.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5198', OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах' }, DM = 'dmcall01', C = 'ring01', T = 'Семья';
const UA = { 1: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 2: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1' };

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $3), ($2, $3)`, [DM, C, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:Семья')`, [DM, uid(1), uid(2)]);
  for (const [c, n, t] of [[DM, 1, NAMES[2]], [DM, 2, NAMES[1]], [C, 1, T], [C, 2, T]]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [c, uid(n), t]);
  for (const n of [1, 2]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, 'Салям', now() - interval '20 minutes')`, [DM, uid(n)]);
  L.server(5198);
  const br = await L.chromium.launch({ headless: false, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const joined = new Map();
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const open = async (n) => {
    const pg = await L.phone(br, NAMES[n]);
    for (const [w, x] of [['.nkt-dim', '.nkt-dim'], ['.ai-nudge', '.ai-nudge button']]) await pg.addLocatorHandler(pg.locator(w), () => pg.locator(x).first().dispatchEvent('click'));
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    await pg.context().addInitScript(([u, tk, name, ua, dm, other, ouid, c, t]) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => ua });
      if (/iPhone/.test(ua)) Object.defineProperty(navigator, 'standalone', { get: () => true });
      window.__act = {}; const S = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
      navigator.mediaSession.setActionHandler = (a, f) => { window.__act[a] = f; S(a, f); };
      const G = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (x) => { const s = await G(x); if (x.audio) window.__mic = s.getAudioTracks()[0]; return s; };
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.firstrun', '1'); localStorage.setItem('lm.profile', JSON.stringify({ nick: 'nick' + u.slice(-1), name })); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: dm, circles: [{ code: dm, title: other, kind: 'friends' }, { code: c, title: t, kind: 'friends' }] }));
      localStorage.setItem('lm.dm', JSON.stringify([dm]));
      localStorage.setItem('lm.dms', JSON.stringify([{ code: dm, uid: ouid, name: other, nick: null, color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:Семья', mine: true, muted: false, pinned: false, hidden: false, blocked: false }]));
    }, [uid(n), `t${n}`, NAMES[n], UA[n], DM, NAMES[3 - n], uid(3 - n), C, T]);
    await pg.goto(BASE + `/app/?chat=${DM}`);
    return pg;
  };
  const pages = [];
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const pip = (p) => p.evaluate(() => Boolean(document.pictureInPictureElement));
  const b = (p, t) => p.locator('.vcall-b', { hasText: t });
  // another app in front: the page is hidden, an iPhone also silences the microphone
  const leave = (p, mute) => p.evaluate((m) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); if (m) { Object.defineProperty(window.__mic, 'muted', { configurable: true, get: () => true }); window.__mic.dispatchEvent(new Event('mute')); } }, mute);
  const back = (p, mute) => p.evaluate((m) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); if (m) { Object.defineProperty(window.__mic, 'muted', { configurable: true, get: () => false }); window.__mic.dispatchEvent(new Event('unmute')); } }, mute);
  try {
    const A = await open(1), B = await open(2); pages.push(A, B);
    await A.locator('.vcall-hb').click({ timeout: 25000 });
    await B.getByRole('button', { name: 'Ответить' }).click({ timeout: 15000 });
    await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 15000 })));
    // ---------- Android ----------
    ok(await b(A, 'Окошко').count() === 1 && await b(A, 'В дороге').count() === 0, 'Android: «Окошко»');
    await b(A, 'Окошко').click(); await A.getByText('Окошко открыто').waitFor({ timeout: 6000 });
    ok(await pip(A), 'the small window is really open'); await wait(1200); await shot(A, 'maps-1-android.png');
    const pic = await A.evaluate(() => { const v = document.querySelector('.vcall-pip'), c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/png'); });
    fs.writeFileSync(OUT + 'maps-2-window.png', Buffer.from(pic.split(',')[1], 'base64'));
    const f = () => A.evaluate(() => document.querySelector('.vcall-pip').getVideoPlaybackQuality().totalVideoFrames);
    await leave(A); const f1 = await f(); await wait(3200); ok(await f() - f1 >= 2, 'with another app in front the minutes go on');
    await A.evaluate(() => window.__act.togglemicrophone({ action: 'togglemicrophone' })); ok(await A.evaluate(() => window.__mic.enabled) === false, 'its microphone button mutes');
    await A.evaluate(() => window.__act.togglemicrophone({ action: 'togglemicrophone' })); ok(await A.evaluate(() => window.__mic.enabled) === true, 'and unmutes');
    await back(A); await wait(500); ok(!(await pip(A)) && await A.locator('.vcall.p-talk').count() === 1 && await A.locator('.vcall-pip').count() === 0, 'back in the app: the window goes, the talk stays');
    ok(await A.getByText('Тебя снова слышно').count() === 0, 'the microphone was on all the time: nothing to tell');
    // ---------- iPhone ----------
    await b(B, 'В дороге').click(); await B.getByText('Сразу вернись в Living Muslim').waitFor(); await wait(400); await shot(B, 'maps-3-iphone.png');
    await B.getByRole('button', { name: 'Понятно' }).click();
    await leave(B, true); await wait(3000); await back(B, true);
    await B.getByText('Тебя снова слышно').waitFor({ timeout: 3000 }); ok(/не слышали [34] сек/.test(await B.locator('.vcall-why').innerText()), 'iPhone: it says for how long one was not heard'); await shot(B, 'maps-4-back.png');
    await wait(9500); ok(await B.getByText('Тебя снова слышно').count() === 0, 'and the words go by themselves');
    // hanging up on the window
    await b(A, 'Окошко').click(); await A.getByText('Окошко открыто').waitFor({ timeout: 6000 });
    await A.evaluate(() => window.__act.hangup({ action: 'hangup' })); await B.locator('.vcall.p-talk').waitFor({ state: 'detached', timeout: 10000 });
    await wait(400); ok(!(await pip(A)) && await A.evaluate(() => window.__act.hangup === null), '«Завершить» on the window ends the call and puts the window away');
    // the phone forbids it
    await wait(2500); await A.evaluate(() => { HTMLVideoElement.prototype.requestPictureInPicture = () => Promise.reject(new Error('no')); });
    await A.locator('.vcall-hb').click(); await b(A, 'Окошко').click(); await A.getByText('Окошко не открылось').waitFor({ timeout: 6000 }); ok(await A.locator('.vcall-pip').count() === 0, 'refused: it says where to allow it');
    await b(A, 'Отменить').click();
    // ---------- a circle: voice, then with cameras ----------
    for (const video of [false, true]) {
      if (video) await Q(`select lm_room_video_set($1, 't1', $2, true, 'all')`, [uid(1), C]);
      for (const p of [A, B]) { await p.evaluate((c) => { const x = JSON.parse(localStorage.getItem('lm.cloud')); x.circle = c; localStorage.setItem('lm.cloud', JSON.stringify(x)); }, C); await p.goto(BASE + `/app/?chat=${C}`); if (!video) await p.getByRole('button', { name: 'Присоединиться' }).click({ timeout: 20000 }); }
      await A.locator('.vcall-hb').click({ timeout: 25000 }); await A.getByRole('button', { name: video ? 'Начать созвон' : 'Начать разговор' }).last().click();
      await B.locator('.vroom-card button').click({ timeout: 15000 }); if (video) await B.getByRole('button', { name: 'Войти без камеры' }).click();
      await A.waitForFunction((s) => document.querySelectorAll(s).length === 2, video ? '.vmeet-tile.s-on' : '.vroom-seat.s-on', { timeout: 15000 });
      await A.getByRole('button', { name: 'Окошко' }).click(); await A.getByText('Окошко открыто').waitFor({ timeout: 6000 }); ok(await pip(A), `${video ? 'a meeting with cameras' : 'a talk in a circle'}: the window too`);
      ok(await B.getByRole('button', { name: 'В дороге' }).count() === 1, 'and the advice on an iPhone'); await wait(600); await shot(A, `maps-${video ? 6 : 5}-circle.png`);
      await A.evaluate(() => window.__act.hangup({ action: 'hangup' })); await A.locator('.vroom').waitFor({ state: 'detached', timeout: 5000 }); await B.getByRole('button', { name: 'Выйти' }).click(); await wait(1200);
    }
    ok(!L.errors.length, `no errors on the pages ${L.errors.slice(0, 3).join(' | ')}`);
    console.log('ALL OK');
  } catch (e) { console.error('✗', e.message); for (const [i, p] of pages.entries()) await shot(p, `maps-fail-${i + 1}.png`).catch(() => {}); process.exitCode = 1; }
  await br.close(); process.exit();
})().catch((e) => { console.error(e); process.exit(1); });
