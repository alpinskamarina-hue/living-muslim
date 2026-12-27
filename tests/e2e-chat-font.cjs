// «Вид» → «Шрифт» (27.12.2026): the usual font, choosing one, the size, kept for all chats, English, evening, a laptop.
// Run: as tests/e2e-chat-bg.cjs, with tests/e2e-chat-font.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5196';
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

  const srv = L.server(5196), br = await L.chromium.launch();
  const open = async (pg, code, theme) => {
    await pg.context().addInitScript(([u, mine, code]) => {
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ильгиз', circle: code, circles: mine }));
      localStorage.setItem('lm.dm', JSON.stringify(mine.slice(0, 2).map((x) => x.code))); localStorage.setItem('lm.gender', 'm'); localStorage.setItem('lm.meet.seen', '1');
    }, [uid(1), MINE, code]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText(/^(Позже|Later)$/).click(); });
    pg.setDefaultTimeout(9000);
    await pg.goto(`${BASE}/app/?chat=${code}`); await pg.locator('.cc-in').waitFor({ timeout: 15000 }); await wait(1500);
    await pg.locator('.cs-sheet').getByText(/^(Позже|Later)$/).click({ timeout: 2500 }).catch(() => {}); // the consent sheet opens by itself
    if (theme) await pg.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
  };
  const cs = (pg, q = '.cc-m') => pg.evaluate((q) => { const c = getComputedStyle(document.querySelector(q)); return { f: c.fontFamily, s: parseFloat(c.fontSize) }; }, q);
  const shot = async (pg, n) => { if (await pg.locator('.cs-sheet').isVisible()) await pg.getByText(/^(Позже|Later)$/).click({ timeout: 2000 }).catch(() => {}); await wait(700); await pg.screenshot({ path: OUT + n + '.png' }); };
  const look = async (pg) => { await pg.locator('.dm-head .wa-hbtn').last().click(); await pg.locator('.dm-menu').getByText(/^(Вид|Look)$/).click(); await pg.locator('.cf-grid').waitFor(); await wait(400); };
  // the last message stands above the panel
  const seen = (pg) => pg.evaluate(() => { const p = document.querySelector('.cbg-try').getBoundingClientRect().top; const m = [...document.querySelectorAll('.cc-m')].pop().getBoundingClientRect(); return { panel: p, last: m.bottom, ok: m.bottom <= p && m.bottom > p - 120 }; });
  const loaded = (pg) => pg.evaluate(() => [...document.fonts].filter((f) => /^"?LM /.test(f.family) && f.status === 'loaded').length);

  const pg = await L.phone(br, 'a'); await open(pg, C, 'light');
  let c = await cs(pg); ok(/apple-system/.test(c.f) && c.s === 16, `at first the phone's own font, ${c.s}px`);
  ok(await loaded(pg) === 0, 'no chat font is downloaded until it is needed');
  ok((await cs(pg, '.cc-in textarea')).s === 16, 'the field is 16px: no zoom on an iPhone');
  await pg.locator('.wa-head .wa-hbtn').last().click(); await shot(pg, 'cf-data'); await pg.locator('.wa-ibtn').getByText('Вид').click(); await pg.locator('.cf-grid').waitFor(); await wait(500);
  let v = await seen(pg); ok(v.ok, `the last message is seen above the panel (${Math.round(v.last)} / ${Math.round(v.panel)})`); await shot(pg, 'cf-panel');
  ok(await pg.locator('.cf-grid button').count() === 6 && await pg.locator('.cf-grid [aria-checked="true"]').innerText().then((t) => /WhatsApp/.test(t)), 'six fonts, the usual one is marked');
  for (const [n, f, s] of [['Округлый', /Rubik/, 15.5], ['Современный', /Onest/, 15.5], ['Книжный', /Literata/, 16], ['Прежний', /Manrope/, 14.5], ['Мягкий', /Nunito/, 16.5]]) {
    await pg.locator('.cf-grid').getByText(n).click(); await wait(500); c = await cs(pg); v = await seen(pg);
    ok(f.test(c.f) && c.s === s && v.ok, `«${n}»: ${c.s}px, at once in the chat`);
    if (n !== 'Прежний') ok(await pg.evaluate(async (q) => { const f = await document.fonts.load(`16px ${q}`, 'Привет Hello ңғү'); return f.length >= 3 && f.every((x) => x.status === 'loaded'); }, c.f.split(',')[0]), '  and its own letters are there, Kazakh and Tatar too');
  }
  await pg.locator('.cf-size input').fill('4'); await wait(300); c = await cs(pg); v = await seen(pg);
  ok(c.s === 20.5 && v.ok, 'the size slider: 20.5px'); await shot(pg, 'cf-big');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways');
  await pg.getByText('Готово', { exact: true }).click(); await pg.locator('.cbg-try').waitFor({ state: 'detached' }); await wait(400);
  ok(await pg.locator('.cc-in').isVisible() && !(await pg.evaluate(() => document.documentElement.classList.contains('cf-open'))), '«Готово»: the chat, as it stood');
  ok(await pg.evaluate(() => innerHeight + scrollY > document.documentElement.scrollHeight - 5), 'and still at the last message'); await shot(pg, 'cf-chat');
  await open(pg, A); c = await cs(pg); ok(/Nunito/.test(c.f) && c.s === 20.5, 'a personal chat has it too, after a reload');
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await look(pg); await shot(pg, 'cf-dark');
  await pg.locator('.cf-tabs').getByText('Фон').click(); await pg.locator('.cbg-grid').waitFor(); await shot(pg, 'cf-bgtab');
  await pg.locator('.cf-tabs').getByText('Шрифт').click(); await pg.locator('.cf-grid').waitFor();
  await pg.goBack(); await pg.locator('.cbg-try').waitFor({ state: 'detached' }); await wait(300); ok(await pg.locator('.cc-in').isVisible(), '«Back»: the chat');
  await pg.evaluate(() => localStorage.setItem('lm.chatFont', '{"id":"toString","step":"x"}')); await open(pg, A); ok((await cs(pg)).s === 16, 'a broken saved value: the usual font');

  process.env.LM_LOCALE = 'en-US';
  const dp = await L.phone(br, 'desk'); await dp.setViewportSize({ width: 1280, height: 800 }); await open(dp, A, 'light'); await look(dp);
  await dp.locator('.cf-grid').getByText('Bookish').click(); await wait(500); ok(/Literata/.test((await cs(dp)).f), 'a laptop, in English'); await shot(dp, 'cf-desk');
  const np = await L.phone(br, 'small'); await np.setViewportSize({ width: 320, height: 568 }); await open(np, A, 'light'); await look(np); await shot(np, 'cf-small');
  const bad = L.errors.filter((e) => !/WebSocket/.test(e)); ok(!bad.length, 'no page errors ' + bad.slice(0, 3));
  process.exit(0);
})().catch((e) => { console.error('✗', e.message, L.errors.slice(-4)); process.exit(1); });
