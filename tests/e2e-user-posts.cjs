// Posts from every person (06.12, supabase/user-posts.sql, components/UserPosts.tsx, AdminUPosts.tsx).
// Run: local Postgres lmtest with supabase/*.sql incl. user-posts.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-user-posts.cjs.
const L = require('./e2e-lib.cjs');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' }); // own connection: the server's one switches roles
const OUT = __dirname + '/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5194';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
const shot = async (pg, n) => { await pg.evaluate((d) => document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'), n.includes('night')); await wait(300); await pg.screenshot({ path: OUT + n + '.png' }); };
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(1200); };
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; say('OK', m); };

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
}
async function toList(pg) {
  await nav(pg, 'Круг');
  for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) {
    const b = pg.locator('.wa-back'); if (await b.count()) await b.first().click();
    await wait(1200);
  }
  const t = pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }); if (await t.count()) { await t.click(); await wait(1500); }
}
async function newCircle(pg, name) {
  await nav(pg, 'Круг');
  await pg.locator('[role=tab]', { hasText: 'Создать свой' }).click(); await wait(800);
  await pg.locator('button', { hasText: 'Братья' }).first().click();
  const t = pg.locator('input[placeholder^="Например"]'); if (await t.count()) await t.fill(name);
  await pg.locator('button', { hasText: 'Создать круг' }).click(); await wait(2500);
  await pg.reload(); await wait(2500); // closes the «invite» sheet
  return JSON.parse(await pg.evaluate(() => localStorage.getItem('lm.cloud'))).circle;
}
async function post(pg, text, all, file) {
  await pg.locator('.up-bar-t').click(); await wait(600);
  await pg.locator('.up-ta').fill(text);
  if (file) { await pg.locator('#up-file').setInputFiles(file); await wait(1200); }
  if (all) await pg.locator('.up-aud button', { hasText: 'Все в Living Muslim' }).click();
}
process.on('unhandledRejection', (e) => console.error('UNH', e));
(async () => {
  await L.db.connect(); await D.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  await L.db.query("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  const srv = L.server(5194);
  const br = await L.chromium.launch();
  try {
    // the owner A and his circle; B joins it; C is in another circle
    const A = await L.phone(br, 'A');
    await A.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'upost') return rt.fulfill({ status: 204 });
      const r = await D.query(`update user_posts set ai = 'Чисто: делится радостью, первый прочитанный джуз.' where status = 'review' and ai is null`);
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ n: r.rowCount }) });
    });
    await signup(A, 'Ильгиз', 'owner@test.dev');
    const code = await newCircle(A, 'Ria');
    ok(!!code, 'A created a circle');
    const B = await L.phone(br, 'B');
    await signup(B, 'Рустам', 'rustam@test.dev');
    await B.goto(`${BASE}/app/?c=${code}&n=${encodeURIComponent('Братья')}&k=brothers`); await wait(2500);
    await nav(B, 'Круг');
    const j = B.locator('button', { hasText: /Вступить|Присоединиться/ }); if (await j.count()) { await j.first().click(); await wait(2500); }
    const C = await L.phone(br, 'C');
    await signup(C, 'Тимур', 'timur@test.dev');
    await newCircle(C, 'Spb');

    // ---------- B: the line «Чем поделишься?» ----------
    await toList(B);
    ok(await B.locator('.up-bar').count() === 1, 'the line «Чем поделишься?» under the stories');
    await shot(B, 'up-1-feed-day');
    await post(B, 'Сегодня закончил первый джуз Корана. Альхамдулиллях!', false);
    ok(await B.locator('.up-aud button[aria-pressed=true]', { hasText: 'Мои круги' }).count() === 1, '«Мои круги» by default');
    ok(await B.locator('.up-cks input:checked').count() === 1, 'my circle is ticked');
    await shot(B, 'up-2-new-day');
    await B.locator('.up-go').click(); await wait(2000);
    ok(await B.locator('.up-new').count() === 0, 'the sheet closes after «Опубликовать»');
    ok(await B.locator('.up-card', { hasText: 'первый джуз' }).count() === 1, 'my post is in my feed');

    // A in the same circle sees it at once; C does not
    await toList(A);
    ok(await A.locator('.up-card', { hasText: 'первый джуз' }).count() === 1, 'a circle mate sees the post at once');
    ok((await A.locator('.up-card', { hasText: 'первый джуз' }).innerText()).includes('из круга'), 'the card says from which circle');
    await toList(C);
    ok(await C.locator('.up-card', { hasText: 'первый джуз' }).count() === 0, 'an outsider does not see a post for circles');

    // ---------- B: a post for everyone ----------
    await post(B, 'Братья, кто в Амстердаме? Ищу, с кем ходить на фаджр в мечеть. Пишите в https://t.me/xx', true);
    await B.locator('.up-go').click(); await wait(1500);
    ok((await B.locator('.uo-msg').innerText()).includes('ссылки'), 'no links in a post for everyone');
    await B.locator('.up-ta').fill('Братья, кто в Амстердаме? Ищу, с кем ходить на фаджр в мечеть Блауэ.');
    await B.locator('#up-file').setInputFiles(__dirname + '/shots/up-1-feed-day.png'); await wait(1500);
    ok(await B.locator('.up-prev img').count() === 1, 'a photo is attached');
    await B.locator('.up-go').click(); await wait(2000);
    ok((await B.locator('.up-sent').innerText()).includes('после проверки'), 'the author is told it goes to everyone after the check');
    ok(await B.locator('.up-card .up-pend', { hasText: 'На проверке' }).count() === 1, 'the author sees «На проверке»');
    await shot(B, 'up-3-pending-day');
    await C.reload(); await wait(2500); await toList(C);
    ok(await C.locator('.up-card', { hasText: 'Амстердаме' }).count() === 0, 'others do not see it before the check');

    // ---------- the owner: «Штаб» → «Решить» ----------
    await A.goto(BASE + '/app/?go=khabar'); await wait(3500);
    await A.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(2500);
    const card = A.locator('.hq-dec', { hasText: 'Амстердаме' });
    ok(await card.count() === 1, 'the post waits in «Решить»');
    ok((await card.locator('.hq-dec-h').innerText()).toLowerCase().includes('пост людей'), 'tag «пост людей»');
    await card.locator('.upa-ai.ok').waitFor({ timeout: 8000 });
    ok(await card.locator('.upa-img').count() === 1, 'the owner sees the photo');
    await card.scrollIntoViewIfNeeded();
    await shot(A, 'up-4-hq-day');
    await card.locator('button', { hasText: 'Опубликовать' }).click(); await wait(2500);
    ok((await D.query(`select status from user_posts where body like '%Амстердаме%'`)).rows[0].status === 'ok', 'published for everyone');
    ok(await A.locator('.hq-dec', { hasText: 'Амстердаме' }).count() === 0, 'the card is gone');

    // C now sees it, reacts, reports
    await C.reload(); await wait(2500); await toList(C);
    const pc = C.locator('.up-card', { hasText: 'Амстердаме' });
    ok(await pc.count() === 1, 'everyone sees it after «Опубликовать»');
    ok(await pc.locator('.up-tag').count() === 1, 'marked «для всех»');
    ok(await pc.locator('.ps-img').count() === 1, 'with the photo');
    await pc.locator('.ps-rx button', { hasText: 'Амин' }).click(); await wait(1200);
    ok((await pc.locator('.ps-rx button.on').innerText()).includes('Амин'), 'reaction «Амин»');
    ok(await pc.locator('.ps-rx', { hasText: /нрав|Like|❤/ }).count() === 0, 'no likes');
    ok((await pc.locator('.ps-rx button:not(.rx8-plus)').allInnerTexts()).join('|').includes('БаракАллаху фик'), 'a post of a person: МашаАллах, БаракАллаху фик, Амин');
    ok(await pc.locator('.ps-rx .li.rx').count() >= 3, 'reactions are our own icons');
    await pc.locator('.rx8-plus').click(); await wait(500);
    ok(await C.locator('.rx8-grid button').count() === 8, '«＋» opens all 8 reactions');
    await shot(C, 'up-8-rx-sheet-night');
    await C.locator('.rx8-grid button', { hasText: 'СубханАллах' }).click(); await wait(1200);
    ok((await D.query(`select reacts::text r from user_posts where body like '%Амстердаме%'`)).rows[0].r.includes('📿'), 'a reaction from «＋» is saved');
    ok(await pc.locator('.ps-rx button.on', { hasText: 'СубханАллах' }).count() === 1, 'it shows under the post');
    // one line: «Круг», «Лента / Чаты» and the profile circle
    const hb = await C.locator('.cf-seg').boundingBox(), mb = await C.locator('.me-bar .me-btn').boundingBox();
    ok(Math.abs((hb.y + hb.height / 2) - (mb.y + mb.height / 2)) < 8 && mb.x > hb.x + hb.width, 'title, tabs and profile in one line');
    // a news of people in trouble: Амин, Инна лилляхи, СубханАллах
    await D.query(`insert into circle_posts(code, body, by_k, vis, who, at, card) values (null, 'Газа: дожди затопили палатки' || chr(10) || 'Тысячи семей без укрытия.', 'khabar', 'public', 'all', now(),
      '{"news":{"tag":"help","kind":"news","t":"Газа: дожди затопили палатки","dua":{"ar":"اللهم","ru":"О Аллах"},"src":[{"n":"Anadolu","u":"https://aa.com.tr"}]}}'),
      (null, 'В Казани открыли мечеть' || chr(10) || 'Строили три года.', 'khabar', 'public', 'all', now() - interval '1 minute', '{"news":{"tag":"mosque","kind":"news","t":"В Казани открыли мечеть","src":[{"n":"Islamnews","u":"https://islamnews.ru"}]}}')`);
    await C.reload(); await wait(2500); await toList(C);
    const sad = C.locator('.ps-card', { hasText: 'Газа' });
    const sadRx = (await sad.locator('.ps-rx button:not(.rx8-plus)').allInnerTexts()).join('|');
    ok(sadRx.includes('Инна лилляхи') && !sadRx.includes('МашаАллах'), 'sad news: Амин, Инна лилляхи, СубханАллах');
    const goodRx = (await C.locator('.ps-card', { hasText: 'Казани' }).locator('.ps-rx button:not(.rx8-plus)').allInnerTexts()).join('|');
    ok(goodRx.includes('Альхамдулиллях') && goodRx.includes('Джазак'), 'good news: Альхамдулиллях, МашаАллах, Джазак Аллаху хайран');
    await sad.locator('.ps-rx button', { hasText: 'Амин' }).click(); await wait(1200);
    ok(await sad.locator('.ps-rx button.on', { hasText: 'Амин' }).count() === 1, 'Амин on a news');
    await sad.scrollIntoViewIfNeeded();
    await shot(C, 'up-9-news-day');
    // «Ищут»: B is looking for umrah company
    await D.query(`insert into intents(uid, kind, mode, title, note, vis, updated) select uid, 'umrah', '', 'Март, из Амстердама', 'Ищем ещё двоих', 'all', now() from users where name = 'Рустам' on conflict do nothing`).catch((e) => say('intent', e.message));
    // the feed of people looking shows circle mates: A shares «Братья» with B
    await A.goto(BASE + '/app/'); await wait(2500); await toList(A);
    ok(await A.locator('.cf-seek').count() === 0, 'no «Кто что ищет» line on top');
    await A.locator('.cf-only .cf-seekf').click(); await wait(1200);
    ok(await A.locator('.if-in .if-card', { hasText: 'Рустам' }).count() === 1, '«Ищут» shows who is looking, in the feed');
    await shot(A, 'up-10-seek-day');
    await C.locator('.cf-only button', { hasText: 'Люди' }).click(); await wait(800);
    ok(await C.locator('.ps-card').count() === 1 && await C.locator('.up-card').count() === 1, 'filter «Люди»');
    await pc.locator('.ps-more').click(); await wait(300);
    await pc.locator('.ps-menu button', { hasText: 'Пожаловаться' }).click(); await wait(1200);
    ok((await D.query(`select reports from user_posts where body like '%Амстердаме%'`)).rows[0].reports === 1, 'a report is saved');

    // limit: 3 posts a day
    await post(B, 'Третий пост за день', false); await B.locator('.up-go').click(); await wait(1500);
    await post(B, 'Четвёртый пост за день', false); await B.locator('.up-go').click(); await wait(1500);
    ok((await B.locator('.uo-msg').innerText()).includes('3 постов'), 'no more than 3 posts a day');
    await B.goBack(); await wait(800);

    // the author edits and deletes
    const mine = B.locator('.up-card', { hasText: 'Третий пост' });
    await mine.locator('.ps-more').click(); await wait(300);
    await mine.locator('.ps-menu button', { hasText: 'Удалить' }).click(); await wait(1500);
    ok(await B.locator('.up-card', { hasText: 'Третий пост' }).count() === 0, 'the author deletes a post');

    // ---------- night ----------
    for (const [pg, nm] of [[B, 'up-5-feed-night'], [A, 'up-7-hq-night']]) {
      await pg.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    }
    await B.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await toList(B); await B.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await wait(500);
    await shot(B, 'up-5-feed-night');
    await B.locator('.up-bar-t').click(); await wait(600);
    await B.locator('.up-ta').fill('Как сделать, чтобы дети ждали намаз, а не боялись его? Поделитесь, что помогло вам.');
    await B.locator('.up-aud button', { hasText: 'Все в Living Muslim' }).click();
    await shot(B, 'up-6-new-night');
    await B.locator('.up-go').click(); await wait(2000);
    await A.goto(BASE + '/app/?go=khabar'); await wait(3000);
    await A.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await A.locator('.hq-nav button', { hasText: 'Решить' }).click(); await wait(2500);
    await A.locator('.hq-dec', { hasText: 'дети' }).locator('.upa-ai').waitFor({ timeout: 8000 });
    await A.locator('.hq-dec', { hasText: 'дети' }).scrollIntoViewIfNeeded();
    await shot(A, 'up-7-hq-night');
    await A.locator('.hq-dec', { hasText: 'дети' }).locator('button', { hasText: 'Только его кругам' }).click(); await wait(2000);
    ok((await D.query(`select status from user_posts where body like '%дети%'`)).rows[0].status === 'circles', '«Только его кругам»');

    const errs = L.errors.filter((e) => !/lm_billing|billing|crypto|sadaqa|founder/i.test(e));
    if (errs.length) say('ERRORS', errs.slice(0, 15));
    ok(!errs.length, 'no page errors');
    say(`\nALL ${n} OK`);
  } catch (e) {
    say('FAIL', e.message);
    for (const p of br.contexts().flatMap((c) => c.pages())) await p.screenshot({ path: OUT + `up-fail-${p.label}.png` }).catch(() => {});
    say(L.errors.slice(0, 15));
    process.exitCode = 1;
  } finally { await br.close(); srv.close(); await L.db.end(); await D.end(); }
})();
