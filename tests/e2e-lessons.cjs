// Online lessons in circles «Учёба» (02.01.2027): a teacher on a computer and two students on phones in real browsers, real WebRTC
// through a stand-in of the SFU, the real api/_lesson.js and supabase/lessons.sql on a local Postgres.
// Run: the setup of tests/lessons.sql.cjs; npm run build; LM_DIST=dist node tests/e2e-lessons.cjs
const L = require('./e2e-lib.cjs'), sfuOf = require('./lib-sfu.cjs');
const fs = require('fs'), http = require('http'), path = require('path');
const { Client } = require('pg');
const cfg = { host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' };
const su = new Client(cfg), ear = new Client(cfg);
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5197', OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now(); const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', `${((Date.now() - t0) / 1000).toFixed(0)}s`, m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Устаз Ибрахим', 2: 'Абдуллах', 3: 'Рустам', 4: 'Салим' };
const C = 'less09', T = 'Учёба · Таджвид';
const realFetch = globalThis.fetch; globalThis.fetch = (u, o) => (/supabase\.co/.test(String(u)) ? Promise.reject(new Error('no production in tests')) : realFetch(u, o));

(async () => {
  const { lessonApi } = await import('../api/_lesson.js');
  await Promise.all([L.db.connect(), su.connect(), ear.connect()]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q('delete from circles where code = $1', [C]); await Q(`delete from st_lessons where code = $1`, [C]); await Q(`delete from chat_msgs where code = $1`, [C]); await Q('delete from st_qs where code = $1', [C]);
  for (const n of Object.keys(NAMES)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', $4, now() - interval '9 days') on conflict (uid) do update set name = excluded.name`, [uid(n), NAMES[n], n, ['#8a5a2b', '#2f7f7a', '#5a5a9a', '#a04a5a'][n - 1]]);
  await Q(`insert into circles(code, owner) values ($1, $2)`, [C, uid(1)]);
  for (const n of [1, 2, 3, 4]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'study') on conflict do nothing`, [C, uid(n), T]);

  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', '--auto-select-desktop-capture-source=Entire screen'] });
  const sfu = await sfuOf(br, 5198);
  const env = { CF_SFU_APP_ID: 'app', CF_SFU_APP_TOKEN: 'key', CF_SFU_URL: 'http://localhost:5198' };
  const rpc = async (fn, a) => { const k = Object.keys(a); const r = await L.rpc(fn, a, null).catch((e) => { throw e; }); void k; if (r.status !== 200) throw new Error(r.body.message); return r.body; };
  const site = L.server(0); site.close();
  const srv = http.createServer((q, r) => {
    if (q.url.startsWith('/api/push-tick?call=lesson')) {
      let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
        const res = { status(s) { r.statusCode = s; return res; }, json(j) { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(j)); } };
        lessonApi(q, res, JSON.parse(b), { rpc, ice: async () => [], secret: '', inPrayer: () => false, env }).catch((e) => { console.error('API', e.message); res.status(500).json({}); });
      }); return;
    }
    site.emit('request', q, r);
  }).listen(5197);

  const joined = new Map();
  const relay = (topic, event, payload, from) => { for (const [w, t] of joined) if (t.has(topic) && w !== from) w.send(JSON.stringify({ topic, event: 'broadcast', payload: { event, type: 'broadcast', payload }, ref: null })); };
  await ear.query('listen rt'); ear.on('notification', (m) => { const j = JSON.parse(m.payload); relay(`realtime:${j.topic}`, j.event, j.payload); });
  const store = new Map(), all = [];
  const open = async (n, size, label = NAMES[n]) => {
    const pg = await L.phone(br, label); all.push(pg); pg.setDefaultTimeout(12000);
    for (const [w, x] of [['.nkt-dim', '.nkt-dim'], ['.ai-nudge', '.ai-nudge button']]) await pg.addLocatorHandler(pg.locator(w), () => pg.locator(x).first().dispatchEvent('click'));
    if (size) await pg.setViewportSize(size);
    await pg.context().route(/supabase\.co\/storage\/v1\//, async (rt) => {
      const q = rt.request(), p = new URL(q.url()).pathname.replace('/storage/v1/object/', '');
      if (q.method() === 'OPTIONS') return rt.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      const h = { 'access-control-allow-origin': '*' };
      if (p.startsWith('sign/') && q.method() === 'POST') return rt.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ signedURL: `/object/sign/${p.slice(5)}?token=x` }) });
      if (p.startsWith('sign/')) { const f = store.get(p.slice(5)); return rt.fulfill(f ? { status: 200, headers: h, body: f } : { status: 404, headers: h, body: '' }); }
      if (q.method() === 'POST') { store.set(p, q.postDataBuffer()); await Q(`insert into storage.objects(bucket_id, name) values ('media', $1) on conflict do nothing`, [p.replace('media/', '')]); return rt.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '{}' }); }
      return rt.fulfill({ status: 404, headers: h, body: '' });
    });
    await pg.context().routeWebSocket(/supabase\.co/, (w) => { joined.set(w, new Set()); w.onMessage((s) => { const j = JSON.parse(s); if (j.event === 'phx_join') joined.get(w)?.add(j.topic); if (j.event === 'broadcast') { relay(j.topic, j.payload.event, j.payload.payload, w); return; } w.send(JSON.stringify({ topic: j.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: j.ref })); }); w.onClose(() => joined.delete(w)); });
    await pg.context().addInitScript(([u, tk, name, c, t]) => {
      window.__pcs = []; const P = window.RTCPeerConnection; window.RTCPeerConnection = class extends P { constructor(...a) { super(...a); window.__pcs.push(this); } };
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.profile', JSON.stringify({ nick: 'nick' + u.slice(-1), name })); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: [{ code: c, title: t, kind: 'study' }] }));
    }, [uid(n), `t${n}`, NAMES[n], C, T]);
    await pg.goto(BASE + `/app/?chat=${C}`);
    const j = pg.getByRole('button', { name: 'Присоединиться' }); await Promise.race([j.click({ timeout: 20000 }), pg.locator('.vcall-hb').waitFor({ timeout: 25000 })]).catch(() => {});
    await pg.locator('.vcall-hb').waitFor({ timeout: 25000 });
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const btn = (p, t) => p.locator('.vmeet-bs .vcall-b', { hasText: t });
  /** the sound of how many people really arrives here */
  const hears = (p) => p.evaluate(async () => { const n = async () => { const m = new Map(); for (const c of window.__pcs) if (c.connectionState === 'connected') (await c.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') m.set(r.id + r.ssrc, r.packetsReceived); }); return m; }; const a = await n(); await new Promise((r) => setTimeout(r, 700)); const b = await n(); return [...b].filter(([k, v]) => v > (a.get(k) ?? 0) + 5).length; });
  const until = async (f, m, ms = 12000) => { const e = Date.now() + ms; let v; while (Date.now() < e) { v = await f(); if (v) { ok(true, m); return v; } await wait(250); } throw new Error(`${m} (${v})`); };
  const only = process.env.ONLY;
  const phoneTeacher = async () => { // ONLY=phone: the teacher has only a phone, the class is full
    const [, A] = await Promise.all([open(2), open(1)]); await A.locator('.vcall-hb').click(); await A.getByRole('button', { name: 'Начать урок' }).last().click(); await A.getByRole('button', { name: 'Начать без записи' }).click(); await A.locator('.less.p-in').waitFor({ timeout: 15000 });
    const les = (await Q('select id from st_lessons where code = $1 and ended is null', [C]))[0].id;
    await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) select ('00000000-0000-4000-a000-0000000001' || lpad(i::text, 2, '0'))::uuid, 'many' || i, true, 'x', (array['Ахмад','Юсуф','Мурад','Ильяс','Хамза'])[1 + i % 5] || ' ' || i, 'm', '#2f7f7a', now() from generate_series(10, 59) i on conflict do nothing`);
    await Q(`insert into members(code, uid, title, kind) select $1, uid, $2, 'study' from users where nick like 'many%' on conflict do nothing`, [C, T]);
    await Q(`insert into st_less_seats(lesson, uid, dev, beat, hand) select $1, uid, 'dev-many', now() + interval '5 minutes', case when nick in ('many12','many15','many19') then now() end from users where nick like 'many%'`, [les]);
    await Q('select _lm_less_bump($1, true)', [les]);
    await A.locator('.less-side.mini .less-row').nth(2).waitFor({ timeout: 15000 }); await shot(A, 'less-p1-hands.png');
    await btn(A, 'Показать').click(); await shot(A, 'less-p2-tools.png'); await A.locator('.less-grid button', { hasText: 'Коран' }).click(); await A.locator('.lq-t button').first().waitFor(); await shot(A, 'less-p3-quran.png');
    await btn(A, 'Руки').click(); await wait(300); await shot(A, 'less-p4-people.png'); ok(await A.locator('.less-sh .less-row').count() === 50, '50 students in the list of the teacher'); await A.locator('.dim').click({ position: { x: 5, y: 5 } });
    await btn(A, 'Показать').click(); await A.locator('.less-grid button', { hasText: 'Доска' }).click(); await wait(300); await shot(A, 'less-p5-board.png');
  };
  try {
    if (only === 'phone') { await phoneTeacher(); throw Object.assign(new Error('end'), { end: true }); }
    const [A, B, D] = await Promise.all([open(1, { width: 1360, height: 820 }), open(2), open(3)]);
    ok(await A.locator('.vcall-hb').getAttribute('aria-label') === 'Начать урок' && await B.locator('.vcall-hb').getAttribute('aria-label') !== 'Начать урок', 'the teacher has «Начать урок», a student does not');
    await A.locator('.vcall-hb').click(); await A.locator('.less-f input').fill('Аль-Фатиха и гунна'); await shot(A, 'less-1-start.png');
    await A.getByRole('button', { name: 'Начать урок' }).last().click(); await A.getByText('Записать этот урок?').waitFor(); await shot(A, 'less-2-rec.png');
    await A.getByRole('button', { name: 'Начать с записью' }).click();
    await A.locator('.less.p-in').waitFor({ timeout: 15000 }); await A.locator('.less-rec').waitFor({ timeout: 8000 }); ok(true, 'the lesson is on and is recorded');
    await B.locator('.less-bar button').waitFor({ timeout: 20000 }); await shot(B, 'less-3-bar.png'); await B.locator('.bw-tabs button', { hasText: 'Чат' }).click(); await B.locator('.less-card button').waitFor({ timeout: 9000 }); await shot(B, 'less-3-card.png');
    await B.locator('.less-card button').click(); await D.locator('.less-bar button').click({ timeout: 20000 });
    await Promise.all([B, D].map((p) => p.locator('.less.p-in').waitFor({ timeout: 15000 }))); 
    await until(async () => await hears(B) === 1 && await hears(D) === 1, 'both students hear the teacher and only the teacher');
    ok(await hears(A) === 0, 'the teacher hears nobody: the class is quiet');

    await A.locator('.less-tools button', { hasText: 'Коран' }).click(); await B.locator('.lq-t i').first().waitFor({ timeout: 10000 }); ok(true, 'the page of the Quran is on the phones');
    await A.locator('.lq-t button').nth(5).click(); await B.locator('.lq-t .m-y').waitFor({ timeout: 5000 }); ok(true, 'a word marked by the teacher is yellow for a student');
    await Promise.all([shot(A, 'less-4-teacher.png'), shot(B, 'less-5-student.png')]);

    await btn(B, 'Рука').click(); await A.locator('.less-row .go').click({ timeout: 8000 }); await B.locator('.less-turn').waitFor({ timeout: 8000 }); await shot(B, 'less-6-turn.png');
    ok(await hears(A) === 0, 'given the floor, a student is not heard until he presses the button');
    await B.getByRole('button', { name: 'Включить микрофон' }).click();
    await until(async () => await hears(A) === 1 && await hears(D) === 2, 'now the teacher and the other student hear him');
    await shot(A, 'less-7-floor.png');
    await A.locator('.less-row button', { hasText: 'Выключить' }).first().click();
    await until(async () => await hears(A) === 0 && await B.locator('.less-turn').count() === 0, 'the teacher takes the floor back: silent at once');

    await btn(D, 'Вопрос').click(); await D.locator('.less-sh textarea').fill('Сколько тянуть мадд?'); await D.locator('.less-sh [role=switch]').check(); await shot(D, 'less-8-ask.png'); await D.getByRole('button', { name: 'Отправить', exact: true }).click();
    await A.locator('.less-tabs button', { hasText: 'Вопросы' }).locator('em').waitFor({ timeout: 8000 }); await A.locator('.less-tabs button', { hasText: 'Вопросы' }).click(); await A.locator('.less-q').waitFor(); ok(/Аноним/.test(await A.locator('.less-q').innerText()), 'a question without a name');
    await A.locator('.less-tabs button', { hasText: 'Чат' }).click(); await wait(600); await shot(A, 'less-9-chat.png'); await A.locator('.less-tabs button', { hasText: 'Ученики' }).click();

    await A.locator('.less-tools button', { hasText: 'Опрос' }).click(); await A.locator('.less-sh .less-in').first().fill('Сколько счётов тянем гунну?'); await A.locator('.less-opt input').nth(0).fill('Один'); await A.locator('.less-opt input').nth(1).fill('Два'); await A.locator('.less-opt button').nth(1).click(); await shot(A, 'less-10-quiznew.png'); await A.getByRole('button', { name: 'Спросить класс' }).click();
    await B.locator('.less-quiz button.r', { hasText: 'Два' }).click({ timeout: 8000 }); await D.locator('.less-quiz button.r', { hasText: 'Один' }).click({ timeout: 8000 }); await shot(B, 'less-11-quiz.png');
    await until(async () => /ответили 2 из 2/.test(await A.locator('.less-quiz').innerText()), 'the teacher sees that both answered');
    await A.getByRole('button', { name: 'Показать итог' }).click(); await B.getByText('Ты ответил верно').waitFor({ timeout: 8000 }); await shot(A, 'less-12-result.png'); await A.getByRole('button', { name: 'Убрать опрос' }).click();

    await A.locator('.less-tools button', { hasText: 'Доска' }).click(); const box = await A.locator('.lb-in svg').boundingBox();
    const line = async (p, b, a) => { await p.mouse.move(b.x + a[0][0] * b.width, b.y + a[0][1] * b.height); await p.mouse.down(); for (const [x, y] of a.slice(1)) { await p.mouse.move(b.x + x * b.width, b.y + y * b.height, { steps: 6 }); } await p.mouse.up(); };
    await line(A, box, [[.3, .3], [.5, .6], [.7, .3]]); await until(async () => await B.locator('.lb-in path').count() === 1, 'a line on the board is on the phone');
    await A.locator('.lb-bar button[aria-label="Написать буквами"]').click(); await A.mouse.click(box.x + box.width * .3, box.y + box.height * .8); await A.locator('.lb-in input').fill('غُنَّة = 2 счёта'); await A.keyboard.press('Enter'); await B.locator('.lb-in text').waitFor({ timeout: 6000 });
    await btn(D, 'Рука').click(); await A.locator('.less-row .go').click({ timeout: 8000 }); await A.getByRole('button', { name: 'Дать доску' }).click({ timeout: 8000 }); await D.locator('.lb.can svg').first().waitFor({ timeout: 8000 });
    await line(D, await D.locator('.lb-in svg').boundingBox(), [[.3, .5], [.6, .5]]); await until(async () => await B.locator('.lb-in path').count() === 2, 'a student draws, everybody sees');
    await Promise.all([shot(A, 'less-13-board.png'), shot(D, 'less-14-draw.png')]);

    if (!only) {
      await A.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 400; const x = c.getContext('2d'); setInterval(() => { x.fillStyle = '#27a'; x.fillRect(0, 0, 640, 400); x.fillStyle = '#fff'; x.font = '60px sans-serif'; x.fillText('Слайд ' + (Date.now() % 1000), 60, 200); }, 100); navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10); });
      await A.locator('.less-tools button', { hasText: 'Экран' }).click();
      await B.waitForFunction(() => { const v = document.querySelector('.less video'); return v && v.videoWidth > 0 && v.currentTime > 0; }, null, { timeout: 15000 }); ok(true, 'the screen of the teacher is on the phone'); await wait(2500);
      await Promise.all([shot(A, 'less-15-screen.png'), shot(B, 'less-16-screen.png')]);
      await A.locator('.less-tools button', { hasText: 'Экран' }).click(); await B.locator('.less video').waitFor({ state: 'detached', timeout: 8000 });
      // the road breaks: everybody comes back by himself
      await sfu.kill(); await until(async () => await hears(B) >= 1 && await hears(D) >= 1, 'the server of voices died: in a while everybody hears again without a tap', 45000);
    }
    await btn(A, 'Закончить').click(); await shot(A, 'less-17-end.png'); await A.getByRole('button', { name: 'Закончить урок' }).click();
    await B.getByText('Урок закончен').first().waitFor({ timeout: 10000 }); await shot(B, 'less-18-over.png'); ok(true, 'the lesson is over for everybody');
    await A.getByText(/Кто был: 0 из 3|Кто был: 2 из 3/).waitFor({ timeout: 10000 });
    await A.getByText('Посмотреть самому').waitFor({ timeout: 25000 }); await shot(A, 'less-19-after.png');
    await A.getByText('Дать домашку').click(); await A.locator('.less-form input').fill('Прочитать Аль-Фатиху голосом'); await A.getByRole('button', { name: 'Дать задание' }).click(); await A.getByText('Домашка отправлена').waitFor({ timeout: 8000 }); ok((await Q('select 1 from st_tasks where code = $1', [C])).length > 0, 'homework');
    await A.getByText('Сохранить конспект').click(); ok(/غُنَّة/.test(await A.locator('.less-form textarea').inputValue()), 'the notes begin with the words of the board'); await A.getByRole('button', { name: 'Сохранить', exact: true }).click(); await A.getByText('Конспект сохранён').waitFor({ timeout: 8000 });
    await A.getByRole('button', { name: 'Положить запись в круг' }).click(); await A.getByText(/Запись в круге/).waitFor({ timeout: 10000 }); await A.getByRole('button', { name: 'Готово' }).click(); ok(true, 'the recording is in the circle');
    for (const p of [B, D]) await p.getByRole('button', { name: 'В круг', exact: true }).click();
    const E = await open(4); await E.locator('.bw-tabs button', { hasText: 'Чат' }).click(); await E.locator('.less-card.rec').waitFor({ timeout: 15000 }); await until(async () => /Ты пропустил урок/.test(await E.locator('.less-card.rec').innerText()), 'who was absent has «Ты пропустил урок»'); await shot(E, 'less-20-missed.png');
    await E.locator('.less-card.rec button').click(); await E.locator('.less-ctl .go').waitFor({ timeout: 15000 }); await wait(1500); await E.locator('.less-ctl .go').click();
    await until(async () => await E.evaluate(() => document.querySelector('.less-play audio').currentTime > 1.5), 'the recording plays'); 
    await E.locator('.less-ch', { hasText: 'Коран' }).first().click(); await E.locator('.less-play .lq-t i').first().waitFor({ timeout: 8000 }); await shot(E, 'less-21-play.png');
    if (!only) { await E.locator('.less-ch', { hasText: 'Экран' }).first().click(); await E.waitForFunction(() => { const v = document.querySelector('.less-play video'); return v && !v.hidden && v.videoWidth > 0; }, null, { timeout: 8000 }); ok(true, 'and the screen in it'); await shot(E, 'less-22-playscr.png'); }
    await E.getByText(/^Скачать · /).click(); await E.getByText('Скачано, откроется').waitFor({ timeout: 15000 });
    await E.locator('.less-play header button').click(); await E.context().setOffline(true); const n = store.size; store.clear(); await E.locator('.less-card.rec button').click(); await E.locator('.less-ctl .go').waitFor({ timeout: 15000 }); await wait(800); await E.locator('.less-ctl .go').click();
    await until(async () => await E.evaluate(() => document.querySelector('.less-play audio').currentTime > 1), `downloaded, it plays without the internet (${n} parts)`);
  } catch (e) {
    if (!e.end) { console.error('✗', e.message); process.exitCode = 1; for (const p of all) await shot(p, `less-fail-${p.label}.png`).catch(() => {}); }
  }
  if (L.errors.length) console.log('errors:', [...new Set(L.errors)].slice(0, 20).join('\n'));
  await br.close(); process.exit();
})();
