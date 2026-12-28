// Likes, comments, sharing into circles and attachments of posts (24.12.2026, supabase/post-social.sql, src/social.ts).
// Run: local Postgres lmtest with supabase/*.sql incl. world-share.sql, BLOG_PREVIEW=1 npm run build,
// then LM_DIST=$PWD/dist LM_VIDEO=<a short .webm> node tests/e2e-post-social.cjs.
const L = require('./e2e-lib.cjs');
const fs = require('fs'), path = require('path');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 5197, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; say('OK', m); };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(150); } ok(v, m); return v; };
const q1 = async (s, a) => (await D.query(s, a)).rows[0];
const shot = async (pg, nm) => { await pg.evaluate((d) => document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'), nm.includes('night')); await wait(350); await pg.screenshot({ path: OUT + nm + '.png' }); };
const nav = (pg, t) => pg.locator('nav.nav button', { hasText: t }).click();

/** A person with an identity on the phone (no email) and, if given, in a circle. */
async function person(pg, name, code, title) {
  const me = (await q1(`select public.lm_register($1) r`, [name])).r;
  if (code === 'new') { code = (await q1(`select public.lm_create_circle($1, $2) r`, [me.uid, me.token])).r; await D.query(`update circles set kind = 'brothers' where code = $1`, [code]).catch(() => {}); } else if (code) await D.query(`select public.lm_join($1, $2, $3)`, [me.uid, me.token, code]);
  await D.query(`update members set title = $1 where uid = $2`, [title, me.uid]).catch(() => {});
  await pg.goto(BASE + '/blog/');
  await pg.evaluate((x) => { localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.cloud', JSON.stringify(x)); }, { ...me, name, circle: code, circles: [{ code, title, kind: 'brothers' }] });
  await pg.goto(BASE + '/app/?tab=circle'); await wait(1800);
  const cs = pg.locator('.cs-sheet'); // consent before anything is kept on the server
  await cs.waitFor({ timeout: 6000 }).catch(() => {});
  if (await cs.count()) { for (const i of await cs.locator('input[type=checkbox]').all()) if (!(await i.isChecked())) await i.check(); await cs.locator('.pri-btn').click(); await wait(700); }
  await pg.goto(`${BASE}/app/?chat=${code}`);
  const jb = pg.locator('button', { hasText: 'Присоединиться' }).first(); // shares today's total: only then the chat is open
  await jb.waitFor({ timeout: 6000 }).catch(() => {});
  if (await jb.count()) { await jb.click(); await wait(1200); }
  return code;
}
async function toFeed(pg) {
  await nav(pg, 'Круг'); await wait(700);
  for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) { const b = pg.locator('.wa-back, button:text-is("Круги")'); if (await b.count()) await b.first().click(); await wait(900); }
  await pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await pg.locator('.up-bar').waitFor({ timeout: 8000 }); await wait(900);
}
/** What the site's server does: Мухтасиб answers at once, a link gets its card. */
async function api(pg) {
  // videos here go in parts through the database; the file storage has its own test (e2e-video-storage.cjs)
  await pg.route('**/rpc/lm_media_open', (rt) => rt.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"code":"PGRST202"}' }));
  await pg.route('**/api/ask', async (rt) => {
    const b = JSON.parse(rt.request().postData() || '{}');
    const send = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (b.op === 'link_card') return send({ t: 'Билеты в Джидду', s: 'Прямые рейсы в феврале', img: 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, 'so-1-feed.png')).toString('base64') });
    if (b.op === 'soc_auto') { await wait(500); await D.query(`update soc_comments set status = 'ok', mh_at = now() where id = $1`, [b.id]); return send({ r: `${b.id} ok` }); }
    if (b.op === 'upost_auto') { await D.query(`update user_posts set status = 'ok', mh_at = now() where id = $1`, [b.id]); return send({ r: `${b.id} ok` }); }
    return rt.fulfill({ status: 204 });
  });
}
const up = (pg, t) => pg.locator('.cf-feed .up-card', { hasText: t });

process.on('unhandledRejection', (e) => console.error('UNH', e));
(async () => {
  await L.db.connect(); await D.connect();
  await D.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const [A, B, C] = await Promise.all(['A', 'B', 'C'].map((x) => L.phone(br, x)));
    for (const p of [A, B, C]) { p.setDefaultTimeout(9000); await api(p); await p.context().grantPermissions(['microphone']).catch(() => {}); }
    const code = await person(A, 'Ильгиз', 'new', 'Братья');
    await Promise.all([person(B, 'Рустам', code, 'Братья'), person(C, 'Тимур', 'new', 'Семья')]);

    // ---------- an article into the circle ----------
    await toFeed(A);
    const art = A.locator('.cb-card').first(); await art.scrollIntoViewIfNeeded(); await wait(400);
    await shot(A, 'so-1-feed');
    const title = await art.locator('.cb-open > b').innerText();
    ok(await art.locator('.soc-row button').count() === 2, 'an article: comments, «Поделиться»');
    await art.locator('.soc-like').click();
    await until(async () => (await art.locator('.soc-like em').innerText()).trim() === '1', 'a like on an article');
    ok(await art.locator('.soc-rx .soc-word').count() === 1 && await art.locator('.soc-rx-all').isVisible(), 'the Islamic answers are in sight');
    await art.locator('.soc-share').click();
    await A.locator('.soc-sheet').waitFor();
    ok((await A.locator('.soc-prev').innerText()).includes(title), 'the sheet shows what is shared');
    ok(await A.locator('.aud-world').getAttribute('aria-checked') === 'true' && (await A.locator('.soc-go').innerText()) === 'Рассказать миру', 'the world is already chosen');
    await A.locator('.aud-world').click();
    ok(await A.locator('.soc-go').isDisabled(), 'nothing chosen');
    await A.locator('.soc-to').first().click();
    await A.locator('.soc-words').fill('Братья, прочитайте до поездки');
    ok((await A.locator('.soc-go').innerText()).includes('Отправить в круг «Братья»'), 'the button names the circle');
    ok(await A.locator('.soc-sheet .sh-btn').count() >= 3, 'other apps below');
    await until(async () => (await A.locator('.soc-to small').first().innerText()).includes('2 человека'), 'how many people are in the circle');
    await shot(A, 'so-2-share');
    await A.locator('.soc-go').click();
    await until(async () => (await A.locator('.soc-toast').innerText()).includes('Отправлено'), '«Отправлено»');
    ok(await A.locator('.soc-sheet').count() === 0, 'the sheet closes');
    const m = await q1(`select body, ref from chat_msgs where code = $1 and ref ->> 't' = 'blog'`, [code]);
    ok(m && m.body === 'Братья, прочитайте до поездки', 'the message is in the chat of the circle');

    // ---------- the card in the chat of B ----------
    await B.goto(`${BASE}/app/?chat=${code}`); await wait(2500);
    const cc = B.locator('.cc-card').first(); await cc.waitFor({ timeout: 9000 });
    ok((await cc.innerText()).includes('Читать статью'), 'a card with the article');
    await shot(B, 'so-3-chat');
    await cc.click(); await B.frameLocator('.cb-read iframe').locator('h1').waitFor();
    ok(true, 'it opens inside the app');
    await B.goBack(); await wait(400);
    ok(await B.locator('.cb-read').count() === 0 && await B.locator('.cc-card').count() === 1, '«Back» returns to the chat');

    // ---------- a post with everything ----------
    await A.locator('.up-bar-t').click(); await A.locator('.soc-tiles').waitFor();
    await A.locator('.aud-world').click();
    ok((await A.locator('.up-go').innerText()) === 'Отправить в круг «Братья»', 'the world taken off: my only circle is chosen');
    ok(await A.locator('.soc-tile').count() === 6, 'six kinds of attachments');
    await A.locator('.up-ta').fill('Собираемся на умру в феврале. Когда летим?');
    await A.locator('#up-file').setInputFiles([OUT + 'so-1-feed.png', OUT + 'so-2-share.png', OUT + 'so-3-chat.png']);
    await until(async () => await A.locator('.soc-thumbs img').count() === 3, 'three photos');
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n' + ' '.repeat(3000) + '\n%%EOF');
    await A.locator('#up-doc').setInputFiles({ name: 'Программа умры.pdf', mimeType: 'application/pdf', buffer: pdf });
    ok(await A.locator('.soc-new .soc-doc', { hasText: 'Программа умры.pdf' }).count() === 1, 'a document');
    await A.locator('#up-doc').setInputFiles({ name: 'x.exe', mimeType: 'application/octet-stream', buffer: pdf });
    ok((await A.locator('.soc-err').innerText()).includes('PDF и Word'), 'only PDF and Word');
    await A.locator('.soc-tile', { hasText: 'Голос' }).click(); await A.locator('.soc-rec').waitFor(); await wait(2300);
    await A.locator('.soc-rec .p').click();
    await until(async () => await A.locator('.soc-new .soc-voice').count() === 1, 'a voice message');
    await A.locator('.soc-tile', { hasText: 'Ссылка' }).click(); await A.locator('.soc-lf input').fill('example.com/umrah'); await A.locator('.soc-lf .pri-btn').click();
    await until(async () => await A.locator('.soc-new .soc-link img').count() === 1, 'a link with its picture');
    await A.locator('.soc-tile', { hasText: 'Опрос' }).click();
    await A.locator('.soc-pf input').nth(0).fill('5–14 февраля');
    ok(await A.locator('.up-go').isDisabled(), 'a poll needs two answers');
    await A.locator('.soc-pf input').nth(1).fill('19–28 февраля');
    if (process.env.LM_VIDEO) { await A.locator('#up-video').setInputFiles(process.env.LM_VIDEO); await until(async () => await A.locator('.soc-att video').count() === 1, 'a video', 90000); }
    // the database gives a request 3 s: nothing big may go in one piece; one part is lost on the way and goes again
    const bodies = []; let lost = 0;
    A.on('request', (r) => { if (/lm_upost_file_(up|add)$/.test(r.url())) bodies.push((r.postData() || '').length); });
    await A.route('**/rpc/lm_upost_file_add', (r) => (lost++ === 2 ? r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"message":"canceling statement due to statement timeout"}' }) : r.fallback()));
    await A.locator('.up-body').evaluate((e) => { e.scrollTop = 0; }); await shot(A, 'so-4-new');
    await A.locator('.up-body').evaluate((e) => { e.scrollTop = 99999; }); await shot(A, 'so-5-new-end-night');
    await A.locator('.up-go').click();
    await until(async () => await A.locator('.up-new').count() === 0, 'published', 60000);
    ok(Math.max(...bodies) < 600000, `the biggest piece sent: ${Math.max(...bodies)}`);
    const pid = (await q1(`select id from user_posts order by id desc limit 1`)).id;
    const kinds = (await D.query(`select kind from user_post_files where post_id = $1 order by n`, [pid])).rows.map((r) => r.kind).join();
    ok(kinds === (process.env.LM_VIDEO ? 'photo,photo,photo,video,voice,doc,link' : 'photo,photo,photo,voice,doc,link'), 'all files are in the post: ' + kinds);
    ok((await q1(`select count(*)::int n from user_post_files where post_id is null`)).n === 0, 'nothing is left over');
    if (process.env.LM_VIDEO) {
      const v = await q1(`select f.size, (f.meta ->> 'parts')::int parts, (select count(*)::int from user_post_parts p where p.file_id = f.id) n, (select sum(length(data))::int from user_post_parts p where p.file_id = f.id) len from user_post_files f where f.post_id = $1 and f.kind = 'video'`, [pid]);
      ok(v.size < 393216 ? v.parts === null : v.parts > 1 && v.n === v.parts && v.len === v.size && lost > v.parts, 'the video is whole: ' + JSON.stringify(v));
    }

    // ---------- B sees it, votes, listens, likes ----------
    await toFeed(B);
    const pb = up(B, 'Собираемся на умру'); await pb.waitFor(); await pb.scrollIntoViewIfNeeded();
    await until(async () => await pb.locator('.soc-ph img').count() === 3, 'three photos in the feed');
    await shot(B, 'so-6-post');
    await pb.locator('.soc-ph').first().click(); await B.locator('.soc-full').waitFor(); await wait(300);
    ok((await B.locator('.soc-full > span').innerText()).includes('1 / 3'), 'full screen');
    await B.goBack(); await wait(300); ok(await B.locator('.soc-full').count() === 0, '«Back» closes the photo');
    ok(await pb.locator('.soc-poll em').count() === 0, 'no percents before the answer');
    await pb.locator('.soc-poll button').first().click();
    await until(async () => (await pb.locator('.soc-poll button').first().innerText()).includes('100%'), 'the vote and the percents');
    await pb.locator('.soc-voice button').click();
    await until(async () => await pb.locator('.soc-voice i.on').count() > 0, 'the voice plays');
    if (process.env.LM_VIDEO) { await pb.locator('.soc-film').click(); await until(async () => await pb.locator('video').count() === 1, 'the video opens', 20000); await until(async () => await pb.locator('video').evaluate((v) => v.duration > 1 && v.readyState > 1), 'and plays', 15000); }
    const [dl] = await Promise.all([B.waitForEvent('download'), pb.locator('.soc-doc').click()]);
    ok(dl.suggestedFilename().normalize() === 'Программа умры.pdf'.normalize(), 'the document downloads with its name: ' + dl.suggestedFilename());
    await pb.scrollIntoViewIfNeeded();
    await pb.locator('.soc-like').click();
    await until(async () => (await pb.locator('.soc-like em').innerText()).trim() === '1', 'a like');
    await pb.locator('.soc-rx-all').click();
    ok(await B.locator('.rx8-grid button').count() === 8, '«Другие» opens all 8');
    await B.locator('.rx8-grid button', { hasText: 'Амин' }).click();
    await until(async () => (await q1(`select reacts::text r from user_posts where id = $1`, [pid])).r.includes('🤲'), '«Амин»');
    ok((await pb.locator('.soc-like em').innerText()).trim() === '1', 'the heart stays beside the word');
    await pb.scrollIntoViewIfNeeded(); await shot(B, 'so-7-post-night');

    // ---------- comments ----------
    await pb.locator('.soc-talk').click(); await B.locator('.soc-view').waitFor();
    await B.locator('.soc-in textarea').fill('Амин! Когда следующая встреча?'); await B.locator('.soc-in-r button').click();
    await until(async () => await B.locator('.soc-c', { hasText: 'следующая встреча' }).count() === 1, 'a comment');
    ok(await B.locator('.soc-wait').count() === 0, 'under a post for circles it is shown at once');
    await A.goto(`${BASE}/app/?post=u${pid}`); await A.locator('.soc-c', { hasText: 'следующая встреча' }).waitFor({ timeout: 12000 });
    ok(!A.url().includes('post='), 'a notification opens the post with comments');
    ok((await A.locator('.soc-view .soc-who').innerText()).includes('Рустам'), 'the author sees who liked');
    await A.locator('.soc-acts button', { hasText: 'Ответить' }).click();
    await A.locator('.soc-in textarea').fill('В пятницу после Иша'); await A.locator('.soc-in-r button').click();
    await until(async () => await A.locator('.soc-c.sub', { hasText: 'В пятницу' }).count() === 1, 'an answer under the comment');
    await A.locator('.soc-c:not(.sub) .soc-cl').click();
    await until(async () => (await q1(`select likes::text l from soc_comments where parent is null`)).l !== '{}', 'a like on a comment');
    await A.locator('.soc-c.sub').scrollIntoViewIfNeeded(); await wait(4500); await shot(A, 'so-8-comments'); await shot(A, 'so-9-comments-night');
    ok((await D.query(`select kind from soc_notes order by id`)).rows.map((r) => r.kind).join() === 'like,cm,re', 'notifications: a like, a comment, an answer');
    await A.locator('.soc-c:not(.sub) .soc-acts button', { hasText: 'Удалить' }).click();
    await until(async () => await A.locator('.soc-c.gone').count() === 1, 'the author removes a comment, the answer stays');
    await A.goBack(); await wait(500);
    ok(await A.locator('.soc-view').count() === 0, '«Back» closes the post');

    // ---------- a post for circles stays in its circle ----------
    await toFeed(A); await toFeed(C);
    ok(await up(C, 'Собираемся').count() === 0, 'an outsider does not see it');
    await B.goBack(); await wait(400);
    await pb.locator('.soc-share').click(); await B.locator('.soc-sheet').waitFor();
    ok(await B.locator('.soc-to').count() === 1 && await B.locator('.soc-sheet .sh-btn').count() === 0, 'only its circle, no other apps and no feed');
    await B.locator('.soc-to').click(); await B.locator('.soc-go').click();
    await until(async () => (await q1(`select ref from chat_msgs where ref ->> 't' = 'upost'`))?.ref.u === `u${pid}`, 'the post goes into the chat');
    await A.goto(`${BASE}/app/?chat=${code}`); await A.locator('.cc-upost').waitFor({ timeout: 12000 }); await wait(700); await shot(A, 'so-10-chat-night');
    await A.locator('.cc-upost').click(); await A.locator('.soc-view .up-card').waitFor(); ok(true, 'the card opens the post');
    await A.goBack(); await wait(400);
    await C.goto(`${BASE}/app/?post=u${pid}`);
    await until(async () => (await C.locator('.soc-view').innerText()).includes('закрыт для тебя'), 'a stranger with the link sees nothing');
    await C.goBack(); await wait(400);

    // ---------- for everyone: checked, then anywhere ----------
    await toFeed(B); await B.locator('.up-bar-t').click(); await B.locator('.up-ta').fill('Кто едет на джума в Альмере? Есть два места в машине.');
    ok((await B.locator('.up-go').innerText()) === 'Рассказать миру', 'a new post is for the world first'); await B.locator('.soc-cmo .uo-sw').click(); await B.locator('.soc-cmo .uo-sw').click();
    await B.locator('.up-go').click();
    await until(async () => (await B.locator('.up-sent').innerText()).includes('видит весь мир'), 'a post for everyone after the check');
    await C.reload(); await wait(1500); await toFeed(C);
    const pc = up(C, 'Альмере'); await pc.waitFor();
    await pc.locator('.soc-talk').click(); await C.locator('.soc-in textarea').fill('пиши t.me/xx_bot'); await C.locator('.soc-in-r button').click();
    await until(async () => (await C.locator('.soc-in .uo-msg').innerText()).includes('ссылки'), 'no links under a post for everyone');
    await C.locator('.soc-in textarea').fill('Возьмите меня'); await C.locator('.soc-in-r button').click();
    await until(async () => await C.locator('.soc-wait').count() === 1, 'a comment there waits for Мухтасиб');
    await until(async () => await C.locator('.soc-wait').count() === 0, 'and is shown after his check');
    await C.goBack(); await wait(400);
    ok((await pc.locator('.soc-talk span').innerText()).trim() === '1', 'the number of comments in the feed');
    await pc.locator('.soc-share').click(); await C.locator('.soc-words').fill('Братья, смотрите'); await C.locator('.soc-go').click();
    await until(async () => await C.locator('.cf-feed .soc-shared', { hasText: 'Альмере' }).count() === 1, 'told to the world: my post with the card');
    await C.locator('.cf-feed .soc-shared').click(); await until(async () => await C.locator('.soc-view .up-card', { hasText: 'Альмере' }).count() === 1, 'the card opens the original');
    await C.goBack(); await wait(400);

    // comments off
    await C.locator('.up-bar-t').click(); await C.locator('.up-ta').fill('Тихий пост'); await C.locator('.soc-cmo .uo-sw').click(); await C.locator('.up-go').click();
    const silent = up(C, 'Тихий пост'); await silent.waitFor();
    ok(await silent.locator('.soc-talk').count() === 0 && await silent.locator('.soc-like').count() === 1, 'comments can be turned off');

    // ---------- news ----------
    await D.query(`insert into circle_posts(code, body, by_k, vis, who, at, card) values (null, 'В Казани открыли мечеть' || chr(10) || 'Строили три года.', 'khabar', 'public', 'all', now(), '{"news":{"tag":"mosque","kind":"news","t":"В Казани открыли мечеть","src":[{"n":"Islamnews","u":"https://islamnews.ru"}]}}')`);
    await A.goto(BASE + '/app/'); await wait(1500); await toFeed(A);
    const nw = A.locator('.cf-feed .ps-card', { hasText: 'В Казани' }); await nw.waitFor();
    ok(await nw.locator('.soc-row button').count() === 2, 'a news item: comments, share');
    await nw.locator('.soc-share').click(); ok((await A.locator('.soc-prev').innerText()).includes('В Казани открыли мечеть'), 'news in the sheet'); await A.goBack();
    // laptop
    await A.setViewportSize({ width: 1280, height: 820 }); await wait(500); await nw.locator('.soc-talk').click(); await A.locator('.soc-view').waitFor(); await wait(500); await shot(A, 'so-11-desk');
    await A.locator('.soc-view .soc-share').click(); await wait(500); await shot(A, 'so-12-desk-share');

    const errs = L.errors.filter((e) => !/lm_billing|billing|crypto|sadaqa|founder/i.test(e));
    ok(!errs.length, 'no page errors ' + errs.slice(0, 8).join('\n'));
    say(`\nALL ${n} OK`);
  } catch (e) {
    say('FAIL', e.message, (e.stack || '').split('\n').filter((x) => x.includes('e2e-post-social')).slice(0, 2).join(' '));
    for (const p of br.contexts().flatMap((c) => c.pages())) await p.screenshot({ path: OUT + `so-fail-${p.label}.png` }).catch(() => {});
    say(L.errors.slice(0, 12));
    process.exitCode = 1;
  } finally { await br.close(); srv.close(); await L.db.end(); await D.end(); }
})();
