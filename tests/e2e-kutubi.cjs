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
const srv = (a) => L.q(`select lm_kutubi_srv('S3', $1::jsonb, null, null, $2::jsonb, null) r`, [a.add ? JSON.stringify(a.add) : null, a.tg ? JSON.stringify(a.tg) : null]);

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from kutubi_books');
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

    // 5. The shelves in «Книги»
    await O.goto(BASE + '/app/?go=books'); await wait(3500);
    check(await O.locator('.bk-h', { hasText: 'От Кутуби' }).count() === 1, 'Книги: «От Кутуби · только тебе»');
    check(await O.locator('.bk-h', { hasText: 'Библиотека Living Muslim' }).count() === 1, 'Книги: «Библиотека Living Muslim»');
    check(await O.locator('.lib-book', { hasText: 'Сира' }).count() === 1, 'the free book is on the shelf for everyone');
    await shot(O, 'kb-5-books', true);

    // 6. Take a book from the shelf: it downloads, the sheet opens upright (not squeezed into columns), then ✓✓
    await L.q(`select lm_kutubi_srv('S3', $1::jsonb)`, [JSON.stringify([{ src: 'lib', title: 'Книга о терпении', genre: 'islam', lic: 'free', shelf: 'all', status: 'ok', k: 'ws:sabr', file: { url: 'https://blob.test/kutubi/sabr.txt', kind: 'txt', size: 20000 } }])]);
    await O.goto(BASE + '/app/?go=books'); await wait(3500);
    await O.locator('.lib-book', { hasText: 'Книга о терпении' }).locator('button').click();
    await O.locator('.bk-add .bk-mode').first().waitFor({ timeout: 8000 });
    await wait(500);
    const w = await O.evaluate(() => { const sh = document.querySelector('.bk-add'); const m = document.querySelector('.bk-add .bk-mode'); return [sh.getBoundingClientRect().width, m.getBoundingClientRect().width, getComputedStyle(sh).display]; });
    console.log('    sheet', w);
    check(w[1] > w[0] * 0.8 && w[2] !== 'grid', 'the sheet is upright: the choice spans the full width');
    check(await O.locator('.lib-book .bk-tag.lib-now', { hasText: 'Скачано' }).count() === 1, 'the row says «✓ Скачано»');
    await shot(O, 'kb-6-sheet');
    await O.locator('.bk-add .bk-go').click(); await wait(1200);
    check(await O.locator('.book:not(.lib-book)', { hasText: 'Книга о терпении' }).locator('.bk-ok', { hasText: '✓✓' }).count() === 1, 'my shelf: the book with ✓✓');
    check(await O.locator('.lib-book', { hasText: 'Книга о терпении' }).count() === 0, 'the library no longer repeats it');
    check(await O.locator('.lib-note').count() === 0 && await O.locator('.q-msg', { hasText: 'ИИ' }).count() === 0, 'no extra notes about ИИ');
    await shot(O, 'kb-7-done', true);

    // a guest sees only the shelf for everyone
    const lib = (await L.q('select lm_books_lib() r'))[0].r;
    check(lib.length === 3 && !lib.some((b) => b.title === 'Атомные привычки'), 'lib: three books for everyone, not the private one');
  } catch (e) { console.log('ERR', e); fails++; }
  console.log(L.errors.length ? 'rpc errors:\n' + L.errors.join('\n') : 'no rpc errors');
  await br.close(); server.close(); await L.db.end();
  console.log(fails ? `${fails} FAILED` : 'all ok');
  process.exit(fails ? 1 : 0);
})();
