// «Круг» = «Лента» + «Чаты» and video stories (06.12). Run: local Postgres lmtest with supabase/*.sql incl. stories-video.sql,
// npm run build, then LM_DIST=$PWD/dist node tests/e2e-circle-feed.cjs. The fake camera of Chromium records the video.
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5193';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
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
}
process.on('unhandledRejection', (e) => console.error('UNH', e));
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5193);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await L.phone(br, 'A');
    await A.context().grantPermissions(['camera', 'microphone'], { origin: BASE });
    await signup(A, 'Ильгиз', 'ilgiz@test.dev');
    await nav(A, 'Круг');
    await A.locator('[role=tab]', { hasText: 'Создать свой' }).click(); await wait(800);
    await A.locator('button', { hasText: 'Братья' }).first().click();
    const t = A.locator('input[placeholder^="Например"]'); if (await t.count()) await t.fill('Ria');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(2500);
    const code = JSON.parse(await A.evaluate(() => localStorage.getItem('lm.cloud'))).circle;
    ok(!!code, 'A created a circle');

    const B = await L.phone(br, 'B');
    await B.context().grantPermissions(['camera', 'microphone'], { origin: BASE });
    await signup(B, 'Рустам', 'rustam@test.dev');
    await B.goto(`${BASE}/app/?c=${code}&n=${encodeURIComponent('Братья')}&k=brothers`); await wait(2500);
    await nav(B, 'Круг');
    const j = B.locator('button', { hasText: /Вступить|Присоединиться/ }); if (await j.count()) { await j.first().click(); await wait(2500); }

    // posts of the main circle: one from Марьям Катиба, one news of Хабар
    await L.db.query(`insert into circle_posts(code, body, by_k, vis, who, at, card) values
      (null, 'Халяль или нет?' || chr(10) || 'Навели сканер на 1 200 продуктов за неделю. Вот что чаще всего путают.', 'katiba', 'public', 'all', now() - interval '2 hours', null),
      (null, 'Газа: дожди затопили палатки' || chr(10) || 'Тысячи семей остались без укрытия после сильных дождей.', 'khabar', 'public', 'all', now() - interval '1 hour',
        '{"news":{"tag":"Газа","kind":"news","t":"Газа: дожди затопили палатки","mean":"Сделай дуа за братьев и сестёр.","src":[{"n":"Anadolu","u":"https://aa.com.tr"},{"n":"Al Jazeera","u":"https://aljazeera.com"}]}}')`);

    // ---------- A: «Лента» ----------
    await toList(A); await wait(1500);
    ok(await A.locator('.cf-seg [role=tab]').count() === 2, 'two tabs: Лента and Чаты');
    ok((await A.locator('.cf-seg [aria-selected=true]').innerText()).includes('Лента'), 'opens on «Лента»');
    ok(await A.locator('.cf-feed .st-strip').count() === 1, 'stories strip in the feed');
    ok(await A.locator('.cf-seek').count() === 0 && await A.locator('.cf-only .cf-seekf').count() === 1, '«Кто что ищет» is the «Ищут» filter, no line on top');
    await A.locator('.ps-card').first().waitFor({ timeout: 8000 });
    ok(await A.locator('.ps-card').count() === 2, 'news of Хабар and the post of Living Muslim in one feed');
    ok((await A.locator('.ps-card').first().innerText()).includes('Хабар'), 'newest first (the news)');
    ok(await A.locator('.lm-main').count() === 0, 'no big pinned rows');
    await shot(A, 'cf-1-feed-day');
    await A.locator('.cf-only button', { hasText: 'Новости' }).click(); await wait(500);
    ok(await A.locator('.ps-card').count() === 1, 'filter «Новости»');
    await A.locator('.cf-only button', { hasText: 'Всё' }).click(); await wait(300);

    // ---------- A: «Чаты» ----------
    await A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }).click(); await wait(1200);
    ok(await A.locator('.wa-rows .wa-row', { hasText: 'Братья' }).count() === 1, 'my circle in «Чаты»');
    ok(await A.locator('.cf-filt button', { hasText: 'Личные' }).count() === 1, 'filter «Личные»');
    await A.locator('.wa-fab').click(); await wait(400);
    ok(await A.locator('.cf-menu button').count() === 3, '«＋» menu: new circle, find a circle, write');
    await shot(A, 'cf-2-chats-menu');
    await A.locator('.cf-menu button', { hasText: 'Найти круг' }).click(); await wait(1500);
    ok(await A.locator('.cf-find .wa-ibar', { hasText: 'Найти круг' }).count() === 1, '«Найти круг» opens');
    await A.goBack(); await wait(1200);
    ok(await A.locator('.cf-seg').count() === 1, 'back to the list');
    await A.locator('.wa-fab').click(); await wait(300);
    await A.locator('.cf-menu button', { hasText: 'Написать' }).click(); await wait(1200);
    ok(await A.locator('.dm-new').count() === 1, '«Написать человеку» opens');
    await A.goBack(); await wait(1000);

    // ---------- A: the camera, a video story ----------
    await A.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await wait(800);
    await A.locator('.st-plus').click(); await wait(2500);
    ok(await A.locator('.sc-cam').count() === 1, 'the camera opens from «＋»');
    await A.locator('.sc-modes button', { hasText: 'Видео' }).click(); await wait(300);
    const sh = A.locator('.sc-btn');
    await sh.dispatchEvent('pointerdown'); await sh.dispatchEvent('pointerup');
    await wait(2500);
    ok(await A.locator('.sc-timer').count() === 1, 'recording with a timer');
    await shot(A, 'cf-3-camera');
    await sh.dispatchEvent('pointerdown'); await sh.dispatchEvent('pointerup');
    await A.locator('.st-new').waitFor({ timeout: 8000 });
    ok(await A.locator('.st-types button[aria-pressed=true]', { hasText: 'Видео' }).count() === 1, 'the form opens on «Видео»');
    await A.locator('.st-input').fill('Магриб в старом городе');
    await shot(A, 'cf-4-send');
    await A.locator('.st-go').click(); await wait(3000);
    const st = (await L.db.query(`select kind, card, (select length(data) from story_photos p where p.id = s.id) len, (select mime from story_photos p where p.id = s.id) mime from stories s`)).rows;
    ok(st.length === 1 && st[0].kind === 'video' && st[0].len > 1000, `video story saved (${st[0]?.len} bytes, ${st[0]?.mime}, ${JSON.stringify(st[0]?.card)})`);

    // a photo by a tap in «Фото»
    await A.locator('.st-plus').click(); await wait(2500);
    await sh.dispatchEvent('pointerdown'); await sh.dispatchEvent('pointerup');
    await A.locator('.st-new').waitFor({ timeout: 8000 });
    ok(await A.locator('.st-types button[aria-pressed=true]', { hasText: 'Фото' }).count() === 1, 'a tap makes a photo');
    await A.locator('.st-hd button').click(); await wait(800);

    // ---------- B: sees it and plays it ----------
    await toList(B); await wait(2500);
    await B.locator('.st-strip .st-p').nth(1).click(); await wait(2500);
    ok(await B.locator('.st-view video').count() === 1, 'B watches the video');
    const playing = await B.evaluate(() => { const v = document.querySelector('.st-view video'); return v ? v.currentTime > 0 || !v.paused : false; });
    ok(playing, 'the video plays');
    await shot(B, 'cf-5-view');
    await B.keyboard.press('Escape'); await wait(800);

    // ---------- night ----------
    await A.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
    await A.reload(); await wait(2500); await toList(A); await wait(1500);
    await A.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
    await wait(500);
    await shot(A, 'cf-6-feed-night');
    await A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }).click(); await wait(1000);
    await shot(A, 'cf-7-chats-night');

    const errs = L.errors.filter((e) => !/lm_billing|billing|crypto|sadaqa|founder/i.test(e));
    if (errs.length) say('ERRORS', errs.slice(0, 15));
    ok(!errs.length, 'no page errors');
    say(`\nALL ${n} OK`);
  } catch (e) {
    say('FAIL', e.message);
    for (const p of br.contexts().flatMap((c) => c.pages())) await p.screenshot({ path: OUT + `cf-fail-${p.label}.png` }).catch(() => {});
    say(L.errors.slice(0, 15));
    process.exitCode = 1;
  } finally { await br.close(); srv.close(); await L.db.end(); }
})();
