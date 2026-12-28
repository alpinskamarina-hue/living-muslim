// «Хадиджа» (supabase/khadija.sql, api/_khadija.js): every push of the team goes through her. Urgent ones go at once
// under her name, the rest wait for the digest; an «утверди до 19:30» that would miss its time goes at once; the
// digest tells what waits and what came; «ещё раз» after 30 minutes; the owner's «Штаб» shows her head and her room.
// Needs lmtest with hakim.sql, katiba.sql, khabar.sql, bashir.sql, amin.sql, feedback.sql and khadija.sql.
// Run: npm run build, then LM_DIST=$PWD/dist NODE_PATH=/tmp/nm/node_modules:$(npm root -g) node tests/e2e-khadija.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/khadija/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const SECRET = 'test-secret-kh';

// The server modules call Supabase with fetch: here every /rpc/<fn> runs on the local database, and Telegram is a
// fake that records what «the owner's phone» got.
const got = [];
const realFetch = global.fetch;
global.fetch = async (url, o = {}) => {
  const u = String(url);
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1];
    const args = JSON.parse(o.body || '{}');
    const names = Object.keys(args);
    const sql = `select to_jsonb(${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})) as r`;
    const vals = names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]));
    try {
      const r = await L.q(sql, vals);
      return new Response(JSON.stringify(r[0].r), { status: 200 });
    } catch (e) { return new Response(String(e.message), { status: 400 }); }
  }
  if (u.includes('api.telegram.org')) { got.push(JSON.parse(o.body).text); return new Response('{}', { status: 200 }); }
  return realFetch(url, o);
};
process.env.TG_BOT_TOKEN = 'x'; process.env.TG_CHAT_ID = '1';

(async () => {
  await L.db.connect();
  await L.q("insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = excluded.val", [SECRET]);
  await L.q('delete from kh_items'); await L.q('delete from kh_digests');
  await L.q('delete from katiba_drafts'); await L.q('delete from khabar_items');
  // Telegram is how «the phone» is seen here: Хаким's switch tg on; Хадиджа on with her defaults.
  await L.q(`update hakim_settings set s = '{"morning":true,"urgent":true,"night":false,"tg":true}'::jsonb where id = 1`);
  const H = await import('../api/_hakim.js');
  const K = await import('../api/_khadija.js');

  console.log('1. Routing');
  await H.notify(SECRET, 'Хаким · срочно', 'Сайт: не открывается, уже 6 мин.', { agent: 'hakim', kind: 'break', night: true });
  check(got.at(-1)?.startsWith('Хадиджа · срочно · от Хакима'), `поломка сразу, под её именем: «${got.at(-1)?.split('\n')[0]}»`);
  const n0 = got.length;
  await H.notify(SECRET, 'Башир', '3 вопроса ждут ответа: reddit 2 · vk 1.', { agent: 'bashir', kind: 'ask' });
  await H.notify(SECRET, 'Хазин · касса', 'Сутки: пришло €7,98, оплат 2.', { agent: 'khazin', kind: 'info' });
  await H.notify(SECRET, 'Хаким', 'Всё работает. Вчера 31 человек, новых входов 4.', { agent: 'hakim', kind: 'morning' });
  check(got.length === n0, 'вопросы Башира, касса Хазина и утренняя сводка Хакима не пришли отдельными пушами');
  await H.notify(SECRET, 'Хазин · оплата', 'Пришла оплата: Pro · месяц, €3.99.', { agent: 'khazin', kind: 'money', eur: 3.99 });
  check(got.length === n0, 'оплата €3,99 ждёт сводки');
  await H.notify(SECRET, 'Хазин · оплата', 'Пришла оплата: Круг основателей, €250.', { agent: 'khazin', kind: 'money', eur: 250 });
  check(got.at(-1)?.includes('от Хазина') && got.at(-1)?.includes('€250'), 'оплата €250 пришла сразу (правило «от €100»)');
  const soon = new Date(Date.now() + 20 * 60000).toISOString();
  await H.notify(SECRET, 'Хабар · Умма за день', 'Сводка из 5 новостей готова. Утверди до 19:30, иначе она не уйдёт.', { agent: 'khabar', kind: 'ask', due: soon });
  check(/Хадиджа · ждёт до \d\d:\d\d · от Хабара/.test(got.at(-1) || ''), `«утверди до» раньше сводки — сразу: «${got.at(-1)?.split('\n')[0]}»`);
  // The owner switches «Пришла оплата от €100» off.
  await L.q(`update hakim_settings set s = s || '{"kh":{"rules":{"money_big":false}}}'::jsonb where id = 1`);
  const n1 = got.length;
  await H.notify(SECRET, 'Хазин · оплата', 'Пришла оплата: Ансар, €250.', { agent: 'khazin', kind: 'money', eur: 250 });
  check(got.length === n1, 'выключил правило — крупная оплата тоже ждёт сводки');
  // «Хадиджа на паузе»: the old way, the assistant's own title.
  await L.q(`update hakim_settings set s = jsonb_set(s, '{kh,on}', 'false') where id = 1`);
  await H.notify(SECRET, 'Башир', 'Проверка паузы.', { agent: 'bashir', kind: 'ask' });
  check(got.at(-1)?.startsWith('Башир\n'), 'на паузе помощник пишет сам, как раньше');
  await L.q(`update hakim_settings set s = jsonb_set(s, '{kh,on}', 'true') where id = 1`);
  await L.q("delete from kh_items where body = 'Проверка паузы.'");

  console.log('2. Digest');
  await L.q(`insert into katiba_drafts(day, at, kind, body, status) values ((now() at time zone 'Europe/Amsterdam')::date, now() + interval '1 hour', 'new', E'Кибла теперь в 1000 городах\\nТекст', 'draft')`);
  const r = await K.khadijaDigest(SECRET, 'am');
  check(r.startsWith('digest am'), `сводка собрана: ${r}`);
  const tg = got.at(-1) || '';
  check(tg.startsWith('Хадиджа · утро') && /Нужно от тебя: \d/.test(tg), `пуш сводки: «${tg.split('\n').slice(0, 2).join(' / ')}»`);
  const d = (await L.q('select * from kh_digests order by id desc limit 1'))[0];
  check(d.text.includes('Хаким: Всё работает') && d.text.includes('Башир:') && d.text.includes('Хазин:'), 'в тексте: утро Хакима, Башир, Хазин');
  check(d.text.includes('Срочного было: 2') || d.text.includes('Срочного было: 3'), 'в тексте: сколько было срочного');
  check((await K.khadijaDigest(SECRET, 'am')) === 'have', 'вторая утренняя сводка за день не уходит');
  const left = (await L.q('select count(*)::int n from kh_items where digest is null'))[0].n;
  check(left === 0, 'все дела ушли в сводку');

  console.log('3. «Ещё раз» через 30 минут');
  await L.q(`update hakim_settings set s = jsonb_set(s, '{kh,rules,repeat}', 'true') where id = 1`);
  await L.q(`update kh_items set sent = now() - interval '40 minutes' where kind = 'break'`);
  const n2 = got.length;
  await K.khadijaCron(SECRET);
  check(got.length === n2 + 1 && got.at(-1).startsWith('Хадиджа · ещё раз · от Хакима'), 'не открыл срочное 30 мин — напомнила один раз');
  await K.khadijaCron(SECRET);
  check(got.length === n2 + 1, 'второй раз не повторяет');

  console.log('4. «Штаб» у владельца');
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await H.notify(SECRET, 'Амин · почта', 'Партнёр предлагает встречу.', { agent: 'amin', kind: 'ask' });
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const O = await L.phone(br, 'O');
    await O.route('**/api/ask', (rt) => rt.fulfill({ status: 204 }));
    await O.goto(BASE + '/');
    const f = O.locator('.js-signup').first();
    await f.locator('input[name=name]').fill('Ильгиз');
    await f.locator('input[name=email]').fill('owner@test.dev');
    await f.locator('button[type=submit]').click();
    await f.locator('input[name=code]').waitFor({ timeout: 5000 });
    await f.locator('input[name=code]').fill(L.CODE);
    await f.locator('button[type=submit]').click();
    await O.waitForURL('**/app/**', { timeout: 8000 });
    await wait(2500);
    for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = O.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
    await O.goto(BASE + '/app/?go=hq'); await wait(4000);
    { const b = O.locator('.cs-dim ~ * button, button', { hasText: 'Позже' }); if (await b.count()) { await b.last().click().catch(() => {}); await wait(600); } }
    const head = O.locator('.need-head').first();
    check(await head.count() === 1, '«Решить» открывается словами Хадиджи');
    const ht = await head.innerText().catch(() => '');
    check(/Нужно от тебя: \d+|Хадиджа/.test(ht), `шапка: «${ht.replace(/\n/g, ' ').slice(0, 120)}»`);
    { const f = O.locator('.need-fold', { hasText: 'Сделали сегодня' }); await f.click(); check(await f.locator('.need-done', { hasText: 'Амин:' }).count() === 1, 'письмо Амина после сводки видно в «Сделали сегодня»'); }
    await O.screenshot({ path: OUT + '1-inbox.png' });
    check(await O.locator('.kh-push', { hasText: 'Пуши команды не приходят на этот телефон' }).count() === 1, 'без подписки на этом телефоне видна полоса «Включить пуши здесь»');
    const seen = (await L.q("select count(*)::int n from kh_items where sent is not null and seen is null"))[0].n;
    check(seen === 0, 'открыл Штаб — срочное отмечено просмотренным');
    await head.click(); await wait(1500);
    check(await O.locator('.kh-dig').count() >= 1, 'комната Хадиджи: сводки');
    await O.screenshot({ path: OUT + '2-room.png', fullPage: true });
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Срочное сразу' }).click(); await wait(500);
    const sw = O.locator('.kh-sw', { hasText: 'Пришла оплата от €100' }).locator('input');
    check(!(await sw.isChecked()), 'правило «от €100» показано выключенным (как в базе)');
    await sw.check(); await wait(1200);
    const s = (await L.q('select s from hakim_settings where id = 1'))[0].s;
    check(s.kh?.rules?.money_big === true && s.kh?.rules?.repeat === true && s.tg === true, 'включил — сохранилось, остальные правила и настройки Хакима целы');
    await O.screenshot({ path: OUT + '3-urgent.png', fullPage: true });
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Время' }).click(); await wait(400);
    await O.locator('.kh-times select').first().selectOption('07:30'); await wait(1200);
    const s2 = (await L.q('select s from hakim_settings where id = 1'))[0].s;
    check(s2.kh?.am === '07:30', 'утро перенёс на 07:30');
    await O.screenshot({ path: OUT + '4-times.png', fullPage: true });
    // Team: Хадиджа first.
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    const first = await O.locator('.hq-ag').first().innerText();
    check(first.includes('Хадиджа'), 'в «Команде» Хадиджа первая');
  } finally { await br.close(); srv.close(); }
  await L.db.end();
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
