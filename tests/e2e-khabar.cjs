// «Хабар», Living Muslim News (supabase/khabar.sql, api/_khabar.js): the owner sees the news Хабар brought in «Штаб»
// (his room and «Решить»), changes one with «Поправить» (the model is faked here), publishes one, removes one, builds
// «Умма за день»; a brother opens the main circle and sees the news post with its card, sources and the filter.
// Needs lmtest with posts.sql, open-circles.sql, hakim.sql, katiba.sql and khabar.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-khabar.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/khabar/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(1200); };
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
  await consent(pg);
}
// «Подтверди согласие» covers the screen for a new account: tick both and go on.
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
const pickGender = async (pg, t) => { const b = pg.locator('.oc-gender button', { hasText: t }); if (await b.count()) { await b.first().click(); await wait(1500); } };

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from circle_posts');
  await L.q('delete from khabar_items');
  await L.q('delete from khabar_seen');
  await L.q(`update khabar_cfg set cfg = '{"hired": true}'::jsonb, st = jsonb_build_object('last', now() - interval '20 minutes', 'errors', '{"ansar": "HTTP 404"}'::jsonb)`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  // What api/_khabar.js saves after a round: two news, one put aside, and the verdicts of what he read.
  await L.q(`insert into khabar_items(day, tag, body, en, mean, mean_en, dua, srcs, official, link, status, why, k) values
    (current_date, 'umrah', E'Саудовская Аравия продлила визу для умры до 90 дней\\nМинистерство хаджа и умры сообщило, что с 1 января виза для умры будет действовать 90 дней вместо 30 для паломников из всех стран.',
      E'Saudi Arabia extends the Umrah visa to 90 days\\nThe Ministry of Hajj and Umrah said that from 1 January the Umrah visa will be valid for 90 days instead of 30, for pilgrims from all countries.',
      'Больше времени на поездку: можно собрать круг и поехать вместе.', 'More time for the trip: you can gather a circle and go together.', null,
      '[{"n":"Arab News","u":"https://www.arabnews.com/node/1"},{"n":"SPA (Саудовское агентство)","u":"https://www.spa.gov.sa/2"}]', true,
      '{"l":"Собрать круг на умру","l_en":"Gather an Umrah circle","u":"/app/?umrah=open"}', 'draft', '', 'arabnews.com/node/1'),
    (current_date, 'help', E'Наводнение в Пакистане: 40 000 семей без крова\\nВ трёх провинциях закрыты школы, фонды собирают помощь пострадавшим.',
      E'Floods in Pakistan: 40,000 families without shelter\\nSchools are closed in three provinces, charities are collecting aid.',
      'Можно помочь садакой через проверенные фонды.', 'You can help with sadaqa through trusted charities.',
      '{"ar":"اللَّهُمَّ ارْحَمْهُمْ وَاحْفَظْهُمْ","ru":"О Аллах, помилуй их и защити их","en":"O Allah, have mercy on them and protect them"}',
      '[{"n":"Anadolu","u":"https://www.aa.com.tr/en/3"},{"n":"Al Jazeera","u":"https://www.aljazeera.com/news/4"}]', false,
      '{"l":"Садака","l_en":"Sadaqa","u":"/app/?go=sadaqa"}', 'draft', '', 'aa.com.tr/en/3'),
    (current_date, 'culture', E'В Казани открыли мечеть, построенную на средства жителей\\nМечеть на 500 человек строили три года.',
      E'A mosque built by residents opens in Kazan\\nThe mosque for 500 people took three years to build.', '', '', null,
      '[{"n":"Islamnews","u":"https://islamnews.ru/5"}]', false, null, 'draft', '', 'islamnews.ru/5'),
    (current_date, 'ummah', E'Спор о дате начала месяца\\nДва совета по-разному определили начало месяца.', E'Dispute over the start of the month\\nx', '', '', null,
      '[{"n":"5Pillars","u":"https://5pillarsuk.com/6"}]', false, null, 'held', 'спор между советами, рядом с фикхом', '5pillarsuk.com/6')`);
  // «Новости с пользой»: a practical item with the fact and «Что делать».
  await L.q(`insert into khabar_items(day, tag, body, en, mean, mean_en, srcs, official, status, k, u) values
    (current_date, 'ummah', E'Духовное управление Казахстана назвало дату начала Рамадана\\nРамадан 2027 в Казахстане начнётся 8 февраля, сообщило ДУМК.',
      E'Kazakhstan names the start of Ramadan\\nRamadan 2027 in Kazakhstan begins on 8 February, the Spiritual Administration said.', '', '',
      '[{"n":"ДУМК","u":"https://muftyat.kz/1"},{"n":"Kazinform","u":"https://inform.kz/2"}]', true, 'draft', 'muftyat.kz/1',
      '{"topic":"ramadan","country":"KZ","city":null,"fact":"Начало Рамадана в Казахстане: 8 февраля 2027","fact_en":"Ramadan in Kazakhstan begins on 8 February 2027","todo":["Уточни время сухура в своей мечети","Поставь цель на Рамадан"],"todo_en":["Check suhoor time in your mosque","Set a Ramadan goal"]}')`);
  await L.q(`insert into khabar_seen(k, v) select 'x.com/' || g, (array['off','off','off','politics','dup','fiqh'])[1 + g % 6] from generate_series(1, 30) g`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    // 1. The owner: a push link opens Хабар's room in «Штаб»
    const O = await L.phone(br, 'O');
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'khabar') return rt.fulfill({ status: 204 });
      if (b.act === 'rewrite' && /Всегда/.test(b.ask)) {
        await L.q(`update khabar_items set body = '🇸🇦 ' || body, meta = jsonb_build_object('rules', '[]'::jsonb) where id = $1`, [b.id]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ item: { id: b.id }, reply: 'Поставил флаг 🇸🇦.', rule: 'Ставь флаг страны в начале заголовка' }) });
      }
      if (b.act === 'rewrite' && b.full) {
        await L.q(`update khabar_items set body = body || E'\\nКаждой визе дают 90 дней.\\nПродлевать на месте не нужно.', meta = coalesce(meta, '{}') || '{"full": {"n": "SPA", "w": 1800}}' where id = $1`, [b.id]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ item: { id: b.id }, reply: 'Открыл статью SPA и дописал два абзаца.' }) });
      }
      if (b.act === 'rewrite') {
        await L.q(`update khabar_items set body = E'Виза для умры теперь 90 дней\\nС 1 января виза для умры действует 90 дней вместо 30, для паломников из всех стран.', edited = now() where id = $1`, [b.id]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ item: { id: b.id }, reply: 'Сделал короче, на обоих языках.' }) });
      }
      if (b.act === 'check') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ feeds: [{ k: 'aljazeera', n: 'Al Jazeera', on: true, items: 25, error: null }, { k: 'ansar', n: 'Ансар', on: true, items: 0, error: 'HTTP 404' }] }) });
      if (b.act === 'digest') {
        await L.q(`insert into khabar_items(day, kind, tag, body, en, srcs, link, status, at) values (current_date, 'digest', 'ummah', E'Умма за день · 6 декабря\\n1. Виза для умры теперь 90 дней\\n2. Наводнение в Пакистане: 40 000 семей без крова\\n\\nДуа дня: О Аллах, помилуй их и защити их', E'The Ummah today · 6 December\\n1. Umrah visa now 90 days', '[]', '{"l":"Все новости","l_en":"All news","u":"/app/?common=1"}', 'draft', now() + interval '1 hour')`);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: 'digest 9' }) });
      }
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: 'read 0, saved 0' }) });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=khabar'); await wait(3500); await consent(O);
    check(await O.locator('.hq-room.r-khabar').count() === 1, 'a push link opens Хабар\'s room');
    check(await O.locator('.kh-room .kh-dr.st-draft').count() === 4, 'four news wait');
    const rm = O.locator('.kh-dr', { hasText: 'Казахстана' });
    check(await rm.locator('.kh-tag.use', { hasText: 'Казахстан' }).count() === 1, '«С пользой · Казахстан» badge');
    check(await rm.locator('.kh-use li').count() === 2 && await rm.locator('.kh-use small', { hasText: 'Что делать' }).count() === 1, '«Что делать» with 2 steps');
    check(await O.locator('.kh-room .kh-dr.st-held').count() === 1, 'one put aside («Отложил сам»)');
    check(await O.locator('.kh-off').count() >= 3, '«Отсеял сам» shows the reasons');
    check(await O.locator('.kh-dr', { hasText: 'Казани' }).locator('.kh-srcs .one').count() === 1, '1 source is marked');
    check(await O.locator('.kh-dr', { hasText: 'Пакистане' }).locator('.kh-dua').count() === 1, 'the dua is shown for people in trouble');
    await shot(O, 'kh-1-room', true);
    const visa = O.locator('.kh-dr', { hasText: 'Arab News' }).first();
    await visa.locator('.kt-lang button', { hasText: 'EN' }).click(); await wait(300);
    check(await visa.locator('.kt-prev', { hasText: 'Saudi Arabia extends' }).count() === 1, 'EN preview');
    await visa.locator('.kt-lang button', { hasText: 'RU' }).click();
    await visa.locator('.kt-acts button', { hasText: 'Поправить' }).click(); await wait(300);
    await O.locator('.kt-fix .kt-chips button', { hasText: 'Короче' }).click(); await wait(2000);
    check(await O.locator('.kt-fix p.her', { hasText: 'Сделал короче' }).count() === 1, 'Хабар answers after «Короче»');
    check(await O.locator('.kh-dr', { hasText: 'Виза для умры теперь 90 дней' }).count() === 1, 'the item shows the new text');
    await shot(O, 'kh-2-fix', true);
    // Хабар учится: «всегда…» → «Запомнить как правило?»
    await O.locator('.kt-fix textarea').fill('Всегда ставь флаг страны в начале заголовка');
    await O.locator('.kt-fix button[type=submit]').click(); await wait(2000);
    check(await O.locator('.kh-keep', { hasText: 'Ставь флаг страны' }).count() === 1, 'Хабар offers to remember a lasting wish');
    await O.locator('.kh-keep button', { hasText: 'Запомнить' }).click(); await wait(1500);
    const rl = (await L.q('select cfg from khabar_cfg'))[0].cfg.rules || [];
    check(rl.length === 1 && rl[0].t === 'Ставь флаг страны в начале заголовка' && rl[0].on === true, 'db: the rule is saved in «Навыки»');
    check(await O.locator('.kt-fix p.kh-kept').count() === 1, '«Запомнил ✓»');
    await O.locator('.kt-fix .kt-chips button', { hasText: 'Подробнее из источника' }).click(); await wait(2200);
    check(await O.locator('.kh-dr', { hasText: 'Продлевать на месте' }).locator('.kh-mnote', { hasText: 'Прочитал статью целиком: SPA' }).count() === 1, '«Подробнее из источника»: fuller text and «Прочитал статью целиком»');
    check(await O.locator('.kh-dr', { hasText: 'Продлевать на месте' }).locator('.kh-txt p').count() >= 3, 'the fuller text is in paragraphs');
    await shot(O, 'kh-2b-learn', true);
    await O.locator('.kh-dr', { hasText: 'Виза для умры теперь' }).locator('.kt-acts button.p').click(); await wait(1800);
    await O.locator('.kh-dr', { hasText: 'Пакистане' }).locator('.kt-acts button.p').click(); await wait(1800);
    await O.locator('.kh-dr', { hasText: 'Казани' }).locator('.kt-acts button', { hasText: 'Убрать' }).click(); await wait(1500);
    const posts = await L.q("select by_k, push, en is not null en, card->'news'->>'tag' tag, card->'news'->'src' src from circle_posts where code is null order by id");
    check(posts.length === 2 && posts.every((p) => p.by_k === 'khabar' && !p.push && p.en) && posts[0].tag === 'umrah' && posts[0].src.length === 2, 'db: two news posts in the common circle, no push, with EN and sources');
    check((await L.q("select status from khabar_items where k = 'islamnews.ru/5'"))[0].status === 'skipped', 'db: «Убрать» saved');
    await O.locator('.kh-dr', { hasText: 'Казахстана' }).locator('.kt-acts button.p').click(); await wait(1800);
    check((await L.q("select card->'news'->'u'->>'country' c from circle_posts where body like 'Духовное%'"))[0]?.c === 'KZ', 'db: the post card keeps «useful»');
    // «Умма за день»
    await O.locator('.kh-run button', { hasText: 'Умму за день' }).click(); await wait(2000);
    const dg = O.locator('.kh-dr', { hasText: 'Умма за день' });
    check(await dg.count() === 1 && await dg.locator('.kt-acts button.p', { hasText: 'Утвердить' }).count() === 1, '«Умма за день» waits for «Утвердить»');
    await dg.locator('.kt-acts button.p').click(); await wait(1800);
    const d = await L.q("select push, at > now() later from circle_posts where card->'news'->>'kind' = 'digest'");
    check(d.length === 1 && d[0].push && d[0].later, 'db: the digest goes out at its time with one push');
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Источники' }).click(); await wait(500);
    check(await O.locator('.kh-tog', { hasText: 'Ансар' }).locator('small', { hasText: 'HTTP 404' }).count() === 1, 'a feed that failed last time is shown');
    await O.locator('.kh-tog', { hasText: 'AboutIslam' }).locator('.uo-sw').click(); await wait(1000);
    check((await L.q('select cfg from khabar_cfg'))[0].cfg.src.aboutislam === true, 'db: a source switched on');
    await O.locator('.kh-src .ghost-btn').click(); await wait(1200);
    check(await O.locator('.kh-tog', { hasText: 'Al Jazeera' }).locator('small', { hasText: 'новостей: 25' }).count() === 1, '«Проверить источники» shows the answer of each feed');
    await shot(O, 'kh-3-sources', true);
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Полезные темы' }).click(); await wait(500);
    check(await O.locator('.kh-tog', { hasText: 'Рамадан и праздники' }).locator('.uo-sw.on').count() === 1, 'useful topics: Ramadan is on by default');
    await O.locator('.kh-tog', { hasText: 'Учёба и курсы' }).locator('.uo-sw').click(); await wait(900);
    await O.locator('.kh-chips button', { hasText: 'Франция' }).click(); await wait(900);
    await O.locator('.hq-rule', { hasText: 'полезных в день' }).locator('button', { hasText: '3' }).click(); await wait(900);
    const ucfg = (await L.q('select cfg from khabar_cfg'))[0].cfg.useful || {};
    check(ucfg.on?.study === true && ucfg.per === 3 && ucfg.countries?.includes('FR') && ucfg.countries?.includes('KZ'), 'db: useful topics, countries and per day saved');
    await shot(O, 'kh-3b-useful', true);
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Навыки' }).click(); await wait(500);
    check(await O.locator('.kh-room .hk-tabs button', { hasText: 'Навыки · 1' }).count() === 1 && await O.locator('.kh-rule', { hasText: 'Ставь флаг страны' }).count() === 1, '«Навыки» shows the rule');
    await O.locator('.kh-ruleadd input').fill('Числа пиши цифрами, не словами');
    await O.locator('.kh-ruleadd button').click(); await wait(1500);
    await O.locator('.kh-rule', { hasText: 'Ставь флаг' }).locator('.uo-sw').click(); await wait(1200);
    const rl2 = (await L.q('select cfg from khabar_cfg'))[0].cfg.rules || [];
    check(rl2.length === 2 && rl2[0].on === false && rl2[1].t.startsWith('Числа'), 'db: a rule added by hand, one switched off');
    await L.q(`update khabar_cfg set st = st || jsonb_build_object('rule_n', jsonb_build_object($1::text, 4))`, [rl2[1].id]); 
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Новости' }).click(); await wait(300);
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Навыки' }).click(); await wait(1500);
    await shot(O, 'kh-3c-skills', true);
    await O.locator('.kh-room .hk-tabs button', { hasText: 'Настройки' }).click(); await wait(400);
    await O.locator('.hq-rule', { hasText: 'Длина пересказа' }).locator('button', { hasText: 'Подробно' }).click(); await wait(900);
    check((await L.q('select cfg from khabar_cfg'))[0].cfg.len === 'l', 'db: length «Подробно»');
    await O.locator('.hq-rule', { hasText: 'Как часто' }).locator('button', { hasText: '6 ч' }).click(); await wait(900);
    check((await L.q('select cfg from khabar_cfg'))[0].cfg.every === 6, 'db: every 6 hours');
    // «Решить» and «Команда»
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    check(await O.locator('.hq-ag', { hasText: 'Хабар' }).count() === 1, 'Хабар is in «Команда»');
    await shot(O, 'kh-4-team');
    await L.q(`insert into khabar_items(day, tag, body, en, srcs, status, k) values (current_date, 'mosque', E'В Берлине открылась первая мечеть с солнечными панелями\\nМечеть сама даёт себе электричество.', E'x\\ny', '[{"n":"TRT World","u":"https://trtworld.com/7"},{"n":"Anadolu","u":"https://aa.com.tr/8"}]', 'draft', 'trtworld.com/7')`);
    await O.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(800);
    await O.locator('.hq-inbox .link-btn', { hasText: 'Обновить' }).click(); await wait(2500);
    check(await O.locator('.hq-dec', { hasText: 'Берлине' }).locator('.hq-dec-h b', { hasText: 'Хабар' }).count() === 1, 'a new news item is in «Решить» from Хабар');
    await shot(O, 'kh-5-inbox');
    // «Поправить» → «Сам»: the owner's own card editor
    const bd = O.locator('.hq-dec', { hasText: 'Берлине' });
    await bd.locator('.kt-acts button', { hasText: 'Поправить' }).click(); await wait(300);
    check(await bd.locator('.ke-mode button', { hasText: 'Попросить Хабара' }).count() === 1 && await bd.locator('.kt-chips button', { hasText: 'Больше воздуха' }).count() === 1, '«Поправить»: two modes and the new chips');
    await bd.locator('.ke-mode button', { hasText: 'Сам' }).click(); await wait(300);
    const ke = O.locator('.ke');
    check(await ke.locator('.ps-news', { hasText: 'В Берлине открылась' }).count() === 1, 'the editor shows the live card');
    await ke.locator('textarea.ke-f.big').fill('Первая «солнечная» мечеть Берлина');
    await ke.locator('.hq-tri button', { hasText: 'L' }).click();
    await ke.locator('.kh-chips button', { hasText: 'Хорошая новость' }).click(); await wait(200);
    check(await ke.locator('.ps-news.sz-l', { hasText: 'Первая «солнечная» мечеть' }).count() === 1 && await ke.locator('.ps-news small', { hasText: 'Хорошая новость' }).count() === 1, 'the card follows the title, size L and the label');
    await ke.locator('.ke-tabs button', { hasText: 'Текст' }).click();
    await ke.locator('textarea.ke-f').first().fill('Мечеть сама даёт себе электричество.\n- 120 панелей на крыше\n- излишки уходят в город\n**Открыта для всех** по пятницам.');
    await ke.locator('.hq-tri button', { hasText: 'Свободно' }).click();
    await shot(O, 'kh-5a-editor-text', true);
    await ke.locator('.ke-tabs button', { hasText: 'Вид' }).click();
    await ke.locator('.ke-sw button', { hasText: 'Золото' }).click();
    await ke.locator('input[type=file]').setInputFiles(require('path').join(__dirname, '../public/icon-512.png')); await wait(1200);
    check(await ke.locator('.ps-news.ph.t-xhj').count() === 1, 'own photo and gold colour on the card');
    await shot(O, 'kh-5a-editor-look', true);
    await ke.locator('.ke-tabs button', { hasText: 'Источники' }).click();
    await ke.locator('.ke-step', { hasText: 'Anadolu' }).locator('button').click();
    await ke.locator('.ke-src input').first().fill('https://www.dw.com/de/9');
    await ke.locator('.ke-src input').nth(1).fill('DW');
    await ke.locator('.ke-src button').click(); await wait(200);
    check(await ke.locator('.kh-srcs .ok', { hasText: '2 источника' }).count() === 1, 'sources: one removed, one added');
    await ke.locator('.ke-foot button', { hasText: 'Как увидят' }).click(); await wait(300);
    check(await ke.locator('.ke-post .nrt.sp-loose ul li').count() === 2, '«Как увидят»: paragraphs and the list');
    await ke.locator('.ke-tabs button', { hasText: 'На сайте' }).click(); await wait(200);
    check(await ke.locator('.ke-url').count() === 1, '«Как увидят» on the site');
    await ke.locator('.ke-foot button', { hasText: 'Сохранить' }).click(); await wait(2500);
    const ed = (await L.q("select body, look, srcs, exists (select 1 from khabar_photo f where f.id = i.id) ph from khabar_items i where k = 'trtworld.com/7'"))[0];
    check(ed.body.startsWith('Первая «солнечная» мечеть Берлина\nМечеть сама') && ed.look.size === 'l' && ed.look.space === 'loose' && ed.look.color === 'hj' && ed.look.cover === 'photo' && ed.look.label === 'good', 'db: title, text and look saved');
    check(ed.ph && ed.srcs.length === 2 && ed.srcs.some((x) => x.n === 'DW') && !ed.srcs.some((x) => x.n === 'Anadolu'), 'db: own photo and sources saved');
    const bd2 = O.locator('.hq-dec', { hasText: 'солнечная' });
    check(await bd2.locator('.kh-prev .ps-news.sz-l').count() === 1 && await bd2.locator('.kh-prev .nrt.sp-loose li').count() === 2, 'the card in «Решить» shows the new look');
    await shot(O, 'kh-5b-editor', true);
    await bd2.locator('.kt-acts button.p').click(); await wait(2000);
    const bp = (await L.q("select p.photo, p.card->'news'->'look'->>'size' sz, exists (select 1 from circle_post_photo f where f.id = p.id) ph from circle_posts p where body like 'Первая «солнечная»%'"))[0];
    check(bp && bp.photo && bp.sz === 'l' && bp.ph, 'db: the published post carries the look and the photo');

    // 2. A brother: the news in the main circle
    const A = await L.phone(br, 'A');
    await A.addLocatorHandler(A.locator('.cs-sheet'), () => consent(A));
    await signup(A, 'Абдулла', 'a-kh@test.lm');
    await nav(A, 'Круг');
    await pickGender(A, 'Я брат');
    // The main circle keeps only the team's posts; Хабар's news live in «Living Muslim News», pinned second.
    await A.goto(BASE + '/app/?common=1'); await wait(3500); await consent(A);
    await A.locator('.ps-tabs button', { hasText: 'Посты' }).click().catch(() => {}); await wait(800);
    check(await A.locator('.ps-card', { hasText: 'Виза для умры' }).count() === 0, 'news are not in the main circle');
    await A.goto(BASE + '/app/'); await wait(2500); await consent(A); await nav(A, 'Круг'); await wait(1500);
    check(await A.locator('.lm-news', { hasText: 'Living Muslim News' }).count() === 1, 'the row «Living Muslim News» is there for a new brother');
    await shot(A, 'kh-7-row', true);
    await A.locator('.lm-news').first().click(); await wait(2500);
    check(await A.locator('.lm-newsov .wa-ibar b', { hasText: 'Living Muslim News' }).count() === 1, 'the news circle opens');
    const card = A.locator('.lm-newsov .ps-card', { hasText: 'Виза для умры' });
    check(await card.locator('.ps-by b', { hasText: 'Хабар' }).count() === 1, 'the post is signed by Хабар');
    check(await card.locator('.ps-news', { hasText: 'Living Muslim News' }).count() === 1, 'the headline card');
    check(await card.locator('.ps-srcs a').count() === 2 && await card.locator('.ps-mean').count() === 1, 'sources and «что это значит для тебя»');
    check(await A.locator('.lm-newsov .ps-card', { hasText: 'Пакистане' }).locator('.ps-dua').count() === 1, 'the dua under the news about Pakistan');
    check(await A.locator('.lm-newsov .ps-new').count() === 0, 'no «Новый пост» in the news circle');
    await shot(A, 'kh-6-circle', true);
    const sun = A.locator('.lm-newsov .ps-card', { hasText: 'солнечная' });
    check(await sun.locator('.ps-news.sz-l.ph').count() === 1 && await sun.locator('.nrt.sp-loose ul li').count() === 2 && await sun.locator('.nrt b', { hasText: 'Открыта для всех' }).count() === 1, 'a brother sees the edited card: big title, photo, paragraphs, list, bold');
    check(await sun.locator('.ps-photo, .ps-ph').count() === 0, 'the cover photo is not repeated under the post');
    await A.locator('.lm-newschips button', { hasText: 'Рамадан' }).click(); await wait(600);
    check(await A.locator('.lm-newsov .ps-card').count() === 1 && await A.locator('.lm-newsov .ps-card .kh-use li').count() === 2, 'the «Рамадан» chip shows the useful news with «Что делать»');
    await shot(A, 'kh-6b-chip', true);
    await A.locator('.lm-newschips button', { hasText: 'Все' }).click(); await wait(400);
    await A.goBack(); await wait(1200);
    check(await A.locator('.lm-newsov').count() === 0, 'back closes the news circle');
    await A.goto(BASE + '/app/?news=1'); await wait(3500); await consent(A);
    check(await A.locator('.lm-newsov .ps-card', { hasText: 'Виза для умры' }).count() === 1, '/app/?news=1 opens the news circle');
  } catch (e) {
    console.log('FAILED', e.message); fails++;
  } finally {
    await br.close(); srv.close(); await L.db.end();
    const errs = L.errors.filter((e) => !/lm_push|lm_hit|lm_err|lm_use|lm_ai|lm_svc|lm_move|lm_backup|lm_fb|lm_ref|lm_founder|lm_mail|404/.test(e));
    if (errs.length) { console.log('errors:'); errs.slice(0, 25).forEach((e) => console.log('  ', e)); }
    console.log(fails ? `${fails} FAILED` : 'ALL OK');
    process.exit(fails ? 1 : 0);
  }
})();
