// «Круг» without waiting (24.12.2026): another chat opens in the same page, what this phone saw last is on the screen before
// the server answers (src/snap.ts), nothing is marked as read too early, nothing leaks into another circle, «Лента» draws 10 cards at a time.
// Run: local Postgres lmtest as for tests/e2e-call-history.cjs; npm run build; LM_DIST=dist node tests/e2e-circle-fast.cjs
const L = require('./e2e-lib.cjs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5199';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Рустам' };
const A = 'fasta1', B = 'fastb2', C = 'fastc3';
const TT = { [A]: 'Братья · Фаджр', [B]: 'Братья · Работа', [C]: 'Братья · Спорт' };
const say = async (code, n, body) => (await Q('insert into chat_msgs(code, uid, body) values ($1, $2, $3) returning id', [code, uid(n), body]))[0].id;
const seen = async (code) => Number((await Q('select * from chat_seen where code = $1 and uid = $2', [code, uid(1)]))[0]?.last_id ?? 0);

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of Object.keys(NAMES)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#8a5a2b', now() - interval '9 days')`, [uid(n), NAMES[n], n]);
  for (const c of [A, B, C]) {
    await Q('insert into circles(code, owner) values ($1, $2)', [c, uid(2)]);
    for (const n of [1, 2, 3]) await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'brothers', now() - interval '9 days')`, [c, uid(n), TT[c]]);
    for (let i = 1; i <= 8; i++) await say(c, 2 + (i % 2), `${c} сообщение ${i}`);
  }
  // everybody has joined: a summary of the day in every circle
  for (const c of [A, B, C]) for (const n of [1, 2, 3]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(n), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString(), mark: c }]);
  await Q('truncate circle_posts cascade');
  for (let i = 1; i <= 34; i++) await Q(`insert into circle_posts(code, body, at) values (null, $1, now() - $2::int * interval '1 hour')`, [`Пост номер ${i}`, i]).catch((e) => { throw new Error('posts: ' + e.message); });

  const srv = L.server(5199);
  const br = await L.chromium.launch();
  const pg = await L.phone(br, 'A');
  await pg.context().routeWebSocket(/supabase\.co/, () => {});
  // a slow or silent server
  let delay = 0, dead = false;
  await pg.context().route(/rest\/v1\/rpc\//, async (rt) => { if (dead) return rt.abort(); if (delay) await wait(delay); return rt.fallback(); });
  await pg.context().addInitScript(([u, name, cs]) => {
    window.__born = Date.now();
    if (localStorage.getItem('lm.cloud')) return;
    localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.onb', 'done');
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name, circle: cs[0][0], circles: cs.map(([code, title]) => ({ code, title, kind: 'brothers' })) }));
  }, [uid(1), NAMES[1], Object.entries(TT)]);
  // the app opened again: the phone keeps localStorage and the copies, not the session
  const go = async () => { await pg.evaluate(() => sessionStorage.clear()).catch(() => {}); await pg.goto(BASE + '/app/'); await pg.locator('nav.nav button', { hasText: 'Круг' }).first().click(); await pg.locator('.cf-seg').waitFor({ timeout: 20000 }); };
  const row = (c) => pg.locator('.wa-row', { hasText: TT[c].split(' · ')[1] });
  const msg = (t) => pg.locator('.cc-list', { hasText: t });
  const chats = () => pg.locator('.cf-seg button', { hasText: 'Чаты' }).click();
  try {
    // ---------- «Лента» ----------
    await go();
    await pg.locator('.ps-card').first().waitFor({ timeout: 15000 });
    { const n = await pg.locator('.ps-card').count(); ok(n >= 10 && n < 34, `feed: not all the cards at once (${n})`); }
    ok(!L.log.some((x) => /lm_chat_list/.test(x) && !/400/.test(x)) || L.log.filter((x) => /lm_chat_list/.test(x)).length <= 3, 'feed: the chats of the list are not loaded');
    for (let i = 0; i < 6; i++) { await pg.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(250); }
    ok(await pg.locator('.ps-card').count() >= 34, 'feed: the rest comes while scrolling');

    // ---------- chats in the same page ----------
    await chats();
    await row(B).locator('text=сообщение 8').waitFor({ timeout: 10000 });
    ok(true, 'list: last message of each chat');
    const born = await pg.evaluate(() => window.__born);
    await row(B).click(); await msg(`${B} сообщение 8`).waitFor({ timeout: 10000 });
    ok(await pg.evaluate(() => window.__born) === born, 'another chat: the page was not reloaded');
    ok(await pg.locator('.cc-list', { hasText: `${A} сообщение` }).count() === 0, 'another chat: only its own messages');
    await wait(1200);
    ok(await seen(B) > 0, 'read marks reach the server');
    await pg.locator('textarea').last().fill('ответ из Б'); await pg.locator('.cc-send').last().click();
    await wait(800);
    const mine = await Q(`select code from chat_msgs where body = 'ответ из Б'`);
    ok(mine.length === 1 && mine[0].code === B, 'my message goes to the chat on the screen');
    await pg.goBack(); await pg.locator('.cf-seg').waitFor({ timeout: 5000 });
    ok(await pg.evaluate(() => window.__born) === born, 'the phone\'s «Back» returns to the list');
    await row(C).click(); await msg(`${C} сообщение 8`).waitFor({ timeout: 10000 }); await wait(2500);
    await pg.goBack(); await pg.locator('.cf-seg').waitFor({ timeout: 5000 });
    await row(A).click(); await msg(`${A} сообщение 8`).waitFor({ timeout: 10000 }); await wait(2500);
    await pg.goBack(); await wait(400);

    // ---------- while the phone was away ----------
    await wait(1700); // the copies are written
    const gone = (await Q(`select id from chat_msgs where code = $1 and body = $2`, [B, `${B} сообщение 8`]))[0].id;
    await Q(`update chat_msgs set deleted = true, body = '' where id = $1`, [gone]);
    const was = await seen(B);
    const news = await say(B, 3, 'новое пока тебя не было');
    delay = 2500;
    await go(); const t0 = Date.now();
    await pg.locator('.ps-card').first().waitFor({ timeout: 10000 });
    ok(Date.now() - t0 < 1500, `restart, slow server: the feed is there at once (${Date.now() - t0} ms)`);
    await chats(); await row(B).locator('text=ответ из Б').waitFor({ timeout: 1500 }).then(() => ok(true, 'restart, slow server: the list of chats too'), () => ok(false, 'restart, slow server: the list of chats too'));
    const t1 = Date.now(); await row(B).click(); await msg(`${B} сообщение 7`).waitFor({ timeout: 10000 });
    ok(Date.now() - t1 < 1500, `slow server: the chat opens from the copy (${Date.now() - t1} ms)`);
    ok(await seen(B) === was, 'the copy marks nothing as read');
    await msg('новое пока тебя не было').waitFor({ timeout: 15000 });
    ok(await pg.locator('.cc-list', { hasText: `${B} сообщение 8` }).count() === 0, 'a message deleted meanwhile is gone');
    ok(/нов|непроч/i.test(await pg.locator('.cc-new').first().textContent().catch(() => '')), 'the line «new messages» stands');
    delay = 0; await wait(3500);
    ok(await seen(B) >= Number(news), 'then it is read');

    // ---------- the day's summary goes only where it belongs ----------
    const docs = await Q(`select code, key::text k, data->>'mark' m from docs where coll = 'circle'`);
    ok(docs.length === 9 && docs.filter((d) => d.k !== uid(1)).every((d) => d.m === d.code), 'other people\'s summaries are untouched');

    // ---------- no connection ----------
    await pg.goBack(); await wait(1800); dead = true;
    await go(); await chats(); await row(C).click();
    await msg(`${C} сообщение 8`).waitFor({ timeout: 5000 }).then(() => ok(true, 'no connection: the chat can still be read'), () => ok(false, 'no connection: the chat can still be read'));
    dead = false;

    // ---------- removed from the circle ----------
    await go(); await chats(); await wait(1000);
    ok((await Q('select lm_kick($1, $2, $3, $4) r', [uid(2), 't2', C, uid(1)]))[0].r === 'ok', 'the owner removes me');
    await row(C).click(); await wait(11000); // the circle is asked about every 8 s
    const kept = await pg.evaluate(() => new Promise((res) => { const r = indexedDB.open('lm-snap', 1); r.onsuccess = () => { const q = r.result.transaction('snap').objectStore('snap').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }));
    ok(!kept.some((k) => k.includes(C)), `removed: the copies of that circle are forgotten (${kept.filter((k) => k.includes(C)).join() || 'none'})`);
    ok(!await pg.locator('.cc-list', { hasText: `${C} сообщение` }).count(), 'removed: its messages are off the screen');
    ok(await pg.locator('.kicked').count() === 1, 'removed: it says so');

    ok(kept.some((k) => k.includes(B)), 'the other chats are kept');

    // ---------- signing out ----------
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const au = L.uidOf('fast@test.dev');
    await pg.evaluate(([t, id]) => { localStorage.setItem('lm.claimed2', id); localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r.fast@test.dev', expires_at: Date.now() + 36e5, user: { id, email: 'fast@test.dev' } })); },
      [`h.${b64({ sub: au, email: 'fast@test.dev', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.s`, au]);
    await pg.goto(BASE + '/app/?tab=profile');
    await pg.locator('.pf-gear').click({ timeout: 15000 });
    await pg.locator('button', { hasText: 'Аккаунт' }).first().click();
    await pg.locator('.acct button', { hasText: 'Выйти' }).click({ timeout: 8000 }); await wait(3000);
    const left = await pg.evaluate(() => new Promise((res) => { const r = indexedDB.open('lm-snap', 1); r.onsuccess = () => { const q = r.result.transaction('snap').objectStore('snap').count(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; }));
    ok(left === 0, `signing out erases every copy (${left})`);
    const pageErr = L.errors.filter((e) => /PAGEERR/.test(e));
    ok(!pageErr.length, `no script errors ${pageErr.slice(0, 3).join(' | ')}`);
  } catch (e) { bad++; console.log('✗ FAIL', e.message.slice(0, 400)); await pg.screenshot({ path: '/tmp/fast-fail.png' }).catch(() => {}); }
  console.log(bad ? `FAILED ${bad}` : 'ALL OK');
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
