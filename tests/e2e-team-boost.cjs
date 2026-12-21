// «Команда: доверие, навыки, связи, польза» (08.12.2026, макет /mnt/project-files/team-boost/mockup.png) on the owner's
// screens: «Выйдет само» in «Решить», «Доверие» in Хабар's rules, «Связи» in «Команда», «Навыки» in a room's
// «Обучение», the card «Польза за неделю». Needs lmtest with khabar.sql, katiba.sql, learn.sql, khadija.sql, rashid.sql
// and team-boost.sql. Run: npm run build, then LM_DIST=$PWD/dist NODE_PATH=/tmp/nm/node_modules:$(npm root -g) node tests/e2e-team-boost.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/team-boost/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5199, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const SECRET = 'test-secret-kh';
const realFetch = global.fetch;
global.fetch = async (url, o = {}) => {
  const u = String(url);
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1];
    const args = JSON.parse(o.body || '{}');
    const names = Object.keys(args);
    try {
      const r = await L.q(`select to_jsonb(${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})) as r`, names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n])));
      return new Response(JSON.stringify(r[0].r), { status: 200 });
    } catch (e) { return new Response(String(e.message), { status: 400 }); }
  }
  return realFetch(url, o);
};

(async () => {
  await L.db.connect();
  await L.q("insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = excluded.val", [SECRET]);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from khabar_items'); await L.q('delete from katiba_drafts');
  await L.q(`update khabar_cfg set cfg = cfg || '{"hired": true, "off": false, "trust": {"lvl": "hour", "log": [{"a":"ok","id":1,"at":"2026-12-01T00:00:00Z"}]}}'::jsonb where id = 1`);
  const srcs = JSON.stringify([{ n: 'Anadolu', u: 'https://a.example/1' }, { n: 'TRT', u: 'https://b.example/1' }]);
  const ins = (tag, body, ago) => L.q(`insert into khabar_items(day, kind, tag, body, en, mean, srcs, official, link, status, k, created)
    values (current_date, 'news', $1, $2, $3, $4, $5::jsonb, false, '{"l":"Мечети рядом","u":"/mosques"}'::jsonb, 'draft', md5(random()::text), now() - $6::interval)`,
    [tag, body, `Title in English\n${'e'.repeat(60)}`, 'Что это значит: в Казани стало больше мест для пятничного намаза.', srcs, ago]);
  await ins('culture', 'Казань: новая мечеть на 2000 человек открылась в центре\nТекст новости о мечети.', '18 minutes');
  await ins('help', 'Наводнение в Пакистане: сбор помощи пострадавшим семьям\nТекст.', '20 minutes');
  // Рашид's shelf: 20 rules, two of them alike, one counted this week.
  await L.q(`delete from learn_rules where agent = 'rashid'`);
  const W = ['заголовок', 'описание', 'картинки', 'ссылки', 'скорость', 'разметка', 'вопросы', 'таблицы', 'видео', 'карта', 'авторы', 'отзывы', 'цены', 'город', 'намаз', 'кибла', 'умра', 'рамадан'];
  for (const w of W) await L.q(`insert into learn_rules(agent, t, kind, status) values ('rashid', $1, 'do', 'on')`, [`Следи за темой «${w}»`]);
  await L.q(`insert into learn_rules(agent, t, kind, status) values ('rashid', 'Источник и дата публикации под каждой статьёй блога', 'do', 'on'), ('rashid', 'Дата публикации и источник видны под статьёй блога', 'do', 'on')`);
  const r0 = (await L.q(`select id from learn_rules where agent = 'rashid' order by id limit 1`))[0].id;
  await L.q(`insert into learn_hits(rule_id, n) values ($1, 23) on conflict do nothing`, [r0]);
  const U = await import('../api/_team_use.js');
  await U.teamUse(SECRET, '2026-12-07');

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
    { const b = O.locator('button', { hasText: 'Позже' }); if (await b.count()) { await b.last().click().catch(() => {}); await wait(600); } }

    console.log('1. «Решить»: выйдет само');
    const sec = O.locator('.hq-sec', { hasText: 'Выйдет само' });
    check(await sec.count() === 1 && /Выйдет само · 1/i.test(await sec.innerText()), '«Выйдет само · 1»: спокойная новость');
    const row = O.locator('.tbx-row').first();
    check(/Казань/.test(await row.innerText()) && /через 4\d мин/.test(await row.innerText()), `строка с таймером: «${(await row.innerText()).replace(/\n/g, ' ').slice(0, 90)}»`);
    check(await O.locator('.kh-why.kh-ask', { hasText: 'Про деньги и помощь' }).count() === 1, 'сбор помощи ждёт тебя с причиной');
    check(await O.locator('.tus-top', { hasText: 'Польза за неделю 30.11–06.12' }).count() === 1, 'карточка «Польза за неделю» в «Решить»');
    await O.screenshot({ path: OUT + '1-inbox.png', fullPage: true });
    await O.locator('.tus-top').click(); await wait(400);
    check(await O.locator('.tus-row').count() === 9, 'польза: 9 строк');
    await O.locator('.tus-row', { hasText: 'Хабар' }).click(); await wait(400);
    check(await O.locator('.tus-h', { hasText: 'Хабар' }).count() === 1, 'тап: польза одного помощника');
    await O.screenshot({ path: OUT + '2-use.png', fullPage: true });
    await O.locator('.tus .link-btn', { hasText: 'Вся команда' }).click(); await wait(300);
    await row.locator('button', { hasText: 'Остановить' }).click(); await wait(2500);
    const tr = (await L.q('select cfg->\'trust\' t from khabar_cfg where id = 1'))[0].t;
    check((tr.stop_ids || []).length === 1, 'остановил одну: она ждёт тебя');
    check(await O.locator('.tbx-row').count() === 0, '«Выйдет само» опустело');

    console.log('2. Доверие Хабара');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.hq-ag', { hasText: 'Хабар' }).click(); await wait(1200);
    await O.locator('button', { hasText: 'Правила' }).first().click(); await wait(600);
    check(await O.locator('.tbx-box').count() === 1, 'в правилах блок «Как выходят новости»');
    await O.locator('.tbx-lvls button', { hasText: 'Сам сразу' }).click(); await wait(1500);
    const tr2 = (await L.q('select cfg->\'trust\' t from khabar_cfg where id = 1'))[0].t;
    check(tr2.lvl === 'now' && (tr2.stop_ids || []).length === 1, 'уровень «Сам сразу» сохранён, остановленная осталась');
    await O.screenshot({ path: OUT + '3-trust.png', fullPage: true });

    console.log('3. Связи');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    { const b = O.locator('.tk-subs button', { hasText: 'Связи' }); if (await b.count()) await b.click(); }
    await wait(600);
    check(await O.locator('.lnk-row').count() === 8, '7 поводов + «Отвечать без меня»');
    await O.locator('.lnk-row', { hasText: 'Башир → Рашид' }).locator('input').uncheck(); await wait(1500);
    const s = (await L.q('select s from hakim_settings where id = 1'))[0].s;
    check(s.links?.bashir_rashid === false, 'выключил «Башир → Рашид» — сохранилось');
    await O.screenshot({ path: OUT + '4-links.png', fullPage: true });

    console.log('4. Навыки Рашида');
    await O.locator('.tk-subs button', { hasText: 'Помощники' }).click(); await wait(500);
    await O.locator('.hq-ag', { hasText: 'Рашид' }).click(); await wait(1200);
    await O.locator('button', { hasText: 'Обучение' }).first().click(); await wait(1500);
    const sk = O.locator('.aln-sk-top');
    check(await sk.count() === 1 && /^2\d/.test(await sk.innerText()) && /в работу идут 15/.test(await sk.innerText()), `«${(await sk.innerText().catch(() => '')).replace(/\n/g, ' ').slice(0, 90)}»`);
    check(await O.locator('.aln-sk', { hasText: 'сработало 23 раза' }).count() === 1, 'работающее правило со счётчиком');
    check(await O.locator('.aln-merge').count() === 1, 'похожие правила: «Слить в одно?»');
    await O.screenshot({ path: OUT + '5-skills.png', fullPage: true });
    await O.locator('.aln-merge button', { hasText: 'Слить' }).click(); await wait(1500);
    const off = (await L.q(`select count(*)::int n from learn_rules where agent = 'rashid' and status = 'off'`))[0].n;
    check(off === 1, 'слил: второе правило выключено, первое дополнено');
  } finally { await br.close(); srv.close(); }
  await L.q('delete from khabar_items'); await L.q(`delete from learn_rules where agent = 'rashid'`); await L.q(`delete from rashid_kv where k like 'use:%'`);
  await L.q(`update khabar_cfg set cfg = cfg - 'trust' where id = 1`); await L.q(`update hakim_settings set s = s - 'links' where id = 1`);
  await L.db.end();
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
