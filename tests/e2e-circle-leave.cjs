// Leave a circle, hand it over, delete it, bring it back (27.12.2026): three phones.
// Run: local Postgres lmtest with supabase/*.sql incl. circle-leave.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-circle-leave.cjs
// LM_NOSQL=1: the same app on a database without circle-leave.sql (names it in LM_DB): the old «Покинуть круг» stays.
const fs = require('fs'), path = require('path');
const L = require('./e2e-lib.cjs');
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT || 5236), BASE = `http://localhost:${PORT}`;
const old = Boolean(process.env.LM_NOSQL);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) bad++; };
const KEY = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];
const shot = (pg, n) => pg.screenshot({ path: `${OUT}cl-${n}.png` });
const see = (pg, sel, t = 9000) => pg.locator(sel).first().waitFor({ state: 'visible', timeout: t }).then(() => true, () => false);
const one = async (sql, a) => Object.values((await L.q(sql, a))[0] ?? {})[0];
const T = 'Братья · с работы';

async function start(br, label, o) {
  const pg = await L.phone(br, label); pg.setDefaultTimeout(9000);
  if (o.w) await pg.setViewportSize({ width: o.w, height: 640 });
  await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
  await pg.addInitScript((x) => {
    if (localStorage.getItem('t.seed')) return;
    localStorage.setItem('t.seed', '1');
    const d = new Date().toISOString().slice(0, 10);
    localStorage.setItem('lm.ask', JSON.stringify({ first: Date.now() - 9 * 864e5 })); localStorage.setItem('lm.ai.hint', '1');
    localStorage.setItem('lm.ai.tipd', JSON.stringify({ d, n: 3 })); localStorage.setItem('lm.nk.circle', '1');
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.rw.met', '1');
    localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: `t${x.name}`, name: x.name, circle: x.circles[0].code, circles: x.circles }));
  }, { ...o, key: KEY });
  await pg.goto(`${BASE}/app/`); await pg.locator('nav.nav').waitFor();
  await pg.evaluate((x) => {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
    s.settings = { ...(s.settings || {}), name: x.name, me: 'm', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', ...(x.theme ? { theme: x.theme } : {}), ...(x.lang ? { lang: x.lang } : {}) };
    localStorage.setItem('qadam.v1', JSON.stringify(s));
  }, o);
  return pg;
}
const list = async (pg, q = '') => {
  await pg.goto(`${BASE}/app/${q}`); await pg.locator('nav.nav').waitFor(); await wait(900);
  await pg.locator('nav.nav button').nth(3).click(); await pg.locator('.cf-seg button').nth(1).click(); await wait(900);
};
const trash = async (pg) => { await list(pg); await pg.locator('.cgone-row').click(); await see(pg, '.cgone-c'); await wait(300); };
const info = async (pg, name) => {
  await pg.locator('.wa-row', { hasText: name }).first().click(); await see(pg, '.cc-compose');
  const j = pg.locator('button', { hasText: /^(Присоединиться|Join)$/ }); if (await j.count()) { await j.first().click(); await wait(800); }
  await pg.locator('.wa-hbtn', { hasText: '⋮' }).click(); await see(pg, '.wa-info');
};

(async () => {
  await L.db.connect();
  // other tests leave a stand-in here: the real check of who is asking
  await L.db.query(fs.readFileSync(path.join(__dirname, '../supabase/nicks.sql'), 'utf8').match(/create or replace function public\._lm_ok[\s\S]*?\$\$;/)[0]);
  await L.db.query('delete from users'); await L.db.query('delete from circles');
  const mk = (n, g) => one(`insert into users(name, token_hash, gender, findable) values ($1, encode(extensions.digest('t' || $1, 'sha256'), 'hex'), $2, true) returning uid`, [n, g]);
  const ti = await mk('Тимур', 'm'), om = await mk('Омар', 'm'), iu = await mk('Юнус', 'm');
  const circle = async (code, owner, title, who) => {
    await L.q('insert into circles(code, owner) values ($1, $2)', [code, owner]);
    for (const [i, u] of who.entries()) await L.q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'brothers', now() - ($4 || ' days')::interval)`, [code, u, title, String(9 - i)]);
    for (const u of who) {
      await L.q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, '{}') on conflict do nothing`, [code, u]);
      await L.q(`insert into chat_msgs(code, uid, kind, body) values ($1, $2, 'text', $3)`, [code, u, `салам от ${u === ti ? 'Тимура' : u === om ? 'Омара' : 'Юнуса'}`]);
    }
    return { code, title, kind: 'brothers' };
  };
  const c1 = await circle('aaaa1111', ti, T, [ti, om, iu]), c2 = await circle('bbbb2222', ti, 'Братья · мечеть', [ti, om]), c3 = await circle('cccc3333', ti, 'Братья · один', [ti]);
  const rpc = (f, uid, name, ...a) => one(`select ${f}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid, `t${name}`, ...a]);
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const [A, B, C] = await Promise.all([
      start(br, 'A', { name: 'Тимур', uid: ti, circles: [c1, c2, c3], theme: 'light' }),
      start(br, 'B', { name: 'Омар', uid: om, circles: [c1, c2], theme: 'dark', w: 320 }),
      start(br, 'C', { name: 'Юнус', uid: iu, circles: [c1], lang: 'en' })]);
    await Promise.all([list(A), list(B), list(C, '?lang=en')]);
    if (old) {
      await info(C, 'с работы'); await wait(1500);
      ok(await C.locator('.cleave').count() === 0 && await C.locator('button', { hasText: /^Leave the circle$/ }).count() === 1, 'without the SQL the old way is there');
    } else {
      // ---------- a member leaves ----------
      await info(C, 'с работы'); ok(await see(C, '.cleave-row.bad'), 'a member sees «Выйти из круга»');
      ok(await C.locator('.cleave-row').count() === 1, 'and nothing else');
      await C.locator('.cleave-row').scrollIntoViewIfNeeded(); await shot(C, '1-member');
      await C.locator('.cleave-row').click(); await wait(500); await shot(C, '2-leave');
      ok(!/[А-Яа-я]/.test((await C.locator('.cleave-ask').innerText()).replace('с работы', '')), 'in English');
      await C.locator('.cleave-ask .link-btn').click(); ok(await C.locator('.cleave-ask').count() === 0, '«Остаться» closes it');
      await C.locator('.cleave-row').click(); await C.locator('.cleave-ask .pri-btn').click(); await wait(3000);
      ok(await one('select count(*)::int from members where code = $1 and uid = $2', [c1.code, iu]) === 0, 'he is out');
      ok(await one(`select count(*)::int from chat_msgs where code = $1 and uid = $2 and kind = 'text'`, [c1.code, iu]) === 1, 'his messages stay');
      ok(await one('select count(*)::int from docs where code = $1 and key = $2', [c1.code, iu]) === 0, 'his daily result is gone');
      ok(!(await C.evaluate((k) => localStorage.getItem(k), KEY)).includes(c1.code), 'and the circle is not on his phone');
      // ---------- the owner: what the chat shows, hand over ----------
      await A.locator('.wa-row', { hasText: T }).first().click(); await see(A, '.cc-compose'); await wait(1500);
      const wall = await A.locator('.cc-list').innerText();
      ok(/Юнус вышел из круга/.test(wall), 'the line «Юнус вышел из круга»'); ok(/салам от Юнуса/.test(wall) && !/Участник/.test(wall), 'his words with his name'); await shot(A, '3-chat');
      await A.locator('.wa-hbtn', { hasText: '⋮' }).click(); await see(A, '.cleave-row.bad');
      ok(await A.locator('.cleave-row').count() === 2, 'the owner: hand over, delete'); await A.locator('.cleave').scrollIntoViewIfNeeded(); await shot(A, '4-owner');
      await A.locator('.cleave-row').first().click(); ok(await A.locator('.cleave-ask .pri-btn').isDisabled(), 'first choose who');
      await A.locator('.cleave-list button', { hasText: 'Омар' }).click(); await wait(300); await shot(A, '5-next');
      await A.locator('.cleave-ask .pri-btn').click(); await wait(3000);
      ok(await one('select owner from circles where code = $1', [c1.code]) === om, 'Омар is the owner now');
      ok(await one(`select body from chat_msgs where code = $1 order by id desc limit 1`, [c1.code]) === 'передал круг. Теперь хозяин: Омар', 'and the chat says it');
      // ---------- a circle of one ----------
      await list(A); await A.locator('.wa-row', { hasText: 'один' }).first().click(); await see(A, '.cleave-row, .wa-hbtn');
      if (!(await A.locator('.cleave-row').count())) await A.locator('.wa-hbtn', { hasText: '⋮' }).click();
      ok(await see(A, '.cleave-row.bad') && await A.locator('.cleave-row').count() === 1, 'alone: only «Удалить круг»'); await A.locator('.cleave').scrollIntoViewIfNeeded(); await shot(A, '6-alone');
      // ---------- the new owner deletes ----------
      const before = JSON.stringify(await L.q('select * from members where code = $1 order by uid', [c2.code])), msgs = await one('select count(*)::int from chat_msgs where code = $1', [c2.code]);
      await list(A); await info(A, 'мечеть'); await see(A, '.cleave-row.bad'); await A.locator('.cleave-row.bad').click(); await wait(500); await shot(A, '7-delete');
      await A.locator('.cleave-ask .pri-btn').click(); await wait(3000);
      await list(A); ok(await see(A, '.cgone-row'), 'a quiet row at the bottom of «Чаты»');
      ok(await A.evaluate(() => { const r = document.querySelector('.cgone-row').getBoundingClientRect(); return [...document.querySelectorAll('.wa-row')].every((x) => x.getBoundingClientRect().bottom <= r.top); }), 'below all the chats'); await shot(A, '8-chats');
      ok(await A.locator('.wa-row', { hasText: 'мечеть' }).count() === 0, 'and it is not in the list');
      ok(await one('select count(*)::int from chat_msgs where code = $1', [c2.code]) === msgs, 'nothing is erased yet');
      ok(await rpc('lm_join', iu, 'Юнус', c2.code) === false, 'nobody joins it by an old link');
      ok(await rpc('lm_chat_list', om, 'Омар', c2.code) === null, 'and nobody reads it');
      await B.goto(`${BASE}/app/`); await B.locator('nav.nav button').nth(3).click(); await B.locator('.cf-seg button').first().click(); await wait(1200); ok(!/удал/i.test(await B.locator('.wa-list').innerText()), 'nothing about it in «Лента»'); await shot(B, '8-feed');
      await trash(B); ok(await see(B, '.cgone-c'), 'Омар is told'); ok(/Тимур удалил круг «Братья · мечеть»/.test(await B.locator('.cgone-c').innerText()), 'who and what');
      ok(await B.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'fits 320 px'); await shot(B, '9-gone-member');
      await B.locator('.cgone-c .ghost-btn').click(); await wait(500); await list(B); ok(await B.locator('.cgone-row').count() === 0, '«Понятно» once, and the row goes away');
      // ---------- back ----------
      ok(await rpc('lm_circle_restore', om, 'Омар', c2.code) === null, 'only the one who deleted it brings it back');
      await trash(A); ok(await see(A, '.cgone-my'), 'he can bring it back'); await shot(A, '9-trash');
      await A.locator('.cgone-my .ghost-btn').click(); ok(await see(A, '.cc-compose'), '«Вернуть» opens it'); await wait(1200);
      ok(/салам от Омара/.test(await A.locator('.cc-list').innerText()), 'with its messages'); await shot(A, '10-back');
      ok(JSON.stringify(await L.q('select * from members where code = $1 order by uid', [c2.code])) === before, 'the members are exactly as before');
      ok(await one('select count(*)::int from chat_msgs where code = $1', [c2.code]) === msgs, 'no «вступил» lines');
      await list(B); await wait(700); ok(await B.locator('.wa-row', { hasText: 'мечеть' }).count() === 1, 'and Омар has it in the list again');
      // ---------- the server alone ----------
      ok(await rpc('lm_circle_delete', ti, 'Тимур', c1.code) === 'not_owner', 'the former owner cannot delete');
      ok(await rpc('lm_circle_leave', ti, 'Тимур', c2.code, null) === 'next', 'an owner names the next one');
      ok(await rpc('lm_circle_leave', ti, 'Тимур', c2.code, iu) === 'next', 'and a member at that');
      ok(await one(`select lm_circle_delete($1, 'wrong', $2)`, [ti, c2.code]) === 'auth', 'not without the token');
      await rpc('lm_leave', ti, 'Тимур', c2.code); ok(await one('select owner from circles where code = $1', [c2.code]) === om, 'an old app: the circle is not left without an owner');
      ok(await rpc('lm_circle_delete', om, 'Омар', c1.code) === 'ok', 'deleted by the new owner');
      await L.q(`select _lm_circle_purge()`); ok(await one('select count(*)::int from circles where code = $1', [c1.code]) === 1, 'kept within 7 days');
      await L.q(`update circle_trash set at = now() - interval '8 days'`); ok(await rpc('lm_circle_restore', om, 'Омар', c1.code) === null, 'too late after 7');
      await L.q(`select _lm_circle_purge()`); ok(await one('select count(*)::int from circles where code = $1', [c1.code]) === 0 && await one('select count(*)::int from chat_msgs where code = $1', [c1.code]) === 0, 'then erased with its chat');
      ok(await one('select count(*)::int from circles where code = $1', [c2.code]) === 1, 'the other circle is untouched');
      const dm = await one(`select _lm_dm_make($1, $2, '')`, [ti, om]).catch(() => null);
      if (dm) ok(await rpc('lm_circle_delete', ti, 'Тимур', dm) === 'dm' && await rpc('lm_circle_leave', ti, 'Тимур', dm, null) === 'dm', 'a chat of two is not a circle');
    }
    const errs = L.errors.filter((e) => !/WebSocket|open-meteo|ERR_|Failed to load|net::/.test(e) && !(old && /no function/.test(e)));
    ok(!errs.length, `no errors ${errs.slice(0, 3).join(' | ')}`);
  } catch (e) { console.log('FAIL', e.message.slice(0, 500)); bad++; for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}cl-fail-${p.label || bad++}.png` }).catch(() => {}); }
  await br.close(); srv.close(); await L.db.end();
  console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
