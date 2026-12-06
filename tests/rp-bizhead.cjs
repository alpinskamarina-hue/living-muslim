// Repro 06.12: header target button in a circle chat opened a blank screen with only «Ссылка».
const L = require('./e2e-lib.cjs');
const BASE = 'http://localhost:5191';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(900); };
async function signup(pg, name, email) {
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(name); await f.locator('input[name=email]').fill(email);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 }); await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click(); await pg.waitForURL('**/app/**', { timeout: 8000 }); await wait(2500);
}
const covered = (pg) => pg.evaluate(() => { const e = document.elementFromPoint(195, 420); return e && e.closest('.sh-btn') ? 'SHARE BUTTON COVERS SCREEN' : 'ok'; });
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5191); const br = await L.chromium.launch();
  const kinds = [['Бизнес', 'biz'], ['Семья', 'family'], ['Друзья', 'friends']];
  let i = 0;
  for (const [label, k] of kinds) {
    i++;
    const A = await L.phone(br, 'A' + i);
    await signup(A, 'Насим', `n${i}@test.dev`);
    await nav(A, 'Круг'); await A.locator('button', { hasText: 'Я брат' }).click(); await wait(800);
    await A.locator('button', { hasText: 'Создать свой' }).click(); await wait(1000);
    const kb = A.locator('button', { hasText: label }); if (!(await kb.count())) { console.log('no kind', label); continue; }
    await kb.first().click();
    const t = A.locator('.cl-name input'); if (await t.count()) await t.fill('Ria Group');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(3000);
    console.log(label, 'after create:', await covered(A));
    const code = JSON.parse(await A.evaluate(() => localStorage.getItem('lm.cloud'))).circle;
    const B = await L.phone(br, 'B' + i); await signup(B, 'Maxim', `m${i}@test.dev`);
    await B.goto(`${BASE}/app/?c=${code}&n=x&k=${k}`); await wait(2500); await nav(B, 'Круг');
    const j = B.locator('button', { hasText: /Вступить|Присоединиться/ }); if (await j.count()) { await j.first().click(); await wait(2500); }
    await A.reload(); await wait(3000); await nav(A, 'Круг'); await wait(1200);
    const ch = A.locator('button', { hasText: 'Чаты' }); if (await ch.count()) { await ch.first().click(); await wait(800); }
    const r = A.locator('.wa-row', { hasText: 'Ria' }); if (await r.count()) { await r.first().click(); await wait(2000); }
    await A.screenshot({ path: `/tmp/rp/${k}-chat.png` });
    console.log(label, 'profile strip in chat:', await A.locator('.me-bar').isVisible(), 'head top:', Math.round((await A.locator('.wa-head').boundingBox()).y));
    console.log(label, 'chat, header buttons:', await A.locator('.wa-hbtn').count(), await covered(A));
    await A.locator('.wa-hbtn').first().click(); await wait(1500);
    console.log(label, 'profile strip in info:', await A.locator('.me-bar').isVisible());
    await A.screenshot({ path: `/tmp/rp/${k}-panel.png` });
    console.log(label, 'after target:', await A.locator('.wa-info').count() ? 'Данные круга open' : 'NO PANEL', await covered(A));
    await A.evaluate(() => window.scrollTo(0, 0)); await wait(300); await A.screenshot({ path: `/tmp/rp/${k}-panel-top.png` });
  }
  { const A = (await br.contexts())[0].pages()[0]; await A.goBack(); await wait(800); await A.goBack(); await wait(1200); await A.screenshot({ path: '/tmp/rp/list.png' }); console.log('list, profile strip visible:', await A.locator('.me-bar').isVisible()); }
  console.log(L.errors.slice(0, 10));
  await br.close(); srv.close(); process.exit(0);
})().catch((e) => { console.error(e); console.log(L.errors.slice(0,10)); process.exit(1); });
