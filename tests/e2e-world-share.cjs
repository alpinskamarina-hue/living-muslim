// «Всему миру», articles of one's own, the Islamic answers in sight, the order of «Мир» (26.12.2026, supabase/world-share.sql).
// Run: local Postgres lmtest with supabase/*.sql incl. world-share.sql, BLOG_PREVIEW=1 npm run build,
// then LM_DIST=$PWD/dist node tests/e2e-world-share.cjs (LM_DB=<another base> to run beside e2e-post-social.cjs).
const L = require('./e2e-lib.cjs');
const fs = require('fs'), path = require('path');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; say('OK', m); };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(150); } ok(v, m); return v; };
const q1 = async (s, a) => (await D.query(s, a)).rows[0];
const shot = async (pg, nm) => { await pg.evaluate((d) => document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'), nm.includes('night')); await wait(400); await pg.screenshot({ path: OUT + nm + '.png' }); };

async function person(pg, name, code, title, place) {
  const me = (await q1(`select public.lm_register($1) r`, [name])).r;
  if (code === 'new') { code = (await q1(`select public.lm_create_circle($1, $2) r`, [me.uid, me.token])).r; await D.query(`update circles set kind = 'brothers' where code = $1`, [code]).catch(() => {}); }
  else await D.query(`select public.lm_join($1, $2, $3)`, [me.uid, me.token, code]);
  await pg.goto(BASE + '/blog/');
  await pg.evaluate((x) => { localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.cloud', JSON.stringify(x)); }, { ...me, name, circle: code, circles: [{ code, title, kind: 'brothers' }] });
  await pg.goto(BASE + '/app/?tab=circle'); await wait(1800);
  const cs = pg.locator('.cs-sheet');
  await cs.waitFor({ timeout: 6000 }).catch(() => {});
  if (await cs.count()) { for (const i of await cs.locator('input[type=checkbox]').all()) if (!(await i.isChecked())) await i.check(); await cs.locator('.pri-btn').click(); await wait(700); }
  await pg.evaluate((p) => { const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}'); s.settings = { ...s.settings, ...p }; localStorage.setItem('qadam.v1', JSON.stringify(s)); }, place);
  await pg.goto(`${BASE}/app/?chat=${code}`);
  const jb = pg.locator('button', { hasText: 'Присоединиться' }).first();
  await jb.waitFor({ timeout: 6000 }).catch(() => {});
  if (await jb.count()) { await jb.click(); await wait(1200); }
  return { code, ...me };
}
async function toFeed(pg) {
  await pg.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(700);
  for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) { const b = pg.locator('.wa-back, button:text-is("Круги")'); if (await b.count()) await b.first().click(); await wait(900); }
  await pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await pg.locator('.up-bar').waitFor({ timeout: 8000 }); await wait(700);
}
async function api(pg) {
  await pg.route('**/api/ask', async (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    if (b.op === 'upost_auto') { await wait(700); await D.query(`update user_posts set status = 'ok', mh_at = now() where id = $1`, [b.id]); return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: `${b.id} ok` }) }); }
    return rt.fulfill({ status: 204 });
  });
  await pg.route('**/api/translate', async (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    if (b.mode !== 'post') return rt.fulfill({ status: 204 });
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ lang: 'en', same: false, t: '', b: 'Сегодня в нашей мечети впервые прочитали хутбу для глухих на языке жестов.' }) });
  });
}
const chip = (pg, t) => pg.locator('.wa-filt button', { hasText: new RegExp(`^${t}`) });
const card = (pg, t) => pg.locator('.cf-feed .up-card', { hasText: t });
const order = (pg) => pg.locator('.cf-feed .up-card').evaluateAll((l) => l.map((x) => Number(x.dataset.up)));

process.on('unhandledRejection', (e) => console.error('UNH', e));
(async () => {
  await L.db.connect(); await D.connect();
  await D.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const [A, B, C] = await Promise.all(['A', 'B', 'C'].map((x) => L.phone(br, x)));
    for (const p of [A, B, C]) { p.setDefaultTimeout(9000); await api(p); }
    const nl = { place: 'Альмере', lat: 52.37, lng: 5.22 }, kz = { place: 'Алматы', lat: 43.24, lng: 76.95 };
    const a = await person(A, 'Ильгиз', 'new', 'Братья', nl);
    const [, c] = await Promise.all([person(B, 'Рустам', a.code, 'Братья', nl), person(C, 'Тимур', 'new', 'Семья', kz)]);

    // ---------- an article of the blog to the world ----------
    await toFeed(A);
    await chip(A, 'Мир').waitFor();
    ok((await A.locator('.wa-filt button').allInnerTexts()).map((x) => x.replace(/\d+/g, '').trim()).join(' ').startsWith('Всё Мир Круги'), 'filters: Всё, Мир, Круги…');
    const art = A.locator('.cb-card').first(); await art.scrollIntoViewIfNeeded();
    const title = await art.locator('.cb-open > b').innerText();
    ok(await art.locator('.soc-rx .soc-word').count() === 1 && await art.locator('.soc-rx .soc-like').count() === 1, 'the answers are in sight under an article');
    await shot(A, 'ws-1-feed');
    await art.locator('.soc-share').click(); await A.locator('.soc-sheet').waitFor(); await wait(500);
    ok((await A.locator('.soc-go').innerText()) === 'Рассказать миру', 'the world is chosen from the start');
    await shot(A, 'ws-2-share');
    await A.locator('.soc-to').first().click();
    ok((await A.locator('.soc-go').innerText()) === 'Рассказать миру и 1 кругу', 'the button: the world and 1 circle');
    await A.locator('.soc-words').fill('Братья и сёстры, очень полезно перед поездкой');
    await shot(A, 'ws-3-share-night');
    await A.locator('.soc-go').click();
    await until(async () => (await A.locator('.soc-toast').innerText()).includes('Готово. Твой пост видит весь мир'), 'checked and told');
    const p1 = await q1(`select id, status, x ->> 'cc' cc, x -> 'sh' sh from user_posts order by id desc limit 1`);
    ok(p1.status === 'ok' && p1.cc?.toLowerCase() === 'nl' && p1.sh.k === 'b', 'a post for the world with the article and the country');
    ok((await q1(`select count(*)::int n from chat_msgs where code = $1 and ref ->> 't' = 'blog'`, [a.code])).n === 1, 'and a message in the circle');

    // ---------- another country sees it ----------
    await toFeed(C); await chip(C, 'Мир').click();
    const pc = card(C, 'очень полезно'); await pc.waitFor();
    ok((await pc.locator('.ps-by').innerText()).includes('Нидерланды') && (await pc.locator('.up-tag').innerText()) === 'Мир', 'the country and «Мир»');
    ok((await pc.locator('.soc-shared.art').innerText()).includes(title), 'the card of the article');
    await until(async () => /url|gradient/.test(await pc.locator('.soc-shared.art > i').evaluate((e) => getComputedStyle(e).backgroundImage)), 'with its cover');
    await pc.locator('.soc-rx-all').click(); await C.locator('.rx8-grid button', { hasText: 'Джазак' }).click();
    await until(async () => (await pc.locator('.soc-rx .soc-word.on').innerText()).includes('Джазак'), 'my answer is marked');
    await pc.locator('.soc-like').click();
    await until(async () => (await q1(`select reacts r from user_posts where id = $1`, [p1.id])).r[`${c.uid}:h`] === '♥' && (await q1(`select reacts r from user_posts where id = $1`, [p1.id])).r[c.uid] === '❤', 'the heart and the word together');
    ok(await pc.locator('.soc-rx .soc-word.on').count() === 1 && await pc.locator('.soc-like.on').count() === 1, 'both are marked');
    await shot(C, 'ws-4-world');
    await pc.locator('.soc-rx-all').click(); await C.locator('.rx8-sheet').waitFor(); await shot(C, 'ws-5-all8');
    await C.locator('.rx8-grid button', { hasText: 'МашаАллах' }).click();
    await until(async () => (await pc.locator('.soc-rx .soc-word', { hasText: 'МашаАллах' }).getAttribute('aria-pressed')) === 'true', 'another word instead of the first');
    await pc.locator('.soc-shared.art').click(); await C.locator('.cb-read').waitFor(); ok(true, 'the article opens inside the app'); await C.goBack(); await wait(400);
    // the same article from another person is one card
    await pc.locator('.soc-share').click(); await C.locator('.soc-sheet').waitFor();
    ok((await C.locator('.soc-prev').innerText()).includes(title) || (await C.locator('.soc-prev').innerText()).includes('очень полезно'), 'it can be shared further');
    await C.goBack(); await wait(300);
    await D.query(`insert into user_posts(uid, body, aud, status, x, created) select $1, '', 'all', 'ok', x || '{"cc":"kz"}', now() - interval '1 minute' from user_posts where id = $2`, [c.uid, p1.id]);
    await toFeed(B); await chip(B, 'Мир').click();
    await until(async () => await B.locator('.cf-feed .soc-shared.art').count() === 1, 'the same article from two people is one card');
    ok((await B.locator('.soc-also').first().innerText()).includes('ещё 1'), '«поделились ещё»');
    await card(B, 'очень полезно').scrollIntoViewIfNeeded(); await wait(1500); // seen = half of it in sight for a second

    // ---------- my own article ----------
    await C.locator('.up-bar-t').click(); await C.locator('.up-new').waitFor();
    ok((await C.locator('.up-go').innerText()) === 'Рассказать миру' && await C.locator('.up-go').isDisabled(), 'a new post: the world first');
    await shot(C, 'ws-6-new');
    await C.locator('.up-kind [role=tab]', { hasText: 'Статья' }).click();
    await C.locator('#up-file').setInputFiles(OUT + 'ws-1-feed.png'); await C.locator('.up-cover img').waitFor();
    await C.locator('.up-title').fill('Как мы всей семьёй выучили суру аль-Мульк за месяц');
    const text = 'Мы начали с трёх аятов в день после Фаджра. Дети повторяли по дороге в школу, а вечером мы читали вместе.\n\n' + 'Самым трудным был девятый день, когда все устали. Тогда мы решили просто слушать. '.repeat(28) + '\n\nКонец истории.';
    await C.locator('.up-ta').fill(text);
    ok((await C.locator('.up-count').innerText()).replace(/\s/g, ' ').endsWith('/ 10 000'), 'up to 10 000 letters');
    await shot(C, 'ws-7-article');
    await C.goBack(); await wait(400); await C.locator('.up-bar-t').click(); await C.locator('.up-kind [role=tab]', { hasText: 'Статья' }).click();
    ok((await C.locator('.up-ta').inputValue()).endsWith('Конец истории.'), 'a closed article is not lost');
    await C.locator('#up-file').setInputFiles(OUT + 'ws-1-feed.png'); await C.locator('.up-cover img').waitFor();
    await C.locator('.up-go').click();
    await until(async () => (await C.locator('.up-sent').innerText()).includes('видит весь мир'), 'the article is told to the world', 20000);
    const p2 = await q1(`select id, x ->> 'cc' cc, length(body) len from user_posts where x ? 'art' order by id desc limit 1`);
    ok(p2.cc?.toLowerCase() === 'kz' && p2.len > 2000, 'whole, with the country');
    await B.reload(); await wait(1500); await toFeed(B); await chip(B, 'Мир').click();
    const ac = card(B, 'аль-Мульк'); await ac.waitFor(); await ac.scrollIntoViewIfNeeded();
    ok((await ac.locator('.up-tag').innerText()) === 'Статья' && /читать 2 мин/.test(await ac.innerText()), '«Статья», «читать 2 мин»');
    await until(async () => await ac.locator('.soc-cov img').count() === 1, 'its cover'); await shot(B, 'ws-8-world-article');
    ok(!(await ac.innerText()).includes('Конец истории'), 'only the beginning in the feed');
    await ac.locator('.soc-art').click(); await B.locator('.soc-view .soc-art.open').waitFor();
    ok((await B.locator('.soc-view').innerText()).includes('Конец истории') && await B.locator('.soc-view .soc-cov img').count() === 1, 'the whole article with its cover');
    await shot(B, 'ws-9-read-night'); await B.goBack(); await wait(400);

    // ---------- the author sees who answered and how many saw it ----------
    await until(async () => (await q1(`select count(*)::int n from user_post_seen where post_id = $1`, [p1.id])).n === 2, 'who saw a post is counted', 15000);
    await ac.locator('.soc-rx .soc-word').first().click(); await wait(500);
    await C.reload(); await wait(1500); await toFeed(C); await chip(C, 'Мир').click();
    const mine = C.locator(`.cf-feed .up-card[data-up="${p2.id}"]`); await mine.waitFor();
    await until(async () => /увидел[иа]? 1 человек, 1 ответил/.test(await mine.locator('.soc-seen').innerText()), '«Твой пост увидели…, ответили…»');
    await mine.locator('.soc-who').click(); await C.locator('.soc-ans').waitFor();
    await until(async () => (await C.locator('.soc-ans > div').innerText()).includes('Рустам'), '«Кто ответил»'); await shot(C, 'ws-10-who');
    await C.locator('.rx8-dim').click({ position: { x: 20, y: 20 } });
    // edit of an article: the whole text, not the beginning from the feed
    await mine.locator('.ps-more').click(); await mine.locator('.ps-menu button', { hasText: 'Изменить статью' }).click();
    await until(async () => (await mine.locator('.ps-edit textarea').inputValue()).endsWith('Конец истории.'), 'the editor has the whole article');
    await mine.locator('.ps-edit .up-title').fill('Сура аль-Мульк за месяц'); await mine.locator('.ps-edit .pri-btn').click();
    await until(async () => { const r = await q1(`select x ->> 't' title, status, length(body) len from user_posts where id = $1`, [p2.id]).catch(() => null); return r && r.title === 'Сура аль-Мульк за месяц' && r.status === 'ok' && r.len === p2.len; }, 'saved whole and checked again', 12000);

    // ---------- the order: lively higher, «Новое» by time ----------
    await D.query(`update user_posts set created = now() - interval '9 hours' where id in ($1, $2)`, [p1.id, p2.id]);
    const ids = [];
    const [m1, m2] = [(await q1(`select public.lm_register('Юсуф') r`)).r, (await q1(`select public.lm_register('Амина') r`)).r]; // others: two posts of one author never stand in a row
    for (const [u, b, h] of [[m1.uid, 'Обычный пост утром', 7], [m2.uid, 'Живой пост о мечети', 8]]) ids.push((await q1(`insert into user_posts(uid, body, aud, status, created) values ($1, $2, 'all', 'ok', now() - $3 * interval '1 hour') returning id`, [u, b, h])).id);
    for (let i = 0; i < 6; i++) { const u = (await q1(`select public.lm_register($1) r`, ['Гость ' + i])).r; await D.query(`update user_posts set reacts = reacts || jsonb_build_object($1::text, '✨') where id = $2`, [u.uid, ids[1]]);  }
    await B.reload(); await wait(1500); await toFeed(B); await chip(B, 'Мир').click(); await B.locator('.cf-sort').waitFor(); await card(B, 'Живой пост').waitFor(); await wait(800);
    let o = await order(B); const at = (id) => o.indexOf(Number(id));
    ok(at(ids[1]) >= 0 && at(ids[1]) < at(ids[0]), 'the lively post stands higher than the newer one');
    await B.locator('.cf-sort button', { hasText: 'Новое' }).click(); await wait(1200); o = await order(B);
    ok(at(ids[0]) < at(ids[1]), '«Новое»: by time'); await shot(B, 'ws-11-sort-night');
    await B.locator('.cf-sort button', { hasText: 'Живые' }).click();

    // ---------- another language ----------
    await D.query(`insert into user_posts(uid, body, aud, status, x, created) values ($1, 'Today our mosque read the khutbah for the deaf in sign language for the first time.', 'all', 'ok', '{"cc":"my"}', now())`, [a.uid]);
    await B.reload(); await wait(1500); await toFeed(B); await chip(B, 'Мир').click();
    const en = card(B, 'хутбу для глухих'); await en.waitFor({ timeout: 12000 });
    ok((await en.locator('.soc-tr').innerText()).includes('Переведено с английского') && (await en.innerText()).includes('Малайзия'), 'translated by itself, the country in my language');
    ok((await en.locator('.soc-rx .soc-word').first().innerText()).includes('СубханАллах'), 'the fitting answer stands first');
    await shot(B, 'ws-12-translated');
    await en.locator('.soc-tr button').click(); ok(await card(B, 'Today our mosque').count() === 1, '«оригинал»');

    // ---------- only for a circle ----------
    await B.locator('.up-bar-t').click(); await B.locator('.up-ta').fill('Братья, в пятницу после Иша собираемся у меня. Кто будет?');
    await B.locator('.aud-world').click();
    ok((await B.locator('.up-go').innerText()) === 'Отправить в круг «Братья»', 'the world taken off by one tap'); await shot(B, 'ws-13-circle');
    await B.locator('.up-go').click(); await until(async () => await B.locator('.up-new').count() === 0, 'sent to the circle');
    await chip(B, 'Круги').click(); const cp = card(B, 'после Иша'); await cp.waitFor();
    ok((await cp.locator('.ps-by').innerText()).includes('из круга') && await cp.locator('.up-tag').count() === 0, 'in «Круги», without «Мир»');
    await C.reload(); await wait(1500); await toFeed(C); await chip(C, 'Мир').click(); await wait(1500);
    ok(await card(C, 'после Иша').count() === 0, 'the world does not see it');
    // ---------- the owner: one way to write in «Всё», «Пост от Living Muslim» only in its own filter ----------
    ok(await B.locator('.ps-new').count() === 0, 'a member never sees the button of Living Muslim');
    const mail = 'owner-ws@test.lm', id = L.uidOf(mail);
    await D.query('insert into lm_admins(email) values ($1) on conflict do nothing', [mail]);
    await D.query(`insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, '{}') on conflict do nothing`, [id, mail]);
    const exp = Math.floor(Date.now() / 1000) + 3600, claims = Buffer.from(JSON.stringify({ sub: id, email: mail, role: 'authenticated', exp, user_metadata: {} })).toString('base64url');
    await A.evaluate((x) => localStorage.setItem('lm.auth', JSON.stringify(x)), { access_token: `h.${claims}.s`, refresh_token: 'r.' + mail, expires_at: exp * 1000, user: { id, email: mail } });
    await A.reload(); await wait(1500); await toFeed(A);
    await chip(A, 'Living Muslim').click(); await until(async () => await A.locator('.ps-new').count() === 1, 'the owner has the button under «Living Muslim»');
    ok((await A.locator('.ps-new').innerText()).includes('Пост от Living Muslim'), 'it says on whose behalf'); await shot(A, 'ws-16-owner-lm');
    for (const f of ['Всё', 'Мир', 'Круги']) { await chip(A, f).click(); await wait(1200); ok(await A.locator('.up-bar').count() === 1 && await A.locator('.ps-new').count() === 0, `«${f}»: only «Чем поделишься?»`); if (f === 'Всё') await shot(A, 'ws-17-owner-all'); }
    await chip(A, 'Living Muslim').click(); await A.locator('.ps-new').click(); await A.locator('.ps-sheet h3', { hasText: 'Пост от Living Muslim' }).waitFor();
    await A.locator('.ps-sheet textarea').fill('Ассаляму алейкум! Новый курс уже в приложении.'); await shot(A, 'ws-18-owner-sheet');
    await A.locator('.ps-sheet button', { hasText: 'Опубликовать' }).click();
    await until(async () => await A.locator('.ps-card', { hasText: 'Новый курс уже' }).count() === 1, 'a post of Living Muslim is out');

    // narrow phone and laptop
    const over = async (pg) => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await C.setViewportSize({ width: 320, height: 640 }); await wait(500); ok(await over(C) <= 0, 'nothing sticks out on a narrow phone'); await shot(C, 'ws-14-narrow');
    await C.setViewportSize({ width: 1280, height: 820 }); await wait(500); ok(await over(C) <= 0, 'nor on a laptop'); await shot(C, 'ws-15-desk');

    const errs = L.errors.filter((e) => !/lm_billing|billing|crypto|sadaqa|founder/i.test(e));
    ok(!errs.length, 'no page errors ' + errs.slice(0, 8).join('\n'));
    say(`\nALL ${n} OK`);
  } catch (e) {
    say('FAIL', e.message, (e.stack || '').split('\n').filter((x) => x.includes('e2e-world')).slice(0, 2).join(' '));
    for (const p of br.contexts().flatMap((c) => c.pages())) await p.screenshot({ path: OUT + `ws-fail-${p.label}.png` }).catch(() => {});
    say(L.errors.slice(0, 12));
    process.exitCode = 1;
  } finally { await br.close(); srv.close(); await L.db.end(); await D.end(); }
})();
