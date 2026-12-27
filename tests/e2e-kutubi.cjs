// «Кутуби · библиотекарь» (supabase/kutubi.sql, api/_kutubi.js, components/AdminKutubi.tsx, Books.tsx Library): the
// owner hires Кутуби, connects Telegram (the server is faked here), sees a book from the bot that waits for him, puts it
// on his own shelf or on the shelf for everyone, adds a search task, and finds the shelves in «Книги».
// Needs lmtest with admin.sql, hakim.sql, team.sql, learn.sql, kutubi.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-kutubi.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/kutubi/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5199, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const aud = async (pg, t) => { await pg.locator('.bks-fb').click(); await pg.locator('.bks-fs .bks-flt').first().locator('button', { hasText: t }).click(); };
const closeF = (pg) => pg.locator('.bks-fs .pri-btn').click();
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
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
/** «Книги» → «Полка» (the mini-app is started before the first time). */
async function shelf(pg) {
  await pg.evaluate(() => { const r = JSON.parse(localStorage.getItem('qadam.v1')); r.booksApp = { mins: 15, genres: [], days: [], ...r.booksApp, on: true }; localStorage.setItem('qadam.v1', JSON.stringify(r)); });
  await pg.goto(BASE + '/app/?go=books'); await wait(3000);
  await pg.locator('.la-nav button', { hasText: 'Полка' }).click(); await wait(700);
}
const srv = (a) => L.q(`select lm_kutubi_srv('S3', $1::jsonb, null, null, $2::jsonb, null) r`, [a.add ? JSON.stringify(a.add) : null, a.tg ? JSON.stringify(a.tg) : null]);

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from kutubi_books');
  await L.q('delete from lm_backup').catch(() => {});
  await L.q(`update kutubi_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb, tg = '{}'::jsonb`);
  await L.q("insert into lm_config(key, val) values ('push_secret', 'S3') on conflict (key) do update set val = 'S3'");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team');
  const server = L.server(PORT);
  const br = await L.chromium.launch();
  const ops = [];
  try {
    const O = await L.phone(br, 'O');
    const TXT = 'Глава 1\n\n' + 'Текст книги о терпении. '.repeat(400) + '\n\nГлава 2\n\n' + 'Текст о благодарности. '.repeat(400);
    await O.context().route(/blob\.test/, (rt) => rt.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: TXT }));
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'kutubi') return rt.fulfill({ status: 204 });
      ops.push(b.act);
      const ok = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      if (b.act === 'link') {
        await srv({ tg: { code: 'kbtest', at: new Date().toISOString(), bot: 'Living_muslim_bot' } });
        return ok({ url: 'https://t.me/Living_muslim_bot?start=kbtest', bot: 'Living_muslim_bot' });
      }
      if (b.act === 'hook') return ok({ ok: true, url: 'https://living-muslim.app/api/push-tick?tg=kutubi', pending: 0 });
      if (b.act === 'find') {
        await srv({ add: [{ src: 'ask', title: 'Сира Пророка ﷺ', author: 'Ибн Хишам', lang: 'ru', genre: 'islam', lic: 'free', lic_why: 'Перевод в общественном достоянии', shelf: 'all', status: 'ok', k: 'ws:sira', file: { url: 'https://blob.test/kutubi/sira.epub', kind: 'epub', size: 820000 } }] });
        return ok({ books: [{ title: 'Сира Пророка ﷺ' }], say: 'Нашёл одну свободную книгу.' });
      }
      return ok({ ok: true });
    });
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Hire
    await O.goto(BASE + '/app/?go=kutubi'); await wait(3500);
    check(await O.locator('.hq-room.r-kutubi').count() === 1, 'a push link opens Кутуби\'s room');
    check(await O.locator('.ktb-hire').count() === 1, 'not hired yet: the hire screen');
    await shot(O, 'kb-1-hire', true);
    await O.locator('button', { hasText: 'Нанять Кутуби' }).click(); await wait(2500);
    check((await L.q('select cfg from kutubi_cfg'))[0].cfg.hired === true, 'db: hired');

    // 2. Telegram
    await O.locator('.hq-room.r-kutubi .hk-tabs button', { hasText: 'Источники' }).first().click(); await wait(500);
    const pop = O.context().waitForEvent('page', { timeout: 3000 }).catch(() => null);
    await O.locator('button', { hasText: 'Подключить Telegram' }).click(); await wait(1500);
    const p2 = await pop; if (p2) await p2.close().catch(() => {});
    check(ops.includes('link'), 'asks the server for the bot link');
    check(await O.locator('a[href="https://t.me/Living_muslim_bot?start=kbtest"]').count() >= 1 || !!p2, 'the bot link with the code');
    // the owner presses «Старт» in the bot: the hook writes him in
    await srv({ tg: { owner: { chat: 111, name: 'Ильгиз' }, chats: { '-1001': { title: 'Мои книги', kind: 'channel', on: false } } } });
    await O.goto(BASE + '/app/?go=kutubi'); await wait(3500);
    await O.locator('.hq-room.r-kutubi .hk-tabs button', { hasText: 'Источники' }).first().click(); await wait(500);
    check(await O.locator('.ktb-step', { hasText: 'Бот знает тебя' }).count() === 1, 'linked: «Бот знает тебя»');
    check(await O.locator('.ktb-src', { hasText: 'Мои книги' }).count() === 1, 'his channel is listed');
    await shot(O, 'kb-2-sources', true);
    const sw = O.locator('.ktb-src', { hasText: 'Мои книги' }).locator('button, input').first();
    await sw.click().catch(() => {}); await wait(1200);
    check((await L.q("select tg #> '{chats,-1001,on}' v from kutubi_cfg"))[0].v === true, 'db: his channel switched on');

    // 3. A book from the bot waits for him
    await srv({ add: [
      { src: 'tg', title: 'Ар-Рахик аль-Махтум', author: 'аль-Мубаракфури', genre: 'islam', lic: 'ask', lic_why: 'Издание 2019 года, у издателя свои права. Для всех — только с разрешением.', k: 'tg:a1', tg: { chat: 111 }, file: { url: 'https://blob.test/kutubi/rahik.pdf', kind: 'pdf', size: 5400000 } },
      { src: 'tg', title: 'Атомные привычки', author: 'Джеймс Клир', genre: 'self', lic: 'paid', lic_why: 'Платная книга издательства.', k: 'tg:a2', tg: { chat: 111 }, file: { url: 'https://blob.test/kutubi/atomic.epub', kind: 'epub', size: 900000 } },
    ] });
    await O.goto(BASE + '/app/?go=kutubi'); await wait(3500);
    check(await O.locator('.ktb-book').count() === 2, 'two books wait');
    await shot(O, 'kb-3-wait', true);
    await O.locator('.ktb-book', { hasText: 'Атомные привычки' }).locator('button', { hasText: 'Только мне' }).click(); await wait(1500);
    check((await L.q("select shelf from kutubi_books where k = 'tg:a2'"))[0].shelf === 'mine', 'db: «Только мне»');
    await O.locator('.ktb-book', { hasText: 'Ар-Рахик' }).locator('button', { hasText: 'Есть разрешение' }).click(); await wait(400);
    check(await O.locator('.bs-warn', { hasText: 'письменное разрешение' }).count() === 1, '«Есть разрешение» asks to confirm');
    await O.locator('button', { hasText: 'Да, разрешение есть' }).click(); await wait(1500);
    const r = (await L.q("select shelf, lic from kutubi_books where k = 'tg:a1'"))[0];
    check(r.shelf === 'all' && r.lic === 'perm', 'db: for everyone with permission');

    // 4. Search
    const tabs = O.locator('.hq-room.r-kutubi .hk-tabs button');
    if (await tabs.filter({ hasText: 'Поиск' }).count()) {
      await tabs.filter({ hasText: 'Поиск' }).first().click(); await wait(500);
      await shot(O, 'kb-4-search', true);
      const inp = O.locator('.ktb-newtask input').first();
      if (await inp.count()) {
        await inp.fill('Сира Пророка на русском'); await O.locator('.ktb-newtask button[type=submit]').click(); await wait(1200);
        check(((await L.q('select cfg from kutubi_cfg'))[0].cfg.tasks || []).length === 1, 'db: a search task saved');
      }
    }
    await L.q(`select lm_kutubi_srv('S3', $1::jsonb)`, [JSON.stringify([{ src: 'lib', title: 'Сира Пророка ﷺ', author: 'Ибн Хишам', genre: 'islam', lic: 'free', lic_why: 'Общественное достояние', shelf: 'all', status: 'ok', k: 'ws:sira', about: 'Жизнеописание Пророка ﷺ, классический текст.', file: { url: 'https://blob.test/kutubi/sira.epub', kind: 'epub', size: 820000 } }])]);

    // 5. «Книги»: search, «Для кого», shelves by theme. Кутуби sorted the books (here: written straight to the db)
    const ids = Object.fromEntries((await L.q("select k, id from kutubi_books")).map((x) => [x.k, x.id]));
    await L.q(`select lm_kutubi_srv('S3', null, $1::jsonb)`, [JSON.stringify([
      { id: ids['ws:sira'], patch: { aud: ['sisters', 'brothers', 'kids'], topic: 'sira', age: '7-10' } },
      { id: ids['tg:a1'], patch: { aud: ['sisters', 'brothers'], topic: 'sira', title: 'Ар-Рахик аль-Махтум (Запечатанный нектар)' } },
      { id: ids['tg:a2'], patch: { aud: ['brothers'], topic: 'mind' } },
    ])]);
    await L.q(`select lm_kutubi_srv('S3', $1::jsonb)`, [JSON.stringify([{ src: 'lib', title: 'Книга о терпении', genre: 'islam', lic: 'free', shelf: 'all', status: 'ok', k: 'ws:sabr', aud: ['sisters', 'parents', 'spouses'], topic: 'heart', file: { url: 'https://blob.test/kutubi/sabr.txt', kind: 'txt', size: 20000 } }])]);
    await shelf(O);
    check(await O.locator('.bks-search input').count() === 1, 'Книги: the search box');
    await O.locator('.bks-fb').click(); await wait(300);
    check(await O.locator('.bks-fs .bks-flt').first().locator('button').count() === 4, 'Книги: «Всем · Сёстрам · Семье · Детям»');
    check(await O.locator('.bks-fs .bks-chips button', { hasText: 'Сира' }).count() === 1, 'the theme «Сира» in the filter');
    check(await O.locator('.bks-fs .bks-chips button', { hasText: 'Сердце и нравы' }).count() === 1, 'the theme «Сердце и нравы» in the filter');
    await closeF(O); await shot(O, 'kb-5-books', true);
    await O.locator('.bks-search input').fill('нектар'); await wait(400);
    check(await O.locator('.bks-row', { hasText: 'Ар-Рахик' }).count() === 1, 'search finds a book by a word of its title');
    await O.locator('.bks-search input').fill('сердце'); await wait(400);
    check(await O.locator('.bks-row', { hasText: 'терпении' }).count() === 1, 'search finds a book by its theme');
    await shot(O, 'kb-5b-search', true);
    await O.locator('.bks-search input').fill(''); await wait(300);
    await aud(O, 'Детям'); await wait(400);
    check(await O.locator('.bks-grid .bks-it', { hasText: 'Сира Пророка' }).count() === 1, '«Детям»: the sira for kids');
    check(await O.locator('.bks-grid .bks-it', { hasText: 'терпении' }).count() === 0, '«Детям»: never a book «Супругам 18+»');
    check(await O.locator('.bks-chips.sm button').count() === 3, '«Детям»: age chips');
    await shot(O, 'kb-5c-kids'); await closeF(O);
    await aud(O, 'Сёстрам'); await closeF(O); await wait(400);
    check(await O.locator('.bks-grid .bks-it', { hasText: 'терпении' }).count() === 1, '«Сёстрам»: the book for sisters');
    check(await O.locator('.bks-grid .bks-it', { hasText: 'Атомные' }).count() === 0, '«Сёстрам»: not the book for brothers');

    // 6. The card: share, «+ На полку» → downloads → the sheet opens upright → ✓✓
    await O.locator('.bks-grid .bks-it', { hasText: 'терпении' }).click(); await wait(500);
    check(await O.locator('.bks-card .bks-ttl', { hasText: 'терпении' }).count() === 1, 'the card of the book opens');
    await O.locator('.bks-card button', { hasText: 'Поделиться' }).click(); await wait(300);
    const shareHref = await O.locator('.bks-share a').first().getAttribute('href').catch(() => '');
    check(/books\/app\?b=\d+/.test(decodeURIComponent(shareHref || '')), 'share: a link to the book');
    await shot(O, 'kb-5d-card');
    await O.locator('.bks-card .pri-btn', { hasText: 'На полку' }).click();
    await O.locator('.bk-add .bk-mode').first().waitFor({ timeout: 8000 });
    await wait(500);
    const w = await O.evaluate(() => { const sh = document.querySelector('.bk-add'); const m = document.querySelector('.bk-add .bk-mode'); return [sh.getBoundingClientRect().width, m.getBoundingClientRect().width, getComputedStyle(sh).display]; });
    console.log('    sheet', w);
    check(w[1] > w[0] * 0.8 && w[2] !== 'grid', 'the sheet is upright: the choice spans the full width');
    await shot(O, 'kb-6-sheet');
    await O.locator('.bk-add .bk-go').click(); await wait(1200);
    check(await O.locator('.bks-cell', { hasText: 'Книга о терпении' }).locator('.bkc-ok', { hasText: '✓' }).count() === 1, 'my books: the book with ✓');
    await O.locator('.bks-tabs button', { hasText: 'Библиотека' }).click(); await aud(O, 'Всем'); await closeF(O);
    await O.locator('.bks-chips button', { hasText: 'Сердце и нравы' }).click(); await wait(300);
    check(await O.locator('.bks-grid .bks-it').count() === 1 && await O.locator('.bks-grid .bkc-ok').count() === 1, 'the library shows it once, with ✓');
    check(await O.locator('.q-msg', { hasText: 'ИИ' }).count() === 0, 'no extra notes about ИИ');
    await shot(O, 'kb-7-done', true);

    // a shared link opens the card
    await O.goto(BASE + `/app/?go=books&b=${ids['ws:sira']}`); await wait(3500);
    check(await O.locator('.bks-card .bks-ttl', { hasText: 'Сира Пророка' }).count() === 1, '?b= opens the card of the shared book');

    // 7. The room: Кутуби's sorting to check, the owner fixes one, then «Всё верно»
    await O.goto(BASE + '/app/?go=kutubi'); await wait(3500);
    check(await O.locator('.ktb-sorted').count() >= 3, 'room: sorted books to check');
    await O.locator('.ktb-sorted', { hasText: 'Атомные' }).locator('button', { hasText: 'Изменить' }).click(); await wait(300);
    await O.locator('.ktb-edit select').first().selectOption('money');
    await shot(O, 'kb-8-sort', true);
    await O.locator('.ktb-edit .pri-btn').click(); await wait(1200);
    const fx = (await L.q("select topic, fixed from kutubi_books where k = 'tg:a2'"))[0];
    check(fx.topic === 'money' && fx.fixed, 'db: the owner fixed the theme');
    await O.locator('.ktb-sort .ghost-btn', { hasText: 'Всё верно' }).click(); await wait(1200);
    check(Number((await L.q("select count(*) n from kutubi_books where sorted is not null and fixed is null"))[0].n) === 0, 'db: «Всё верно» checks all');

    // 8. Sync: the owner fixes a book that is already on the phone → «Книги» shows the new title and theme
    await L.q("update kutubi_books set orig = title, title = 'Книга о терпении и благодарности', topic = 'aqida', aud = '{sisters}' where k = 'ws:sabr'");
    await shelf(O);
    await O.locator('.bks-chips button', { hasText: 'Вера' }).click(); await aud(O, 'Сёстрам'); await closeF(O); await wait(300);
    check(await O.locator('.bks-grid .bks-it', { hasText: 'благодарности' }).locator('.bkc-ok').count() === 1, 'sync: «Сёстрам» + «Вера» shows my book with its new title');
    await O.locator('.bks-tabs button', { hasText: 'Мои книги' }).click(); await wait(300);
    check(await O.locator('.bks-cell', { hasText: 'благодарности' }).count() === 1, 'sync: «Мои книги» took the new title');
    await shot(O, 'kb-9-sync', true);

    // a guest sees only the shelf for everyone
    const lib = (await L.q('select lm_books_lib() r'))[0].r;
    check(lib.length === 3 && lib.some((b) => b.topic === 'sira') && !lib.some((b) => b.title === 'Атомные привычки'), 'lib: three books for everyone, not the private one');
  } catch (e) { console.log('ERR', e); fails++; }
  console.log(L.errors.length ? 'rpc errors:\n' + L.errors.join('\n') : 'no rpc errors');
  await br.close(); server.close(); await L.db.end();
  console.log(fails ? `${fails} FAILED` : 'all ok');
  process.exit(fails ? 1 : 0);
})();
