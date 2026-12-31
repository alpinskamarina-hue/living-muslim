// Video calls in chats of two, only for people on the owner's list (31.12.2026): the rules on the server, then two browsers with
// a fake camera really see each other. Run like tests/e2e-dm-calls.cjs, with supabase/dm-video.sql added to the database.
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const PORT = 5199, BASE = `http://localhost:${PORT}`;
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Марьям' };
const CODE = 'dmcall01', CODE2 = 'dmcall02';
const rpc = async (fn, n, ...a) => (await Q(`select ${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2, 3]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $4, true, 'x', $2, $3, '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], n === 3 ? 'f' : 'm', String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $3), ($2, $3), ('circle01', $4)`, [CODE, CODE2, uid(1), uid(2)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $3, $4, 'c:Братья · Фаджр'), ($2, $3, $5, 'a:job')`, [CODE, CODE2, uid(1), uid(2), uid(3)]);
  for (const [c, n, t] of [[CODE, 1, NAMES[2]], [CODE, 2, NAMES[1]], [CODE2, 1, NAMES[3]], [CODE2, 3, NAMES[1]], ['circle01', 2, 'Мой круг']]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [c, uid(n), t]);
  for (const [c, n, t] of [[CODE, 1, 'Ассаляму алейкум!'], [CODE, 2, 'Ва алейкум ассалям'], [CODE2, 1, 'Салям'], [CODE2, 3, 'Ва алейкум']]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [c, uid(n), t]);

  // ---------- the owner is on the list by himself ----------
  await Q(`delete from lm_team`); await Q(`insert into auth.users(id, email) values ($1, 'Owner@x.test') on conflict do nothing`, [uid(9)]);
  await Q(`update users set auth_id = $2 where uid = $1`, [uid(1), uid(9)]); await Q(`insert into lm_team(email, name, role, active) values ('owner@x.test', 'И', 'super', true)`);
  await su.query(fs.readFileSync(__dirname + '/../supabase/dm-video.sql', 'utf8'));
  ok((await Q('select nick from _lm_video_list()')).map((x) => x.nick).join() === 'nick1', 'after the SQL only the owner is on the list');
  // ---------- the rules ----------
  const can = async (n, c) => (await rpc('lm_call_can', n, c)).video;
  ok(await can(1, CODE) === true && await can(2, CODE) === false, 'the camera button: for him, not for the other one');
  ok(await can(1, CODE2) === false && (await rpc('lm_call_can', 1, CODE2)).r === 'ok', 'brother and sister: voice yes, video no');
  await rpc('lm_call_settings_set', 1, '{"vbro":true}'); ok(await can(1, CODE2) === false, 'the brother cannot switch it on for her');
  ok((await rpc('lm_call_settings', 3)).video === true && (await rpc('lm_call_settings', 2)).video === true, 'both see the setting, they have a chat with him');
  await rpc('lm_call_settings_set', 3, '{"vbro":true}'); ok(await can(1, CODE2) === true && await can(3, CODE2) === false, 'she allowed it: he may');
  await rpc('lm_call_settings_set', 3, '{"vbro":false}');
  let c = (await rpc('lm_call_start_video', 2, CODE, 'Vb')).call; ok(c.video === false && c.cam === true, 'who is not on the list starts only a voice call');
  await rpc('lm_call_end', 2, c.id, '');
  c = (await rpc('lm_call_start_video', 1, CODE2, 'Va')).call; ok(c.video === false && c.cam === false, 'with the sister: voice, no camera inside');
  ok(await rpc('lm_call_cam', 1, c.id, 'Va', 1) === false, 'and the camera cannot be forced');
  await rpc('lm_call_end', 1, c.id, '');
  c = (await rpc('lm_call_start_video', 1, CODE, 'Va')).call; ok(c.video && c.cam, 'on the list: a video call');
  ok((await rpc('lm_call_answer', 2, c.id, 'oldapp')).cam === true && (await rpc('lm_call_poll', 1, c.id, 'Va', 0)).call.cam === false, 'the other phone has an older app: the caller is told');
  await rpc('lm_call_end', 1, c.id, '');
  ok((await Q(`select ref from chat_msgs where kind = 'event' order by id desc limit 1`))[0].ref.v === 1, 'the chat line has the mark of video');
  ok((await rpc('lm_calls_list', 1, false, null, null)).items[0].v === true, 'and the history too');
  for (const f of [`_lm_video_allow('nick2', true)`, '_lm_video_list()', 'call_video']) { const e = await Q(`begin; set local role anon; select * from ${f}`).then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', `${f} is closed to the public key`); }
  ok((await Q(`select _lm_video_allow('@Nick2', true) r`))[0].r === 'nick2: video is on' && await can(2, CODE), 'a nick is added');
  ok((await Q(`select _lm_video_allow('nick2', false) r`))[0].r === 'nick2: video is off' && !(await can(2, CODE)), 'and taken off');
  ok(/no such nick/.test((await Q(`select _lm_video_allow('nobody', true) r`))[0].r), 'a wrong nick is said');
  const clean = async () => { await Q('delete from dm_calls'); await Q(`delete from chat_msgs where kind = 'event'`); };
  await clean();

  // ---------- two browsers ----------
  const srv = L.server(PORT);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const joined = new Map();
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const open = async (n, circle, path) => {
    const pg = await L.phone(br, NAMES[n]);
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    await pg.context().addInitScript(([u, tk, name, c, dms]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      window.__cams = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (o) => { if (o.video && window.__nocam) throw new DOMException('no', 'NotAllowedError'); const s = await g(o); s.getVideoTracks().forEach((t) => window.__cams.push({ t, face: o.video.facingMode })); return s; };
      const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (q === '(pointer: coarse)' ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q));
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: dms.map((d) => ({ code: d[0], title: d[1], kind: 'friends' })) }));
      localStorage.setItem('lm.dm', JSON.stringify(dms.filter((d) => d[0] !== 'circle01').map((d) => d[0])));
      localStorage.setItem('lm.dms', JSON.stringify(dms.filter((d) => d[0] !== 'circle01').map((d) => ({ code: d[0], uid: d[2], name: d[1], nick: null, color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:Братья · Фаджр', mine: true, muted: false, pinned: false, hidden: false, blocked: false }))));
    }, [uid(n), `t${n}`, NAMES[n], circle, n === 1 ? [[CODE, NAMES[2], uid(2)]] : [['circle01', 'Мой круг', ''], [CODE, NAMES[1], uid(1)]]]);
    await pg.goto(BASE + path);
    return pg;
  };
  const [A, B] = await Promise.all([open(1, CODE, `/app/?chat=${CODE}`), open(2, CODE, `/app/?chat=${CODE}`)]);
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const btn = (p, n) => p.locator('.vcall').getByRole('button', { name: n, exact: true });
  const frames = (p) => p.evaluate(async () => { let f = 0; const pc = window.__pcs.at(-1); (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') f = Math.max(f, r.framesDecoded || 0); }); return f; });
  const heard = (p) => p.evaluate(async () => { let e = 0; (await window.__pcs.at(-1).getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') e = r.totalAudioEnergy || 0; }); return e; });
  const lens = (p) => p.evaluate(() => window.__cams.filter((x) => x.t.readyState === 'live').length);
  const cam = A.locator('.vcall-hv');
  await cam.waitFor({ timeout: 20000 }); await B.locator('.vcall-hb').waitFor();
  ok(await B.locator('.vcall-hv').count() === 0, 'the camera is in his header, the other one has only the phone');
  await wait(1200); await shot(A, 'dv-1-chat.png');
  await cam.click();
  await B.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  await A.locator('.vcam-big .vmeet-v.on.mir').waitFor();
  ok(/Видеозвонок · Звоним/.test(await A.locator('.vcall').innerText()) && await lens(B) === 0, 'he sees himself; the camera of the other one is not touched');
  ok(/Видеозвонок · Братья/.test(await B.locator('.vcall').innerText()), 'it rings as a video call');
  await wait(500); await Promise.all([shot(A, 'dv-2-out.png'), shot(B, 'dv-3-in.png')]);
  await btn(B, 'С видео').click();
  await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk .vcam-big .vmeet-v.on:not(.mir)').waitFor({ timeout: 15000 })));
  await wait(2500);
  const [fa, fb, ea, eb] = await Promise.all([frames(A), frames(B), heard(A), heard(B)]);
  ok(fa > 10 && fb > 10 && ea > 0 && eb > 0, `they see and hear each other (${fa} and ${fb} frames)`);
  await Promise.all([shot(A, 'dv-4-talk.png'), shot(B, 'dv-4b-talk.png')]);
  await A.locator('.vcam-me').click(); await A.locator('.vcam-big .mir').waitFor(); ok(await A.locator('.vcam-me .vmeet-v:not(.mir)').count() === 1, 'a tap on the small picture swaps them');
  await A.locator('.vcam-me').click();
  const sdp = await A.evaluate(() => window.__pcs.at(-1).localDescription.sdp);
  await btn(A, 'Повернуть').click(); await wait(1200);
  ok(await A.evaluate(() => window.__cams.at(-1).face) === 'environment' && await lens(A) === 1 && await A.locator('.vcam-me .mir').count() === 0, '«Повернуть»: the other camera, not mirrored, only one is open');
  // folded: the camera rests, the voice goes on
  await btn(A, 'В чат').click(); await A.locator('.vcall-tab').waitFor(); await wait(700);
  ok(await lens(A) === 0, 'folded: the camera is really off');
  await B.getByText('Камера собеседника на паузе').waitFor({ timeout: 5000 }); await wait(300); await Promise.all([shot(A, 'dv-6-fold.png'), shot(B, 'dv-6b-paused.png')]);
  const h1 = await heard(B); await wait(1500); ok(await heard(B) > h1, 'and the voice goes on');
  await A.locator('.vcall-tab-b').click(); await A.locator('.vcam-me').waitFor(); await B.locator('.vcam-big .vmeet-v.on:not(.mir)').waitFor({ timeout: 6000 });
  ok(await lens(A) === 1, 'opened again: the picture is back');
  // weak internet
  await A.evaluate(() => { const pc = window.__pcs.at(-1), g = pc.getStats.bind(pc); window.__weak = true; pc.getStats = async () => { const m = new Map(await g()); m.forEach((v, k) => { if (window.__weak && v.type === 'candidate-pair') m.set(k, { ...v, nominated: true, currentRoundTripTime: 1.5 }); }); return m; }; });
  await A.locator('.vcall-why', { hasText: 'Видео на паузе' }).waitFor({ timeout: 25000 });
  await B.locator('.vcall-why', { hasText: 'Видео на паузе' }).waitFor({ timeout: 6000 });
  ok(await A.evaluate(() => !window.__pcs.at(-1).getSenders()[1].track), 'weak internet: the picture stops, both are told'); await wait(300); await Promise.all([shot(A, 'dv-7-weak.png'), shot(B, 'dv-7b-weak.png')]);
  await A.evaluate(() => { window.__weak = false; });
  await A.locator('.vcall-why', { hasText: 'Видео на паузе' }).waitFor({ state: 'detached', timeout: 40000 });
  await B.locator('.vcam-big .vmeet-v.on:not(.mir)').waitFor({ timeout: 6000 }); const f1 = await frames(B); await wait(1500);
  ok(await frames(B) > f1, 'the internet is good again: the picture comes back by itself');
  ok(await A.evaluate(() => window.__pcs.at(-1).localDescription.sdp) === sdp, 'all of it without a new agreement between the phones');
  await btn(A, 'Завершить').click();
  await B.locator('.vcall').waitFor({ state: 'detached', timeout: 12000 });
  await A.locator('.vcall-line', { hasText: 'Исходящий видеозвонок' }).waitFor({ timeout: 10000 });
  await B.locator('.vcall-line', { hasText: 'Входящий видеозвонок' }).waitFor({ timeout: 10000 });
  ok(await lens(A) === 0 && await lens(B) === 0, 'the end: both cameras are off, the chat says «видеозвонок»');

  // a voice call from somebody who is not on the list; the listed one switches his camera on, the other decides
  await clean();
  await B.locator('.vcall-hb').click(); await A.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  ok(await btn(A, 'Ответить').count() === 1 && await btn(A, 'С видео').count() === 0, 'a voice call rings as before');
  await btn(A, 'Ответить').click(); await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 15000 })));
  await wait(800); await shot(A, 'dv-5a-voice.png');
  await btn(A, 'Камера').click();
  await B.locator('.vmeet-off', { hasText: 'Ильгиз включил камеру' }).waitFor({ timeout: 6000 }); await B.locator('.vcam-big .vmeet-v.on').waitFor(); await wait(300); await shot(B, 'dv-5-strip.png');
  ok(await lens(B) === 0, 'the strip says that he is seen and I am not; my camera is untouched');
  await B.evaluate(() => { window.__nocam = true; }); await B.locator('.vmeet-off .go').click();
  await B.getByText('Камера не включилась').waitFor(); await shot(B, 'dv-5b-refused.png');
  await B.evaluate(() => { window.__nocam = false; }); await B.getByRole('button', { name: 'Попробовать снова' }).click();
  await A.locator('.vcam-big .vmeet-v.on:not(.mir)').waitFor({ timeout: 8000 }); ok(true, 'refused, then allowed: he sees me');
  await btn(B, 'Камера').click(); await wait(800); ok(await lens(B) === 0 && await A.locator('.vcam-me').count() === 1, '«Камера» again: off');
  // the owner takes the person off the list while they talk
  await btn(A, 'Камера').click(); await wait(600); await Q(`delete from call_video`); await btn(B, 'Камера').click(); await wait(2500);
  ok(await lens(B) === 0 && await btn(B, 'Камера').count() === 0 && await B.locator('.vcall.p-talk').count() === 1, 'off the list: no camera any more, the voice stays');
  await btn(B, 'Завершить').click(); await A.locator('.vcall').waitFor({ state: 'detached', timeout: 12000 });

  // without a camera the call goes by voice; a missed one; the settings of a sister
  await Q(`select _lm_video_allow('nick1', true)`); await clean();
  await A.goto(`${BASE}/app/?chat=${CODE}`); await cam.waitFor({ timeout: 20000 });
  await A.evaluate(() => { window.__nocam = true; }); await cam.click(); await B.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  await A.getByText('Камера не включилась').waitFor(); await A.getByRole('button', { name: 'Остаться без камеры' }).click();
  await btn(B, 'Голосом').click(); await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 15000 }))); ok(await lens(B) === 0, 'no camera: the call is by voice');
  await btn(A, 'Завершить').click(); await B.locator('.vcall').waitFor({ state: 'detached', timeout: 12000 });
  await A.locator('.vcall').waitFor({ state: 'detached', timeout: 8000 });
  await cam.click(); await B.locator('.vcall.p-in').waitFor({ timeout: 15000 }); await A.locator('.vcall .dim').click({ position: { x: 20, y: 20 } }); await btn(A, 'Отменить').click();
  await B.locator('.vcall-line', { hasText: 'Пропущенный видеозвонок' }).waitFor({ timeout: 10000 }); await wait(300); await shot(B, 'dv-1b-missed.png'); ok(true, '«Пропущенный видеозвонок» in the chat');
  await Q(`update users set gender = 'f' where uid = $1`, [uid(2)]);
  // «Твои часы» greets a new person and is not what is tested here
  await B.addLocatorHandler(B.locator('.rwd-sheet'), async (l) => { await l.locator('button').last().click(); });
  await B.goto(BASE + '/app/?tab=profile'); await B.locator('.menu-row', { hasText: 'Кто меня видит' }).click(); await B.locator('.nk-r', { hasText: 'Звонки' }).click();
  await B.locator('.dm-tg', { hasText: 'Видеозвонки' }).scrollIntoViewIfNeeded(); await wait(300); await shot(B, 'dv-8-settings.png');
  await B.locator('.dm-tg', { hasText: 'Видеозвонки' }).locator('input').click(); await wait(500); ok((await rpc('lm_call_settings', 2)).vbro === true, 'the sister switches video on herself');
  const bad = L.errors.filter((e) => !/WebSocket|404|ERR_|lm_founder_tiers/.test(e));
  ok(!bad.length, `no errors on the pages ${bad.slice(0, 4).join(' | ')}`);
  await br.close(); srv.close(); await Promise.all([L.db.end(), su.end(), ear.end()]);
  console.log('ALL OK');
})().catch((e) => { console.error('✗', e.message.slice(0, 900)); console.error(L.errors.slice(-8).join('\n')); process.exit(1); });
