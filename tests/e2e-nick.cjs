// «Зачем ник» (24.12.2026, src/nickPick.ts, components/NickTake.tsx): the helper offers a free nick in the first-day guide,
// on the first visit to «Круг», in the bubble and before a first post; it is never required.
// Run: lmtest as for e2e-nudges plus posts, user-posts, nikah, nikah-open, then intents and seek; npm run build; LM_DIST=dist node tests/e2e-nick.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/nick/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5199';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
const PG = {};
const nickOf = async (n) => (await L.q(`select nick, gender, sisters_only, findable, name from users where nick = $1`, [n]))[0];

/** An open app without the guide: days = how long ago it was first opened. */
async function start(br, label, o) {
  const pg = PG[label] = await L.phone(br, label);
  await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
  await pg.goto(BASE + '/app/'); await wait(700);
  await pg.evaluate((x) => {
    const at = Date.now() - x.days * 864e5, d = new Date().toISOString().slice(0, 10);
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
    s.settings = { ...(s.settings || {}), name: x.name, me: x.me, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me' };
    localStorage.setItem('qadam.v1', JSON.stringify(s));
    localStorage.setItem('lm.ask', JSON.stringify({ first: at }));
    localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.ai.tipd', JSON.stringify({ d, n: 3 }));
    localStorage.setItem('lm.fb', JSON.stringify({ first: at, asked: [Date.now() - 20 * 864e5], keys: ['d1', 'd3', 'd7'], real: true }));
    if (x.consent !== false) localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    if (x.onb !== undefined) localStorage.setItem('lm.onb', x.onb); else localStorage.setItem('lm.onb', 'done');
  }, o);
  await pg.goto(BASE + '/app/');
  return pg;
}
const tab = (pg, t) => pg.locator('nav.nav button', { hasText: t }).first().click();

(async () => {
  await L.db.connect();
  await L.db.query('delete from users'); await L.db.query('delete from lm_nudges');
  await L.db.query(`insert into users(uid, name, token_hash, nick) values (gen_random_uuid(), 'Другой', 'x', 'timur')`).catch(async () => {
    const c = await L.q(`select column_name from information_schema.columns where table_name = 'users'`); console.log(c.map((x) => x.column_name).join()); });
  const srv = L.server(5199);
  const br = await L.chromium.launch();
  const runs = {
    async bubble() {
      const p = await start(br, 'bubble', { days: 1, name: 'Тимур', me: 'm' });
      await p.locator('.ai-nudge-bt').waitFor({ timeout: 25000 });
      const t = await p.locator('.ai-nudge').innerText(); await shot(p, 'bubble');
      ok(/Взять @timur_almere/.test(t), 'day 2: the nick comes first, @timur is taken so a free one is offered'); 
      await p.locator('.ai-nudge button', { hasText: 'Взять @' }).click();
      await p.locator('.nkt-done').waitFor({ timeout: 8000 }); await wait(400); await shot(p, 'done');
      const u = await nickOf('timur_almere'); ok(u && u.findable === true, 'found by nick from the start'); ok(u && u.gender === 'm' && u.name === 'Тимур', 'one tap: the nick is on the server');
      await p.locator('.nkt-sheet button', { hasText: 'Создать свой круг' }).click(); await wait(1500);
      ok(await p.locator('.cl-setup').count() === 1, '«Создать свой круг» opens the form'); 
      ok(await p.locator('.nkt-line').count() === 0, 'no nick line for someone who has one');
      await p.reload(); await wait(1500); await tab(p, 'Круг'); await wait(3000);
      ok(await p.locator('.nkt-sheet').count() === 0, 'the Circle sheet does not come to someone with a nick');
      const r = await L.q(`select step, status from lm_nudges`); ok(r.some((x) => x.step === 'nick'), 'the reminder is counted');
    },
    async sister() {
      const p = await start(br, 'sister', { days: 0, name: 'Айгуль', me: 'f', consent: false });
      await wait(1200); await tab(p, 'Круг');
      await p.locator('.nkt-sheet').waitFor({ timeout: 9000 }); await wait(900); await shot(p, 'circle-sister');
      const t = await p.locator('.nkt-sheet').innerText();
      ok(/Сестра/.test(t) && /смогут найти все/.test(t) && !/almere/.test(t), 'Марьям talks to a sister, no city in her nick');
      const box = await p.locator('.nkt-sheet').boundingBox(); ok(box.y >= 0, `the sheet fits 844 px (top ${Math.round(box.y)})`);
      await p.locator('.nkt-in input').fill('timur'); await wait(1200);
      ok(/занят/.test(await p.locator('.nkt-in em').innerText()) && await p.locator('.nkt-sheet .pri-btn').isDisabled(), 'a taken nick cannot be taken');
      await p.locator('.nkt-in input').fill('Айгуль'); await wait(300);
      ok(/латиница/.test(await p.locator('.nkt-in em').innerText()), 'Cyrillic: a hint');
      await p.locator('.nkt-in input').fill('umm_yusuf'); await wait(1200);
      await p.locator('.nkt-sheet .pri-btn').click();
      await p.locator('.cs-sheet').waitFor({ timeout: 5000 }); await wait(300); await shot(p, 'consent');
      await p.locator('.cs-sheet .em-later').click(); await wait(500);
      ok(/без согласия/.test(await p.locator('.nkt-msg').innerText()), 'consent refused: said plainly, nothing saved');
      await p.locator('.nkt-sheet .pri-btn').click(); await wait(400);
      for (const c of await p.locator('.cs-sheet input').all()) await c.check();
      await p.locator('.cs-sheet .pri-btn').click(); await p.locator('.nkt-done').waitFor({ timeout: 8000 }); await wait(300); await shot(p, 'done-sister');
      const u = await nickOf('umm_yusuf'); ok(u && u.gender === 'f' && u.sisters_only === false, 'a sister is found by everyone at once');
    },
    async later() {
      const p = await start(br, 'later', { days: 5, name: 'Ислам', me: 'm' });
      await wait(1000); await tab(p, 'Круг'); await p.locator('.nkt-sheet').waitFor({ timeout: 9000 }); await wait(800); await shot(p, 'circle-brother');
      await p.locator('.nkt-later').click(); await wait(300);
      ok(await p.locator('.nkt-sheet').count() === 0, '«Не сейчас» closes the sheet');
      await tab(p, 'Сегодня'); await p.reload(); await wait(800); await tab(p, 'Круг'); await wait(3500);
      ok(await p.locator('.nkt-sheet').count() === 0, 'the sheet comes only once');
      await p.locator('.up-bar-t').click().catch(() => {}); await wait(2000);
      ok(await p.locator('.up-new .nkt-line').count() === 1, 'one line in «Новый пост»'); await shot(p, 'line');
      await p.locator('.up-ta').fill('Альхамдулиллях, хороший день');
      ok(await p.locator('.up-new .up-go').count() === 1, 'the post button is there without a nick');
      await p.locator('.nkt-line button', { hasText: 'Взять @' }).click(); await wait(1500);
      ok(/Твой ник/.test(await p.locator('.nkt-line').innerText()) && await p.locator('.up-ta').inputValue() !== '', 'taken in place, the text stays');
    },
    async queue() {
      const p = await start(br, 'queue', { days: 9, name: 'Умар', me: 'm' });
      await p.evaluate(() => { const o = Date.now() - 4 * 864e5; localStorage.setItem('lm.nudge', JSON.stringify({ asked: [o], later: { nick: o }, seen: { nick: o }, no: [] })); });
      await p.reload(); await p.locator('.ai-nudge-bt').waitFor({ timeout: 25000 });
      ok(/Сохрани аккаунт/.test(await p.locator('.ai-nudge').innerText()), 'after the nick was put off, another step gets its turn');
    },
    async onboard() {
      const p = await start(br, 'onboard', { days: 0, name: 'Билал', me: 'm', onb: '2' });
      await p.locator('.onb-go.wide').click({ timeout: 8000 });
      await p.locator('.onb-nick .nkt-ideas').waitFor({ timeout: 9000 }); await wait(600); await shot(p, 'onboard');
      await p.locator('.onb-nick .pri-btn').click(); await wait(1500); await shot(p, 'onboard-ok');
      ok(!!(await nickOf('bilal')), 'taken in the guide');
      ok(await p.locator('.onb-chips button', { hasText: 'Отправить приглашение' }).count() === 1, 'the guide goes on to the invitation');
    },
    async onboardLater() {
      const p = await start(br, 'onbLater', { days: 0, name: 'Анас', me: 'm', onb: '2' });
      await p.locator('.onb-go.wide').click({ timeout: 8000 });
      await p.locator('.onb-nick .nkt-later').click({ timeout: 9000 }); await wait(500);
      await p.locator('.onb-chips button', { hasText: 'Открыть Круг' }).click(); await wait(4000);
      ok(await p.locator('.nkt-sheet').count() === 0, '«Позже» in the guide: not asked again in the Circle the same day');
    },
  };
  await Promise.all(Object.entries(runs).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log('✗ FAIL', k, e.message.split('\n').slice(0, 3).join(' ')); } }));
  // Whoever took a nick is found by it at once, by anyone and from the ordinary searches of «Круг» (24.12, Ильгиз).
  try {
    const p = await start(br, 'finder', { days: 0, name: 'Юнус', me: 'm', onb: '2' });
    await p.locator('.onb-go.wide').click({ timeout: 8000 });
    await p.locator('.onb-nick .pri-btn:not([disabled])').click({ timeout: 9000 }); await wait(1200);
    await p.locator('.onb-chips button', { hasText: 'Открыть Круг' }).click(); await wait(1500);
    await p.locator('.cf-seg button', { hasText: 'Чаты' }).click(); await wait(600);
    for (const [q, who] of [['bil', 'bilal'], ['@umm_y', 'umm_yusuf']]) {
      await p.locator('.wa-search').fill(q); await wait(1500);
      const t = await p.locator('.nkt-hits').innerText().catch(() => '');
      ok(t.includes('@' + who) && !/Ничего не найдено/.test(await p.locator('.wa-list').innerText()), `«Чаты»: ${q} finds @${who}, no shared circle needed`);
    }
    await shot(p, 'found');
    await p.locator('.nkt-hits .nk-hit').first().click(); await wait(1500); await shot(p, 'person');
    ok(!/Профиль закрыт/.test(await p.locator('body').innerText()) && await p.locator('text=@umm_yusuf').count() > 1, 'a tap opens her profile');
    await L.q(`update users set sisters_only = true where nick = 'umm_yusuf'`);
    await p.reload(); await wait(1500); await tab(p, 'Круг'); await wait(800); await p.locator('.cf-seg button', { hasText: 'Чаты' }).click(); await p.locator('.wa-search').fill('umm_y'); await wait(1500);
    ok(await p.locator('.nkt-hits').count() === 0, 'after she chose «только сёстры» a brother does not find her');
    // supabase/sisters-visible.sql: those who were closed are opened once and told so
    await L.db.query('drop table if exists lm_opened cascade');
    const sql = require('fs').readFileSync(__dirname + '/../supabase/sisters-visible.sql', 'utf8');
    await L.db.query(sql);
    const sis = PG.sister; await sis.reload(); await sis.locator('.nkt-sheet').waitFor({ timeout: 9000 }); await wait(500); await shot(sis, 'opened');
    ok(/могут найти все/.test(await sis.locator('.nkt-sheet').innerText()) && (await nickOf('umm_yusuf')).sisters_only === false, 'the SQL opens her, and she is told');
    await sis.locator('.nkt-sheet .ghost-btn').click(); await wait(1000);
    ok((await nickOf('umm_yusuf')).sisters_only === true && await sis.locator('.nkt-sheet').count() === 0, '«Оставить только сестёр» closes it again');
    await L.db.query(sql);
    ok((await nickOf('umm_yusuf')).sisters_only === true, 'running the SQL again does not undo her choice');
    await sis.reload(); await wait(4000); ok(await sis.locator('.nkt-sheet').count() === 0, 'told only once');
    // «Находить меня по нику» switched off (24.12): the profile says so and one tap brings the search back
    await L.q(`update users set findable = false where nick = 'umm_yusuf'`);
    await L.q(`update users set sisters_only = false where nick = 'umm_yusuf'`);
    await sis.goto(BASE + '/app/?go=me'); await sis.locator('.nkt-hidden').waitFor({ timeout: 9000 }); await wait(500); await shot(sis, 'hidden');
    const look = async () => { await p.reload(); await wait(1500); await tab(p, 'Круг'); await wait(800); await p.locator('.cf-seg button', { hasText: 'Чаты' }).click(); await p.locator('.wa-search').fill('umm_y'); await wait(1500); return p.locator('.nkt-hits').count(); };
    ok(await look() === 0, 'hidden: nobody finds her');
    await sis.locator('.nkt-hidden button').click(); await wait(1500);
    ok(await sis.locator('.nkt-hidden').count() === 0 && await look() === 1, '«Включить»: the line goes and she is found at once');
  } catch (e) { bad++; console.log('✗ FAIL finder', e.message.split('\n').slice(0, 3).join(' ')); }
  console.log(L.errors.filter((e) => !/lm_\w+: (function|relation)/.test(e)).slice(0, 12).join('\n'));
  await br.close(); srv.close(); await L.db.end();
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();
