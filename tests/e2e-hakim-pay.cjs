// Хаким → «Оплаты» (supabase/billing.sql, api/_billing.js, src/components/HakimPay.tsx): the list of paid services from
// the day's picture, Claude's balance from the owner's mark minus counted answers, «Я пополнил», Vercel without a token,
// thresholds. Run: lmtest with admin.sql + hakim.sql + billing.sql, npm run build, LM_DIST=dist node tests/e2e-hakim-pay.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/hakim-pay/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5197';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png', fullPage: true });

const PIC = {
  at: new Date().toISOString(), worst: 'y', line: 'стоит посмотреть: Vercel Pro', spent: 14.3, forecast: 71,
  alerts: [{ k: 'vercel', level: 'y', text: 'Vercel: включённые $20 кончатся около 13.12' }],
  items: [
    { k: 'vercel', name: 'Vercel Pro (сайт)', kind: 'paid', level: 'y', value: '$56,18', sub: '02.01, с карты', pct: 27, note: '$20 в месяц + включено $20 на работу сайта. Использовано $5,44, к концу месяца выйдет ~$56,18, сверх ~$36,18.',
      detail: { usage: 5.44, forecast: 56.18, over: 36.18, charge: 56.18, from: '2026-12-02T08:00:00Z', next: '2027-01-02T08:00:00Z', endsOn: '2026-12-13T08:00:00Z', top: [{ name: 'Сборки сайта', usd: 5.39 }, { name: 'Работа функций (ИИ, пуши, Хаким)', usd: 0.05 }], days: [{ d: '2026-12-02', usd: 2.04 }, { d: '2026-12-03', usd: 1.87 }, { d: '2026-12-04', usd: 1.53 }] } },
    { k: 'ai', name: 'ИИ Claude (Anthropic)', kind: 'paid', level: 'na', value: '?', note: '' },
    { k: 'maps', name: 'Google Карты', kind: 'paid', level: 'ok', value: '€0,80', sub: 'из €10,00', pct: 8, note: '«Мечети рядом», карта намаза. Бюджет €10,00 в месяц.', detail: { cost: 0.8, budget: 10 } },
    { k: 'treg', name: 'Treg', kind: 'paid', level: 'ok', value: '$5,65', sub: 'остаток', note: 'Данные для SEO и блога. Предоплата. Отметка от 06.12.' },
    { k: 'domain', name: 'Домен living-muslim.app', kind: 'paid', level: 'ok', value: '02.12.2027', sub: 'через 361 дн.', note: 'Продление в Vercel, автоматически с карты.' },
    { k: 'supabase', name: 'База Supabase (Free)', kind: 'limit', level: 'ok', value: '9%', pct: 9, note: 'база 41 МБ из 500 МБ · файлы 0,3 ГБ из 1 ГБ' },
    { k: 'brevo', name: 'Письма Brevo (Free)', kind: 'limit', level: 'ok', value: '3%', pct: 3, note: 'за сутки 8 писем из 300' },
  ],
};

(async () => {
  await L.db.connect();
  await L.db.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`);
  await L.db.query(`delete from lm_ai_cost; delete from lm_ai_cost_err; delete from hakim_marks where k = 'ai'; delete from hakim_billing`);
  await L.db.query(`insert into lm_ai_cost(day, src, model, n, usd) values (current_date - 3, 'app', 'claude-sonnet-5-5', 40, 0.9), (current_date - 2, 'app', 'claude-sonnet-5-5', 50, 1.1), (current_date - 1, 'guest', 'claude-haiku-5-5', 30, 0.2), (current_date - 1, 'hakim', 'claude-sonnet-5-5', 10, 0.4)`);
  await L.db.query(`insert into hakim_billing(day, data) values (current_date, $1)`, [JSON.stringify(PIC)]);
  const srv = L.server(5197);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  try {
    await A.goto(BASE + '/');
    const f = A.locator('.js-signup').first();
    await f.locator('input[name=name]').fill('Ильгиз'); await f.locator('input[name=email]').fill('owner@test.dev');
    await f.locator('button[type=submit]').click();
    await f.locator('input[name=code]').waitFor({ timeout: 5000 }); await f.locator('input[name=code]').fill(L.CODE);
    await f.locator('button[type=submit]').click();
    await A.waitForURL('**/app/**', { timeout: 8000 }); await wait(2500);
    await A.goto(BASE + '/app/?go=hakim&tab=pay'); await wait(2500);
    ok(await A.locator('.hk-tabs button[aria-pressed="true"]', { hasText: 'Оплаты' }).count() === 1, 'a push link opens Хаким on «Оплаты»');
    ok(await A.locator('.hp-row', { hasText: 'Vercel Pro' }).count() === 1, 'Vercel in the list');
    ok(/стоит посмотреть: Vercel Pro/.test(await A.locator('.hk-ok').innerText()), 'the header says what to look at');
    ok(await A.locator('.hp-row', { hasText: 'ИИ Claude' }).locator('.hp-v', { hasText: '?' }).count() === 1, 'Claude without a mark shows ?');
    await shot(A, '01-list');
    await A.locator('.hp-row', { hasText: 'Vercel Pro' }).click(); await wait(400);
    ok(await A.locator('.hp-kv', { hasText: 'Сборки сайта' }).count() === 1, 'Vercel: where the money went');
    ok(await A.locator('.hk-sum', { hasText: 'Enhanced Builds' }).count() === 1, 'Vercel: advice about builds');
    await shot(A, '02-vercel');
    await A.locator('.hp-back').click(); await wait(300);
    await A.locator('.hp-row', { hasText: 'ИИ Claude' }).click(); await wait(400);
    ok(await A.locator('.hp-kv', { hasText: 'Марьям и Юсуф' }).count() === 1, 'Claude: who spends');
    await A.locator('.hp-inp input').fill('50');
    await A.locator('button', { hasText: 'Сейчас там столько' }).click(); await wait(1200);
    ok(/\$50,00/.test(await A.locator('.hp-big').innerText()), 'balance mark shown at once');
    await A.locator('.hp-inp input').fill('20');
    await A.locator('button', { hasText: 'Я пополнил' }).click(); await wait(1200);
    ok(/\$70,00/.test(await A.locator('.hp-big').innerText()), 'top-up adds to the balance');
    await L.db.query(`insert into lm_ai_cost(day, src, model, n, usd) values (current_date, 'app', 'claude-sonnet-5-5', 5, 2.5)`);
    await A.locator('.hp-back').click(); await wait(200);
    await A.locator('.hk-tabs button', { hasText: 'Сводка' }).click(); await wait(300);
    await A.locator('.hk-tabs button', { hasText: 'Оплаты' }).click(); await wait(1500);
    await A.locator('.hp-row', { hasText: 'ИИ Claude' }).click(); await wait(400);
    ok(/\$67,50/.test(await A.locator('.hp-big').innerText()), 'counted answers are taken off the balance');
    await shot(A, '03-claude');
    await A.locator('.hp-back').click(); await wait(300);
    await A.locator('.hk-tog', { hasText: 'Деньги кончатся через' }).locator('select').selectOption('14'); await wait(1200);
    const s = await L.db.query('select s from hakim_settings');
    ok(s.rows[0].s.pay?.days === 14, 'threshold saved');
    await shot(A, '04-settings');
    const errs = L.errors.filter((e) => !/lm_err|currentSubscription|PAGEERR.*push/i.test(e));
    console.log(errs.slice(0, 10).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
