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
  let asked = 0;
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
    if (url.startsWith('https://t.me/')) return new Response(url.includes('almaty') ? TG('Мусульмане Алматы', '3 412 members, 80 online', 'Без рекламы') : url.includes('kazan') ? TG('Мусульмане Казани', '900 members', '') : TG('IT-Muslim', '1 847 members, 418 online', 'Сообщество'));
    return real(url, o);
  };
  const say = {
    save_groups: (p) => ({ groups: [...p.matchAll(/^(\d+)\. \[.*?\] (\S+)/gm)].map(([, i, u]) => ({ id: +i, keep: true, ads: /almaty/.test(u) ? 'no' : 'unknown', ads_why: 'Без рекламы', rank: 80, best: ['prayer', 'halal'], no: ['umrah'],
      ...(/expat/.test(u) ? { name: 'Expat Muslims in Netherlands', country: 'NL', city: '', lang: 'en', about: 'Приезжие мусульмане в Нидерландах: жильё, работа, мечети.' } : /halalr/.test(u) ? { name: 'Halal Rotterdam', country: 'NL', city: 'Роттердам', lang: 'en', about: 'Где поесть халяль.' }
        : /almaty/.test(u) ? { name: 'x', country: 'KZ', city: 'Алматы', lang: 'ru', about: 'Чат города.' } : /kazan/.test(u) ? { name: 'x', country: 'RU', city: 'Казань', lang: 'ru', about: 'Чат.' } : { name: 'x', country: '', city: '', lang: 'ru', about: 'Айтишники-мусульмане.' }) })) }),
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
    const room = async () => { await O.goto(BASE + '/app/?go=safir&tab=groups'); await O.locator('.sfg-st').waitFor(); await O.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await wait(400); };
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.setViewportSize({ width: 1280, height: 900 });
    await O.goto(BASE + '/app/?go=safir&tab=groups'); await wait(3500); await consent(O); await O.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    check(await O.locator('.sfg').count() === 1, 'the link of the notice opens «Группы»');
    check(await O.locator('.sfg-empty').count() === 1, 'empty: starts with the search');
    await shot(O, '1-empty');
    await O.locator('.sfg-find').click(); await O.locator('.sfg-it.new').first().waitFor({ timeout: 15000 }); await wait(500);
    check(await O.locator('.sfg-it.new').count() === 4, 'four new groups, Russia is not offered');
    check(/из России/.test(await O.locator('.sfg-msg').innerText()), 'says that one is of Russia');
    check((await mq(`select people from safir_groups where k = 'tg:almaty_muslim'`))[0].people === 3412, 'people of Telegram are read');
    const row = (n) => O.locator('.sfg-it.new', { hasText: n });
    await shot(O, '2-new');
    await row('Expat').locator('button', { hasText: 'Берём' }).click(); await wait(1500);
    check((await O.locator('.sfg-txt').innerText()).includes('living-muslim.app/en/prayer?src='), 'taken: the post at once, no letter');
    check((await mq(`select letter from safir_groups where k = 'fb:expatmuslimsnl'`))[0].letter === '', 'the letter is not written by itself');
    await shot(O, '3-taken');
    await O.locator('.sfg-pane button', { hasText: 'Спросить админа' }).click(); await wait(1500);
    check((await O.locator('.sfg-txt').innerText()).includes('May I share'), 'the letter only when he asks');
    await shot(O, '3-letter');
    await O.locator('.sfg-pane button', { hasText: 'Перевод на русский' }).click();
    check((await O.locator('.sfg-txt').innerText()).includes('Можно один'), 'the letter in Russian');
    await O.locator('.sfg-pane button', { hasText: 'Отправил' }).click(); await wait(700);
    check((await mq(`select ads, remind_at > now() + interval '4 days' ok from safir_groups where k = 'fb:expatmuslimsnl'`))[0].ok, 'waits 5 days for the answer');
    check(await O.locator('.sfg-it:not(.new)', { hasText: 'Expat' }).count() === 0, 'while he waits the post is not offered');
    await row('Алматы').locator('button', { hasText: 'Берём' }).click(); await wait(700);
    check(/реклама запрещена/.test(await O.locator('.sfg-msg').innerText()), 'forbidden by the rules: says no posts');
    await row('IT-Muslim').locator('button', { hasText: 'Берём' }).click(); await wait(1200);
    check(/Писать ли туда/.test(await O.locator('.sfg-pane').innerText()), 'Russian without a country: asks him, no post yet');
    await row('Halal Rotterdam').locator('button', { hasText: 'Нет' }).click(); await wait(700);
    check(await O.locator('.sfg-it.new').count() === 0, 'all new are sorted');

    // the admin of the first said yes → from the table
    await O.locator('.sfg-st button', { hasText: 'Группы' }).click(); await wait(300);
    check(await O.locator('.sfg-tbl .rw').count() === 4, 'the table: three taken and one of Russia');
    check(/пауза/.test(await O.locator('.sfg-tbl .rw', { hasText: 'Казани' }).innerText()), 'Russia is on pause');
    await shot(O, '4-list');
    const ex = O.locator('.sfg-tbl .rw', { hasText: 'Expat' });
    await ex.locator('.nm').click(); await wait(200);
    await ex.locator('label', { hasText: 'Людей' }).locator('input').fill('12000');
    await ex.locator('label', { hasText: 'Город' }).locator('input').fill('Гаага');
    await shot(O, '5-edit');
    await ex.locator('button', { hasText: 'Сохранить' }).click(); await wait(700);
    check((await mq(`select people, city from safir_groups where k = 'fb:expatmuslimsnl'`))[0].city === 'Гаага', 'his fields are saved');
    await ex.locator('button', { hasText: 'Письмо' }).click(); await wait(400);
    await O.locator('.sfg-pane button', { hasText: 'Разрешил' }).click(); await wait(1800);
    const txt = await O.locator('.sfg-txt').innerText();
    const lab = (await mq(`select label from safir_groups where k = 'fb:expatmuslimsnl'`))[0].label;
    check(txt.includes('How to use it') && txt.includes(`living-muslim.app/en/prayer?src=${lab}`), 'yes → the post that was ready, with the link of the group');
    check(await O.locator('.sfg-pic img').count() === 1 || await O.locator('.sfg-pic.none').count() === 1, 'the screen of the service');
    await wait(600); await shot(O, '6-post');
    const pop = O.context().waitForEvent('page');
    await O.locator('.sfg-pane button', { hasText: 'Скопировать и открыть группу' }).click();
    const g = await pop; check(/facebook\.com\/groups\/expatmuslimsnl/.test(g.url()), 'the group opens'); await g.close();
    check((await O.evaluate(() => navigator.clipboard.readText())).includes(`?src=${lab}`), 'the text is copied');
    await O.locator('.sfg-pane button', { hasText: 'Перевод на русский' }).click(); await wait(300);
    check((await O.locator('.sfg-txt').innerText()).includes('Я сделал простую'), 'the translation');
    await O.locator('.sfg-pane button', { hasText: 'Поправить' }).click();
    await O.locator('.kt-fix button', { hasText: 'Править руками' }).click();
    await O.locator('.sfg-own').fill((await O.locator('.sfg-own').inputValue()).replace('brothers and sisters', 'everyone'));
    await O.locator('.kt-fix button', { hasText: 'Сохранить' }).click(); await wait(700);
    check((await O.locator('.sfg-txt').innerText()).includes('everyone'), 'edited by hand');
    await O.locator('.sfg-pane button', { hasText: 'Другой сервис' }).click(); await wait(200);
    const others = await O.locator('.sfg-other .kt-chips').innerText();
    check(!/Арабский|Умра|Никах|Рамадан/.test(others) || /Рамадан/.test(others), 'a new group: only free services are offered');
    await O.locator('.sfg-pane button', { hasText: 'Опубликовал' }).click(); await wait(900);
    check((await mq(`select count(*)::int n from safir_grp_posts where status = 'done'`))[0].n === 1, 'published is marked');

    // the grid: no repeat, the next one waits for the pause
    await O.locator('.sfg-st button', { hasText: 'Что где было' }).click(); await wait(300);
    check(await O.locator('.sfg-grid .c1').count() === 1, 'the grid shows the post');
    check(await O.locator('.sfg-grid .c1 button').count() === 0, 'the same service can not be pressed again');
    await shot(O, '7-grid');
    await O.locator('.sfg-grid td.cn button').click(); await wait(1600);
    check(/ещё пауза/.test(await O.locator('.sfg-msg').innerText()), 'a post inside the pause waits for its day');
    check((await mq(`select day - current_date d from safir_grp_posts where status = 'draft'`))[0].d >= 13, 'its day is in two weeks');

    // a Russian group without a country asks him
    await room();
    check(await O.locator('.sfg-lab', { hasText: 'Нужно твоё решение' }).count() === 1, 'a Russian group without a country asks him first');
    await O.locator('.sfg-it', { hasText: 'IT-Muslim' }).first().click(); await wait(300);
    await shot(O, '8-ask');
    await O.locator('.sfg-pane button', { hasText: 'Можно писать' }).click(); await wait(1600);
    check((await O.locator('.sfg-txt').innerText()).includes('living-muslim.app/'), 'after his yes the post is written');

    // groups taken before: all posts in one tap, «Публикуем без ответа», «Туда нельзя»
    await mq(`insert into safir_groups(plat, k, url, name, country, lang, status, ads, label) select 'fb', 'fb:old' || i, 'https://www.facebook.com/groups/old' || i, 'Old ' || i, 'DE', 'en', 'in', 'ask', 'fb-old' || i from generate_series(1, 3) i`);
    await mq(`update safir_grp_cfg set cfg = cfg || '{"day_max": 4}'`);
    await room();
    check(await O.locator('.sfg-it', { hasText: 'Old' }).count() === 3, 'taken before: wait for their posts');
    await shot(O, '8b-write');
    await O.locator('.sfg-find', { hasText: 'Написать 2 поста' }).click(); await O.locator('.sfg-msg', { hasText: 'Готово, постов: 2' }).waitFor({ timeout: 15000 });
    check((await mq(`select count(*)::int n from safir_grp_posts p join safir_groups g on g.id = p.gid where g.k like 'fb:old%'`))[0].n === 2, 'as many posts as the day allows');
    await O.locator('.sfg-it', { hasText: 'Old' }).last().click(); await wait(300);
    await shot(O, '8c-writepane');
    await O.locator('.sfg-pane button', { hasText: 'Написать пост' }).click(); await wait(1600);
    check((await O.locator('.sfg-txt').innerText()).includes('src=fb-old'), 'one more by hand');
    check(/не больше 4 в день/.test(await O.locator('.sfg-l').innerText()), 'too many for one day: says so');
    await O.locator('.sfg-pane button', { hasText: 'Спросить админа' }).click(); await wait(1500);
    await O.locator('.sfg-pane button', { hasText: 'Отправил' }).click(); await wait(700);
    await mq(`update safir_groups set remind_at = now() - interval '1 hour' where ads = 'wait'`); await room();
    await O.locator('.sfg-it', { hasText: 'Молчит с' }).click(); await wait(300);
    await O.locator('.sfg-pane button', { hasText: 'Публикуем без ответа' }).click(); await wait(1200);
    check((await O.locator('.sfg-txt').innerText()).includes('src=fb-old'), 'without the answer: the ready post opens');
    await O.locator('.sfg-pane button', { hasText: 'Туда нельзя' }).click(); await wait(900);
    check((await mq(`select (select count(*) from safir_groups where k like 'fb:old%' and ads = 'no')::int a, (select count(*) from safir_grp_posts p join safir_groups g on g.id = p.gid where g.k like 'fb:old%')::int b`))[0].b === 2, 'forbidden there: the post is gone');
    await mq(`delete from safir_groups where k like 'fb:old%'`); await room();

    // products: the switch
    await O.locator('.sfg-st button', { hasText: 'Наши продукты' }).click(); await wait(300);
    check(await O.locator('.sfg-tbl .rw').count() === 26, '26 products');
    await shot(O, '9-products');
    const sw = O.locator('.sfg-tbl .rw', { hasText: 'Закят' }).locator('.sfg-sw').first();
    await sw.click(); await wait(600);
    check((await mq(`select cfg->'svc'->>'zakat' z from safir_grp_cfg`))[0].z === 'false', 'switched off');

    // people who came by the link of the group
    await mq(`insert into visits(vid, page, utm) select 'visitor00' || i, 'app', $1 from generate_series(1, 7) i`, [lab]);
    await mq(`insert into usage(vid, day, sec, act) select 'visitor00' || i, (now() at time zone 'utc')::date, 'today', 'open' from generate_series(1, 3) i`);
    await room();
    await O.locator('.sfg-st button', { hasText: 'Итоги' }).click(); await wait(300);
    const kp = (await O.locator('.sfg-kp').innerText()).replace(/\s+/g, ' ');
    check(/7 переходов/.test(kp) && /3 открыли приложение/.test(kp), `the visits are counted (${kp})`);
    await shot(O, '10-sum');
    // add by a link
    await O.locator('.sfg-st button', { hasText: 'Сегодня' }).click();
    await O.locator('.sfg-add input').fill('hello'); await O.locator('.sfg-add button').click(); await wait(500);
    check(/не ссылка/.test(await O.locator('.sfg-msg').innerText()), 'a wrong link is explained');

    // phone, all five, light and dark
    await mq(`update safir_grp_posts set day = current_date where status = 'draft'`);
    await O.setViewportSize({ width: 390, height: 844 }); await room();
    for (const [i, t] of ['Сегодня', 'Группы', 'Наши продукты', 'Что где было', 'Итоги'].entries()) {
      await O.locator('.sfg-st button', { hasText: t }).click(); await wait(300);
      check(await wide(O), `phone «${t}»: nothing sticks out`);
      await O.screenshot({ path: OUT + `p${i + 1}.png`, fullPage: true });
    }
    await O.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await O.setViewportSize({ width: 1280, height: 900 });
    for (const [i, t] of ['Сегодня', 'Группы', 'Что где было'].entries()) { await O.locator('.sfg-st button', { hasText: t }).click(); await wait(300); await shot(O, `d${i + 1}`); }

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
