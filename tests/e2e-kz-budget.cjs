// «Доли бюджета у помощников» (09.12.2026, supabase/kz-budget.sql, components/KhazinBudget.tsx, src/kzbudget.js):
// Хазин → Бюджет (month, shares, reserve, Сафир's video week), a share's screen (take from the reserve), the rules,
// the card in «Решить» with «Разрешить ещё $X» (adds up), «Добавить $50 к месяцу»; the server's decision from the
// same SQL numbers. Needs lmtest with billing.sql, model-routing.sql, khazin.sql, khazin-all.sql, kz-budget.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-kz-budget.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/kz-budget/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const later = async (pg) => { for (let i = 0; i < 3; i++) { const b = pg.locator('.sheet button', { hasText: /Позже|Не сейчас|Пропустить/ }); if (await b.count()) { await b.first().click().catch(() => {}); await wait(500); } } };

(async () => {
  const { budDecide, budView } = await import('../src/kzbudget.js');
  await L.db.connect();
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  for (const t of ['lm_ai_cost', 'lm_ai_task', 'kz_spend', 'kz_alerts']) await L.q(`delete from ${t}`);
  const m = new Date().toISOString().slice(0, 7), day = new Date().toISOString().slice(0, 10);
  await L.q(`update khazin_cfg set hired = true, rules = '{}', st = $1`, [JSON.stringify({ bud: { month: { m, spent: 205, at: new Date().toISOString() } } })]);
  await L.q(`insert into lm_ai_cost(day, src, model, n, usd) values
    ((now() at time zone 'utc')::date, 'rashid', 'claude-sonnet-5-5', 40, 2.10), ((now() at time zone 'utc')::date, 'khabar', 'claude-sonnet-5-5', 10, 0.35),
    ((now() at time zone 'utc')::date, 'hakim', 'claude-sonnet-5-5', 10, 0.20), ((now() at time zone 'utc')::date, 'app', 'claude-sonnet-5-5', 50, 0.95),
    ((now() at time zone 'utc')::date - 1, 'rashid', 'claude-sonnet-5-5', 30, 1.20)`);
  await L.q(`insert into lm_ai_task(day, task, model, n, usd) values ((now() at time zone 'utc')::date, 'rashid.day', 'sonnet', 2, 1.70), ((now() at time zone 'utc')::date, 'rashid.chat', 'sonnet', 4, 0.40)`);
  await L.q(`insert into kz_spend(day, k, who, usd, n) values ((now() at time zone 'utc')::date, 'treg', 'rashid', 0.30, 20)`);
  await L.q(`insert into kz_alerts(key, level, title, text) values ($1, 'y', 'Рашиду не хватает бюджета на сегодня', 'Доля $1,50 и общий запас $0,70 кончились.'), ($2, 'y', 'Потрачено 82 % месяца', 'На 100 % встанет всё, кроме важного.')`, [`bud:rashid:${day}:0.80`, `bud:m80:${m}`]);

  console.log('0. Решение сервера по тем же цифрам');
  const S = (await L.q('select _lm_kz_bud() s'))[0].s;
  check(S && S.src.rashid > 2 && S.treg.rashid === 0.3 && S.task['rashid.chat'] === 0.4, 'kz-budget.sql: траты дня по src, Treg, задачам');
  const d = budDecide(S, 'rashid', 'rashid.day');
  check(d && d.why === 'share' && d.block, `Рашид сверх доли и запаса → ждёт (${d && d.why})`);
  check(budDecide(S, 'hakim', 'hakim.morning') === null, 'Хаким не останавливается');
  check(budDecide(S, 'khabar', 'khabar.write') === null, 'Хабар в своей доле');
  check(budView(S).month.pct > 0.8, 'месяц 82 % виден');

  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    await O.route('**/api/ask', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', body: '{"r":"ok"}' }));
    await O.route('**/api.frankfurter.app/**', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', body: '{"rates":{"EUR":0.86}}' }));
    await O.goto(BASE + '/');
    const f = O.locator('.js-signup').first();
    await f.locator('input[name=name]').fill('Ильгиз');
    await f.locator('input[name=email]').fill('owner@test.dev');
    await f.locator('button[type=submit]').click();
    await f.locator('input[name=code]').waitFor({ timeout: 5000 });
    await f.locator('input[name=code]').fill(L.CODE);
    await f.locator('button[type=submit]').click();
    await O.waitForURL('**/app/**', { timeout: 8000 });
    await wait(2500); await later(O);

    console.log('1. Бюджет');
    await O.goto(BASE + '/app/?go=khazin&tab=bud'); await wait(4000); await later(O);
    const tabs = await O.locator('.kz .hk-tabs').first().innerText();
    check(/Касса[\s\S]*Бюджет[\s\S]*Сервисы/.test(tabs), `вкладка «Бюджет»: ${tabs.replace(/\n/g, ' · ')}`);
    const mon = await O.locator('.kzb-mon').innerText().catch(() => '');
    check(/\$205/.test(mon) && /\$250/.test(mon) && /82 %/.test(mon), `месяц: «${mon.replace(/\n/g, ' ')}»`);
    check(await O.locator('.kzb-row').count() === 11, `${await O.locator('.kzb-row').count()} долей`);
    const rr = await O.locator('.kzb-row', { hasText: 'Рашид' }).innerText();
    check(/\$2,40/.test(rr) && /\$1,50/.test(rr), `Рашид: «${rr.replace(/\n/g, ' ')}»`);
    check(await O.locator('.kzb-row', { hasText: 'Рашид' }).locator('b.kzf-neg').count() === 1, 'Рашид сверх доли — красным');
    check(/важное/.test(await O.locator('.kzb-row', { hasText: 'Хаким' }).innerText()), 'Хаким помечен «важное»');
    const res = await O.locator('.kzb-res').innerText();
    check(/\$0,00/.test(res) && /\$0,70/.test(res), `запас: «${res.replace(/\n/g, ' ')}»`);
    check(await O.locator('.kzb-vid').count() === 1, 'видео Сафира за неделю');
    await O.screenshot({ path: OUT + 'b1-budget.png', fullPage: true });

    console.log('2. Доля Рашида');
    await O.locator('.kzb-row', { hasText: 'Рашид' }).click(); await wait(1500);
    const ag = await O.locator('.amn-room').first().innerText();
    check(/Утренняя проверка сайта/.test(ag) && /Чат «Спросить»[\s\S]*сверх плана/.test(ag) && /Treg/.test(ag), 'задачи дня: план, сверх плана, Treg');
    await O.locator('.kzf-rule', { hasText: 'общего запаса' }).locator('button', { hasText: 'Только план' }).click(); await wait(1200);
    let r = (await L.q('select rules from khazin_cfg'))[0].rules;
    check(r.bud?.take?.rashid === 'plan', 'запас: «Только план» сохранено');
    await O.screenshot({ path: OUT + 'b2-agent.png', fullPage: true });
    await O.locator('.kzf-back').first().click(); await wait(1200);

    console.log('3. Правила');
    await O.locator('button', { hasText: 'Правила бюджета' }).click(); await wait(1500);
    await O.locator('.kzf-rule', { hasText: 'Месяц 100 %' }).locator('button', { hasText: 'Только сообщить' }).click(); await wait(1200);
    r = (await L.q('select rules from khazin_cfg'))[0].rules;
    check(r.bud?.m100 === 'tell' && r.bud?.take?.rashid === 'plan', 'месяц 100 % → «Только сообщить», остальное не потерялось');
    await O.locator('.kzf-rule', { hasText: 'Месяц 100 %' }).locator('button', { hasText: 'Стоп, кроме важного' }).click(); await wait(1200);
    await O.screenshot({ path: OUT + 'b3-rules.png', fullPage: true });

    console.log('4. «Решить»: разрешить ещё');
    await O.locator('.kz .hk-tabs button', { hasText: 'Касса' }).click(); await wait(1500);
    const card = O.locator('.kz-card', { hasText: 'Рашиду не хватает' });
    check(await card.count() === 1, 'карточка «Рашиду не хватает бюджета»');
    await O.screenshot({ path: OUT + 'b4-decide.png', fullPage: true });
    await card.locator('button', { hasText: 'Разрешить ещё $0,80' }).click(); await wait(2000);
    r = (await L.q('select rules from khazin_cfg'))[0].rules;
    check(Number(r.bud?.extra?.rashid) === 0.8 && r.bud?.extra?.day === day, `разрешено сегодня $0,80 (${JSON.stringify(r.bud?.extra)})`);
    check((await L.q(`select done from kz_alerts where key like 'bud:rashid:%'`))[0].done === true, 'карточка закрыта');
    await L.q(`select 1`);
    const S2 = (await L.q('select _lm_kz_bud() s'))[0].s;
    check(budDecide(S2, 'rashid', 'rashid.day') === null, 'после «Разрешить» Рашид снова работает');
    // «Разрешить ещё» twice adds up
    await L.q(`update khazin_cfg set rules = jsonb_set(rules, '{bud,extra,rashid}', '0.8')`);
    const c80 = O.locator('.kz-card', { hasText: 'Потрачено 82 %' });
    check(await c80.count() === 1, 'карточка «82 % месяца»');
    await c80.locator('button', { hasText: 'Добавить $50' }).click(); await wait(2000);
    r = (await L.q('select rules from khazin_cfg'))[0].rules;
    check(Number(r.bud?.add?.[m]) === 50, `к месяцу добавлено $50 (${JSON.stringify(r.bud?.add)})`);

    console.log('5. Бюджет после');
    await O.goto(BASE + '/app/?go=khazin&tab=bud'); await wait(3500); await later(O);
    const mon2 = await O.locator('.kzb-mon').innerText().catch(() => '');
    check(/\$300/.test(mon2), `месяц теперь из $300: «${mon2.replace(/\n/g, ' ')}»`);
    const rr2 = await O.locator('.kzb-row', { hasText: 'Рашид' }).innerText();
    check(/\$2,30/.test(rr2), `доля Рашида сегодня $1,50 + $0,80: «${rr2.replace(/\n/g, ' ')}»`);
    await O.screenshot({ path: OUT + 'b5-after.png', fullPage: true });
  } catch (e) { console.error(e); fails++; } finally { await br.close(); srv.close(); await L.db.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
