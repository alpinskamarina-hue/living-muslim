// «Башир · маркетолог» (supabase/bashir.sql, api/_bashir.js, components/AdminBashir.tsx): the owner hires Башир,
// sees the finds with replies in «Штаб» (his room and «Решить»), switches the link, copies and opens a post, changes a
// reply with «Поправить» (the model is faked here; a general wish becomes a voice rule), marks «Я ответил», skips one,
// sees the results of the week (a click from a reply's link) and the trust rules.
// Needs lmtest with admin.sql, push.sql (without cron), bashir.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-bashir.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/bashir/';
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

// What api/_bashir.js saves after a round.
const FINDS = `insert into bashir_items(plat, topic, url, k, place, author, title, body, stats, posted, lang, why, rules, link_ok, reply, link_line, code) values
  ('reddit', 'new', 'https://www.reddit.com/r/reverts/comments/1/how_did_you_learn/', 'reddit.com/r/reverts/comments/1/how_did_you_learn', 'r/reverts', 'u/newrevert_22',
    'How did you actually learn to pray after reverting?', 'I read guides and watch videos but I keep losing count of rakats and forget what to say. Any tips?',
    '{"score":112,"comments":47}', now() - interval '3 hours', 'en', 'живой вопрос, 47 комментариев, ответ без ссылки уже поможет',
    'most Islamic subreddits remove self-promotion and links to apps. Reply without a link.', false,
    E'Brother, you are not alone, almost every revert goes through this. Learn one prayer at a time, start with Fajr for a week. Put a small card with the words next to you. For counting, move one finger per rakat. May Allah make it easy for you',
    'I''m building a free app for exactly this, in case it helps: living-muslim.app/new?src=bk7m2pq', 'k7m2pq'),
  ('x', 'umrah', 'https://x.com/amina_k/status/2', 'x.com/amina_k/status/2', '@amina_k', 'Amina',
    '', 'Еду на умру в феврале впервые, что взять с собой?', '{"likes":5,"comments":1}', now() - interval '1 hour', 'ru', 'просит список, уместна ссылка на чек-лист /umrah',
    'replies by hand are fine; a link now and then is fine, not in every reply.', true,
    E'Сестра, машаАллах! Главное: удобная закрытая одежда, удобная обувь, маленький коврик, бутылка для замзама, пауэрбанк. Дуа выпиши заранее на листок 🤍',
    'Я собрал полный чек-лист по шагам, вдруг пригодится: living-muslim.app/umrah?src=bq3w8zt', 'q3w8zt'),
  ('youtube', 'namaz', 'https://www.youtube.com/watch?v=Tp90IQ-oEVU&lc=Ugw3', 'youtube.com/watch?v=Tp90IQ-oEVU&lc=Ugw3', 'YouTube · Как новичку совершить утренний намаз', '@ahmed',
    '', 'а как не сбиться, сколько ракаатов прочитал?', '{"likes":3,"comments":0}', now() - interval '5 hours', 'ru', 'простой вопрос новичка',
    'links in comments are often hidden by the spam filter. Better without a link.', false,
    E'Брат, у меня было так же. Считай пальцами: один ракаат, один палец. И читай вслух шёпотом, так легче держать счёт. Пусть Аллах облегчит тебе', '', 'h4n6xyz')`;

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from bashir_items');
  await L.q('delete from bashir_seen');
  await L.q(`update bashir_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("delete from visits where utm like 'b%'");
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  let fixAsk = '';
  try {
    const O = await L.phone(br, 'O');
    await O.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'bashir') return rt.fulfill({ status: 204 });
      if (b.act === 'run') {
        // «Нанять» → the first round brings the finds
        if (!(await L.q('select count(*)::int n from bashir_items'))[0].n) {
          await L.q(FINDS);
          await L.q(`update bashir_cfg set st = jsonb_build_object('last', now(), 'read', 64, 'round', 1, 'week', jsonb_build_object('from', now(), 'usd', 0.31))`);
          await L.q(`insert into bashir_seen(k, v) select 'reddit.com/x' || g, (array['off','off','promo','old','dispute','answered'])[1 + g % 6] from generate_series(1, 30) g`);
        }
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: 'read 64, saved 3, $0.021' }) });
      }
      if (b.act === 'fix') {
        fixAsk = b.ask;
        await L.q(`update bashir_items set reply = E'Сестра, машаАллах! Возьми удобную обувь, коврик, бутылку для замзама и пауэрбанк. Дуа выпиши заранее.', edited = now() where id = $1`, [b.id]);
        await L.q(`update bashir_cfg set cfg = cfg || '{"voice":["В X без смайликов"]}'::jsonb`);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ item: { id: b.id }, say: 'Сделал короче и без смайлика.', remembered: 'В X без смайликов' }) });
      }
      return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"act"}' });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Hire
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);
    check(await O.locator('.hq-room.r-bashir').count() === 1, 'a push link opens Башир\'s room');
    check(await O.locator('.bs-hire').count() === 1, 'not hired yet: the hire screen');
    check(await O.locator('.kh-tog').count() >= 5, 'places with switches');
    await shot(O, 'bs-1-hire', true);
    await O.locator('.kh-chips button', { hasText: 'Никах' }).click(); await wait(200);
    await O.locator('.kh-tog', { hasText: 'YouTube' }).locator('.uo-sw').click(); await wait(200);
    await O.locator('.kh-tog', { hasText: 'YouTube' }).locator('.uo-sw').click(); await wait(200);
    await O.locator('button', { hasText: 'Нанять Башира' }).click(); await wait(3500);
    const cfg = (await L.q('select cfg from bashir_cfg'))[0].cfg;
    check(cfg.hired === true && cfg.topics?.nikah === true, 'db: hired, «Никах» switched on');
    check(await O.locator('.bs-room .bs-dr.st-draft').count() === 3, 'three finds wait');
    await shot(O, 'bs-2-finds', true);

    // 2. A Reddit find: the rules warn, no link by default
    const rd = O.locator('.bs-dr', { hasText: 'r/reverts' });
    check(await rd.locator('.bs-warn').count() === 1, 'Reddit: the rules warn about links');
    check(await rd.locator('.bs-modes button[aria-pressed="true"]', { hasText: 'Без ссылки' }).count() === 1, 'Reddit: «Без ссылки» by default');
    check(await rd.locator('.bs-link').count() === 0, 'no link line in the reply');
    // X: link at the end by default, the link carries the code
    const xx = O.locator('.bs-dr', { hasText: '@amina_k' });
    check(await xx.locator('.bs-modes button[aria-pressed="true"]', { hasText: 'Ссылка в конце' }).count() === 1, 'X: «Ссылка в конце» by default');
    check(await xx.locator('.bs-link', { hasText: 'src=bq3w8zt' }).count() === 1, 'the link has the code');
    // YouTube: no link sentence → «Ссылка в конце» is off
    check(await O.locator('.bs-dr', { hasText: 'YouTube' }).locator('.bs-modes button', { hasText: 'Ссылка в конце' }).isDisabled(), 'YouTube: no link sentence, the button is off');

    // 3. Copy and open (the stand has no internet: answer x.com ourselves)
    await O.context().route(/x\.com/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: 'post' }));
    const [pop] = await Promise.all([O.context().waitForEvent('page', { timeout: 5000 }).catch(() => null), xx.locator('.bs-btn').click()]);
    check(pop && pop.url().includes('x.com/amina_k'), 'the post opens in a new tab');
    if (pop) await pop.close().catch(() => {});
    const clip = await O.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    check(clip.includes('коврик') && clip.includes('src=bq3w8zt'), 'the reply with the link is copied');
    check(await xx.locator('.bs-btn', { hasText: 'Скопировано' }).count() === 1, '«Скопировано» shown');

    // 4. Поправить → a rule is remembered
    await xx.locator('.kt-acts button', { hasText: 'Поправить' }).click(); await wait(300);
    await O.locator('.kt-fix textarea').fill('Короче и без смайлика, в X всегда без смайликов');
    await O.locator('.kt-fix button[type=submit]').click(); await wait(2500);
    check(fixAsk.includes('без смайлика'), 'the wish goes to Башир');
    check(await O.locator('.kt-fix p.bs-mem', { hasText: 'Запомнил' }).count() === 1, '«Запомнил» line');
    check(await O.locator('.bs-dr', { hasText: 'Возьми удобную обувь' }).count() === 1, 'the new reply is shown');
    await shot(O, 'bs-3-fix', true);

    // 5. Я ответил (with the link), skip YouTube
    await O.locator('.bs-dr', { hasText: '@amina_k' }).locator('.kt-acts button.p').click(); await wait(1800);
    await O.locator('.bs-dr', { hasText: 'YouTube' }).locator('.kt-acts button', { hasText: 'Пропустить' }).click(); await wait(1800);
    const st = await L.q("select plat, status, mode from bashir_items order by id");
    check(st.find((x) => x.plat === 'x').status === 'done' && st.find((x) => x.plat === 'x').mode === 'end', 'db: X answered, with the link');
    check(st.find((x) => x.plat === 'youtube').status === 'skipped', 'db: YouTube skipped');
    check(st.find((x) => x.plat === 'reddit').status === 'draft', 'db: Reddit still waits');

    // 6. Results: someone came by the link and opened the app
    await L.q(`insert into visits(vid, page, utm) values ('v1', 'landing', 'bq3w8zt'), ('v1', 'app', ''), ('v2', 'landing', 'bq3w8zt') on conflict do nothing`);
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Итоги' }).click(); await wait(800);
    const kv = await O.locator('.bs-res .kh-kv').allInnerTexts();
    check(/1\s*ты ответил/.test(kv[0]) && /2\s*переходов/.test(kv[1]) && /1\s*открыли приложение/.test(kv[1]), `week: 1 answered, 2 clicks, 1 opened the app (${kv.join(' | ').replace(/\n/g, ' ')})`);
    check(await O.locator('.bs-bars').count() === 1, 'by place');
    check(await O.locator('.bs-res .kh-off', { hasText: 'Реклама' }).count() === 1, 'what he left out by himself');
    await shot(O, 'bs-4-results', true);

    // 7. Where: a Telegram channel, the hours
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Где искать' }).click(); await wait(300);
    await O.locator('.bs-add input').fill('https://t.me/islam_today');
    await O.locator('.bs-add button').click(); await wait(1500);
    await O.locator('.hq-rule', { hasText: 'Когда искать' }).locator('button', { hasText: '13:00' }).click(); await wait(1500);
    const c2 = (await L.q('select cfg from bashir_cfg'))[0].cfg;
    check(c2.tg?.[0] === 'islam_today', 'db: Telegram channel added');
    check(JSON.stringify(c2.at) === '[9,13,18]', 'db: hours 9, 13, 18');
    await shot(O, 'bs-5-where', true);
    // 8. Voice: the remembered rule is there and can be removed
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Голос' }).click(); await wait(300);
    check(await O.locator('.kh-off', { hasText: 'В X без смайликов' }).count() === 1, 'the remembered rule is in «Голос»');
    await shot(O, 'bs-6-voice', true);

    // 9. Rules
    await O.locator('.hq-room-tabs button', { hasText: 'Правила' }).click(); await wait(500);
    check(await O.locator('.hq-fixed', { hasText: 'Никогда сам' }).count() === 1, 'rule: never posts by himself');
    await O.locator('.hq-rule', { hasText: 'Ссылка на приложение' }).locator('button', { hasText: '1 из 5' }).click(); await wait(1500);
    check((await L.q('select cfg from bashir_cfg'))[0].cfg.link_every === 5, 'db: link not more than 1 of 5');
    await shot(O, 'bs-7-rules', true);

    // 10. «Решить»: the Reddit find waits there
    await O.locator('.hq-back').click(); await wait(500);
    await O.locator('button', { hasText: 'Решить' }).first().click(); await wait(2500);
    check(await O.locator('.hq-dec', { hasText: 'Башир' }).locator('.bs-dr', { hasText: 'r/reverts' }).count() === 1, '«Решить» shows the Reddit find');
    await shot(O, 'bs-8-inbox', true);
    // Команда: Башир is there
    await O.locator('button', { hasText: 'Команда' }).first().click(); await wait(800);
    check(await O.locator('.hq-ag', { hasText: 'Башир' }).count() === 1, '«Команда» lists Башир');
    await shot(O, 'bs-9-team', false);
  } catch (e) { console.error(e); fails++; }
  await br.close(); srv.close(); await L.db.end();
  const errs = L.errors.filter((e) => /bashir/.test(e));
  if (errs.length) { console.log('rpc errors:', errs); fails += errs.length; }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
