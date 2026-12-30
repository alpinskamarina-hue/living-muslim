// Voice calls in chats of two (24.12.2026): two browsers with a fake microphone really talk to each other, the screens
// follow, the chat keeps a line, and the server refuses whom it must (supabase/dm-calls.sql).
// Run: local Postgres lmtest as for tests/e2e-dm.cjs plus dm-calls.sql and a realtime.send() that does
// pg_notify('rt', json {payload, event, topic}); npm run build; LM_DIST=dist node tests/e2e-dm-calls.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5195';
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

  // ---------- the rules, straight on the server ----------
  const can = async (n, c) => (await rpc('lm_call_can', n, c))?.r;
  const say = (c, n, t) => Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [c, uid(n), t]);
  await say(CODE, 1, 'Ассаляму алейкум! Удобно созвониться по поездке?');
  ok(await can(1, CODE) === 'first', 'no calls until both have written');
  await say(CODE, 2, 'Ва алейкум ассалям, давай после Магриба');
  ok(await can(1, CODE) === 'ok' && await can(2, CODE) === 'ok', 'both have written: both may call');
  ok(await can(3, CODE) === undefined, 'a stranger to the chat gets nothing');
  ok((await rpc('lm_call_start', 3, CODE, 'x')).error === 'closed', 'and cannot start a call in it');
  await say(CODE2, 1, 'Салям'); await say(CODE2, 3, 'Ва алейкум');
  ok(await can(1, CODE2) === 'ok' && await can(3, CODE2) === 'ok', 'brother and sister: on by default for both');
  await Q(`update users set gender = '' where uid = $1`, [uid(1)]); ok(await can(1, CODE2) === 'ok' && await can(1, CODE) === 'ok', 'no gender in the profile: possible too');
  await rpc('lm_call_settings_set', 3, '{"bro":false}');
  ok(await can(1, CODE2) === 'sister', 'the sister switched it off: closed for those without a gender as well');
  await Q(`update users set gender = 'm' where uid = $1`, [uid(1)]);
  ok(await can(1, CODE2) === 'sister' && await can(3, CODE2) === 'sister_me', 'and for the brother, both ways');
  ok((await rpc('lm_call_start', 1, CODE2, 'x')).error === 'sister', 'he cannot start a call past her switch');
  await rpc('lm_call_settings_set', 1, '{"bro":true}');
  ok(await can(1, CODE2) === 'sister', 'the brother cannot switch it on for her');
  await su.query(fs.readFileSync(__dirname + '/../supabase/calls-open.sql', 'utf8'));
  ok(await can(1, CODE2) === 'sister', 'running calls-open.sql again keeps her choice');
  await rpc('lm_call_settings_set', 2, '{"who":"none"}'); ok(await can(1, CODE) === 'closed' && await can(2, CODE) === 'ok', '«Никто»: nobody calls him, he can call');
  await rpc('lm_call_settings_set', 2, '{"who":"pinned"}'); ok(await can(1, CODE) === 'closed', '«Только закреплённые»: not pinned');
  await rpc('lm_dm_pref', 2, CODE, null, true, null); ok(await can(1, CODE) === 'ok', 'pinned: possible');
  await rpc('lm_call_settings_set', 2, '{"who":"chats"}');
  await rpc('lm_dm_pref', 2, CODE, null, false, null);
  for (const t of ['dm_calls', 'call_sigs', 'call_prefs']) { const e = await Q(`begin; set local role anon; select * from ${t}`).then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', `${t} is closed to the public key`); }
  ok((await rpc('lm_call_push', 1, 'ring').catch(() => 'x')) === 'x' && (await Q(`select lm_call_push('bad', $1, 'ring') r`, [uid(1)]))[0].r === null, 'pushes need the secret');
  // simultaneous calls to each other become one
  const a1 = await rpc('lm_call_start', 1, CODE, 'devA'), b1 = await rpc('lm_call_start', 2, CODE, 'devB');
  ok(a1.call && b1.join && b1.call.id === a1.call.id, 'calling each other at once: one call');
  ok((await rpc('lm_call_signal', 3, a1.call.id, 'devA', '{}')) === false, 'a stranger cannot add connection details');
  ok((await rpc('lm_call_answer', 1, a1.call.id, 'devA')).status === 'ring', 'the caller cannot answer his own call');
  await rpc('lm_call_answer', 2, a1.call.id, 'devB');
  ok((await rpc('lm_call_answer', 2, a1.call.id, 'devC')).dev === 'devB', 'a second phone cannot take an answered call');
  await rpc('lm_call_signal', 1, a1.call.id, 'devA', '{"o":"x"}');
  await rpc('lm_call_end', 1, a1.call.id, '');
  ok((await Q('select count(*)::int n from call_sigs'))[0].n === 0, 'connection details are deleted with the end of the call');
  // the phone of the caller died while ringing
  await Q('delete from chat_msgs where kind = $1', ['event']);
  const d = await rpc('lm_call_start', 1, CODE, 'devA');
  await Q(`update dm_calls set a_beat = now() - interval '40 seconds' where id = $1`, [d.call.id]);
  ok((await rpc('lm_call_poll', 2, null, '', 0)).call === null, 'a call whose phone went silent stops ringing');
  ok((await Q(`select body from chat_msgs where kind = 'event'`))[0].body === '📞 Пропущенный звонок', 'and stays as a missed one');
  const un = async (n) => (await Q(`select count(*)::int n from chat_msgs m where code = $1 and uid <> $2 and id > coalesce((select last_id from chat_seen where code = $1 and uid = $2), 0)`, [CODE, uid(n)]))[0].n;
  ok(await un(2) >= 1, 'a missed call is unread for the one who missed it');
  await Q('delete from dm_calls'); await Q(`delete from chat_msgs where kind = 'event'`);
  for (let i = 0; i < 6; i++) { const x = await rpc('lm_call_start', 1, CODE, 'devA'); await rpc('lm_call_end', 1, x.call.id, ''); }
  ok((await rpc('lm_call_start', 1, CODE, 'devA')).error === 'slow', 'the seventh unanswered call in 10 minutes is refused');
  await Q('delete from dm_calls'); await Q(`delete from chat_msgs where kind = 'event'`);

  // ---------- two browsers ----------
  const srv = L.server(5195);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  // a stand-in for Supabase Realtime: what the database says with realtime.send() reaches the pages that joined
  const joined = new Map(); let bells = 0;
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) { bells++; w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); } });
  const open = async (n, circle, { live = true, path = '/app/' } = {}) => {
    const pg = await L.phone(br, NAMES[n]);
    if (live) await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    else await pg.context().routeWebSocket(/supabase\.co/, (w) => w.close());
    await pg.context().addInitScript(([u, tk, name, c, dms]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: dms.map((d) => ({ code: d[0], title: d[1], kind: 'friends' })) }));
      localStorage.setItem('lm.dm', JSON.stringify(dms.filter((d) => d[0] !== 'circle01').map((d) => d[0])));
      localStorage.setItem('lm.dms', JSON.stringify(dms.filter((d) => d[0] !== 'circle01').map((d) => ({ code: d[0], uid: d[2], name: d[1], nick: null, color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:Братья · Фаджр', mine: true, muted: false, pinned: false, hidden: false, blocked: false }))));
    }, [uid(n), `t${n}`, NAMES[n], circle, n === 1 ? [[CODE, NAMES[2], uid(2)]] : [['circle01', 'Мой круг', ''], [CODE, NAMES[1], uid(1)]]]);
    await pg.goto(BASE + path);
    return pg;
  };
  const [A, B] = await Promise.all([open(1, CODE, { path: `/app/?chat=${CODE}` }), open(2, 'circle01')]);
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const callB = A.locator('.vcall-hb');
  await callB.waitFor({ timeout: 20000 }).catch(async (e) => { await shot(A, 'calls-fail.png'); throw e; });
  ok(true, 'the phone button is in the header of the private chat');
  await wait(1500);
  const t0 = Date.now();
  await callB.click();
  await B.locator('.vcall.p-in').waitFor({ timeout: 15000 }).catch(async (e) => { await shot(B, 'calls-fail.png'); throw e; });
  ok(Date.now() - t0 < 4000, `it rings on the other phone over «Сегодня» in ${Date.now() - t0} ms (bells: ${bells})`);
  await wait(700); await shot(A, 'calls-2-out.png'); await shot(B, 'calls-3-in.png');
  await B.getByRole('button', { name: 'Ответить' }).click();
  await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 15000 })));
  ok(true, 'both are talking');
  await wait(4500);
  const heard = (p) => p.evaluate(async () => { let e = 0; for (const pc of window.__pcs) (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp') e = Math.max(e, r.totalAudioEnergy || 0); }); return e; });
  const [ea, eb] = await Promise.all([heard(A), heard(B)]);
  ok(ea > 0 && eb > 0, `the voice really arrives on both sides (${ea.toFixed(4)}, ${eb.toFixed(4)})`);
  ok(await B.evaluate(() => { const a = document.querySelector('.vcall-snd'); return a && !a.paused; }), 'and it is being played');
  ok(/хорошая/.test(await A.locator('.vcall-net').innerText()), 'the quality of the connection is shown');
  await shot(A, 'calls-4-talk.png');
  await A.getByRole('button', { name: 'Микрофон' }).click();
  await wait(1200); const e1 = await heard(B); await wait(2500); const e2 = await heard(B);
  ok(e2 - e1 < 1e-6, 'muted: nothing is heard on the other side');
  await shot(A, 'calls-4b-muted.png');
  await A.getByRole('button', { name: 'Без звука' }).click();
  // the strip, the chat goes on
  await A.getByRole('button', { name: 'В чат' }).click();
  await A.locator('.vcall-tab').waitFor();
  await A.locator('.cc-field textarea').fill('Сейчас скину адрес гостиницы');
  await A.locator('.cc-send').click();
  await A.getByText('Сейчас скину адрес гостиницы').first().waitFor();
  await wait(500); await shot(A, 'calls-5-strip.png');
  await B.getByRole('button', { name: 'Свернуть' }).click();
  // «Твои часы» and the assistant's advice greet a new person and are not what is tested here
  await B.addStyleTag({ content: '.ai-nudge, .ai-tip { display: none !important; }' });
  await B.addLocatorHandler(B.locator('.rwd-sheet'), async (l) => { await l.locator('button').last().click(); });
  for (const t of ['Развитие', 'Цели', 'Сегодня']) { await B.locator('nav.nav button', { hasText: t }).first().click(); await wait(300); }
  await shot(B, 'calls-5b-today.png');
  ok(await B.locator('.vcall-tab').isVisible(), 'the talk goes on while walking through the app');
  // 30.12.2026: the folded call covers neither the menu nor a header, on a phone and on a laptop
  const free = () => B.evaluate(() => { const t = document.querySelector('.vcall-tab-b').getBoundingClientRect(); return t.right <= innerWidth + 1 && t.width <= 48 && getComputedStyle(document.body).paddingTop === '0px' && [...document.querySelectorAll('nav.nav, .wa-head, .wa-top')].every((n) => { const r = n.getBoundingClientRect(); return !r.width || r.right <= t.left || r.left >= t.right || r.bottom <= t.top || r.top >= t.bottom; }); });
  ok(await free(), 'on a phone the tab covers no menu');
  await B.setViewportSize({ width: 1440, height: 900 }); await wait(700); ok(await free(), 'nor on a laptop'); await shot(B, 'calls-5c-laptop.png');
  await B.locator('.vcall-tab').hover(); await wait(300); ok(await B.locator('.vcall-tab-l').isVisible(), 'the name comes out under the mouse'); await shot(B, 'calls-5d-hover.png');
  const drag = async () => { await B.locator('.vcall-tab-b').hover(); await B.mouse.down(); await B.mouse.move(200, 300, { steps: 5 }); await B.mouse.move(60, 20, { steps: 5 }); await B.mouse.up(); await wait(300); };
  await drag(); ok(await B.locator('.vcall-tab.left').count() === 0 && await free(), 'dragged on a laptop: only up and down, the menu on the left stays free');
  await B.mouse.move(500, 500); await B.setViewportSize({ width: 390, height: 844 }); await wait(500);
  await drag();
  ok(await B.locator('.vcall-tab.left').isVisible() && await free(), 'dragged to the other edge it stays there, the call stays folded, the menu is still free');
  // the connection breaks and comes back by itself
  await A.evaluate(() => { const pc = window.__pcs.at(-1); Object.defineProperty(pc, 'connectionState', { get: () => window.__fake || Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype.__proto__, 'connectionState').get.call(pc), configurable: true }); window.__fake = 'disconnected'; pc.onconnectionstatechange(); });
  await A.locator('.vcall-tab', { hasText: 'Восстанавливаем' }).waitFor();
  const ufrag = () => A.evaluate(() => /ice-ufrag:(\S+)/.exec(window.__pcs.at(-1).localDescription.sdp)[1]);
  const u0 = await ufrag();
  await A.evaluate(() => { window.__fake = ''; });
  await wait(4500);
  ok(await ufrag() !== u0, 'a broken connection is negotiated again');
  await A.evaluate(() => window.__pcs.at(-1).onconnectionstatechange());
  await A.locator('.vcall-tab', { hasText: /\d\d:\d\d/ }).waitFor();
  const g1 = await heard(B); await wait(1500); ok(await heard(B) > g1, 'and the voice is still there');
  // another chat asks first
  A.answers.push(false);
  await A.evaluate(() => { sessionStorage.setItem('mark', '1'); });
  await A.locator('.vcall-tab-b').click();
  await A.getByRole('button', { name: 'Завершить' }).click();
  await B.locator('.vcall-tab').waitFor({ state: 'detached', timeout: 10000 });
  ok(true, 'the end on one phone is the end on the other');
  await A.locator('.vcall').waitFor({ state: 'detached', timeout: 6000 });
  await A.locator('.vcall-line i.ok').waitFor({ timeout: 10000 });
  const line = await A.locator('.vcall-line').last().innerText();
  ok(/Исходящий звонок/.test(line) && /сек/.test(line), `the chat keeps the line: ${line.replace(/\s+/g, ' ')}`);
  ok(await A.evaluate(() => !window.__pcs.some((p) => p.signalingState !== 'closed')), 'the connection and the microphone are closed');

  // declined with words
  await callB.click(); await B.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  await B.getByRole('button', { name: 'Я на намазе' }).click();
  await A.locator('.vcall.p-end').waitFor({ timeout: 10000 });
  await wait(300); await shot(A, 'calls-8-declined.png');
  ok(/Звонок отклонён/.test(await A.locator('.vcall').innerText()), 'declined: the caller sees why');
  await A.getByRole('button', { name: 'В чат' }).click();
  await A.getByText('Я на намазе').first().waitFor({ timeout: 15000 });
  ok(true, 'the short answer is in the chat');
  // cancelled by the caller: a missed call there
  await callB.click(); await B.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  await A.getByRole('button', { name: 'Отменить' }).click();
  await B.locator('.vcall').waitFor({ state: 'detached', timeout: 10000 });
  ok((await Q(`select ref->>'k' k from chat_msgs where kind = 'event' order by id desc limit 1`))[0].k === 'cancelled', 'cancelled: the other phone stops ringing');
  // without the live channel: only by asking
  const B2 = await (async () => { await B.context().close(); return open(2, CODE, { live: false, path: `/app/?chat=${CODE}` }); })();
  await B2.locator('.vcall-line').first().waitFor({ timeout: 20000 });
  await wait(500); await shot(B2, 'calls-1-chat.png');
  ok(/Пропущенный звонок/.test(await B2.locator('.vcall-line').last().innerText()) && await B2.getByRole('button', { name: 'Перезвонить' }).count() > 0, 'the one who missed it sees «Пропущенный звонок» and «Перезвонить»');
  await Q('delete from dm_calls');
  await callB.click(); const t1 = Date.now();
  await B2.locator('.vcall.p-in').waitFor({ timeout: 15000 });
  ok(true, `without the live channel it still rings, after ${Date.now() - t1} ms`);
  await B2.getByRole('button', { name: 'Ответить' }).click();
  await Promise.all([A, B2].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 20000 })));
  ok(true, 'and connects');
  // the other phone disappears in the middle of the talk (its goodbye from «pagehide» does not reach this stand)
  await B2.close({ runBeforeUnload: false });
  await A.locator('.vcall.p-lost').waitFor({ timeout: 20000 }); await shot(A, 'calls-4c-lost.png');
  await A.locator('.vcall.p-end').waitFor({ timeout: 30000 }); await shot(A, 'calls-8-lost.png');
  ok(/Связь прервалась/.test(await A.locator('.vcall').innerText()), 'the other phone is gone: 20 seconds of trying, then «Связь прервалась»');
  await A.getByRole('button', { name: 'В чат' }).click();
  // nobody answers; the microphone is refused
  await Q('delete from dm_calls');
  await callB.click();
  await A.locator('.vcall.p-end').waitFor({ timeout: 60000 });
  await shot(A, 'calls-8-missed.png');
  ok(/Не отвечает/.test(await A.locator('.vcall').innerText()), 'nobody answers for 45 seconds: «Не отвечает»');
  await A.locator('.vcall').getByRole('button', { name: 'Голосовое' }).click();
  await A.locator('.cc-rec, .cc-recbar, [class*="cc-rec"]').first().waitFor({ timeout: 8000 });
  ok(true, '«Голосовое» starts recording in the chat');
  // settings and a refused microphone
  await Q('delete from dm_calls');
  const S = await open(1, CODE, { path: `/app/?chat=${CODE}` });
  await S.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await S.locator('.vcall-hb').click();
  await S.locator('.vcall.p-end').waitFor();
  await shot(S, 'calls-8-mic.png');
  ok(/Нет доступа к микрофону/.test(await S.locator('.vcall').innerText()) && (await Q('select count(*)::int n from dm_calls'))[0].n === 0, 'no microphone: the reason is shown and nobody is disturbed');
  await S.getByRole('button', { name: 'В чат' }).click();
  await S.goto(BASE + '/app/?tab=profile');
  await S.locator('.menu-row', { hasText: 'Кто меня видит' }).click(); await S.locator('.nk-r', { hasText: 'Звонки' }).click();
  await S.getByText('Кто может мне звонить').scrollIntoViewIfNeeded();
  await S.getByText('Только закреплённые чаты').click(); await wait(400);
  ok((await rpc('lm_call_settings', 1)).who === 'pinned', '«Кто может мне звонить» is saved');
  await shot(S, 'calls-7-settings.png');
  const bad = L.errors.filter((e) => !/WebSocket|404|ERR_|lm_founder_tiers/.test(e));
  ok(!bad.length, `no errors on the pages ${bad.slice(0, 4).join(' | ')}`);
  await br.close(); srv.close(); await Promise.all([L.db.end(), su.end(), ear.end()]);
  console.log('ALL OK');
})().catch((e) => { console.error('✗', e.message); console.error(L.errors.slice(-8).join('\n')); process.exit(1); });
