// «Город света» in «Сервисы» (29.12.2026): the wide picture, the page of the game, «Играют», «Поделиться» into a circle and outside.
// Run: like e2e-svc-share-inside.cjs (local Postgres with supabase/*.sql, npm run build): LM_DIST=$PWD/dist node tests/e2e-game-share.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (s, a) => (await su.query(s, a)).rows;
const PORT = 5261, BASE = `http://localhost:${PORT}`, OUT = process.env.LM_SHOTS || __dirname + '/shots/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const n of [1, 2]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, created) values ($1, $2, true, 'x', $2, 'm', now() - interval '9 days')`, [uid(n), 'nick' + n]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  await Q(`insert into circles(code, owner) values ('famfam01', $1)`, [uid(1)]);
  for (const n of [1, 2]) await Q(`insert into members(code, uid, title, kind, joined) values ('famfam01', $1, 'Семья', 'friends', now() - interval '9 days')`, [uid(n)]);
  for (const n of [1, 2]) await Q(`insert into docs(code, coll, key, data) values ('famfam01', 'circle', $1, $2)`, [uid(n), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);
  const srv = L.server(PORT), br = await L.chromium.launch();
  const person = async (n, o = {}) => {
    const p = await L.phone(br, 'p' + n); p.setDefaultTimeout(15000);
    await p.addInitScript(([u, n, o]) => {
      window.__open = []; window.open = (h) => { window.__open.push(h); return null; };
      if (localStorage.getItem('lm.onb')) return;
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't' + n, name: 'Рустам', circle: 'famfam01', circles: [{ code: 'famfam01', title: 'Семья', kind: 'friends' }] }));
      localStorage.setItem('qadam.v1', JSON.stringify({ v: 1, joinedAt: '2026-11-01', habits: [], logs: {}, prayers: {}, settings: { name: 'Рустам', me: 'm', city: 'Амстердам', lat: 52.37, lon: 4.9, onboarded: true, lang: o.lang || 'ru', theme: o.theme } }));
      if (o.people) localStorage.setItem('lm.svc.people', JSON.stringify({ at: Date.now(), uid: u, m: { top: [], hot: [], people: { games: o.people }, circle: {} } }));
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.rw.met', '1'); localStorage.setItem('lm.onb', 'done');
    }, [uid(n), n, o]);
    await p.goto(BASE + (o.url || '/app/?tab=services')); await p.addStyleTag({ content: '.ai-nudge{display:none!important}' }); return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}gs-${n}.png` }); };
  const A = await person(1);
  await A.locator('.gsh-ban:has(img[src*="/games."])').scrollIntoViewIfNeeded(); await shot(A, '1-shelf');
  ok(/Новое[\s\S]*Город света[\s\S]*Играть/.test(await A.locator('.gsh-ban:has(img[src*="/games."])').innerText()) && await wide(A) <= 0, 'the picture on the shelf');
  await A.locator('.gsh-ban:has(img[src*="/games."])').click({ position: { x: 150, y: 60 } }); await A.locator('.gsh-cover').waitFor(); await shot(A, '2-page');
  ok(/Новое/.test(await A.locator('[data-f=n]').innerText()) && await A.locator('.gsh-shots img').count() === 6 && await wide(A) <= 0, 'the page: no number yet, «Новое»');
  await A.locator('.gsh-cta .svs-b3').click(); await A.locator('.shi-row').waitFor(); await A.waitForFunction(() => document.querySelector('.hs-pc-pic')?.naturalWidth === 1200); await shot(A, '3-share');
  const sh = await A.locator('.hs-sheet').evaluate((e) => ({ over: e.scrollHeight - e.clientHeight, y: getComputedStyle(e).overflowY, top: e.getBoundingClientRect().top })); ok(sh.top >= 0 && (sh.over <= 1 || /auto|scroll/.test(sh.y)), 'the sheet fits or scrolls ' + JSON.stringify(sh));
  await A.locator('.hs-apps button').first().click(); const wa = decodeURIComponent((await A.evaluate(() => window.__open))[0]); ok(/^https:\/\/wa\.me\/\?text=Ас-саляму алейкум! .* http:\/\/localhost:5261\/games\?r=s/.test(wa), 'WhatsApp gets the page /games: ' + wa.slice(-40));
  await A.locator('.shi-p').filter({ hasText: 'Семья' }).click(); await A.locator('.shi-go').click(); await A.locator('.hs-sheet').waitFor({ state: 'detached' });
  const [m] = await Q(`select body, ref from chat_msgs where code = 'famfam01' and kind = 'text' order by id desc limit 1`); ok(/\/games$/.test(m.body) && m.ref.t === 'svc' && /Город света/.test(m.ref.h), 'the card went into the circle: ' + m.body);
  const B = await person(2, { url: '/app/?chat=famfam01' }); await B.locator('.cc-svc > img').waitFor({ timeout: 20000 }); await shot(B, '4-chat'); ok(/Открыть игру/.test(await B.locator('.cc-svc').innerText()), 'the card in the chat with the picture and «Открыть игру»');
  await B.locator('.cc-svc').click(); await B.waitForURL(/\/games\/app$/); ok(true, 'it leads to /games/app (vercel.json: the game in the app)');
  const G = await person(1, { url: '/app/?go=games' }); await G.locator('.kgm-share').waitFor(); await shot(G, '5-game-page'); await G.locator('.kgm-share').click(); await G.locator('.hs-pc-pic').waitFor(); ok(true, '«Поделиться» on the screen of the game too');
  const E = await person(1, { lang: 'en', theme: 'light', people: 1240 }); await E.locator('.gsh-ban:has(img[src*="/games."])').scrollIntoViewIfNeeded(); await shot(E, '6-en-shelf'); await E.locator('.gsh-ban:has(img[src*="/games."])').click({ position: { x: 150, y: 60 } }); await E.locator('.gsh-cover').waitFor(); await shot(E, '7-en-page');
  ok(!/[а-я]/i.test(await E.locator('.gsh-head, .gsh-cta, .sp-facts').allInnerTexts().then((x) => x.join())) && /1,200\+/.test(await E.locator('[data-f=n]').innerText()), 'English, and the number from 50 people on');
  await E.setViewportSize({ width: 340, height: 720 }); await shot(E, '8-340'); ok(await wide(E) <= 0, 'a narrow phone'); await E.locator('.gsh-cta .svs-b3').click(); await E.locator('.hs-pc-pic').waitFor(); await shot(E, '9-340-share');
  await br.close(); srv.close(); if (L.errors.length) console.log(L.errors.slice(0, 5));
  console.log(bad ? 'FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
