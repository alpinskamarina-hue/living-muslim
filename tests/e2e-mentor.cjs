// «Наставник» for all services (30.12.2026): choosing by words, questions, the plan by prayers, a tick by itself, one phrase that changes the
// plan and «Отменить», the line inside a service, the room in «Штаб». The server is faked. Run: npm run build, then node tests/e2e-mentor.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'mentor') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const day = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(Date.now() + n * 864e5);
const plan = { goal: 'Умра в марте и 20 аятов в день', hello: 'План готов. Начнём спокойно: сегодня три дела.', review: [], changes: [], left: 49, days: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ d: day(n), items: [
  { id: `${n}q`, dir: 'quran', t: 'Аль-Кахф, 10 аятов', at: 'fajr', go: 'quran', min: 10 }, { id: `${n}u`, dir: 'umrah', t: 'Талбия: выучить первую строку', at: 'dhuhr', go: 'umrah_rites', min: 5 }, { id: `${n}b`, dir: 'books', t: 'Глава 3, до страницы 48', at: 'isha', go: 'books', min: 15 }] })) };
const chat = { text: 'Выздоравливай. Сегодня оставил только слушать Коран, остальное перенёс.', left: 48, marks: [], add: [], remember: ['Болеет с сегодняшнего дня'], quick: ['Спасибо'], drop: ['0b'], edits: [{ id: '0u', t: 'Талбия: выучить первую строку', day: day(2), at: 'dhuhr', go: 'umrah_rites', min: 5 }, { id: '0q', t: 'Послушать Аль-Кахф, 5 минут', at: 'isha', go: 'quran', min: 5 }] };
const sum = (p) => ({ from: day(-1), to: day(-1), n: 0, plans: 0, sad: 0, q: 0, bad: 0, none: 0, danger: 0, dirs: [], ...p });
const hq = { since: day(-9), today: sum(), yday: sum({ n: 7, plans: 3, q: 21, bad: 1, dirs: [{ d: 'quran', n: 3 }, { d: 'umrah', n: 2 }, { d: 'books', n: 1 }] }), week: sum({ n: 19 }), silent: null, probe: { at: new Date().toISOString(), ok: true, plan: true, chat: true, push: true }, marks: [{ id: '1', day: day(-1), res: 'weak', q: 'Как перенести дело на завтра?', note: 'Ответил общими словами.', st: 'task' }] };
const state = { version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, quran: { surah: 18, ayah: 10 }, umrah: { mode: 'self', from: day(70), to: day(80), prep: ['x'] }, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: 'Али', me: 'm', path: 'steady', onboarded: true } };
(async () => {
  await new Promise((r) => srv.listen(5241, r));
  const b = await chromium.launch(); const sent = [];
  const open = async ({ url = '/app/?go=mentor', lang = 'ru', dark = false, vp = { width: 390, height: 844 }, extra = {}, owner = false } = {}) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' });
    await c.addInitScript(([st, dark, lang]) => { const s = localStorage; if (s.getItem('qadam.v1')) return; s.setItem('qadam.v1', st); s.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'a@test.dev', name: 'Али' } }));
      s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.lang', lang); s.setItem('lm.theme', dark ? 'dark' : 'light'); }, [JSON.stringify({ ...state, ...extra, settings: { ...state.settings, theme: dark ? 'dark' : 'light', name: lang === 'en' ? 'Ali' : 'Али' } }), dark, lang]);
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url(); const js = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (u.includes('/api/ask')) { const q = r.request().postDataJSON(); sent.push(q); return js(q.op === 'mentor' ? (q.kind === 'plan' ? plan : chat) : {}); }
      if (u.endsWith('lm_admin_mt')) return js(hq);
      if (owner && u.endsWith('lm_is_admin')) return js(true); if (owner && u.endsWith('lm_team_me')) return js({ role: 'super', tools: [] });
      return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
    const p = await c.newPage(); p.errs = []; p.setDefaultTimeout(9000); p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto('http://localhost:5241' + url); return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const shot = (p, n, full = true) => p.screenshot({ path: `${OUT}${n}.png`, fullPage: full });
  const walk = async (dark, w) => {
    const k = `${dark ? 'dark' : 'light'}-${w}`; const p = await open({ dark, vp: { width: w, height: 844 } });
    await p.locator('.mn-tiles').first().waitFor(); ok(!(await p.locator('.ai-fab').isVisible().catch(() => false)), `${k}: nothing over the main button`); ok((await p.locator('.mn-tiles button').count()) === 15, `${k}: 15 services`);
    await p.locator('.mn-in input, .mn-in textarea').first().fill('Хочу в умру, читать Коран и дочитать книгу'); await p.waitForTimeout(700);
    ok((await p.locator('.mn-tiles button.on').count()) === 3, `${k}: own words choose three services`, await p.locator('.mn-tiles button.on').allInnerTexts()); ok(await wide(p) <= 0, `${k}: fits`); await shot(p, `1-choose-${k}`);
    await p.locator('.mn-foot .svs-b1').click(); await p.locator('.mn-sees').waitFor(); const see = await p.locator('.mn-sees').innerText(); ok(/аль-Кахф, аят 10/.test(see) && /до вылета дней: 70/.test(see), `${k}: it sees what is there`, see);
    await p.locator('.mn-q .mn-qr button').first().click(); ok(await wide(p) <= 0, `${k}: questions fit`); await shot(p, `2-questions-${k}`);
    await p.getByRole('button', { name: 'Составить план' }).click(); await p.locator('.mn-task').first().waitFor();
    ok((await p.locator('.mn-task').count()) === 3 && (await p.locator('.mn-slot').count()) === 3, `${k}: today by the prayers`); ok(await wide(p) <= 0, `${k}: today fits`); await shot(p, `3-today-${k}`);
    await p.locator('.mn-chat ~ form input, form.mn-in textarea, form.mn-in input').last().fill('Я заболел'); await p.getByRole('button', { name: 'Отправить' }).click(); await p.locator('.mn-chg').waitFor();
    ok((await p.locator('.mn-chl').count()) === 3 && (await p.locator('.mn-task').count()) === 1, `${k}: one phrase changes three services`); await p.waitForTimeout(400); await shot(p, `4-changed-${k}`);
    await p.locator('.mn-chg').getByRole('button', { name: 'Отменить' }).click(); ok((await p.locator('.mn-task').count()) === 3, `${k}: «Отменить» brings it back`);
    await p.locator('.mn-tabs button').nth(1).click(); await p.locator('.mn-day').first().waitFor(); ok((await p.locator('.mn-day').count()) === 7 && await wide(p) <= 0, `${k}: the week`); await shot(p, `5-week-${k}`);
    await p.locator('.mn-tabs button').nth(2).click(); await p.locator('.mn-set').waitFor(); ok(await wide(p) <= 0, `${k}: settings fit`); await shot(p, `6-settings-${k}`);
    await p.locator('.mn-tabs button').nth(0).click(); await p.locator('.mn-task', { hasText: 'Аль-Кахф' }).getByRole('button', { name: 'Открыть' }).click(); await p.locator('.mn-strip').waitFor();
    ok(/Аль-Кахф, 10 аятов/.test(await p.locator('.mn-strip').innerText()), `${k}: «Открыть» leads to the Quran, the line is there`); ok(await wide(p) <= 0, `${k}: the line fits`); await shot(p, `7-strip-${k}`, false);
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('qadam.v1')); window.__q = s.mentor?.snap; });
    await p.locator('.mn-strip').click(); await p.locator('.mn-task').first().waitFor(); ok(true, `${k}: the line leads back to the plan`);
    // ayahs were read: the state moves, the tick comes by itself after opening again
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('qadam.v1')); s.quran = { ...s.quran, surah: 18, ayah: 20 }; Object.defineProperty(window, '__s', { value: JSON.stringify(s) }); });
    const saved = await p.evaluate(() => window.__s); ok(JSON.parse(saved).mentor?.snap?.d === day(0), `${k}: the picture of the morning is kept`);
    ok(!p.errs.length, `${k}: no errors`, p.errs); await p.context().close();
    const q = await open({ dark, vp: { width: w, height: 844 }, extra: JSON.parse(saved) }); await q.locator('.mn-task.ok, .mn-task').first().waitFor(); await q.waitForTimeout(500);
    ok((await q.locator('.mn-tick[aria-pressed="true"]').count()) === 1, `${k}: the tick comes by itself`); await shot(q, `8-auto-${k}`); await q.context().close();
  };
  const en = async () => { const p = await open({ lang: 'en' }); await p.locator('.mn-tiles').first().waitFor(); await p.locator('.mn-tiles button').nth(0).click(); let t = await p.locator('body').innerText(); await p.locator('.mn-foot .svs-b1').click(); await p.locator('.mn-q').first().waitFor(); t += await p.locator('body').innerText();
    ok(!/[а-яё]/i.test(t), 'English: no Russian words', (t.match(/[^\n]*[а-яё][^\n]*/gi) || []).slice(0, 5)); await shot(p, '9-en'); await p.context().close(); };
  const room = async () => { const p = await open({ url: '/hq?agent=mentor', owner: true }); await p.locator('.amt-tech').waitFor(); const t = await p.locator('body').innerText();
    ok(['Техника: смотрит Хаким', 'Что выбирают', 'Как перенести дело на завтра?', 'Claude исправляет'].every((x) => t.includes(x)), 'the room of the Mentor in «Штаб»', t.slice(0, 900)); ok(await p.locator('.amt-tech').evaluate((e) => e.getBoundingClientRect().right <= innerWidth) && !p.errs.length, 'it fits, no errors', p.errs); await shot(p, '10-hq'); await p.context().close(); };
  const R = await Promise.allSettled([walk(false, 390), walk(true, 390), walk(false, 360), en(), room()]);
  for (const x of R) if (x.status === 'rejected') ok(false, String(x.reason?.message || x.reason).slice(0, 500));
  const pl = sent.find((x) => x.kind === 'plan'); ok(pl && pl.dirs?.join() === 'umrah,quran,books' && pl.ask?.length === 1 && pl.wish?.includes('умру') && !JSON.stringify(pl).includes('a@test.dev'), 'the server gets the choice, the answers and the words', pl);
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
