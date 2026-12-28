// A chat of two holds two people: «В круг» in a profile never offers a chat of two, and the server refuses a third
// person whatever path is used (supabase/dm-two-only.sql). A voice message plays in the chat, on an iPhone browser too.
// Run: local Postgres lmtest as for tests/e2e-dm.cjs, npm run build, then node tests/e2e-dm-two-only.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5194';
const OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  const P = [[1, 'Ilgiz'], [2, 'Rustam'], [3, 'Karina']];
  for (const [n, name] of P) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - interval '9 days')`, [uid(n), name]);
  // how the server checks a token is its own business: the test only needs these three to pass
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q(`insert into circles(code, owner) values ('circle01', $1), ('dmdmdm01', $1)`, [uid(1)]);
  await Q(`insert into members(code, uid, title, kind) values ('circle01', $1, 'Мой круг', 'other')`, [uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [uid(1), uid(2)]);
  await Q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'Rustam', 'friends'), ('dmdmdm01', $2, 'Ilgiz', 'friends')`, [uid(1), uid(2)]);
  // as on 24.12: a third person already inside
  await Q(`drop trigger if exists lm_dm_two_only on members`); await Q(`drop trigger if exists lm_dm_no_invite on invites`);
  await Q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'Rustam', 'friends')`, [uid(3)]);
  await Q(`insert into chat_msgs(code, uid, body) values ('dmdmdm01', $1, 'от Рустама'), ('dmdmdm01', $2, 'от Карины')`, [uid(2), uid(3)]);
  await su.query(fs.readFileSync(__dirname + '/../supabase/dm-two-only.sql', 'utf8'));
  const inside = async () => (await Q(`select uid from members where code = 'dmdmdm01' order by uid`)).map((x) => x.uid.slice(-1)).join();
  ok(await inside() === '1,2', 'the third person is out of the chat of two');
  const left = (await Q(`select body from chat_msgs where code = 'dmdmdm01'`)).map((x) => x.body).join();
  ok(left === 'от Рустама', 'the messages of the two stay, the third one\'s are gone');
  await Q(`delete from circle_bans`);
  await Q(`select lm_join($1, 't3', 'dmdmdm01')`, [uid(3)]);
  ok(await inside() === '1,2', 'joining by code does not let a third person in');
  const e = await Q(`select lm_invite($1, 't1', 'dmdmdm01', $2, 'Rustam', 'friends')`, [uid(1), uid(3)]).then(() => '', (x) => x.message);
  ok(e === 'dm_invite', 'an invite into a chat of two is refused');
  ok((await Q(`select lm_invite($1, 't1', 'circle01', $2, 'Мой круг', 'other') r`, [uid(1), uid(3)]))[0].r === 'ok', 'an invite into a circle still works');
  await Q(`delete from invites`);
  await Q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'Ilgiz', 'friends') on conflict do nothing`, [uid(2)]);
  const webm = process.env.LM_WEBM && fs.readFileSync(process.env.LM_WEBM);
  if (webm) {
    const m = (await Q(`insert into chat_msgs(code, uid, kind, sec) values ('dmdmdm01', $1, 'voice', 3) returning id`, [uid(2)]))[0];
    await Q(`insert into chat_voice(id, mime, data) values ($1, 'audio/webm;codecs=opus', $2)`, [m.id, webm]);
  }

  const srv = L.server(5194);
  const br = await L.chromium.launch();
  for (const [label, ua] of [['android', ''], ['iphone', IPHONE]]) {
    const pg = await L.phone(br, label); const ctx = pg.context();
    if (ua) await ctx.addInitScript((u) => Object.defineProperty(navigator, 'userAgent', { get: () => u }), ua);
    await ctx.addInitScript(([u]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ilgiz', circle: 'dmdmdm01', circles: [{ code: 'circle01', title: 'Мой круг', kind: 'other' }, { code: 'dmdmdm01', title: 'Rustam', kind: 'friends' }] }));
      localStorage.setItem('lm.dm', '["dmdmdm01"]');
    }, [uid(1)]);
    await pg.goto(BASE + '/app/?chat=dmdmdm01'); await wait(5000);
    await pg.screenshot({ path: `${OUT}two-${label}-chat.png` });
    const cs = pg.locator('.cs-sheet');
    if (await cs.count()) { for (const c of await cs.locator('.cs-chk input').all()) await c.check({ force: true }); await cs.locator('button.gold-btn, button.pri-btn').first().click(); await wait(800); }
    pg.setDefaultTimeout(5000);
    if (webm) {
      await pg.evaluate(() => { const p = HTMLMediaElement.prototype.play; window.__played = []; HTMLMediaElement.prototype.play = function () { fetch(this.src).then((r) => r.blob()).then((b) => window.__played.push(b.type)); return p.call(this); }; });
      await pg.locator('.cc-play').first().click(); await wait(1500);
      const s = await pg.evaluate(() => ({ t: document.querySelector('.cc-play').textContent, p: window.__played }));
      ok(s.t.includes('❚❚') && s.p.length === 2 && s.p[1] === (ua ? 'audio/wav' : 'audio/webm;codecs=opus'), `${label}: the voice message plays (${s.p[1]})`);
    }
    await pg.evaluate((u) => window.dispatchEvent(new CustomEvent('lm-person', { detail: { uid: u } })), uid(3)); await wait(2500);
    await pg.screenshot({ path: `${OUT}two-${label}-person.png` });
    const b = pg.locator('.pp-btns button', { hasText: 'В круг' });
    ok(await b.count() === 1, `${label}: «В круг» is offered with a chat of two open`);
    await b.click(); await wait(300);
    await pg.screenshot({ path: `${OUT}two-${label}-pick.png` });
    const names = await pg.locator('.pp-topic .pp-why button').allTextContents();
    ok(names.length === 1 && /Мой круг/.test(names[0]), `${label}: only real circles in the list: ${names}`);
    await pg.locator('.pp-topic .pp-why button').first().click(); await wait(1000);
    const inv = (await Q('select code from invites')).map((x) => x.code).join();
    ok(inv === 'circle01', `${label}: the invite went to the circle that was tapped`);
    await Q('delete from invites');
    await ctx.close();
  }
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
