// «Модель под задачу» (supabase/model-routing.sql, src/teamModels.ts, components/TeamModels.tsx, api/_models.js):
// the owner opens «Команда → Модели», sees the team's month now → after the advice, opens Амин's room → «Модель»,
// taps Haiku on «Разобрать письмо», runs «Проба» (the server answer is mocked here), switches, returns it, opens
// «Другая модель…» for Хабар, then «Принять все советы». The choices land in hakim_settings.s.models + lm_team_log.
// Needs lmtest with all supabase/*.sql. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-models.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/models/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5223, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const models = async () => (await L.q("select coalesce(s->'models', '{}'::jsonb) m from hakim_settings where id = 1"))[0].m;

(async () => {
  const M = await import('../api/_models.js');
  await L.db.connect();
  await L.q("insert into hakim_settings(id, s) values (1, '{}'::jsonb) on conflict do nothing");
  await L.q("update hakim_settings set s = s - 'models' - 'models_log' - 'pause' where id = 1");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  await L.q('delete from lm_ai_cost'); await L.q('delete from lm_ai_task'); await L.q('delete from lm_ai_sample');
  // a week like 06–08.12: per day
  const day = [['rashid', 0.9], ['khabar', 0.55], ['amin', 0.33], ['hakim', 0.25], ['hq', 0.1], ['katiba', 0.05], ['bashir', 0.05], ['muhtasib', 0.02], ['khazin', 0.03], ['learn', 0.2]];
  for (let d = 1; d <= 7; d++) for (const [src, usd] of day) await L.q("insert into lm_ai_cost(day, src, model, usd) values ((now() at time zone 'utc')::date - $1::int, $2, 'claude-sonnet-5-5', $3)", [d - 1, src, usd]);
  for (let d = 1; d <= 7; d++) await L.q("insert into lm_ai_task(day, task, model, n, usd) values ((now() at time zone 'utc')::date - $1::int, 'amin.sort', 'sonnet', 19, 0.23)", [d - 1]);
  await L.q("insert into lm_ai_sample(task, model, params, out) values ('amin.sort', 'sonnet', '{}', '{\"cat\":\"user\",\"gist\":\"Вопрос о времени намаза в Алмере\"}')");
  const t0 = (await L.q('select now() t'))[0].t;
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    await O.context().addInitScript(() => { try { localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); } catch (e) { /* */ } });
    let trialAsked = null;
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op === 'models' && b.act === 'catalog') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tasks: M.TASKS, gw: M.GW, price: M.PRICE, models: M.MODELS }) });
      if (b.op === 'models' && b.act === 'trial') {
        trialAsked = b;
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ n: 2, same: 2, rows: [
          { at: '2026-12-08T10:00:00Z', was_model: 'sonnet', was: '{"cat":"user","gist":"Вопрос о времени намаза в Алмере"}', now: '{"cat":"user","gist":"Вопрос о времени намаза в Алмере"}', alike: 100, ok: true },
          { at: '2026-12-08T09:00:00Z', was_model: 'sonnet', was: '{"cat":"spam","gist":"Реклама SEO-услуг"}', now: '{"cat":"spam","gist":"Реклама услуг SEO"}', alike: 100, ok: true },
        ] }) });
      }
      return rt.fulfill({ status: 204 });
    });
    await O.route('**/api/push-tick**', (rt) => rt.fulfill({ status: 204 }));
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
    await O.locator('.tk-subs button', { hasText: 'Модели' }).click(); await wait(2000);
    check(await O.locator('.tm-sum', { hasText: '→' }).count() === 1, 'team: month now → after');
    check(await O.locator('.tm-tbl tr').count() >= 9, 'team: a row per assistant');
    check(await O.locator('.tm-tbl tr', { hasText: 'Амин' }).locator('s').count() === 1, 'Амин: crossed-out now and after');
    check(await O.locator('.tm-all', { hasText: 'Принять все советы' }).count() === 1, '«Принять все советы»');
    await shot(O, 'm-1-team', true);

    // Амин's room → «Модель»
    await O.locator('.tm-tbl tr', { hasText: 'Амин' }).click(); await wait(2500);
    check(await O.locator('.hq-room-tabs button[aria-pressed=true]', { hasText: 'Модель' }).count() === 1, 'the room opens on «Модель»');
    const sort = O.locator('.tm-task', { hasText: 'Разобрать письмо' });
    check(await sort.locator('.tm-seg button.on', { hasText: 'Sonnet' }).count() === 1, 'Разобрать письмо: Sonnet now');
    check(await sort.locator('.tm-seg button.rec', { hasText: 'Haiku' }).count() === 1, 'the advice on Haiku');
    check(await sort.locator('.tm-chip', { hasText: 'личные данные' }).count() === 1 && await sort.locator('.tm-other').count() === 0, 'people task: only Claude, no «Другая модель»');
    await shot(O, 'm-2-room', true);
    await sort.locator('.tm-seg button', { hasText: 'Haiku' }).click(); await wait(600);
    check(await sort.locator('.tm-trial', { hasText: 'Сначала проба' }).count() === 1, 'cheaper: the trial first');
    check(Object.keys(await models()).length === 0, 'db: nothing changed before the decision');
    await sort.locator('.tm-btn', { hasText: 'Проба на 5 примерах' }).click(); await wait(1200);
    check(trialAsked?.task === 'amin.sort' && trialAsked?.model === 'haiku', 'trial asked for amin.sort on haiku');
    check(await sort.locator('.tm-box', { hasText: 'Похоже 2 из 2' }).count() === 1, 'trial: 2 of 2 alike');
    check(await sort.locator('.tm-cmp').count() === 1, 'side by side');
    await sort.locator('.tm-trial').scrollIntoViewIfNeeded();
    await shot(O, 'm-3-trial');
    await sort.locator('.tm-btn', { hasText: 'Перевести на Haiku' }).click(); await wait(1800);
    let m = await models();
    check(m['amin.sort'] === 'haiku', 'db: amin.sort → haiku');
    check((await L.q("select count(*)::int n from lm_team_log where kind = 'models' and at > $1", [t0]))[0].n === 1, 'db: in the indelible log');
    check(await sort.locator('.tm-seg button.on', { hasText: 'Haiku' }).count() === 1, 'Haiku is on');
    await sort.locator('.tm-back').click(); await wait(1500);
    m = await models();
    check(!m['amin.sort'], 'db: «Вернуть как было» removes the choice');

    // Хабар: «Другая модель…»
    await O.locator('.hq-back').click(); await wait(1200);
    if (await O.locator('.tk-subs').count()) { await O.locator('.tk-subs button', { hasText: 'Помощники' }).click(); await wait(800); }
    await O.locator('.hq-ag', { hasText: 'Хабар' }).first().click(); await wait(2000);
    await O.locator('.hq-room-tabs button', { hasText: 'Модель' }).click(); await wait(1500);
    const pick = O.locator('.tm-task', { hasText: 'Отобрать новости' });
    await pick.locator('.tm-other').click(); await wait(500);
    check(await O.locator('.tm-sheet .tm-m').count() === 5, 'sheet: Haiku + 3 gateway + grey');
    check(await O.locator('.tm-sheet .tm-m.off', { hasText: 'DeepSeek' }).count() === 1, 'DeepSeek grey');
    await shot(O, 'm-4-other');
    await O.locator('.tm-sheet .tm-m', { hasText: 'Gemini' }).click(); await wait(500);
    check(await pick.locator('.tm-trial', { hasText: 'Gemini 3.1 Flash Lite' }).count() === 1, 'the trial box for Gemini');
    await pick.locator('.tm-btn', { hasText: 'Оставить' }).click(); await wait(300);

    // accept all
    await O.locator('.hq-back').click(); await wait(1200);
    if (!(await O.locator('.tk-subs').count())) { await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(1200); }
    await O.locator('.tk-subs button', { hasText: 'Модели' }).click(); await wait(1500);
    O.answers.push(true);
    await O.locator('.tm-all').click(); await wait(2000);
    m = await models();
    const recs = Object.entries(M.TASKS).filter(([, t]) => t.rec !== t.def && !t.fixed).map(([k]) => k);
    check(recs.every((k) => m[k] === M.TASKS[k].rec), `db: all advice set (${recs.join(', ')})`);
    check(await O.locator('.tm-ok', { hasText: 'Готово' }).count() === 1, 'done line');
    check(await O.locator('.tm-all').count() === 0, 'nothing left to accept');
    await shot(O, 'm-5-accepted', true);
  } finally {
    await br.close(); srv.close(); await L.db.end();
  }
  const errs = L.errors.filter((e) => !/api\/|404|401|PGRST/.test(e));
  if (errs.length) console.log(errs.slice(0, 12).join('\n'));
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
