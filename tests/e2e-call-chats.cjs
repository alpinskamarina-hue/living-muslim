// Writing in other chats during a call (01.01.2027, Ильгиз): another circle or personal chat opens without cutting a call of two or a
// talk of a circle, nothing is asked, the messages arrive, the voice goes on.
// Run: the setup of tests/e2e-circle-calls.cjs; npm run build; LM_DIST=dist node tests/e2e-call-chats.cjs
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
const NAMES = { 1: 'Ильгиз', 2: 'Вагиз', 3: 'Заира' };
const DM = 'dmchat01', DM2 = 'dmchat02', FAM = 'family01', TEAM = 'team0001';
const MINE = { 1: [[TEAM, 'Команда развитие'], [DM, NAMES[2], 2], [DM2, NAMES[3], 3], [FAM, 'Семья · Юсуповы']], 2: [[FAM, 'Семья · Юсуповы'], [DM, NAMES[1], 1]] };

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2, 3]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  for (const c of [DM, DM2, FAM, TEAM]) await Q('insert into circles(code, owner) values ($1, $2)', [c, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $3, $4, 'c:x'), ($2, $3, $5, 'c:x')`, [DM, DM2, uid(1), uid(2), uid(3)]);
  for (const [c, n, t] of [[DM, 1, NAMES[2]], [DM, 2, NAMES[1]], [DM2, 1, NAMES[3]], [DM2, 3, NAMES[1]], [FAM, 1, 'Семья · Юсуповы'], [FAM, 2, 'Семья · Юсуповы'], [TEAM, 1, 'Команда развитие'], [TEAM, 3, 'Команда развитие']]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [c, uid(n), t]);
  // everybody has joined: a circle with one person shows no chat
  await Q(`insert into docs(code, coll, key, data) select code, 'circle', uid, '{"day": "2026-12-31", "done": 1, "total": 1, "prayers": 5, "ontime": 0}'::jsonb from members`);
  await Q('delete from chat_msgs');
  for (const [c, n, t] of [[DM, 1, 'Салям'], [DM, 2, 'Ва алейкум ассалям'], [DM2, 3, 'Мне в любое время удобно'], [DM2, 1, 'Хорошо'], [FAM, 2, 'Да, я уже дома'], [TEAM, 3, 'Не только партнёры']]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [c, uid(n), t]);

  const srv = L.server(5197);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const joined = new Map();
  await ear.query('listen rt');
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const open = async (n, chat, wide) => {
    const pg = await L.phone(br, NAMES[n]); pg.setDefaultTimeout(8000);
    if (wide) await pg.setViewportSize({ width: 1280, height: 800 });
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    await pg.context().addInitScript(([u, name, c, mine]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      if (localStorage.getItem('lm.cloud')) return;
      const id = (k) => u.slice(0, -1) + k, dms = mine.filter((d) => d[2]);
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.profile', JSON.stringify({ nick: 'nick' + u.slice(-1), name })); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + u.slice(-1), name, circle: c, circles: mine.map((d) => ({ code: d[0], title: d[1], kind: 'friends' })) }));
      localStorage.setItem('lm.dm', JSON.stringify(dms.map((d) => d[0])));
      localStorage.setItem('lm.dms', JSON.stringify(dms.map((d) => ({ code: d[0], uid: id(d[2]), name: d[1], nick: null, color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:x', mine: true, muted: false, pinned: false, hidden: false, blocked: false }))));
    }, [uid(n), NAMES[n], chat, MINE[n]]);
    await pg.goto(`${BASE}/app/?chat=${chat}`);
    await pg.addStyleTag({ content: '.ai-nudge, .ai-tip, .rwd-sheet, .nkt-dim { display: none !important; }' });
    return pg;
  };
  const heard = (p) => p.evaluate(async () => { let e = 0; for (const pc of window.__pcs) if (pc.connectionState === 'connected') (await pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp') e += r.totalAudioEnergy || 0; }); return e; });
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const toChat = async (p, title) => {
    const row = p.locator('.wa-row').filter({ has: p.locator('.wa-l1 b', { hasText: title }) }).first(); // not the words of a message
    if (!(await row.isVisible().catch(() => false))) await p.locator('.wa-back, .wa-head button').first().click();
    await row.click();
    const join = p.getByRole('button', { name: 'Присоединиться' }), head = p.locator('.wa-head').filter({ has: p.locator('.wa-ht b', { hasText: title }) });
    await join.or(head).first().waitFor({ timeout: 10000 });
    if (await join.isVisible()) await join.click(); // the first time in a circle
    await p.locator('.wa-head').filter({ has: p.locator('.wa-ht b', { hasText: title }) }).waitFor({ timeout: 10000 });
  };
  const write = async (p, code, text) => {
    await p.locator('.cc-field textarea').fill(text); await p.locator('.cc-send').click();
    for (let i = 0; i < 30; i++) { if ((await Q('select 1 from chat_msgs where code = $1 and body = $2', [code, text])).length) return; await wait(200); }
    throw new Error(`«${text}» did not reach ${code}`);
  };
  /** Same page, same connection, the voice still comes on both sides, no question was asked. */
  const alive = async (A, B, what) => {
    const a = await heard(A), b = await heard(B); await wait(1500);
    ok(await heard(A) > a && await heard(B) > b, `${what}: the voice goes on both ways`);
    ok(await A.evaluate(() => window.__mark === 1 && window.__pcs.length === 1) && !A.dialogs.length, `${what}: the same page and connection, nothing asked`);
  };
  let A, B;
  try {
    for (const wide of process.env.LM_WIDE ? [true] : [false, true]) {
      const tag = wide ? 'laptop' : 'phone';
      await Q('delete from dm_calls'); await Q('delete from circle_rooms');
      [A, B] = await Promise.all([open(1, DM, wide), open(2, DM)]);
      await A.evaluate(() => { window.__mark = 1; });
      // ---------- a call of two ----------
      await A.locator('.vcall-hb').click({ timeout: 20000 });
      await B.getByRole('button', { name: 'Ответить' }).click({ timeout: 15000 });
      await Promise.all([A, B].map((p) => p.locator('.vcall.p-talk').waitFor({ timeout: 15000 })));
      await A.locator('.vcall-b', { hasText: 'В чат' }).click(); await A.locator('.vcall-tab').waitFor();
      await toChat(A, 'Семья'); await write(A, FAM, `Пишу в круг во время звонка, ${tag}`);
      await wait(500); await shot(A, `call-chats-1-${tag}.png`);
      await alive(A, B, `${tag}, call → a circle`);
      await toChat(A, 'Заира'); await write(A, DM2, `Пишу лично во время звонка, ${tag}`);
      await alive(A, B, `${tag}, call → a personal chat`);
      await A.locator('.vcall-tab-b').click(); await A.locator('.vcall.p-talk').waitFor();
      ok(/\d\d:\d\d/.test(await A.locator('.vcall').innerText()), 'the tab opens the call again, the minutes went on');
      await A.getByRole('button', { name: 'Завершить' }).click();
      await B.locator('.vcall').waitFor({ state: 'detached', timeout: 10000 });
      ok(await A.evaluate(() => window.__pcs.every((p) => p.signalingState === 'closed')), 'and it ends from there on both sides');
      await A.locator('.vcall').waitFor({ state: 'detached', timeout: 8000 });
      // ---------- a talk in a circle ----------
      await A.evaluate(() => { window.__pcs.length = 0; });
      await toChat(A, 'Семья'); await toChat(B, 'Семья');
      await A.locator('.vcall-hb').click({ timeout: 20000 }); await A.getByRole('button', { name: 'Начать разговор' }).last().click();
      await A.locator('.vroom.p-in').waitFor({ timeout: 10000 });
      await B.locator('.vroom-card button').click({ timeout: 20000 });
      await Promise.all([A, B].map((p) => p.waitForFunction(() => document.querySelectorAll('.vroom-seat.s-on').length === 2, null, { timeout: 20000 })));
      await A.locator('.vcall-b', { hasText: 'В чат' }).click(); await A.locator('.vcall-tab').waitFor();
      await toChat(A, 'Команда'); await write(A, TEAM, `Пишу в другой круг из разговора, ${tag}`);
      await alive(A, B, `${tag}, a circle's talk → another circle`);
      await A.locator('.vcall-tab-b').click();
      await A.locator('.vcall-b', { hasText: 'Выйти' }).click(); await A.locator('.vcall-tab, .vcall').waitFor({ state: 'detached', timeout: 8000 });
      await Promise.all([A, B].map((p) => p.context().close()));
    }
    const bad = L.errors.filter((e) => !/WebSocket|404|ERR_|lm_founder_tiers/.test(e));
    ok(!bad.length, `no errors on the pages ${bad.slice(0, 4).join(' | ')}`);
  } catch (e) { for (const [p, n] of [[A, 'a'], [B, 'b']]) await p?.screenshot({ path: `${OUT}call-chats-fail-${n}.png` }).catch(() => {}); throw e; }
  await br.close(); srv.close(); await Promise.all([L.db.end(), su.end(), ear.end()]);
  console.log('ALL OK');
})().catch((e) => { console.error('✗', e.message); console.error(L.errors.slice(-8).join('\n')); process.exit(1); });
