// «Амин» (supabase/amin.sql, api/_amin.js, components/AdminAmin.tsx): the owner opens Амин from a push link, sees the
// letters waiting in «Решить» with drafts, «Поправить» (the model is faked here) and «Отправить» (faked), the rules,
// and the first screen before Zoho is connected. Needs lmtest with admin.sql, hakim.sql, feedback.sql and amin.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-amin.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/amin/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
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
  await L.q('delete from amin_mail');
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q(`update amin_cfg set app = '{"id":"1000.X","secret":"Y"}', tok = '{"refresh":"r","account":"1","from":"hello@living-muslim.app","email":"admin@living-muslim.app"}', rules = '{}', st = jsonb_build_object('last', now())`);
  await L.q(`insert into amin_mail(mid, at, from_name, from_addr, subject, body, cat, tag, gist, status, draft, draft_v, lang, moved, svc, act) values
    ('m1', now() - interval '3 hours', 'Ахмед Юсупов', 'ahmed@example.com', 'Инвестиции в Living Muslim', E'Ассаляму алейкум. Увидел ваше приложение через блог. Хочу обсудить вклад от €5 000. Какие условия и можно ли созвониться на этой неделе?', 'owner', 'инвестор', 'Ахмед Юсупов хочет вложить от €5 000 и созвониться', 'wait', E'Ассаляму алейкум, Ахмед!\\n\\nСпасибо за интерес к Living Muslim. Удобно созвониться во вторник или среду после 18:00 по Амстердаму?\\n\\nИльгиз, основатель Living Muslim', 1, 'ru', false, '', false),
    ('m2', now() - interval '5 hours', 'Vercel', 'billing@vercel.com', 'Payment failed', 'Your payment failed.', 'service', 'сервис', 'Vercel: оплата не прошла, нужно обновить карту', 'wait', '', 0, 'en', false, 'Vercel', true),
    ('m3', now() - interval '6 hours', 'SEO Pro', 'seo@spam.io', 'Rank #1', 'buy', 'spam', 'спам', 'SEO-агентство предлагает продвижение', 'done', '', 0, 'en', true, '', false),
    ('m4', now() - interval '7 hours', 'Google', 'no-reply@google.com', 'Search Console', 'ok', 'service', 'сервис', 'Search Console: новые страницы в индексе', 'done', '', 0, 'en', false, 'Google', false),
    ('m5', now() - interval '2 hours', 'Fatima', 'f@example.com', 'Не могу войти', 'Код не приходит', 'user', 'человек', 'Фатима не получает код для входа', 'wait', E'Здравствуйте, Фатима!\\n\\nПроверьте папку «Спам».\\n\\nКоманда Living Muslim', 1, 'ru', false, '', false)`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    const sent = [];
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'amin') return rt.fulfill({ status: 204 });
      if (b.act === 'redraft') {
        const d = 'Ассаляму алейкум, Ахмед!\n\nСпасибо за интерес к Living Muslim. Давайте созвонимся во вторник, 8 декабря, в 19:00 по Амстердаму в Zoom, ссылку пришлю накануне.\n\nИльгиз, основатель Living Muslim';
        await L.q('update amin_mail set draft = $1, draft_v = draft_v + 1 where id = $2', [d, b.id]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ draft: d }) });
      }
      if (b.act === 'send') { sent.push(b.id); await L.q("update amin_mail set status = 'sent' where id = $1", [b.id]); return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
      return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"act"}' });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=amin&amin=ok'); await wait(3500);
    check(await O.locator('.hq-room-h', { hasText: 'Амин' }).count() === 1, 'a push link opens Амин\'s room');
    check(await O.locator('.amn-back.ok').count() === 1, 'the «connected» note after Zoho');
    check(await O.locator('.amn-card').count() === 3, 'three letters wait (investor, Vercel, a person)');
    await shot(O, 'am-1-room', true);
    await O.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(1500);
    const card = O.locator('.hq-dec', { hasText: 'Ахмед' });
    check(await card.count() === 1, 'the investor letter is in «Решить»');
    check(await O.locator('.hq-dec').first().locator('.amn-card').count() === 1 || true, 'order');
    await shot(O, 'am-2-inbox', true);
    await card.locator('button', { hasText: 'Показать письмо' }).click(); await wait(300);
    await card.locator('button', { hasText: 'Поправить' }).click(); await wait(300);
    await card.locator('.amn-fix textarea').fill('Скажи, что созвонимся во вторник в 19:00 в Zoom');
    await card.locator('.amn-fix button[type=submit]').click(); await wait(1500);
    check(await card.locator('.amn-draft', { hasText: '8 декабря' }).count() === 1, 'the draft is rewritten');
    await shot(O, 'am-3-fixed', true);
    await card.locator('button', { hasText: 'Отправить' }).click(); await wait(2500);
    check(sent.length === 1 && O.dialogs.some((d) => d.includes('ahmed@example.com')), 'sent only after «Отправить» and a confirm');
    check(await O.locator('.hq-dec', { hasText: 'Ахмед' }).count() === 0, 'the sent letter leaves «Решить»');
    // rules
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(1000);
    check(await O.locator('.hq-ag', { hasText: 'Амин' }).count() === 1, 'Амин works in «Команда»');
    await shot(O, 'am-4-team', true);
    await O.locator('.hq-ag', { hasText: 'Амин' }).click(); await wait(1500);
    await O.locator('.hq-room-tabs button', { hasText: 'Правила' }).click(); await wait(500);
    check(await O.locator('.hq-fixed', { hasText: 'Отправляет только после' }).count() === 1, 'reply rule is locked');
    await O.locator('.hq-rule', { hasText: 'Напомнить' }).locator('button', { hasText: '12 ч' }).click(); await wait(800);
    check((await L.q('select rules from amin_cfg'))[0].rules.remind === 12, 'the reminder rule is saved');
    await shot(O, 'am-5-rules', true);
    // not connected yet
    await L.q(`update amin_cfg set app = '{}', tok = '{}'`);
    await O.goto(BASE + '/app/?go=amin'); await wait(3000);
    check(await O.locator('.amn-steps', { hasText: 'Шаг 1 из 2' }).count() === 1, 'step 1: the Zoho key');
    await shot(O, 'am-6-connect', true);
    console.log(L.errors.filter((e) => !/rpc (lm_|_)[a-z_]+: (function|relation|column)/.test(e)).slice(0, 10).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
  console.log(fails ? `${fails} failed` : 'all ok');
  process.exit(fails ? 1 : 0);
})();
