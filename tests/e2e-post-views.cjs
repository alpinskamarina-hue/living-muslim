// «Видели» counts a post only when it stood on the screen, and only for people (src/posts.ts postSaw, supabase/post-views.sql).
// Run: lmtest with supabase/*.sql incl. post-views.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-post-views.cjs
const L = require('./e2e-lib.cjs');
const PORT = 5211, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
async function open(br, label, robot) {
  const pg = await L.phone(br, label);
  if (!robot) await pg.addInitScript(() => { const u = navigator.userAgent.replace('Headless', ''); Object.defineProperty(navigator, 'webdriver', { get: () => false }); Object.defineProperty(navigator, 'userAgent', { get: () => u }); });
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(label);
  await f.locator('input[name=email]').fill(`${label.toLowerCase()}@test.dev`);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 });
  await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click();
  await pg.waitForURL('**/app/**', { timeout: 8000 });
  await wait(2500);
  for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
  await pg.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(1500);
  const g = pg.locator('.oc-gender button', { hasText: 'Я брат' }); if (await g.count()) { await g.first().click(); await wait(1000); }
  await pg.locator('.ps-card').first().waitFor({ timeout: 8000 });
  return pg;
}
const seen = async () => (await L.q('select id, views from circle_posts where code is null order by at desc')).map((r) => r.views);
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
  await L.db.query('truncate auth.users cascade');
  await L.db.query(`insert into circle_posts(code, body, by_k, vis, who, at) select null, 'Пост ' || i || chr(10) || repeat('Слова поста для людей. ', 30), 'katiba', 'public', 'all', now() - i * interval '1 hour' from generate_series(1, 9) i`);
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    await open(br, 'Robot', true); await wait(5000);
    ok((await seen()).every((v) => v === 0), 'an automated browser adds nothing');
    const A = await open(br, 'Rustam', false); await wait(5000);
    const v = await seen();
    ok(v[0] === 1, 'the post on the screen is seen');
    ok(v.slice(5).every((x) => x === 0), `the ones below the screen are not (${v.join(' ')})`);
    await A.locator('.ps-card', { hasText: 'Пост 9' }).evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(5000);
    const w = await seen();
    ok(w[8] === 1 && w.some((x) => x === 0), `scrolled to the last one: it is seen, the skipped ones are not (${w.join(' ')})`);
    await A.reload(); await wait(2500); await A.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(5000);
    ok(Math.max(...await seen()) === 1, 'the same person again: no second view');
    console.log(`all ${n} ok`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await br.close(); srv.close(); await L.db.end(); }
})();
