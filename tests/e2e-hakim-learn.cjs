// «Хаким учится» (07.12.2026): «Правильно / Ложная тревога» on an alarm → «Почему?» → rule → «Запомнить»; the
// «Навыки» tab (rules, switch, own rule, Claude's lessons and proposal «Принять»); the Monday «Чему я научился».
// Run: lmtest with admin.sql + usage.sql + assistant.sql + push.sql + ga.sql + hakim.sql, npm run build,
// LM_DIST=dist node tests/e2e-hakim-learn.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/hakim-learn/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5197';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
// The consent sheet of a new sign-in (consent.sql is not in this stand) is not what this test is about.
const unsheet = (pg) => pg.evaluate(() => document.querySelectorAll('[role=dialog].em-sheet').forEach((d) => (d.parentElement && d.parentElement !== document.body ? d.parentElement : d).remove())).catch(() => {});
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png', fullPage: true });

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
}

(async () => {
  await L.db.connect();
  await L.db.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`);
  await L.db.query(`delete from hakim_incidents; delete from hakim_reports; update hakim_settings set s = '{"morning":true,"urgent":true}' where id = 1`);
  await L.db.query(`insert into hakim_incidents(k, title, level, info, opened) values
    ('errors', '54 ошибки у людей за час (53 чел.)', 'red', '{"who":"люди видят сломанный экран","sample":"Не загрузился файл · fonts.googleapis.com/css2 · /en/ramadan-2027/"}', now() - interval '70 minutes'),
    ('pg:halal', 'Страница «Халяль-сканер» (/halal): медленно', 'yellow', '{}', now() - interval '20 minutes'),
    ('slow:site', 'Сайт: медленно (4.1 с)', 'quiet', '{"rule":{"id":"r0","t":"Сайт медленный ночью — не тревожить","do":"mute"}}', now() - interval '3 hours')`);
  await L.db.query(`insert into hakim_reports(day, kind, text, data) values
    (current_date, 'morning', 'Ас-саляму алейкум, Ильгиз. Всё работает.', '{"hits":{"r0":4}}'),
    (current_date, 'learn', '**30 ноя – 6 дек.** Тревог: 14, ты отметил 9: правильных 5, ложных 4. Промолчал по правилам: 6.\n\nТочность: 36% → **78%**.', '{}')`);
  await L.db.query(`update hakim_settings set s = s || '{"learn_rules":[{"id":"r0","t":"Сайт медленный ночью — не тревожить","k":"slow:site","m":"","do":"mute","on":true,"at":"2026-12-07T08:00:00Z","src":"owner","from":"Сайт: медленно (4.1 с)"}]}' where id = 1`);
  const srv = L.server(5197);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  await A.addInitScript(() => { try { localStorage.setItem('lm.docs.asked', new Date().toISOString().slice(0, 10)); } catch { /* */ } });
  const asked = [];
  await A.route('**/api/ask', (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op !== 'hakim' || !b.learn) return rt.fulfill({ status: 204 });
    asked.push(b.learn);
    if (b.learn.get) return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ know: [{ at: '2026-12-07', t: 'Новые страницы в моём списке: /news, /privacy, /terms.' }], props: [{ id: 'c-2026-12-07-1', at: '2026-12-07', t: 'Ошибки одного телефона — только жёлтое, без срочного пуша', k: 'errors', m: '', do: 'yellow', why: '«32 ошибки за час» 06.12: один телефон с плохой связью' }] }) });
    if (b.learn.free) return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rule: { t: 'Не тревожь из-за Google Карт в выходные', k: 'maps', m: '', do: 'yellow' } }) });
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rule: { t: 'Ошибки шрифтов Google — не наши, не тревожить', k: 'errors', m: 'fonts.googleapis|gstatic', do: 'mute' } }) });
  });
  await A.route('**/api/push-tick**', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  try {
    await signup(A, 'Ильгиз', 'owner@test.dev');
    await A.goto(BASE + '/app/?go=hakim'); await wait(3000); await unsheet(A);
    await shot(A, '0-open');
    const card = A.locator('.hk-inc.red').first();
    await card.waitFor({ timeout: 8000 });
    ok(await A.locator('.hk-inc', { hasText: 'Сайт: медленно' }).count() === 0, 'an alarm a rule silenced is not shown as an alarm');
    ok(await card.locator('.hkl-ask').count() === 1, '«Я прав?» on the red alarm');
    await card.locator('button', { hasText: 'Ложная тревога' }).click();
    await card.locator('.hkl-chips button', { hasText: 'не наш файл' }).click();
    await card.locator('.hkl-prop b').waitFor({ timeout: 5000 });
    await shot(A, '1-rule');
    ok(asked.some((x) => x.inc && x.inc.k === 'errors' && x.why === 'foreign'), 'Hakim is asked for a rule with the alarm and the reason');
    await card.locator('button', { hasText: 'Запомнить' }).click(); await wait(1500);
    const s1 = (await L.db.query(`select s from hakim_settings where id = 1`)).rows[0].s;
    ok(s1.learn_rules.some((r) => r.k === 'errors' && r.do === 'mute' && r.m.includes('fonts')), 'the rule is saved');
    ok(s1.learn_marks.some((m) => m.k === 'errors' && m.v === 'false' && m.why === 'foreign' && m.rule), 'the mark is saved with its rule');
    ok(s1.morning === true && s1.urgent === true, 'other settings stay');
    await shot(A, '2-after');
    // «Правильно» on the yellow one.
    const y = A.locator('.hk-inc.yellow').first();
    if (await y.count()) {
      await y.locator('button', { hasText: 'Правильно' }).click(); await wait(1000);
      ok(await y.locator('.hkl-done').count() === 1, '«Правильно» is remembered');
    }
    // Reload: the false alarm is gone from the summary.
    await A.goto(BASE + '/app/?go=hakim'); await wait(3000);
    ok(await A.locator('.hk-inc', { hasText: '54 ошибки' }).count() === 0, 'the false alarm leaves «Решить»');
    // Hakim's own room: «Сводка».
    await A.locator('text=Хаким: всё работает').first().click(); await wait(2500);
    ok(await A.locator('.hk-tabs button', { hasText: 'Навыки' }).count() === 1, 'Hakim\'s room is open');
    ok(await A.locator('.hk-inc', { hasText: '54 ошибки' }).count() === 0, 'the false alarm leaves the summary');
    ok(await A.locator('.hkl-week').count() === 1, 'the Monday report shows in the summary on its day');
    await shot(A, '3-summary');
    // «Навыки».
    await A.locator('.hk-tabs button', { hasText: 'Навыки' }).click(); await wait(2000);
    await shot(A, '4-skills');
    ok(await A.locator('.kh-rule').count() === 2, 'two rules in «Навыки»');
    ok(await A.locator('.kh-rule', { hasText: 'сработало 4' }).count() === 1, 'how often a rule worked');
    ok(await A.locator('.hkl-know').count() === 1, 'Claude\'s lesson');
    const p = A.locator('.hkl-prop', { hasText: 'одного телефона' });
    ok(await p.count() === 1, 'Claude\'s proposed rule waits');
    await p.locator('button', { hasText: 'Принять' }).click(); await wait(2000);
    const s2 = (await L.db.query(`select s from hakim_settings where id = 1`)).rows[0].s;
    ok(s2.learn_rules.some((r) => r.id === 'c-2026-12-07-1' && r.src === 'claude') && s2.learn_props['c-2026-12-07-1'] === 'yes', 'accepted: Claude\'s rule works');
    ok(await A.locator('.hkl-tag.c').count() === 1, 'it is marked «Claude»');
    // Switch a rule off.
    await A.locator('.kh-rule .uo-sw').first().click(); await wait(1500);
    const s3 = (await L.db.query(`select s from hakim_settings where id = 1`)).rows[0].s;
    ok(s3.learn_rules[0].on === false, 'a rule can be switched off');
    // Own rule.
    await A.locator('.hkl .kh-ruleadd input').fill('не тревожь из-за карт в выходные');
    await A.locator('.hkl .kh-ruleadd button').click();
    await A.locator('.hkl > .hkl-prop textarea').waitFor({ timeout: 5000 });
    await A.locator('.hkl > .hkl-prop button', { hasText: 'Запомнить' }).click(); await wait(2000);
    const s4 = (await L.db.query(`select s from hakim_settings where id = 1`)).rows[0].s;
    ok(s4.learn_rules.some((r) => r.k === 'maps' && r.src === 'owner'), 'an own rule in his words');
    await shot(A, '5-skills-after');
    // «История сбоев» tells what the rule silenced.
    await A.locator('.hk-tabs button', { hasText: 'Все сервисы' }).click(); await wait(1500);
    ok(await A.locator('.hk-svc', { hasText: 'промолчал по правилу' }).count() >= 1, 'history: «промолчал по правилу»');
    await shot(A, '6-history');
    const errs = L.errors.filter((e) => !/lm_ga|lm_svc|no function/.test(e));
    console.log(errs.length ? `rpc errors: ${errs.join(' | ')}` : 'no rpc errors');
    console.log('ALL OK');
  } catch (e) {
    console.log('✗', e.message); await shot(A, 'fail').catch(() => {});
    console.log(L.errors.slice(-5).join('\n'));
    process.exitCode = 1;
  } finally { await br.close(); srv.close(); await L.db.end(); }
})();
