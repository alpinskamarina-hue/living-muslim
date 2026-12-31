// Call history (24.12.2026): the server shows each person only what is theirs; «Звонки» lists, groups, opens, hides and
// clears; the chat and the list of chats say who called (supabase/call-history.sql).
// Run: the setup of tests/e2e-circle-calls.cjs plus call-history.sql; npm run build; LM_DIST=dist node tests/e2e-call-history.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5197';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Абдуллах', 3: 'Рустам', 4: 'Юсуф', 5: 'Муса', 6: 'Умар', 8: 'Чужой' };
const C = 'ring01', T = 'Братья · Фаджр';
const rpc = async (fn, n, ...a) => (await Q(`select ${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;
const list = (n, missed = false, before = null, peer = null) => rpc('lm_calls_list', n, missed, before, peer && uid(peer));
const fresh = (n) => rpc('lm_calls_new', n);
/** A call that is over: `ago` minutes back, with its line in the chat, like _lm_call_finish leaves it. */
const call = async (a, b, ago, k, sec = 0, rang = 20) => {
  const code = `dm${Math.min(a, b)}${Math.max(a, b)}xxxx`;
  const ans = k === 'done';
  const m = (await Q(`insert into chat_msgs(code, uid, kind, body, ref, created) values ($1, $2, 'event', '📞', jsonb_build_object('t', 'call', 'k', $3::text, 's', $4::int), now() - $5::int * interval '1 minute') returning id`, [code, uid(a), k, sec, ago]))[0].id;
  return (await Q(`insert into dm_calls(code, a, b, status, result, created, answered, ended, msg) select $1, $2, $3, 'end', $4, c, case when $5 then c + interval '5 seconds' end, c + case when $5 then 5 + $6::int else $7::int end * interval '1 second', $8
    from (select now() - $9::int * interval '1 minute' c) x returning id`, [code, uid(a), uid(b), k, ans, sec, rang, m, ago]))[0].id;
};

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of Object.keys(NAMES)) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', $4, now() - interval '9 days')`, [uid(n), NAMES[n], n, ['#8a5a2b', '#2f7f7a', '#5a5a9a', '#a3523c', '#4a7a3a', '#7a4a6a', '', '#666666'][n - 1]]);
  await Q(`insert into circles(code, owner) values ($1, $2)`, [C, uid(1)]);
  for (const n of [1, 2, 3, 4]) await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'brothers', now() - interval '9 days')`, [C, uid(n), T]);
  await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'brothers')`, [C, uid(6), T]);
  for (const [a, b] of [[1, 2], [1, 3], [1, 4], [1, 5]]) {
    const code = `dm${a}${b}xxxx`;
    await Q(`insert into circles(code, owner) values ($1, $2)`, [code, uid(a)]);
    await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:x')`, [code, uid(a), uid(b)]);
    for (const n of [a, b]) { await Q(`insert into members(code, uid, title, kind) values ($1, $2, 'x', 'friends')`, [code, uid(n)]); await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, 'салям', now() - interval '3 days')`, [code, uid(n)]); }
  }

  // ---------- nothing yet ----------
  ok((await list(1)).items.length === 0 && await fresh(1) === 0, 'no calls: an empty list');
  const srv = L.server(5197);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const start = async (n, { w = 390, h = 844, dark = false, tab = 'calls', en = false } = {}) => {
    if (en) process.env.LM_LOCALE = 'en-US';
    const p0 = L.phone(br, NAMES[n]); delete process.env.LM_LOCALE; const pg = await p0;
    await pg.setViewportSize({ width: w, height: h });
    await pg.context().routeWebSocket(/supabase\.co/, () => {});
    await pg.context().addInitScript(([u, tk, name, c, t, dk, tb]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.onb', 'skip'); localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: c, circles: [{ code: c, title: t, kind: 'brothers' }] }));
      if (dk) localStorage.setItem('lm.theme', 'dark');
      sessionStorage.setItem('lm.tab', 'circle'); sessionStorage.setItem('lm.circleTab', tb);
    }, [uid(n), `t${n}`, NAMES[n], C, T, dark, tab]);
    await pg.addLocatorHandler(pg.locator('.rwd-sheet'), async (l) => { await l.locator('button').last().click(); }); // «Твои часы» greets a new person
    await pg.goto(BASE + '/app/');
    await pg.locator('.cf-seg').waitFor({ timeout: 20000 });
    if (dark) await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f, scale: 'css' });
  const tabBtn = (p) => p.locator('.cf-seg button', { hasText: 'Звонки' });
  try {
    const E = await start(1);
    await E.locator('.chist-empty').waitFor({ timeout: 15000 });
    await E.locator('.chist-empty .chist-go').first().waitFor({ timeout: 10000 }); await shot(E, 'hist-1-empty.png');
    ok(await E.locator('.chist-empty .chist-go').count() === 4, 'empty: people I write with, to call from here');
    await E.context().close();

    // ---------- the rules, straight on the server ----------
    const DAY = 1440;
    await call(5, 1, DAY + 90, 'declined'); await call(1, 5, DAY + 60, 'missed'); await call(3, 1, DAY + 10, 'missed');
    await Q('delete from chat_seen'); await Q('delete from call_seen'); // the calls below are in the past, as if the app had not been opened since
    // today, but never before midnight of the machine that runs the test
    const now = new Date(), since = now.getHours() * 60 + now.getMinutes(), u = Math.max(1, Math.min(10, Math.floor(since / 12)));
    await call(4, 1, u * 9, 'done', 252);
    const room = (await Q(`insert into circle_rooms(code, starter, created, ended) values ($1, $2, now() - $3::int * interval '1 minute', now() - $3::int * interval '1 minute' + interval '18 minutes') returning id`, [C, uid(1), u * 8]))[0].id;
    for (const [n, m] of [[1, 18], [2, 18], [3, 15], [4, 6]]) await Q(`insert into room_seats(room, uid, dev, joined, gone) select $1, $2, 'dev-xxxx', ended - $3::int * interval '1 minute', ended from circle_rooms where id = $1`, [room, uid(n), m]);
    const old = (await Q(`insert into circle_rooms(code, starter, created, ended) values ($1, $2, now() - interval '5 days', now() - interval '5 days' + interval '3 minutes') returning id`, [C, uid(2)]))[0].id;
    await Q(`insert into room_seats(room, uid, dev, gone) values ($1, $2, 'dev-xxxx', now())`, [old, uid(2)]);
    await call(1, 3, u * 5, 'done', 724);
    await call(2, 1, u * 4, 'cancelled', 0, 12); await call(2, 1, u * 3, 'missed', 0, 45); await call(2, 1, u * 2, 'missed', 0, 38);
    await Q(`insert into dm_calls(code, a, b, status) values ('dm12xxxx', $1, $2, 'ring')`, [uid(2), uid(1)]);
    ok(await fresh(1) === 2, 'the number: two people, not four calls');
    const l1 = await list(8).then((x) => x.items); ok(l1.length === 0 && (await Q('select lm_calls_list($1, $2) r', [uid(1), 'bad']))[0].r === null, 'a stranger and a wrong key see nothing');
    const l6 = (await list(6)).items; ok(!l6.some((x) => x.id === old) && !l6.some((x) => x.t === 'call'), 'who joined later does not see an earlier conversation, nor private calls of others');
    ok(await rpc('lm_calls_room', 8, room) === null && await rpc('lm_calls_room', 6, old) === null, 'and cannot open it');
    const his = (await list(2)).items.filter((x) => x.t === 'call');
    ok(his.length === 3 && his.every((x) => x.out && !x.miss && x.uid === uid(1)), 'the caller sees the same calls as outgoing');
    await Q(`delete from dm_calls where status = 'ring'`);
    ok(await fresh(1) === 2, 'reading the lists of others changes nothing for me');

    // ---------- the screens ----------
    const F = await start(1, { tab: 'chats' });
    await F.locator('.cf-seg em.miss').waitFor({ timeout: 15000 });
    ok(await F.locator('.cf-seg em.miss').innerText() === '2', 'the red number on «Звонки»');
    await F.locator('.chist-new').first().waitFor({ timeout: 15000 });
    const rows = await F.locator('.dm-row').allInnerTexts();
    ok(/Пропущенные звонки: 3/.test(rows.find((x) => /Абдуллах/.test(x))) && /Исходящий · 12 мин/.test(rows.find((x) => /Рустам/.test(x))), 'the list of chats says who called and how it ended');
    await shot(F, 'hist-2-chats.png');
    await tabBtn(F).click(); await F.locator('.chist-row').first().waitFor({ timeout: 10000 });
    const txt = (await F.locator('.chist-row').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    console.log(txt.join('\n'));
    ok(txt.length === 8 && /Абдуллах \(3\) Пропущенный/.test(txt[0]) && /Рустам Исходящий · 12 мин/.test(txt[1]) && /Братья · Фаджр Разговор · 4 чел\. · 18 мин/.test(txt[2]) && /Юсуф Входящий · 4 мин 12 сек/.test(txt[3]), 'the list: three missed in a row are one line, talks with their length');
    ok(/Рустам Пропущенный/.test(txt[4]) && /Муса Исходящий · без ответа/.test(txt[5]) && /Муса Входящий · отклонён/.test(txt[6]) && /Без тебя/.test(txt[7]), 'yesterday, and a conversation I was not in');
    await wait(400); await shot(F, 'hist-3-list.png');
    ok(await fresh(1) === 0 && await F.locator('.cf-seg em.miss').count() === 0, 'opened: the number is gone');
    await F.getByRole('button', { name: 'Пропущенные' }).click(); await F.waitForFunction(() => document.querySelectorAll('.chist-row').length === 2, null, { timeout: 8000 });
    ok(true, '«Пропущенные»: only missed'); await shot(F, 'hist-4-missed.png');
    await F.locator('.chist-main').first().click(); await F.locator('.chist-it').first().waitFor();
    const top = await F.locator('.chist-top').innerText();
    ok(/Абдуллах/.test(top) && /За 90 дней: 3 звонка/.test(top) && /гудки 38 сек/.test(await F.locator('.chist-it').first().innerText()), 'a person: how many calls, each with its time');
    await wait(300); await shot(F, 'hist-5-person.png');
    await F.goBack(); await F.locator('.chist-sw').first().waitFor();
    await F.getByRole('button', { name: 'Все звонки' }).click(); await F.getByText('Братья · Фаджр').first().click(); await F.locator('.chist-it').first().waitFor();
    ok((await F.locator('.chist-it').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').replace(/^. /, '')).join('|') === 'Ты начало разговора 18 мин|Абдуллах 18 мин|Рустам 15 мин|Юсуф 6 мин', 'a conversation: who was there and for how long');
    await F.getByRole('button', { name: 'Начать снова' }).click({ timeout: 15000 }); await F.locator('.vroom-ask').waitFor(); await F.getByRole('button', { name: 'Не сейчас' }).click(); await wait(300); await shot(F, 'hist-6-room.png');
    await F.locator('.wa-ibar button').click(); await F.locator('.chist-sw').first().waitFor();
    // swipe to «Убрать»
    const sw = F.locator('.chist-sw').nth(1);
    await sw.evaluate((e) => { e.scrollLeft = 88; }); await wait(400); await shot(F, 'hist-7-swipe.png');
    await sw.locator('.chist-del').click(); await wait(700);
    ok(await F.locator('.chist-row').count() === 7 && !(await list(1)).items.some((x) => x.k === 'done' && x.uid === uid(3) && x.t === 'call'), '«Убрать»: gone from my list');
    ok((await list(3)).items.some((x) => x.t === 'call' && x.k === 'done'), 'but not from the other person\'s');
    // calling from the list
    await F.locator('.chist-go').first().click(); await F.locator('.vcall.p-out').waitFor({ timeout: 10000 });
    ok(/Абдуллах/.test(await F.locator('.vcall h2').innerText()), 'the phone on the right calls at once');
    await F.waitForFunction(() => true); await wait(1200);
    await F.locator('.vcall-b span.red').click(); await F.locator('.vcall.p-out').waitFor({ state: 'detached' });
    if (await F.locator('.vcall').count()) await F.locator('.vcall-b').last().click().catch(() => {});
    ok((await Q(`select count(*)::int n from dm_calls where a = $1 and result = 'cancelled'`, [uid(1)]))[0].n === 1, 'and the call is written down');
    await F.context().close();

    // ---------- the chat, dark, narrow, English, laptop ----------
    const [G, H, N, W] = await Promise.all([start(1, { tab: 'chats' }), start(1, { dark: true }), start(1, { w: 320, h: 640, en: true }), start(1, { w: 1280, h: 800 })]);
    await H.locator('.chist-row').first().waitFor({ timeout: 15000 }); await wait(400); await shot(H, 'hist-8-dark.png');
    await N.locator('.chist-row').first().waitFor({ timeout: 15000 }); await wait(400); await shot(N, 'hist-9-narrow.png');
    ok(await N.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.cf-seg button')].every((b) => b.scrollWidth <= b.clientWidth + 1)), 'fits 320 px');
    await W.locator('.chist-row').first().waitFor({ timeout: 15000 }); await W.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await wait(500); await shot(W, 'hist-10-laptop.png');
    await G.locator('.dm-row', { hasText: 'Абдуллах' }).click();
    await G.locator('.vcall-line').first().waitFor({ timeout: 20000 }); await wait(600);
    const lines = (await G.locator('.vcall-line').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')); console.log(lines.join('\n'));
    ok(lines.length === 2 && /3 пропущенных последний в .* Перезвонить/.test(lines[0]) && /Исходящий звонок отменён/.test(lines[1]), 'the chat: three missed calls are one line, mine says «Исходящий»');
    await shot(G, 'hist-11-chat.png');

    // ---------- pages, block, clear ----------
    for (let i = 0; i < 70; i++) await call(1, 4, 3 * DAY + i, 'done', 60 + i);
    const p1 = await list(1), p2 = await list(1, false, p1.items[59].at);
    ok(p1.items.length === 60 && p1.more && !p2.more && p2.items.length > 10 && !p2.items.some((x) => p1.items.some((y) => y.id === x.id)), 'a long history comes in pages');
    ok((await list(1, false, null, 4)).total.n === 71, 'and is counted in full for a person');
    await Q(`insert into blocks(uid, other) values ($1, $2)`, [uid(1), uid(4)]);
    ok(!(await list(1)).items.some((x) => x.t === 'call' && x.uid === uid(4)), 'a blocked person is not in the list'); await Q('delete from blocks');
    ok(await rpc('lm_calls_hide', 1, null, uid(2)) && (await list(1, false, null, 2)).items.length === 0 && (await list(2, false, null, 1)).items.length === 4, 'all calls with one person: removed only for me');
    await H.evaluate(() => sessionStorage.setItem('lm.tab', 'circle')); await H.reload(); await H.locator('.chist-clear').click({ timeout: 15000 }); await H.locator('.vroom-ask').waitFor(); await H.getByRole('button', { name: 'Очистить', exact: true }).click();
    await H.locator('.chist-empty').waitFor({ timeout: 8000 });
    ok((await list(1)).items.length === 0 && (await list(4)).items.length > 0, '«Очистить всё»: empty for me, not for the others');
    await call(3, 1, 0, 'missed'); await Q(`update dm_calls set created = now() where id = (select id from dm_calls order by created desc limit 1)`);
    ok(await fresh(1) === 1 && (await list(1)).items.length === 1, 'new calls appear after clearing');
    for (const t of ['call_seen', 'call_hidden']) { const e = await Q(`begin; set local role anon; select * from ${t}`).then(() => 'read', () => 'no'); await Q('rollback'); ok(e === 'no', `${t} is closed to the public key`); }
    const bad = L.errors.filter((e) => !/WebSocket|ERR_|manifest/.test(e)); ok(bad.length === 0, `no errors in the console ${bad.slice(0, 3).join(' | ')}`);
    console.log('ALL OK');
  } catch (e) { console.error('FAIL', e.message.slice(0, 700)); console.error(L.errors.slice(0, 5)); for (const c of br.contexts()) for (const p of c.pages()) await shot(p, 'hist-fail.png').catch(() => {}); process.exitCode = 1; }
  await br.close(); srv.close(); await su.end(); await L.db.end();
})();
