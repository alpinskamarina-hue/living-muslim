// «Поделиться» of a service into my circles and personal chats, in the built app and on a service's own page; the card in the chat.
// Run: local Postgres lmtest with supabase/*.sql, npm run build, LM_DIST=$PWD/dist node tests/e2e-svc-share-inside.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs'), http = require('http');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5198', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name, age] of [[1, 'Ilgiz', '9 days'], [2, 'Rustam', '9 days'], [3, 'Newcomer', '2 days']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - $3::interval)`, [uid(n), name, age]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  const circles = [['famfam01', 'Семья'], ['brobro01', 'Братья'], ['job00001', 'Работа'], ['spo00001', 'Спорт'], ['kni00001', 'Книги'], ['uch00001', 'Учёба'], ['sad00001', 'Садака']];
  for (const [c, t] of circles) { await Q(`insert into circles(code, owner) values ($1, $2)`, [c, uid(1)]); for (const w of [1, 2]) await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'friends', now() - interval '9 days')`, [c, uid(w), t]);
    for (const w of [1, 2]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(w), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]); }
  await Q(`insert into circles(code, owner) values ('dmdmdm01', $1)`, [uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [uid(1), uid(2)]);
  await Q(`insert into members(code, uid, title, kind, joined) values ('dmdmdm01', $1, 'Rustam', 'friends', now() - interval '9 days'), ('dmdmdm01', $2, 'Ilgiz', 'friends', now() - interval '9 days')`, [uid(1), uid(2)]);
  await Q(`insert into chat_msgs(code, uid, kind, body) values ('dmdmdm01', $1, 'text', 'Салам'), ('dmdmdm01', $2, 'text', 'Ва алейкум')`, [uid(2), uid(1)]);

  // the pages of the services are made by the server; here they get the same page of the app
  const inner = L.server(5199);
  const srv = http.createServer((q, r) => {
    const path = /^\/(en\/)?(prayer|test|dua|quran|halal|arabic|services|qibla)(\/|\?|$)/.test(q.url) ? '/app/index.html' : q.url;
    http.get({ port: 5199, path }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }).on('error', () => r.destroy());
  }).listen(5198);
  const br = await L.chromium.launch();
  const person = async (n, mine) => {
    const pg = await L.phone(br, 'p' + n);
    if (n) await pg.context().addInitScript(([u, n, mine]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + n, name: 'Me', circle: mine[0]?.code ?? '', circles: mine }));
      if (n < 3) localStorage.setItem('lm.dm', '["dmdmdm01"]');
    }, [uid(n), n, mine]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
    await pg.context().route('**/meet-new.js', (r) => r.abort()); // the greeting of a new visitor would cover the page
    pg.setDefaultTimeout(8000);
    return pg;
  };
  const all = [...circles.map(([code, title]) => ({ code, title, kind: 'friends' })), { code: 'dmdmdm01', title: 'x', kind: 'friends' }];
  const last = async (code) => (await Q(`select body, ref from chat_msgs where code = $1 order by id desc limit 1`, [code]))[0];
  const shot = (pg, n) => pg.screenshot({ path: `${OUT}si-${n}.png` });
  const face = (pg, name) => pg.locator('.shi-p').filter({ hasText: name });

  // 1. A service's own page, somebody who is in the app
  const A = global.P1 = await person(1, all);
  await A.goto(`${BASE}/prayer`); await A.getByRole('button', { name: 'Поделиться временем намаза' }).first().click();
  await A.locator('.shi-row').waitFor(); await wait(900); await shot(A, '1-sheet');
  ok(await A.locator('.shi-p').count() === 6 && await face(A, 'Rustam').count() === 1 && await A.locator('.hs-apps').isVisible(), 'five of my chats, «Все», and the other apps below');
  await face(A, 'Rustam').click(); await A.locator('.shi-go').waitFor();
  ok(await A.locator('.hs-apps').count() === 0 && (await A.locator('.shi-go').textContent()) === 'Отправить · 1', 'somebody is picked: only words and «Отправить · 1»');
  ok(!await A.locator('.lmg-fab').first().isVisible(), 'the helper does not cover «Отправить»'); await A.locator('.shi-w').fill('Смотри, время намаза'); await shot(A, '2-picked');
  await face(A, 'Все').click(); await A.locator('.shi-all').waitFor(); await wait(500); await shot(A, '3-all');
  ok(await A.locator('.shi-all .soc-to').count() === 8, 'the whole list: seven circles and one personal chat');
  await A.locator('.shi-all input[type=search]').fill('уч'); ok(await A.locator('.shi-all .soc-to').count() === 1, 'search');
  await A.locator('.shi-all .soc-to').first().click(); await A.locator('.shi-all input[type=search]').fill('');
  for (const c of ['Братья', 'Работа', 'Спорт', 'Книги']) await A.locator('.shi-all .soc-to').filter({ hasText: c }).click();
  ok((await A.locator('.shi-go').textContent()) === 'Отправить · 5' && (await A.locator('.shi-foot .hs-note').textContent()).includes('до 5'), 'no more than five');
  await A.locator('.shi-all .soc-to').filter({ hasText: 'Спорт' }).click(); await A.locator('.shi-all .soc-to').filter({ hasText: 'Работа' }).click();
  await A.locator('.shi-hd button').click(); await wait(300); await shot(A, '4-back');
  ok(await A.locator('.shi-p[aria-checked="true"]').count() === 3, 'back: all three chosen are seen');
  await A.locator('.shi-go').click(); await A.getByText(/^Отправлено:/).waitFor(); await shot(A, '5-sent');
  const m = await last('dmdmdm01'), r = m.ref;
  ok(/^Смотри, время намаза http:\/\/localhost:5198\/prayer/.test(m.body) && !/[?&][rf]=/.test(m.body) && r.t === 'svc' && r.o.length === 5 && /^\S+ \d\d:\d\d$/.test(r.o[0]), 'my words, a clean link and the times are in the message: ' + JSON.stringify(m));
  ok((await last('uch00001')).body === m.body && (await last('brobro01')).body === m.body && (await last('spo00001')).ref.t === 'join', 'the same in the two circles, nothing where it was taken off');

  // 2. A stranger on that page: as before
  const S = global.P1 = await person(0);
  await S.goto(`${BASE}/prayer`); await S.getByRole('button', { name: 'Поделиться временем намаза' }).first().click(); await S.locator('.hs-apps').waitFor();
  ok(await S.locator('.shi-row, .shi-none').count() === 0, 'a visitor without the app sees only other apps');

  // 3. The other person: the card, a pasted link, a forwarded one, a stranger's site
  await Q(`insert into chat_msgs(code, uid, kind, body) values ('dmdmdm01', $1, 'text', 'Вот https://living-muslim.app/test/umrah?r=nickx'), ('dmdmdm01', $1, 'text', 'https://evil.example/prayer/x'), ('dmdmdm01', $1, 'text', 'https://living-muslim.app/privacy')`, [uid(1)]);
  await Q(`insert into chat_msgs(code, uid, kind, body, ref) values ('dmdmdm01', $1, 'text', 'Плохая https://evil.example/prayer', '{"t":"svc","n":"Время намаза","h":"Казань"}')`, [uid(1)]);
  const B = global.P1 = await person(2, all);
  await B.goto(`${BASE}/app/?chat=dmdmdm01`); await B.locator('.cc-svc').first().waitFor({ timeout: 20000 }); await wait(1500); await shot(B, '6-card');
  ok(await B.locator('.cc-svc').count() === 2, 'two cards: the sent one and the pasted link; a stranger\'s address never becomes a card');
  ok(!(await B.locator('.cc-list, .cc').first().innerText()).includes('localhost:5198/prayer'), 'the address itself is not shown');
  await B.locator('.cc-svc').last().click(); await B.waitForURL(/\/test\/umrah$/); ok(true, 'the pasted test opens on this very site');
  await B.goto(`${BASE}/app/?chat=dmdmdm01`); await B.locator('.cc-svc').first().waitFor({ timeout: 20000 }); await wait(1200);
  await B.locator('.cc-svc').first().click(); await B.waitForURL(/\/prayer/); await wait(800); await shot(B, '7-opened'); ok(true, '«Открыть время намаза» opens it');
  await B.goto(`${BASE}/app/?tab=circle`); await wait(3500); await shot(B, '8-list');

  // 4. Inside the app: «Другу» in «Сервисы», the sheet closes and a note is shown
  global.P1 = A; await A.goto(`${BASE}/app/?tab=services`); await A.locator('.svs-page, .page').first().waitFor(); await wait(2000);
  await A.getByText('Кибла', { exact: true }).first().click(); await A.getByText('Поделиться киблой').click(); await A.locator('.shi-row').waitFor(); await wait(400); await shot(A, '9-services');
  await face(A, 'Семья').click(); await A.locator('.shi-go').click(); await A.locator('.hs-sheet').waitFor({ state: 'detached' }); await wait(300); await shot(A, '9b-toast');
  ok(await A.getByText('Отправлено: Семья').count() === 1, 'in the app: the sheet closes and a note says where it went');
  const k = await last('famfam01'); ok(/\/qibla(\?|$)/.test(k.body) && k.ref.t === 'svc' && k.ref.h, 'the card of «Кибла»: ' + JSON.stringify(k));
  await A.goto(`${BASE}/app/?chat=famfam01`); await A.locator('.cc-svc').waitFor({ timeout: 20000 }); await wait(1200); await shot(A, '9c-mine');

  // 5. Nobody yet
  const N = global.P1 = await person(3, []);
  await N.goto(`${BASE}/prayer`); await N.getByRole('button', { name: 'Поделиться временем намаза' }).first().click(); await N.locator('.shi-none').waitFor(); await shot(N, '10-none');
  ok(await N.locator('.hs-apps').count() === 1, 'no circles yet: a hint with «Создать круг», and the other apps');
  // 6. English and the scanner
  const E = global.P1 = await person(1, all); await E.addInitScript(() => localStorage.setItem('lm.lang', 'en'));
  await E.goto(`${BASE}/en/prayer`); await E.getByRole('button', { name: /^Share prayer/i }).first().click(); await E.locator('.shi-row').waitFor(); await wait(600); await shot(E, '11-en');
  await A.goto(`${BASE}/halal`); await A.getByText('Поделиться сканером с друзьями').click(); await A.locator('.shi-row').waitFor(); await wait(400); await shot(A, '12-halal');
  await face(A, 'Братья').click(); await A.locator('.shi-go').click(); await A.getByText(/^Отправлено:/).waitFor();
  const h = await last('brobro01'); ok(/\/halal$/.test(h.body) && h.ref.t === 'svc', 'the scanner goes too: ' + h.body);

  // 7. «Всему миру» (30.12.2026): first in the sheet, a post with the card, no place in the address
  const W = global.P1 = await person(2, all), posts = () => Q(`select body, aud, status, x from user_posts order by id`);
  await W.context().route('**/api/ask', async (r) => { const b = JSON.parse(r.request().postData() || '{}'); if (b.op !== 'upost_auto') return r.fulfill({ status: 204 }); await wait(500); await Q(`update user_posts set status = 'ok', mh_at = now(), decided = now() where id = $1`, [b.id]); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: `${b.id} ok` }) }); });
  await W.goto(`${BASE}/app/?tab=services`); await wait(2500);
  await W.getByText('Кибла', { exact: true }).first().click(); await W.getByText('Поделиться киблой').click(); await W.locator('.aud-world').waitFor(); await wait(500); await shot(W, '13-world-row');
  ok(await W.locator('.aud-world').getAttribute('aria-checked') === 'false' && await W.locator('.hs-apps').isVisible(), '«Всему миру» is there, not ticked by itself');
  await W.locator('.aud-world').click(); await face(W, 'Семья').click(); await wait(300); await shot(W, '14-world-on');
  ok((await W.locator('.shi-go').textContent()) === 'Рассказать миру и 1 кругу', 'the button says who gets it');
  await W.locator('.shi-w').fill('пишите @someone'); await face(W, 'Семья').click(); await W.locator('.shi-go').click(); await W.getByText('ссылки и ники нельзя').waitFor(); ok((await posts()).length === 0, 'a nick in the words: nothing is made, the reason is said');
  await W.locator('.shi-w').fill('Пользуюсь каждый день'); await face(W, 'Семья').click(); await W.locator('.shi-go').click(); await W.locator('.hs-sheet').waitFor({ state: 'detached' }); await W.getByText('Готово. Твой пост видит весь мир.').waitFor(); 
  let p = await posts(); ok(p.length === 1 && p[0].aud === 'all' && p[0].body === 'Пользуюсь каждый день' && p[0].x.link.u === 'https://living-muslim.app/qibla' && /Кибла|кибла/.test(p[0].x.link.t), 'the post: ' + JSON.stringify(p));
  ok(/\/qibla$/.test((await last('famfam01')).body), 'and the circle has its card');
  await W.goto(`${BASE}/prayer`); await W.getByRole('button', { name: 'Поделиться временем намаза' }).first().click(); await W.locator('.aud-world').click(); await W.locator('.shi-go').click(); await W.getByText('Готово. Твой пост видит весь мир.').waitFor();
  p = await posts(); ok(p.length === 2 && p[1].x.link.u === 'https://living-muslim.app/prayer' && p[1].x.link.t === 'Время намаза', 'prayer times: neither the city nor the point on the map goes to the world: ' + JSON.stringify(p[1].x));
  await Q(`insert into user_posts(uid, body, photo, circles, aud, status, who, decided, mh_at, x) values ($1, 'Чужая ссылка', false, '{}', 'all', 'ok', 'all', now(), now(), '{"link":{"u":"https://evil.example/qibla","t":"Кибла","s":""}}')`, [uid(2)]);
  global.P1 = A; await A.goto(`${BASE}/app/?tab=circle`); await wait(2500);
  for (let i = 0; i < 6 && !(await A.locator('.cf-seg').count()); i++) { const b = A.locator('.wa-back, button:text-is("Круги")'); if (await b.count()) await b.first().click(); await wait(900); }
  await A.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await A.locator('.wa-filt button', { hasText: /^Мир/ }).click(); await A.locator('.soc-svc').first().waitFor(); await wait(1200);
  ok(await A.locator('.soc-svc').count() === 2 && await A.locator('a.soc-link').count() === 1, 'two cards of services in «Мир»; a stranger\'s site stays a plain link');
  await A.locator('.soc-svc').last().scrollIntoViewIfNeeded(); await wait(700); await shot(A, '15-feed'); await A.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await wait(300); await shot(A, '16-feed-dark');
  await A.locator('.soc-svc', { hasText: 'Время намаза' }).click(); await A.waitForURL(/localhost:5198\/prayer/); ok(true, 'the card opens the service here');
  await br.close(); srv.close(); inner.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch(async (e) => { if (global.P1) await global.P1.screenshot({ path: OUT + 'si-fail.png' }); console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
