// «1 действие = 3 часа» on the screen (26.12.2026, src/rewards.ts, components/Rewards.tsx): the sheet after the first nick, the
// short line later, «Мои часы», «Сервисы», opening a service for days, a friend by a link, the badge.
// Run on a NEW database with reward-days.sql (deletes nothing): npm run build; LM_DB=<name> LM_DIST=dist node tests/e2e-reward-days.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/reward/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT || 5201), BASE = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const DARK = process.env.LM_THEME === 'dark';
const shot = async (pg, n) => { await wait(400); await pg.screenshot({ path: OUT + n + (DARK ? '-dark' : '') + '.png' }); };

async function start(br, label, o) {
  const pg = await L.phone(br, label);
  await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
  await pg.goto(BASE + '/app/'); await wait(500);
  await pg.evaluate((x) => {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
    s.settings = { ...(s.settings || {}), name: x.name, me: x.me, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', theme: x.dark ? 'dark' : 'light' };
    localStorage.setItem('qadam.v1', JSON.stringify(s));
    localStorage.setItem('lm.ask', JSON.stringify({ first: Date.now() }));
    localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.ai.tipd', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: 3 }));
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.onb', 'done');
  }, { ...o, dark: DARK });
  await pg.goto(BASE + '/app/' + (o.q || ''));
  return pg;
}
const tab = (pg, t) => pg.locator('nav.nav button', { hasText: t }).first().click();
/** Takes a nick on the first visit to «Круг». */
async function nick(pg, n) {
  await wait(1000); await tab(pg, 'Круг');
  await pg.locator('.nkt-sheet .nkt-in input').waitFor({ timeout: 9000 });
  await pg.locator('.nkt-in input').fill(n); await wait(1200);
  await pg.locator('.nkt-sheet .pri-btn').click();
}
const leftOf = async (n) => Number((await L.q(`select _lm_reward_hours(uid) l from users where nick = $1`, [n]))[0]?.l);

(async () => {
  await L.db.connect();
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const p = await start(br, 'ilyas', { name: 'Ильяс', me: 'm', q: '?store=pay' });
    await nick(p, 'ilyas');
    await p.locator('.rwd-sheet').waitFor({ timeout: 9000 }); await shot(p, '1-first');
    const t = await p.locator('.rwd-sheet').innerText();
    ok(/Часы твои, Ильяс/.test(t) && /@ilyas/.test(t) && /Часы не сгорают/.test(t), 'after the first nick: whose day it is and what for');
    ok(await p.locator('.nkt-done').count() === 0, 'one sheet, not two');
    ok((await p.locator('.rwd-sheet').boundingBox()).y >= 0, 'the sheet fits');
    await p.locator('.rwd-sheet .nkt-later').click(); await wait(400);
    ok(await p.locator('.rwd-sheet').count() === 0, '«Позже» closes it');

    await p.goto(BASE + '/app/?go=days'); await p.locator('.rwd-hero').waitFor({ timeout: 9000 }); await wait(1800); await shot(p, '3-days');
    const d = await p.locator('.rwd').innerText();
    ok(/3 часа/.test(d) && !/1 день/.test(d) && /Вступить в круг/.test(d) && !/Взять ник/.test(d), 'a direct link opens «Мои часы»: the nick is done, the circle is next');
    ok(await p.locator('.rwd-sheet').count() === 0, 'not explained twice');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways');
    await p.locator('.rwd-more').first().click(); await wait(300);
    ok(await p.locator('button.rwd-st').count() === 8, 'eight steps wait');
    ok(/Когда часы засчитываются/.test(d) && /только открыл ссылку, часов пока нет/.test(d), 'the rule about a friend is written');
    await p.locator('.rwd-rule').scrollIntoViewIfNeeded(); await shot(p, '3-rules');
    await p.locator('button.rwd-st', { hasText: 'Поставить на телефон' }).click(); await wait(700);
    ok(await p.locator('[role=dialog], .sheet').count() > 0, 'a step opens its own place'); await shot(p, '3-install');

    // a circle and a message, made on the server as another screen would; the app asks when told
    const u = (await L.q(`select uid from users where nick = 'ilyas'`))[0].uid;
    await p.goto(BASE + '/app/'); await wait(2500); await tab(p, 'Круг'); await wait(1000);
    await L.q(`insert into circles(code, owner) values ('TESTRW', $1)`, [u]);
    await L.q(`insert into members(code, uid) values ('TESTRW', $1)`, [u]);
    await L.q(`with n as (insert into users(uid, name, token_hash) values (gen_random_uuid(), 'Сосед', 'x') returning uid) insert into members(code, uid) select 'TESTRW', uid from n`);
    await p.evaluate(() => window.dispatchEvent(new Event('lm:did')));
    await p.locator('.rwd-toast').waitFor({ timeout: 8000 }); await shot(p, '2-toast');
    ok(/\+3 часа за круг/.test(await p.locator('.rwd-toast').innerText()) && /6 часов/.test(await p.locator('.rwd-toast').innerText()), 'the second day: one line');
    ok((await p.locator('.rwd-toast').boundingBox()).height < 90 && (await p.locator('.rwd-toast .ai-face').first().boundingBox()).width < 45, 'the face keeps its size');
    await wait(7500); ok(await p.locator('.rwd-toast').count() === 0, 'it goes away by itself');

    // «Сервисы»: the strip and opening for days
    await tab(p, 'Сервисы'); await wait(1500);
    const strip = p.locator('.rwd-strip');
    if (!await strip.count()) await p.locator('button', { hasText: /^Премиум/ }).first().click().catch(() => {});
    await wait(800); ok(await strip.count() === 1, 'the strip in «Сервисы»'); await strip.scrollIntoViewIfNeeded().catch(() => {}); await shot(p, '5-services');

    // the friend: comes by the link, takes a nick; the day waits for the account and the first step
    await L.q(`insert into lm_refs(uid, code) values ($1, 'ilyas77')`, [u]);
    const b = await start(br, 'bilal', { name: 'Билал', me: 'm' });
    await b.evaluate(() => localStorage.setItem('lm.ref.came', JSON.stringify({ c: 'ilyas77', s: 'app', d: '2026-12-26' })));
    await b.reload(); await nick(b, 'bilal');
    await b.locator('.rwd-sheet').waitFor({ timeout: 9000 }); await b.locator('.rwd-sheet .nkt-later').click();
    ok(await leftOf('bilal') === 3 && await leftOf('ilyas') === 6, 'a nick alone: no day for the invitation yet, to either');
    await b.goto(BASE + '/app/?go=days'); await b.locator('.rwd-warn[role=note]').waitFor({ timeout: 9000 }); await shot(b, '7-waits');
    ok(/Ильяс зовёт тебя сюда.*Сохрани аккаунт/s.test(await b.locator('.rwd-warn[role=note]').innerText()), 'the friend sees what is left to do');
    await L.q(`with a as (insert into auth.users(id, email) values (gen_random_uuid(), 'b@example.test') returning id) update users set auth_id = (select id from a) where nick = 'bilal'`);
    await L.q(`insert into members(code, uid) select 'TESTRW', uid from users where nick = 'bilal'`);
    await b.goto(BASE + '/app/'); await b.locator('.rwd-toast').waitFor({ timeout: 12000 }); await shot(b, '7-invited');
    ok(await leftOf('bilal') === 12, 'the account, the circle and the invitation: nine more hours');
    ok(await leftOf('ilyas') === 9, 'the one who invited has three more');
    await p.goto(BASE + '/app/'); await p.locator('.rwd-sheet').waitFor({ timeout: 12000 }); await shot(p, '7-friend');
    ok(/Билал уже здесь/.test(await p.locator('.rwd-sheet').innerText()), '«Билал уже здесь»');
    await p.locator('.rwd-sheet .nkt-later').click(); await wait(300);

    // the profile: the row and the badge
    await p.goto(BASE + '/app/?tab=profile'); await wait(2500); await shot(p, '8-profile');
    ok(await p.locator('.menu-row', { hasText: 'Мои часы' }).count() === 1 && /9 часов в запасе/.test(await p.locator('.menu-row', { hasText: 'Мои часы' }).innerText()), 'the row in the profile');
    ok(/№ 1 из 1000/.test(await p.locator('.rwd-first').innerText().catch(() => '')), 'the badge with the number');

    // spending
    await p.goto(BASE + '/app/'); await wait(1500); await tab(p, 'Сервисы'); await wait(1200);
    ok(await L.q(`select 1 from lm_reward_spent`).then((r) => !r.length), 'nothing is spent by itself');
    await spend(p);
  } catch (e) { bad++; console.log('✗ FAIL', e.message.split('\n').slice(0, 4).join(' ')); }
  console.log(L.errors.filter((e) => !/lm_\w+: (function|relation)/.test(e)).slice(0, 12).join('\n'));
  await br.close(); srv.close(); await L.db.end();
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();

async function spend(p) {
  if (!await p.locator('.rwd-strip').count()) await p.locator('button', { hasText: /^Премиум/ }).first().click().catch(() => {});
  await wait(600);
  await p.getByText('Питание', { exact: true }).first().click(); await wait(900); await shot(p, '6-service');
  if (!await p.locator('.rwd-spend').count()) { await p.locator('.svs-cta .svs-b2').click({ timeout: 3000 }).catch(() => {}); await wait(900); }
  await p.locator('.rwd-spend').waitFor({ timeout: 6000 }); await p.locator('.rwd-spend').scrollIntoViewIfNeeded(); await shot(p, '6-spend');
  ok(/В запасе 9 часов/.test(await p.locator('.rwd-spend').innerText()) && /Останется/.test(await p.locator('.rwd-spend').innerText()), 'the plans offer my days first');
  await p.locator('.rwd-num button').first().click(); await p.locator('.rwd-spend .svs-b1').click(); await wait(2500); await shot(p, '6-opened');
  ok(await p.locator('.svs-pay .svs-opt').count() === 0, 'after that nobody is asked to pay');
  const g = await L.q(`select svc, until between now() + interval '5 hours' and now() + interval '6 hours' t from svc_grants where source like 'days:%'`);
  ok(g.length === 1 && g[0].svc === 'food' && g[0].t && await leftOf('ilyas') === 3, 'six hours open the service, three are left');
}
