// Links in a chat: tappable, with a preview; the same over the field, ✕ sends without it (30.12.2026).
// Run: local Postgres lmtest as for tests/e2e-chat-media.cjs; npm run build; LM_DIST=dist node tests/e2e-chat-links.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (s, a) => (await su.query(s, a)).rows;
const OUT = process.env.LM_SHOTS || __dirname + '/shots/'; fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Ибрагим' }, A = 'dmlink01', YT = 'https://youtu.be/jNQXAC9IVRw';
(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $2)`, [A, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:Братья')`, [A, uid(1), uid(2)]);
  for (const n of [1, 2]) { await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [A, uid(n), NAMES[3 - n]]); await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [A, uid(n), { name: NAMES[n], day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]); }
  const say = async (n, body, min) => Number((await Q(`insert into chat_msgs(code, uid, kind, body, created) values ($1, $2, 'text', $3, now() - $4 * interval '1 minute') returning id`, [A, uid(n), body, min]))[0].id);
  await say(1, 'Ассаляму алейкум', 30); await say(2, 'Ва алейкум ассалям', 29);
  const yt = await say(2, `Посмотри: ${YT}.`, 9), site = await say(1, 'mosque.nl/raspisanie', 8), none = await say(2, 'https://silent.org/x', 7), plain = await say(1, 'цена 3.50, пиши на a@mail.ru', 6);
  const srv = L.server(5203), br = await L.chromium.launch();
  const mk = await br.newPage();
  const pic = await mk.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 338; const g = c.getContext('2d'); g.fillStyle = '#2f7f7a'; g.fillRect(0, 0, 600, 338); return c.toDataURL('image/webp', 0.7); }); await mk.close();
  const asked = [];
  const pg = await L.phone(br, 'p'); pg.setDefaultTimeout(9000);
  await pg.context().route('**/api/ask', (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op !== 'link_card') return rt.fulfill({ status: 204, body: '' });
    asked.push(b);
    return rt.fulfill({ json: b.u.includes('youtu') ? { t: 'Me at the zoo', s: '', img: pic, big: true, v: true } : b.u.includes('mosque') ? { t: 'Расписание намазов', s: 'Время на январь', img: '', big: false } : { error: 'status 403' } });
  });
  await pg.context().route(/youtu\.be/, (rt) => rt.fulfill({ contentType: 'text/html', body: 'video' }));
  await pg.context().addInitScript(([u, code]) => { localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ильгиз', circle: code, circles: [{ code, title: 'Ибрагим', kind: 'friends' }] })); localStorage.setItem('lm.dm', JSON.stringify([code])); localStorage.setItem('lm.gender', 'm'); }, [uid(1), A]);
  await pg.goto(`http://localhost:5203/app/?chat=${A}`); await pg.locator('.cc-in').waitFor({ timeout: 15000 });
  await pg.addStyleTag({ content: '.lmm,.cs-sheet,.cs-back{display:none!important}' });
  const m = (id) => pg.locator(`.cc-m[data-mid="${id}"]`);
  await m(yt).locator('.lkp').waitFor(); await m(site).locator('.lkp').waitFor();
  ok(await m(yt).locator('.lkp-im.v .lkp-play').count() === 1 && /Me at the zoo/.test(await m(yt).innerText()), 'YouTube: a frame with ▶ and the title');
  ok(await m(yt).locator('.cc-a').getAttribute('href') === YT, 'the full stop is not a part of the address');
  ok(await m(site).locator('.lkp.sm').count() === 1 && await m(site).locator('.cc-a').getAttribute('href') === 'https://mosque.nl/raspisanie', 'a site without a picture: a small card; an address without https works');
  await wait(600);
  ok(await m(none).locator('.lkp').count() === 0 && await m(none).locator('.cc-a').count() === 1, 'a silent site: only the link');
  ok(await m(plain).locator('.cc-a').count() === 0, 'a price and an e-mail are not links');
  ok(asked.length === 3 && asked.every((b) => b.chat === true && b.uid === uid(1)), 'each link is asked once');
  await pg.screenshot({ path: OUT + 'links-chat.png' });
  const [pop] = await Promise.all([pg.context().waitForEvent('page'), m(yt).locator('.lkp').click()]);
  ok(pop.url().startsWith('https://youtu.be/'), 'a tap on the card opens the page'); await pop.close();
  // a long press opens the menu, not the link
  const n0 = pg.context().pages().length;
  const bx = await m(yt).locator('.cc-a').boundingBox();
  await pg.mouse.move(bx.x + 20, bx.y + 8); await pg.mouse.down(); await wait(650); await pg.mouse.up(); await wait(400);
  ok(pg.context().pages().length === n0 && await pg.getByText('Переслать', { exact: true }).count() + await pg.getByText('Скопировать', { exact: false }).count() > 0, 'a long press on a link opens the menu, not the page');
  await pg.goto(`http://localhost:5203/app/?chat=${A}`); await pg.locator('.cc-in').waitFor({ timeout: 15000 }); await pg.addStyleTag({ content: '.lmm,.cs-sheet,.cs-back{display:none!important}' });
  await m(yt).locator('.lkp').waitFor(); await wait(500);
  ok(asked.filter((b) => b.u.includes('youtu')).length === 1, 'after a restart the card comes from the phone');
  // writing
  const ta = pg.locator('.cc-field textarea');
  await ta.fill(`вот ${YT}`); await pg.locator('.lkp-out').waitFor(); await pg.screenshot({ path: OUT + 'links-write.png' });
  await pg.locator('.cc-send').click(); await wait(900);
  let last = (await Q('select id, body, ref from chat_msgs order by id desc limit 1'))[0];
  ok(last.body === `вот ${YT}` && !last.ref?.np && await pg.locator('.lkp-out').count() === 0 && await m(last.id).locator('.lkp').count() === 1, 'sent with a preview');
  await ta.fill(`без ${YT}`); await pg.locator('.lkp-out button').click(); await pg.locator('.lkp-out').waitFor({ state: 'detached' });
  await pg.locator('.cc-send').click(); await wait(900);
  last = (await Q('select id, body, ref from chat_msgs order by id desc limit 1'))[0];
  ok(last.ref?.np === 1 && await m(last.id).locator('.lkp').count() === 0 && await m(last.id).locator('.cc-a').count() === 1, '✕: sent without a preview, the link still opens');
  await ta.fill(`снова ${YT}`); await pg.locator('.lkp-out').waitFor(); ok(true, 'the next message has a preview again');
  const errs = L.errors.filter((e) => /PAGEERR|console/.test(e)); ok(!errs.length, `no errors on the page ${errs.slice(0, 3)}`);
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await wait(300); await pg.screenshot({ path: OUT + 'links-dark.png' });
  console.log('ALL OK'); process.exit(0);
})().catch((e) => { console.error('✗', e.message, L.errors.slice(-5)); process.exit(1); });
