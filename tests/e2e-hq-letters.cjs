// Штаб → «Аналитика» → «Письма»: the Friday letter waits for the owner, can be edited, sent, skipped; before the SQL
// only the test letters are there. The server is faked. Run: npm run build, then node tests/e2e-hq-letters.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'hq-letters') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const day = (i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
const kn = (o) => Object.entries(o).map(([k, n]) => ({ k, n }));
const st = { from: day(6), days: 7, ccs: null, super: true, mine: null, visitors: 110, visitors_prev: 80, app: 64, new_visitors: 90, returning: 21, active7: 64, accounts: 12, accounts_prev: 6, accounts_total: 42, mails: 9, guests_total: 20, news_total: 7,
  series: [54, 52].map((v, i) => ({ d: day(1 - i), v, l: v - 10, s: i })), countries: [{ k: 'DE', n: 26, l: 22 }], cities: kn({ 'Berlin, DE': 9 }), refs: kn({ direct: 40 }), devices: kn({ mobile: 95 }), langs: kn({ ru: 80 }), sections: kn({ quran: 20 }), services: kn({ prayer: 18 }) };

(async () => {
  const { fridayDraft } = await import('../api/_letters.js');
  await new Promise((r) => srv.listen(5197, r));
  const b = await chromium.launch();
  const open = async (list, vp) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' }); const calls = [];
    await c.addInitScript(() => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })));
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url(); let body = null;
      if (u.endsWith('lm_hq_stats')) body = st; else if (u.endsWith('lm_team_me')) body = { role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] };
      else if (u.includes('mail=test')) { calls.push('test'); body = { sent: 3 }; }
      else if (u.endsWith('lm_admin_letters')) { if (!list) return r.fulfill({ status: 404, json: {} }); const q = JSON.parse(r.request().postData() || '{}');
        if (q.p_act) { calls.push(q); const it = list.find((x) => x.day === q.p_day); if (q.p_act !== 'save') it.st = q.p_act; if (q.p_d) it.d = q.p_d; } body = { list, week: 4, month: 10, ram: 3, stopped: 1 }; }
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
    const p = await c.newPage(); p.errs = []; p.calls = calls; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('dialog', (d) => d.accept());
    await p.goto('http://localhost:5197/hq?v=stats'); await p.locator('.hqx-st-tiles').waitFor({ timeout: 15000 }); await p.waitForTimeout(600); return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const F = day(-3);
  let p = await open([{ day: F, d: fridayDraft('2027-01-08'), st: 'wait', sent: 0 }], { width: 360, height: 800 }); const card = p.locator('.hqx-st-card.hqx-lt'); const btn = (t) => card.locator('button', { hasText: t });
  ok(/ждёт твоего решения/.test(await card.innerText()), 'waits for the owner'); await card.screenshot({ path: OUT + '1-wait.png' });
  await btn('По-английски').click(); ok(!/[А-Яа-я]/.test((await card.locator('.hqx-lt-c b').allInnerTexts()).join('')), 'the English text'); await btn('По-русски').click();
  await btn('Изменить текст').click(); await card.locator('textarea').nth(2).fill('Позвони маме'); await card.screenshot({ path: OUT + '2-edit.png' }); await btn('Сохранить текст').click(); await p.waitForTimeout(300);
  ok(p.calls[0].p_act === 'save' && p.calls[0].p_d.ru.deed === 'Позвони маме' && p.calls[0].p_d.en.deed !== 'Позвони маме' && p.calls[0].p_day === F, 'the edit is saved');
  await btn('Отправить в пятницу').click(); await p.waitForTimeout(300); ok(p.calls[1].p_act === 'ok' && /уйдёт в 9:00/.test(await card.innerText()), 'approved'); await card.screenshot({ path: OUT + '3-ok.png' });
  await btn('Отменить отправку').click(); await p.waitForTimeout(300); await btn('не отправлять').click(); await p.waitForTimeout(300); ok(/не отправляем/.test(await card.innerText()), 'skipped');
  await btn('пробные').click(); await p.waitForTimeout(300); ok(p.calls.at(-1) === 'test' && /Отправлено писем: 3/.test(await card.innerText()), 'test letters'); ok(await wide(p) && !p.errs.length, 'phone: fits, no errors ' + p.errs);
  p = await open([{ day: F, d: fridayDraft('2027-01-01'), st: 'wait', sent: 0 }], { width: 360, height: 800 }); { const c = p.locator('.hqx-st-card.hqx-lt'); ok(/Три новинки месяца/.test(await c.innerText()) && /Сира/.test(await c.innerText()) && await c.locator('.hqx-lt-c').count() === 4, 'the first Friday: what is new'); await c.screenshot({ path: OUT + '4-month.png' });
    await c.locator('button', { hasText: 'Изменить текст' }).click(); ok(await c.locator('textarea').count() === 9, 'nine fields'); await c.locator('textarea').nth(1).fill('Новая игра'); await c.locator('button', { hasText: 'Сохранить текст' }).click(); await p.waitForTimeout(300); const s = p.calls.find((x) => x.p_act === 'save')?.p_d; ok(s.ru.n1 === 'Новая игра' && s.ru.u1 === '/sira' && s.m === 1 && await wide(p) && !p.errs.length, 'the edit keeps the links'); }
  { const E = day(-4); p = await open([{ day: E, d: fridayDraft('2027-02-27'), st: 'wait', sent: 0 }, { day: F, d: fridayDraft('2027-01-08'), st: 'ok', sent: 2 }], { width: 360, height: 800 }); const c = p.locator('.hqx-lt .hqx-lt'); ok(await c.count() === 2 && /Пятница/.test(await c.nth(0).innerText()) && /Последние десять ночей/.test(await c.nth(1).innerText()), 'a letter of Ramadan next to the Friday one'); await p.locator('.hqx-st-card.hqx-lt').screenshot({ path: OUT + '5-ramadan.png' });
    await c.nth(1).locator('button', { hasText: /^Отправить/ }).click(); await p.waitForTimeout(300); const s = p.calls.at(-1); ok(s.p_day === E && s.p_act === 'ok' && s.p_d.r === 'ten' && /уйдёт в 12:00/.test(await c.nth(1).innerText()) && await wide(p) && !p.errs.length, 'sends that very letter'); }
  p = await open([{ day: F, d: fridayDraft('2027-03-09'), st: 'wait', sent: 0 }], { width: 390, height: 844 }); ok(/когда Ид объявят/.test(await p.locator('.hqx-st-card.hqx-lt').innerText()), 'Eid: only when it is announced');
  p = await open([], { width: 1280, height: 850 }); ok(/в четверг в 10:00/.test(await p.locator('.hqx-lt').innerText()), 'no letter yet'); ok(await wide(p) && !p.errs.length, 'laptop');
  p = await open(null, { width: 390, height: 844 }); ok(/ещё не включена/.test(await p.locator('.hqx-lt').innerText()) && await p.locator('.hqx-lt button').count() === 1 && !p.errs.length, 'before the SQL: only the test letters');
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
