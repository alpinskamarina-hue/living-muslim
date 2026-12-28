// Штаб → «Пользователи» after hq-users-more.sql: tiles, columns, filters, the card, «Портрет аудитории»; before the SQL the
// old list still shows; the app sends the facts about the account once a day. The server is faked, the people are invented.
// Run: npm run build, then node tests/e2e-hq-users-more.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'hq-users-more') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const P = (nick, mail, gender, country, lang, src, step, seen, o = {}) => ({ key: `a:${mail}`, email: `${mail}@mail.com`, nick, name: '', gender, provider: 'email', created: ago(300), seen, news: false, banned: null, inn: step !== 'code', country, src, lang, step, ...o });
const rows = [P('amina_k', 'amina.karimova', 'f', 'DE', 'ru', 'threads', 'done', ago(2), { provider: 'google' }), P('ibrahim77', 'ibrahim', 'm', 'NL', 'ru', 'search', 'circle', ago(30)),
  P(null, 'mail.without.code', '', '', 'en', '', 'code', null), P('maryam.d', 'dina', 'f', 'KZ', 'ru', 'friends', 'remind', ago(72)), P(null, 'yusuf', 'm', 'TR', 'en', 'blog', 'nick', ago(144)),
  P(null, 'karima', 'f', '', 'ru', '', 'code', null), P('halima', 'halima', 'f', 'RU', 'ru', 'threads', 'install', ago(216)), P('nur', 'nur', '', '', 'ru', '', '', ago(400), { banned: ago(-99) })];
const kn = (o) => Object.entries(o).map(([k, n]) => ({ k, n }));
const list = { total: 8, rows, counts: { all: 48, in: 36, nocode: 12, new: 9, nonick: 24, nocircle: 25, away: 18, sis: 14, bro: 12, google: 11, email: 37, news: 14, blocked: 1, guests: 3 },
  tiles: { all: 48, inn: 36, nocode: 12, week: 18, old: 28, back: 7 }, ccs: kn({ DE: 10, RU: 9, NL: 6, KZ: 5, '?': 18 }), srcs: kn({ threads: 12, search: 8, friends: 6, none: 22 }) };
const card = { ...rows[0], pw: false, last_in: ago(200), city: '', mail: { news: true, news_at: ago(200), why: 'profile' }, consent: { ver: '2026-12-06', faith: true, at: ago(200) },
  circles: [{ code: 'A', kind: 'sisters', title: '', owner: false, n: 6, joined: ago(99) }], reports: { dm: 0, chat: 0, posts: 0, stories: 0 }, more: true, device: 'ios', installed: true, remind: true, known: true };
const portrait = { n: 36, src: kn({ threads: 12, search: 8, friends: 6, blog: 4, none: 6 }), cc: kn({ DE: 10, RU: 9, NL: 6, KZ: 5, '?': 6 }), sex: kn({ f: 14, m: 12, '?': 10 }), lang: kn({ ru: 28, en: 7, '?': 1 }), way: { mail: 48, code: 36, nick: 12, circle: 11, old: 28, back: 7 } };
const oldList = { total: 1, counts: { all: 47, new: 9, google: 11, email: 36, news: 14, blocked: 0, guests: 3 }, rows: [{ key: 'a:1', email: 'amina@mail.com', nick: 'amina_k', name: '', city: '', gender: 'f', provider: 'email', created: ago(300), seen: ago(3), news: true, banned: null }] };

(async () => {
  await new Promise((r) => srv.listen(5197, r));
  const b = await chromium.launch();
  const open = async (vp, sql = true, url = '/hq?v=users') => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' }); const calls = [];
    await c.addInitScript(() => { localStorage.setItem('lm.vid', 'testphone1234'); localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })); });
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url().split('/').pop(); let a = {}; try { a = r.request().postDataJSON() || {}; } catch { /* a beacon */ } calls.push([u, a]);
      if (!sql && /lm_hq_(people|person|portrait)|lm_acct_put/.test(u)) return r.fulfill({ status: 404, body: '{}' });
      const body = u === 'lm_hq_people' ? { ...list, rows: rows.filter((x) => (a.p_filter !== 'nocode' || x.step === 'code') && (!a.p_cc || x.country === a.p_cc)) } : u === 'lm_hq_person' ? { ...card, ...(rows.find((x) => x.key === a.p_key) || {}), ...(a.p_key === rows[7].key ? { known: false, device: '', installed: null, remind: false, circles: [] } : {}) }
        : u === 'lm_hq_portrait' ? portrait : u === 'lm_hq_users' ? oldList : u === 'lm_acct_put' ? true : u === 'lm_admin_section' ? { acts: Object.entries({ near_pray: 11, near_quran: 8, near_circle: 5, near_habits: 4, near_path: 2 }).map(([k, n]) => ({ k, u: n })) }
          : u === 'lm_team_me' ? { role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] } : null;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
    const p = await c.newPage(); p.errs = []; p.calls = calls; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto('http://localhost:5197' + url); if (url.startsWith('/hq')) { await p.locator('.hqx-u-row:not(.hd)').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(300); } return p;
  };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const cut = (p) => p.evaluate(() => [...[...document.querySelectorAll('.hqx-u-rows')].filter((e) => e.scrollWidth > e.clientWidth + 1).map(() => 'the table'), ...document.querySelectorAll('.hqx-u-row span')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible' && getComputedStyle(e).display !== 'inline').map((e) => e.textContent));
  const desk = async () => {
    const p = await open({ width: 1400, height: 900 }); const t = await p.locator('.hqx-u').innerText();
    ok(/ПОЛ\s+СТРАНА\s+ЯЗЫК\s+ОТКУДА ПРИШЁЛ\s+ГДЕ ОСТАНОВИЛСЯ\s+БЫЛ/i.test(t) && !/город/i.test(t), 'columns: sex and country apart, no city');
    ok(/Вернулись через неделю\s+7\s+из 28/.test(t) && t.includes('Не ввели код · 12'), 'tiles and filters');
    const r3 = await p.locator('.hqx-u-row:not(.hd)').nth(5).innerText(); ok(/сестра/.test(r3) && /Не ввела код/.test(r3) && /не заходила/.test(r3) && /не знаем/.test(r3), 'never signed in: said honestly');
    ok(await fits(p) && !(await cut(p)).length, 'computer: nothing sticks out ' + (await cut(p))); await p.screenshot({ path: OUT + '1-spisok.png' });
    await p.locator('.hqx-chip', { hasText: 'Не ввели код' }).click(); await p.waitForTimeout(200); ok(await p.locator('.hqx-u-row:not(.hd)').count() === 2, 'the filter works');
    await p.locator('.hqx-chip', { hasText: 'Все' }).first().click(); await p.locator('select[aria-label="Страна"]').selectOption('DE'); await p.waitForTimeout(200);
    ok(await p.locator('.hqx-u-row:not(.hd)').count() === 1 && p.calls.some(([u, a]) => u === 'lm_hq_people' && a.p_cc === 'DE'), 'the country works'); await p.locator('select[aria-label="Страна"]').selectOption('');
    await p.locator('.hqx-chip', { hasText: 'Ещё' }).click(); ok(await p.locator('.hqx-chip', { hasText: 'Гости с ником' }).count() === 1, 'the old filters are under «Ещё»');
    await p.locator('.hqx-u-row:not(.hd)').first().click(); await p.locator('.hqx-u-card .hqx-u-kv').waitFor(); const c = await p.locator('.hqx-u-card').innerText();
    ok(/iPhone, установлено/.test(c) && /✓ Вошла/.test(c) && /✓ Рассылка/.test(c) && /Заблокировать/.test(c) && /какие разделы открывает/.test(c), 'the card'); ok(await fits(p) && !(await cut(p)).length, 'with the card: fits ' + (await cut(p)));
    await p.screenshot({ path: OUT + '2-kartochka.png' });
    await p.locator('.hqx-u-row:not(.hd)').nth(7).click(); await p.waitForTimeout(300); ok(/\? Напоминания/.test(await p.locator('.hqx-u-card').innerText()), 'not known yet: a question mark');
    await p.locator('button', { hasText: 'Портрет аудитории' }).click(); await p.locator('.hqx-st-grid').waitFor(); await p.waitForTimeout(300); const g = await p.locator('.hqx-u').innerText();
    ok(/Молиться вовремя\s+11/.test(g) && /Оставили почту\s+48/.test(g) && !/@|amina/.test(g), 'the portrait names nobody'); ok(await fits(p) && !p.errs.length, 'fits, no errors ' + p.errs); await p.screenshot({ path: OUT + '3-portret.png' });
  };
  const phone = async () => {
    const p = await open({ width: 390, height: 844 }); ok(await fits(p), 'phone: fits'); await p.screenshot({ path: OUT + '4-telefon.png', fullPage: true });
    ok((await p.locator('.hqx-u-row:not(.hd)').first().innerText()).includes('сестра · 🇩🇪 Германия · RU · Threads'), 'phone: one line');
    await p.locator('.hqx-u-row:not(.hd)').first().click(); await p.locator('.hqx-sheet .hqx-u-kv').waitFor(); ok(await fits(p) && !p.errs.length, 'phone: the card'); await p.screenshot({ path: OUT + '5-telefon-kartochka.png' });
    for (const w of [760, 1000, 1100, 1240]) { const x = await open({ width: w, height: 800 }); if (w >= 1100) { ok(!(await cut(x)).length, `${w}: fits ` + (await cut(x))); await x.locator('.hqx-u-row:not(.hd)').first().click(); await x.locator('.hqx-u-side .hqx-u-kv').waitFor(); } ok(await fits(x) && !(await cut(x)).length, `${w}: fits ` + (await cut(x))); if (w === 1100) await x.screenshot({ path: OUT + '8-1100.png' }); }
    const m = await open({ width: 820, height: 1100 }); ok(await fits(m) && !(await cut(m)).length, 'tablet: fits ' + (await cut(m))); await m.screenshot({ path: OUT + '6-planshet.png' });
  };
  const before = async () => {
    const p = await open({ width: 1280, height: 800 }, false); const t = await p.locator('.hqx-u').innerText();
    ok(/сестра/.test(t) && /ПОЛ/i.test(t) && !/город|портрет/i.test(t) && await p.locator('.hqx-st-tile').count() === 0 && !p.errs.length, 'before the SQL: the old list, «Пол» instead of «Город»'); await p.screenshot({ path: OUT + '7-do-sql.png' });
  };
  const app = async () => {
    const p = await open({ width: 390, height: 844 }, true, '/app/'); await p.waitForTimeout(11500); const s = p.calls.filter(([u]) => u === 'lm_acct_put');
    ok(s.length === 1 && s[0][1].p_vid === 'testphone1234' && s[0][1].p_device === 'desktop' && Object.keys(s[0][1]).length === 6, 'the app sends six facts, once');
    await p.reload(); await p.waitForTimeout(11500); ok(p.calls.filter(([u]) => u === 'lm_acct_put').length === 1, 'not again the same day'); ok(!p.errs.length, 'app: no errors ' + p.errs);
  };
  await Promise.all([desk(), phone(), before(), app()]);
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
