// Teachers at Мухтасиб's and «Ты проверенная учительница» (supabase/teachers-desk.sql): an application is in «Решить» at once,
// the tile «Гиды и учителя» keeps the decided ones, the teacher hears it and makes an open circle with one button.
// Needs lmtest with all supabase/*.sql (teachers-desk.sql last). Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-teachers.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/teachers/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5217, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const agreed = (pg) => pg.context().addInitScript(() => { try { if (!localStorage.getItem('lm.docs')) localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); } catch (e) { /* */ } });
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
  await wait(2000);
  for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
}
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
(async () => {
  await L.db.connect();
  await L.q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await L.q('delete from mh_items'); await L.q('delete from mh_notices'); await L.q('delete from teachers');
  await L.q("delete from circle_open where owner in (select uid from users where name like 'Амина%')");
  await L.q(`update mh_cfg set cfg = '{"hired":true}'::jsonb, st = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const T = await L.phone(br, 'T'), O = await L.phone(br, 'O');
    await agreed(T); await agreed(O);
    await Promise.all([signup(T, 'Амина', `amina${Date.now()}@test.dev`), signup(O, 'Ильгиз', 'owner@test.dev')]);
    await T.evaluate(() => { const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}'); s.settings = { ...s.settings, me: 'f' }; localStorage.setItem('qadam.v1', JSON.stringify(s)); });
    const t = JSON.parse(await T.evaluate(() => localStorage.getItem('lm.cloud')));
    const apply = () => L.q('select lm_teacher_apply($1, $2, $3::jsonb) r', [t.uid, t.token, JSON.stringify({ subjects: ['tajwid', 'arabic'], proof: PIC, ref: '', about: 'учу 5 лет' })]);
    check((await apply())[0].r === 'ok', 'she applies');

    // 1. at once in «Решить», before Мухтасиб has read it
    await O.goto(BASE + '/app/?go=hq'); await wait(3500);
    const need = O.locator('[data-need=mhdoc]');
    check(await need.count() === 1 && /Проверить новую анкету/.test(await need.innerText()), '«Решить»: the application is there at once');
    await need.locator('button', { hasText: 'Решить' }).click(); await wait(300);
    await need.locator('button', { hasText: 'Показать документ' }).click(); await wait(800);
    check(await need.locator('.mh-doc img').count() === 1, 'the document opens on a tap');
    await need.scrollIntoViewIfNeeded(); await shot(O, '1-reshit');

    // 2. Мухтасиб has read it; sent again = a new case, the old one is closed
    const put = async () => { const g = (await L.q("select lm_mh_scan('S') r"))[0].r.teach; await L.q("select lm_mh_put('S', $1::jsonb)", [JSON.stringify(g.map((x) => ({ src: 'teach', ref: x.ref, who: x.who, label: 'docs', sev: 'wait', status: 'wait', note: 'Иджаза по таджвиду читается, имя совпадает.', propose: 'verify', ctx: { name: 'Амина', kind: 'teacher', subjects: x.subjects, checks: [{ ok: 'yes', t: 'Иджаза читается' }, { ok: 'no', t: 'Рекомендации нет' }] } })))]); return g.length; };
    check(await put() === 1, 'scan: one application'); await wait(1100);
    await apply();
    check(await put() === 1, 'sent again: he sees it again');
    const it = await L.q("select status, decision from mh_items where src = 'teach' order by id");
    check(it.length === 2 && it[0].decision === 'again' && it[1].status === 'wait', 'the older case is closed, one waits');

    // 3. inside the tile: the case, then the decision, then everything is kept there
    await O.goto(BASE + '/app/?go=muhtasib'); await wait(3500);
    await O.locator('.mh-q', { hasText: 'Гиды и учителя' }).click(); await wait(1500);
    check(await O.locator('.mh-in .mh-card').count() === 1, 'the tile opens its own page with the case');
    await O.locator('.mh-in .mh-acts button.p').click(); await wait(2500);
    check((await L.q('select status from teachers where uid = $1', [t.uid]))[0].status === 'ok', 'db: checked');
    check(await O.locator('.mh-in .mh-card').count() === 0 && await O.locator('.mh-in .adm-card', { hasText: 'Амина' }).count() === 1, 'she moved to «Учителя» in the same tile');
    check(await O.locator('.mh-in .mh-log', { hasText: 'ты: проверен' }).count() === 1, '«Уже решено» keeps the decision');
    await O.evaluate(() => window.scrollTo(0, 0)); await shot(O, '2-plitka', true);
    for (const q of ['Жалобы', 'Анкеты Никаха', 'Халяль-знаки', 'Посты и открытые круги']) {
      await O.locator('.mh-in .hq-back').click(); await wait(900);
      await O.locator('.mh-q', { hasText: q }).click(); await wait(900);
      check(await O.locator('.mh-in', { hasText: 'Уже решено' }).count() === 1, `the tile «${q}» opens`);
    }

    // 4. she hears it, and one button leads to her circle
    const n = await L.q('select kind, pushed from mh_notices where uid = $1', [t.uid]);
    check(n.length === 1 && n[0].kind === 'teach_ok' && !n[0].pushed, 'db: one notice, a push will go');
    await T.goto(BASE + '/app/?mh=1'); await wait(2500);
    check(await T.locator('.mhn-sheet h3', { hasText: 'Ты проверенная учительница' }).count() === 1, 'the congratulation');
    await shot(T, '3-pozdravlenie');
    await T.locator('.mhn-sheet a', { hasText: 'Создать круг для учениц' }).click(); await wait(3500);
    check(await T.locator('h1', { hasText: 'Круг для учениц' }).count() === 1, 'the form for a teacher');
    check(await T.locator('.sc-chips button').count() === 2, 'only what she was checked for');
    await shot(T, '4-krug', true);
    await T.locator('.cl-name input').fill('Таджвид с нуля');
    await T.locator('.cinv-foot .pri-btn').click(); await wait(5000);
    const o = (await L.q('select code, title, kind, who, join_mode, topic from circle_open where owner = $1', [t.uid]))[0];
    check(o && o.kind === 'study' && o.who === 'sisters' && o.join_mode === 'ask' && o.topic === 'tajwid', `db: open to sisters by request, theme tajwid ${JSON.stringify(o)}`);
    await shot(T, '5-sozdan');
    check(await T.locator('.cinv-made', { hasText: 'Круг открыт' }).count() === 1, '«Круг создан» says that it is open');
    const card = (await L.q("select _lm_open_card(o, $1, '2027-01-02') r from circle_open o where owner = $1", [t.uid]))[0].r;
    check(card.teacher === true && card.tsub.includes('tajwid'), 'the badge is on the circle');
    // approved again with an open circle: other words
    await apply(); await L.q("update teachers set status = 'ok' where uid = $1", [t.uid]);
    check((await L.q("select kind from mh_notices where uid = $1 and seen is null", [t.uid])).map((x) => x.kind).join() === 'teach_on', 'with a circle already: «значок уже стоит»');
  } catch (e) { fails++; console.log('FAIL', e.message); } finally { await br.close(); srv.close(); await L.db.end(); }
  const errs = L.errors.filter((e) => /PAGEERR|teach|mh_/.test(e)); if (errs.length) console.log(errs.slice(0, 8).join('\n'));
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
