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

const H = (h) => new Date(Date.now() - h * 36e5).toISOString();
const posts = [];
const POST = { id: 'p1', sub: 'MuslimLounge', title: 'What actually helped you keep Fajr consistent?', body: 'Assalamu alaikum. Not looking for a perfect routine, just what really worked for you: sleeping earlier, a friend who calls, something else?', ru_title: 'Что на самом деле помогло вам не пропускать Фаджр?', ru: 'Ассаляму алейкум. Ищу не идеальный распорядок, а то, что правда сработало.', topic: 'Фаджр', check: 'Здесь запрещена реклама, в посте её нет.', at: H(0) };
const ABOUT = [
  { k: 'a1', url: 'https://www.reddit.com/r/MuslimLounge/comments/9/app/', plat: 'reddit', place: 'r/MuslimLounge', author: 'u/one', text: 'Living Muslim app keeps showing the wrong Asr time for me in Rotterdam, anyone else?', kind: 'complaint', ru: 'Приложение показывает неверное время Асра в Роттердаме.', reply: 'Assalamu alaikum, I am the founder. Asr depends on the madhhab: please check it in the settings, and tell me if it is still wrong.', ru_reply: 'Ассаляму алейкум, я основатель. Аср зависит от мазхаба: проверьте его в настройках и напишите, если время всё ещё неверное.', at: H(1), posted: H(5) },
  { k: 'a2', url: 'https://site.example/best-muslim-apps', plat: 'web', place: 'site.example', author: '', text: 'Ten Muslim apps without ads: Living Muslim …', kind: 'link', ru: 'Список приложений без рекламы, мы в нём есть.', reply: '', ru_reply: '', at: H(1), posted: '' },
  { k: 'a3', url: 'https://www.threads.com/@our.own/post/Z1', plat: 'web', place: 'threads.com', author: 'our.own', text: 'Living Muslim: new Quran page', kind: 'praise', ru: 'Рассказ о новой странице Корана.', reply: 'JazakAllahu khairan!', ru_reply: 'ДжазакАллаху хайран!', at: H(1), posted: H(20) }];

async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  await go.first().waitFor({ timeout: 6000 }).catch(() => {});
  if (!(await go.count())) return;
  for (const x of await pg.locator('.cs-sheet .cs-chk input').all()) await x.check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from bashir_items');
  await L.q("delete from lm_team_tasks where data::text like '%Башир нашёл упоминание%'");
  await L.q("delete from rashid_kv where k = 'tasks'"); // the same task of an earlier run would not be added again
  await L.q('delete from bashir_seen');
  await L.q(`update bashir_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team'); await L.q("insert into lm_team(email, name, role, perms, joined_at) values ('owner@test.dev', 'Ильгиз', 'super', '{}', now())");
  await L.q("delete from visits where utm like 'b%'");
  const srv = L.server(PORT);
  const br = await L.chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  let fixAsk = '', said = null;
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
      if (b.act === 'voice') { // his own opinion: what api/_bashir_voice.js saves (its rules are in unit-bashir-voice.mjs)
        said = b;
        const w = b.text || 'Брат, я тоже волновался, это нормально.', text = `Brother, I was nervous too.\n\nI said this in Russian and used a translator.`;
        await L.q(`update bashir_cfg set st = st || jsonb_build_object('mine', jsonb_build_object($1::text, $2::jsonb))`, [String(b.id), JSON.stringify({ said: w, text, tr: true, at: new Date().toISOString() })]);
        await L.q('update bashir_items set reply = $2 where id = $1', [b.id, text]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"item":{"id":1}}' });
      }
      if (b.act === 'ru') {
        await L.q(`update bashir_cfg set st = st || jsonb_build_object('ru', jsonb_build_object($1::text, jsonb_build_object('post', 'Как вы на самом деле научились молиться после принятия ислама?', 'reply', 'Брат, ты не один. Учи по одному намазу.')))`, [String(b.id)]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ru":{}}' });
      }
      if (b.act === 'post') {
        const st = (await L.q('select st from bashir_cfg'))[0].st, put = (o) => L.q('update bashir_cfg set st = st || $1::jsonb', [JSON.stringify(o)]);
        posts.push(b.v);
        if (b.v === 'new') await put({ post: POST });
        if (b.v === 'fix') await put({ post: { ...POST, title: 'What helped you wake up for Fajr?' } });
        if (b.v === 'done') await put({ post: null, posts: [{ id: 'p1', sub: 'MuslimLounge', title: POST.title, body: POST.body, url: 'https://www.reddit.com/r/MuslimLounge/comments/1abcd/', at: H(1), replies: [] }] });
        if (b.v === 'look') await put({ posts: [{ ...st.posts[0], ups: 34, n: 18, seen: H(0), replies: [{ k: 'a', author: 'newmuslim_a', text: 'I still miss it twice a week. Is that bad?', url: 'https://www.reddit.com/r/MuslimLounge/comments/1abcd/comment/a/', ru: 'Я всё ещё пропускаю дважды в неделю. Это плохо?', reply: 'Keep going, twice is less than it was.', ru_reply: 'Продолжай, дважды уже меньше, чем было.', at: H(3), s: '' }] }] });
        if (b.v === 'reply') await put({ posts: [{ ...st.posts[0], replies: st.posts[0].replies.map((x) => ({ ...x, s: b.s })) }] });
        return rt.fulfill({ status: 200, contentType: 'application/json', body: b.v === 'look' ? '{"r":"posts: new 1"}' : '{"ok":true}' });
      }
      if (b.act === 'about') {
        await L.q(`update bashir_cfg set st = st || $1::jsonb`, [JSON.stringify({ about_at: new Date().toISOString(), about: ABOUT })]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: '{"r":"about: new 3"}' });
      }
      if (b.act === 'story') {
        const story = { title: 'I built a free Muslim habit app with no ads. Here is what I learned', body: 'Assalamu alaikum. I am the founder.\n\n[how many people use it now]\n\nWhat would you change?', ru: 'Ассаляму алейкум. Я основатель.\n\n[сколько людей пользуются сейчас]\n\nЧто бы вы изменили?', at: new Date().toISOString() };
        await L.q(`update bashir_cfg set st = st || $1::jsonb`, [JSON.stringify({ story })]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ story }) });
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
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500); await consent(O);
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
    check(await rd.locator('.bs-warn', { hasText: '21 день' }).count() === 1, 'Reddit: the first 21 days go without a link');
    check(await rd.locator('.bs-modes').count() === 0, 'Reddit: no link choice in the 21 days');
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
    await O.locator('.bs-dr', { hasText: 'YouTube' }).locator('.kt-acts button', { hasText: 'Не подходит' }).click(); await wait(1800);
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

    // 6a. «Площадки»: the rules first, then the day and the link; a place of his own
    const pl = async () => (await L.q('select cfg from bashir_cfg'))[0].cfg.places ?? {};
    const row = (t) => O.locator('.bp-row', { hasText: t });
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Площадки' }).click(); await wait(500);
    check(await O.locator('.bp-row').count() === 5 && await O.locator('.bp', { hasText: 'Стоим на 1 из 5' }).count() === 1, 'five places, we are on one');
    check(await row('Product Hunt').locator('text=Опубликовано 16 декабря').count() === 1 && await row('AlternativeTo').locator('text=ждём проверки').count() === 1, 'what was done before is there');
    await shot(O, 'bs-p1-list', true);
    await row('SaaSHub').click(); await wait(300);
    check(await O.locator('.bp-st.off').count() === 2 && await O.locator('.bp button', { hasText: 'Я опубликовал' }).count() === 0, 'closed until the rules are read');
    await shot(O, 'bs-p2-closed', true);
    await O.locator('.bp-ck input').click(); await wait(2000);
    check(/^\d{4}-\d\d-\d\d$/.test((await pl()).sh?.read) && await O.locator('.bp-st.off').count() === 0, 'db: the rules are read, the steps open');
    await shot(O, 'bs-p3-open', true);
    await O.context().route(/saashub\.com/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: 'form' }));
    const [pp] = await Promise.all([O.context().waitForEvent('page', { timeout: 5000 }).catch(() => null), O.locator('.bp a.bs-btn').click()]);
    check(pp && pp.url().includes('saashub.com'), 'the place opens in a new tab'); if (pp) await pp.close().catch(() => {});
    check((await O.evaluate(() => navigator.clipboard.readText()).catch(() => '')).startsWith('Living Muslim is a free app'), 'the approved text is copied');
    await O.locator('.bp button', { hasText: 'Я опубликовал' }).click(); await wait(300);
    const inp = O.locator('.bp-f input');
    await inp.nth(1).fill('javascript:alert(1)'); await O.locator('.bp .pri-btn').click(); await wait(300);
    check(await O.locator('.bp .bs-warn').count() === 1 && !(await pl()).sh.st, 'not a web address: not saved');
    await inp.nth(1).fill('saashub.com/living-muslim'); await inp.nth(2).fill('Приложения'); await shot(O, 'bs-p4-form', true);
    await O.locator('.bp .pri-btn').click(); await wait(2000);
    const sh = (await pl()).sh;
    check(sh.st === 'live' && sh.url === 'https://saashub.com/living-muslim' && sh.where === 'Приложения' && sh.at && sh.read, 'db: the day, the link and the section');
    await shot(O, 'bs-p5-done', true);
    await O.locator('.bp-back').click(); await wait(300);
    check(await O.locator('.bp', { hasText: 'Стоим на 2 из 5' }).count() === 1, 'now on two');
    await O.locator('.bp-add').click(); await inp.nth(0).fill('Форум отцов'); await inp.nth(1).fill('forum.example/rules'); await O.locator('.bp .pri-btn').click(); await wait(2000);
    check(await row('Форум отцов').count() === 1, 'a place of his own');
    await row('Форум отцов').click(); await O.locator('.bp button', { hasText: 'Убрать из списка' }).click(); await wait(2000);
    check(await row('Форум отцов').count() === 0 && Object.keys(await pl()).join() === 'sh', 'and gone; the others stay');

    // 6b. «Reddit»: the translation, the 21 days, mentions, posts
    const tab = (t) => O.locator('.bs-rd > .kh-chips').first().locator('button', { hasText: t }).click().then(() => wait(400));
    const cfgNow = async () => (await L.q('select cfg from bashir_cfg'))[0].cfg;
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Reddit' }).click(); await wait(500);
    check(await O.locator('.bs-rd .bs-card', { hasText: 'Счёт начнётся с твоего первого ответа' }).count() === 1, '21 days: not begun before the first reply');
    check(await O.locator('.bs-rd .bs-dr').count() === 1, 'only Reddit finds here');
    await O.locator('.bs-rd button', { hasText: 'Перевести на русский' }).click(); await wait(2000);
    check(await O.locator('.bs-rd .bs-ru', { hasText: 'ты не один' }).count() === 1, 'the translation of the reply is shown');
    await shot(O, 'bs-r1-reply', true);
    await tab('Посты');
    check(await O.locator('.bs-rd button', { hasText: 'Написать черновик' }).count() === 0, 'the story is closed in the 21 days');
    // the post of the week
    await O.locator('.bs-rd button', { hasText: 'Написать пост сейчас' }).click(); await wait(2000);
    check(await O.locator('.bs-post .bs-ru', { hasText: 'не пропускать Фаджр' }).count() === 1, 'the post with its translation');
    await shot(O, 'bs-p1-post', true);
    await O.locator('.bs-post .kt-acts button', { hasText: 'Поправить' }).click();
    await O.locator('.bs-post .bs-in').fill('Заголовок проще'); await O.locator('.bs-post button.big-btn', { hasText: 'Поправить' }).click(); await wait(2000);
    check(await O.locator('.bs-post', { hasText: 'wake up for Fajr' }).count() === 1, 'changed by his words');
    await O.context().route(/reddit\.com/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: 'post' }));
    const [sub] = await Promise.all([O.context().waitForEvent('page', { timeout: 5000 }).catch(() => null), O.locator('.bs-post .bs-btn', { hasText: 'Скопировать и открыть' }).click()]);
    check(sub && sub.url().includes('/r/MuslimLounge/submit') && sub.url().includes('title=What'), 'Reddit opens with the title'); if (sub) await sub.close().catch(() => {});
    await O.locator('.bs-post .kt-acts button.p').click();
    await O.locator('.bs-post .bs-in').fill('https://www.reddit.com/r/MuslimLounge/');
    check(await O.locator('.bs-post button', { hasText: 'следи за ответами' }).isDisabled(), 'an address that is not a post is not taken');
    await O.locator('.bs-post .bs-in').fill('https://www.reddit.com/r/MuslimLounge/comments/1abcd/x/');
    await O.locator('.bs-post button', { hasText: 'следи за ответами' }).click(); await wait(2000);
    await O.locator('.bs-rd button', { hasText: 'Проверить ответы' }).click(); await wait(2000);
    check(await O.locator('.bs-ans', { hasText: 'newmuslim_a' }).count() === 1, 'an answer under his post waits');
    await shot(O, 'bs-p2-answers', true);
    await O.locator('.bs-ans .kt-acts button.p').click(); await wait(2000);
    check(await O.locator('.bs-ans').count() === 0 && posts.join() === 'new,fix,done,look,reply', 'answered: gone from the list');
    await O.locator('.bs-rd button', { hasText: 'Письмо модераторам' }).click(); await wait(300);
    await shot(O, 'bs-r2-posts-closed', true);
    // r/islam forbids text by AI: his own words only
    await L.q("update bashir_items set place = 'r/islam' where plat = 'reddit'");
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Reddit' }).click(); await wait(500);
    check(await O.locator('.bs-rd .bs-warn', { hasText: 'нельзя тексты от ИИ' }).count() === 1 && await O.locator('.bs-rd .bs-rep').count() === 0 && await O.locator('.bs-rd button', { hasText: 'Скопировать' }).count() === 0, 'r/islam: no text to copy');
    await shot(O, 'bs-p3-islam', true);
    await L.q("update bashir_items set place = 'r/reverts' where plat = 'reddit'");
    await tab('Ответы');
    await O.locator('.bs-rd .kt-acts button.p').click(); await wait(2500);
    let c = await cfgNow();
    check(c.rd?.n === 1 && c.rd.start === new Date().toISOString().slice(0, 10), 'db: the first reply begins the 21 days');
    check(await O.locator('.bs-rd .bs-card', { hasText: 'день 1 из 21' }).count() === 1, '«день 1 из 21»');
    await shot(O, 'bs-r3-day1', true);
    await tab('О нас');
    await O.locator('.bs-rd button', { hasText: 'Искать упоминания' }).click(); await wait(2500);
    check(await O.locator('.bs-ab').count() === 3, 'three mentions');
    await shot(O, 'bs-r4-about', true);
    const ab = (t) => O.locator('.bs-ab', { hasText: t });
    await ab('Роттердам').locator('button', { hasText: 'Отдать Хакиму' }).click(); await wait(2000);
    check(await ab('Роттердам').locator('p[role=status]', { hasText: 'Задача поставлена' }).count() === 1, `a complaint goes to Хаким as a task (${await ab('Роттердам').locator('p[role=status]').allInnerTexts()})`);
    await ab('Роттердам').locator('.kt-acts button.p').click(); await wait(2000);
    await ab('странице Корана').locator('button', { hasText: 'Это мы' }).click(); await wait(2000);
    c = await cfgNow();
    check(c.about?.a1 === 'done' && c.about?.a3 === 'skip' && c.own?.[0] === 'threads.com/@our.own/' && c.rd?.n === 1 && c.hired, 'db: answered, «Это мы», the rest of cfg is kept');
    check(await O.locator('.bs-ab').count() === 1, 'only the new one stays');
    await L.q(`update bashir_cfg set cfg = cfg || jsonb_build_object('rd', jsonb_build_object('start', (current_date - 30)::text, 'n', 12))`);
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);
    await O.locator('.bs-room .hk-tabs button', { hasText: 'Reddit' }).click(); await wait(500);
    check(await O.locator('.bs-rd .bs-card', { hasText: 'Знакомство с Reddit закончено' }).count() === 1, 'after 21 days: over');
    await tab('Посты');
    await O.locator('.bs-rd button', { hasText: 'Написать черновик' }).click(); await wait(2000);
    check(await O.locator('.bs-rd .bs-warn', { hasText: 'квадратных скобках' }).count() === 1, 'the story with its gaps marked');
    check(await O.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out to the side');
    await shot(O, 'bs-r5-story', true);
    // 6c. His own opinion by voice: r/islam forbids AI text, so there is only a microphone; then his words and the translation
    await O.context().grantPermissions(['microphone', 'clipboard-read', 'clipboard-write'], { origin: BASE });
    await L.q(`insert into bashir_items(plat, topic, url, k, place, author, title, stats, lang, reply) values ('reddit', 'umrah', 'https://www.reddit.com/r/islam/comments/5/u/', 'isl5', 'r/islam', 'u/x', 'Nervous before my first Umrah. How did you prepare?',
      '{"ru_post":"Волнуюсь перед первой умрой. Как вы готовились?","ru_reply":"Готовый текст","hints":["Волновался ли ты сам перед умрой?","Что тебе тогда помогло?","Что пожелаешь этому человеку?"]}', 'en', 'READY AI TEXT')`);
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);
    const is = O.locator('.bs-room .bs-dr', { hasText: 'r/islam' }).first();
    check(await is.locator('.av-mic').count() === 1 && await is.locator('.av-hints li').count() === 3, 'r/islam: the microphone and three questions');
    check(!/READY AI TEXT|Готовый текст/.test(await is.innerText()) && await is.locator('button', { hasText: /Скопировать|^Поправить$/ }).count() === 0, 'r/islam: no text of Башир, nothing to copy');
    check(await is.locator('.bs-modes').count() === 0, 'r/islam: no link choice');
    await is.scrollIntoViewIfNeeded(); await is.screenshot({ path: OUT + 'bs-v1-ask.png' });
    await is.locator('.av-mic').click(); await wait(1200);
    await is.locator('button', { hasText: 'Отменить' }).click(); await wait(500);
    check(said === null && await is.locator('.av-mic.on').count() === 0, 'a cancelled recording is not sent');
    await is.locator('.av-mic').click(); await wait(4200);
    check(/записываю · 0:0[34]/.test(await is.locator('.av-cap').innerText()), 'it records and counts');
    await is.screenshot({ path: OUT + 'bs-v2-rec.png' });
    await is.locator('button', { hasText: 'Готово' }).click(); await wait(2500);
    check(said?.audio?.length > 1000 && /^audio\//.test(said.mime), 'the sound goes to the server');
    check(await is.locator('.bs-ru', { hasText: 'я тоже волновался' }).count() === 1 && await is.locator('.bs-rep', { hasText: 'used a translator' }).count() === 1, 'his words, the translation and the open line');
    await is.screenshot({ path: OUT + 'bs-v3-ready.png' });
    await is.locator('button', { hasText: 'Поправить слово' }).click(); await wait(300);
    check(await is.locator('textarea').inputValue() === 'Брат, я тоже волновался, это нормально.', 'he corrects his Russian words');
    await is.locator('textarea').fill('Сестра, я тоже волновался, это нормально.'); await is.locator('.bs-own .pri-btn').click(); await wait(2500);
    check(said.text.startsWith('Сестра') && await is.locator('.bs-ru', { hasText: 'Сестра' }).count() === 1, 'and the translation is made again');
    await O.context().route(/reddit\.com/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: 'post' }));
    const [pr] = await Promise.all([O.context().waitForEvent('page', { timeout: 5000 }).catch(() => null), is.locator('.bs-btn').click()]);
    if (pr) await pr.close().catch(() => {});
    check(pr && (await O.evaluate(() => navigator.clipboard.readText()).catch(() => '')).endsWith('used a translator.'), 'copied with the open line, the post is open');
    check(await O.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out to the side');
    await is.locator('.kt-acts button.p').click(); await wait(2000);
    check((await L.q("select status from bashir_items where k = 'isl5'"))[0].status === 'done', 'db: answered');
    await L.q("delete from bashir_items where k = 'isl5'");
    // back to a waiting Reddit find for «Решить»
    await L.q("update bashir_items set status = 'draft', done_at = null where plat = 'reddit'");
    await O.goto(BASE + '/app/?go=bashir'); await wait(3500);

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
    await O.locator('button.pri-btn, .hq-now button, main button', { hasText: /^Решить$/ }).last().click(); await wait(1200);
    check(await O.locator('.bs-dr', { hasText: 'r/reverts' }).count() === 1, '«Решить» shows the Reddit find');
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
