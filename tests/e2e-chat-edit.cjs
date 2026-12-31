// Correcting one's own message in the built app: the menu, the field, the mark for the others, a photo's words, a draft that comes back, a refusal.
// Run: local Postgres lmtest with supabase/chat-edit.sql, npm run build, LM_DIST=$PWD/dist node tests/e2e-chat-edit.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5198', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const EN = (process.env.LM_LOCALE || '').startsWith('en');
const T = EN ? { edit: 'Edit', save: 'Save', mark: 'edited', later: 'Later', x: 'Leave the message as it is' } : { edit: 'Изменить', save: 'Сохранить', mark: 'изменено', later: 'Позже', x: 'Не менять сообщение' };

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name] of [[1, 'Ilgiz'], [2, 'Rustam']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - interval '9 days')`, [uid(n), name]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const [c, t] of [['famfam01', 'Семья'], ['dmdmdm01', 'x']]) {
    await Q(`insert into circles(code, owner) values ($1, $2)`, [c, uid(1)]);
    if (c === 'dmdmdm01') await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'a:job')`, [c, uid(1), uid(2)]);
    for (const w of [1, 2]) { await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'friends', now() - interval '9 days')`, [c, uid(w), t]);
      await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(w), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]); }
  }
  let min = 40;
  const put = async (n, code, kind, body, file = null, ago = '0 hours') => (await Q(`insert into chat_msgs(code, uid, kind, body, file, created) values ($1, $2, $3, $4, $5, now() - $6 * interval '1 minute' - $7::interval) returning id`, [code, uid(n), kind, body, file && JSON.stringify(file), min--, ago]))[0].id;
  const old = await put(1, 'famfam01', 'text', 'Старое сообщение', null, '30 hours');
  const his = await put(2, 'famfam01', 'text', 'Во сколько ифтар?');
  const t1 = await put(1, 'famfam01', 'text', 'Ифтар в суботу в 19:00');
  const ph = await put(1, 'famfam01', 'photo', 'Наш стоол', { name: 'p.png', size: 70, w: 400, h: 200 });
  await Q(`insert into chat_files(id, mime, data) values ($1, 'image/png', decode($2, 'base64'))`, [ph, PNG]);
  const d1 = await put(1, 'dmdmdm01', 'text', 'Салам, ты гдее?');
  await put(2, 'dmdmdm01', 'text', 'Салам');

  const srv = L.server(5198);
  const br = await L.chromium.launch();
  const person = async (n) => {
    const pg = await L.phone(br, 'p' + n);
    await pg.context().addInitScript(([u, n]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + n, name: 'Me', circle: 'famfam01', circles: [{ code: 'famfam01', title: 'Семья', kind: 'friends' }, { code: 'dmdmdm01', title: 'x', kind: 'friends' }] }));
      localStorage.setItem('lm.dm', '["dmdmdm01"]');
      for (const [k, v] of [['lm.consent', 'no'], ['lm.rw.met', '1'], ['lm.onb', 'done'], ['lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })]]) localStorage.setItem(k, v);
    }, [uid(n), n]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText(T.later, { exact: true }).click(); });
    pg.setDefaultTimeout(8000);
    return pg;
  };
  const open = async (pg, code = 'famfam01') => { await pg.goto(`${BASE}/app/?chat=${code}`); await pg.locator('.cc-in').waitFor({ timeout: 20000 }); await wait(3500); };
  const menu = async (pg, id) => { await pg.locator(`[data-mid="${id}"]`).dispatchEvent('contextmenu'); await pg.locator('.cc-menu').waitFor(); await wait(200); };
  const item = (pg) => pg.locator('.cc-menu').getByRole('button', { name: T.edit, exact: true });
  const close = (pg) => pg.locator('.cc-menu .link-btn').click();
  const f2 = (id, w) => Q(`select public.lm_chat_edit($1, 't2', $2, $3)`, [uid(2), id, w]);
  const body = async (id) => (await Q('select body, edited from chat_msgs where id = $1', [id]))[0];
  const [A, B] = await Promise.all([person(1), person(2)]); global.P1 = A;
  await Promise.all([open(A), open(B)]);

  await menu(A, his); ok(await item(A).count() === 0, 'not on someone else\'s message'); await close(A);
  await menu(A, old); ok(await item(A).count() === 0, 'not after 24 hours'); await close(A);
  const ta = A.locator('.cc-in textarea'), save = A.getByRole('button', { name: T.save, exact: true });
  await ta.fill('Недописанное');
  const n0 = (await Q('select count(*)::int n from chat_msgs where code = $1', ['famfam01']))[0].n;
  await menu(A, t1); await A.screenshot({ path: `${OUT}ed-1-menu.png` });
  await item(A).click(); await A.locator('.cc-edit').waitFor(); await wait(300);
  ok(await ta.inputValue() === 'Ифтар в суботу в 19:00', 'the old words are in the field');
  await ta.fill(''); ok(await save.isDisabled(), 'an empty text is not saved');
  await ta.fill('Ифтар в субботу в 18:00'); await A.screenshot({ path: `${OUT}ed-2-field.png` });
  await save.click(); await A.locator('.cc-edit').waitFor({ state: 'detached' }); await wait(300);
  ok((await body(t1)).body === 'Ифтар в субботу в 18:00' && (await A.locator(`[data-mid="${t1}"] .cc-time`).textContent()).startsWith(T.mark), 'saved, and marked');
  ok(await ta.inputValue() === 'Недописанное', 'what was being written is back');
  ok((await Q('select count(*)::int n from chat_msgs where code = $1', ['famfam01']))[0].n === n0, 'no second message');
  await A.screenshot({ path: `${OUT}ed-3-done.png` });
  await B.locator(`[data-mid="${t1}"] .cc-time`).filter({ hasText: T.mark }).waitFor({ timeout: 15000 });
  ok((await B.locator(`[data-mid="${t1}"]`).textContent()).includes('в субботу в 18:00'), 'the other one sees the new words without opening the chat again');
  await B.screenshot({ path: `${OUT}ed-4-other.png` });

  await menu(A, ph); await item(A).click(); await wait(300); await ta.fill('Наш стол'); await ta.press('Enter'); await wait(700);
  ok((await body(ph)).body === 'Наш стол' && await A.locator(`[data-mid="${ph}"] .cc-photo`).count() === 1, 'the words under a photo, the photo stays');
  await menu(A, t1); await item(A).click(); await wait(300); await ta.fill('нет'); await A.getByLabel(T.x).click(); await wait(400);
  ok((await body(t1)).body === 'Ифтар в субботу в 18:00' && await ta.inputValue() === 'Недописанное', 'the cross leaves it as it was');
  await menu(A, t1); await item(A).click(); await wait(300); await A.goBack(); await wait(400);
  ok(await A.locator('.cc-edit').count() === 0 && await A.locator('.cc-in').count() === 1, '«Back» of the phone only ends the correction');
  await menu(A, t1); await item(A).click(); await wait(300); await ta.fill('поздно');
  await Q(`update chat_msgs set created = now() - interval '25 hours' where id = $1`, [t1]); await save.click(); await wait(500);
  ok((await A.locator('.cc-note').textContent()).includes('24') && await ta.inputValue() === 'поздно', 'a refusal says why and keeps the words');

  await open(A, 'dmdmdm01'); await menu(A, d1); await item(A).click(); await wait(300); await ta.fill('Салам, ты где?'); await save.click(); await wait(600);
  ok((await body(d1)).body === 'Салам, ты где?', 'in a personal chat too');
  await A.screenshot({ path: `${OUT}ed-5-dm.png` });

  // a translated message that its author corrects is translated again, the old translation goes
  const TT = { 'Kardeşim, yarın camide buluşalım mı?': 'FIRST', 'Kardeşim, bugün camide buluşalım mı?': 'SECOND' }, [k1, k2] = Object.keys(TT);
  await A.route('**/api/translate', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: JSON.parse(r.request().postData()).items.map((x) => ({ id: x.id, kind: 'text', lang: 'tr', text: TT[x.text] || '?' })) }) }));
  const tr = await put(2, 'dmdmdm01', 'text', k1), bub = A.locator(`[data-mid="${tr}"]`), ask = bub.getByRole('button', { name: EN ? /^Translate/ : /^Перевести/ });
  await ask.click({ timeout: 15000 }); await bub.getByText('FIRST').waitFor();
  await f2(tr, k2); await bub.getByText('buluşalım').filter({ hasText: 'bugün' }).waitFor({ timeout: 15000 });
  ok(await bub.getByText('FIRST').count() === 0, 'the old translation is gone');
  await ask.click(); await bub.getByText('SECOND').waitFor(); ok(true, 'the corrected words are translated again');
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch(async (e) => { if (global.P1) await global.P1.screenshot({ path: OUT + 'ed-fail.png' }); console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
