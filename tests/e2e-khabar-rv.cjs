// «После Рашида» (08.12.2026, макет /mnt/project-files/khabar-rashid/mockup.png) on the owner's screens: the level in
// Хабар's rules, «Выйдет само» with Рашид's ✓ and «у Рашида», a returned-2-times news in «Ждут тебя» with the reason,
// Рашид's verdict under a draft, Рашид's tab «Новости». Needs lmtest with khabar.sql, rashid.sql, team-boost.sql and
// khabar-rashid.sql. Run: npm run build, then LM_DIST=$PWD/dist NODE_PATH=/tmp/nm/node_modules:$(npm root -g) node tests/e2e-khabar-rv.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/khabar-rv/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

(async () => {
  await L.db.connect();
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q(`update khabar_items set status = 'skipped', meta = coalesce(meta, '{}'::jsonb) - 'rv' where status in ('draft', 'held', 'skipped')`);
  await L.q(`update khabar_cfg set cfg = cfg || '{"hired": true, "off": false, "trust": {"lvl": "rashid"}}'::jsonb where id = 1`);
  const srcs = JSON.stringify([{ n: 'Anadolu', u: 'https://a.example/1' }]);
  const ins = (tag, body, ago, rv) => L.q(`insert into khabar_items(day, kind, tag, body, en, mean, srcs, official, link, status, k, created, meta)
    values (current_date, 'news', $1, $2, $3, $4, $5::jsonb, false, '{"l":"Мечети рядом","u":"/mosques"}'::jsonb, 'draft', md5(random()::text), now() - $6::interval, $7::jsonb) returning id`,
    [tag, body, `Title in English\n${'e'.repeat(60)}`, 'Что это значит: в Казани стало больше мест для пятничного намаза.', srcs, ago, rv ? JSON.stringify({ rv }) : null]);
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  await ins('culture', 'Рохинджа: 1,3 млн беженцев всё ещё в лагерях Бангладеш\nТекст.', '20 minutes', { st: 'ok', at: ago(3), n: 0, key: 'беженцы рохинджа',
    checks: [{ ok: true, t: 'заголовок 58 знаков, ключ «беженцы рохинджа»' }, { ok: true, t: 'ответ для ИИ-поиска: кто, где, сколько' }, { ok: true, t: 'источник, EN есть' }],
    changed: [{ f: 'заголовок', from: 'Рохинджа: беда продолжается', to: 'Рохинджа: 1,3 млн беженцев всё ещё в лагерях Бангладеш' }], hist: [{ st: 'ok', at: ago(3) }] });
  await ins('ummah', 'Индонезия объявила даты Рамадана 2027\nТекст.', '4 minutes', null);
  await ins('ummah', 'Новый закон о хиджабе во Франции\nТекст.', '50 minutes', { st: 'owner', at: ago(10), n: 2, notes: ['нет второго источника', 'слишком похоже на новость BBC'],
    checks: [{ ok: false, t: 'один источник' }], hist: [{ st: 'back', at: ago(30) }, { st: 'fixed', at: ago(20) }, { st: 'back', at: ago(10) }] });
  await ins('mosque', 'Мечеть в Берлине\nТекст.', '30 minutes', { st: 'back', at: ago(5), n: 1, notes: ['заголовок общий, никто так не ищет'], checks: [{ ok: false, t: 'заголовок общий' }], hist: [{ st: 'back', at: ago(5) }] });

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

    console.log('1. «Решить»');
    const sec = O.locator('.hq-sec', { hasText: 'Выйдет само' });
    check(await sec.count() === 1 && /Выйдет само · 3/i.test(await sec.innerText()), `«${(await sec.innerText().catch(() => '')).replace(/\n/g, ' ')}»: одобренная + 2 у Рашида`);
    const rows = await O.locator('.tbx-row').allInnerTexts();
    check(/Рохинджа[\s\S]*Рашид ✓[\s\S]*поправил заголовок[\s\S]*через \d+ мин/.test(rows[0] || ''), `одобренная первой: «${(rows[0] || '').replace(/\n/g, ' ').slice(0, 110)}»`);
    check(rows.some((r) => /Индонезия[\s\S]*Рашид проверяет[\s\S]*у Рашида/.test(r)), 'новая: «Рашид проверяет»');
    check(rows.some((r) => /Берлин[\s\S]*Хабар правит, 1 из 2/.test(r)), 'возвращённая: «Хабар правит, 1 из 2»');
    check(await O.locator('.kh-why', { hasText: 'Рашид вернул 2 раза' }).count() === 1, 'хиджаб: ждёт тебя, «Рашид вернул 2 раза»');
    await O.screenshot({ path: OUT + '1-inbox.png', fullPage: true });
    await O.locator('.tbx-row').first().locator('button', { hasText: 'Посмотреть' }).click(); await wait(500);
    check(await O.locator('.krv-note', { hasText: 'Рашид ✓ одобрил' }).count() === 1 && await O.locator('.krv-chg', { hasText: 'беда продолжается' }).count() === 1, 'под новостью: вердикт Рашида и что он поправил');
    await O.locator('.krv-note').first().screenshot({ path: OUT + '2-verdict.png' });

    console.log('2. Доверие Хабара');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.hq-ag', { hasText: 'Хабар' }).click(); await wait(1200);
    await O.locator('button', { hasText: 'Правила' }).first().click(); await wait(600);
    check(await O.locator('.tbx-lvls button[aria-pressed=true]', { hasText: 'После проверки Рашида' }).count() === 1, 'выбран уровень «После проверки Рашида»');
    check(await O.locator('.krv-off', { hasText: 'Рашид проверит сам' }).count() === 2 && await O.locator('.krv-how').count() === 1, '«Один источник» и «⚠» — Рашид проверит сам');
    await O.locator('.tbx-box').screenshot({ path: OUT + '3-trust.png' });
    await O.locator('.tbx-lvls button', { hasText: 'Всегда спрашивать' }).click(); await wait(1200);
    check((await L.q('select cfg->\'trust\'->>\'lvl\' l from khabar_cfg where id = 1'))[0].l === 'ask', 'переключение сохраняется');
    await O.locator('.tbx-lvls button', { hasText: 'После проверки Рашида' }).click(); await wait(1200);
    check((await L.q('select cfg->\'trust\'->>\'lvl\' l from khabar_cfg where id = 1'))[0].l === 'rashid', 'и обратно на «После Рашида»');

    console.log('3. Рашид → Новости');
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.hq-ag', { hasText: 'Рашид' }).click(); await wait(1500);
    const tab = O.locator('.hk-tabs button', { hasText: 'Новости' });
    check(await tab.count() === 1, 'у Рашида вкладка «Новости»');
    if (await tab.count()) {
      await tab.click(); await wait(1500);
      const kp = (await O.locator('.krv-kp').innerText()).replace(/\s+/g, ' ');
      check(/3 проверил 1 одобрил 3 вернул 1 к тебе/.test(kp), `цифры: «${kp}»`);
      check(await O.locator('.krv-row', { hasText: 'нет второго источника' }).count() === 1, 'чаще всего возвращаю за…');
      check(/Сейчас · 2/i.test(await O.locator('.hq-sec', { hasText: 'Сейчас' }).innerText()), 'сейчас у Рашида 2');
      await O.screenshot({ path: OUT + '4-rashid.png', fullPage: true });
    }
  } finally { await br.close(); srv.close(); }
  await L.q(`update khabar_items set status = 'skipped' where status = 'draft'`);
  await L.q(`update khabar_cfg set cfg = cfg - 'trust' where id = 1`);
  await L.db.end();
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
