// «Картинка круга» (28.12.2026): the picture follows the name, the collection, a photo of one's own, drawing, old circles, the invite page.
// Run: local Postgres lmtest with supabase/*.sql incl. circle-photo.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-circle-photo.cjs
// LM_NOSQL=1: the same app without the functions of circle-photo.sql.
const fs = require('fs'), path = require('path');
const L = require('./e2e-lib.cjs');
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT || 5241), BASE = `http://localhost:${PORT}`;
const old = Boolean(process.env.LM_NOSQL);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) bad++; };
const KEY = fs.readFileSync(path.join(__dirname, '../src/cloud.ts'), 'utf8').match(/const LS = '([^']+)'/)[1];
const shot = (pg, n) => pg.screenshot({ path: `${OUT}cp-${old ? 'old-' : ''}${n}.png` });
const see = (pg, sel, t = 8000) => pg.locator(sel).first().waitFor({ state: 'visible', timeout: t }).then(() => true, () => false);
const tab = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).first().click(); await wait(500); };
const srcs = (pg, sel) => pg.locator(sel).evaluateAll((a) => a.map((x) => (x.getAttribute('src') || '').replace(/.*\/([a-z0-9]+)\.webp$/, '$1')));
const wide = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const DRAWN = `data:image/webp;base64,${fs.readFileSync(path.join(__dirname, '../public/app/circle-pics/tea.webp')).toString('base64')}`;

async function start(br, label, o, url = '/app/') {
  const pg = await L.phone(br, label);
  pg.draws = [];
  await pg.route('**/api/**', (r) => {
    if (r.request().url().endsWith('/api/circle-ai')) { pg.draws.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pg.draws.length > 1 ? { error: 'limit' } : { pics: [DRAWN, `${DRAWN.slice(0, -4)}AAAA`] }) }); }
    return r.fulfill({ status: 204 });
  });
  await pg.addInitScript((x) => {
    if (localStorage.getItem('t.seed')) return;
    localStorage.setItem('t.seed', '1');
    const d = new Date().toISOString().slice(0, 10), at = Date.now() - 9 * 864e5;
    localStorage.setItem('lm.ask', JSON.stringify({ first: at })); localStorage.setItem('lm.ai.hint', '1');
    localStorage.setItem('lm.ai.tipd', JSON.stringify({ d, n: 3 })); localStorage.setItem('lm.nk.circle', '1');
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.rw.met', '1');
    if (x.uid) localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: `t${x.name}`, name: x.name, circles: x.circles || [], circle: x.circles?.[0]?.code }));
  }, { ...o, key: KEY });
  await pg.goto(`${BASE}/app/`); await pg.locator('nav.nav').waitFor();
  await pg.evaluate((x) => {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
    s.settings = { ...(s.settings || {}), name: x.name, me: x.me, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me' };
    localStorage.setItem('qadam.v1', JSON.stringify(s));
  }, o);
  await pg.goto(BASE + url); await pg.locator('nav.nav').waitFor(); await wait(1200);
  return pg;
}
const picOf = async (code) => (await L.q('select pic from circle_pics where code = $1', [code]))[0]?.pic ?? '';

(async () => {
  await L.db.connect();
  await L.db.query('delete from users'); await L.db.query('delete from circles');
  const mk = async (n, k, g) => (await L.q(`insert into users(name, token_hash, nick, gender, findable) values ($1, encode(extensions.digest('t' || $1, 'sha256'), 'hex'), $2, $3, true) returning uid`, [n, k, g]))[0].uid;
  const ti = await mk('Тимур', 'timur_nl', 'm'), om = await mk('Омар', 'omar_nl', 'm');
  await L.q(`insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'`);
  const srv = L.server(PORT), br = await L.chromium.launch();
  try {
    const A = await start(br, 'A', { name: 'Тимур', me: 'm', uid: ti });
    await tab(A, 'Круг'); await A.locator('[role=tab]', { hasText: 'Чаты' }).click(); await A.locator('.cf-start .pri-btn').click(); await see(A, '.cinv .cl-kinds'); await wait(700);
    if (old) {
      ok(await A.locator('.cpic-block').count() === 0, 'without the SQL the form is as before');
      await A.locator('.cl-name input').fill('футбол'); await A.locator('.cinv-foot .pri-btn').click();
      ok(await see(A, '.cinv-made h1'), 'and the circle is made'); await shot(A, 'made');
      return;
    }
    // ---------- 1. the picture follows the name ----------
    ok(await A.locator('.cpic-three .cpic-b').count() === 3, 'three pictures at once');
    await A.locator('.cl-name input').fill('футбол'); await wait(500);
    ok((await srcs(A, '.cpic-three img')).join() === 'ball,goal,boots', '«футбол»: ball, goal, boots');
    ok((await srcs(A, '.cpic-big')).join() === 'ball' && await A.locator('.cpic-b[aria-pressed=true]').count() === 1, 'the first is chosen by itself');
    ok(await wide(A) <= 0, 'nothing sticks out'); await A.locator('.cpic-block').scrollIntoViewIfNeeded(); await shot(A, '1-new');
    ok(await A.evaluate(() => { const b = document.querySelector('.cinv-foot .pri-btn').getBoundingClientRect(); return b.bottom <= innerHeight - 60; }), 'the button is on the screen');
    // the collection
    await A.locator('.cpic-two button', { hasText: 'Ещё картинки' }).click(); ok(await see(A, '.cpic-full'), 'the collection opens'); await wait(600); await shot(A, '3-lib');
    ok(await A.locator('.cpic-grid .cpic-b').count() === 98 && await wide(A) <= 0, 'all 98, none sticks out');
    await A.locator('.cpic-search input').fill('маш'); await wait(200); ok((await srcs(A, '.cpic-grid img')).includes('car'), '«маш» finds the car');
    await A.locator('.cpic-search input').fill('щщщ'); await wait(200); ok(await see(A, '.cpic-none'), 'nothing found is said'); await A.locator('.cpic-search input').fill('');
    await A.locator('.cpic-chips button', { hasText: 'Спорт' }).click(); await wait(200); ok(await A.locator('.cpic-grid .cpic-b').count() === 11, 'only sport');
    await A.goBack(); await wait(400); ok(await A.locator('.cpic-full').count() === 0 && await A.locator('.cl-name input').inputValue() === 'футбол', '«Back» closes the collection only');
    await A.locator('.cpic-two button', { hasText: 'Ещё картинки' }).click(); await A.locator('.cpic-grid .cpic-b').nth(1).click(); await A.locator('.cpic-foot .pri-btn').click(); await wait(500);
    ok((await srcs(A, '.cpic-big')).join() === 'goal', 'chosen from the collection');
    await A.locator('.cl-name input').fill('наш дом'); await wait(400); ok((await srcs(A, '.cpic-big')).join() === 'goal', 'my choice stays when the name changes');
    await A.locator('.cl-name input').fill('футбол'); await wait(300);
    // ---------- 2. made ----------
    await A.locator('.cinv-foot .pri-btn').click(); ok(await see(A, '.cinv-made .cinv-pic img'), '«Круг создан» with the picture'); await wait(600); await shot(A, '5-made');
    const code = (await L.q('select code from circles where owner = $1', [ti]))[0].code;
    ok(await picOf(code) === 'lib:goal', 'kept on the server');
    // ---------- 3. the invite page ----------
    const url = `/app/?c=${code}&n=${encodeURIComponent('Братья · футбол')}&k=brothers&by=${encodeURIComponent('Тимур')}`;
    const B = await start(br, 'B', { name: 'Омар', me: 'm', uid: om }, url); if (!(await see(B, '.cinv-link', 1500))) await tab(B, 'Круг');
    ok(await see(B, '.cl-inv .cl-face img'), 'the invited person sees it'); await shot(B, '5b-link');
    await B.locator('.cinv-foot .pri-btn').click(); ok(await see(B, '.wa-hav img'), 'and in the header of the chat');
    // a member cannot change it
    await B.locator('.wa-who').click(); await see(B, '.wa-info'); await wait(600);
    ok(await B.locator('.wa-ihead .wa-bigav img').count() === 1 && await B.locator('.cpic-edit').count() === 0, 'a member sees it and has no camera');
    ok((await L.q(`select lm_circle_pic_set($1, 'tОмар', $2, 'lib:ball') r`, [om, code]))[0].r === 'auth', 'the server refuses a member');
    for (const p of ['lib:../x', 'https://x.y/z.png', 'data:image/svg+xml;base64,AAAA', `data:image/webp;base64,${'A'.repeat(82000)}`]) ok((await L.q(`select lm_circle_pic_set($1, 'tТимур', $2, $3) r`, [ti, code, p]))[0].r === 'bad', `refused: ${p.slice(0, 30)}`);
    // ---------- 4. «Данные круга» ----------
    await A.locator('.cinv-later').click(); ok(await see(A, '.wa-hav img'), 'in the header for the owner'); await A.locator('.wa-who').click(); ok(await see(A, '.cpic-edit'), 'the owner has the camera'); await A.locator('.cpic-edit').click(); await wait(400); await shot(A, '8-sheet');
    ok(await A.locator('.cpic-menu button').count() === 4, 'four things to do');
    // one's own photo: left half red, right half blue
    const png = await A.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#d22'; x.fillRect(0, 0, 450, 600); x.fillStyle = '#22d'; x.fillRect(450, 0, 450, 600); return c.toDataURL('image/png').split(',')[1]; });
    const [ch] = await Promise.all([A.waitForEvent('filechooser'), A.locator('.cpic-menu button', { hasText: 'Своё фото' }).click()]);
    await ch.setFiles({ name: 'team.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    ok(await see(A, '.cpic-stage img'), 'the photo under the ring'); await wait(500); await shot(A, '4-crop');
    const s = await A.locator('.cpic-stage').boundingBox();
    await A.mouse.move(s.x + 150, s.y + 150); await A.mouse.down(); await A.mouse.move(s.x + 350, s.y + 150, { steps: 5 }); await A.mouse.up(); await wait(300);
    await A.locator('.cpic-foot .pri-btn').click(); await wait(900);
    const own = await picOf(code); ok(/^data:image\/webp;base64,/.test(own) && own.length < 80000, `the photo is saved, ${own.length} characters`);
    const px = await A.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [i.naturalWidth, ...x.getImageData(20, 128, 1, 1).data.slice(0, 3), ...x.getImageData(180, 128, 1, 1).data.slice(0, 3)]; }, own);
    ok(px[0] === 256 && px[1] > 180 && px[3] < 80 && px[4] > 180, `moved to the right: what is under the ring is the red half (${px})`);
    // drawing
    await A.locator('.cpic-edit').click(); await A.locator('.cpic-menu button', { hasText: 'Нарисовать под название' }).click();
    ok(await see(A, '.cpic-new .cpic-b'), 'drawn pictures'); await wait(300); await shot(A, '3b-draw');
    ok(A.draws.length === 1 && A.draws[0].op === 'draw' && A.draws[0].title === 'Братья · футбол', 'asked once, with the name');
    await A.locator('.cpic-draw').click(); ok(await see(A, '.cpic-full .warn'), 'the limit is said in words'); await A.locator('.cpic-foot .pri-btn').click(); await wait(800);
    ok(await picOf(code) === DRAWN, 'the drawn one is saved');
    // ---------- 5. the member gets the new one, only once ----------
    await B.goto(`${BASE}/app/`); await B.locator('nav.nav').waitFor(); await tab(B, 'Круг'); await B.locator('[role=tab]', { hasText: 'Чаты' }).click(); await wait(1500);
    ok((await B.locator('.wa-row .wa-av img').first().getAttribute('src')) === DRAWN, 'the list of the member shows the new picture'); await shot(B, '7-list');
    const v = Object.values((await L.q(`select lm_circle_pics($1, 'tОмар', '{}') r`, [om]))[0].r)[0].v;
    ok((await L.q(`select lm_circle_pics($1, 'tОмар', $2) r`, [om, JSON.stringify({ [code]: v })]))[0].r[code].pic === undefined, 'what the phone has is not sent again');
    // ---------- 6. the icon back ----------
    await A.locator('.cpic-edit').click(); await A.locator('.cpic-menu .dimmed').click(); await wait(700);
    ok(await picOf(code) === '' && await A.locator('.wa-ihead .wa-bigav img').count() === 0, '«Вернуть значок»');
    // ---------- 7. open circles: strangers see the collection only ----------
    await L.q(`insert into circle_open(code, owner, title, kind) values ($1, $2, 'Футбол', 'brothers')`, [code, ti]); const oid = (await L.q('select id from circle_open where code = $1', [code]))[0].id;
    await L.q(`select lm_circle_pic_set($1, 'tТимур', $2, $3)`, [ti, code, own]);
    ok((await L.q('select lm_circle_pic_face($1) r', [code]))[0].r === null && Object.keys((await L.q('select lm_circle_pics_open($1) r', [[oid]]))[0].r).length === 0, 'a photo of an open circle is not shown to strangers');
    await L.q(`select lm_circle_pic_set($1, 'tТимур', $2, 'lib:ball')`, [ti, code]); ok((await L.q('select lm_circle_pics_open($1) r', [[oid]]))[0].r[oid] === 'lib:ball', 'a picture of the collection is');
    // ---------- 8. how often one may draw ----------
    const d = async (sec, tok, undo = false) => (await L.q('select lm_circle_pic_draw($1, $2, $3, $4) r', [sec, ti, tok, undo]))[0].r;
    ok(await d('no', 'tТимур') === 'auth' && await d('S', 'nope') === 'auth', 'drawing: only our server, only a real person');
    const r = []; for (let i = 0; i < 4; i++) r.push(await d('S', 'tТимур')); ok(r.join() === 'ok,ok,ok,limit', `three a day (${r})`);
    await d('S', 'tТимур', true); ok(await d('S', 'tТимур') === 'ok', 'a failed drawing does not count');
    ok((await L.q(`select has_table_privilege('anon', 'circle_pics', 'select') a, has_table_privilege('authenticated', 'circle_pic_draws', 'select') b`)).every((x) => !x.a && !x.b), 'the tables are closed');
    await L.q('delete from circles where code = $1', [code]); ok(await picOf(code) === '', 'the picture goes with the circle');
  } catch (e) { bad++; console.log("FAIL", e.message); } finally {
    const e = L.errors.filter((x) => !/PGRST202|no function/.test(x)); if (e.length) { console.log(e.slice(0, 8).join('\n')); }
    ok(!e.some((x) => /PAGEERR|lm_circle_pic/.test(x)), 'no errors on the pages');
    console.log(bad ? `BAD ${bad}` : 'ALL OK'); await br.close(); srv.close(); await L.db.end(); process.exit(bad ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
