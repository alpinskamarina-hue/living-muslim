// A screenshot pasted into a message on a laptop (Cmd+V / Ctrl+V): a personal chat, a circle, words from Word, two files, the assistant.
// Run: local Postgres lmtest with the chat files of supabase/, npm run build, LM_DIST=$PWD/dist node tests/e2e-chat-paste.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5199', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
let P;
(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name] of [[1, 'Ilgiz'], [2, 'Zaira']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - interval '9 days')`, [uid(n), name]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const [c, t] of [['famfam01', 'Семья'], ['dmdmdm01', 'x']]) {
    await Q(`insert into circles(code, owner) values ($1, $2)`, [c, uid(1)]);
    if (c === 'dmdmdm01') await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'a:job')`, [c, uid(1), uid(2)]);
    for (const w of [1, 2]) await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'friends', now() - interval '9 days')`, [c, uid(w), t]);
    for (const w of [1, 2]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(w), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
    for (const w of [1, 2]) await Q(`insert into chat_msgs(code, uid, kind, body, created) values ($1, $2, 'text', 'Салам', now() - interval '1 hour')`, [c, uid(w)]);
  }
  const srv = L.server(5199), br = await L.chromium.launch();
  const pg = P = await L.phone(br, 'laptop'), ctx = pg.context();
  await pg.setViewportSize({ width: 1440, height: 900 }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); pg.setDefaultTimeout(8000);
  await ctx.addInitScript((u) => {
    if (localStorage.getItem('lm.cloud')) return;
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Me', circle: 'famfam01', circles: [{ code: 'famfam01', title: 'Семья', kind: 'friends' }, { code: 'dmdmdm01', title: 'x', kind: 'friends' }] }));
    localStorage.setItem('lm.dm', '["dmdmdm01"]');
    for (const [k, v] of [['lm.consent', 'no'], ['lm.rw.met', '1'], ['lm.onb', 'done'], ['lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })]]) localStorage.setItem(k, v);
  }, uid(1));
  await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
  const open = async (code) => { await pg.goto(`${BASE}/app/?chat=${code}`); await pg.locator('.cc-in textarea').waitFor({ timeout: 20000 }); await wait(3000); };
  const pick = pg.locator('.cc-pick'), ta = pg.locator('.cc-in textarea');
  const photos = async (c) => (await Q(`select count(*)::int n from chat_msgs where code = $1 and kind = 'photo'`, [c]))[0].n;
  // a real picture in the real clipboard, as after a screenshot
  const shot = () => pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1440; c.height = 900; const g = c.getContext('2d');
    g.fillStyle = '#11553a'; g.fillRect(0, 0, 1440, 900); g.fillStyle = '#fff'; g.font = '120px sans-serif'; g.fillText('Screenshot', 300, 480);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': await new Promise((r) => c.toBlob(r)) })]);
  });
  // what other programs put into the clipboard
  const fake = (files, text) => ta.evaluate((el, [files, text]) => {
    const d = new DataTransfer(); for (const [n, t] of files) d.items.add(new File(['x'], n, { type: t }));
    for (const [t, v] of text) d.setData(t, v);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  }, [files, text]);

  await open('dmdmdm01'); await shot();
  await ta.click(); await pg.keyboard.press('Control+V'); await pick.waitFor();
  await pick.locator('img').waitFor(); ok(true, 'personal chat: the screenshot is over the field, with its picture');
  await ta.fill('Вот как выглядит с ноутбука'); await wait(300); await pg.screenshot({ path: `${OUT}paste-1.png` });
  await pg.keyboard.press('Enter'); await pg.locator('.cc-photo').first().waitFor({ timeout: 15000 }); await wait(1200);
  ok(await photos('dmdmdm01') === 1 && (await Q(`select body from chat_msgs where kind = 'photo'`))[0].body === 'Вот как выглядит с ноутбука', 'sent as a photo with the words');
  await pg.screenshot({ path: `${OUT}paste-2.png` });

  await open('famfam01'); await pg.evaluate(() => document.activeElement?.blur()); await pg.keyboard.press('Control+V'); await pick.waitFor();
  ok(true, 'circle: pasted without a tap on the field');
  await pick.getByRole('button').click(); ok(await pick.count() === 0, 'the cross removes it');
  await pg.evaluate(() => navigator.clipboard.writeText('просто слова')); await ta.click(); await pg.keyboard.press('Control+V');
  ok(await ta.inputValue() === 'просто слова' && await pick.count() === 0, 'words are pasted as before');
  await fake([['image.png', 'image/png']], [['text/plain', 'из Word'], ['text/html', '<b>из Word</b>']]); await wait(200);
  ok(await pick.count() === 0, 'words from Word do not turn into a picture');
  await fake([['a.pdf', 'application/pdf'], ['b.pdf', 'application/pdf']], [['text/plain', 'a.pdf']]); await pick.waitFor();
  ok((await pick.textContent()).includes('a.pdf') && (await pg.locator('.cc-note').textContent()).includes('по одному'), 'two files: the first one, and it says so');

  // the assistant
  await pg.evaluate(() => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'h.e30.s', refresh_token: 'r.i@test.dev', expires_at: Math.floor(Date.now() / 1000) + 3600, exp: Date.now() + 36e5, user: { id: '00000000-0000-4000-a000-000000000001', email: 'i@test.dev' } })));
  await pg.route(/\/api\/ask/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await pg.goto(`${BASE}/app/`); await pg.getByRole('button', { name: 'Отлично' }).click(); await pg.getByText('Нет, спасибо').click(); await wait(500); await pg.locator('.ai-fab').last().dispatchEvent('click'); await pg.locator('.ai-input textarea').waitFor(); await wait(800);
  await shot(); await pg.locator('.ai-input textarea').click(); await pg.keyboard.press('Control+V'); await pg.locator('.ai-pend-add').waitFor();
  ok(true, 'the assistant takes a screenshot too'); await pg.screenshot({ path: `${OUT}paste-3.png` });
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch(async (e) => { await P?.screenshot({ path: OUT + 'paste-fail.png' }).catch(() => {}); console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
