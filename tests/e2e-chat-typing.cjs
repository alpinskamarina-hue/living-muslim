// «печатает…» and «записывает голосовое…» (27.12.2026): the rules on the server and three phones that see each other type.
// Run: local Postgres lmtest as for tests/e2e-dm-calls.cjs plus chat-typing.sql; npm run build; LM_DIST=dist node tests/e2e-chat-typing.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5198';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Юсуф', 4: 'Чужой' };
const DM = 'dmtype01', C = 'circle01';
const sig = async (n, ...a) => (await Q(`select lm_chat_typing($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;

(async () => {
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2, 3, 4]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $3), ($2, $3)`, [DM, C, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:Братья · Фаджр')`, [DM, uid(1), uid(2)]);
  for (const [c, n, t] of [[DM, 1, NAMES[2]], [DM, 2, NAMES[1]], [C, 1, 'Братья · Фаджр'], [C, 2, 'Братья · Фаджр'], [C, 3, 'Братья · Фаджр']]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'brothers')`, [c, uid(n), t]);
  for (const n of [1, 2, 3]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [C, uid(n), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  const say = (c, n, t) => Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [c, uid(n), t]);
  await say(DM, 2, 'Ассаляму алейкум! Едем в пятницу?'); await say(DM, 1, 'Ва алейкум ассалям, да, после Джумы');
  await say(C, 3, 'Кто сегодня на Фаджр в мечеть?'); await say(C, 1, 'Я буду, ин ша Аллах');

  // ---------- the rules, straight on the server ----------
  const got = []; await ear.query('listen rt'); ear.on('notification', (m) => got.push(JSON.parse(m.payload)));
  const pause = () => wait(330);
  const bell = async (n) => (await Q('select (_lm_call_pref($1)).bell b', [uid(n)]))[0].b;
  const bells = {}; for (const n of [1, 2, 3, 4]) bells[n] = await bell(n);
  ok((await Q('select lm_chat_typing(null, null) r'))[0].r === null, 'the probe answers null');
  ok((await Q(`select lm_chat_typing($1, 'bad', $2, 't') r`, [uid(1), C]))[0].r === null, 'a wrong token is refused');
  ok(await sig(1, C, 't') === 0, 'nobody has chats open: nobody is told');
  for (const n of [2, 3, 4]) await sig(n);
  ok(await sig(1, C, 't') === null, 'signals closer than 0.3 s are refused');
  await pause();
  ok(await sig(1, C, 't') === 2, 'two members with chats open are told');
  ok(await sig(1, C, '') === 2 && await sig(1, C, '') === null, '«stopped» goes at once, but only one');
  await wait(100); got.splice(2);
  ok(got.map((g) => g.topic).sort().join() === [`lmc-${bells[2]}`, `lmc-${bells[3]}`].sort().join(), 'only members, not me and not a stranger');
  ok(got[0].event === 'typing' && got[0].payload.c === C && got[0].payload.u === uid(1) && got[0].payload.k === 't' && got[0].payload.n === 'Ильгиз' && Object.keys(got[0].payload).length === 5, 'the signal says who, where and what, nothing else');
  await pause(); ok(await sig(4, C, 't') === null, 'a stranger cannot signal into the circle');
  await pause(); ok(await sig(1, C, 'x') === null, 'an unknown kind is refused');
  await Q('insert into blocks(uid, other) values ($1, $2)', [uid(3), uid(1)]);
  await pause(); ok(await sig(1, C, 'v') === 1, 'a person who blocked me is not told');
  await Q('delete from blocks');
  await Q(`update chat_here set at = now() - interval '5 minutes' where uid = $1`, [uid(3)]);
  await pause(); ok(await sig(1, C, 'v') === 1, 'one whose chats are closed is not told');
  const e = await Q('begin; set local role anon; select * from chat_here').then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', 'the table is closed to the public key');
  await Q('delete from chat_here');

  // ---------- phones ----------
  const srv = L.server(5198);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const joined = new Map();
  ear.on('notification', (m) => { const j = JSON.parse(m.payload); for (const [w, t] of joined) if (t === `realtime:${j.topic}`) w.send(JSON.stringify({ topic: t, event: 'broadcast', payload: { event: j.event, type: 'broadcast', payload: j.payload }, ref: null })); });
  const open = async (n, code) => {
    const pg = await L.phone(br, NAMES[n]);
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.set(w, j.topic); w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    const list = [[C, 'Братья · Фаджр', 'brothers'], ...(n < 3 ? [[DM, NAMES[3 - n], 'friends']] : [])];
    await pg.context().addInitScript(([u, tk, name, c, l, dm]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: l.map((d) => ({ code: d[0], title: d[1], kind: d[2] })) }));
      if (dm) {
        localStorage.setItem('lm.dm', JSON.stringify([dm.code]));
        localStorage.setItem('lm.dms', JSON.stringify([{ ...dm, nick: null, color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:Братья · Фаджр', mine: true, muted: false, pinned: false, hidden: false, blocked: false }]));
      }
    }, [uid(n), `t${n}`, NAMES[n], code, list, n < 3 ? { code: DM, uid: uid(3 - n), name: NAMES[3 - n] } : null]);
    await pg.goto(`${BASE}/app/?chat=${code}`);
    await pg.locator('.cc-field textarea').waitFor({ timeout: 20000 }).catch(async (x) => { await pg.screenshot({ path: OUT + 'typing-fail.png' }); throw x; });
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f });
  const sub = (p) => p.locator('.wa-ht small');
  const see = async (l, re, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(await l.innerText().catch(() => ''))) return Date.now() - t0; await wait(40); } throw new Error(`no ${re}: ${await l.innerText().catch(() => 'nothing')}`); };
  const [A, B] = await Promise.all([open(1, DM), open(2, DM)]);
  const box = (p) => p.locator('.cc-field textarea');
  for (let i = 0; i < 50 && (joined.size < 2 || (await Q('select count(*)::int n from chat_here'))[0].n < 2); i++) await wait(100);
  ok(joined.size === 2, 'both live channels are up');
  await box(B).pressSequentially('Возьми');
  ok(true, `the header of the chat of two says «печатает…» after ${await see(sub(A), /^печатает…$/)} ms`);
  ok(await A.locator('.cc-typing .ty-dots').isVisible() && await A.locator('.cc-typing .cc-who').count() === 0, 'and the moving dots are in the chat');
  ok(await B.locator('.cc-typing').count() === 0 && !/печатает/.test(await sub(B).innerText()), 'I do not see myself typing');
  await shot(A, 'typing-1-dm.png');
  for (let i = 0; i < 9; i++) { await box(B).pressSequentially('о'); await wait(1000); }
  ok(/печатает/.test(await sub(A).innerText()), 'typing on for 9 seconds: still there');
  await wait(7600);
  ok(!/печатает/.test(await sub(A).innerText()) && await A.locator('.cc-typing').count() === 0, 'a pause of 7 seconds: gone');
  await box(B).fill('Возьми коврик'); await see(sub(A), /печатает/);
  const t0 = Date.now(); await B.locator('.cc-send').click();
  await A.locator('.cc-list').getByText('Возьми коврик').waitFor({ timeout: 5000 });
  ok(true, `the message itself comes after ${Date.now() - t0} ms`);
  await A.locator('.cc-typing').waitFor({ state: 'detached', timeout: 2000 });
  ok(!/печатает/.test(await sub(A).innerText()), 'and «печатает…» goes');
  await wait(400);
  await box(B).fill('х'); await see(sub(A), /печатает/); await wait(400); await box(B).fill('');
  await A.locator('.cc-typing').waitFor({ state: 'detached', timeout: 2000 }); ok(true, 'the words erased: gone at once');

  // voice, hands-free by a short tap
  await wait(400);
  await B.locator('.cc-mic').click();
  await see(sub(A), /^записывает голосовое…$/); await wait(200);
  ok(await A.locator('.cc-typing-v').isVisible(), '«записывает голосовое…» in the header and in the chat');
  await shot(A, 'typing-2-voice.png');
  await wait(9000); ok(/записывает/.test(await sub(A).innerText()), 'a long recording: still there');
  await B.locator('.cc-rec .cc-send').click();
  await A.locator('.cc-row:not(.cc-typing) .cc-voice, .cc-row:not(.cc-typing) .cc-v').first().waitFor({ timeout: 8000 });
  await A.locator('.cc-typing').waitFor({ state: 'detached', timeout: 3000 }); ok(true, 'the voice message comes, the sign goes');
  await wait(400);
  await B.locator('.cc-mic').click(); await see(sub(A), /записывает/); await wait(500);
  await B.locator('.cc-rec .link-btn').click(); await A.locator('.cc-typing').waitFor({ state: 'detached', timeout: 2000 }); ok(true, 'a cancelled recording: gone at once');
  await Promise.all([A, B].map((p) => p.context().close()));

  // a circle of three, and the list of chats
  await Q('delete from chat_here'); joined.clear();
  const [A2, B2, D2] = await Promise.all([open(1, C), open(2, C), open(3, C)]);
  for (let i = 0; i < 50 && (joined.size < 3 || (await Q('select count(*)::int n from chat_here'))[0].n < 3); i++) await wait(100);
  await box(B2).fill('Я тоже'); await see(sub(A2), /^Абдуллах печатает…$/);
  await shot(A2, 'typing-3-circle.png');
  await box(D2).fill('И я'); await see(sub(A2), /^Абдуллах и Юсуф печатают…$/);
  ok(true, 'in a circle the names are there, one and two'); await wait(200); await shot(A2, 'typing-4-two.png');
  await A2.locator('.wa-head button').first().click();
  await A2.getByRole('tab', { name: /Чаты/ }).click().catch(() => {});
  await A2.locator('.wa-row').first().waitFor();
  await box(B2).fill('Я тоже буду'); await wait(3900); await box(B2).fill('Я тоже буду!');
  await see(A2.locator('.wa-row').first(), /Абдуллах/);
  ok(await A2.locator('.wa-ty').count() === 1, 'the list of chats shows it in that circle only');
  await shot(A2, 'typing-5-list.png');
  const bad = L.errors.filter((x) => !/WebSocket|no function/.test(x));
  if (bad.length) console.log('page errors:', [...new Set(bad)].slice(0, 8));
  await br.close(); srv.close(); await Promise.all([L.db.end(), su.end(), ear.end()]);
  console.log('ALL OK');
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); console.error([...new Set(L.errors)].slice(0, 8)); process.exit(1); });
