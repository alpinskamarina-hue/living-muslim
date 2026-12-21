// «Ищут» v2 (10.12.2026): run local Postgres lmtest with supabase/*.sql incl. seek.sql, npm run build,
// then LM_DIST=$PWD/dist node tests/e2e-seek.cjs
const L = require('./e2e-lib.cjs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const OUT = __dirname + '/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5194';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; say('  ok  ', what); } else { failed++; say('  FAIL', what); } };
const ls = (pg, k) => pg.evaluate((k) => localStorage.getItem(k), k);
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(900); };
async function signup(pg, name, email) {
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(name);
  await f.locator('input[name=email]').fill(email);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 });
  await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click();
  await pg.waitForURL('**/app/**', { timeout: 8000 });
  await wait(2500);
  await consent(pg);
  await pg.addLocatorHandler(pg.locator('.cs-sheet'), () => consent(pg));
}
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
async function join(pg, code) {
  await pg.goto(`${BASE}/app/?c=${code}&n=${encodeURIComponent('Братья')}&k=brothers`); await wait(2500);
  await nav(pg, 'Круг');
  const j = pg.locator('button', { hasText: /Вступить|Присоединиться/ });
  if (await j.count()) { await j.first().click(); await wait(2500); }
}
async function toFeed(pg) {
  await nav(pg, 'Круг');
  for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) { const b = pg.locator('.wa-back'); if (await b.count()) await b.first().click(); await wait(1200); }
  const t = pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }); if (await t.count()) await t.click();
  await wait(800);
}
async function toSeek(pg) {
  await toFeed(pg);
  await pg.locator('.cf-only .cf-seekf').waitFor({ timeout: 10000 });
  await pg.locator('.cf-only .cf-seekf').click(); await wait(1500);
}
process.on('unhandledRejection', (e) => console.error('UNH', e));
(async () => {
  await L.db.connect(); await su.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5194);
  const br = await L.chromium.launch();
  const pages = {};
  try {
    const A = await L.phone(br, 'A'); pages.A = A;
    await signup(A, 'Ильгиз', 'ilgiz@test.dev');
    await nav(A, 'Круг');
    // newcomers land on the feed (07.12): «Создать свой круг» there, or the old tab
    for (let i = 0; i < 8 && !(await A.locator('button', { hasText: 'Братья' }).count()); i++) {
      const st = A.locator('.cf-start .pri-btn'); const tb = A.locator('[role=tab]', { hasText: 'Создать свой' }); const ch = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' });
      if (await st.count()) await st.first().click(); else if (await tb.count()) await tb.first().click(); else if (await ch.count()) await ch.first().click();
      await wait(900);
    }
    await shot(A, 'sk-0-create');
    await A.locator('button', { hasText: 'Братья' }).first().click();
    const t = A.locator('input[placeholder^="Например"]'); if (await t.count()) await t.fill('Братья');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(2500);
    const code = JSON.parse(await ls(A, 'lm.cloud')).circle;
    const uidA = JSON.parse(await ls(A, 'lm.cloud')).uid;
    const B = await L.phone(br, 'B'); pages.B = B; await signup(B, 'Рустам Галиев', 'rustam@test.dev'); await join(B, code);
    const D = await L.phone(br, 'D'); pages.D = D; await signup(D, 'Тимур Хасанов', 'timur@test.dev'); await join(D, code);
    const C = await L.phone(br, 'C'); pages.C = C; await signup(C, 'Аиша', 'aisha@test.dev'); await join(C, code);
    const uidB = JSON.parse(await ls(B, 'lm.cloud')).uid;
    const uidC = JSON.parse(await ls(C, 'lm.cloud')).uid;
    const uidD = JSON.parse(await ls(D, 'lm.cloud')).uid;
    // E: a brother in Amsterdam with no shared circle (sees the city board only)
    const E = await L.phone(br, 'E'); pages.E = E; await signup(E, 'Азат', 'azat@test.dev');
    const uidE = JSON.parse(await ls(E, 'lm.cloud')).uid;
    await Q(`update users set gender = 'f' where uid = $1`, [uidC]);
    await Q(`update users set gender = 'm' where uid <> $1`, [uidC]);
    await Q(`update users set city = 'Амстердам', created = now() - interval '10 days'`);
    say('members:', await Q('select count(*)::int n from members where code = $1', [code]));

    // ---- 1. B publishes «Ищу жильё» for the city from the board
    await toSeek(B);
    await shot(B, 'sk-1-empty');
    ok(await B.locator('.seekb-me').count() === 1, 'B sees the top block «Что ты ищешь»');
    await B.locator('.seekb-me-row button', { hasText: 'Ищу' }).click(); await wait(600);
    await B.locator('.seekb-sheet .sk-chips button', { hasText: 'Жильё' }).click(); await wait(200);
    await B.locator('.seekb-sheet input').nth(0).fill('Комната рядом с мечетью Блауэ, с февраля');
    await B.locator('.seekb-sheet input').nth(1).fill('один, без вредных привычек');
    await B.locator('.seekb-scope-in button', { hasText: 'Амстердам' }).click();
    await shot(B, 'sk-2-add');
    await B.locator('.seekb-pub').click(); await wait(2500);
    say('B msg:', await B.locator('.pp-msg').innerText().catch(() => ''));
    const it = await Q(`select kind, side, scope, title, mh_ok, until - current_date d from intents where uid = $1`, [uidB]);
    say('intent:', it);
    ok(it.length === 1 && it[0].scope === 'city' && it[0].side === 'seek' && it[0].d === 30, 'saved: home, city, 30 days');
    ok((await Q(`select count(*)::int n from chat_msgs where ref->>'t' = 'in' and code = $1`, [code]))[0].n === 1, 'the circle got the card in chat');

    // ---- 2. Мухтасиб sees it in lm_mh_scan and approves (the trigger shows it)
    await Q(`insert into lm_config(key, val) values ('push_secret', 's3') on conflict (key) do update set val = 's3'`).catch(() => null);
    const sc = await Q(`select lm_mh_scan('s3') r`).catch((e) => [{ r: { err: e.message } }]);
    const seekScan = sc[0].r?.seek;
    say('mh scan seek:', seekScan && seekScan.map((x) => [x.kind, x.scope, x.title]));
    ok(Array.isArray(seekScan) && seekScan.length === 1, 'Мухтасиб gets the city request to check');
    if (seekScan?.length) {
      const put = await Q(`select lm_mh_put('s3', $1::jsonb) r`, [JSON.stringify([{ src: 'seek', ref: seekScan[0].ref, who: seekScan[0].who, label: 'ok', sev: 'auto', status: 'auto', note: 'ok', ctx: {} }])]);
      say('mh put:', put[0].r);
      ok((await Q(`select mh_ok from intents where uid = $1`, [uidB]))[0].mh_ok === true, 'approved → mh_ok');
    }

    // ---- 3. E (no shared circle, same city) sees it on «Амстердам», not on «Мои круги»; A sees it on circles
    await toSeek(E);
    await E.locator('.seekb-scope button', { hasText: 'Мои круги' }).click(); await wait(1200);
    ok(await E.locator('.seekb-card').count() === 0, 'E: nothing in «Мои круги»');
    await E.locator('.seekb-scope button', { hasText: 'Амстердам' }).click(); await wait(1500);
    await shot(E, 'sk-3-city');
    ok(await E.locator('.seekb-card').count() === 1, 'E: the city shows Рустам\'s request');
    say('E card:', (await E.locator('.seekb-card').innerText()).replace(/\n/g, ' | '));

    // ---- 4. A tips D («Подсказать» → a person), and a circle
    await toSeek(A);
    await shot(A, 'sk-4-board');
    ok(await A.locator('.seekb-card').count() === 1, 'A: sees Рустам in «Мои круги»');
    await A.locator('.seekb-card .seekb-out').click(); await wait(1500);
    const names = await A.locator('.seekb-pick .seekb-row b').allInnerTexts();
    say('tip picks:', names);
    ok(names.some((n) => n.includes('Тимур')) && !names.some((n) => n.includes('Аиша')), 'tip list: Тимур yes, the sister no');
    await A.locator('.seekb-pick .seekb-row', { hasText: 'Тимур' }).click();
    await shot(A, 'sk-5-tip');
    await A.locator('.seekb-pub').click(); await wait(1500);
    say('A msg:', await A.locator('.pp-msg').innerText().catch(() => ''));
    ok((await Q(`select count(*)::int n from seek_notes where kind = 'tip' and to_uid = $1 and from_uid = $2`, [uidD, uidA]))[0].n === 1, 'tip saved for Тимур');
    // a sister outside his circles never sees a brother's housing request, even in the same city
    await Q(`delete from members where uid = $1`, [uidC]);
    await toSeek(C);
    await C.locator('.seekb-scope button', { hasText: 'Амстердам' }).click(); await wait(1500);
    ok(await C.locator('.seekb-card').count() === 0, 'C (sister, no shared circle): brother\'s housing request is not shown');
    const push = await Q(`select lm_seek_push('s3') r`);
    say('push rows:', push[0].r);

    // ---- 5. D sees the tip card and opens Рустам
    await toSeek(D);
    await shot(D, 'sk-6-tipped');
    ok(await D.locator('.seekb-note.n-tip').count() === 1, 'D: «Ильгиз подсказывает тебя» card');
    say('D note:', (await D.locator('.seekb-note').innerText()).replace(/\n/g, ' | '));
    await D.locator('.seekb-note .seekb-go').click(); await wait(1500);
    ok(await D.locator('.pp').count() === 1, 'D: «Помочь» opens Рустам\'s profile');
    say('D profile tags:', await D.locator('.pp-tag').allInnerTexts());
    const goBtn = D.locator('.pp-it .go');
    ok(await goBtn.count() === 1, 'D: the profile has the action button on the request');
    await goBtn.click(); await wait(500);
    await D.locator('.pp-ask textarea').fill('Ассаляму алейкум! Есть комната у брата рядом с Блауэ, напишу подробности.');
    await D.locator('.pp-ask .pri-btn').click(); await wait(1500);
    say('D msg:', await D.locator('.pp-msg').innerText().catch(() => ''));
    ok((await Q(`select count(*)::int n from person_asks where from_uid = $1 and to_uid = $2 and kind = 'home'`, [uidD, uidB]))[0].n === 1, 'D asked Рустам about housing');
    await D.goBack(); await wait(800);

    // ---- 6. D offers help (job) → B adds «Ищу работу» → B sees «Подходит тебе»
    await toSeek(D);
    await D.locator('.seekb-me-row button', { hasText: 'Могу помочь' }).click(); await wait(600);
    await D.locator('.seekb-sheet .sk-chips button', { hasText: 'Работа' }).click(); await wait(200);
    await D.locator('.seekb-sheet input').nth(0).fill('Посмотрю резюме, знаю вакансии в IT');
    await D.locator('.seekb-pub').click(); await wait(2000);
    ok((await Q(`select side from intents where uid = $1 and kind = 'job'`, [uidD]))[0]?.side === 'help', 'D: help-side job saved');
    await toSeek(B);
    await B.locator('.seekb-scope button', { hasText: 'Мои круги' }).click(); await wait(1200);
    await B.locator('.seekb-me-row button', { hasText: 'Ищу' }).click(); await wait(600);
    await B.locator('.seekb-sheet .sk-chips button', { hasText: 'Работа' }).click(); await wait(200);
    await B.locator('.seekb-sheet input').nth(0).fill('Бухгалтер, опыт 6 лет');
    await B.locator('.seekb-pub').click(); await wait(2500);
    await shot(B, 'sk-7-match');
    ok(await B.locator('.seekb-match').count() === 1, 'B: Тимур\'s help is in «Подходит тебе»');
    say('B sec:', await B.locator('.seekb-sec').allInnerTexts());

    // ---- 7. B: «Мои запросы» → numbers → «Нашёл ✓» → thanks to D and A
    await B.locator('.seekb-me-mine').click(); await wait(1500);
    await shot(B, 'sk-8-mine');
    const home = B.locator('.seekb-mycard', { hasText: 'жильё' });
    const nums = await home.locator('.seekb-nums b').allInnerTexts();
    say('mine numbers:', nums, await home.locator('.seekb-people').innerText().catch(() => ''));
    ok(Number(nums[0]) >= 3 && nums[1] === '1' && nums[2] === '1', 'numbers: ≥3 saw, 1 replied, 1 tipped');
    await home.locator('.seekb-go').click(); await wait(500);
    await shot(B, 'sk-9-found');
    const picks = await home.locator('.seekb-found .seekb-row b').allInnerTexts();
    say('helpers offered:', picks);
    ok(picks.some((n) => n.includes('Тимур')) && picks.some((n) => n.includes('Ильгиз')), 'helpers: Тимур (wrote) and Ильгиз (tipped)');
    await home.locator('.seekb-found .seekb-go').click(); await wait(2000);
    await shot(B, 'sk-10-done');
    ok(await B.locator('.seekb-done').count() === 1, 'B: «Альхамдулиллях» card');
    const fd = await Q(`select kind, cardinality(helpers) h from seek_found`);
    say('found:', fd);
    ok(fd.length === 1 && fd[0].h === 2, 'seek_found with 2 helpers');
    ok((await Q(`select count(*)::int n from intents where uid = $1 and kind = 'home'`, [uidB]))[0].n === 0, 'the request is closed');

    // ---- 8. A sees the thanks and the badge; the counter shows up
    await toSeek(A);
    await shot(A, 'sk-11-thanks');
    ok(await A.locator('.seekb-note.n-thanks').count() === 1, 'A: thanks card');
    ok((await A.locator('.seekb-stat').innerText().catch(() => '')).includes('1'), 'counter «нашли через Living Muslim · 1»');
    await D.goto(`${BASE}/app/?seek=1&p=${uidA}`); await wait(4000);
    await shot(D, 'sk-12-link');
    ok(await D.locator('.pp').count() === 1, '?seek=1&p=<uid> opens the board and the profile');
    say('A tags seen by D:', await D.locator('.pp-tag').allInnerTexts());
    ok((await D.locator('.pp-tag').allInnerTexts()).some((t) => t.includes('Помог найти')), 'badge «Помог найти · 1» on Ильгиз');

    // ---- 9. young account cannot publish to the city
    await Q(`update users set created = now(), token_hash = encode(extensions.digest('e2e', 'sha256'), 'hex') where uid = $1`, [uidE]);
    const r = await Q(`select lm_intent_set($1, 'e2e', 'ride', '{"mode":"drive","title":"в Брюссель","scope":"city","side":"seek","days":7}'::jsonb) r`, [uidE]).catch((e) => [{ r: e.message }]);
    say('young set:', r[0].r);
    ok(r[0].r === 'young', 'a 1-day-old account gets «young» for the city reach');
    say('errors', L.errors.slice(0, 6));
  } catch (e) { failed++; console.error('FAIL', e.message.split('\n')[0], L.errors.slice(-8)); for (const [n, pg] of Object.entries(pages)) await pg.screenshot({ path: OUT + `sk-fail-${n}.png` }).catch(() => {}); }
  finally { say(`\n${passed} ok, ${failed} failed`); process.exitCode = failed ? 1 : 0; await br.close(); srv.close(); await L.db.end(); await su.end(); }
})();
