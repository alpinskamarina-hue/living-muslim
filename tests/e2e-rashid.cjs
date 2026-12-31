// «Рашид · SEO и GEO» (supabase/rashid.sql, api/_rashid.js, components/AdminRashid.tsx): the owner hires Рашид, sees
// «Сегодня» (new addresses by section, a stuck one with the Search Console link, the numbers, his advice → «В задачи»),
// «Запросы», «ИИ-поиск», «Статьи», «Навыки» (a proposal switched on, an own rule), «Отчёт» (confirm the weekly steps, the
// chat with «Запомнить как правило?»), «Настройки»; in «Решить» the weekly steps and a blog article with «Рашид проверил»
// and «Вернуть с замечаниями Рашида». Server answers (api/ask) are faked here.
// Needs lmtest with admin.sql, blog-approve.sql, khadija.sql, rashid.sql.
// Run: npm run build, then NODE_PATH=/tmp/nm/node_modules LM_DIST=$PWD/dist node tests/e2e-rashid.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/rashid/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5207, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = true) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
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

// «Подтверди согласие» covers the screen for a new account: tick both and go on.
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}

const DAY = {
  at: new Date().toISOString(), known: 1412,
  gsc: {
    until: '2026-12-05', week: { impr: 1240, clicks: 64, from: '2026-11-29' }, prev: { impr: 900, clicks: 43 }, pages: 412,
    pages_by: { cities: 300, pages: 40, blog: 8, news: 30, quran: 34 },
    spark: Array.from({ length: 14 }, (_, i) => ({ d: `2026-11-${String(22 + i).padStart(2, '0')}`.replace('2026-11-31', '2026-12-01').replace('2026-11-32', '2026-12-02').replace('2026-11-33', '2026-12-03').replace('2026-11-34', '2026-12-04').replace('2026-11-35', '2026-12-05'), impr: 60 + i * 7, clicks: i % 4 })),
    queries: [
      { q: 'время намаза амстердам', clicks: 18, impr: 210, pos: 9, was: 14 }, { q: 'кибла онлайн', clicks: 9, impr: 160, pos: 14, was: 17 },
      { q: 'prayer times almere', clicks: 11, impr: 90, pos: 6, was: 8 }, { q: 'рамадан 2027 когда', clicks: 3, impr: 70, pos: 23, was: null },
      { q: 'halal scanner app', clicks: 0, impr: 44, pos: 41, was: 35 },
    ],
    near: [{ q: 'кибла онлайн', clicks: 9, impr: 160, pos: 14, was: 17 }, { q: 'азкары утренние', clicks: 5, impr: 60, pos: 17, was: 25 }],
    countries: [{ c: 'nld', impr: 600, clicks: 40 }, { c: 'rus', impr: 300, clicks: 12 }],
  },
  fresh: { news: { n: 4, yes: 4, no: 0, sent: 4 } }, stuck: [{ url: '/nikah', note: 'Просканировано, но не проиндексировано' }],
  summary: 'Показы за неделю выросли на 38%. Новости Google берёт за сутки, /nikah застрял: страница тонкая.',
  advice: [{ t: 'Дописать на /nikah блок «Как это работает» на 150 слов', why: 'Google считает страницу почти пустой', to: 'hakim', url: '/nikah' }],
};
const WEEK = { at: new Date().toISOString(), numbers: {}, head: 'Показы 1 240 (+38%), клики 64 (+21). ИИ-поиск называет нас в 5 из 30 вопросов (было 2).', best: '«время намаза амстердам» поднялось на 9 место.', worst: '«halal scanner app» упал на 41.', steps: [] };
const TASKS = { list: [
  { id: 't1', to: 'hakim', t: 'Дописать текст /nikah и /halal, починить 3 битые ссылки', why: 'страницы тонкие', st: 'new', at: new Date().toISOString(), from: 'week:2026-12-07' },
  { id: 't2', to: 'khabar', t: 'Новости о Рамадане 2027 по городам NL', why: 'ищут с годом', st: 'new', at: new Date().toISOString(), from: 'week:2026-12-07' },
  { id: 't3', to: 'blog', t: '2 темы: «кибла онлайн», «halal food check»', why: 'почти топ-10', st: 'new', at: new Date().toISOString(), from: 'week:2026-12-07' },
  { id: 't4', to: 'owner', t: 'Добавить сайт в 3 каталога «Muslim apps»', why: 'ссылки на сайт видят Google и ИИ', st: 'new', at: new Date().toISOString(), from: 'week:2026-12-07' },
] };
const GEO = (named, total) => ({
  at: new Date().toISOString(), total, named, brands: [['Muslim Pro', 14], ['Umma', 8], ['Athan', 5]],
  by_engine: { chatgpt: { named: 2, cited: 1, asked: 30 }, perplexity: { named: 3, cited: 2, asked: 30 }, google: { named: 1, cited: 0, asked: 30 }, claude: { named: 1, cited: 1, asked: 30 } },
  res: [{ q: 'Какое приложение для намаза на русском лучше?', ru: true, at: '', by: { chatgpt: { named: false, brands: ['Muslim Pro', 'Umma'], said: 'Muslim Pro, Umma, Athan…' }, perplexity: { named: true, cited: true, brands: [], said: 'Living Muslim…' }, google: { named: false, brands: ['Athan'] }, claude: { error: 'timeout' } }, full: 'said:2026-12-07:0' }, { q: 'best qibla app', ru: false, at: '', by: { chatgpt: { named: false, brands: [], said: 'Several apps…' } } }],
  summary: 'Нас называют в 5 из 30 вопросов, чаще Perplexity со ссылкой на блог. Вместо нас советуют Muslim Pro и Umma.',
  actions: [{ to: 'owner', t: 'Страница /ru «Living Muslim: что это» с короткими фактами' }, { to: 'bashir', t: 'Упоминания на Reddit и в Telegram-каналах' }],
});
const REV = { sha: 'sha-train', lang: 'ru', slug: 'namaz-v-poezde', title: 'Как совершать намаз в поезде и самолёте', at: new Date().toISOString(), score: 78, summary: 'Хорошая статья, не хватает ссылок на сервисы и источника хадиса.',
  checks: [{ st: 'ok', t: 'Заголовок 56 знаков, есть главный запрос' }, { st: 'ok', t: 'Описание 148 знаков' }, { st: 'ok', t: 'Пара на EN есть' }, { st: 'warn', t: 'Нет ссылки на /qibla и /prayer' }, { st: 'warn', t: 'Нет блока «Коротко» в начале' }, { st: 'bad', t: 'Хадис без источника' }],
  fixes: ['Добавь ссылки на /qibla и /prayer в разделе о направлении', 'Добавь в начало блок «Коротко» в 2 предложения', 'Укажи источник хадиса: сборник и номер'] };

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from lm_team');
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from rashid_urls'); await L.q('delete from rashid_kv');
  await L.q(`update rashid_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb`);
  await L.q("delete from blog_articles");
  await L.q(`insert into blog_articles(lang, slug, path, sha, title, descr, status, pub_date, words) values ('ru', 'namaz-v-poezde', 'blog/ru/namaz-v-poezde.md', 'sha-train', 'Как совершать намаз в поезде и самолёте', 'Пошагово: кибла, время, сидя или стоя', 'pending', current_date + 2, 900)`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  const ops = [];
  try {
    const O = await L.phone(br, 'O');
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await O.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      ops.push(b);
      const ok = (o) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
      if (b.op === 'agent') return ok({ say: b.agent === 'khabar' ? 'За неделю я принёс 12 новостей, ты опубликовал 7. Чаще всего пропускаю повторы.' : 'Готово.', rule: /всегда/i.test(b.q) ? 'Всегда ставить флаг страны в заголовок' : null, task: /задани/i.test(b.q) ? { to: b.agent === 'khabar' ? 'rashid' : 'muhtasib', t: b.agent === 'khabar' ? 'Проверь, что /news/ramadan-2027 есть в Google.' : 'Скрывай посты с номерами телефонов в общем круге.' } : null });
      if (b.op === 'blog' && b.act === 'fix') { await L.q("update blog_articles set status = 'fix', note = $1 where slug = $2", [b.note, b.slug]); return ok({ r: 'ok', note: b.note, reply: 'Записала, Ильгиз 🌿' }); }
      if (b.op !== 'rashid') return rt.fulfill({ status: 204 });
      if (b.act === 'run' && b.what === 'sitemap') {
        // first run: remember everything, then (as the next days would) new addresses with statuses and the reports
        await L.q(`insert into rashid_urls(url, sec, old) select 'https://living-muslim.app/prayer/c' || g, 'cities', true from generate_series(1, 40) g`);
        await L.q(`insert into rashid_urls(url, sec, google, note, checked, sent, first_seen) values
          ('https://living-muslim.app/news/41-umrah-visa', 'news', 'yes', 'Submitted and indexed', now(), now(), now() - interval '5 hours'),
          ('https://living-muslim.app/news/42-ramadan', 'news', 'yes', 'Submitted and indexed', now(), now(), now() - interval '3 hours'),
          ('https://living-muslim.app/blog/time-amsterdam/', 'blog', 'yes', 'Submitted and indexed', now(), now(), now() - interval '20 hours'),
          ('https://living-muslim.app/prayer/utrecht', 'cities', '', '', null, now(), now() - interval '2 hours'),
          ('https://living-muslim.app/qibla/rotterdam', 'cities', '', '', null, now(), now() - interval '2 hours'),
          ('https://living-muslim.app/nikah', 'pages', 'no', 'Просканировано, но не проиндексировано', now(), now(), now() - interval '4 days'),
          ('https://living-muslim.app/english', 'pages', 'yes', 'Submitted and indexed', now(), now(), now() - interval '6 hours')`);
        await L.q(`insert into rashid_kv(k, v) values ('day:2026-12-07', $1), ('week:2026-12-07', $2), ('tasks', $3), ('geo:2026-12-07', $4), ('geo:2026-11-30', $5), ('rev:ru:namaz-v-poezde', $6), ('serp:2026-12-07', $7)`,
          [DAY, WEEK, TASKS, GEO(5, 30), GEO(2, 30), REV, { at: new Date().toISOString(), rows: [{ q: 'время намаза амстердам', lang: 'ru', c: 'NL', pos: 9, was: 14, url: '', top: ['muslimpro.com', 'namaz.nl', 'islamicfinder.org'] }, { q: 'halal scanner app', lang: 'en', c: 'US', pos: null, was: null, url: null, top: ['scanhalal.com'] }] }]);
        await L.q(`insert into rashid_kv(k, v) values ('said:2026-12-07:0', $1)`, [{ q: 'Какое приложение для намаза на русском лучше?', at: '', by: { chatgpt: { text: `Muslim Pro, Umma и Athan подходят лучше всего.\n\n${'Длинный ответ о каждом приложении. '.repeat(30)}КОНЕЦ ОТВЕТА`, urls: ['https://www.muslimpro.com/ru'] }, perplexity: { text: 'Living Muslim на русском.', urls: [], cut: true } } }]);
        await L.q(`update rashid_cfg set st = jsonb_build_object('last', now(), 'sitemap', jsonb_build_object('at', now(), 'n', 1412, 'fresh', 7, 'seed', false), 'spent', jsonb_build_object('m', to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM'), 'ai', 3.41, 'treg', 1.2)),
          cfg = cfg || '{"props":[{"id":"p2026-12-07-0","t":"Всегда год в заголовках про Рамадан","why":"«Рамадан 2027 в Утрехте» ищут в 4 раза чаще, чем без года","at":"2026-12-07T08:00:00Z"}]}'::jsonb`);
        return ok({ r: 'sitemap 1412 seed' });
      }
      if (b.act === 'run') return ok({ r: b.what === 'inspect' ? 'inspect 2 (1 yes)' : 'ok' });
      if (b.act === 'chat') return ok({ say: 'У нас по нему одна страница /halal без текста, а у трёх конкурентов статьи на 1 500 слов. Это тема для EN-блога.', rule: 'Всегда сравнивать нашу страницу со страницами конкурентов из топ-3' });
      return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"act"}' });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. hire
    await O.goto(BASE + '/app/?go=rashid'); await wait(3500);
    check(await O.locator('.hq-room.r-rashid').count() === 1, 'a link opens Рашид\'s room');
    check(await O.locator('.rsd-hire').count() === 1, 'not hired: the hire screen');
    await shot(O, 'rs-1-hire');
    await O.locator('button', { hasText: 'Нанять Рашида' }).click(); await wait(3500);
    check((await L.q('select cfg from rashid_cfg'))[0].cfg.hired === true, 'db: hired');
    check(ops.some((b) => b.op === 'rashid' && b.act === 'run' && b.what === 'sitemap'), 'the first run: the sitemap');

    // 2. «Сегодня»
    check(await O.locator('.rsd-hero b', { hasText: '412' }).count() === 1, 'pages with impressions: 412');
    check(await O.locator('.rsd-sec', { hasText: 'Новости · 2' }).count() === 1, 'news: 2 new');
    const pg = O.locator('.rsd-sec', { hasText: 'Сервисы и справочники' });
    check(await pg.locator('.rsd-g.bad').count() >= 1, 'a page that Google did not take');
    check(await pg.locator('a', { hasText: 'Запросить индексацию' }).first().getAttribute('href').then((h) => h.includes('search-console/inspect') && h.includes('nikah')), 'Search Console link for /nikah');
    check(await O.locator('.rsd-spark i').count() === 14, '14 bars of impressions');
    await shot(O, 'rs-2-today');
    await O.locator('.rsd-adv', { hasText: '/nikah' }).locator('button', { hasText: 'Отправить: Хаким' }).click(); await wait(1500);
    const tl = (await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list;
    check(tl.some((x) => x.t.includes('Как это работает') && x.st === 'ok' && x.to === 'hakim' && x.sent), 'db: the advice is sent to Хаким («Ждёт»)');
    check(await O.locator('.rsd-adv', { hasText: '/nikah' }).locator('.tiny', { hasText: 'Ушло Хакиму' }).count() === 1, '«Ушло Хакиму» shown');

    // 3. tabs
    const tab = async (t) => { await O.locator('.rsd-room .hk-tabs button', { hasText: t }).first().click(); await wait(500); };
    await tab('Запросы');
    check(await O.locator('.rsd-tr', { hasText: 'время намаза амстердам' }).locator('.rsd-mv.mv-up').count() >= 1, 'queries: moved up');
    check(await O.locator('.rsd-tr', { hasText: 'halal scanner app' }).locator('.rsd-mv.mv-down').count() === 1, 'queries: moved down');
    await O.locator('.rsd-f button', { hasText: 'EN' }).click(); await wait(300);
    check(await O.locator('.rsd-tr', { hasText: 'кибла' }).count() === 0, 'EN filter hides Russian queries');
    await O.locator('.rsd-f button', { hasText: 'Все' }).click(); await wait(300);
    await shot(O, 'rs-3-queries');
    await tab('ИИ-поиск');
    check(await O.locator('.rsd-hero b', { hasText: '5 из 30' }).count() === 1, 'GEO: 5 of 30, was 2');
    check(await O.locator('.rsd-eng > div').count() === 4, 'four engines');
    await O.locator('.rsd-ex').first().click(); await wait(1200);
    check(await O.locator('.rsd-said', { hasText: 'КОНЕЦ ОТВЕТА' }).count() === 1 && await O.locator('.rsd-said a', { hasText: 'muslimpro.com' }).count() === 1, 'a question opens with the whole answers and their links');
    await shot(O, 'rs-4-geo');
    await tab('Статьи');
    check(await O.locator('.rsd-score', { hasText: '78' }).count() === 1, 'article review: 78');
    // an approved article (not out yet) can still go back to the authors from Рашид's room
    await L.q(`insert into blog_articles(lang, slug, path, sha, title, descr, status, pub_date, words) values ('en', 'suhoor', 'blog/en/suhoor.md', 'sha-s', 'Suhoor dua', 'd', 'approved', current_date + 1, 700)`);
    await L.q(`insert into rashid_kv(k, v) values ('rev:en:suhoor', $1)`, [{ ...REV, sha: 'sha-s', lang: 'en', slug: 'suhoor', title: 'Suhoor dua', at: new Date(Date.now() + 1000).toISOString() }]);
    await O.locator('.rsd-room .hk-tabs button', { hasText: 'Сегодня' }).click(); await wait(300);
    await O.goto(BASE + '/app/?go=rashid&tab=art'); await wait(3500);
    const sc = O.locator('.rsd-artc', { hasText: 'Suhoor dua' });
    check(await sc.locator('button', { hasText: 'Вернуть авторам с замечаниями Рашида' }).count() === 1, 'approved article: «Вернуть авторам» in his room');
    await sc.locator('button', { hasText: 'Вернуть авторам с замечаниями Рашида' }).click(); await wait(2000);
    const fx0 = ops.find((b) => b.op === 'blog' && b.act === 'fix' && b.slug === 'suhoor');
    check(fx0 && fx0.note.includes('источник хадиса'), 'his points go to the authors');
    check(await sc.locator('.rsd-msg', { hasText: 'Ушло авторам' }).count() === 1, '«Ушло авторам» shown');
    await shot(O, 'rs-5b-articles-sent');
    await shot(O, 'rs-5-articles');
    await tab('Навыки');
    check(await O.locator('.rsd-prop', { hasText: 'Рамадан' }).count() === 1, 'a skill proposal');
    await O.locator('.rsd-prop button', { hasText: 'Включить' }).click(); await wait(1500);
    await O.locator('.rsd-sk .bs-add input').fill('Нидерланды и Бельгия — главные страны в каждом отчёте');
    await O.locator('.rsd-sk .bs-add button').click(); await wait(1500);
    const c1 = (await L.q('select cfg from rashid_cfg'))[0].cfg;
    check(c1.rules?.length === 2 && c1.rules[0].from === 'p2026-12-07-0', 'db: the proposal and an own rule');
    await O.locator('.rsd-base-h').first().click(); await wait(300);
    check(await O.locator('.rsd-rules li').count() >= 4, 'base rules open');
    await shot(O, 'rs-6-skills');
    await tab('Отчёт');
    check(await O.locator('.rsd-say.big', { hasText: '+38%' }).count() === 1, 'the week head');
    await shot(O, 'rs-7a-report');
    await O.locator('.rsd-rep button', { hasText: 'Отправить всем (4)' }).click({ timeout: 4000 }); await wait(1500);
    const tl2 = (await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list;
    check(tl2.filter((x) => x.st === 'ok' && x.sent).length === 5, 'db: all steps sent');
    const ht = O.locator('.rsd-rep .rsd-task', { hasText: 'битые ссылки' });
    check(await ht.locator('.rsd-flow span.on').count() === 1 && await ht.locator('.rsd-where', { hasText: 'комнате Хакима' }).count() === 1, 'a sent task: «Ждёт» and where it is');
    await shot(O, 'rs-7b-sent');
    check(await O.locator('.rsd-rep .rsd-chat').count() === 0, 'the chat is not hidden in «Отчёт» any more');
    await tab('Спросить');
    check(await O.locator('.rsd-ask .rsd-chat').count() === 1, 'Рашид: «Спросить» is its own tab');
    await O.locator('.rsd-chat textarea').fill('Почему упал halal scanner?');
    await O.locator('.rsd-chat button[type=submit]').click(); await wait(1500);
    check(await O.locator('.rsd-chat p.her', { hasText: '1 500 слов' }).count() === 1, 'chat answer');
    await O.locator('.rsd-mem button', { hasText: 'Запомнить' }).click(); await wait(1500);
    check((await L.q('select cfg from rashid_cfg'))[0].cfg.rules.length === 3, 'db: the chat rule is remembered');
    await shot(O, 'rs-7-report');
    await tab('Настройки');
    check(await O.locator('.kh-kv b', { hasText: '$3.41' }).count() === 1, 'money this month');
    await O.locator('.hq-rule', { hasText: 'Лимит на Рашида' }).locator('button', { hasText: '$100' }).click(); await wait(1200);
    check((await L.q('select cfg from rashid_cfg'))[0].cfg.limit === 100, 'db: limit $100');
    await shot(O, 'rs-8-settings');

    // 4. «Решить»: the blog article with Рашид's check → «Вернуть с замечаниями Рашида»
    await L.q(`update rashid_kv set v = jsonb_set(v, '{list,0,st}', '"new"') where k = 'tasks'`);
    await O.goto(BASE + '/app/?go=hq'); await wait(4000);
    const card = O.locator('.hq-dec', { hasText: 'Как совершать намаз в поезде' });
    check(await card.locator('.rsd-check .rsd-score', { hasText: '78' }).count() === 1, '«Решить»: the article shows «Рашид проверил: 78»');
    check(await O.locator('.hq-dec', { hasText: 'задачи команде' }).count() === 1, '«Решить»: a draft step waits for «Отправить»');
    await L.q(`update rashid_kv set v = jsonb_set(v, '{list,0,st}', '"ok"') where k = 'tasks'`);
    await O.goto(BASE + '/app/?go=hq'); await wait(4000);
    const own = O.locator('.hq-dec', { hasText: 'каталога' });
    check(await own.locator('button', { hasText: 'Сделал' }).count() === 1, '«Решить»: the owner\'s own task');
    const kh = O.locator('.hq-dec', { hasText: 'Рамадане 2027' });
    check(await kh.locator('button', { hasText: 'Принять' }).count() === 1, '«Решить»: a rule for Хабар waits for «Принять»');
    await shot(O, 'rs-9a-inbox-tasks');
    await kh.locator('button', { hasText: 'Принять' }).click(); await wait(2500);
    const kc = (await L.q('select cfg from khabar_cfg'))[0].cfg;
    check((kc.rules || []).some((x) => x.t.includes('Рамадане 2027') && x.from === 'от Рашида' && x.on), 'db: Хабар got the rule');
    check((await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list.find((x) => x.id === 't2')?.st === 'done', 'db: the task is done');
    await O.locator('.hq-dec', { hasText: 'каталога' }).locator('button', { hasText: 'Сделал' }).click(); await wait(2000);
    check((await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list.find((x) => x.id === 't4')?.st === 'done', 'db: the owner did his task');
    await shot(O, 'rs-9-inbox');
    await card.locator('button', { hasText: 'Вернуть авторам с замечаниями Рашида' }).click(); await wait(2000);
    const fx = ops.find((b) => b.op === 'blog' && b.act === 'fix' && b.slug === 'namaz-v-poezde');
    check(fx && fx.note.includes('Замечания Рашида') && fx.note.includes('источник хадиса'), 'his points go to the authors as «fix»');
    // team list
    await O.locator('.hq-nav button, .hk-tabs button', { hasText: 'Команда' }).first().click().catch(() => {}); await wait(800);
    check(await O.locator('.hq-ag', { hasText: 'Рашид' }).count() === 1, '«Команда»: Рашид is listed');
    await shot(O, 'rs-10-team');

    // 5. «Спросить» in every room: Хабар answers by himself and offers to remember a rule
    await L.q(`update khabar_cfg set cfg = cfg || '{"hired":true}'::jsonb`).catch(() => {});
    await O.goto(BASE + '/app/?go=khabar'); await wait(4000);
    await O.locator('.hk-tabs button', { hasText: 'Спросить' }).first().click(); await wait(500);
    await O.locator('.agt-ask textarea').fill('Всегда ставь флаг страны');
    await O.locator('.agt-ask button[type=submit]').click(); await wait(1500);
    const ag = ops.find((b) => b.op === 'agent');
    check(ag && ag.agent === 'khabar', 'Хабар: «Спросить» asks him (op agent)');
    await O.locator('.agt-ask .rsd-mem button', { hasText: 'Запомнить' }).click(); await wait(2000);
    check(((await L.q('select cfg from khabar_cfg'))[0].cfg.rules || []).some((x) => x.t.includes('флаг') && x.from === 'из чата'), 'db: Хабар remembered the rule');
    await shot(O, 'rs-11-ask-khabar');

    // 6. tasks between the assistants (07.12): at the owner's word, from any «Спросить»
    await O.locator('.agt-ask textarea').fill('Дай Рашиду задание проверить подборку про Рамадан');
    await O.locator('.agt-ask button[type=submit]').click(); await wait(1500);
    check(await O.locator('.agt-ask .rsd-offer', { hasText: 'Задача для Рашида' }).count() === 1, 'Хабар: a task card for Рашид');
    await shot(O, 'rs-12-offer');
    await O.locator('.agt-ask .rsd-offer button', { hasText: 'Поставить' }).click(); await wait(2000);
    const tk = (await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list.find((x) => x.to === 'rashid');
    check(tk && tk.st === 'ok' && tk.from === 'chat:khabar' && tk.t.includes('ramadan-2027'), 'db: the task went to Рашид («Ждёт»)');
    check(await O.locator('.agt-ask .bs-mem', { hasText: 'Ушло Рашиду' }).count() === 1, '«✓ Ушло Рашиду»');
    await O.goto(BASE + '/app/?go=rashid'); await wait(4000);
    check(await O.locator('.rsd-inbox', { hasText: 'Задачи для Рашида' }).locator('.rsd-tt', { hasText: 'ramadan-2027' }).count() === 1, 'Рашид: the task is in his «Сегодня»');
    check(await O.locator('.rsd-inbox', { hasText: 'ты, в чате с Хабаром' }).count() === 1, 'who gave it: «ты, в чате с Хабаром»');
    await shot(O, 'rs-13-rashid-inbox');
    // Мухтасиб gets one through Катиба's chat, and «Принять» makes it his rule
    await L.q(`update mh_cfg set cfg = cfg || '{"hired":true}'::jsonb`);
    await L.q(`update katiba_cfg set cfg = cfg || '{"hired":true}'::jsonb`).catch((e) => console.log('katiba cfg', e.message));
    await O.goto(BASE + '/app/?go=katiba'); await wait(4000);
    await O.locator('.kt-tabs button', { hasText: 'Спросить' }).first().click(); await wait(500);
    await O.locator('.agt-ask textarea').fill('Дай Мухтасибу задание про телефоны');
    await O.locator('.agt-ask button[type=submit]').click(); await wait(1500);
    await O.locator('.agt-ask .rsd-offer button', { hasText: 'Поставить' }).click(); await wait(2000);
    const tm = (await L.q("select v from rashid_kv where k = 'tasks'"))[0].v.list.find((x) => x.to === 'muhtasib');
    check(tm && tm.from === 'chat:katiba' && tm.st === 'ok', 'db: Катиба\'s chat gave Мухтасиб a task');
    await O.goto(BASE + '/app/?go=muhtasib'); await wait(4000);
    const mi = O.locator('.rsd-inbox', { hasText: 'Задачи для Мухтасиба' });
    check(await mi.count() === 1, 'Мухтасиб: the task is in his room');
    await shot(O, 'rs-14-muhtasib-inbox');
    await mi.locator('button', { hasText: 'Принять' }).click(); await wait(2500);
    check(((await L.q('select cfg from mh_cfg'))[0].cfg.rules || []).some((x) => x.t.includes('телефон')), 'db: «Принять» → Мухтасиб\'s rule');
  } catch (e) { console.log('ERROR', e); fails++; }
  console.log(L.errors.filter((e) => !/api\/|404|401/.test(e)).slice(0, 10).join('\n'));
  await br.close(); srv.close(); await L.db.end();
  console.log(fails ? `\n${fails} FAILED` : '\nall ok');
  process.exit(fails ? 1 : 0);
})();
