// Laptop / tablet layout (07.12.2026): Today, Goals and Круг (WhatsApp Web split) at 1440, 1100, 834 and 390 px.
// Run: local Postgres lmtest (see e2e-chat.cjs), npm run build, LM_DIST=dist node tests/rp-desk.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.OUT || __dirname + '/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5193';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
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
}
// «Подтверди согласие» (PR #196) covers the screen for a new account: tick both and go on.
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
const nav = async (pg, t) => { await consent(pg); await pg.locator('nav.nav > button', { hasText: t }).first().click(); await wait(1200); await consent(pg); };
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5193);
  const br = await L.chromium.launch();
  try {
    const A = await L.phone(br, 'A');
    await signup(A, 'Ильгиз', 'ilgiz@test.dev');
    await nav(A, 'Круг');
    await A.locator('[role=tab]', { hasText: 'Создать свой' }).click({ timeout: 8000 }); await wait(800);
    await A.locator('button', { hasText: 'Братья' }).first().click();
    const t = A.locator('input[placeholder^="Например"]'); if (await t.count()) await t.fill('Утренний Коран');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(2500);
    const code = JSON.parse(await A.evaluate(() => localStorage.getItem('lm.cloud'))).circle;
    const B = await L.phone(br, 'B');
    await signup(B, 'Тимур', 'timur@test.dev');
    await B.goto(`${BASE}/app/?c=${code}&n=${encodeURIComponent('Утренний Коран')}&k=brothers`); await wait(2500);
    await nav(B, 'Круг');
    const jb = B.locator('button', { hasText: /Вступить|Присоединиться/ });
    if (await jb.count()) { await jb.first().click(); await wait(2500); }
    if (!(await B.locator('.cc-in textarea').count())) {
      const seg = B.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await seg.count()) { await seg.click(); await wait(800); }
      const r = B.locator('.wa-row'); if (await r.count()) { await r.first().click(); await wait(1500); }
    }
    for (const m of ['Ас-саляму алейкум! Сделал 2 страницы после Фаджра', 'Завтра разбираем суру Аль-Мульк, кто с нами?']) {
      await B.locator('.cc-in textarea').fill(m); await B.locator('.cc-send').click(); await wait(900);
    }
    // A on a laptop
    for (const [w, h, n] of [[1440, 900, 'd'], [1100, 760, 'd2'], [834, 1112, 't'], [390, 844, 'p']]) {
      await A.setViewportSize({ width: w, height: h });
      await A.goto(BASE + '/app/'); await wait(2500); await consent(A);
      await A.screenshot({ path: `${OUT}${n}-today.png` });
      await nav(A, 'Цели'); await A.screenshot({ path: `${OUT}${n}-goals.png` });
      await nav(A, 'Круг'); await A.screenshot({ path: `${OUT}${n}-circle.png` });
      const seg = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await seg.count()) { await seg.click(); await wait(800); }
      await A.screenshot({ path: `${OUT}${n}-circle2.png` });
      const row = A.locator('.wa-row'); if (await row.count()) { await row.first().click(); await wait(1500); }
      const c2 = A.locator('.cc-tabs button', { hasText: 'Чат' }); if (await c2.count()) { await c2.click(); await wait(800); }
      await A.screenshot({ path: `${OUT}${n}-chat.png` });
      const feedTab = A.locator('.cf-seg [role=tab]', { hasText: 'Лента' }); if (await feedTab.count()) { await feedTab.first().click(); await wait(1200); }
      await A.screenshot({ path: `${OUT}${n}-feed.png` });
      const chatsTab = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await chatsTab.count()) { await chatsTab.first().click(); await wait(1200); }
      await A.screenshot({ path: `${OUT}${n}-chats-again.png` });
      await nav(A, 'Развитие'); await A.screenshot({ path: `${OUT}${n}-practice.png` });
      await nav(A, 'Сервисы'); await A.screenshot({ path: `${OUT}${n}-services.png` });
      await nav(A, 'Сегодня');
      const add = A.locator('.fab'); if (await add.count()) { await add.click(); await wait(800); await A.screenshot({ path: `${OUT}${n}-sheet.png` }); await A.keyboard.press('Escape'); }
    }
    say('errors:', L.errors.slice(0, 12));
  } finally { await br.close(); srv.close(); await L.db.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
