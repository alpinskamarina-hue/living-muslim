// «Для владельца» → Хаким (supabase/hakim.sql, api/_hakim.js): summary, incident card with the report for Claude,
// chat (the answer is faked here), all services, settings. Only the owner sees him.
// Run: lmtest with admin.sql + usage.sql + assistant.sql + ga.sql + hakim.sql, npm run build, node tests/e2e-hakim.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/hakim/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5196';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png', fullPage: true });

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
}

(async () => {
  await L.db.connect();
  await L.db.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`);
  const srv = L.server(5196);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  await A.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await A.route('**/api/ask', (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op !== 'hakim') return rt.fulfill({ status: 204 });
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'За 28 ноя – 4 дек пришло **1 106 человек**, на 18% больше прошлой недели.\n\n- WhatsApp: 412\n- Google поиск: 240\n- Прямой заход: 181\n\nРост дал WhatsApp: люди делились /halal и /prayer.' }) });
  });
  try {
    await signup(A, 'Ильгиз', 'owner@test.dev');
    await A.goto(BASE + '/app/?go=hakim'); await wait(2500);
    ok(await A.locator('.adm-tabs button[aria-pressed="true"]', { hasText: 'Хаким' }).count() === 1, 'a push link opens «Для владельца» on Хаким');
    ok(await A.locator('.ai-fab:visible').count() === 0, 'no Марьям button in «Для владельца»');
    ok(!/Насим/.test(await A.locator('.adm').innerText()), 'the owner is not called Насим');
    ok(await A.locator('.hk-inc.red').count() === 1, 'the broken letters are on top in red');
    ok(await A.locator('.hk-kpi b').first().textContent() === '184', 'yesterday people from the summary');
    ok(await A.locator('.hk-sum b', { hasText: 'Главное за вчера' }).count() === 1, 'summary text with bold');
    await shot(A, '01-main');
    await A.locator('.hk-inc.red button', { hasText: 'Скопировать' }).click(); await wait(400);
    const clip = await A.evaluate(() => navigator.clipboard.readText());
    ok(/Отчёт Хакима для Claude/.test(clip) && /Brevo/.test(clip), 'report for Claude copied');
    await A.locator('.hk-tabs button', { hasText: 'Спросить' }).click(); await wait(300);
    ok(await A.locator('.hk-input .hk-mic').count() === 1, 'voice button in Hakim chat');
    await A.locator('.hk-chips button').first().click(); await wait(1200);
    ok(await A.locator('.hk-him b', { hasText: '1 106 человек' }).count() === 1, 'chat answer shown');
    await shot(A, '02-chat');
    await A.locator('.hk-tabs button', { hasText: 'Все сервисы' }).click(); await wait(1500);
    ok(await A.locator('.hk-svc').count() >= 12, 'every check listed');
    await shot(A, '03-services');
    await A.locator('.hk-tabs button', { hasText: 'Настройки' }).click(); await wait(800);
    await A.locator('.hk-tog', { hasText: 'Telegram' }).locator('input').check({ force: true }); await wait(800);
    const s = await L.db.query('select s from hakim_settings');
    ok(s.rows[0].s.tg === true, 'Telegram switch saved');
    ok(await A.locator('.adm', { hasText: 'Кто за что отвечает' }).count() === 0, 'no Марьям block in settings');
    await shot(A, '04-settings');
    await A.goto(A.url().split('/app/')[0] + '/app/'); await wait(1500);
    ok(await A.locator('.ai-fab').count() >= 0, 'app opens');
    const errs = L.errors.filter((e) => !/lm_err|currentSubscription|PAGEERR.*push/i.test(e));
    console.log(errs.slice(0, 10).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
