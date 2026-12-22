// «Living Muslim Блог» in «Круг» (22.12.2026): articles of the site in the feed, the filter, the pinned row, the reader.
// Run: BLOG_PREVIEW=1 npm run build, then LM_DIST=$PWD/dist node tests/e2e-circle-blog.cjs (no database: rpc answers are stubbed).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || path.join(__dirname, '../dist');
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[f.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(0);
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
const post = (id, h, byk, body, card = null) => ({ id, code: null, body, link: null, photo: false, vis: 'public', who: 'all', pinned: false, at: ago(h), edited: false, hidden: false, later: false, push: false, uid: null, by: null, role: 'team', rx: {}, my: null, mine: false, byk, card });
const POSTS = { can: false, posts: [
  post(1, 1, 'khabar', 'Новость для проверки\nТекст новости.', { t: '', s: '', news: { tag: 'mosque', kind: 'news', t: 'Новость для проверки', src: [] } }),
  post(2, 40, 'katiba', 'Пост команды\nТекст поста.')] };
let n = 0; const errs = [];
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); n++; console.log('OK', m); };
async function open(br, o = {}) {
  const ctx = await br.newContext({ viewport: { width: o.w || 390, height: 844 }, locale: o.en ? 'en-GB' : 'ru-RU', deviceScaleFactor: 2 });
  await ctx.addInitScript((d) => { try { if (d) { localStorage.setItem('lm.theme', 'dark'); } } catch { /* */ } }, o.dark);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(e.message));
  await ctx.route(/supabase\.co/, (rt) => {
    const fn = rt.request().url().split('/').pop();
    const b = { lm_posts: POSTS, lm_blog_comments: [], lm_open_list: [] }[fn];
    return b === undefined ? rt.fulfill({ status: 404, contentType: 'application/json', body: '{}' }) : rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
  });
  await ctx.route(/googleapis|gstatic/, (rt) => rt.abort());
  await pg.goto(`http://localhost:${srv.address().port}/app/?tab=circle`);
  await pg.locator('nav.nav button', { hasText: o.en ? 'Circle' : 'Круг' }).first().waitFor({ timeout: 15000 });
  return pg;
}
async function toCircle(pg, en) {
  for (let i = 0; i < 5 && !(await pg.locator('.cf-seg').count()); i++) {
    await pg.locator('nav.nav button', { hasText: en ? 'Circle' : 'Круг' }).first().click({ force: true }).catch(() => {}); await pg.waitForTimeout(700);
  }
  await pg.locator('.cb-card').first().waitFor({ timeout: 8000 });
}
(async () => {
  const br = await chromium.launch();
  try {
    await Promise.all([ru(br), en(br), dark(br), wide(br)]);
    ok(!errs.length, 'no page errors ' + errs.join('; '));
    console.log(`${n} passed`);
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await br.close(); srv.close(); }
})();
async function ru(br) {
  const pg = await open(br); await toCircle(pg);
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'blog/list.json')));
  ok(list.every((a) => a.d <= new Date().toISOString().slice(0, 10)), 'no future articles in list.json');
  const kinds = await pg.locator('.ps-feed .ps-card').evaluateAll((l) => l.map((x) => (x.classList.contains('cb-card') ? 'blog' : 'post')));
  ok(kinds.includes('post') && kinds.includes('blog'), 'articles stand among the posts');
  const chips = await pg.locator('.cf-only button').allInnerTexts();
  ok(chips.indexOf('Блог') === chips.indexOf('Новости') + 1, '«Блог» right after «Новости»');
  await pg.locator('.cb-card').first().scrollIntoViewIfNeeded();
  await pg.screenshot({ path: OUT + 'cb-1-feed.png' });
  await pg.locator('.cf-only button', { hasText: 'Новости' }).click();
  ok(await pg.locator('.cb-card').count() === 0, 'no articles under «Новости»');
  await pg.locator('.cf-only button', { hasText: 'Блог' }).click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.cb-card').count() === 1 && await pg.locator('.cb-li').count() === list.length - 1, `«Блог»: all ${list.length} articles`);
  await pg.screenshot({ path: OUT + 'cb-2-filter.png' });
  // the reader
  await pg.locator('.cb-go').click();
  const fr = pg.frameLocator('.cb-read iframe');
  await fr.locator('h1').waitFor();
  ok((await fr.locator('h1').innerText()) === list[0].t, 'the article opens over the app');
  ok(!(await fr.locator('header.top').isVisible()) && !(await fr.locator('footer').isVisible()), 'without the header and footer of the site');
  await pg.waitForTimeout(600); await pg.screenshot({ path: OUT + 'cb-3-read.png' });
  if (await fr.locator('.toc a').count()) await fr.locator('.toc a').first().click();
  await fr.locator('.rcard').first().click(); await pg.waitForTimeout(900);
  ok((await fr.locator('h1').innerText()) !== list[0].t, 'a related article opens in the same place');
  await pg.locator('.cb-read .wa-ibar button').first().click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.cb-read').count() === 0 && await pg.locator('.cb-li').count() > 0, 'one «Back» returns to «Блог»');
  await pg.locator('.cb-card .ps-rx button', { hasText: 'Обсудить' }).click();
  await fr.locator('#comments').waitFor({ state: 'visible' }); await pg.waitForTimeout(800);
  ok(await fr.locator('#comments').evaluate((e) => e.getBoundingClientRect().top < innerHeight), '«Обсудить» shows the comments');
  await pg.goBack(); await pg.waitForTimeout(400);
  // a link to a tool leaves the article for the app's own window
  await pg.locator('.cb-go').click(); await fr.locator('.try a').waitFor();
  const [nav] = await Promise.all([pg.waitForRequest((q) => q.isNavigationRequest() && q.frame() === pg.mainFrame()), fr.locator('.try a').click()]);
  ok(!nav.url().includes('/blog/'), 'a tool opens in the whole window: ' + new URL(nav.url()).pathname);
  // «Чаты»: the pinned row
  await pg.goto(`http://localhost:${srv.address().port}/app/?tab=circle`); await pg.waitForTimeout(800);
  await toCircle(pg);
  await pg.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }).click();
  const row = pg.locator('.cf-pinned .wa-row', { hasText: 'Living Muslim Блог' }); await row.waitFor();
  await pg.screenshot({ path: OUT + 'cb-4-chats.png' });
  await row.click(); await pg.locator('.lm-newsov .cb-go').click(); await fr.locator('h1').waitFor();
  await pg.goBack(); await pg.waitForTimeout(400);
  ok(await pg.locator('.cb-read').count() === 0 && await pg.locator('.lm-newsov').count() === 1, '«Back» closes the article, the list stays');
  await pg.goBack(); await pg.waitForTimeout(400);
  ok(await pg.locator('.lm-newsov').count() === 0 && await pg.locator('.cf-seg').count() === 1, 'the second «Back» returns to «Чаты»');
}
async function en(br) {
  const pg = await open(br, { en: true }); await toCircle(pg, true);
  ok((await pg.locator('.cb-card').first().innerText()).includes('Read the article'), 'English app: English articles');
  ok(!/[А-Яа-я]/.test((await pg.locator('.cb-card').allInnerTexts()).join(' ')), 'no Russian on the English cards');
  await pg.screenshot({ path: OUT + 'cb-5-en.png' });
}
async function dark(br) {
  const pg = await open(br, { dark: true }); await toCircle(pg);
  await pg.evaluate(() => { localStorage.setItem('lm.theme', 'dark'); document.documentElement.setAttribute('data-theme', 'dark'); });
  await pg.locator('.cf-only button', { hasText: 'Блог' }).click(); await pg.screenshot({ path: OUT + 'cb-6-night.png' });
  await pg.locator('.cb-go').click(); const fr = pg.frameLocator('.cb-read iframe'); await fr.locator('h1').waitFor(); await pg.waitForTimeout(500);
  ok(await fr.locator('html').evaluate((h) => h.classList.contains('night')), 'the article follows the night theme of the app');
  await pg.screenshot({ path: OUT + 'cb-7-night-read.png' });
}
async function wide(br) {
  const pg = await open(br, { w: 1280 }); await toCircle(pg);
  await pg.screenshot({ path: OUT + 'cb-8-wide.png' });
  await pg.locator('.cb-go').first().click(); await pg.frameLocator('.cb-read iframe').locator('h1').waitFor(); await pg.waitForTimeout(500);
  await pg.screenshot({ path: OUT + 'cb-9-wide-read.png' });
  ok(true, 'laptop');
}
