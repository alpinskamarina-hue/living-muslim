// «Хазин» (supabase/khazin.sql, api/_khazin.js, components/AdminKhazin.tsx): the owner hires Хазин, sees the cash desk,
// an underpayment in «Решить» (give Pro / ask to pay the rest (faked server) / refund = his own click), the month,
// the spending moved from Хаким, the export and the rules. Needs lmtest with admin.sql, founders.sql, crypto-pay.sql,
// billing.sql and khazin.sql. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-khazin.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/khazin/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5199, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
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

(async () => {
  await L.db.connect();
  await L.q('delete from crypto_pay');
  await L.q('delete from khazin_log');
  await L.q("delete from pro_grants where source like 'crypto:%'");
  await L.q(`update khazin_cfg set hired = false, rules = '{}', st = '{}'`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  const buyer = L.uidOf('buyer@test.dev'), b2 = L.uidOf('b2@test.dev');
  await L.q(`insert into users(uid, token_hash, name, nick) values ($1, 'x', 'Абдулла', 'abdulla'), ($2, 'y', 'Сара', 'sara') on conflict (uid) do nothing`, [buyer, b2]);
  await L.q(`insert into crypto_pay(uid, plan, eur, email, status, np_id, pay_currency, pay_amount, actually_paid, outcome_amount, outcome_currency, created, paid, until, country) values
    ($1, 'year', 29.99, 'buyer@test.dev', 'finished', 'np1', 'usdttrc20', 32.21, 32.21, 32.05, 'usdttrc20', now() - interval '2 hours', now() - interval '2 hours', now() + interval '365 days', 'NL'),
    ($2, 'month', 3.99, 'b2@test.dev', 'partially_paid', 'np2', 'usdttrc20', 4.29, 3.90, null, null, now() - interval '20 minutes', null, null, 'DE'),
    ($1, 'month', 3.99, 'buyer@test.dev', 'confirming', 'np3', 'btc', 0.0000451, null, null, null, now() - interval '40 minutes', null, null, 'NL'),
    ($2, 'family', 44.99, 'b2@test.dev', 'expired', 'np4', 'eth', 0.014, null, null, null, now() - interval '1 day', null, null, 'BG')`, [buyer, b2]);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    const calls = [];
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'khazin') return rt.fulfill({ status: 204 });
      calls.push(b.act);
      if (b.act === 'askpay') { await L.q("update crypto_pay set kz_act = 'askpay', kz_at = now() where id = $1", [b.id]); return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
      return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"r":{}}' });
    });
    await O.route('**/api.frankfurter.app/**', (rt) => rt.fulfill({ status: 200, contentType: 'application/json', body: '{"rates":{"EUR":0.86}}' }));
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=khazin'); await wait(3500);
    check(await O.locator('.hq-room-h', { hasText: 'Хазин' }).count() === 1, 'a push link opens Хазин\'s room');
    check(await O.locator('.kz-hire').count() === 1, 'not hired yet: the hire screen');
    await shot(O, 'kz-1-hire', true);
    await O.locator('button', { hasText: 'Нанять Хазина' }).click(); await wait(2000);
    check((await L.q('select hired from khazin_cfg'))[0].hired === true, 'hired in the base');
    check(await O.locator('.kz-pay').count() >= 4, 'the cash desk lists the payments');
    check(await O.locator('.kz-card', { hasText: '3.9 из 4.29' }).count() === 1, 'the underpayment card is in his room');
    await shot(O, 'kz-2-kassa', true);
    await O.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(1500);
    const card = O.locator('.hq-dec', { hasText: '3.9 из 4.29' });
    check(await card.count() === 1, 'the underpayment is in «Решить»');
    await shot(O, 'kz-3-inbox', true);
    await card.locator('button', { hasText: 'Вернуть' }).click(); await wait(300);
    check(await card.locator('.kz-note', { hasText: 'Возврат делаешь ты сам' }).count() === 1, '«Вернуть» only explains: the owner refunds himself');
    await shot(O, 'kz-4-refund', true);
    await O.goto(BASE + '/app/?go=khazin'); await wait(3500);
    await O.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(1500);
    await O.locator('.hq-dec', { hasText: '3.9 из 4.29' }).locator('button', { hasText: 'Попросить доплатить' }).click(); await wait(2000);
    check(calls.includes('askpay') && O.dialogs.some((d) => d.includes('b2@test.dev')), 'the letter goes only after a confirm');
    check(await O.locator('.hq-dec', { hasText: '3.9 из 4.29' }).count() === 0, 'the card leaves «Решить»');
    // give Pro anyway on a second underpayment
    await L.q("update crypto_pay set kz_act = null where np_id = 'np2'");
    await O.goto(BASE + '/app/?go=khazin'); await wait(3500);
    await O.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(1500);
    await O.locator('.hq-dec', { hasText: '3.9 из 4.29' }).locator('button', { hasText: 'Дать Pro' }).click(); await wait(2000);
    const g = await L.q("select until, kz_act from crypto_pay where np_id = 'np2'");
    const pg = await L.q("select count(*)::int n from pro_grants where source like 'crypto:%'");
    check(g[0].kz_act === 'pro' && g[0].until && pg[0].n === 1, '«Дать Pro» gives Pro once (pro_grants)');
    // team, month, spending, export, rules
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(1000);
    check(await O.locator('.hq-ag', { hasText: 'Хазин' }).count() === 1, 'Хазин works in «Команда»');
    await shot(O, 'kz-5-team', true);
    await O.locator('.hq-ag', { hasText: 'Хазин' }).click(); await wait(2000);
    await O.locator('.kz .hk-tabs button', { hasText: 'Месяц' }).click(); await wait(1500);
    check(await O.locator('.kz-tot').count() === 1, 'the month total');
    await shot(O, 'kz-6-month', true);
    await O.locator('.kz .hk-tabs button', { hasText: 'Расходы' }).click(); await wait(1500);
    check(await O.locator('.kz .adm-box').count() >= 1, 'the spending screen (from Хаким) is here');
    await shot(O, 'kz-7-spend', true);
    await O.locator('.kz .hk-tabs button', { hasText: 'Выгрузка' }).click(); await wait(800);
    const [dl] = await Promise.all([O.waitForEvent('download', { timeout: 5000 }).catch(() => null), O.locator('.kz-dl', { hasText: 'CSV' }).click()]);
    const csv = dl ? require('fs').readFileSync(await dl.path(), 'utf8') : '';
    check(/Страна покупателя/.test(csv) && /NL/.test(csv), 'the CSV has the country column');
    await shot(O, 'kz-8-export', true);
    await O.locator('.hq-room-tabs button', { hasText: 'Правила' }).click(); await wait(500);
    check(await O.locator('.hq-fixed', { hasText: 'Всегда через тебя' }).count() === 1, 'refunds are locked to the owner');
    await O.locator('.hq-rule', { hasText: 'Недоплата до' }).locator('button', { hasText: 'Сам выдаст Pro' }).click(); await wait(800);
    check((await L.q('select rules from khazin_cfg'))[0].rules.grace === 'self', 'the grace rule is saved');
    await shot(O, 'kz-9-rules', true);
    // Хаким has no «Оплаты» tab any more; the old push link opens Хазин → Расходы
    await O.goto(BASE + '/app/?go=hakim&tab=pay'); await wait(3500);
    check(await O.locator('.hq-room-h', { hasText: 'Хазин' }).count() === 1, 'the old «Хаким · Оплаты» link opens Хазин');
    console.log(L.errors.filter((e) => !/rpc (lm_|_)[a-z_]+: (function|relation|column)/.test(e)).slice(0, 10).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
  console.log(fails ? `${fails} failed` : 'all ok');
  process.exit(fails ? 1 : 0);
})();
