// Forwarding in the built app: the menu, choosing several, «Кому переслать», the quick arrow, the label, a sister's ticks and hints.
// Run: local Postgres lmtest with supabase/chat-forward.sql, npm run build, LM_DIST=$PWD/dist node tests/e2e-chat-forward.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5197', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  // 1 and 2 are brothers, 3 is a sister
  for (const [n, name, g] of [[1, 'Ilgiz', 'm'], [2, 'Rustam', 'm'], [3, 'Karina', 'f']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, $3, 'all', now() - interval '9 days')`, [uid(n), name, g]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  const circles = [['famfam01', 'Семья', [1, 2, 3]], ['brobro01', 'Братья', [1, 2]], ['sissis01', 'Сёстры', [3]], ['job00001', 'Работа', [1, 2]], ['spo00001', 'Спорт', [1, 2]], ['kni00001', 'Книги', [1, 2]]];
  for (const [c, t, who] of circles) { await Q(`insert into circles(code, owner) values ($1, $2)`, [c, uid(who[0])]); for (const w of who) await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'friends', now() - interval '9 days')`, [c, uid(w), t]);
    for (const w of who) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(w), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]); }
  await Q(`insert into circles(code, owner) values ('dmdmdm01', $1)`, [uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [uid(1), uid(2)]);
  await Q(`insert into members(code, uid, title, kind, joined) values ('dmdmdm01', $1, 'Rustam', 'friends', now() - interval '9 days'), ('dmdmdm01', $2, 'Ilgiz', 'friends', now() - interval '9 days')`, [uid(1), uid(2)]);
  let min = 60;
  const put = async (n, code, kind, body, ref = null, file = null, fwd = 0) => (await Q(`insert into chat_msgs(code, uid, kind, body, ref, file, fwd, created) values ($1, $2, $3, $4, $5, $6, $7, now() - $8 * interval '1 minute') returning id`, [code, uid(n), kind, body, ref && JSON.stringify(ref), file && JSON.stringify(file), fwd, min--]))[0].id;
  await put(2, 'dmdmdm01', 'text', 'Салам');
  const t1 = await put(2, 'famfam01', 'text', 'Ифтар в субботу в 18:00');
  const t2 = await put(3, 'famfam01', 'text', 'Я принесу финики');
  const poll = await put(2, 'famfam01', 'event', 'Когда?', { t: 'poll', o: ['Сб', 'Вс'] });
  const ph = await put(3, 'famfam01', 'photo', 'Наш стол', null, { name: 'p.png', size: 70, w: 400, h: 300 });
  await Q(`insert into chat_files(id, mime, data) values ($1, 'image/png', decode($2, 'base64'))`, [ph, PNG]);
  const hot = await put(2, 'famfam01', 'text', 'Срочно, передай всем!', null, null, 5);

  const srv = L.server(5197);
  const br = await L.chromium.launch();
  const person = async (n) => {
    const pg = await L.phone(br, 'p' + n);
    const mine = circles.filter(([, , w]) => w.includes(n)).map(([code, title]) => ({ code, title, kind: 'friends' }));
    if (n < 3) mine.push({ code: 'dmdmdm01', title: 'x', kind: 'friends' });
    await pg.context().addInitScript(([u, n, mine]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + n, name: 'Me', circle: 'famfam01', circles: mine }));
      if (n < 3) localStorage.setItem('lm.dm', '["dmdmdm01"]');
    }, [uid(n), n, mine]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
    pg.setDefaultTimeout(8000);
    return pg;
  };
  const open = async (pg, code = 'famfam01') => { await pg.goto(`${BASE}/app/?chat=${code}`); await pg.locator('.cc-in').waitFor({ timeout: 20000 }); await wait(4500); await pg.locator('.cc-plus').hover(); };
  const menu = async (pg, id) => { await pg.locator(`[data-mid="${id}"]`).dispatchEvent('contextmenu'); await wait(300); };
  const last = async (code, k = 1) => (await Q(`select uid, kind, body, fwd from chat_msgs where code = $1 order by id desc limit $2`, [code, k])).reverse();
  const row = (pg, name) => pg.locator('.fwd-list .soc-to').filter({ hasText: name }).first();
  const A = global.P1 = await person(1);
  await open(A);

  ok(await A.locator('.fwd-go').count() === 1, 'a quick arrow beside the photo only');
  await menu(A, poll); ok(await A.locator('.cc-menu').getByText('Переслать', { exact: true }).count() === 0, 'a poll has no «Переслать»');
  await A.locator('.cc-menu').getByText('Закрыть').click();
  await menu(A, t1); await A.screenshot({ path: `${OUT}fw-1-menu.png` });
  await A.locator('.cc-menu').getByText('Выбрать несколько').click(); await wait(400);
  ok(await A.locator('.fwd-top').count() === 1 && (await A.locator('.fwd-bar b').textContent()) === 'Выбрано: 1', 'choosing: one is already marked');
  await A.locator(`[data-mid="${ph}"]`).locator('xpath=..').click({ position: { x: 200, y: 60 } }); await A.locator(`[data-mid="${t2}"]`).locator('xpath=..').click();
  ok((await A.locator('.fwd-bar b').textContent()) === 'Выбрано: 3' && await A.locator('.cc-view').count() === 0, 'a tap marks, and does not open the photo');
  await A.screenshot({ path: `${OUT}fw-2-select.png` });
  await A.locator('.fwd-send').click(); await A.locator('.fwd-sheet').waitFor(); await wait(900);
  ok(await A.locator('.fwd-hint').count() === 0, 'a brother sees no hint for sisters');
  await A.screenshot({ path: `${OUT}fw-3-pick.png` });
  await A.locator('.fwd-find').fill('рабо'); ok(await A.locator('.fwd-list .soc-to').count() === 1, 'search'); await A.locator('.fwd-find').fill('');
  await row(A, 'Братья').click(); await row(A, 'Rustam').click();
  await A.locator('.fwd-sheet .soc-words').fill('Братья, смотрите'); await A.screenshot({ path: `${OUT}fw-4-chosen.png` });
  await A.locator('.fwd-sheet .soc-go').click(); await A.locator('.fwd-sheet').waitFor({ state: 'detached' }); await wait(700);
  await A.screenshot({ path: `${OUT}fw-5-done.png` });
  for (const c of ['brobro01', 'dmdmdm01']) { const l = await last(c, 4); ok(l.map((m) => m.body).join('|') === 'Ифтар в субботу в 18:00|Я принесу финики|Наш стол|Братья, смотрите' && l.map((m) => m.fwd).join() === '1,1,1,0', `all of it is in ${c}`); }
  ok(await A.locator('.fwd-top').count() === 0 && await A.locator('.cc-in').count() === 1 && A.url().includes('/app/'), 'back in the same chat, nothing is chosen any more');

  await menu(A, t1); await A.locator('.cc-menu').getByText('Выбрать несколько').click(); await wait(300);
  await A.goBack(); await wait(400); ok(await A.locator('.fwd-top').count() === 0 && await A.locator('.cc-in').count() === 1, 'the phone\'s «Back» only ends choosing');

  await menu(A, hot); await A.locator('.cc-menu').getByText('Переслать', { exact: true }).click(); await A.locator('.fwd-warn').waitFor();
  await row(A, 'Братья').click(); await row(A, 'Работа').click();
  ok(await A.locator('.fwd-list [aria-checked="true"]').count() >= 1 && (await A.locator('.fwd-to b').textContent()) === 'Друзья · Работа', 'passed on many times: one chat only');
  await A.screenshot({ path: `${OUT}fw-6-many.png` });
  await A.goBack(); await wait(400); ok(await A.locator('.fwd-sheet').count() === 0 && await A.locator('.cc-in').count() === 1, '«Back» closes the list');

  // the other one sees the label; the sister's ticks
  const S = global.P1 = await person(3);
  await S.addInitScript(() => localStorage.setItem('lm.gender', 'f'));
  await open(S);
  await S.locator('input[type=file]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') }); await S.locator('.cc-compose .fwd-hint').waitFor(); await wait(400);
  await S.screenshot({ path: `${OUT}fw-7-sister-photo.png` });
  ok(true, 'a sister attaching a photo sees the hint');
  await S.locator('.cc-pick button').click();
  await S.locator('.fwd-go').click(); await S.locator('.fwd-sheet .fwd-hint').waitFor(); await wait(500);
  await S.screenshot({ path: `${OUT}fw-8-sister-list.png` });
  await S.locator('.fwd-sheet .fwd-hint').click(); await S.locator('.fwd-box').waitFor(); await S.locator('.fwd-box input').first().check(); await wait(700);
  await S.screenshot({ path: `${OUT}fw-9-ticks.png` });
  ok((await Q(`select fwd_hide_media m, fwd_hide_voice v from users where uid = $1`, [uid(3)]))[0].m === true, 'her tick is saved');
  await S.getByRole('button', { name: 'Готово' }).click(); await wait(500);
  ok(await S.locator('.fwd-sheet').count() === 1 && (await S.locator('.fwd-hint').textContent()).includes('Галочки стоят'), 'back to the list, the hint knows');

  global.P1 = A; const n0 = (await last('brobro01', 99)).length;
  await A.locator('.fwd-go').click(); await row(A, 'Братья').click(); await A.locator('.fwd-sheet .soc-go').click(); await A.locator('.fwd-sheet .uo-msg').waitFor();
  ok((await A.locator('.fwd-sheet .uo-msg').textContent()).includes('Сестра попросила') && (await last('brobro01', 99)).length === n0, 'her photo no longer goes to brothers, and he is told why');
  await A.screenshot({ path: `${OUT}fw-10-refused.png` });
  await open(A, 'brobro01'); ok(await A.locator('.fwd-lb').count() === 3, 'the label «Переслано»');
  await A.screenshot({ path: `${OUT}fw-11-label.png` });
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch(async (e) => { if (global.P1) await global.P1.screenshot({ path: OUT + 'fw-fail.png' }); console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
