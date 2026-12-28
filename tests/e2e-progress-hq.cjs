// «Идёт сейчас» в Штабе (шаг 3 прогресса, 09.12.2026): a reel being shot (≈ bar + steps), a task Claude is coding,
// Кутуби sorting books «X из N» (the server is faked and slow), the pill keeps it when the owner leaves the room.
// Needs lmtest with admin.sql, safir.sql, kutubi.sql, rashid.sql. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-progress-hq.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.OUT || __dirname + '/shots/progress-hq/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5197, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n) => pg.screenshot({ path: OUT + 'hq-' + n + '.png' });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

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
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from safir_items');
  await L.q('delete from kutubi_books');
  await L.q(`insert into safir_cfg(id, cfg) values (1, '{"hired":true,"budget":15}') on conflict (id) do update set cfg = excluded.cfg, st = '{}'::jsonb`);
  await L.q(`insert into kutubi_cfg(id, cfg) values (1, '{"hired":true}') on conflict (id) do update set cfg = excluded.cfg, st = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team');
  await L.q(`insert into safir_items(week, at, kind, plats, topic, idea, src, link, model, dur, est, status, script, media) values
    (current_date, now() + interval '2 hours', 'reel', '{ig,yt,tg}', 'Утро пятницы', 'Мечеть на рассвете.', 'svc', '/prayer', 'google/veo-3.1-lite-generate-001', 8, 0.32, 'shoot',
     '{"title":"Утро пятницы","hook":"Пятница начинается до рассвета","video_prompt":"mosque at dawn","caption":"…"}',
     jsonb_build_object('job', jsonb_build_object('model', 'google/veo-3.1-lite-generate-001', 'at', (now() - interval '3 minutes 40 seconds')::text, 'est', 0.32)))`);
  const now = new Date().toISOString();
  await L.q(`insert into rashid_kv(k, v) values ('tasks', $1::jsonb) on conflict (k) do update set v = excluded.v`, [JSON.stringify({ list: [{ id: 't1', to: 'hakim', t: 'Кнопка в Корзине', why: '', st: 'took', at: now, sent: now, took: now, from: 'board', code: true, pr: { n: 1, url: 'https://github.com/x/y/pull/1', st: 'build' } }] })]);
  for (let i = 1; i <= 12; i++) await L.q(`insert into kutubi_books(src, title, status, shelf, lic) values ('tg', $1, 'ok', 'mine', 'free')`, [`kniga_${i}.pdf`]);
  const server = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    O.on('pageerror', (e) => console.log('pageerror', e.message));
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'kutubi' || b.act !== 'sort') return rt.fulfill({ status: 204 });
      await wait(4000);
      const rows = await L.q('select id, title from kutubi_books where sorted is null order by id limit $1', [b.max || 6]);
      for (const r of rows) await L.q(`update kutubi_books set sorted = now(), title = $2, topic = 'iman' where id = $1`, [r.id, r.title.replace(/^kniga_(\d+)\.pdf$/, 'Книга $1')]);
      const left = Number((await L.q('select count(*) n from kutubi_books where sorted is null'))[0].n);
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ n: rows.length, left, last: rows.length ? rows[rows.length - 1].title.replace(/^kniga_(\d+)\.pdf$/, 'Книга $1') : '' }) });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await consent(O);
    await O.goto(BASE + '/app/?go=safir'); await wait(4000); await consent(O);
    const pill = O.locator('.hqr-pill');
    check(await pill.count() === 1, 'pill «Идёт» in the Штаб header');
    console.log('  pill:', (await pill.first().innerText().catch(() => '')).replace(/\s+/g, ' '));
    check(await O.locator('.sf-row-bar .prg.est').count() === 1, 'reel row: ≈ bar under the line');
    await shot(O, '1-safir');
    await O.locator('.sf-shoot .sfp-row').first().click(); await wait(800);
    const sh2 = O.locator('.sf-shot-run');
    if (await sh2.count()) { await sh2.first().scrollIntoViewIfNeeded(); console.log('  shoot:', (await sh2.first().innerText()).replace(/\s+/g, ' | ')); }
    check(await sh2.count() === 1, 'reel opened: steps + ≈ bar');
    await shot(O, '1b-safir-open');
    await pill.first().click(); await wait(800);
    console.log('  sheet:', (await O.locator('.hqr-sheet').innerText().catch(() => '')).replace(/\s+/g, ' | '));
    check(await O.locator('.hqr-row').count() === 2, 'sheet: the reel and Claude\'s task');
    await shot(O, '2-sheet');
    await O.locator('.tpz-shade').click(); await wait(300);
    await O.goto(BASE + '/app/?go=kutubi'); await wait(4000); await consent(O);
    const sortBtn = O.locator('button', { hasText: 'Разложить по полкам' });
    check(await sortBtn.count() === 1, 'Кутуби: «Разложить по полкам · 12»');
    await sortBtn.first().click(); await wait(3500);
    const bar = O.locator('.ktb-prog');
    if (await bar.count()) { await bar.first().scrollIntoViewIfNeeded(); console.log('  kutubi:', (await bar.first().innerText()).replace(/\s+/g, ' ')); }
    check(await bar.count() === 1, 'Кутуби: bar «Раскладываю… X из 12»');
    await shot(O, '3-kutubi');
    // leave the room: the pill keeps the sorting
    await O.locator('.hq-back').first().click().catch(() => {}); await wait(800);
    console.log('  pill after leaving:', (await O.locator('.hqr-pill').first().innerText().catch(() => '')).replace(/\s+/g, ' '));
    await O.locator('.hqr-pill').first().click(); await wait(600);
    const rows = await O.locator('.hqr-row').count();
    check(rows === 3, `sheet after leaving: 3 jobs (got ${rows})`);
    await shot(O, '4-sheet-kutubi');
    await O.locator('.tpz-shade').click(); await wait(6000);
    const left = Number((await L.q('select count(*) n from kutubi_books where sorted is null'))[0].n);
    check(left === 0, 'db: all 12 sorted');
    await O.locator('.hqr-pill').first().click(); await wait(600);
    check(await O.locator('.hqr-row').count() === 2, 'the sorting left the list when done');
  } catch (e) { console.log('ERR', e); fails++; }
  await br.close(); server.close(); await L.db.end();
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
