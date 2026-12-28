// «Общий сторис» (supabase/stories-public.sql): the first tick sends a story to everybody, a sister's to sisters only;
// a stranger only gives the quick answers and can open the profile or call into a circle; the author sees «новых людей»
// and takes it out of the common one; a complaint hides it from the common one.
// Run: local Postgres lmtest with supabase/*.sql incl. stories-public.sql, npm run build, then node tests/e2e-stories-public.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5196', OUT = __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
// 1 Ilgiz and 2 Rustam share «Братья»; 3 Karim is a brother from elsewhere; 4 Sara and 5 Maryam are sisters, not in one circle
const P = [[1, 'Ильгиз', 'm', 'brothrs1'], [2, 'Рустам', 'm', 'brothrs1'], [3, 'Карим', 'm', 'karim001'], [4, 'Сара', 'f', 'saracirc'], [5, 'Марьям', 'f', 'maryamc1']];
const TITLE = { brothrs1: 'Братья', karim001: 'Друзья Карима', saracirc: 'Сёстры Сары', maryamc1: 'Сёстры Марьям' };
const KIND = { brothrs1: 'brothers', karim001: 'friends', saracirc: 'sisters', maryamc1: 'sisters' };

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  for (const [n, name, g] of P) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || $3, true, 'x', $2, $4, 'all', now() - interval '9 days')`, [uid(n), name, String(n), g]);
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const c of Object.keys(TITLE)) await Q(`insert into circles(code, owner) values ($1, $2)`, [c, uid(P.find((p) => p[3] === c)[0])]);
  for (const [n, , , c] of P) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, $4)`, [c, uid(n), TITLE[c], KIND[c]]);

  const srv = L.server(5196);
  const br = await L.chromium.launch();
  const phone = async (n) => {
    const [, name, , c] = P[n - 1];
    const pg = await L.phone(br, name);
    await pg.context().addInitScript(([u, t, nm, code, title, kind, g]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.gender', g);
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: t, name: nm, circle: code, circles: [{ code, title, kind }] }));
    }, [uid(n), 't' + n, name, c, TITLE[c], KIND[c], P[n - 1][2]]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
    return pg;
  };
  const strip = async (pg) => {
    await pg.goto(BASE + '/app/'); await wait(1500);
    await pg.locator('nav.nav button', { hasText: 'Круг' }).click();
    for (let i = 0; i < 6 && !(await pg.locator('.st-strip').count()); i++) {
      const b = pg.locator('.wa-back'); if (await b.count()) await b.first().click();
      await wait(1200);
    }
    await pg.locator('.st-strip').waitFor({ timeout: 10000 }); await wait(2500);
  };
  const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
  try {
    // Ilgiz: the tick «В общий сторис» comes first and is on; his circle is ticked too
    const A = await phone(1); await strip(A);
    await A.locator('.st-plus').click(); await wait(800);
    await A.locator('.sc-modes button', { hasText: 'Текст' }).click(); await wait(800);
    await A.locator('textarea.st-input').fill('Братья, кто завтра на Фаджр в мечеть?');
    const first = A.locator('.st-ck').first();
    ok(await first.evaluate((e) => e.classList.contains('st-pub')) && await first.locator('input').isChecked(), 'the common story tick is first and on');
    ok(/общий \+ 1 круг/.test(await A.locator('.st-go').textContent()), 'button says «общий + 1 круг»');
    await shot(A, 'stp-1-create');
    await A.locator('.st-go').click(); await wait(2500);
    let s = await Q(`select pub, circles, card from stories`);
    ok(s.length === 1 && s[0].pub === 'all' && s[0].circles[0] === 'brothrs1' && !('pub' in s[0].card), 'saved for everyone and the circle');

    // Sara: «Общий сторис сестёр», only the common one (her circle unticked)
    const S = await phone(4); await strip(S);
    await S.locator('.st-plus').click(); await wait(800);
    await S.locator('.sc-modes button', { hasText: 'Текст' }).click(); await wait(800);
    await S.locator('textarea.st-input').fill('Сёстры, напоминание: азкары после Асра 🌿');
    ok(/Общий сторис сестёр/.test(await S.locator('.st-pub').textContent()), 'a sister sees «Общий сторис сестёр»');
    const sc = S.locator('.st-ck:not(.st-pub) input'); if (await sc.isChecked()) await sc.uncheck();
    ok(/в общий сторис/.test(await S.locator('.st-go').textContent()), 'only the common one');
    await S.locator('.st-go').click(); await wait(2500);
    s = await Q(`select pub, circles from stories where uid = $1`, [uid(4)]);
    ok(s[0].pub === 'f' && s[0].circles.length === 0, 'a sister\'s common story is for sisters');

    // Karim, a brother from elsewhere: Ilgiz behind the line with a gold ring; Sara not at all
    const K = await phone(3); await strip(K);
    ok(await K.locator('.st-sep').count() === 1, 'strip has the «общий» line');
    ok(await K.locator('.st-p', { hasText: 'Ильгиз' }).locator('.st-globe').count() === 1, 'Ilgiz with the globe');
    ok(await K.locator('.st-p', { hasText: 'Сара' }).count() === 0, 'a brother does not see a sister\'s common story');
    await shot(K, 'stp-2-strip');
    await K.locator('.st-p', { hasText: 'Ильгиз' }).click(); await wait(1200);
    ok(await K.locator('.st-pubtag').count() === 1, 'badge «общий»');
    ok(await K.locator('.st-rep').count() === 0, 'a stranger cannot write a text answer');
    ok(await K.locator('.st-who2 button', { hasText: 'Профиль' }).count() === 1, '«Профиль» button');
    await shot(K, 'stp-3-stranger');
    await K.locator('.st-reac button', { hasText: 'Амин' }).click(); await wait(1500);
    ok((await Q(`select react from story_views where uid = $1`, [uid(3)]))[0]?.react?.includes('Амин'), 'the quick answer is saved');
    ok((await Q(`select count(*)::int n from chat_msgs`))[0].n === 0, 'nothing went to any chat');
    await K.locator('.st-who2 button', { hasText: 'Позвать в круг' }).click(); await wait(600);
    await K.locator('.st-sheet button', { hasText: 'Карима' }).click(); await wait(1500);
    const callMsg = await K.locator('.st-sheet .st-done').last().textContent();
    console.log('  call:', callMsg);
    ok(/Приглашение|Уже/.test(callMsg), 'invited from the story');
    await shot(K, 'stp-4-call');
    await K.locator('.st-sheet button', { hasText: 'Закрыть' }).click(); await wait(500);

    // Rustam (same circle) still writes a text answer into the circle chat
    const R = await phone(2); await strip(R);
    await R.locator('.st-p', { hasText: 'Ильгиз' }).click(); await wait(1200);
    ok(await R.locator('.st-rep').count() === 1, 'a circle brother can answer in the chat');
    await R.locator('.st-rep input').fill('Иншаллах, я буду');
    await R.locator('.st-rep button').click(); await wait(1500);
    ok((await Q(`select count(*)::int n from chat_msgs where code = 'brothrs1'`))[0].n === 1, 'his answer went to the circle chat');

    // Maryam, a sister from elsewhere: sees both common stories
    const M = await phone(5); await strip(M);
    ok(await M.locator('.st-p', { hasText: 'Сара' }).count() === 1 && await M.locator('.st-p', { hasText: 'Ильгиз' }).count() === 1, 'a sister sees the sister\'s and the brother\'s common stories');
    // a complaint takes Sara's out of the common one
    await M.locator('.st-p', { hasText: 'Сара' }).click(); await wait(1200);
    await M.locator('.st-who button[aria-label="Ещё"]').click(); await wait(400);
    await M.locator('.st-sheet button', { hasText: 'Пожаловаться' }).click(); await wait(1500);
    ok(/убрана из общего/.test(await M.locator('.st-sheet .st-done').textContent()), 'complaint: «убрана из общего, пока Мухтасиб не проверит»');
    ok((await Q(`select pub_hidden from stories where uid = $1`, [uid(4)]))[0].pub_hidden === true, 'hidden from the common story');

    // Ilgiz: who saw it, split into circles and new people; «＋ в круг» for Karim; then out of the common one
    await strip(A);
    await A.locator('.st-p').first().click(); await wait(1000);
    await A.locator('.st-views', { hasText: 'Посмотрели' }).click(); await wait(1500);
    const st = await A.locator('.st-stat').textContent();
    console.log('  stat:', st);
    ok(/1из кругов/.test(st) && /1новых людей/.test(st) && /1ответов/.test(st), 'stats: 1 from circles, 1 new, 1 answer');
    ok(await A.locator('.st-vr', { hasText: 'Карим' }).locator('.st-call').count() === 1, '«＋ в круг» next to the new person');
    await shot(A, 'stp-5-viewers');
    A.answers.push(true);
    await A.locator('.st-acts button', { hasText: 'Убрать из общего' }).click(); await wait(1500);
    s = await Q(`select pub, circles from stories where uid = $1`, [uid(1)]);
    ok(s[0].pub === null && s[0].circles.length === 1, 'out of the common one, still in the circle');
    await strip(K);
    ok(await K.locator('.st-p', { hasText: 'Ильгиз' }).count() === 0, 'Karim no longer sees it');
    console.log('errors', L.errors);
    ok(!L.errors.filter((e) => !/lm_chat_ai|lm_guides|lm_calls_new|net::|open-meteo|cloudflare/.test(e)).length, 'no page errors');
  } finally { await br.close(); srv.close(); await su.end(); await L.db.end(); }
})().catch((e) => { console.error('FAIL', e.stack); console.error(L.log.slice(-20).join('\n')); process.exit(1); });
