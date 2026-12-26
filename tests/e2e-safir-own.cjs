// «Пишу сам» and «Статистика» in «Штаб» → Сафир (26.12.2026), as Карина sees it on a phone: an own post with a photo, an own
// reel with a story, scheduling, the own post in the week, the statistics. The network is fake, the base is real.
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-safir-own.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/safir-own/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5234, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
const VID = '/tmp/own-test.webm'; // Chromium of the tests has no H.264
(async () => {
  if (!fs.existsSync(VID)) execFileSync(process.env.FFMPEG || require('ffmpeg-static'), ['-y', '-f', 'lavfi', '-i', 'testsrc2=size=540x960:rate=12', '-t', '6', '-c:v', 'libvpx', '-b:v', '600k', VID], { stdio: 'ignore' });
  await L.db.connect(); const q = L.q;
  await q('delete from lm_team'); await q('delete from safir_items'); await q('truncate users cascade'); await q(`delete from visits where utm like 's%'`);
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"safir":"do"}', now(), now() + interval '90 days')`, [K]);
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const an = { at: new Date().toISOString(), need: { ig: true, fb: true }, f: { [day(20)]: { tg: 5, ig: 12, fb: 3, th: 0, yt: 2 }, [day(0)]: { tg: 9, ig: 31, fb: 4, th: 3, yt: 2 } } };
  await q(`update safir_cfg set cfg = '{"hired":true,"budget":30,"tg_chat":"@living_muslim","apps":{"th":{"id":"1","secret":"s"},"yt":{"id":"1","secret":"s"}}}', st = $1,
    tok = '{"ig":{"token":"SECRETTOK","name":"livingmuslimapp"},"fb":{"token":"SECRETTOK","name":"Living Muslim","page":"1"},"th":{"token":"SECRETTOK","name":"livingmuslimapp","user":"9"},"yt":{"refresh":"SECRETTOK","name":"Living Muslim"}}'`, [JSON.stringify({ tg: { ok: true, title: 'Living Muslim', bot: 'b' }, an })]);
  // the history for the statistics
  const s = (v, l, c = 0) => ({ views: v, likes: l, comments: c, shares: 1 });
  const put = (n, kind, topic, own, pub, extra = {}) => q(`insert into safir_items(kind, plats, topic, status, at, link, src, script, media, pub, dur) values ($1, $2, $3, 'out', $4, '/quran', $5, $6, '{}', $7, 20) returning id`,
    [kind, `{${Object.keys(pub).filter((k) => k.length === 2).join()}}`, topic, new Date(Date.now() - n * 864e5).toISOString(), own ? 'own' : 'week', JSON.stringify({ text: topic, ...(own ? { own, link: '/quran' } : {}), ...extra }), JSON.stringify(pub)]);
  const U = 'https://t.me/living_muslim/1';
  const [a] = await put(2, 'reel', 'Утро с Кораном: мой способ', 'Карина', { tg: { id: 1, url: U, stats: s(210, 4) }, ig: { id: '1', stats: { likes: 40, comments: 5 } }, yt: { id: 'y', stats: s(2600, 31, 2) }, th: { id: 't', stats: s(400, 9, 1) }, igs: { id: 's', stats: { views: 84 } } }, { story: ['ig'] });
  await put(5, 'reel', 'Как я учу суры', 'Карина', { yt: { id: 'y', stats: s(1900, 20) }, tg: { id: 2, url: U, stats: s(150, 2) } });
  await put(9, 'reel', 'Семь минут до Фаджра', '', { yt: { id: 'y', stats: s(1500, 12) } });
  await put(4, 'tg', 'Дуа за родителей', '', { tg: { id: 3, url: U, stats: s(130, 6) }, fb: { id: '1_1', stats: { likes: 3, comments: 0, shares: 1 } } });
  await put(12, 'tg', 'Пост Ильгиза о пути', 'Ильгиз', { tg: { id: 4, url: U, stats: s(320, 12) }, th: { id: 't', stats: s(90, 2) } });
  await put(20, 'tg', 'Что такое садака', '', { tg: { id: 5, url: U, stats: s(80, 1) } });
  await put(40, 'tg', 'Прошлый месяц', '', { tg: { id: 6, url: U, stats: s(2000, 10) } });
  for (let i = 0; i < 3; i++) await q(`insert into visits(day, vid, page, utm, ref) values (current_date, $1, 'app', $2, $3)`, [`v${i}`, `s${a.id}`, i ? 't.me' : 'youtube.com']).catch((e) => console.log('visits', e.message));
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  let pg;
  try {
    pg = await L.phone(br, 'karina');
    const id = L.uidOf(K); const now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, K]);
    const tok = `h.${b64({ sub: id, email: K, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, K]);
    const pic = await require('sharp')({ create: { width: 900, height: 1100, channels: 3, background: '#2f6f57' } }).jpeg().toBuffer();
    const FILES = 'https://x.public.blob.vercel-storage.com';
    await pg.context().route(/x\.public\.blob/, (rt) => (/\.mp4/.test(rt.request().url()) ? rt.fulfill({ contentType: 'video/webm', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(VID) }) : rt.fulfill({ contentType: 'image/jpeg', body: pic })));
    let ups = 0;
    await pg.context().route(/vercel\.com\/api\/blob|blob\.vercel-storage\.com\/\?/, (rt) => { if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }); ups++; return rt.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ url: `${FILES}/safir/own/v.mp4`, downloadUrl: '', pathname: 'safir/own/v.mp4', contentType: 'video/mp4', contentDisposition: '' }) }); });
    // the server: the real acts of api/_safir_own.js on the base of the test
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_store_secret';
    const { ownAct } = await import('../api/_safir_own.js');
    const ops = []; let np = 0;
    const row = (x) => ({ ...x, id: Number(x.id), at: x.at && new Date(x.at).toISOString() });
    await pg.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}'); let out = { ok: true };
      if (b.op === 'safir') {
        ops.push(b);
        if (b.act === 'pic_up') out = { u: `${FILES}/safir/pics/own-${++np}.jpg` };
        else if (b.act === 'own_help') out = { ok: true, text: 'Короткий вариант.', say: 'Сократил вдвое.' };
        else if (/^own_/.test(b.act)) out = await ownAct(b, { author: b.by, mondayOf: () => null, items: async () => (await q('select * from safir_items')).map(row), row: async () => null, edit: async (i, p) => q('update safir_items set topic = $2 where id = $1', [i, p.topic]),
          srv: async (z) => { const ids = []; for (const n of z.add || []) ids.push((await q(`insert into safir_items(kind, plats, topic, status, at, link, src, script, dur) values ($1,$2,$3,$4,$5,$6,'own',$7,$8) returning id`, [n.kind, n.plats, n.topic, n.status, n.at, n.link, JSON.stringify(n.script), n.dur]))[0].id);
            for (const u of z.upd || []) { const p = u.patch; await q(`update safir_items set status = coalesce($2, status), at = coalesce($3, at), plats = coalesce($4, plats), script = script || coalesce($5, '{}')::jsonb, media = media || coalesce($6, '{}')::jsonb, pub = pub || coalesce($7, '{}')::jsonb where id = $1`, [u.id, p.status || null, p.at || null, p.plats || null, p.script ? JSON.stringify(p.script) : null, p.media ? JSON.stringify(p.media) : null, p.pub ? JSON.stringify(p.pub) : null]); } return { ids }; } }).catch((e) => { console.log('ownAct', e); return { error: 'x' }; });
      }
      return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
    });
    let state = ''; pg.on('response', async (r) => { if (/lm_safir_/.test(r.url())) state += await r.text().catch(() => ''); });
    pg.setDefaultTimeout(8000);
    const open = async (t) => { await pg.goto(`${BASE}/hq`); await pg.locator('.hqx-tabs button', { hasText: 'Соцсети' }).click(); await pg.locator('.sf-room').waitFor(); await wait(700); await pg.locator('.sf-room > .hk-tabs button', { hasText: t }).click(); await wait(500); };
    const wide = async (n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the phone (${o})`); };
    const shot = async (n, full) => { await pg.screenshot({ path: `${OUT}${n}.png`, fullPage: Boolean(full) }); };
    const own = pg.locator('.own').first();
    const btn = (t) => own.locator('button', { hasText: t }).first();

    // ----- an own post -----
    await open('Публикации');
    await pg.locator('.sf-room button', { hasText: 'Неделя' }).click(); await wait(300); await pg.locator('.sfp-add').last().click(); await wait(400);
    // first of all: where to
    ok(/Куда публикуем/.test(await pg.locator('.sf-addsheet').innerText()) && !(await pg.locator('.sf-addsheet textarea').count()) && await btn('Выбери сеть').isDisabled(), 'the first question: where to; nothing is chosen for him'); await wide('Куда'); await shot('0-where', true);
    await btn('Threads').click(); await btn('Telegram').click(); ok((await own.locator('.own-list [aria-pressed=true]').count()) === 2 && await own.locator('.own-all').getAttribute('aria-pressed') === 'false', 'any two');
    await btn('Дальше').click(); await wait(300);
    ok(/2 сети/.test(await own.locator('.own-bar').innerText()) && !/Карусель/.test(await pg.locator('.snp-left').innerText()), 'with Сафир: the two networks, no carousel without Instagram'); await wide('С Сафиром'); await shot('0-safir', true);
    await pg.locator('.snp-left button', { hasText: '19:00' }).click(); await pg.locator('.snp-left textarea').first().fill('Утро с Кораном'); await pg.locator('button', { hasText: 'Быстро по моей идее' }).click(); await wait(500);
    ok(ops.some((b) => b.act === 'add' && b.plats.join() === 'tg,th'), 'Сафир gets exactly these networks');
    await open('Публикации'); await pg.locator('.sf-room button', { hasText: 'Неделя' }).click(); await wait(300); await pg.locator('.sfp-add').first().click(); await wait(300);
    await btn('Везде').click(); ok((await own.locator('.own-list [aria-pressed=true]').count()) === 5, '«Везде»: all five'); await btn('Дальше').click(); await wait(300);
    await pg.locator('.own-seg button', { hasText: 'Пишу сам' }).click(); await wait(300);
    ok(await btn('Дальше: посмотреть').isDisabled(), 'an empty post does not go further');
    await own.locator('textarea').fill('Друзья, сегодня я начал утро с одной страницы Корана.\n\nПопробуйте и вы: 10 минут после Фаджра, без телефона.');
    ok(/Instagram: нужно фото/.test(await own.innerText()) && /YouTube: только видео/.test(await own.innerText()), 'YouTube asks for a video, Instagram for a photo');
    await own.locator('.own-pics input').setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: pic }, { name: 'b.jpg', mimeType: 'image/jpeg', buffer: pic }]); await wait(900);
    ok((await own.locator('.own-pics .ok').count()) === 2 && /4 сети/.test(await own.locator('.own-bar').innerText()), 'two photos are up, Instagram is on');
    await own.locator('.own-link:not(.own-bar)').click(); await btn('Коран').click(); await wait(200);
    ok(/Threads \d+ из 500/.test(await own.locator('.own-cnt').innerText()), 'the counter of Threads'); await wide('Пишу сам'); await shot('1-write', true);
    await btn('Дальше: посмотреть').click(); await wait(500);
    ok(/Друзья/.test(await own.innerText()) && /Всё по стандартам Telegram/.test(await own.innerText()), 'the look in Telegram'); await wide('Как выйдет'); await shot('2-look', true);
    for (const t of ['Instagram', 'Facebook', 'Threads']) { await own.locator('.own-tabs button', { hasText: t }).click(); await wait(200); ok(new RegExp(`Всё по стандартам ${t}`).test(await own.innerText()) && /10 минут/.test(await own.innerText()), `the look in ${t}`); }
    await shot('2-look-threads', true);
    await btn('Короче').click(); await wait(400); ok(/Сократил вдвое/.test(await own.innerText()), 'the help shows a variant and changes nothing'); await own.locator('.own-hint button', { hasText: 'Взять' }).click(); await wait(200);
    await btn('Тема').click(); await own.locator('.own-in').fill('Коран');
    await btn('Дальше: когда').click(); await wait(400); await own.locator('.own-kinds button').nth(1).click(); await btn('19:00').click(); await wide('Когда'); await shot('3-when', true);
    await btn('Запланировать').click(); await wait(1200);
    let x = (await q(`select * from safir_items where topic like 'Друзья%'`))[0];
    ok(x?.status === 'sched' && x.script.own === 'Карина' && x.script.net.th.text === 'Короткий вариант.' && x.script.net.th.tag === 'Коран' && /10 минут/.test(x.script.text) && x.script.album.length === 2 && x.plats.length === 4 && x.script.link === '/quran', 'kept: the author, the text, a version only for Threads');
    ok(x && new Date(x.at).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }) === '19:00', 'at 19:00 in Amsterdam');
    await pg.locator('text=Друзья, сегодня').first().click().catch(() => {}); await pg.locator('.own-view').waitFor(); await wait(300);
    ok(/✎ Карина/.test(await pg.locator('.own-view').innerText()), 'in the week it is signed «✎ Карина»'); await wide('Свой пост в неделе'); await shot('4-in-week', true);
    await pg.locator('.own-view button', { hasText: 'Править' }).click(); await wait(300); ok(/10 минут/.test(await own.locator('textarea').inputValue()), 'it opens for a change');
    await own.locator('textarea').fill('Друзья, новый текст'); await btn('Сохранить').click(); await wait(900);
    x = (await q(`select * from safir_items where id = $1`, [x.id]))[0]; ok(x.topic === 'Друзья, новый текст' && x.status === 'script', `«Сохранить» keeps a draft (${x.status}, ${x.topic})`);

    // ----- an own reel with a story -----
    await open('Публикации'); await pg.locator('.sf-room button', { hasText: 'Неделя' }).click(); await wait(300); await pg.locator('.sfp-add').first().click(); await wait(300); await btn('Везде').click(); await btn('Дальше').click(); await wait(300);
    ok(await pg.locator('.own-seg button', { hasText: 'Пишу сам' }).getAttribute('aria-pressed') === 'true', 'the last choice is remembered');
    await btn('Свой рилс').click(); await shot('5-reel-empty', true);
    await own.locator('.own-drop input').setInputFiles({ name: 'my.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync(VID) }); await own.locator('.own-st.ok').waitFor(); await wait(900);
    ok(ups > 0 && /Вертикальное 9:16, 6 с/.test(await own.innerText()) && /Подходит всем сетям/.test(await own.innerText()), 'the video went up and was measured');
    ok(ops.some((b) => b.act === 'pic_up' && /^data:image\/jpeg/.test(b.data)), 'the cover is a frame of the video');
    await btn('Обложка').click(); await wait(300); await own.locator('.own-cover input').fill('3'); await own.locator('.own-cover button').click(); await wait(700);
    await own.locator('textarea').fill('Мой первый рилс'); ok((await own.locator('.own-sw').getAttribute('aria-checked')) === 'true', 'the story is on by itself'); await wide('Свой рилс'); await shot('5-reel', true);
    await btn('Дальше: посмотреть').click(); await wait(500); await own.locator('.own-tabs button', { hasText: 'YouTube' }).click(); await wait(300); await wide('Рилс, как выйдет'); await shot('6-reel-look', true);
    await btn('Дальше: когда').click(); await wait(300); await btn('Сейчас').click(); await shot('7-now', true); await btn('Опубликовать').click(); await wait(1200);
    x = (await q(`select * from safir_items where topic = 'Мой первый рилс'`))[0];
    ok(x?.status === 'sched' && x.kind === 'reel' && x.plats.length === 5 && x.script.story.join() === 'ig,fb' && x.media.len === 6 && /own-/.test(x.media.cover), 'the reel is on its way with two stories');
    await pg.locator('.sf-room button', { hasText: 'Список' }).click(); await wait(300); await pg.locator('.sf-room button', { hasText: /^Все/ }).first().click(); await wait(300); ok((await pg.locator('.sfp-ch.st', { hasNotText: '✓' }).count()) > 0, 'the chip «+ сторис» in the week'); await shot('8-week', true);

    // ----- the statistics -----
    await open('Статистика'); await wait(600);
    const st = await pg.locator('.sfs').innerText();
    ok(/7\s?380/.test(st) && /просмотров/.test(st), `the views together: ${st.match(/[\d\s]+(?=\n?просмотров)/)?.[0]?.trim()}`);
    ok(/\+27/.test(st) && /Просмотры Instagram и Facebook пока закрыты/.test(st), 'the new followers; what Meta keeps closed is said'); await wide('Статистика'); await shot('9-stats', true);
    await pg.locator('.sfs-t button', { hasText: 'Telegram' }).click(); await wait(200); ok(/поста|постов/.test(await pg.locator('.sfs-net').innerText()), 'a network opens'); await wide('Статистика: сеть'); await shot('9-stats-net', true);
    await pg.locator('.sfs .own-seg button', { hasText: 'Посты' }).click(); await wait(300);
    const cards = await pg.locator('.sfs-p').allInnerTexts(); ok(/Утро с Кораном/.test(cards[0]) && /3 на сайт/.test(cards[0]) && /✎ Карина/.test(cards[0]), 'the best post is first, with the visits'); 
    ok(/рилсы собирают/.test(await pg.locator('.sfs').innerText()), 'the hint'); await wide('Посты'); await shot('10-posts', true);
    await pg.locator('.sfs button', { hasText: '✎ Ильгиз' }).click(); await wait(200); ok((await pg.locator('.sfs-p').count()) === 1, 'only the posts of Ильгиз');
    await pg.locator('.sfs button', { hasText: 'Все' }).click(); await pg.locator('.sfs button', { hasText: 'Сторис' }).click(); await wait(200); ok(/84 просмотра/.test(await pg.locator('.sfs-p').first().innerText()), 'the stories');
    await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await pg.locator('.sfs .own-seg button', { hasText: 'Сводка' }).click(); await wait(300); await shot('11-dark', true);
    ok(!/SECRETTOK/.test(state), 'the page never gets a token');
    ok(!L.errors.length, `no errors ${L.errors.slice(0, 3).join(' ; ')}`);
  } catch (e) { await pg?.screenshot({ path: '/tmp/fail.png' }).catch(() => {}); fails++; console.log('  ✗', e.message.split('\n').slice(0, 5).join(' | ')); } finally { await br.close(); srv.close(); await L.db.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
