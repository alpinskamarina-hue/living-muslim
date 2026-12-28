// Voice conversations in closed circles (24.12.2026): three browsers with a fake microphone talk to each other, the
// card, the room, the strip and the line follow, and the server lets in only whom it must (supabase/circle-calls.sql).
// Run: the setup of tests/e2e-dm-calls.cjs plus circle-calls.sql; npm run build; LM_DIST=dist node tests/e2e-circle-calls.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5196';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Рустам', 4: 'Юсуф', 5: 'Муса', 6: 'Умар', 7: 'Билял', 8: 'Чужой' };
const C = 'ring01', T = 'Братья · Фаджр';
const rpc = async (fn, n, ...a) => (await Q(`select ${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;
const enter = (n, dev, fresh = false, push = false) => rpc('lm_room_enter', n, C, dev, fresh, push, false);
const look = (n) => rpc('lm_room_look', n, C);

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of Object.keys(NAMES)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', $4, now() - interval '9 days')`, [uid(n), NAMES[n], n, ['#8a5a2b', '#2f7f7a', '#5a5a9a', '#a3523c', '#4a7a3a', '#7a4a6a', '#3a6a8a', '#666666'][n - 1]]);
  await Q(`insert into circles(code, owner) values ($1, $2)`, [C, uid(1)]);
  for (const n of [1, 2, 3, 4, 5, 6, 7]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [C, uid(n), T]);

  await Q('delete from chat_msgs'); // «вступил в круг» of circle-invite.sql
  // ---------- the rules, straight on the server ----------
  ok((await look(2)).may === 'ok' && (await look(1)).boss && !(await look(2)).boss, 'a closed circle: every member may start, the owner is known');
  ok((await look(8)).may === 'closed' && (await enter(8, 'dev-xxxxx', true)).error === 'closed', 'a stranger sees nothing and cannot come in');
  ok((await enter(2, 'dev-2aaaa')).error === 'over', 'nobody talks: «Войти» does not start a new conversation');
  ok(await rpc('lm_room_set', 2, C, 'none') === false && await rpc('lm_room_set', 1, C, 'owner') === true, 'only the owner changes who may start');
  ok((await look(2)).may === 'owner' && (await enter(2, 'dev-2aaaa', true)).error === 'owner', '«Только владелец»: a member cannot start');
  const r1 = (await enter(1, 'dev-1aaaa', true)).room;
  ok((await enter(2, 'dev-2aaaa')).room.id === r1.id, 'but comes into the conversation of the owner');
  await rpc('lm_room_set', 1, C, 'all');
  for (const n of [3, 4, 5, 6]) await enter(n, `dev-${n}aaaa`);
  const full = await enter(7, 'dev-7aaaa');
  ok(full.error === 'full' && full.room.seats.length === 6, 'the seventh does not fit and sees who is inside');
  ok(await rpc('lm_room_signal', 7, r1.id, 'dev-7aaaa', uid(1), 'dev-1aaaa', '{}') === false, 'and cannot reach the phones inside');
  ok(await rpc('lm_room_signal', 2, r1.id, 'dev-2aaaa', uid(1), 'dev-1aaaa', '{"o":"x"}') === true, 'somebody inside can');
  ok(!(await rpc('lm_room_poll', 3, r1.id, 'dev-3aaaa', 0, null)).sigs.length && (await rpc('lm_room_poll', 1, r1.id, 'dev-1aaaa', 0, null)).sigs.length === 1, 'the details reach only the one they are for');
  await rpc('lm_room_poll', 1, r1.id, 'dev-1aaaa', 1e9, null);
  ok((await Q('select count(*)::int n from room_sigs'))[0].n === 0, 'and are deleted once read');
  await enter(2, 'dev-2bbbb');
  ok((await rpc('lm_room_poll', 2, r1.id, 'dev-2aaaa', 0, null)).out === 'other', 'the same person on another phone: the first one is out');
  ok(await rpc('lm_kick', 1, C, uid(6)) === 'ok' && (await rpc('lm_room_poll', 6, r1.id, 'dev-6aaaa', 0, null)).out === 'kicked' && (await look(1)).room.seats.length === 5, 'removed from the circle: out of the conversation at once');
  await Q(`update room_seats set beat = now() - interval '50 seconds' where uid = $1`, [uid(5)]);
  ok((await look(1)).room.seats.length === 4, 'a phone that went silent gives its place back');
  await Q(`insert into dms(code, a, b, src) values ('dmroom01', $1, $2, 'c:x') on conflict do nothing`, [uid(7), uid(3)]).catch(async () => { await Q(`insert into circles(code, owner) values ('dmroom01', $1)`, [uid(7)]); await Q(`insert into dms(code, a, b, src) values ('dmroom01', $1, $2, 'c:x')`, [uid(7), uid(3)]); });
  for (const n of [7, 3]) { await Q(`insert into members(code, uid, title, kind) values ('dmroom01', $1, 'x', 'friends')`, [uid(n)]); await Q(`insert into chat_msgs(code, uid, body) values ('dmroom01', $1, 'салям')`, [uid(n)]); }
  ok((await rpc('lm_call_start', 7, 'dmroom01', 'dev-7aaaa')).error === 'busy', 'a private call to somebody in a conversation: «занято»');
  for (const [n, d] of [[1, 'a'], [2, 'b'], [3, 'a'], [4, 'a']]) await rpc('lm_room_leave', n, r1.id, `dev-${n}${d.repeat(4)}`);
  const end = (await Q(`select uid, body, ref from chat_msgs where code = $1 and kind = 'event' and ref->>'t' = 'room'`, [C]));
  ok(end.length === 1 && end[0].ref.t === 'room' && end[0].ref.o.length === 6 && (await look(1)).room === null, 'the last one left: it ends by itself, one line with everybody who was there');
  const unread = async (n) => (await Q(`select count(*)::int n from chat_msgs m where code = $1 and uid <> $2 and id > coalesce((select last_id from chat_seen where code = $1 and uid = $2), 0)`, [C, uid(n)]))[0].n;
  ok(await unread(2) === 0, 'the line is not an unread message');
  await Q(`insert into circle_open(code, owner, title) values ($1, $2, 'x')`, [C, uid(1)]);
  ok((await look(2)).may === 'open' && (await enter(2, 'dev-2aaaa', true)).error === 'open', 'an open circle: no conversations');
  await Q('delete from circle_open');
  await Q(`insert into push_subs(endpoint, p256dh, auth, uid, prefs) select 'e' || n, 'x', 'y', ('00000000-0000-4000-a000-00000000000' || n)::uuid, case when n = 3 then '{"chat":false}'::jsonb else '{}'::jsonb end from generate_series(1, 4) n`);
  await Q(`insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'`);
  const r2 = (await enter(1, 'dev-1cccc', true, true)).room;
  const pu = async (id, s = 's') => (await Q('select lm_room_push($1, $2) r', [s, id]))[0].r;
  ok(await pu(r2.id, 'bad') === null, 'pushes need the secret');
  const p1 = await pu(r2.id);
  ok(p1.subs.map((x) => x.endpoint).sort().join() === 'e2,e4' && p1.subs[0].title === T && p1.from === 'Ильгиз', 'the notification: not to the starter, not to those who switched chats off');
  ok(await pu(r2.id) === null, 'once per conversation');
  await rpc('lm_room_leave', 1, r2.id, 'dev-1cccc');
  for (const t of ['circle_talk', 'circle_rooms', 'room_seats', 'room_sigs']) { const e = await Q(`begin; set local role anon; select * from ${t}`).then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', `${t} is closed to the public key`); }
  await Q('delete from circle_rooms'); await Q('delete from chat_msgs'); await Q('delete from push_subs');
  for (const [n, t] of [[2, 'Ассаляму алейкум, братья! Когда выезжаем в пятницу?'], [3, 'Давайте голосом решим, так быстрее']]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [C, uid(n), t]);

  // ---------- three browsers ----------
  const srv = L.server(5196);
  const args = ['--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'];
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', ...args] });
  const joined = new Map();
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const open = async (n, { live = true, mic = true } = {}) => {
    const pg = await L.phone(br, NAMES[n]); all.push(pg);
    for (const [w, x] of [['.nkt-dim', '.nkt-dim'], ['.ai-nudge', '.ai-nudge button']]) await pg.addLocatorHandler(pg.locator(w), () => pg.locator(x).first().dispatchEvent('click')); // greetings of a new person
    await pg.context().routeWebSocket(/supabase\.co/, live ? (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); } : (w) => w.close());
    await pg.context().addInitScript(([u, tk, name, c, t, mc]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      if (!mc) navigator.mediaDevices.getUserMedia = () => (window.__mic ? Object.getPrototypeOf(navigator.mediaDevices).getUserMedia.call(navigator.mediaDevices, { audio: true }) : Promise.reject(new DOMException('no', 'NotAllowedError')));
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.profile', JSON.stringify({ nick: 'nick' + u.slice(-1), name })); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: [{ code: c, title: t, kind: 'friends' }] }));
    }, [uid(n), `t${n}`, NAMES[n], C, T, mic]);
    await pg.goto(BASE + `/app/?chat=${C}`);
    await pg.getByRole('button', { name: 'Присоединиться' }).click({ timeout: 20000 });
    await pg.locator('.wa-head').waitFor({ timeout: 10000 });
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const all = [];
  try {
    const [A, B, D] = await Promise.all([open(1), open(2), open(3, { live: false })]);
    await Promise.all(all.map((p) => p.locator('.vcall-hb').waitFor({ timeout: 25000 })));
    ok(true, 'the phone is in the header of the circle');
    await A.locator('.vcall-hb').click(); await A.locator('.vroom-ask').waitFor(); await wait(400); await shot(A, 'room-1-ask.png');
    await A.getByRole('button', { name: 'Начать разговор' }).last().click();
    await A.locator('.vroom.p-in').waitFor({ timeout: 10000 });
    ok(/1 из 6/.test(await A.locator('.vroom-top p').innerText()), 'the starter is inside, alone');
    const t0 = Date.now();
    await Promise.all([B, D].map((p) => p.locator('.vroom-card').waitFor({ timeout: 15000 })));
    ok(true, `the card «Идёт разговор» is in the chat of the others (${Date.now() - t0} ms)`);
    await shot(B, 'room-2-card.png');
    ok(/идёт разговор · 1 человек/.test(await B.locator('.wa-ht small').innerText()), 'and in the header');
    ok(await B.locator('.vcall').count() === 0, 'no phone rings');
    await B.locator('.vroom-card button').click(); await B.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    // the third one through the phone in the header: first sees who is inside
    await D.locator('.vcall-hb').click(); await D.locator('.vroom.p-look').waitFor(); await wait(500); await shot(D, 'room-3-look.png');
    ok(/Ильгиз/.test(await D.locator('.vroom-seats').innerText()), 'before coming in one sees who is there');
    await D.locator('.vcall-b', { hasText: 'Войти' }).click(); await D.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    const met = (p, n) => p.waitForFunction((k) => document.querySelectorAll('.vroom-seat.s-on').length === k, n, { timeout: 20000 });
    await Promise.all(all.map((p) => met(p, 3)));
    await wait(4000);
    const heard = (p) => p.evaluate(async () => { const o = []; for (const pc of window.__pcs) if (pc.connectionState === 'connected') (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp') o.push(r.totalAudioEnergy || 0); }); return o; });
    const h = await Promise.all([A, B, D].map(heard));
    ok(h.every((x) => x.length === 2 && x.every((e) => e > 0)), `everybody hears both others (${h.map((x) => x.map((e) => e.toFixed(3)).join('/')).join(' · ')})`);
    ok(await A.evaluate(() => { const a = [...document.querySelectorAll('.vcall-snd')]; return a.length === 2 && a.every((x) => !x.paused); }), 'and both voices are being played');
    await A.locator('.vroom-seat.talk').first().waitFor({ timeout: 8000 }); ok(true, 'the gold ring is on the one who speaks');
    await B.locator('.vcall-b', { hasText: 'Микрофон' }).click();
    await A.locator('.vroom-seat', { hasText: 'Абдуллах' }).locator('em').waitFor({ timeout: 8000 });
    await wait(600); await shot(A, 'room-4-in.png'); await shot(B, 'room-4b-muted.png');
    const e1 = (await heard(D)).reduce((a, x) => a + x, 0); ok(e1 > 0, 'the muted one is marked for everybody, the others still sound');
    await B.locator('.vcall-b', { hasText: 'Без звука' }).click();
    // the strip, the chat goes on
    await A.locator('.vcall-b', { hasText: 'В чат' }).click(); await A.locator('.vcall-strip').waitFor();
    await A.locator('.cc-field textarea').fill('Вот адрес, где встречаемся'); await A.locator('.cc-send').click();
    await A.getByText('Вот адрес, где встречаемся').first().waitFor(); await wait(600); await shot(A, 'room-5-strip.png');
    ok(/Ты внутри/.test(await A.locator('.vroom-card').innerText()), 'folded: the card says «Ты внутри»');
    // somebody without a microphone comes in and listens, then switches it on
    const E = await open(4, { mic: false });
    await E.locator('.vroom-card button').click({ timeout: 25000 }); await E.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    await Promise.all([met(E, 4), met(B, 4)]); await wait(2500); await shot(E, 'room-6-nomic.png');
    ok(/Нет доступа к микрофону/.test(await E.locator('.vroom').innerText()) && (await heard(E)).filter((x) => x > 0).length === 3, 'without a microphone: hears all three');
    await E.evaluate(() => { window.__mic = true; }); await E.locator('.vcall-b', { hasText: 'Без звука' }).click(); await wait(3500);
    ok((await heard(B)).filter((x) => x > 0).length === 3, 'the microphone is allowed later: he is heard without coming in again');
    // the phone of one dies: the others go on talking
    await D.close({ runBeforeUnload: false });
    await B.locator('.vroom-seat', { hasText: 'Рустам' }).waitFor({ state: 'detached', timeout: 45000 });
    const s1 = (await heard(B)).reduce((a, x) => a + x, 0); await wait(1200);
    ok((await heard(B)).reduce((a, x) => a + x, 0) > s1 && await B.locator('.vroom.p-in').count() === 1, 'one phone is gone: the others keep talking');
    // removed from the circle
    await rpc('lm_kick', 1, C, uid(4)); await E.locator('.vroom.p-end').waitFor({ timeout: 10000 }); await wait(300); await shot(E, 'room-7-kicked.png');
    ok(/больше нет в этом круге/.test(await E.locator('.vroom').innerText()), 'removed from the circle: out at once, and sees why');
    await B.waitForFunction(() => document.querySelectorAll('.vroom-seat:not(.emp)').length === 2, null, { timeout: 8000 });
    // no internet at one: 20 seconds, then «Войти снова»
    await B.context().route(/rpc\//, (r) => r.abort()); await B.evaluate(() => window.__pcs.forEach((p) => p.close()));
    await B.evaluate(() => { for (const p of window.__pcs) { Object.defineProperty(p, 'connectionState', { get: () => 'disconnected' }); p.onconnectionstatechange?.(); } });
    await B.locator('.vroom.p-lost').waitFor({ timeout: 25000 }); await B.locator('.vroom.p-end').waitFor({ timeout: 30000 }); await shot(B, 'room-8-lost.png');
    await B.context().unroute(/rpc\//);
    await B.locator('.vcall-b', { hasText: 'Войти снова' }).click(); await B.locator('.vroom.p-in').waitFor({ timeout: 15000 });
    await met(B, 2); ok(true, 'the internet is gone: «Войти снова» after 20 seconds, and it works');
    // the end
    await B.locator('.vcall-b', { hasText: 'Выйти' }).click(); await B.locator('.vcall').waitFor({ state: 'detached' });
    await A.locator('.vcall-strip').click(); await A.locator('.vcall-b', { hasText: 'Выйти' }).click();
    await Promise.all([A, B].map((p) => p.locator('.vcall-line').waitFor({ timeout: 15000 })));
    ok(await A.locator('.vroom-card').count() === 0 && /Ты, Абдуллах, Рустам, Участник/.test(await A.locator('.vcall-line').innerText()), `the last one left: ${(await A.locator('.vcall-line').innerText()).replace(/\s+/g, ' ')}`);
    ok(await A.evaluate(() => !window.__pcs.some((p) => p.signalingState !== 'closed') && !document.querySelector('.vcall-snd')), 'the connections are closed');
    await wait(400); await shot(B, 'room-9-line.png');
    // the owner's setting
    await A.locator('.wa-hbtn', { hasText: '⋮' }).click(); await A.locator('.vroom-own summary').click();
    await A.getByLabel('Никто').check(); await wait(800); await A.locator('.vroom-own').scrollIntoViewIfNeeded(); await shot(A, 'room-10-owner.png');
    await B.locator('.vcall-hb').waitFor({ state: 'detached', timeout: 20000 }); ok(true, '«Никто»: the phone is gone from the circle');
  } catch (e) { for (const [i, p] of all.entries()) if (!p.isClosed()) await shot(p, `room-fail-${i}.png`).catch(() => {}); console.error(L.errors.slice(0, 6)); throw e; }
  const errs = L.errors.filter((e) => /PAGEERR|console/.test(e)); if (errs.length) console.log('page errors:', errs.slice(0, 5));
  console.log('ALL OK'); await br.close(); srv.close?.(); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
