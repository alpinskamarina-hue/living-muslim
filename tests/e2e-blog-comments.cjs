// Comments of the blog without signing in, their card in «Нужно от тебя» and Штаб → «Аналитика» → «Блог» (supabase/blog-views.sql).
// Run: npm run build, then node tests/e2e-blog-comments.cjs (no database: answers are stubbed; the base itself: tests/blog-views.sql.cjs)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const DIST = process.env.LM_DIST || path.join(__dirname, '../dist'), OUT = process.env.LM_SHOTS || path.join(__dirname, 'shots', 'blog-comments');
fs.mkdirSync(OUT, { recursive: true });
let n = 0; const errs = [];
const ok = (c, m, x) => { if (!c) throw new Error(`FAIL ${m}${x === undefined ? '' : ` → ${JSON.stringify(x)}`}`); n++; console.log('OK', m); };
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png' };
const list = JSON.parse(fs.readFileSync(path.join(DIST, 'blog/list.json'))), A = list[0], SLUG = A.u.split('/').filter(Boolean).pop(), B = list[1].u.split('/').filter(Boolean).pop();
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  let f = path.join(DIST, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) f = path.join(DIST, 'app/index.html');
  r.setHeader('content-type', T[f.split('.').pop()] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(0);
const C = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const J = (r, x, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: C, body: JSON.stringify(x) });
const base = () => `http://localhost:${srv.address().port}`;

async function article(br, { lang = 'ru', answer = { id: 7, status: 'wait' }, robot = false } = {}) {
  const u = lang === 'en' ? JSON.parse(fs.readFileSync(path.join(DIST, 'en/blog/list.json')))[0].u : A.u;
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: lang === 'en' ? 'en-GB' : 'ru-RU' });
  const hits = [], sent = [];
  await ctx.route((x) => x.hostname !== 'localhost', (r) => {
    const url = r.request().url();
    if (url.includes('challenges.cloudflare.com')) return r.fulfill({ contentType: 'text/javascript', body: `window.turnstile={render:function(b,o){setTimeout(function(){${robot ? "o['error-callback']()" : "o.callback('tok')"}},50);return 1},remove:function(){}};lmTsOnload()` });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: C });
    if (url.endsWith('lm_blog_comments')) return J(r, [{ id: 1, parent: null, name: 'Руслан', body: 'Джазакаллаху хайран', team: false, likes: 2, liked: false, at: ago(70) }]);
    return r.abort();
  });
  await ctx.route('**/api/hit**', (r) => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (!r.request().url().includes('blog=comment')) { hits.push(b); return r.fulfill({ status: 204 }); }
    sent.push(b); return J(r, b.ts ? answer : { error: 'robot' }, b.ts ? 200 : 403);
  });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'sendBeacon', { value: undefined }); const now = Date.now; window.__ahead = 0; Date.now = () => now() + window.__ahead; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base() + u); await p.locator('#comments').waitFor({ state: 'visible' });
  return { p, hits, sent, u };
}
async function guest(br) {
  const { p, hits, sent } = await article(br);
  const F = p.locator('.cm-form');
  ok(await F.locator('.cm-send').innerText() === 'Отправить' && (await F.locator('.cm-note').innerText()).startsWith('Входить не нужно. Комментарий появится после проверки.'), 'the form asks only for a name');
  ok(!(await p.evaluate(() => !!document.querySelector('script[src*=challenges]'))), 'nothing of Cloudflare before a person writes');
  await F.locator('textarea').click(); await p.keyboard.type('А если уснул до сухура?');
  await F.locator('.cm-send').click(); ok((await F.locator('.cm-msg').innerText()) === 'Напишите своё имя.' && !sent.length, 'without a name it says so');
  await p.locator('[data-reply="1"]').click(); await F.locator('.cm-name').fill('Амина'); await F.locator('.cm-send').click();
  await p.locator('.cm', { hasText: 'ждёт проверки' }).waitFor();
  ok(sent.length === 1 && sent[0].name === 'Амина' && sent[0].parent === 1 && sent[0].ts === 'tok' && sent[0].lang === 'ru' && sent[0].slug === SLUG, 'sent without an account', sent);
  ok(await p.locator('.cm.reply', { hasText: 'уснул' }).count() === 1 && /Спасибо/.test(await F.locator('.cm-msg').innerText()), 'the writer sees it, waiting, under the comment answered');
  await p.locator('#comments').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/1-article.png' });
  await p.reload(); await p.locator('.cm', { hasText: 'ждёт проверки' }).waitFor(); ok(true, 'and after a reload');
  ok(hits.some((h) => h.art === SLUG && !h.read), 'the article is counted by its address', hits);
  await p.mouse.wheel(0, 50); await p.evaluate(() => { document.querySelector('#comments').scrollIntoView(); }); await p.waitForTimeout(2300);
  ok(!hits.some((h) => h.read), 'a quick scroll is not reading');
  await p.evaluate(() => { window.__ahead = 21000; }); await p.waitForTimeout(2300);
  ok(hits.filter((h) => h.read).length === 1, 'read to the end once');
  await p.evaluate(() => document.addEventListener('click', (e) => e.preventDefault())); await p.locator('.try a.btn').first().click(); await p.waitForTimeout(200);
  ok(hits.filter((h) => h.toapp).length === 1, 'went on to the app');
}
async function others(br) {
  const r = await article(br, { robot: true });
  await r.p.locator('.cm-form textarea').fill('Текст'); await r.p.locator('.cm-name').fill('И'); await r.p.locator('.cm-send').click();
  await r.p.locator('.cm-msg a', { hasText: 'Войти и отправить' }).waitFor(); ok(await r.p.locator('.cm-form textarea').inputValue() === 'Текст', 'Cloudflare refused: the text stays, signing in is offered');
  const e = await article(br, { lang: 'en', answer: { id: 0, status: 'wait', test: true } });
  await e.p.locator('.cm-form textarea').fill('A question'); await e.p.locator('.cm-name').fill('Omar'); await e.p.locator('.cm-send').click();
  await e.p.locator('.cm-msg', { hasText: 'This is a test link' }).waitFor(); ok(/No sign-in needed/.test(await e.p.locator('.cm-note').innerText()), 'English, a test link');
}
async function hq(br, { no = false, dark = false, w = 393 } = {}) {
  const ctx = await br.newContext({ viewport: { width: w, height: 852 }, locale: 'ru-RU', colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  let wait = [{ id: 5, slug: SLUG, lang: 'ru', name: 'Амина', body: 'А если уснул до сухура и не сделал намерение, пост засчитается?', parent: null, status: 'wait', at: ago(1) }, { id: 6, slug: B, lang: 'ru', name: 'Спам', body: 'Купи', parent: null, status: 'wait', at: ago(1) }];
  const calls = [];
  await ctx.route((u) => u.hostname !== 'localhost', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: C });
    const fn = r.request().url().split('/rpc/')[1], a = JSON.parse(r.request().postData() || '{}');
    if (fn === 'lm_team_me') return J(r, { fresh: true, email: 'owner@test.dev', name: 'И', role: 'super', perms: { stats: 'view' }, countries: [] });
    if (fn === 'lm_is_admin') return J(r, true);
    if (fn === 'lm_blog_comments_admin') return J(r, wait);
    if (fn === 'lm_blog_comment_answer' || fn === 'lm_blog_comment_set') { calls.push([fn, a]); wait = wait.filter((x) => x.id !== a.p_id); return J(r, true); }
    if (fn === 'lm_hq_blog') return no ? J(r, {}, 404) : a.p_slug ? J(r, { o: 21, r: 12, a: 5, series: [...Array(7)].map((_, i) => ({ d: ago(24 * (6 - i)).slice(0, 10), n: i })), src: [{ k: 'google', n: 11 }, { k: 'friends', n: 6 }, { k: 'example.org', n: 1 }], comments: [...wait.filter((x) => x.slug === a.p_slug), { id: 2, slug: SLUG, lang: 'ru', name: 'Ильгиз', body: 'Ответ', team: true, parent: 1, status: 'ok', at: ago(40) }] })
      : J(r, { since: '2026-12-22', readers: 86, read: 41, wrote: 5, rows: [{ lang: 'ru', slug: SLUG, o: 21, r: 12, c: 3, w: 1 }, { lang: 'ru', slug: B, o: 34, r: 18, c: 2, w: 0 }] });
    return J(r, null);
  });
  const jwt = `x.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'owner@test.dev', exp: 4e9 })).toString('base64url')}.x`;
  await ctx.addInitScript((t) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'owner@test.dev' } })); localStorage.setItem('lm.lang', 'ru'); localStorage.setItem('lm.consent', 'no'); }, jwt);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  return { p, calls, fits: () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) };
}
async function card(br) {
  const { p, calls } = await hq(br);
  await p.goto(base() + '/hq'); const b = p.locator('[data-need="bcm5"]'); await b.waitFor({ timeout: 20000 });
  const t = await b.innerText();
  ok(t.includes('Марьям Катиба · блог') && t.includes('Показать комментарий под статьёй?') && t.includes(A.t) && t.includes('Амина') && t.includes('пост засчитается?') && t.includes('комментарий никто не увидит'), 'the card says everything', t);
  ok(!(await p.locator('[data-need="man"]').count()), 'and it is not asked twice'); ok(await b.evaluate((x) => x.scrollWidth <= x.clientWidth && x.getBoundingClientRect().right <= innerWidth), 'the card fits the phone');
  ok(await b.locator('.need-b .p').innerText() === 'Показать', 'without an answer: «Показать»');
  await b.locator('textarea').fill('Ва алейкум ас-салям!'); await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/2-card.png' });
  await b.getByText('Показать и ответить').click(); await p.locator('.need-box.gone').or(p.locator('[data-need="bcm6"]')).first().waitFor();
  ok(calls[0][0] === 'lm_blog_comment_answer' && calls[0][1].p_id === 5 && calls[0][1].p_name === 'Ильгиз', 'shown together with his answer', calls);
  await p.locator('[data-need="bcm6"]').getByText('Скрыть').click(); await p.waitForTimeout(500);
  ok(calls[1][0] === 'lm_blog_comment_set' && calls[1][1].p_status === 'no', 'hidden', calls);
}
async function stats(br) {
  const { p, fits } = await hq(br);
  await p.goto(base() + '/hq?v=stats&t=blog'); await p.locator('.hqb .hqx-fn-row').first().waitFor({ timeout: 20000 });
  const rows = await p.locator('.hqb .hqx-fn-row').allInnerTexts();
  ok(rows.length === list.length + JSON.parse(fs.readFileSync(path.join(DIST, 'en/blog/list.json'))).length, 'every article is in the list');
  ok(rows[0].includes(A.t) && rows[0].includes('новый') && /открыли 21/.test(rows[0]) && /открыли 34/.test(rows[1]) && /пока никто/.test(rows[2]), 'what waits is first, then the most read', rows.slice(0, 3)); ok(await fits(), 'nothing sticks out');
  await p.screenshot({ path: OUT + '/3-blog.png' });
  await p.locator('.hqb .hqx-fn-row').first().click(); await p.getByText('Откуда пришли').waitFor();
  const t = await p.locator('.hqb').innerText();
  ok(/Вышла /.test(t) && /Google/.test(t) && /Поделились друзья/.test(t) && /example\.org/.test(t) && /ждёт тебя/.test(t) && /твой ответ/.test(t), 'the screen of an article', t); ok(await fits(), 'nothing sticks out');
  await p.screenshot({ path: OUT + '/4-one.png', fullPage: true });
  const d = await hq(br, { no: true, dark: true }); await d.p.goto(base() + '/hq?v=stats&t=blog'); await d.p.locator('.hqx-note').waitFor({ timeout: 20000 });
  ok((await d.p.locator('.hqx-note').innerText()).includes('blog-views.sql'), 'before the SQL: a clear line');
}
async function server() {
  const env = { ...process.env }, real = global.fetch; process.env.TURNSTILE_SECRET = 't'; process.env.PUSH_SECRET = 's'; process.env.VERCEL_ENV = 'production';
  const { blogComment, newsText, blogCommentsCron } = await import('../api/_blogc.js');
  let calls = []; let human = true, rpc = { id: 3, status: 'wait' }, code = 200;
  global.fetch = async (u, o) => { u = String(u); calls.push([u, String(o?.body)]); if (u.includes('cloudflare')) return Response.json({ success: human }); return Response.json(rpc, { status: code }); };
  const run = async (body, host = 'living-muslim.app') => { let out; const res = { setHeader() {}, status(c) { return { json: (x) => { out = [c, x]; } }; } }; await blogComment({ body, headers: { host, 'x-real-ip': '203.0.113.9' } }, res); return out; };
  const b = { slug: 'x', lang: 'ru', name: 'А', body: 'текст', ts: 'tok' };
  try {
    ok((await run(b))[1].id === 3 && !calls.some(([u, x]) => !u.includes('cloudflare') && x.includes('203.0.113.9')), 'server: a person gets in, the address does not reach the base');
    human = false; calls = []; ok((await run(b))[0] === 403 && calls.length === 1, 'server: a robot does not');
    human = true; calls = []; ok((await run({ ...b, ts: '' }))[0] === 403 && !calls.length, 'server: without a token neither');
    ok((await run({ ...b, name: ' ' }))[1].error === 'name', 'server: a name is needed');
    code = 404; ok((await run(b))[1].error === 'off', 'server: before the SQL the form offers to sign in'); code = 200;
    process.env.VERCEL_ENV = 'preview'; ok((await run({ ...b, ts: '' }, 'x-habibi9.vercel.app'))[1].test === true, 'server: a test link writes nothing');
    ok(newsText([{ name: 'Амина', body: 'Вопрос' }]).join('|') === 'Новый комментарий в блоге|Амина: «Вопрос»' && newsText([1, 2, 3].map(() => ({ name: 'А', body: 'б' })))[0] === 'В блоге 3 новых комментария', 'the words of the push');
    calls = []; ok(await blogCommentsCron('s', { settings: {} }, Date.parse('2027-01-02T02:00:00Z')) === 'night' && !calls.length, 'at night the push waits');
    rpc = { wait: 2, new: [] }; ok(await blogCommentsCron('s', { settings: {} }, Date.parse('2027-01-02T09:00:00Z')) === 'wait 2', 'nothing new: no push');
  } finally { global.fetch = real; Object.assign(process.env, env); }
}
(async () => {
  const br = await chromium.launch();
  try { await server(); await Promise.all([guest(br), others(br), card(br), stats(br)]); ok(!errs.length, 'no page errors', errs); console.log(`ALL OK, ${n}`); } catch (e) { console.error(e.message); process.exitCode = 1; } finally { await br.close(); srv.close(); }
})();
