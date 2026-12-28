// «@ник» in the chats of circles (28.12.2026): the rules on the server and two phones where one calls the other.
// Run: local Postgres lmtest as for tests/e2e-chat-typing.cjs plus chat-forward.sql and chat-mentions.sql; npm run build;
// LM_DIST=dist node tests/e2e-chat-mentions.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5199', OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `0000000${n}-0000-4000-a000-00000000000${n}`;
const P = { 1: ['Ильгиз', 'ilgiz'], 2: ['Абдуллах Рахимов', 'abdullah_ams'], 3: ['Юсуф', null], 4: ['Чужой', 'chuzhoy'], 5: ['Юсуф', null], 6: ['Карина', 'karina.s'] };
const C = 'circle01', DM = 'dmment01';
const T = 'Братья · Фаджр';
const rpc = async (fn, n, ...a) => (await Q(`select to_json(${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')})) r`, [uid(n), `t${n}`, ...a]))[0].r;
const send = (n, body, ref = null, code = C) => rpc('lm_chat_send', n, code, body, ref && JSON.stringify(ref), 'text');
const men = async (id) => (await Q('select uid from chat_men where id = $1 order by uid', [id])).map((r) => +r.uid[7]).join();

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of Object.keys(P)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, $2, true, 'x', $3, $4, $5, now() - interval '9 days')`, [uid(n), P[n][1], P[n][0], n === '6' ? 'f' : 'm', ['', '#2f7f7a', '#b0662f', '#5b62a8', '#777777', '#8a4f7d', '#a8475f'][n]]);
  await Q('insert into circles(code, owner) values ($1, $3), ($2, $3)', [C, DM, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:x')`, [DM, uid(1), uid(2)]);
  for (const n of [1, 2, 3, 5, 6]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [C, uid(n), T]);
  for (const n of [1, 2]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, 'x', 'friends')`, [DM, uid(n)]);
  // 5 and 6 have not opened the circle: no totals, still in the list
  for (const n of [1, 2, 3]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [C, uid(n), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);

  // ---------- the server ----------
  const id = async (...a) => { const r = await send(...a); if (!r.id) throw new Error(JSON.stringify(r)); return r.id; };
  ok((await Q('select lm_chat_men(null, null) r'))[0].r === null && (await Q(`select lm_chat_men($1, 'bad') r`, [uid(1)]))[0].r === null, 'the probe and a wrong token get null');
  ok(await men(await id(1, 'Салам @abdullah_ams, @Karina.S. Едем?')) === '2,6', 'by nick, any case, with a full stop or a comma after it');
  ok(await men(await id(1, 'a@abdullah_ams @abdullah_amsterdam @chuzhoy @ilgiz')) === '', 'not a mail address, not a longer nick, not a stranger, not me');
  ok(await men(await id(1, 'Братья, @Юсуф', { mn: [uid(5).slice(0, 8)] })) === '5', 'two with one name and no nick: the one who was chosen');
  ok(await men(await id(1, '@Юсуф, напомни')) === '', 'a name typed for the assistant calls nobody');
  ok(await men(await id(1, 'без имени', { mn: [uid(5).slice(0, 8)] })) === '', 'the mark without the name calls nobody');
  ok(await men(await id(1, 'только ты, @abdullah_ams', null, DM)) === '', 'a chat of two has no calls');
  await Q('insert into blocks(uid, other) values ($1, $2)', [uid(6), uid(1)]);
  ok(await men(await id(1, '@karina.s и @abdullah_ams')) === '2', 'who blocked me is not called');
  await Q('delete from blocks');
  await Q(`insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'`);
  await Q('delete from push_subs');
  await Q(`insert into push_subs(endpoint, p256dh, auth, prefs, uid) values ('e2', 'x', 'x', '{}', $1)`, [uid(2)]);
  await id(6, 'и ещё новость');
  const push = (await Q(`select lm_chat_push('s') r`))[0].r.find((x) => x.code === C);
  ok(push.men.from === 'Ильгиз' && push.men.body === '@karina.s и @abdullah_ams' && push.body === 'и ещё новость', 'the notification knows the message that calls, though another is newer');
  const { menLine } = await import('../api/push-tick.js');
  ok(menLine(push, false) === 'Ильгиз обращается к тебе: @karina.s и @abdullah_ams · новых: ' + push.n, menLine(push, false));
  await Q('delete from push_subs');
  ok((await rpc('lm_chat_men', 2))[C].length === 2, 'two unread calls');
  await Q(`update chat_msgs set deleted = true where body like '%Karina.S%'`);
  ok((await rpc('lm_chat_men', 2))[C].length === 1, 'a deleted message does not count');
  const e = await Q('begin; set local role anon; select * from chat_men').then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', 'the table is closed to the public key');
  await Q('truncate chat_msgs cascade'); await Q('delete from chat_seen');

  // ---------- phones ----------
  const say = (n, t, min) => Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - $4 * interval '1 minute')`, [C, uid(n), t, min]);
  await say(3, 'Ассаляму алейкум! Кто завтра на Фаджр?', 50); await say(2, 'Ва алейкум ассалям, я буду ин ша Аллах', 48);
  for (const n of [1, 2]) await Q('insert into chat_seen(code, uid, last_id) select $1, $2, max(id) from chat_msgs', [C, uid(n)]);
  const srv = L.server(5199), br = await L.chromium.launch();
  const open = async (n, path) => {
    const pg = await L.phone(br, P[n][0]);
    await pg.context().addInitScript(([u, tk, name, c, t]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: [{ code: c, title: t, kind: 'brothers' }] }));
    }, [uid(n), `t${n}`, P[n][0], C, T]);
    await pg.goto(`${BASE}/app/${path}`);
    return pg;
  };
  const A = await open(1, `?chat=${C}`);
  const box = A.locator('.cc-field textarea'), list = A.locator('.men-pick'), row = list.locator('button');
  await box.waitFor({ timeout: 20000 }).catch(async (x) => { await A.screenshot({ path: OUT + 'men-fail.png' }); console.log(L.errors.slice(0, 5)); throw x; });
  await wait(1200);
  await box.click(); await box.pressSequentially('Ассаляму алейкум, @'); await list.waitFor();
  const names = await row.locator('b').allInnerTexts();
  console.log('  ', (await row.allInnerTexts()).map((x) => x.replace(/\n/g, ' ')).join(' | '));
  ok(names.slice(0, 2).join() === 'Абдуллах Рахимов,Юсуф' && names.includes('Карина') && !names.includes('Ильгиз') && !names.includes('Чужой'), '«@»: everyone in the circle but me, who wrote last first');
  await A.screenshot({ path: OUT + 'men-1-list.png' });
  await box.pressSequentially('kar'); ok((await row.allInnerTexts()).join().includes('@karina.s') && await row.count() === 1, 'Latin letters find a Russian name');
  for (let i = 0; i < 3; i++) await box.press('Backspace');
  await box.pressSequentially('абд'); await wait(100); ok(await row.count() === 1, 'a few letters narrow the list');
  await row.first().click(); ok(await box.inputValue() === 'Ассаляму алейкум, @abdullah_ams ' && await list.count() === 0, 'a tap puts the nick, the list closes');
  await box.pressSequentially('заберёшь меня? @'); await box.press('Escape'); ok(await list.count() === 0, 'Esc closes the list'); await box.press('Backspace');
  await box.pressSequentially('@юс'); await wait(100); ok(await row.count() >= 2, 'both people called Юсуф are there');
  await box.press('Enter'); ok(/@Юсуф $/.test(await box.inputValue()), 'Enter chooses, and does not send');
  await box.pressSequentially('тоже'); await A.locator('.cc-send').click();
  const mine = A.locator('.cc-m.mine', { hasText: 'заберёшь' }); await mine.locator('.men').nth(1).waitFor();
  ok((await mine.locator('.men').allInnerTexts()).join() === '@abdullah_ams,@Юсуф', 'both are marked in the message');
  const last = (await Q('select id, ref from chat_msgs order by id desc limit 1'))[0]; await wait(300);
  ok(/^2,[35]$/.test(await men(last.id)), 'and the server knows both');
  // email: the list must not open
  await box.fill(''); await box.pressSequentially('mail a@b'); ok(await list.count() === 0, 'a mail address does not open the list'); await box.fill('');
  for (let i = 0; i < 25; i++) await say(6, `Сообщение ${i + 1}`, 5);

  const B = await open(2, '');
  await B.locator('nav button', { hasText: 'Круг' }).first().click();
  await B.getByRole('tab', { name: /Чаты/ }).click().catch(() => {});
  await B.locator('.wa-row .men-at').waitFor({ timeout: 15000 }).catch(async (x) => { await B.screenshot({ path: OUT + 'men-fail.png' }); throw x; });
  ok(true, 'an «@» stands beside the circle in the list of chats'); await B.screenshot({ path: OUT + 'men-2-chats.png' });
  await B.locator('.wa-row', { hasText: T }).first().click();
  await B.locator('.men-jump').waitFor({ timeout: 15000 }); await wait(500); await B.screenshot({ path: OUT + 'men-3-jump.png' });
  await B.locator('.men-jump').click();
  const got = B.locator('.cc-m', { hasText: 'заберёшь' }); await wait(1500);
  const r = await got.boundingBox(); ok(r && r.y > 0 && r.y < 760, 'the round «@» leads to the message');
  ok((await got.locator('.men.me').innerText()) === '@abdullah_ams' && await B.locator('.men-jump').count() === 0, 'my own nick is marked for me, the round «@» is gone');
  await B.screenshot({ path: OUT + 'men-4-message.png' });
  await got.locator('.men').nth(1).click(); await wait(800); await B.screenshot({ path: OUT + 'men-5-person.png' });
  const bad = L.errors.filter((x) => !/WebSocket|no function/.test(x)); if (bad.length) console.log('page errors:', [...new Set(bad)].slice(0, 8));
  await br.close(); srv.close(); await L.db.end(); await su.end(); console.log('ALL OK'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
