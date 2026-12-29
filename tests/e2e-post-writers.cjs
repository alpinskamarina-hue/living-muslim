// Who writes posts in a circle (29.12.2026, supabase/post-writers.sql): the rules on the server, then two phones:
// the owner opens posts to one person, that person writes, changes and deletes only their own.
// Makes its own people and circles and leaves the rest of the database alone.
// Run: local Postgres lmtest with supabase/*.sql; npm run build; LM_DIST=dist node tests/e2e-post-writers.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (s, a) => (await su.query(s, a)).rows;
const PORT = 5211, BASE = `http://localhost:${PORT}`, OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('✓', m); };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(150); } ok(v, m); };
const T = 'Команда развития';

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  const reg = async (name) => (await Q('select lm_register($1) r', [name]))[0].r;
  const [A, B, C, X] = [await reg('Ильгиз'), await reg('Карина'), await reg('Заира'), await reg('Чужой')];
  await Q(`update users set created = now() - interval '9 days' where uid = any($1)`, [[A.uid, B.uid, C.uid, X.uid]]);
  const rpc = async (fn, u, ...a) => (await Q(`select to_json(${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')})) r`, [u.uid, u.token, ...a]))[0].r;
  const mk = async () => {
    const code = await rpc('lm_create_circle', A);
    for (const u of [B, C]) await rpc('lm_join', u, code);
    await Q(`update members set title = $1, kind = 'other' where code = $2`, [T, code]);
    return code;
  };
  const add = (u, code, body, o = {}) => rpc('lm_post_add', u, code, body, o.link ?? null, o.vis ?? 'members', 'all', o.pin ?? false, false, null, o.mime ?? null, o.b64 ?? null);
  const list = (u, code) => rpc('lm_posts', u, code, null, '', 30);
  const set = (u, id, act, body = '') => rpc('lm_post_set', u, id, act, body);

  // ---------- the server ----------
  const c1 = await mk();
  const l0 = await list(A, c1), lb = await list(B, c1);
  ok(l0.can && l0.write && l0.owner && !lb.can && !lb.write && !lb.owner, 'at first only the owner writes');
  ok((await add(B, c1, 'Идея')).r === 'auth', 'a member may not write');
  ok(await rpc('lm_post_writers', B, c1) === null && await rpc('lm_post_writers_set', B, c1, 'all', []) === null && await rpc('lm_post_writers_set', { uid: A.uid, token: 'bad' }, c1, 'all', []) === null, 'only the owner chooses');
  const w = await rpc('lm_post_writers_set', A, c1, 'some', [B.uid, X.uid]);
  ok(w.mode === 'some' && w.uids.join() === B.uid && w.members.map((m) => m.name).join() === 'Карина,Заира', 'chosen: Карина; a stranger is not kept');
  const own = (await add(A, c1, 'Правила круга', { pin: true })).id;
  const r = await add(B, c1, 'Моя идея', { pin: true, vis: 'public' });
  ok(r.r === 'ok' && (await add(C, c1, 'И я')).r === 'auth', 'the chosen one writes, the other does not');
  const pb = (await list(C, c1)).posts.find((p) => p.id === r.id);
  ok(pb.role === 'member' && !pb.pinned && pb.vis === 'members' && (await list(A, c1)).posts.find((p) => p.id === own).pinned, 'their post: for members, not pinned, the pin of the owner stays');
  ok(!(await set(B, own, 'del')) && !(await set(B, own, 'edit', 'Взлом')) && !(await set(B, r.id, 'pin')), 'they touch only their own and do not pin');
  ok(await set(B, r.id, 'edit', 'Моя идея 2') && !(await set(C, r.id, 'del')), 'they change their own; another member cannot delete it');
  await add(B, c1, 'Вторая'); await add(B, c1, 'Третья');
  ok((await add(B, c1, 'Четвёртая')).r === 'often' && (await add(A, c1, 'Амир пишет')).r === 'ok', '3 a day per person, not per circle');
  await rpc('lm_post_writers_set', A, c1, 'boss', []);
  ok((await add(B, c1, 'Ещё')).r === 'auth' && await set(B, r.id, 'del'), 'closed again: no new posts, their own can still be deleted');
  await rpc('lm_post_writers_set', A, c1, 'all', []);
  ok((await add(C, c1, 'Теперь и я')).r === 'ok' && (await add(X, c1, 'Чужой')).r === 'auth' && await rpc('lm_posts', X, c1, null, '', 30) === null, 'everybody in the circle, no stranger');
  const pc = (await list(C, c1)).posts.find((p) => p.uid === C.uid).id;
  ok(await set(A, pc, 'del'), 'the owner deletes any');
  await Q(`delete from members where code = $1 and uid = $2`, [c1, C.uid]);
  ok((await add(C, c1, 'Ушла')).r === 'auth', 'who left does not write');
  const c2 = await mk(); await rpc('lm_post_writers_set', A, c2, 'all', []);
  await Q(`insert into circle_open(code, owner, title, who, helpers) values ($1, $2, $3, 'brothers', '{}')`, [c2, A.uid, T]);
  ok((await add(B, c2, 'Привет')).r === 'new', 'open circle: not in the first 24 hours');
  await Q(`update members set joined = now() - interval '2 days' where code = $1`, [c2]);
  ok((await add(B, c2, 'Смотри https://a.com')).r === 'new3' && (await add(B, c2, 'Кнопка', { link: { l: 'x', u: 'https://a.com' } })).r === 'new3', 'open circle: no links for 3 days');
  const t2 = await add(B, c2, 'Просто текст', { vis: 'public' });
  ok(t2.r === 'ok' && (await list(B, c2)).posts[0].vis === 'members' && !(await set(B, t2.id, 'edit', 'https://a.com')), 'text goes, for members only, and a link does not come in by editing');
  await Q(`update circle_open set helpers = $2 where code = $1`, [c2, [B.uid]]);
  ok((await list(B, c2)).can && (await list(B, c2)).posts[0].role === 'helper', 'a helper leads as before');
  await Q('begin'); await Q('set local role anon');
  const e = await Q('select * from circle_writers').then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', 'the table is closed to the public key');

  // ---------- two phones ----------
  const code = await mk();
  for (const u of [A, B, C]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [code, u.uid, { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  await add(A, code, 'Коллеги, пишите сюда идеи и отчёты', { pin: true });
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const open = async (u, name) => {
      const pg = await L.phone(br, name); pg.setDefaultTimeout(9000);
      await pg.goto(BASE + '/app/'); await wait(800);
      await pg.evaluate((x) => { localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.cloud', JSON.stringify(x)); }, { ...u, name, circle: code, circles: [{ code, title: T, kind: 'other' }] });
      await pg.goto(BASE + '/app/?tab=circle'); await wait(1500);
      const cs = pg.locator('.cs-sheet'); await cs.waitFor({ timeout: 2500 }).catch(() => {});
      if (await cs.count()) { for (const i of await cs.locator('input[type=checkbox]').all()) if (!(await i.isChecked())) await i.check(); await cs.locator('.pri-btn').click(); await wait(700); }
      const chats = pg.locator('.cf-seg [role=tab]', { hasText: 'Чаты' });
      if (!(await chats.count()) && await pg.locator('.wa-back').count()) await pg.locator('.wa-back').first().click();
      await chats.click(); await pg.locator('.wa-row', { hasText: T }).click();
      await pg.locator('.ps-ctabs [role=tab]', { hasText: 'Посты' }).click();
      await pg.locator('.ps-card').first().waitFor();
      return pg;
    };
    const [a, b] = await Promise.all([open(A, 'Ильгиз'), open(B, 'Карина')]);
    ok(await b.locator('.ps-new').count() === 0 && await b.locator('.ps-who').count() === 0, 'Карина: no button yet');
    await until(async () => (await a.locator('.ps-who b').innerText()) === 'Только ты', 'the owner sees «Только ты»');
    await a.locator('.ps-who').click();
    await a.locator('.ps-wo', { hasText: 'Выбранные участники' }).click();
    ok(await a.locator('.ps-sheet .pri-btn').isDisabled(), 'nobody chosen: «Сохранить» waits');
    await a.locator('.ps-wp button', { hasText: 'Карина' }).click(); await wait(400);
    await a.screenshot({ path: OUT + 'pw-2-choose.png' });
    await a.locator('.ps-sheet .pri-btn').click();
    await until(async () => (await a.locator('.ps-who b').innerText()) === 'Ты и Карина', '«Ты и Карина»');
    await wait(400); await a.screenshot({ path: OUT + 'pw-1-owner.png' });
    await b.locator('.ps-ctabs [role=tab]', { hasText: 'Чат' }).click(); await b.reload(); await wait(1500);
    const chats = b.locator('.cf-seg [role=tab]', { hasText: 'Чаты' });
    if (await chats.count()) { await chats.click(); await b.locator('.wa-row', { hasText: T }).click(); }
    await b.locator('.ps-ctabs [role=tab]', { hasText: 'Посты' }).click();
    await b.locator('.ps-new').click();
    ok(await b.locator('.ps-sheet [aria-label="Закрепить сверху"]').count() === 0, 'Карина: no pin in the form');
    await b.locator('.ps-sheet textarea').fill('Три темы на неделю. Какая ближе?'); await wait(300);
    await b.screenshot({ path: OUT + 'pw-4-form.png' });
    await b.locator('.ps-sheet .pri-btn').click();
    const mine = b.locator('.ps-card', { hasText: 'Три темы' });
    await mine.waitFor();
    ok((await mine.locator('.ps-by b').innerText()).trim() === 'Карина', 'her name without a title');
    await mine.locator('.ps-more').click();
    ok((await mine.locator('.ps-menu button').allInnerTexts()).join() === 'Изменить текст,Удалить', 'her menu: change, delete');
    await wait(300); await b.screenshot({ path: OUT + 'pw-3-writer.png' });
    await mine.locator('.ps-menu button', { hasText: 'Изменить текст' }).click();
    await mine.locator('textarea').fill('Три темы на неделю, версия 2').catch(() => {});
    await b.locator('.ps-edit textarea').fill('Три темы на неделю, версия 2'); await b.locator('.ps-edit .pri-btn').click();
    await b.locator('.ps-card', { hasText: 'версия 2' }).waitFor(); ok(true, 'changed');
    await b.locator('.ps-card', { hasText: 'Коллеги' }).locator('.ps-more').click();
    ok((await b.locator('.ps-menu button').allInnerTexts()).map((x) => x.trim()).join() === 'Пожаловаться', 'on the post of the owner: only report');
    await b.locator('.ps-card', { hasText: 'версия 2' }).locator('.ps-more').click();
    await b.locator('.ps-card', { hasText: 'версия 2' }).locator('.ps-menu .del').click();
    await until(async () => await b.locator('.ps-card', { hasText: 'версия 2' }).count() === 0, 'deleted by herself');
    const bad = L.errors.filter((x) => /PAGEERR|lm_post/.test(x)); ok(!bad.length, 'no errors ' + bad.join());
  } catch (x) {
    console.log(L.errors.slice(-8)); let i = 0;
    for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: OUT + `pw-fail-${i++}.png` });
    throw x;
  } finally { await br.close(); srv.close(); }
  console.log(`ALL OK, ${n}`); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
