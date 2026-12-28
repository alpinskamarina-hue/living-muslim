// «Мухтасиб утверждает анкеты никаха» (supabase/nikah-mh.sql, components/Nikah.tsx NkCheck, AdminMuhtasib «Анкеты»):
// a sister's profile waits «на проверке», then «поправь одно» with the fix and the notice, then «одобрена»;
// the owner sees «Анкеты» in Мухтасиб's room and the rules «можно / нельзя / к Ильгизу», edits one.
// Needs lmtest with all supabase/*.sql (nikah-mh.sql last). Run: npm run build, then
// LM_DIST=$PWD/dist NODE_PATH=/tmp/nm/node_modules node tests/e2e-nikah-mh.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/nikah-mh/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5211, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });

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
  for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
}
const me = async (pg) => JSON.parse(await pg.evaluate(() => localStorage.getItem('lm.cloud')));
const agreed = (pg) => pg.context().addInitScript(() => { try { if (!localStorage.getItem('lm.docs')) localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); } catch (e) { /* */ } });
async function openNikah(pg) {
  await pg.goto(BASE + '/app/?go=me'); await wait(2500);
  for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
  const b = pg.locator('button, a', { hasText: /^\s*(💍\s*)?Никах/ }).first();
  await b.scrollIntoViewIfNeeded().catch(() => {});
  await b.click();
  await wait(1500);
}

(async () => {
  await L.db.connect();
  await L.q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  await L.q("update mh_cfg set cfg = '{\"hired\": true}'::jsonb");
  await L.q('update mh_notices set seen = now()');   // notices of earlier runs are read
  await L.q('update nikah_profiles set active = false, mh_hold = false');   // other tests' profiles out of the way
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const S = await L.phone(br, 'S'); await agreed(S);
    if (process.env.DBG) S.on('response', async (r) => { if (/lm_nikah_me\b/.test(r.url())) console.log('ME', (await r.text().catch(() => '?')).slice(0, 160)); });
    await signup(S, 'Аиша', `aisha-mh-${Date.now()}@test.dev`);
    const s = await me(S);
    check(Boolean(s?.uid), 'the sister has an account');
    await L.q("update users set gender = 'f' where uid = $1", [s.uid]);
    await L.q(`insert into nikah_profiles(uid, gender, data, about, active, open, self_wali, lat, lng, consent)
      values ($1, 'f', '{"age":"26","city":"Роттердам","country":"NL","prayer":"5","name":"Аиша"}', 'Учусь на медсестру, люблю готовить, мой номер +31 612345678', true, true, true, 51.9, 4.5, now())
      on conflict (uid) do update set about = excluded.about, data = excluded.data, active = true, open = true, mh_hold = false, updated = now()`, [s.uid]);
    await openNikah(S);
    await S.locator('.nkm').first().waitFor({ timeout: 6000 }).catch(async () => { await shot(S, '0-debug'); });
    check(await S.locator('.nkm', { hasText: 'Анкета на проверке' }).count() === 1, '«Анкета на проверке» with the steps');
    await S.locator('.nkm').scrollIntoViewIfNeeded(); await shot(S, '1-wait');

    // the round returns it for a fix
    const sc = (await L.q("select lm_mh_scan('S') r"))[0].r;
    const it = sc.nikah.find((x) => x.who === s.uid);
    await L.q("select lm_mh_put('S', $1::jsonb)", [JSON.stringify([{ src: 'nikah', ref: it.ref, who: s.uid, label: 'contact', sev: 'auto', status: 'auto', note: 'телефон',
      fix: 'убери из текста контакты (телефон): вали и ты получите их после «да» с обеих сторон.', ctx: { g: 'f', fix_en: 'remove the phone' }, act: 'hold' }])]);
    await S.goto(BASE + '/app/?mh=1'); await wait(2500);
    check(await S.locator('.mhn-sheet', { hasText: 'Поправь одно' }).count() === 1, 'the notice «Поправь одно, и анкету покажем» with «Исправить анкету»');
    await shot(S, '2-notice-fix');
    await S.locator('.mhn-sheet button', { hasText: 'Позже' }).click(); await wait(500);
    await openNikah(S);
    check(await S.locator('.nkm-fix .nkm-what', { hasText: 'убери из текста контакты' }).count() === 1, '«Мой никах»: what to fix and «Исправить анкету»');
    await S.locator('.nkm').scrollIntoViewIfNeeded(); await shot(S, '3-fix');

    // she fixes it, he approves
    await L.q("update nikah_profiles set about = 'Учусь на медсестру, люблю готовить', updated = now() + interval '2 seconds' where uid = $1", [s.uid]);
    const sc2 = (await L.q("select lm_mh_scan('S') r"))[0].r;
    const it2 = sc2.nikah.find((x) => x.who === s.uid);
    await L.q("select lm_mh_put('S', $1::jsonb)", [JSON.stringify([{ src: 'nikah', ref: it2.ref, who: s.uid, label: 'ok', sev: 'auto', status: 'auto', note: 'ok', ctx: { g: 'f', name: 'Аиша', data: { age: '26', city: 'Роттердам' } }, act: 'approve' }])]);
    await S.goto(BASE + '/app/?mh=1'); await wait(2500);
    check(await S.locator('.mhn-sheet', { hasText: 'Анкета одобрена' }).count() === 1, 'the notice «Анкета одобрена»');
    await shot(S, '4-notice-ok');
    await S.locator('.mhn-sheet button', { hasText: 'Позже' }).click(); await wait(500);
    await openNikah(S);
    check(await S.locator('.nkm').count() === 0 && await S.locator('.la-nav').count() === 1, 'approved: no check box in Никах');

    // an owner case for «Решить» + the room
    await L.q(`insert into mh_items(src, ref, who, label, sev, status, note, propose, ctx) values ('nikah', 'e2e:1', $1, 'fake', 'wait', 'wait',
      'Похоже на фейк: это фото уже есть на другой анкете. Анкету не показываю, сам не отказываю.', 'fake',
      '{"g":"f","name":"","data":{"age":"24","city":"Роттердам"},"checks":[{"ok":"yes","t":"Контактов и ссылок нет"},{"ok":"yes","t":"Пол совпадает с профилем"},{"ok":"no","t":"Это же фото есть на другой анкете"}]}') on conflict do nothing`, [s.uid]);
    const O = await L.phone(br, 'O'); await agreed(O);
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=muhtasib_nk'); await wait(3500);
    await O.locator('.mh-nk-tabs button', { hasText: 'Проверки' }).click(); await wait(500);
    check(await O.locator('.mh-nk-kv').count() === 1, 'Штаб → Мухтасиб → «Анкеты»: the counts');
    check(await O.locator('.mh-nkrow').count() >= 3, 'the list of decisions');
    await shot(O, '5-room-list');
    await O.locator('.mh-nk-tabs button', { hasText: /^Правила/ }).click(); await wait(500);
    check(await O.locator('.mh-nkr').count() === 3, 'three lists of rules');
    await shot(O, '6-rules');
    await O.locator('.mh-nkr.y li > button').first().click();
    await O.locator('.mh-nkr.y textarea').fill('Контакты: телефон, почта, ник, мессенджеры, ссылки, адрес мечети с именем имама');
    await O.locator('.mh-nkr.y button[type=submit]', { hasText: 'Сохранить' }).click(); await wait(1200);
    const cfg = (await L.q('select cfg from mh_cfg'))[0].cfg;
    check(/имама/.test(JSON.stringify(cfg.nk_rules?.no || [])) && cfg.nk_rules.yes.length === 4, 'the owner edits a rule, the rest stays');
    await O.locator('.hk-tabs button', { hasText: 'Очереди' }).first().click(); await wait(800);
    check(await O.locator('.mh-card', { hasText: 'Похоже на фейк' }).count() >= 1, 'the doubtful profile waits in the queue with «Не показывать (фейк)»');
    await O.locator('.mh-card', { hasText: 'Похоже на фейк' }).first().scrollIntoViewIfNeeded(); await shot(O, '7-owner-card');
  } catch (e) { console.log('  ✗ stopped:', e.message); fails++; } finally {
    await br.close(); srv.close();
    console.log(L.log.filter((x) => /nikah/.test(x)).slice(-8).join('\n'));
    const bad = L.errors.filter((e) => !/favicon|ERR_|net::|Failed to fetch|status of 404|kz_alerts/.test(e));
    if (bad.length) { console.log('errors:'); bad.slice(0, 10).forEach((e) => console.log('  ', e)); }
    console.log(fails ? `FAILED ${fails}` : 'ALL OK');
    await L.db.end();
    process.exit(fails ? 1 : 0);
  }
})();
