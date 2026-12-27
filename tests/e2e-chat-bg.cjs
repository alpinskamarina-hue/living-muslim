// «Фон» in a personal chat and in a circle (27.12.2026): the gallery, trying on, keeping for one chat or for all, evening pictures.
// Run: local Postgres lmtest as for tests/e2e-chat-typing.cjs; npm run build; LM_DIST=dist node tests/e2e-chat-bg.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5199';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Ибрагим', 3: 'Юсуф' };
const A = 'dmbg0001', B = 'dmbg0002', C = 'circle01';
const MINE = [{ code: A, title: NAMES[2], kind: 'friends' }, { code: B, title: NAMES[3], kind: 'friends' }, { code: C, title: 'Братья · Фаджр', kind: 'brothers' }];

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2, 3]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $4), ($2, $4), ($3, $4)`, [A, B, C, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $3, $4, 'c:Братья · Фаджр'), ($2, $3, $5, 'c:Братья · Фаджр')`, [A, B, uid(1), uid(2), uid(3)]);
  for (const [c, n, t] of [[A, 1, NAMES[2]], [A, 2, NAMES[1]], [B, 1, NAMES[3]], [B, 3, NAMES[1]], [C, 1, 'Братья · Фаджр'], [C, 2, 'Братья · Фаджр']]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'brothers')`, [c, uid(n), t]);
  for (const c of [A, B, C]) for (const n of [1, 2, 3]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(n), { name: NAMES[n], day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  for (const c of [A, B, C]) for (let i = 0; i < 24; i++) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - $4 * interval '1 minute')`, [c, uid(c === B ? (i % 2 ? 1 : 3) : (i % 2 ? 1 : 2)), i % 2 ? 'ИншаАллах будем. Что принести?' : 'Завтра после джума собираемся у меня, приходи с семьёй', 60 - i]);

  const srv = L.server(5199), br = await L.chromium.launch();
  const open = async (pg, code, theme) => {
    await pg.context().addInitScript(([u, mine, code]) => {
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ильгиз', circle: code, circles: mine }));
      localStorage.setItem('lm.dm', JSON.stringify(mine.slice(0, 2).map((x) => x.code))); localStorage.setItem('lm.gender', 'm'); localStorage.setItem('lm.meet.seen', '1');
    }, [uid(1), MINE, code]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText(/^(Позже|Later)$/).click(); });
    pg.setDefaultTimeout(9000);
    await pg.goto(`${BASE}/app/?chat=${code}`); await pg.locator('.cc-in').waitFor({ timeout: 15000 }); await wait(1500);
    if (theme) await pg.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
  };
  const bg = (pg) => pg.evaluate(() => { const i = document.querySelector('.cbg > i'); return i ? { id: i.dataset.cbg, img: getComputedStyle(i).backgroundImage, dim: +getComputedStyle(i.firstChild).opacity, r: i.getBoundingClientRect().toJSON() } : null; });
  // a sheet that opens by itself («Подтверди согласие») is put off first, and the page is let to settle
  const shot = async (pg, n) => { if (await pg.locator('.cs-sheet').isVisible()) await pg.getByText(/^(Позже|Later)$/).click({ timeout: 2000 }).catch(() => {}); await wait(2600); await pg.screenshot({ path: OUT + n + '.png' }); };
  const menu = async (pg) => { await pg.locator('.dm-head .wa-hbtn').last().click(); await pg.locator('.dm-menu').getByText(/^(Вид|Look)$/).click(); await pg.locator('.cf-tabs').getByText(/^(Фон|Background)$/).click(); await pg.locator('.cbg-grid').waitFor(); };

  const pg = await L.phone(br, 'a'); await open(pg, A, 'light');
  ok(await bg(pg) === null, 'the usual background at first');
  await menu(pg);
  ok(await pg.locator('.cbg-grid button').count() === 9, 'the gallery: the usual one and eight styles');
  await shot(pg, 'bg-gallery');
  await pg.locator('.cbg-grid').getByText('Андалусский').click(); await pg.locator('.cbg-try').waitFor(); await wait(400);
  ok((await bg(pg)).id === 'andal' && /andal-day/.test((await bg(pg)).img), 'tried on over my own chat');
  ok(await pg.evaluate(() => localStorage.getItem('lm.chatBg')) === null, 'trying on keeps nothing');
  const box = await pg.locator('.cbg-nm').boundingBox();
  await pg.mouse.move(box.x + 250, box.y + 15); await pg.mouse.down(); await pg.mouse.move(box.x + 120, box.y + 15); await pg.mouse.up();
  ok((await bg(pg)).id === 'persia', 'a swipe shows the next one');
  await pg.getByLabel('Предыдущий фон').click(); ok((await bg(pg)).id === 'andal', 'the arrow goes back');
  await pg.locator('.cbg-dim input').fill('40'); ok(Math.abs((await bg(pg)).dim - 0.24) < 0.001, '«Темнее» darkens the picture');
  await shot(pg, 'bg-try');
  await pg.goBack(); await pg.locator('.cbg-grid').waitFor(); ok(await bg(pg) === null, '«Back» from trying on: the gallery, the chat as it was');
  await pg.goBack(); await pg.locator('.cbg-grid').waitFor({ state: 'detached' }); ok(await pg.locator('.cc-in').isVisible(), '«Back» from the gallery: the chat');

  await menu(pg); await pg.locator('.cbg-grid').getByText('Османский').click(); await pg.getByText('Поставить фон').click();
  await pg.locator('.cbg-try').waitFor({ state: 'detached' }); await wait(400);
  ok(await pg.locator('.cbg-grid').count() === 0 && await pg.locator('.cc-in').isVisible() && (await bg(pg)).id === 'osman', 'kept: the gallery closed, the chat stays open');
  const at = async (y) => { await pg.evaluate((y) => window.scrollTo(0, y), y); await wait(150); return (await bg(pg)).r; };
  const top = await at(0), mid = await at(300), end = await at(99999);
  console.log('  scroll:', [top, mid, end].map((r) => `${r.top}..${r.bottom}`).join(' | '));
  ok(Math.abs(mid.top - end.top) < 1 && Math.abs(top.top - end.top) < 1, 'the picture stays in place while messages scroll');
  await shot(pg, 'bg-day');
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await wait(500);
  ok(/osman-night/.test((await bg(pg)).img), 'the evening picture with the dark theme'); await shot(pg, 'bg-night');

  await open(pg, B); ok(await bg(pg) === null, '«Только здесь»: the other chat is as it was');
  await menu(pg); await pg.locator('.cbg-grid').getByText('Пустыня').click(); await pg.getByText('Во всех чатах').click(); await pg.getByText('Поставить фон').click(); await wait(500);
  await open(pg, A); ok((await bg(pg)).id === 'desert', '«Во всех чатах»: the first chat too, after a reload');
  await open(pg, C); ok((await bg(pg)).id === 'desert', '«Во всех чатах»: circles too');
  const data = async (pg) => { await pg.locator('.wa-head .wa-hbtn').last().click(); await pg.locator('.wa-ibtn').getByText('Вид').click(); await pg.locator('.cf-tabs').getByText('Фон').click(); await pg.locator('.cbg-grid').waitFor(); };
  await pg.locator('.wa-head .wa-hbtn').last().click(); await shot(pg, 'bg-circle-data'); await pg.locator('.wa-ibtn').getByText('Вид').click(); await pg.locator('.cf-tabs').getByText('Фон').click(); await pg.locator('.cbg-grid').waitFor();
  ok(await pg.locator('.wa-info').count() === 0 && await pg.getByText('у других в круге').isVisible(), 'a circle: its data closes, the gallery opens over the chat');
  await pg.goBack(); await pg.locator('.cbg-grid').waitFor({ state: 'detached' }); await wait(300); ok(await pg.locator('.cc-in').isVisible(), '«Back» from the gallery: the circle\'s chat');
  await data(pg); await pg.locator('.cbg-grid').getByText('Марокканский').click(); await pg.getByText('Поставить фон').click(); await wait(500);
  ok((await bg(pg)).id === 'maroc' && await pg.locator('.cc-in').isVisible(), 'kept in the circle'); await shot(pg, 'bg-circle');
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(pg, 'bg-circle-night');
  await open(pg, A); await menu(pg); await pg.locator('.cbg-grid').getByText('Обычный').click(); await pg.getByText('Поставить фон').click(); await wait(400);
  ok(await bg(pg) === null, '«Обычный» here only'); await open(pg, B); ok((await bg(pg)).id === 'desert', 'and the other chat keeps its own');

  process.env.LM_LOCALE = 'en-US';
  const dp = await L.phone(br, 'desk'); await dp.setViewportSize({ width: 1280, height: 800 });
  await dp.context().addInitScript(() => localStorage.setItem('lm.chatBg', '{"all":{"id":"maroc","dim":0}}'));
  await open(dp, A, 'light'); await shot(dp, 'bg-desk');
  await menu(dp); await shot(dp, 'bg-desk-gallery');
  await dp.locator('.cbg-grid button').nth(6).click(); await wait(500); await shot(dp, 'bg-desk-try');
  ok((await bg(dp)).id === 'mamluk', 'a laptop, in English');
  const bad = L.errors.filter((e) => !/WebSocket/.test(e)); ok(!bad.length, 'no page errors ' + bad.slice(0, 3));
  process.exit(0);
})().catch((e) => { console.error('✗', e.message, L.errors.slice(-4)); process.exit(1); });
