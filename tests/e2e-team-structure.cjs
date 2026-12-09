// Схема команды (09.12.2026, макет /mnt/project-files/team-structure утверждён) on the owner's screens:
// «Команда» → «Схема», Хаким's «Техзадачи» («Отдать Claude»), the board without Рашид hired, «Связи» with the two new
// ones, Хадиджа's «Инвесторы и основатели». Needs lmtest with khadija.sql, rashid.sql, hakim.sql, team-structure.sql.
// Run: npm run build, then LM_DIST=$PWD/dist NODE_PATH=/tmp/nm/node_modules:$(npm root -g) node tests/e2e-team-structure.cjs
const L = require('./e2e-lib.cjs');
const OUT = process.env.SHOTS || __dirname + '/shots/team-structure/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

(async () => {
  await L.db.connect();
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q(`update rashid_cfg set cfg = cfg || '{"hired": false}'::jsonb where id = 1`);
  const now = new Date().toISOString();
  const list = [
    { id: 'h1', to: 'hakim', from: 'safir:code', parent: 's1', t: 'Сафир: нужен код. Добавь публикацию в Facebook из плана недели', why: 'Нужно встроить в api/_safir.js.', st: 'ok', at: now, sent: now },
    { id: 's1', to: 'safir', from: 'board', t: 'Добавь публикацию в Facebook из плана недели', why: '', st: 'took', at: now, sent: now, hakim: 'h1', ans: 'Это нужно встроить в код.', ans_at: now, by: 'ответил и передал Хакиму: нужен код' },
    { id: 'k1', to: 'kutubi', from: 'khabar:auto', t: 'Найди книгу о хадже на русском для «Для всех»', why: '', st: 'ok', at: now, sent: now },
  ];
  await L.q(`insert into rashid_kv(k, v) values ('tasks', $1::jsonb) on conflict (k) do update set v = excluded.v`, [JSON.stringify({ list })]);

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

    console.log('1. Схема');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.tk-subs button', { hasText: 'Схема' }).click(); await wait(600);
    check(await O.locator('.tsc-head', { hasText: 'Хадиджа · глава аппарата' }).count() === 1, 'Хадиджа наверху');
    check(await O.locator('.tsc-face').count() === 11, '11 помощников под ней');
    check(await O.locator('.tsc-links span').count() === 8, 'включены 8 связей (одна выключена по умолчанию)');
    await O.screenshot({ path: OUT + '1-scheme.png', fullPage: true });
    await O.locator('.tsc-face', { hasText: 'Хаким' }).click(); await wait(1200);

    console.log('2. Техзадачи Хакима');
    await O.locator('button', { hasText: 'Задачи' }).first().click(); await wait(800);
    check(await O.locator('.tk-tech .tk-card').count() === 1, 'одна техзадача от Сафира');
    await O.screenshot({ path: OUT + '2-tech.png', fullPage: true });
    await O.locator('.tk-tech button', { hasText: 'Отдать Claude' }).click(); await wait(1500);
    const l2 = (await L.q(`select v from rashid_kv where k = 'tasks'`))[0].v.list;
    check(l2.find((x) => x.id === 'h1').code === true, 'отдал Claude: code true');
    check(/Хаким передал Claude/.test(l2.find((x) => x.id === 's1').by), 'задача Сафира знает');

    console.log('3. Доска без Рашида');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.tk-subs button', { hasText: 'Доска задач' }).click(); await wait(800);
    check(await O.locator('.tk-card').count() >= 3, 'задачи видны, хотя Рашид не нанят');
    await O.screenshot({ path: OUT + '3-board.png', fullPage: true });

    console.log('4. Связи');
    await O.locator('.tk-subs button', { hasText: 'Связи' }).click(); await wait(600);
    check(await O.locator('.lnk-row', { hasText: 'Хабар → Сафир' }).count() === 1 && await O.locator('.lnk-row', { hasText: 'Кутуби → Катиба' }).count() === 1, 'две новые связи');
    await O.screenshot({ path: OUT + '4-links.png', fullPage: true });

    console.log('5. Хадиджа: инвесторы и основатели');
    await O.locator('.tk-subs button', { hasText: 'Помощники' }).click(); await wait(500);
    await O.locator('.hq-ag', { hasText: 'Хадиджа' }).click(); await wait(1200);
    await O.locator('button', { hasText: 'Срочное сразу' }).first().click(); await wait(600);
    check(await O.locator('.kh-sw', { hasText: 'Заявка инвестора' }).count() === 1 && await O.locator('.kh-sw', { hasText: 'Копия в Telegram' }).count() === 1, 'переключатели инвесторов, основателей и копии');
    await O.locator('.kh-sw', { hasText: 'Заявка инвестора' }).scrollIntoViewIfNeeded();
    await O.screenshot({ path: OUT + '5-urgent.png', fullPage: true });
  } finally { await br.close(); srv.close(); if (L.errors.length) console.log('rpc errors:', [...new Set(L.errors)].slice(0, 10)); }
  await L.q(`delete from rashid_kv where k = 'tasks'`);
  await L.db.end();
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
