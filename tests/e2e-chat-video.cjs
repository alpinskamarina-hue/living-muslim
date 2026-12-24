// Chats: a video from the gallery is made smaller on the phone, sent and played; a voice message and a video opened once
// are taken from the phone after a reload, and a deleted one leaves it.
// Run: local Postgres lmtest as for tests/e2e-dm.cjs, npm run build, then LM_WEBM=voice.webm LM_BIG=big.webm (over 5 MB,
// with sound) LM_LONG=long.webm (over a minute) node tests/e2e-chat-video.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5195', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const until = async (f, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(300)) { const r = await f(); if (r) return r; } return null; };

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name] of [[1, 'Ilgiz'], [2, 'Karina']]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || lower($2), true, 'x', $2, 'm', 'all', now() - interval '9 days')`, [uid(n), name]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q(`insert into circles(code, owner) values ('dmdmdm01', $1)`, [uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [uid(1), uid(2)]);
  await Q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'Karina', 'friends'), ('dmdmdm01', $2, 'Ilgiz', 'friends')`, [uid(1), uid(2)]);
  const vm = (await Q(`insert into chat_msgs(code, uid, kind, sec) values ('dmdmdm01', $1, 'voice', 3) returning id`, [uid(2)]))[0].id;
  await Q(`insert into chat_voice(id, mime, data) values ($1, 'audio/webm;codecs=opus', $2)`, [vm, fs.readFileSync(process.env.LM_WEBM)]);
  await Q(`insert into chat_msgs(code, uid, kind, body) values ('dmdmdm01', $1, 'text', 'Салам')`, [uid(1)]);

  const srv = L.server(5195);
  const br = await L.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await L.phone(br, 'video'); const ctx = pg.context();
  const calls = []; pg.on('request', (r) => { const m = r.url().match(/rpc\/(lm_chat_(?:voice|file))$/); if (m) calls.push(m[1]); });
  await ctx.addInitScript(([u]) => {
    if (localStorage.getItem('lm.cloud')) return;
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ilgiz', circle: 'dmdmdm01', circles: [{ code: 'dmdmdm01', title: 'Karina', kind: 'friends' }] }));
    localStorage.setItem('lm.dm', '["dmdmdm01"]');
  }, [uid(1)]);
  await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
  const open = async () => {
    await pg.goto(BASE + '/app/?chat=dmdmdm01'); await pg.locator('.cc-in').waitFor({ timeout: 20000 }); await wait(1500);
    const cs = pg.locator('.cs-sheet');
    if (await cs.count()) { for (const c of await cs.locator('.cs-chk input').all()) await c.check({ force: true }); await cs.locator('button.gold-btn, button.pri-btn').first().click(); await wait(800); }
  };
  await open(); pg.setDefaultTimeout(8000);
  calls.length = 0; // the app asks once whether the server has files

  await pg.locator('.cc-play').first().click(); await wait(1200);
  ok(calls.join() === 'lm_chat_voice', 'the voice message is downloaded the first time');
  await open(); calls.length = 0;
  await pg.locator('.cc-play').first().click(); await wait(1000);
  ok((await pg.locator('.cc-play').first().textContent()).includes('❚❚') && !calls.length, 'after a reload it plays from the phone, nothing is downloaded');

  const pick = async (path) => {
    await pg.locator('.cc-plus').click(); await wait(400);
    const [ch] = await Promise.all([pg.waitForEvent('filechooser'), pg.getByText('Галерея', { exact: true }).click()]);
    const accept = await ch.element().getAttribute('accept');
    await ch.setFiles(path); await wait(300);
    return accept;
  };
  ok((await pick(process.env.LM_BIG)) === 'image/*,video/*', '«Галерея» offers photos and videos');
  await pg.locator('.cc-send').click(); await wait(700);
  await pg.screenshot({ path: `${OUT}video-prep.png` });
  const row = await until(async () => (await Q(`select m.id, m.file, length(f.data) n, f.data from chat_msgs m join chat_files f on f.id = m.id where m.kind = 'file'`))[0]);
  ok(row, 'the video is sent');
  const from = fs.statSync(process.env.LM_BIG).size;
  ok(row.n < 5 * 1024 * 1024 && row.file.mime === 'video/mp4' && row.file.thumb && Math.max(row.file.w, row.file.h) === 1280, `${(from / 1e6).toFixed(1)} MB became ${(row.n / 1e6).toFixed(1)} MB, ${row.file.w}×${row.file.h}, preview ${row.file.thumb.length} characters`);
  fs.writeFileSync(`${OUT}video-sent.mp4`, row.data);
  await pg.locator('.cc-video').waitFor(); await pg.locator('.cc-plus').hover(); await wait(500);
  await pg.screenshot({ path: `${OUT}video-chat.png` });

  const plays = async () => { await pg.locator('.cc-video').click(); await wait(1800); return pg.evaluate(() => { const v = document.querySelector('.cc-view video'); return { t: v?.currentTime, w: v?.videoWidth, e: v?.error?.message }; }); };
  await open(); calls.length = 0;
  let p = await plays();
  ok(p.t > 0.2 && p.w === row.file.w && !calls.length, 'it plays from the phone after a reload');
  await pg.screenshot({ path: `${OUT}video-view.png` });

  // the other person: downloads it once, then has it
  const p2 = await L.phone(br, 'karina');
  await p2.context().addInitScript(([u]) => { localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't2', name: 'Karina', circle: 'dmdmdm01', circles: [{ code: 'dmdmdm01', title: 'Ilgiz', kind: 'friends' }] })); localStorage.setItem('lm.dm', '["dmdmdm01"]'); }, [uid(2)]);
  await p2.goto(BASE + '/app/?chat=dmdmdm01'); await p2.locator('.cc-video').waitFor({ timeout: 20000 }); await wait(1500);
  const cs = p2.locator('.cs-sheet');
  if (await cs.count()) { for (const c of await cs.locator('.cs-chk input').all()) await c.check({ force: true }); await cs.locator('button.gold-btn, button.pri-btn').first().click(); await wait(800); }
  await p2.locator('.cc-video').click(); await wait(2500);
  ok(await p2.evaluate(() => document.querySelector('.cc-view video')?.currentTime > 0.2), 'the other person opens and plays it');

  await pg.locator('.cc-view-bar button').click();
  await pick(process.env.LM_LONG); await pg.locator('.cc-send').click();
  ok(await until(async () => (await pg.getByText('Видео длиннее минуты').count()) > 0, 10000), 'a video over a minute is refused in words');

  const keys = () => pg.evaluate(() => new Promise((res) => { const r = indexedDB.open('lm-pics', 1); r.onsuccess = () => { const q = r.result.transaction('meta').objectStore('meta').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result.map((k) => k.split(':').slice(1).join(':'))); }; }; }));
  const before = await keys();
  ok(before.includes(`voice:${vm}`) && before.includes(`chat:${row.id}`), 'both are kept on the phone');
  await Q(`update chat_msgs set deleted = true where id = any($1)`, [[vm, row.id]]);
  await open(); await wait(1500);
  ok(!(await keys()).length, 'deleted messages leave the phone');
  await br.close(); srv.close();
  if (L.errors.length) console.log(L.errors.slice(0, 8));
  console.log('ALL OK'); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message, L.errors.slice(-8)); process.exit(1); });
