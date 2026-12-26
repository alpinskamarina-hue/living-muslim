// «Сафир → 👥 Группы» (supabase/safir-groups.sql, api/_safir_groups.js, components/SafirGroups.tsx): the owner looks for
// groups, takes one, sends the letter, the admin says yes, the post is written and published by hand, nothing repeats,
// the visits of the group are counted. The real server code runs here against the local base; the search and the model
// are faked. Needs lmtest: e2e-pre, schema, nicks, signups, claim-fix, admin, push (no cron), usage, hakim, team, safir,
// safir-writer, safir-social, safir-groups. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-safir-groups.cjs
const L = require('./e2e-lib.cjs');
const OUT = (process.env.LM_SHOTS || __dirname + '/shots') + '/safir-groups/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5197, BASE = `http://localhost:${PORT}`, SECRET = 'e2e-secret';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  await go.first().waitFor({ timeout: 6000 }).catch(() => {});
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade'); await L.q('truncate safir_groups cascade'); await L.q('truncate safir_groups cascade');
  await L.q(`update safir_grp_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb`);
  await L.q(`update safir_cfg set cfg = '{"hired": true, "plats": ["tg"]}'::jsonb, st = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team');
  await L.q("delete from visits where utm like 'fb-%' or utm like 'tg-%'"); await L.q('truncate usage');
  await L.q(`insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = excluded.val`, [SECRET]);
  const M = new (require('pg').Client)({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
  await M.connect();
  const mq = async (s, a) => (await M.query(s, a)).rows;

  // the server: its base is the local one, its search and Telegram pages are ours
  process.env.TREG_TOKEN = 'x';
  const real = globalThis.fetch;
  const TG = (n, x, d) => `<div class="tgme_page_title" dir="auto"><span dir="auto">${n}</span></div><div class="tgme_page_extra">${x}</div><div class="tgme_page_description" dir="auto">${d}</div>`;
  let asked = 0, strict = false;
  globalThis.fetch = async (url, o = {}) => {
    url = String(url); const J = (x) => new Response(JSON.stringify(x));
    if (url.includes('/rest/v1/rpc/')) {
      const fn = url.split('/rpc/')[1], b = JSON.parse(o.body || '{}'), k = Object.keys(b);
      if (!/^lm_safir_grp/.test(fn)) return J(null);
      return J((await mq(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}${x === 'p' ? '::jsonb' : ''}`).join(', ')})) r`, k.map((x) => (typeof b[x] === 'object' ? JSON.stringify(b[x]) : b[x]))))[0].r);
    }
    if (url.includes('treg.web.search')) return J({ status: 200, body: { output: { results: asked++ ? [] : [
      { title: 'Expat Muslims in Netherlands | Facebook', url: 'https://www.facebook.com/groups/expatmuslimsnl/', snippet: '12K members' },
      { title: 'Мусульмане Алматы', url: 'https://t.me/almaty_muslim', snippet: 'чат' },
      { title: 'Halal Rotterdam | Facebook', url: 'https://www.facebook.com/groups/halalrotterdam/', snippet: '3.4K members' },
      { title: 'IT-мусульмане', url: 'https://t.me/it_muslim', snippet: 'чат' },
      { title: 'Казань', url: 'https://t.me/kazan_muslim', snippet: 'чат' }] } } });
    if (url.includes('v1-facebook-group-posts')) return J({ posts: [{ text: 'Assalamu alaikum, which mosque is near Utrecht?' }] });
    if (url.includes('v1-facebook-group?')) { const h = url.includes('halalrotterdam'); return J({ name: h ? 'Halal Rotterdam' : 'Expat Muslims in Netherlands', description: 'Muslims in the Netherlands', privacy: { label: h ? 'Private' : 'Public' }, member_count: h ? 3400 : 12000, activity: { posts_last_day: 6, posts_last_month: 140 }, rules: [{ title: 'No promotions or spam', description: '' }] }); }
    if (url.startsWith('https://t.me/')) return new Response(url.includes('almaty') ? TG('Мусульмане Алматы', '3 412 members, 80 online', 'Без рекламы') : url.includes('kazan') ? TG('Мусульмане Казани', '900 members', '') : TG('IT-Muslim', '1 847 members, 418 online', 'Сообщество'));
    return real(url, o);
  };
  const say = {
    save_groups: (p) => ({ groups: [...p.matchAll(/^(\d+)\. \[.*?\] (\S+)/gm)].map(([, i, u]) => ({ id: +i, keep: !(strict && /halalr/.test(u)), why: strict && /halalr/.test(u) ? 'одна реклама ресторанов' : '', speak: strict && /halalr/.test(u) ? 'турецкий' : /facebook/.test(u) ? 'английский' : 'русский', care: /facebook/.test(u) ? 'самореклама запрещена, сначала лучше спросить админа' : '', ads: /almaty/.test(u) ? 'no' : 'unknown', ads_why: 'Без рекламы', rank: 80, best: ['prayer', 'halal'], no: ['umrah'],
      ...(/expat/.test(u) ? { name: 'Expat Muslims in Netherlands', country: 'NL', city: '', lang: 'en', about: 'Приезжие мусульмане в Нидерландах: жильё, работа, мечети.' } : /halalr/.test(u) ? { name: 'Halal Rotterdam', country: 'NL', city: 'Роттердам', lang: 'en', about: 'Где поесть халяль.' }
        : /almaty/.test(u) ? { name: 'x', country: 'KZ', city: 'Алматы', lang: 'ru', about: 'Чат города.' } : /kazan/.test(u) ? { name: 'x', country: 'RU', city: 'Казань', lang: 'ru', about: 'Чат.' } : { name: 'x', country: '', city: '', lang: 'ru', about: 'Айтишники-мусульмане.' }) })) }),
    save_rule: (p) => ({ good: /«Подходит»|больше/.test(p), rule: /Одна реклама/.test(p) ? 'Не брать группы, где одна реклама ресторанов и доставки' : 'Чаще искать общины приезжих в одном городе', queries: ['site:facebook.com/groups expat Muslims Utrecht'] }),
    save_letter: () => ({ text: 'Assalamu alaikum! I am Ilgiz, I build Living Muslim. May I share one short post about free prayer times in your group? No links in comments, only one post.', ru: 'Ассаляму алейкум! Я Ильгиз, делаю Living Muslim. Можно один короткий пост о бесплатном времени намаза?' }),
    save_post: (p) => ({ text: 'Assalamu alaikum, brothers and sisters 🌙\n\nI moved cities three times and every time I had to work out the prayer times again. So I made a simple page: choose your city and see today’s prayers and the whole month.\n\nHow to use it:\n1. Open the page and type your city\n2. Choose your madhhab for Asr\n3. Save it to your phone screen\n\nNo sign-up, no ads.\n\nWhat is the hardest part of praying on time at your work?', ru: 'Ассаляму алейкум, братья и сёстры 🌙\n\nЯ сделал простую страницу с временем намаза.', why: 'В группе много приезжих, им нужно время намаза в новом городе.' }),
  };
  const client = { messages: { create: async (p) => { const n = p.tools[0].name; const u = p.messages[0].content; return { usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'tool_use', name: n, input: (say[n] || say.save_post)(typeof u === 'string' ? u : JSON.stringify(u)) }] }; } } };
  const S = await import('../api/_safir_groups.js');

  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  const acts = [];
  const shot = async (pg, n) => { await pg.screenshot({ path: OUT + n + '.png', fullPage: true }); };
  const wide = async (pg) => { const w = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); return w <= 1; };
  try {
    const O = await L.phone(br, 'O');
    await O.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await O.context().route(/facebook\.com|t\.me/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: 'group' }));
    await O.context().route(/living-muslim\.app/, (rt) => { const f = require('path').join(process.env.LM_DIST, new URL(rt.request().url()).pathname); return require('fs').existsSync(f) ? rt.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : rt.fulfill({ status: 404 }); });
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'safir' || !/^grp_/.test(b.act || '')) return rt.fulfill({ status: 204 });
      acts.push(b.act);
      let code = 200, out = {};
      const res = { status: (c) => { code = c; return res; }, json: (x) => { out = x; return res; }, setHeader: () => {} };
      try { await S.grpOwner(res, b, SECRET, client); } catch (e) { code = 500; out = { error: 'ai', detail: e.message }; console.log('    server:', e.message); }
      return rt.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(out) });
    });
    O.setDefaultTimeout(8000);
    const room = async () => { await O.goto(BASE + '/app/?go=safir&tab=groups'); await O.locator('.sfg-cc').waitFor(); await O.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await wait(400); };
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.setViewportSize({ width: 1280, height: 900 });
    await O.goto(BASE + '/app/?go=safir&tab=groups'); await wait(3500); await consent(O); await O.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    const tile = (n) => O.locator('.sfg-cc button', { hasText: n });
    const row = (n) => O.locator('.sfg-g', { hasText: n });
    const pane = (n) => O.locator('.sfg-pane button', { hasText: n });
    const txt = () => O.locator('.sfg-post .sfg-txt').first().innerText();
    check(await O.locator('.sfg-cc').count() === 1, 'the link of the notice opens «Группы»: the countries');
    check(await tile('Нидерланды').count() === 1 && await tile('Россия').count() === 0, 'empty: the countries he searches');
    await shot(O, '1-empty');
    await O.locator('.sfg-top button', { hasText: 'Найти ещё группы' }).click(); await O.locator('.sfg-msg', { hasText: 'Нашёл новых' }).waitFor({ timeout: 15000 }); await wait(300);
    check(/ещё 1 из Telegram России/.test(await O.locator('.sfg-msg').innerText()), 'says that one is of Russia');
    check((await mq(`select people from safir_groups where k = 'tg:almaty_muslim'`))[0].people === 3412, 'people of Telegram are read');
    check((await mq(`select count(*)::int n from safir_groups where status = 'in'`))[0].n === 4, 'no «Берём»: at once in the list, Russia aside');
    await tile('Нидерланды').click(); await wait(200);
    check(await O.locator('.sfg-g').count() === 2 && /новая/.test(await row('Expat').innerText()), 'the country shows its groups, marked as new');
    await shot(O, '2-country');
    // what Сафир saw there; «Подходит» with a comment → a rule; ⭐
    check(!/не проверен/.test(await O.locator('.sfg-in').innerText()), 'found groups are checked already');
    await O.locator('.sfg-star button').click(); await wait(700);
    check(/⭐/.test(await O.locator('.sfg-cc button').first().innerText()) && /В приоритете/.test(await O.locator('.sfg-star').innerText()), '⭐: the country is first');
    await row('Expat').locator('.go').click(); await wait(300);
    check(/английский/.test(await O.locator('.sfg-chk').innerText()) && /6 постов за сутки/.test(await O.locator('.sfg-chk').innerText()) && /самореклама/.test(await O.locator('.sfg-chk').innerText()), 'the card: language, life, rules');
    await shot(O, '2b-check');
    await pane('👍 Подходит').click(); await wait(150);
    await O.locator('.sfg-tags button', { hasText: 'Живое общение' }).click(); await O.locator('.sfg-vote textarea').fill('приезжие, живут в одном городе'); await shot(O, '2c-yes');
    await pane('Запомнить').click(); await O.locator('.sfg-les').waitFor(); await wait(400);
    check(/Чаще искать общины/.test(await O.locator('.sfg-les').innerText()) && /Ты отметил: подходит/.test(await O.locator('.sfg-pane').innerText()), 'yes: «Сафир понял так»');
    await O.locator('.sfg-les button', { hasText: 'Поправить' }).click(); await O.locator('.sfg-les textarea').fill('Чаще искать приезжих'); await O.locator('.sfg-les button', { hasText: 'Сохранить' }).click(); await wait(800);
    check(/Чаще искать приезжих/.test(await O.locator('.sfg-les p').innerText()), 'his words instead'); await O.locator('.sfg-les button', { hasText: 'Верно' }).click(); await wait(200);
    check(await O.locator('.sfg-les').count() === 0, 'the lesson closes');
    await O.locator('.sfg-back').click(); await wait(200);
    // the whole list again: one does not fit, nothing is removed
    strict = true; await O.locator('.sfg-top button', { hasText: 'Правила поиска' }).click(); await wait(200);
    check(await O.locator('.sfg-rule').count() === 5, 'the rules: his one and four from the start');
    await O.locator('.sfg-in button', { hasText: 'Перепроверить все' }).click(); await O.locator('.sfg-msg', { hasText: 'Проверил' }).waitFor(); await wait(300);
    check(/Не подходят: 1/.test(await O.locator('.sfg-msg').innerText()), 'checked by the rules'); await shot(O, '2d-rules');
    await O.locator('.sfg-back').click(); await wait(200);
    check(/Советую убрать: одна реклама/.test(await row('Halal Rotterdam').innerText()), 'the reason in the list');
    check(/язык: турецкий/.test(await row('Halal Rotterdam').innerText()) && /по-английски/.test(await row('Expat Muslims').innerText()), 'the language Сафир saw'); await shot(O, '2e-bad');
    // no, with words: away, a rule
    await row('Halal Rotterdam').locator('.go').click(); await wait(200); await pane('👎 Не подходит').click(); await O.locator('.sfg-tags button', { hasText: 'Одна реклама' }).click(); await wait(100); await shot(O, '2f-no');
    await pane('Убрать и запомнить').click(); await O.locator('.sfg-les').waitFor(); await wait(400); await shot(O, '2g-lesson');
    check(await row('Halal Rotterdam').count() === 0 && /Не брать группы/.test(await O.locator('.sfg-les').innerText()), 'no: away and a rule');
    await O.locator('.sfg-les button', { hasText: 'Верно' }).click(); await O.locator('.sfg-msg', { hasText: 'Проверил' }).waitFor(); strict = false;
    await mq(`update safir_groups set status = 'in' where k = 'fb:halalrotterdam'`);
    // a group the first version left as «new»: works the same
    await mq(`update safir_groups set status = 'new' where k = 'fb:expatmuslimsnl'`); await room();
    await row('Expat').locator('.go').click(); await wait(300);
    check(await O.locator('.sfg-empty').count() === 1 && await O.locator('.sfg-pick').count() === 2, 'the group: free and paid products, no text before he chooses');
    check(await O.locator('.sfg-pick button', { hasText: 'Умра' }).count() === 0, 'what does not fit the group is not offered');
    await shot(O, '3-group');
    await O.locator('.sfg-pick button', { hasText: 'Время намаза' }).click(); await wait(1600);
    const lab = (await mq(`select label from safir_groups where k = 'fb:expatmuslimsnl'`))[0].label;
    check((await txt()).includes(`living-muslim.app/en/prayer?src=${lab}`), 'the post with the link of the group');
    check(await O.locator('.sfg-pic img').count() === 1, 'the screen of the service');
    await wait(600); await shot(O, '4-post');
    await O.locator('.sfg-pick .more').last().click(); await wait(150);
    await O.locator('.sfg-pick button', { hasText: 'Арабский' }).click(); await wait(1600);
    check(/free now|€/.test(await txt()), 'a paid product may be chosen at once, the price is said');
    await O.locator('.sfg-pick button', { hasText: 'Время намаза' }).click(); await wait(1600);
    await pane('По-русски').click(); await wait(300);
    check((await txt()).includes('Я сделал простую'), 'the translation');
    await pane('Поправить').click();
    await O.locator('.kt-fix button', { hasText: 'Править руками' }).click();
    await O.locator('.sfg-own').fill((await O.locator('.sfg-own').inputValue()).replace('brothers and sisters', 'everyone'));
    await O.locator('.kt-fix button', { hasText: 'Сохранить' }).click(); await wait(700);
    check((await txt()).includes('everyone'), 'edited by hand');
    check(await O.locator('.sfg-ask').count() === 0, 'no question before he copies');
    const pop = O.context().waitForEvent('page');
    await pane('Скопировать и открыть группу').click();
    const g = await pop; check(/facebook\.com\/groups\/expatmuslimsnl/.test(g.url()), 'the group opens'); await g.close();
    check((await O.evaluate(() => navigator.clipboard.readText())).includes(`?src=${lab}`), 'the text is copied');
    check(await O.locator('.sfg-ask').count() === 1, 'he comes back: «Опубликовал?»');
    await shot(O, '5-ask');
    await room();
    check(/Опубликовал\?/.test(await row('Expat').innerText()), 'the question waits also after a reload');
    await row('Expat').locator('.go').click(); await wait(300);
    await pane('Не получилось').click(); await wait(150); await pane('Попробую позже').click(); await wait(200);
    check(await O.locator('.sfg-ask').count() === 0 && (await txt()).includes('everyone'), 'later: the post stays');
    const pop2 = O.context().waitForEvent('page'); await pane('Скопировать и открыть группу').click(); await (await pop2).close();
    // the admin looks at it first: refused → the post is back; then out
    await pane('На рассмотрении').click(); await wait(1000);
    check(/Админ рассматривает пост/.test(await O.locator('.sfg-ask').innerText()) && await O.locator('.sfg-pick').count() === 0, 'under review: no other post is offered');
    await shot(O, '5b-review');
    await room();
    check(/Рассматривают/.test(await row('Expat').innerText()) && !/За 30 дней/.test(await O.locator('.sfg-in').innerText()), 'the list shows it, not counted as published');
    await shot(O, '5c-list');
    await row('Expat').locator('.go').click(); await wait(300);
    await pane('Отклонили').click(); await wait(150); await pane('Попробую другой пост').click(); await wait(1000);
    check((await txt()).includes('everyone') && await O.locator('.sfg-hist').count() === 0, 'refused: the post is back');
    const pop4 = O.context().waitForEvent('page'); await pane('Скопировать и открыть группу').click(); await (await pop4).close();
    await pane('На рассмотрении').click(); await wait(1000);
    await mq(`insert into visits(vid, page, utm) values ('visitorr1', 'app', $1)`, [lab]); await room();
    check(/Проверить/.test(await row('Expat').innerText()) && /похоже, пост вышел/.test(await row('Expat').innerText()), 'people come by the link: says that it is probably out');
    await row('Expat').locator('.go').click(); await wait(300); await shot(O, '5d-out');
    await pane('Пост вышел').click(); await wait(900);
    check(await O.locator('.sfg-ask').count() === 0 && await O.locator('.sfg-pick').count() === 2, 'out: the usual group again');
    await mq(`delete from visits where vid = 'visitorr1'`);
    check((await mq(`select count(*)::int n from safir_grp_posts where status = 'done'`))[0].n === 1, 'published is marked');
    check(await O.locator('.sfg-hist tbody tr').count() === 1, 'what was here');
    const was = O.locator('.sfg-pick .was');
    check(await was.count() === 1 && await was.isDisabled(), 'the same product can not be chosen again');
    check(/Следующий лучше с/.test(await O.locator('.sfg-pane').innerText()), 'the pause is advised');

    // people who came by the link of the group: next to the group and the country. The way public/hit.js writes them: the
    // links lead to the pages of the services, and each of these pages must be counted (supabase/visits-svc.sql).
    const { PRODUCTS } = await import(require('path').join(__dirname, '..', 'src', 'safirGroupsRules.js'));
    const pages = [...new Set(PRODUCTS.filter((p) => p.path).map((p) => (p.path.startsWith('/app/') ? 'app' : p.path.slice(1).replace('/', '-'))))];
    const hit = (vid, page, utm) => mq(`select lm_hit2($1, $2, '', $3, 'GB', 'London', 'mobile', 'en', 'living-muslim.app', '')`, [vid, page, utm]);
    for (const [i, pg] of pages.entries()) await hit(`svcpage${10 + i}`, pg, 'fb-svc-check');
    check((await mq(`select count(distinct page)::int n from visits where utm = 'fb-svc-check'`))[0].n === pages.length, `the page of every service is counted (${pages.length})`);
    await hit('visitor001', 'halal', ''); for (let i = 1; i <= 7; i++) await hit(`visitor00${i}`, 'halal', lab);
    await mq(`insert into usage(vid, day, sec, act) select 'visitor00' || i, (now() at time zone 'utc')::date, 'today', 'open' from generate_series(1, 3) i`);
    await room();
    check(/7\s*переходов/.test(await row('Expat').innerText()) && /7 переходов/.test(await tile('Нидерланды').innerText()), 'the visits at the group and at the country');
    check(/1 пост, 7 переходов, открыли приложение 3/.test(await O.locator('.sfg-in').innerText()), 'the sum of 30 days');
    await shot(O, '6-visits');
    await row('Expat').locator('.nm').click(); await wait(300);
    check(/7/.test(await O.locator('.sfg-hist tbody').innerText()), 'the visits at the post');
    await shot(O, '7-history');
    await pane('Изменить данные').click();
    await O.locator('.sfg-f label', { hasText: 'Город' }).locator('input').fill('Гаага'); await pane('Сохранить').click(); await wait(700);
    check((await mq(`select city from safir_groups where k = 'fb:expatmuslimsnl'`))[0].city === 'Гаага', 'his fields are saved');
    await O.locator('.sfg-back').click(); await wait(200);

    // the admin, only when he wants
    await row('Halal Rotterdam').locator('.go').click(); await wait(200);
    await pane('Пост про').click(); await wait(1600);
    check((await mq(`select letter from safir_groups where k = 'fb:halalrotterdam'`))[0].letter === '', 'no letter by itself');
    await pane('Спросить админа').click(); await wait(1500);
    check((await O.locator('.sfg-other .sfg-txt').innerText()).includes('May I share'), 'the letter when he asks');
    await shot(O, '8-letter');
    await pane('Отправил, жду ответ').click(); await wait(800);
    check(await O.locator('.sfg-pick').count() === 0 && /Ждём ответ админа/.test(await O.locator('.sfg-warn').innerText()), 'while he waits no post is offered');
    await pane('Публикуем без ответа').click(); await wait(800);
    check((await txt()).includes('src='), 'without the answer: the ready post is here');
    const pop3 = O.context().waitForEvent('page'); await pane('Скопировать и открыть группу').click(); await (await pop3).close();
    await pane('Не получилось').click(); await wait(150); await pane('Там нельзя рекламу').click(); await wait(800);
    check((await mq(`select ads from safir_groups where k = 'fb:halalrotterdam'`))[0].ads === 'no' && await O.locator('.sfg-post').count() === 0, 'forbidden there: no post');
    await O.locator('.sfg-back').click(); await wait(200);
    check(await row('Halal Rotterdam').locator('.go').count() === 0, 'the list does not offer it');

    // Kazakhstan: forbidden by its rules; without a country: asks; Russia: a pause
    await tile('Казахстан').click(); await wait(200);
    check(!/Реклама там запрещена/.test(await row('Алматы').innerText()) && await row('Алматы').locator('.go').count() === 1, '«без рекламы» in the rules does not close the group');
    await tile('Без страны').click(); await wait(200); await row('IT-Muslim').locator('.go').click(); await wait(200);
    check(/Писать ли туда/.test(await O.locator('.sfg-warn').innerText()) && await O.locator('.sfg-pick').count() === 0, 'a Russian group without a country asks him first');
    await shot(O, '9-ru');
    await pane('Можно писать').click(); await wait(700);
    check(await O.locator('.sfg-pick').count() === 2, 'after his yes the products open');
    await O.locator('.sfg-back').click(); await wait(200);
    await tile('Россия').click(); await wait(200);
    check(/только о бесплатных/.test(await O.locator('.sfg-warn').innerText()) && await O.locator('.sfg-g .go').count() === 0, 'Russia: Telegram is a list without posts');
    // Facebook of Russia: free ones only, the draft stays when the group is changed
    const [{ id: rid }] = await mq(`insert into safir_groups (plat, k, url, name, country, lang, status, label) values ('fb', 'fb:rutest', 'https://www.facebook.com/groups/rutest', 'Ислам в Татарстане', 'RU', 'ru', 'in', 'fb-rutest') returning id`);
    await mq(`insert into safir_grp_posts (gid, svc, lang, day, text, link) values (${rid}, 'prayer', 'ru', current_date, 'Салям. Я сделал Living Muslim.', 'x')`);
    await O.goto(BASE + '/app/?go=safir&tab=groups'); await wait(3500); await tile('Россия').click(); await wait(200); await shot(O, '10-russia');
    await row('Татарстане').locator('.nm').click(); await wait(300);
    check(await O.locator('.sfg-pick').count() === 1 && /только о бесплатном/.test(await O.locator('.sfg-pane').innerText()), 'Facebook of Russia: only free products');
    await shot(O, '11-russia-group');
    await pane('Изменить данные').click(); await wait(200); await pane('Сохранить').click(); await wait(700);
    check((await mq(`select count(*)::int n from safir_grp_posts where gid = ${rid} and status = 'draft'`))[0].n === 1, 'its draft is not deleted by a change');
    await mq(`delete from safir_grp_posts where gid = ${rid}`); await mq(`delete from safir_groups where id = ${rid}`); await O.goto(BASE + '/app/?go=safir&tab=groups'); await wait(3500);

    // add by a link, a new country, hide
    await tile('Добавить').click(); await wait(200);
    await O.locator('.sfg-add input').fill('hello'); await O.locator('.sfg-add button').click(); await wait(500);
    check(/не ссылка/.test(await O.locator('.sfg-msg').innerText()), 'a wrong link is explained');
    await O.locator('.sfg-other .kt-chips button', { hasText: 'Турция' }).click(); await wait(600);
    check(await tile('Турция').count() === 1, 'a new country to search');
    await shot(O, '10-add');
    await tile('Без страны').click(); await wait(200); await row('IT-Muslim').locator('.nm').click(); await wait(200);
    await pane('Скрыть группу').click(); await wait(800);
    check((await mq(`select status from safir_groups where k = 'tg:it_muslim'`))[0].status === 'no' && await O.locator('.sfg-cc').count() === 1, 'hidden, back to the countries');

    // the ready posts: written once, copied, changed; the group gets them at once
    await O.locator('.sfg-top button', { hasText: 'Готовые посты' }).click(); await wait(300);
    const rd = (n) => O.locator('.sfg-rd', { hasText: n });
    const lang = async (n) => { await O.locator('.sfg-chips button', { hasText: n }).click(); await wait(200); };
    check(/Не написано бесплатных/.test(await O.locator('.sfg-in').innerText()), 'ready posts: says how many are missing');
    await lang('Английский'); check(await rd('Время намаза').locator('.go', { hasText: 'Скопировать' }).count() === 1, 'the post he took for a group is kept here');
    await shot(O, '12-ready-some');
    await lang('Русский для России'); check(await O.locator('.sfg-rd', { hasText: 'Арабский' }).count() === 0, 'for Russia only free ones');
    await O.locator('.sfg-chips button').first().click(); await wait(200);
    await O.locator('.sfg-vote button', { hasText: 'Написать все' }).click(); await O.locator('.sfg-vote').waitFor({ state: 'detached', timeout: 60000 }); await wait(700);
    const nT = async () => (await mq(`select count(*)::int n from jsonb_object_keys((select st from safir_grp_cfg)) k where k like 'tpl:%:ru'`))[0].n;
    check(await nT() >= PRODUCTS.filter((p) => p.kind === 'free' && !p.off).length, 'all the free ones are written and none is lost');
    await rd('Коран').locator('.go').click(); await wait(200);
    check(/living-muslim\.app\/quran\?src=groups$/.test(await O.evaluate(() => navigator.clipboard.readText())), 'copied with the common mark');
    await rd('Коран').locator('.nm').click(); await wait(200); await O.locator('.sfg-rd button', { hasText: 'Поправить' }).click(); await O.locator('.kt-fix button', { hasText: 'Править руками' }).click();
    check(!(await O.locator('.sfg-own').inputValue()).includes('living-muslim.app'), 'by hand: the words without the link');
    await O.locator('.sfg-own').fill('Салям! Мой готовый пост про Коран.'); await O.locator('.kt-fix button', { hasText: 'Сохранить' }).click(); await wait(900);
    check((await O.locator('.sfg-rd .sfg-txt').innerText()).startsWith('Салям! Мой готовый'), 'his words are kept'); await shot(O, '13-ready-all');
    await O.locator('.sfg-back').click(); await wait(200); await tile('Казахстан').click(); await wait(200); await row('Алматы').locator('.go').click(); await wait(300);
    await O.locator('.sfg-pick button', { hasText: 'Коран' }).click(); await wait(1200); const alm = (await mq(`select label from safir_groups where k = 'tg:almaty_muslim'`))[0].label;
    check((await txt()).startsWith('Салям! Мой готовый') && (await txt()).includes(`quran?src=${alm}`), 'the group gets it at once with its own link'); await shot(O, '14-from-ready');
    // changed in the group → for all
    await pane('Поправить').click(); await O.locator('.kt-fix button', { hasText: 'Править руками' }).click(); await O.locator('.sfg-own').fill((await O.locator('.sfg-own').inputValue()).replace('Мой готовый', 'Лучший')); await O.locator('.kt-fix button', { hasText: 'Сохранить' }).click(); await wait(800);
    await pane('Сохранить его для всех групп').click(); await wait(900);
    check((await mq(`select st->'tpl:quran:ru'->>'t' t from safir_grp_cfg`))[0].t === 'Салям! Лучший пост про Коран.' && await pane('Сохранить его для всех групп').count() === 0, 'his change is kept for all groups');
    await O.locator('.sfg-back').click(); await wait(200);

    // settings: the products and the pauses
    await O.locator('.sfg-top button', { hasText: 'Настройки' }).click(); await wait(300);
    check(await O.locator('.sfg-tbl .rw').count() === 27, '27 products');
    await shot(O, '11-settings');
    const sw = O.locator('.sfg-tbl .rw', { hasText: 'Закят' }).locator('.sfg-sw').first();
    await sw.click(); await wait(600);
    check((await mq(`select cfg->'svc'->>'zakat' z from safir_grp_cfg`))[0].z === 'false', 'switched off');

    // phone and dark
    await O.setViewportSize({ width: 390, height: 844 }); await room();
    await tile('Нидерланды').click(); await wait(300);
    check(await wide(O), 'phone, the countries: nothing sticks out'); await O.screenshot({ path: OUT + 'p1.png', fullPage: true });
    await row('Expat').locator('.go').click(); await wait(300); await O.locator('.sfg-pick button', { hasText: 'Коран' }).click(); await wait(1800);
    await pane('Изменить').first().click(); await wait(100); await pane('👎 Не подходит').click(); await wait(150); check(await wide(O), 'phone, the group and the form: nothing sticks out'); await O.screenshot({ path: OUT + 'p2.png', fullPage: true });
    await O.locator('.sfg-back').click(); await O.locator('.sfg-top button', { hasText: 'Правила поиска' }).click(); await wait(300); check(await wide(O), 'phone, the rules'); await O.screenshot({ path: OUT + 'p4.png', fullPage: true }); await O.locator('.sfg-back').click();
    await O.locator('.sfg-top button', { hasText: 'Настройки' }).click(); await wait(300);
    check(await wide(O), 'phone, the settings: nothing sticks out'); await O.screenshot({ path: OUT + 'p3.png', fullPage: true });
    await O.locator('.sfg-back').click(); await O.locator('.sfg-top button', { hasText: 'Готовые посты' }).click(); await wait(200); await rd('Коран').locator('.nm').click(); await wait(300); check(await wide(O), 'phone, the ready posts'); await O.screenshot({ path: OUT + 'p5.png', fullPage: true });
    await O.setViewportSize({ width: 1280, height: 900 }); await room(); await O.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await shot(O, 'd1'); await row('Expat').locator('.go').click(); await wait(300); await shot(O, 'd2');

    // not the owner: nothing
    const X = await L.phone(br, 'X'); await signup(X, 'Чужой', 'other@test.dev');
    await X.goto(BASE + '/app/?go=safir&tab=groups'); await wait(2500);
    check(await X.locator('.sfg').count() === 0, 'another person does not see «Группы»');
  } catch (e) { console.log('FAILED', e.message.slice(0, 700)); fails++; }
  for (const f of ['lm_safir_grp_state()', `lm_safir_grp_set(1, '{"ads":"ok"}')`, `lm_safir_grp_post(1, 'done')`, `lm_safir_grp_cfg('{}')`, `lm_safir_grp_data('wrong')`, `lm_safir_grp_srv('wrong', '{}')`]) {
    await M.query('begin'); await M.query('set local role authenticated'); await M.query(`select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-a111-111111111111","email":"other@test.dev","role":"authenticated"}', true)`);
    const v = await M.query(`select ${f} r`).then((x) => x.rows[0].r, (e) => e.message); await M.query('rollback'); check(v === null, `another person: ${f} gives nothing`);
  }
  console.log('errors:', L.errors.filter((e) => !/lm_(?!safir_grp)/.test(e)).slice(0, 10));
  console.log('grp rpc errors:', L.errors.filter((e) => /grp/.test(e)));
  console.log(fails ? `FAILS: ${fails}` : 'e2e-safir-groups: all pass');
  process.exit(fails ? 1 : 0);
})();
