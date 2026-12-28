// New comments under the posts of a circle (28.12.2026, supabase/comments-new.sql, src/cmNew.ts): the rules on the server and
// a phone that sees the number on «Посты», on the post, in «Чаты» and on the bottom bar until the comments are opened.
// Makes its own people and circle and leaves the rest of the database alone.
// Run: local Postgres lmtest with supabase/*.sql; npm run build; LM_DIST=dist node tests/e2e-comments-new.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (s, a) => (await su.query(s, a)).rows;
const PORT = 5198, BASE = `http://localhost:${PORT}`, OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('✓', m); };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(150); } ok(v, m); };
const T = 'Команда развития';

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  const reg = async (name) => (await Q('select lm_register($1) r', [name]))[0].r;
  const [A, B, X] = [await reg('Ильгиз'), await reg('Карина'), await reg('Чужой')];
  await Q(`update users set created = now() - interval '9 days' where uid in ($1, $2, $3)`, [A.uid, B.uid, X.uid]);
  const rpc = async (fn, u, ...a) => (await Q(`select to_json(${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')})) r`, [u.uid, u.token, ...a]))[0].r;
  const code = await rpc('lm_create_circle', A);
  await rpc('lm_join', B, code);
  await Q(`update members set title = $1, kind = 'other' where code = $2`, [T, code]);
  for (const u of [A, B]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [code, u.uid, { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  const post = async (body, h) => (await Q(`insert into circle_posts(code, uid, body, at) values ($1, $2, $3, now() - $4::interval) returning id`, [code, A.uid, body, h]))[0].id;
  const p1 = await post('План на январь: собираем идеи', '6 hours');
  const p0 = await post('Правила круга', '5 hours');
  for (let i = 1; i < 5; i++) await post(`Объявление ${i}\n`.repeat(6), `${5 - i} hours`);
  const say = (u, id, b) => rpc('lm_soc_add', u, 'p', id, b, null);
  const fresh = async (u) => (await rpc('lm_cm_new', u))?.[code] ?? {};

  // ---------- the server, on the post p0 ----------
  ok((await Q('select lm_cm_new(null, null) r'))[0].r === null && await rpc('lm_cm_new', { uid: A.uid, token: 'bad' }) === null, 'the probe and a wrong token get null');
  await say(B, p0, 'Предлагаю начать с кругов');
  const c2 = await say(B, p0, 'И добавить видео');
  ok(JSON.stringify(await fresh(A)) === JSON.stringify({ [p0]: 2 }), 'two new for the author');
  ok(!(await fresh(B))[p0], 'my own comments are not new');
  ok(JSON.stringify(await rpc('lm_cm_new', X)) === '{}' && await rpc('lm_cm_seen', X, p0, 999) === false, 'a stranger knows nothing');
  await Q(`update soc_comments set status = 'del' where id = $1`, [c2.id]);
  ok((await fresh(A))[p0] === 1, 'a deleted comment does not count');
  await say(A, p0, 'Согласен');
  ok(!(await fresh(A))[p0] && (await fresh(B))[p0] === 1, 'I answered: the earlier ones are read; mine is new for the other');
  const c4 = await say(B, p0, 'Тогда я начинаю завтра');
  const c5 = await say(B, p0, 'Кто проверит?');
  await rpc('lm_cm_seen', A, p0, c4.id); ok((await fresh(A))[p0] === 1, 'seen up to one, the later is still new');
  await rpc('lm_cm_seen', A, p0, 1); ok((await fresh(A))[p0] === 1, 'seen never goes back');
  await Q('begin'); await Q('insert into blocks(uid, other) values ($1, $2)', [A.uid, B.uid]);
  const blocked = await fresh(A); await Q('rollback'); ok(!blocked[p0], 'a blocked person is not counted');
  await rpc('lm_cm_seen', A, p0, c5.id); ok(!(await fresh(A))[p0], 'all seen');
  await Q('begin'); await Q('set local role anon');
  const e = await Q('select * from soc_seen').then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', 'the table is closed to the public key');

  // ---------- a phone, on the oldest post p1 ----------
  await say(B, p1, 'Есть идея про напоминания'); await say(B, p1, 'Кто со мной?');
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const pg = await L.phone(br, 'A'); pg.setDefaultTimeout(9000);
    await pg.goto(BASE + '/app/'); await wait(800);
    await pg.evaluate((x) => {
      localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.cloud', JSON.stringify(x));
      localStorage.setItem('lm.postSeen', JSON.stringify({ [x.circle]: new Date().toISOString() }));
    }, { ...A, name: 'Ильгиз', circle: code, circles: [{ code, title: T, kind: 'other' }] });
    await pg.goto(BASE + '/app/?tab=circle'); await wait(1500);
    const cs = pg.locator('.cs-sheet'); await cs.waitFor({ timeout: 4000 }).catch(() => {});
    if (await cs.count()) { for (const i of await cs.locator('input[type=checkbox]').all()) if (!(await i.isChecked())) await i.check(); await cs.locator('.pri-btn').click(); await wait(700); }
    const chats = pg.locator('.cf-seg [role=tab]', { hasText: 'Чаты' });
    if (!(await chats.count()) && await pg.locator('.wa-back').count()) await pg.locator('.wa-back').first().click();
    await chats.click();
    const row = pg.locator('.wa-row', { hasText: T });
    await until(async () => (await row.locator('.cm-n').innerText()).trim() === '2', 'the circle in «Чаты» has the mark: 2');
    await until(async () => Number((await pg.locator('nav.nav button', { hasText: 'Круг' }).locator('.nav-badge').innerText()).trim()) >= 2, 'the bottom bar counts them');
    await pg.screenshot({ path: OUT + 'cn-1-chats.png' });
    await pg.locator('.wa-filt button', { hasText: 'Непрочитанные' }).click(); ok(await row.count() === 1, 'the circle is among «Непрочитанные»');
    await row.click();
    const tab = pg.locator('.ps-ctabs [role=tab]', { hasText: 'Посты' });
    await until(async () => (await tab.locator('em').innerText()) === '2', '«Посты» has 2');
    await wait(500); await pg.screenshot({ path: OUT + 'cn-2-tab.png' });
    await tab.click();
    const card = pg.locator(`.ps-card[data-id="${p1}"]`);
    await until(async () => (await card.locator('.soc-new').innerText()) === '+2', 'the post has +2');
    ok(await pg.locator('.soc-new').count() === 1, 'only that post');
    await until(() => card.evaluate((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }), 'the tap led to that post, though it is the last');
    await wait(1800); await pg.screenshot({ path: OUT + 'cn-3-post.png' });
    await card.locator('.soc-talk').click();
    await pg.locator('.soc-view .soc-c', { hasText: 'Кто со мной?' }).waitFor();
    await until(async () => !(await fresh(A))[p1], 'opened: the server knows');
    await pg.locator('.soc-view .soc-bar button').first().click(); await wait(500);
    ok(await pg.locator('.soc-new').count() === 0 && await tab.locator('em').count() === 0, 'the numbers are gone');
    await say(B, p1, 'Ещё одна мысль');
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await until(async () => (await tab.locator('em').innerText()) === '1' && (await card.locator('.soc-new').innerText()) === '+1', 'one more while «Посты» is open');
    await until(async () => (await card.locator('.soc-talk > span').innerText()) === '3', 'the total is fresh too');
    const bad = L.errors.filter((x) => /PAGEERR|lm_cm/.test(x)); ok(!bad.length, 'no errors ' + bad.join());
  } catch (x) {
    console.log(L.errors.slice(-8));
    for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: OUT + 'cn-fail.png' });
    throw x;
  } finally { await br.close(); srv.close(); }
  console.log(`ALL OK, ${n}`); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
