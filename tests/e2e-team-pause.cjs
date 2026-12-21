// Пауза помощников Штаба (supabase/team-pause.sql, src/teamPause.ts, components/TeamPause.tsx, api/_pause.js):
// the owner puts Башир on a pause for a week from «Команда», sees the band in his room, extends, switches him on,
// switches Рашида off, tries Мухтасиба (a guard: max 7 days), sets the automatic rules and sees the log.
// Needs lmtest with all supabase/*.sql (team-pause.sql last). Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-team-pause.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/team-pause/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5219, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const pause = async () => (await L.q('select s->\'pause\' p, s->\'pause_log\' l, s->\'pause_auto\' a from hakim_settings where id = 1'))[0];

(async () => {
  await L.db.connect();
  await L.q("update hakim_settings set s = s - 'pause' - 'pause_log' - 'pause_auto' where id = 1");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  await L.q("delete from lm_ai_cost where src in ('bashir', 'hq')");
  await L.q("insert into lm_ai_cost(day, src, model, usd) values ((now() at time zone 'utc')::date - 1, 'bashir', 'claude-sonnet-5-5', 1.1)");
  const t0 = (await L.q('select now() t'))[0].t;
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    await O.context().addInitScript(() => { try { localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); } catch (e) { /* */ } });
    await O.route('**/api/**', (rt) => rt.fulfill({ status: 204 }));
    await O.goto(BASE + '/');
    const f = O.locator('.js-signup').first();
    await f.locator('input[name=name]').fill('Ильгиз');
    await f.locator('input[name=email]').fill('owner@test.dev');
    await f.locator('button[type=submit]').click();
    await f.locator('input[name=code]').waitFor({ timeout: 5000 });
    await f.locator('input[name=code]').fill(L.CODE);
    await f.locator('button[type=submit]').click();
    await O.waitForURL('**/app/**', { timeout: 8000 }); await wait(2500);
    for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = O.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }

    await O.goto(BASE + '/app/?go=hq'); await wait(3500);
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(1500);
    check(await O.locator('.tpz-sum').count() === 1, '«Команда»: the line who works / on a pause');
    check(await O.locator('.tpz-row .tpz-key').count() >= 8, 'a ❚❚ button on each assistant');
    await shot(O, 'tp-1-team', true);

    // Башир → неделя
    await O.locator('.tpz-row', { hasText: 'Башир' }).locator('.tpz-key').click(); await wait(500);
    check(await O.locator('.tpz-sheet', { hasText: 'Остановится' }).count() === 1, 'the sheet says what stops');
    check(await O.locator('.tpz-sheet', { hasText: '$1,10' }).count() === 1, 'the sheet shows 7 days of the model: $1,10');
    await shot(O, 'tp-2-sheet');
    await O.locator('.tpz-sheet .tpz-btn.a').click(); await wait(2000);
    let p = await pause();
    const left = Date.parse(p.p.bashir.until) - Date.now();
    check(p.p.bashir.mode === 'pause' && left > 6.9 * 864e5 && left < 7.1 * 864e5, 'db: Башир on a pause for 7 days');
    check((await L.q("select count(*)::int n from lm_team_log where kind = 'agents' and target = 'bashir' and at > $1", [t0]))[0].n === 1, 'db: in the indelible log');
    check(await O.locator('.tpz-row.paused', { hasText: 'Башир' }).count() === 1, 'the row turns yellow');
    check(await O.locator('.tpz-row', { hasText: 'Башир' }).locator('.tpz-st', { hasText: 'пауза до' }).count() === 1, '«пауза до …» on the row');

    // Мухтасиб: a guard
    await O.locator('.tpz-row', { hasText: 'Мухтасиб' }).locator('.tpz-key').click(); await wait(500);
    check(await O.locator('.tpz-warn', { hasText: 'жалобы никто не смотрит' }).count() === 1, 'Мухтасиб: the warning');
    check(await O.locator('.tpz-chips button', { hasText: 'Месяц' }).count() === 0 && await O.locator('.tpz-chips button', { hasText: 'До включения' }).count() === 0, 'Мухтасиб: no month, no «до включения»');
    await shot(O, 'tp-3-guard');
    await O.locator('.tpz-btn.o', { hasText: 'Не надо' }).click(); await wait(400);

    // Рашид off
    await O.locator('.tpz-row', { hasText: 'Рашид' }).locator('.tpz-key').click(); await wait(400);
    await O.locator('.tpz-btn.r').click(); await wait(1800);
    p = await pause();
    check(p.p.rashid?.mode === 'off', 'db: Рашид is off');
    check(await O.locator('.tpz-row.off', { hasText: 'Рашид' }).count() === 1, 'Рашид grey');

    // Башир's room: the band, + неделя, switch on
    await O.locator('.tpz-row', { hasText: 'Башир' }).locator('.hq-ag').click(); await wait(2000);
    check(await O.locator('.tpz-band', { hasText: 'Башир: пауза до' }).count() === 1, 'the band in his room');
    await shot(O, 'tp-4-room');
    await O.locator('.tpz-band button', { hasText: '+ неделя' }).click(); await wait(1500);
    p = await pause();
    check(Date.parse(p.p.bashir.until) - Date.now() > 13.9 * 864e5, 'db: +неделя → 14 days');
    await O.locator('.tpz-band button', { hasText: 'Включить сейчас' }).click(); await wait(1500);
    p = await pause();
    check(!p.p.bashir, 'db: Башир works again');
    check(await O.locator('.tpz-band').count() === 0, 'no band');

    // the panel: auto rules, log
    await O.locator('.hq-back').click(); await wait(1200);
    await O.locator('.tpz-more').click(); await wait(400);
    await O.locator('.tpz-sw select').selectOption('1'); await wait(1500);
    p = await pause();
    check(Number(p.a?.cap) === 1, 'db: the daily cap $1');
    check(await O.locator('.tpz-log').count() >= 4, 'the log of pauses');
    await O.locator('.tpz-panel').scrollIntoViewIfNeeded();
    await shot(O, 'tp-5-panel', true);
  } finally {
    await br.close(); srv.close(); await L.db.end();
  }
  const errs = L.errors.filter((e) => !/api\/|404|401|PGRST/.test(e));
  if (errs.length) console.log(errs.slice(0, 12).join('\n'));
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
