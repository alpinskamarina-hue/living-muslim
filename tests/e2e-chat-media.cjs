// «Медиа, ссылки и файлы» of a personal chat (27.12.2026): the list on the server, the page, search, the photo, «Показать в чате», the profile.
// Needs a UTF-8 locale (LC_ALL=C.UTF-8), or the browser forgets the names of saved files.
// Run: local Postgres lmtest as for tests/e2e-chat-forward.cjs plus chat-media.sql; npm run build; LM_DIST=dist node tests/e2e-chat-media.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const BASE = 'http://localhost:5201';
const OUT = process.env.LM_SHOTS || __dirname + '/shots/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Ильгиз', 2: 'Ибрагим', 3: 'Юсуф', 4: 'Чужой' };
const A = 'dmmed001', C = 'circle01';
const media = async (n, kind = 'media', before = 0, q = '', code = A) => (await Q('select lm_chat_media($1, $2, $3, $4, $5, $6) r', [uid(n), `t${n}`, code, kind, before, q]))[0].r;

(async () => {
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const n of [1, 2, 3, 4]) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#2f7f7a', now() - interval '9 days')`, [uid(n), NAMES[n], String(n)]);
  await Q(`insert into circles(code, owner) values ($1, $3), ($2, $3)`, [A, C, uid(1)]);
  await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:Братья · Фаджр')`, [A, uid(1), uid(2)]);
  for (const [c, n, t] of [[A, 1, NAMES[2]], [A, 2, NAMES[1]], [C, 1, 'Братья · Фаджр'], [C, 2, 'Братья · Фаджр']]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'brothers')`, [c, uid(n), t]);
  for (const n of [1, 2]) await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [A, uid(n), { name: NAMES[n], day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);

  const br = await L.chromium.launch();
  // real pictures: 900×600 with a number on them, and the 48-pixel preview the app makes
  const dr = await br.newPage();
  const pics = await dr.evaluate(() => [...Array(8)].map((_, i) => { const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, `hsl(${i * 45} 45% 62%)`); gr.addColorStop(1, `hsl(${i * 45 + 60} 50% 30%)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `700 ${h / 2}px sans-serif`; g.fillText(String(i + 1), w / 2.4, h / 1.5); return c.toDataURL('image/jpeg', 0.7); }; return [mk(900, 600), mk(48, 32)]; }));
  await dr.close();
  const add = async (n, kind, body, days, file, data, ref) => {
    const id = Number((await Q(`insert into chat_msgs(code, uid, kind, body, ref, file, created) values ($1, $2, $3, $4, $5, $6, now() - $7 * interval '1 day') returning id`, [A, uid(n), kind, body, ref ?? null, file ?? null, days]))[0].id);
    if (data) await Q(`insert into chat_files(id, mime, data) values ($1, $2, $3)`, [id, file.mime, data]);
    return id;
  };
  const photo = (n, i, days, body = '', gone) => { const d = Buffer.from(pics[i][0].split(',')[1], 'base64'); return add(n, 'photo', body, days, { name: `p${i}.jpg`, size: d.length, mime: 'image/jpeg', thumb: pics[i][1], w: 900, h: 600 }, gone ? null : d); };
  const doc = (n, name, days, gone) => add(n, 'file', '', days, { name, size: 1200000, mime: 'application/octet-stream' }, gone ? null : Buffer.from('hello file'));
  await add(1, 'text', 'Ассаляму алейкум', 101); await add(2, 'text', 'Ва алейкум ассалям', 101);
  const old = await photo(2, 7, 100, 'старое фото', true);
  await doc(2, 'Старый договор.pdf', 99, true);
  const firstLink = await add(2, 'text', 'Расписание намазов: https://drive.google.com/file/d/abc?x=1.', 95);
  for (let i = 0; i < 300; i++) await add(i % 2 + 1, 'text', `сообщение ${i}`, 90 - i * 0.2);
  await photo(2, 0, 28); const p1 = await photo(1, 1, 20, 'смотри living-muslim.app/quran, там аят'); await photo(2, 2, 12);
  const film = await add(2, 'file', '', 9, { name: 'video.mp4', size: 30, mime: 'video/mp4', thumb: pics[3][1], w: 900, h: 600 }, Buffer.from('not a real film'));
  await doc(1, 'Программа УМРА 2027.pdf', 8); await doc(2, 'расходы умра.xlsx', 7); await doc(1, 'скидка 100%_a.docx', 6);
  await add(1, 'text', 'Два сразу: www.youtube.com/watch?v=1 и (https://t.me/living)', 5);
  await add(2, 'text', 'пиши на ibrahim@mail.ru, стоит 3.50, см. файл.doc и т.д.', 5);
  await add(2, 'text', 'Статья про закят', 4, null, null, { t: 'blog', u: '/blog/zakyat/', h: 'Статья про закят' });
  await add(2, 'event', 'https://event.com', 4);
  const del = await photo(2, 4, 3); await Q('update chat_msgs set deleted = true where id = $1', [del]);
  await photo(1, 5, 0.02, 'сегодняшнее'); await photo(2, 6, 0.01);
  await add(1, 'text', 'ИншаАллах', 0.005);

  // ---------- the server ----------
  ok((await Q('select lm_chat_media(null, null, null) r'))[0].r === null, 'the probe answers null');
  ok(await media(4) === null && await media(3) === null, 'a stranger gets nothing');
  ok((await Q('select lm_chat_media($1, $2, $3) r', [uid(1), 'wrong', A]))[0].r === null, 'a wrong token gets nothing');
  let r = await media(1);
  ok(r.n.media === 7 && r.n.files === 4 && r.n.links === 5, `counts: ${JSON.stringify(r.n)}`);
  ok(r.rows.length === 7 && r.rows.every((m, i) => !i || m.id < r.rows[i - 1].id) && !r.rows.some((m) => m.id === del), 'the newest first, without the deleted one');
  ok(r.rows.some((m) => m.id === film) && r.rows.find((m) => m.id === old).file.ok === false, 'a video is media; an expired photo stays with its preview');
  r = await media(1, 'links');
  ok(r.rows.length === 4 && r.rows.at(-1).id === firstLink, 'links: in words, under a photo, a blog card; not an e-mail, a price or an event');
  ok((await media(1, 'files', 0, 'умра')).found === 2, 'search ignores capital letters');
  ok((await media(1, 'files', 0, '%')).found === 1 && (await media(1, 'files', 0, '_')).found === 1 && (await media(1, 'files', 0, '\\')).found === 0, '% and _ are letters, not patterns');
  ok((await media(1, 'links', 0, 'YOUTUBE')).found === 1 && (await media(1, 'links', 0, 'закят')).found === 1, 'links are found by site and by words');
  await Q('begin');
  await Q(`insert into chat_msgs(code, uid, kind, file) select $1, $2, 'photo', '{"mime":"image/jpeg"}' from generate_series(1, 130)`, [C, uid(1)]);
  const a = await media(1, 'media', 0, '', C), b = await media(1, 'media', a.rows.at(-1).id, '', C), c = await media(1, 'media', b.rows.at(-1).id, '', C);
  ok(a.rows.length === 60 && a.more && b.rows.length === 60 && b.more && c.rows.length === 10 && !c.more, 'pages of 60, nothing lost');
  await Q(`insert into blocks(uid, other) values ($1, $2)`, [uid(1), uid(2)]);
  ok((await media(1)).rows.every((m) => m.uid === uid(1)), 'nothing from a blocked person');
  await Q('rollback');
  await Q('begin'); await Q(`insert into chat_msgs(code, uid, body) select $1, $2, repeat('Ассаляму алейкум, встреча завтра. ', 12) || 'см. site' || g || '.com' from generate_series(1, 20000) g`, [C, uid(1)]);
  const t0 = Date.now(); const big = await media(1, 'links', 0, '', C); const ms = Date.now() - t0; await Q('rollback');
  ok(big.n.links === 20000 && ms < 2500, `20 000 long messages take ${ms} ms (the limit is 3000)`);

  // ---------- the app ----------
  const srv = L.server(5201);
  const open = async (label, url, ready = '.cc-in') => {
    const pg = await L.phone(br, label);
    await pg.context().addInitScript(([u, mine, code]) => {
      if (!localStorage.getItem('lm.cloud')) localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Ильгиз', circle: code, circles: mine }));
      localStorage.setItem('lm.dm', JSON.stringify([code])); localStorage.setItem('lm.gender', 'm');
    }, [uid(1), [{ code: A, title: NAMES[2], kind: 'friends' }, { code: C, title: 'Братья · Фаджр', kind: 'brothers' }], A]);
    pg.setDefaultTimeout(9000);
    await pg.goto(BASE + url); await pg.locator(ready).first().waitFor({ timeout: 15000 });
    // «Подтверди согласие» opens by itself after 3.5 s: put it off before the page covers it
    await pg.locator('.cs-sheet').waitFor({ timeout: 7000 }).then(() => pg.getByText(/^(Позже|Later)$/).click()).catch(() => {}); await wait(400);
    return pg;
  };
  const shot = async (pg, n) => { await wait(900); await pg.screenshot({ path: OUT + n + '.png' }); };
  const inView = (pg, id) => pg.evaluate((i) => { const e = document.querySelector(`.cc-list [data-mid="${i}"]`); if (!e) return false; const r = e.getBoundingClientRect(); return r.top > 40 && r.bottom < innerHeight; }, id);
  const L_ = process.env.LM_LOCALE === 'en-GB' ? { m: 'Media and files', l: 'Links', f: 'Files', s: 'Show in chat', fw: 'Forward' } : { m: 'Медиа и файлы', l: 'Ссылки', f: 'Файлы', s: 'Показать в чате', fw: 'Переслать' };
  const pg = await open('a', `/app/?chat=${A}`);
  const menu = async () => { await pg.locator('.dm-head .wa-hbtn').last().click(); await pg.locator('.dm-menu').getByText(L_.m).click(); await pg.locator('.cm-tile').first().waitFor(); };
  await pg.locator('.dm-head .wa-hbtn').last().click(); await shot(pg, 'cm-1-menu'); await pg.locator('.dm-head .wa-hbtn').last().click();
  await menu();
  ok(await pg.locator('.cm-tile').count() === 7, 'the grid shows all seven');
  await pg.waitForFunction(() => document.querySelectorAll('.cm-tile img').length === 5); ok(true, 'five photos are drawn sharp; the video and the expired one keep the preview');
  await shot(pg, 'cm-3-media');
  await pg.locator('.cm-tile').nth(0).click(); await pg.locator('.cmv-in img:not(.blur)').waitFor(); await shot(pg, 'cm-6-photo');
  await pg.keyboard.press('ArrowRight'); await pg.locator('.cmv-cap').getByText('сегодняшнее').waitFor(); ok(true, 'the next photo with its words');
  await pg.locator('.cmv-bar').getByText(L_.fw).click(); await pg.locator('.fwd-sheet').waitFor(); await shot(pg, 'cm-7-forward');
  await pg.goBack(); await pg.locator('.fwd-sheet').waitFor({ state: 'detached' }); ok(await pg.locator('.cmv').isVisible(), '«Back» closes only the forwarding');
  await pg.goBack(); await pg.locator('.cmv').waitFor({ state: 'detached' }); ok(await pg.locator('.cm-page').isVisible(), '«Back» returns to the list');
  await pg.locator('.cm-tile').last().click(); await shot(pg, 'cm-8-gone'); ok(await pg.locator('.cmv-bar button').count() === 1, 'an expired photo: only «Показать в чате»');
  await pg.locator('.cmv-bar').getByText(L_.s).click();
  await pg.locator('.cm-page').waitFor({ state: 'detached' }); await pg.locator(`.cc-list [data-mid="${old}"]`).waitFor(); await wait(700);
  ok(await inView(pg, old), 'goes to a message 300 messages back'); await shot(pg, 'cm-9-in-chat');
  ok(await pg.locator('.cc-list [data-mid]').count() > 300, 'the messages in between are there too');
  await menu(); await pg.locator('.cm-tabs').getByText(L_.l).click(); await pg.locator('.cm-row').first().waitFor();
  const links = await pg.locator('.cm-row a').evaluateAll((l) => l.map((x) => x.href));
  ok(links.length === 5 && links.includes('https://drive.google.com/file/d/abc?x=1') && links.includes('https://t.me/living') && links.includes('https://www.youtube.com/watch?v=1') && links.includes('https://living-muslim.app/quran') && links.some((x) => x.endsWith('/blog/zakyat/')), `as many links as the server counted, clean: ${links.join(' ')}`);
  ok(await pg.locator('.cm-row a:not([rel~="noopener"])').count() === 0, 'links open without access to the app');
  await shot(pg, 'cm-4-links');
  await pg.locator('.cm-tabs').getByText(L_.f).click(); await pg.locator('.cm-file').first().waitFor(); await shot(pg, 'cm-5-files');
  await pg.locator('.cm-find').fill('умра'); await pg.locator('.cm-row mark').first().waitFor(); await wait(300);
  ok(await pg.locator('.cm-row').count() === 2 && await pg.locator('.cm-row mark').count() === 2, 'search in files, the word is marked'); await shot(pg, 'cm-5-search');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.locator('.cm-file').first().click()]);
  ok(/умра/i.test(dl.suggestedFilename()), `a file is saved under its own name: ${dl.suggestedFilename()}`);
  await pg.locator('.cm-find').fill('ничего такого'); await pg.locator('.cm-none').waitFor(); await shot(pg, 'cm-5-none');
  await pg.goBack(); await pg.locator('.cm-page').waitFor({ state: 'detached' }); ok(await pg.locator('.cc-in').isVisible(), '«Back» returns to the chat');
  // from the profile
  await pg.locator('.dm-head .wa-who').click(); await pg.locator('.cm-strip .cm-tile').first().waitFor(); await shot(pg, 'cm-2-profile');
  ok(await pg.locator('.cm-strip .cm-tile').count() === 4, 'the profile shows the last four');
  await pg.locator('.cm-more').click(); await pg.locator('.cm-page').waitFor(); await pg.goBack(); await pg.locator('.cm-page').waitFor({ state: 'detached' });
  ok(await pg.locator('.pp-hd').isVisible(), '«Back» from the list returns to the profile');
  await pg.locator('.cm-more').click(); await pg.locator('.cm-page .cm-tile').nth(5).waitFor();
  await pg.locator('.cm-page .cm-tile').nth(4).click(); await pg.locator('.cmv-bar').getByText(L_.s).click();
  await pg.locator('.pp-hd').waitFor({ state: 'detached' }); await wait(700); ok(await inView(pg, p1), '«Показать в чате» from the profile closes it and goes to the photo');
  // the profile opened from a circle: another chat is on the screen
  await pg.evaluate(() => sessionStorage.clear());
  const pg2 = await open('b', `/app/?chat=${C}`, '.screen, .page, nav');
  await pg2.evaluate((u) => window.dispatchEvent(new CustomEvent('lm-person', { detail: { uid: u } })), uid(2)); await pg2.locator('.cm-more').click(); await pg2.locator('.cm-tabs').getByText(L_.l).click();
  await pg2.locator('.cm-row').last().locator('.cm-go').click(); await pg2.locator(`.cc-list [data-mid="${firstLink}"]`).waitFor(); await wait(900);
  ok(await inView(pg2, firstLink), 'from another circle: opens the personal chat at the message');
  // dark
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await menu(); await pg.locator('.cm-tabs').getByText(L_.f).click(); await pg.locator('.cm-file').first().waitFor(); await shot(pg, 'cm-dark-files');
  await pg.setViewportSize({ width: 1280, height: 800 }); await shot(pg, 'cm-wide');
  // without the SQL nothing is shown
  await Q('alter function lm_chat_media(uuid, text, text, text, bigint, text) rename to lm_chat_media_off');
  try {
    const pg3 = await open('c', `/app/?chat=${A}`); await pg3.locator('.dm-head .wa-hbtn').last().click(); await wait(500);
    ok(await pg3.locator('.dm-menu').isVisible() && !await pg3.locator('.dm-menu').getByText(L_.m).count(), 'until the SQL is run the menu is as before');
  } finally { await Q('alter function lm_chat_media_off(uuid, text, text, text, bigint, text) rename to lm_chat_media'); }
  const errs = L.errors.filter((e) => !/WebSocket|ERR_|Failed to fetch|lm_chat_media: function .* does not exist/.test(e)); ok(!errs.length, `no errors ${errs.slice(0, 3).join(' | ')}`);
  srv.close(); await br.close(); process.exit(0);
})().catch((e) => { console.error('✗', e.message, L.errors.filter((x) => !/WebSocket/.test(x)).slice(-5)); process.exit(1); });
