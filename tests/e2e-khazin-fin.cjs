// «Хазин ведёт все финансы» (08.12.2026, supabase/khazin-all.sql, components/KhazinFin.tsx, src/kzcalc.js):
// Касса (the month in one number), Сервисы (the register, add one), Команда ИИ, Записать (by hand, by a phrase:
// the server's parse is faked), Лимиты, Месяц, an alert in «Решить». Needs lmtest with billing.sql, khazin.sql,
// crypto-pay.sql, khazin-all.sql. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-khazin-fin.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/khazin-fin/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5197, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const later = async (pg) => { for (let i = 0; i < 3; i++) { const b = pg.locator('.sheet button', { hasText: /Позже|Не сейчас|Пропустить/ }); if (await b.count()) { await b.first().click().catch(() => {}); await wait(500); } } };

(async () => {
  await L.db.connect();
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  for (const t of ['lm_ai_cost', 'kz_spend', 'kz_entries', 'kz_alerts', 'hakim_marks', 'hakim_billing', 'crypto_pay', 'khazin_log']) await L.q(`delete from ${t}`);
  await L.q("delete from kz_services where k = 'claudemax'");
  await L.q(`update khazin_cfg set hired = true, rules = '{}', st = '{}'`);
  // Claude this month and last month, by who
  await L.q(`insert into lm_ai_cost(day, src, model, n, usd) values
    (current_date, 'rashid', 'claude-sonnet-5-5', 40, 2.10), (current_date - 1, 'rashid', 'claude-sonnet-5-5', 30, 0.80), (current_date - 2, 'rashid', 'claude-sonnet-5-5', 30, 0.70),
    (current_date, 'hakim', 'claude-sonnet-5-5', 10, 0.40), (current_date - 1, 'hakim', 'claude-sonnet-5-5', 10, 0.50),
    (current_date, 'app', 'claude-sonnet-5-5', 50, 0.90), (current_date - 1, 'book', 'claude-haiku-5-5', 9, 0.30),
    (date_trunc('month', now())::date - 3, 'rashid', 'claude-sonnet-5-5', 300, 21.40), (date_trunc('month', now())::date - 3, 'app', 'claude-sonnet-5-5', 300, 9.00)`);
  await L.q(`insert into kz_spend(day, k, who, usd, n) values (current_date, 'treg', 'rashid', 0.30, 20), (current_date - 1, 'treg', 'bashir', 0.40, 30)`);
  await L.q(`insert into hakim_marks(at, k, kind, usd, bal, spent_at) values (now() - interval '3 days', 'ai', 'balance', 40, 40, 0), (now() - interval '3 days', 'treg', 'balance', 2, 2, 0)`);
  await L.q(`insert into hakim_billing(day, data) values (current_date, $1)`, [JSON.stringify({ spent: 10, forecast: 60, items: [
    { k: 'vercel', name: 'Vercel Pro (сайт)', kind: 'paid', level: 'y', value: '$46,00', detail: { charge: 46, usage: 28, over: 26, next: new Date(Date.now() + 2 * 86400000).toISOString() } },
    { k: 'maps', name: 'Google Карты', kind: 'paid', level: 'ok', value: '€0,00', detail: { cost: 0, budget: 10 } },
    { k: 'gateway', name: 'Vercel AI Gateway', kind: 'paid', level: 'ok', value: '$24,10', detail: { balance: 24.1, used: 0.9 } },
    { k: 'supabase', name: 'База', kind: 'limit', level: 'ok', value: '7%' }] })]);
  const buyer = L.uidOf('buyer@test.dev');
  await L.q(`insert into users(uid, token_hash, name, nick) values ($1, 'x', 'Абдулла', 'abdulla') on conflict (uid) do nothing`, [buyer]);
  await L.q(`insert into crypto_pay(uid, plan, eur, email, status, np_id, pay_currency, pay_amount, actually_paid, created, paid, until, country) values
    ($1, 'year', 29.99, 'buyer@test.dev', 'finished', 'npf1', 'usdttrc20', 32.21, 32.21, now(), now(), now() + interval '365 days', 'NL')`, [buyer]);
  await L.q(`insert into kz_alerts(key, level, title, text) values ('spike:rashid:test', 'y', 'Рашид сегодня потратил $2,40', 'Обычно $0,75 в день.')`);

  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    const calls = [];
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'khazin') return rt.fulfill({ status: 204 });
      calls.push(b.act);
      if (b.act === 'parse') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rec: { kind: 'topup', k: 'anthropic', usd: 50, cur: '$', every: 'once', at: new Date().toISOString().slice(0, 10), note: '' } }) });
      return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"r":"alerts 0"}' });
    });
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
    await O.goto(BASE + '/app/?go=khazin'); await wait(4000); await later(O);

    console.log('1. Касса');
    const tabs = await O.locator('.kz .hk-tabs').first().innerText();
    check(/Касса[\s\S]*Сервисы[\s\S]*Команда ИИ[\s\S]*Месяц[\s\S]*Спросить/.test(tabs), `вкладки: ${tabs.replace(/\n/g, ' · ')}`);
    const tot = await O.locator('.kz-tot').first().innerText().catch(() => '');
    check(/ушло на проект/.test(tot) && /прогноз/.test(tot), `итог месяца: «${tot.replace(/\n/g, ' ')}»`);
    const box = await O.locator('.kz-box').first().innerText();
    check(/Сайт и сборки[\s\S]*ИИ-команда Штаба[\s\S]*ИИ в приложении[\s\S]*Данные · Treg/.test(box), 'куда уходят деньги: все группы');
    check(await O.locator('.kz-pay', { hasText: 'Vercel Pro' }).count() >= 1, 'скоро спишут: Vercel через 2 дня');
    check(await O.locator('.kz-pay', { hasText: 'Treg · осталось' }).count() === 1, 'Treg кончается: остаток $2 − $0,70');
    check(await O.locator('.kz-card', { hasText: 'Рашид сегодня потратил' }).count() === 1, 'предупреждение в кассе («Решить»)');
    await O.screenshot({ path: OUT + 'f1-kassa.png', fullPage: true });

    console.log('2. Сервисы');
    await O.locator('.kz .hk-tabs button', { hasText: 'Сервисы' }).click(); await wait(800);
    check(await O.locator('.kzf-svc').count() >= 12, `в реестре ${await O.locator('.kzf-svc').count()} сервисов`);
    const an = await O.locator('.kzf-svc', { hasText: 'Anthropic' }).innerText();
    check(/ОСТАТОК ВРУЧНУЮ/.test(an) && /личный gmail/.test(an) && /остаток/.test(an), `Anthropic: «${an.replace(/\n/g, ' ')}»`);
    check(await O.locator('.amn-warn', { hasText: 'Не на hello@' }).count() === 1, 'предупреждение о почте');
    await O.screenshot({ path: OUT + 'f2-services.png', fullPage: true });
    await O.locator('.kzf-add').click(); await wait(300);
    const form = O.locator('.kzf-form');
    await form.locator('label', { hasText: 'Название' }).locator('input').fill('Claude Max');
    await form.locator('label', { hasText: 'Зачем' }).locator('input').fill('мой Claude для работы над проектом');
    await form.locator('label', { hasText: 'Сумма' }).locator('input').fill('100');
    await form.locator('button', { hasText: 'Сохранить' }).click(); await wait(1200);
    const row = await L.q("select * from kz_services where name = 'Claude Max'");
    check(row.length === 1 && Number(row[0].usd) === 100 && row[0].kind === 'plan', 'новый сервис сохранён: Claude Max $100 в месяц');
    check(await O.locator('.kzf-svc', { hasText: 'Claude Max' }).count() === 1, 'и виден в списке');

    console.log('3. Команда ИИ');
    await O.locator('.kz .hk-tabs button', { hasText: 'Команда ИИ' }).click(); await wait(800);
    const ag = await O.locator('.kzf-ag').allInnerTexts();
    check(/Рашид/.test(ag[0] || '') && /Treg/.test(ag[0] || ''), `первый Рашид с Treg: «${(ag[0] || '').replace(/\n/g, ' ')}»`);
    check(ag.some((a) => /Башир[\s\S]*Treg \$0,40/.test(a)), 'Башир: только Treg');
    check(await O.locator('.kz-r', { hasText: 'Марьям и Юсуф' }).count() === 1 && await O.locator('.kz-r', { hasText: 'Книги с пересказом' }).count() === 1, 'ИИ в приложении по разделам');
    await O.screenshot({ path: OUT + 'f3-team.png', fullPage: true });

    console.log('4. Записать');
    await O.locator('.kz .hk-tabs button', { hasText: 'Касса' }).click(); await wait(600);
    await O.locator('button', { hasText: '+ Записать' }).click(); await wait(500);
    await O.locator('.hk-input textarea').fill('Пополнил Anthropic на 50 долларов');
    await O.locator('.hk-input button[type=submit]').click(); await wait(800);
    check(calls.includes('parse'), 'фраза ушла на разбор');
    check(await O.locator('.kzf-form select').first().inputValue() === 'anthropic' && await O.locator('.kzf-form label', { hasText: 'Сумма' }).locator('input').inputValue() === '50', 'поля заполнены: Anthropic, 50');
    check(await O.locator('.kzf-chips button[aria-pressed=true]').innerText() === 'Пополнил баланс', 'вид: пополнение');
    await O.screenshot({ path: OUT + 'f4-record.png', fullPage: true });
    await O.locator('.kzf-form button', { hasText: 'Записать' }).click(); await wait(1200);
    const mk = await L.q("select bal from hakim_marks where k = 'ai' order by at desc, id desc limit 1");
    check(Math.abs(Number(mk[0]?.bal) - (40 - 36.10 + 50)) < 0.01, `остаток Claude у Хакима обновлён: ${mk[0]?.bal}`);
    // a spending every month by hand
    await O.locator('.kzf-chips button', { hasText: 'Расход' }).click();
    await O.locator('.kzf-form label', { hasText: 'Сумма' }).locator('input').fill('12');
    await O.locator('.kzf-form label', { hasText: 'Как часто' }).locator('select').selectOption('month');
    await O.locator('.kzf-form label', { hasText: 'Заметка' }).locator('input').fill('Canva');
    await O.locator('.kzf-form button', { hasText: 'Записать' }).click(); await wait(1200);
    check((await L.q("select count(*) n from kz_entries"))[0].n === '2', 'две записи в базе');
    check(await O.locator('.kz-pay', { hasText: 'Canva' }).count() === 1, 'запись Canva в списке');

    console.log('5. Лимиты');
    await O.locator('.kzf-back').click(); await wait(400);
    await O.locator('button', { hasText: 'Лимиты' }).click(); await wait(400);
    await O.locator('.kzf-lim', { hasText: 'Бюджет проекта' }).locator('input').fill('300');
    await O.locator('button', { hasText: 'Сохранить лимиты' }).click(); await wait(800);
    const lim = await L.q("select rules->'lim' l from khazin_cfg");
    check(Number(lim[0].l.month) === 300 && Number(lim[0].l.team_day) === 5, `лимиты сохранены: ${JSON.stringify(lim[0].l)}`);
    await O.locator('.kzf-rule', { hasText: 'не на hello@' }).locator('button', { hasText: 'Не надо' }).click(); await wait(700);
    check((await L.q("select rules->'lim'->>'mail' m from khazin_cfg"))[0].m === 'off', 'почту можно выключить');
    await O.screenshot({ path: OUT + 'f5-limits.png', fullPage: true });

    console.log('6. Месяц');
    await O.locator('.kz .hk-tabs button', { hasText: 'Месяц' }).click(); await wait(800);
    check(await O.locator('.kzf-chart button').count() >= 2, 'график по месяцам');
    const out = await O.locator('.kz-box', { hasText: 'Ушло' }).first().innerText();
    check(/Canva \(каждый месяц\)/.test(out) && /Vercel/.test(out), 'ушло: Vercel и Canva каждый месяц');
    check(await O.locator('.kz-box', { hasText: 'Пополнения балансов' }).count() === 1, 'пополнение отдельно, не расход');
    check(await O.locator('.kz-box', { hasText: 'Pro, Семья' }).count() === 1, 'пришло: оплата Pro');
    check(await O.locator('.kz-box', { hasText: 'Цена одного пользователя' }).count() === 1, 'цена одного пользователя');
    await O.screenshot({ path: OUT + 'f6-month.png', fullPage: true });
    await O.locator('.kzf-chart button').first().click(); await wait(500);
    check(/ноябр|октябр|сентябр/i.test(await O.locator('.kz-box', { hasText: 'Ушло' }).first().innerText()), 'прошлый месяц открывается');

    console.log('7. Решить: Понятно');
    await O.locator('.kz .hk-tabs button', { hasText: 'Касса' }).click(); await wait(600);
    await O.locator('.kz-card', { hasText: 'Рашид сегодня' }).locator('button', { hasText: 'Понятно' }).click(); await wait(1000);
    check((await L.q("select done from kz_alerts where key = 'spike:rashid:test'"))[0].done === true, 'предупреждение закрыто');
  } finally {
    await br.close(); srv.close();
  }
  const errs = L.errors.filter((e) => !/frankfurter|posthog|googletagmanager|lm_mh_state/.test(e));
  if (errs.length) { console.log('errors:', errs.slice(0, 8)); fails += errs.length; }
  console.log(fails ? `FAIL ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
