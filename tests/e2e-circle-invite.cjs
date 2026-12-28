// «Создать круг и позвать» (27.12.2026): three phones, the whole way from «Новый круг» to «Поздоровайся первым».
// Run: local Postgres lmtest with supabase/*.sql incl. circle-invite.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-circle-invite.cjs
// LM_NOSQL=1: the same app on a database without circle-invite.sql (names a second database in LM_DB).
const fs = require('fs'), path = require('path');
const L = require('./e2e-lib.cjs');
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT || 5231), BASE = `http://localhost:${PORT}`;
const old = Boolean(process.env.LM_NOSQL);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) bad++; };
const KEY = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];
const shot = (pg, n) => pg.screenshot({ path: `${OUT}ci-${old ? 'old-' : ''}${n}.png` });
const see = (pg, sel, t = 8000) => pg.locator(sel).first().waitFor({ state: 'visible', timeout: t }).then(() => true, () => false);
const tab = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).first().click(); await wait(500); };
const top = async (pg, sel) => { const b = await pg.locator(sel).first().boundingBox(); return b ? Math.round(b.y + b.height) : 9999; };

async function start(br, label, o, url = '/app/') {
  const pg = await L.phone(br, label);
  await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
  await pg.addInitScript((x) => {
    if (localStorage.getItem('t.seed')) return;
    localStorage.setItem('t.seed', '1');
    const d = new Date().toISOString().slice(0, 10), at = Date.now() - 9 * 864e5;
    localStorage.setItem('lm.ask', JSON.stringify({ first: at })); localStorage.setItem('lm.ai.hint', '1');
    localStorage.setItem('lm.ai.tipd', JSON.stringify({ d, n: 3 })); localStorage.setItem('lm.nk.circle', '1');
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.rw.met', '1');
    if (x.uid) localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: `t${x.name}`, name: x.name, circles: [] }));
  }, { ...o, key: KEY });
  await pg.goto(`${BASE}/app/`); await pg.locator('nav.nav').waitFor();
  await pg.evaluate((x) => {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
    s.settings = { ...(s.settings || {}), name: x.name, me: x.me, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me' };
    localStorage.setItem('qadam.v1', JSON.stringify(s));
  }, o);
  await pg.goto(BASE + url); await pg.locator('nav.nav').waitFor(); await wait(1200);
  return pg;
}

(async () => {
  await L.db.connect();
  await L.db.query('delete from users'); await L.db.query('delete from circles');
  const mk = async (n, k, g) => (await L.q(`insert into users(name, token_hash, nick, gender, findable) values ($1, encode(extensions.digest('t' || $1, 'sha256'), 'hex'), $2, $3, true) returning uid`, [n, k, g]))[0].uid;
  const ti = await mk('Тимур', 'timur_nl', 'm'), om = await mk('Омар', 'omar_nl', 'm'), iu = await mk('Юнус', 'yunus', 'm');
  await L.q(`insert into push_subs(endpoint, p256dh, auth, uid, prefs) values ('ep-om', 'p', 'a', $1, '{}') on conflict (endpoint) do update set uid = excluded.uid`, [om]);
  await L.q(`insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'`);
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const A = await start(br, 'A', { name: 'Тимур', me: 'm', uid: ti });
    // ---------- 1. one screen ----------
    await tab(A, 'Круг'); await A.locator('[role=tab]', { hasText: 'Чаты' }).click(); await A.locator('.cf-start .pri-btn').click();
    ok(await see(A, '.cinv .cl-kinds'), 'the form of a new circle');
    ok(await A.locator('.cl-kinds button').count() === 4 && await A.locator('.cl-kinds button', { hasText: 'Братья' }).getAttribute('aria-pressed') === 'true', 'four kinds, «Братья» chosen for a brother');
    ok(await top(A, '.cinv-foot .pri-btn') <= 844 - 84, 'the button is on the screen without scrolling');
    ok((await A.locator('.cinv-me').innerText()).includes('Тимур'), 'the name is already there');
    await shot(A, '1-new');
    await A.locator('.cinv-more').click();
    ok(await A.locator('.cl-kinds button').count() === 9 && await A.locator('.cl-kinds button', { hasText: 'Сёстры' }).count() === 0, 'the rest under «Ещё», no «Сёстры» for a brother');
    await shot(A, '1b-more');
    await A.locator('.cl-name input').fill('с работы'); await A.locator('.cinv-foot .pri-btn').click();
    // ---------- 2. created ----------
    ok(await see(A, '.cinv-made h1'), '«Круг создан»'); await wait(700); await shot(A, '2-made');
    ok((await A.locator('.cinv-made').innerText()).includes('Братья · с работы'), 'with the name of the circle');
    const code = (await L.q('select code from circles where owner = $1', [ti]))[0].code;
    const link = decodeURIComponent(await A.locator('.cinv-made .sh-btn.tg').getAttribute('href'));
    ok(/by=Тимур|by=%D0%A2/.test(link), 'the link says who invites');
    // ---------- 3. one tap ----------
    await A.locator('.cinv-find').click(); await A.locator('.nk-search input').fill('omar');
    ok(await see(A, '.cinv-row .pri-btn'), 'Омар is found'); await A.locator('.cinv-row .pri-btn').click();
    ok(await see(A, '.cinv-row em.sent'), 'one tap: «Отправлено» in the row');
    await A.locator('.nk-search input').fill('yunus'); await wait(700); await A.locator('.cinv-row', { hasText: 'Юнус' }).locator('.pri-btn').click(); await wait(500); await shot(A, '3-invite');
    ok((await A.locator('.cinv-foot').innerText()).includes('2'), '«Готово · приглашений: 2»');
    if (!old) {
      const push = (await L.q(`select lm_invite_push('S') r`))[0].r;
      ok(push.length === 1 && push[0].who === 'Тимур' && push[0].title === 'Братья · с работы', 'a notification for Омар');
      await L.q(`select lm_invite_push_mark('S', $1)`, [push[0].id]);
      ok((await L.q(`select lm_invite_push('S') r`))[0].r.length === 0, 'and only once');
      ok((await L.q(`select lm_invite_push('no') r`))[0].r === null, 'not without the secret');
    }
    await A.locator('.nk-search input').fill('omar'); await wait(700);
    ok(await A.locator('.cinv-row em.sent').count() === 1, 'found again: still «Отправлено»');
    await A.locator('.cinv-foot .pri-btn').click(); await wait(800); await shot(A, '4-wait');
    if (!old) {
      ok(await A.locator('.cinv-who .cinv-row').count() === 2, 'the circle shows the two who are awaited');
      ok(await A.locator('.cinv-who .cinv-row .pri-btn').count() === 0, 'no «Напомнить» on the first day');
      await L.q(`update invites set created = now() - interval '26 hours', pushed = now() - interval '26 hours'`);
      await A.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(700);
      ok(await A.locator('.cinv-who .cinv-row .pri-btn').count() === 2, '«Напомнить» a day later'); await shot(A, '4b-remind');
      await A.locator('.cinv-who .cinv-row', { hasText: 'Омар' }).locator('.pri-btn').click(); await wait(900);
      ok(await A.locator('.cinv-who .cinv-row', { hasText: 'Омар' }).locator('em.wait').count() === 1, 'reminded once');
      ok((await L.q(`select lm_invite_push('S') r`))[0].r[0]?.again === true, 'and it rings again');
    }
    await tab(A, 'Сегодня'); // the open circle would read the news at once
    // ---------- 6. the invitation is on top ----------
    const B = await start(br, 'B', { name: 'Омар', me: 'm', uid: om });
    const ban = B.locator('.circle-line.support', { hasText: 'зовёт тебя в круг' }).first();
    ok(await ban.isVisible(), 'the line on «Сегодня» is visible'); await ban.click();
    ok(await see(B, '.cf-feed .nk-req'), 'it opens the invitation in «Лента»'); await shot(B, '6-invite');
    ok((await B.locator('[role=tab]', { hasText: 'Чаты' }).innerText()).includes('1'), 'a number on «Чаты»');
    const av = await B.locator('.nk-req .nk-ava').boundingBox(); ok(Math.abs(av.width - av.height) < 1, 'the face is round');
    await B.locator('.nk-req .pri-btn').click(); await wait(2500);
    ok(await B.locator('.nk-req').count() === 0, 'gone right after «Вступить»'); await shot(B, '6b-joined');
    // Юнус refuses: the inviter is not told
    const D = await start(br, 'D', { name: 'Юнус', me: 'm', uid: iu }, '/app/?go=invites');
    ok(await see(D, '.nk-req'), 'the notification opens the invitation'); await D.locator('.nk-no').click(); await wait(700);
    ok(await D.locator('.nk-req').count() === 0, 'gone after «Не сейчас»');
    // ---------- 7. by the link ----------
    const C = await start(br, 'C', { name: 'Дауд', me: 'm' }, `/app/?c=${code}&n=${encodeURIComponent('Братья · с работы')}&k=brothers&by=${encodeURIComponent('Тимур')}`);
    if (!(await see(C, '.cinv-link', 1500))) await tab(C, 'Круг');
    ok((await C.locator('.cinv-link h1').innerText()) === 'Тимур зовёт тебя', 'who invites');
    ok(await C.locator('.cinv-link input').first().inputValue() === 'Дауд', 'the name is filled in');
    if (!old) ok((await C.locator('.cl-inv').innerText()).includes('2 человека'), 'how many are inside');
    ok(await top(C, '.cinv-foot .pri-btn') <= 844 - 84, 'the button is on the screen'); await shot(C, '7-link');
    await C.locator('.cinv-foot .pri-btn').click(); ok(await see(C, '.cc-compose'), 'inside the circle');
    ok(await see(C, '.nkt-sheet', 9000), 'the nick is offered after joining'); await shot(C, '7b-nick');
    // ---------- 8. the inviter learns ----------
    await A.reload(); await A.locator('nav.nav').waitFor(); await wait(1500); await tab(A, 'Круг'); await A.locator('[role=tab]', { hasText: 'Чаты' }).click(); await wait(1200); await shot(A, '8-list');
    if (!old) ok(await A.locator('.wa-row em').count() > 0 && /вступил по ссылке|теперь в круге/.test(await A.locator('.wa-row').first().innerText()), 'a number and «вступил» in the list');
    await A.locator('.wa-row').first().click(); await see(A, '.cc-compose'); await wait(1200); await shot(A, '8-chat');
    if (!old) {
      const wall = await A.locator('.cc-list').innerText();
      ok(/Ты создал круг/.test(wall) && /Омар принял приглашение/.test(wall) && /Дауд (вступил по ссылке|теперь в круге, по ссылке)/.test(wall), 'the lines in the chat');
      await A.locator('.cc-greet .pri-btn').click(); await wait(900);
      ok(await A.locator('.cc-greet').count() === 0 && /добро пожаловать/.test(await A.locator('.cc-list').innerText()), 'the greeting is sent with one tap');
      await A.locator('.wa-hbtn', { hasText: '⋮' }).click(); await wait(900); await shot(A, '9-panel');
      ok(await A.locator('.cinv-who .cinv-row', { hasText: 'Юнус' }).locator('em.wait, .pri-btn').count() === 1, 'a refusal looks like waiting');
      await A.locator('.cinv-who .cinv-row .link-btn').click(); await wait(900);
      ok(await A.locator('.cinv-who .cinv-row').count() === 0, 'cancelled');
      // a chat of two gets no «вступил»
      const dm = (await L.q(`select _lm_dm_make($1, $2, '') c`, [ti, om]).catch(() => []))[0]?.c;
      if (dm) ok((await L.q('select count(*)::int n from chat_msgs where code = $1', [dm]))[0].n === 0, 'no lines in a chat of two');
    }
    const errs = L.errors.filter((e) => !/WebSocket|open-meteo|ERR_|Failed to load|net::/.test(e) && !(old && /no function/.test(e)));
    ok(!errs.length, `no errors ${errs.slice(0, 3).join(' | ')}`);
  } catch (e) { console.log('FAIL', e.message.slice(0, 500)); bad++; }
  await br.close(); srv.close(); await L.db.end();
  console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
