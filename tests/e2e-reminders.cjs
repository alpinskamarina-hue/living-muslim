// The first opening from the icon, «Напомнить тебе?» after the first marked prayer, how often, Профиль → Напоминания (src/components/RemindAsk.tsx).
// The push service is a stub; every call to the server is answered here. npm run build; node tests/e2e-reminders.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const OUT = process.env.OUT || __dirname + '/shots/reminders/'; fs.mkdirSync(OUT, { recursive: true });
const DIST = path.join(__dirname, '../dist'), PORT = Number(process.env.PORT) || 5211, BASE = `http://localhost:${PORT}`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const ok = (c, m) => { if (!c) throw new Error('✗ ' + m); console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = http.createServer((q, r) => { let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } }); }).listen(PORT);

async function phone(br, { lang = 'ru', theme = 'light', me = 'm', ios = false, app = false, name, days = { '2026-12-25': { fajr: 'ontime' } }, at = '2026-12-25T09:20:00Z', width = 390 } = {}) {
  const c = await br.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, hasTouch: true, locale: lang === 'en' ? 'en-US' : 'ru-RU', timezoneId: 'Europe/Moscow', serviceWorkers: 'block',
    userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' : 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36' });
  const saved = [];
  await c.route((u) => u.hostname !== 'localhost', (rt) => {
    const u = rt.request().url();
    if (/lm_push_save/.test(u)) saved.push(JSON.parse(rt.request().postData()));
    if (/rpc\/lm_tg_/.test(u)) { const b = JSON.parse(rt.request().postData()); (c.tg ??= []).push([u.split('/').pop(), b]); if (/off$/.test(u)) c.tgOn = false; const over = c.tgOver && !b.p_ack ? c.tgOver : {}; if (b.p_ack) c.tgOver = null; return rt.fulfill({ json: /off$/.test(u) ? true : { on: Boolean(c.tgOn), over } }); }
    if (/rpc\/lm_mail_(remind|me)/.test(u)) { const b = JSON.parse(rt.request().postData() || '{}'); (c.mail ??= []).push(b.p ?? null); if (typeof b.p?.on === 'boolean') c.mailOn = b.p.on; return rt.fulfill(c.mailBad ? { status: 500, json: {} } : { json: { news: false, remind: Boolean(c.mailOn), back: true } }); }
    if (/rpc\/lm_push_known/.test(u)) return rt.fulfill({ json: true });
    if (/lm_use/.test(u)) (c.usage ??= []).push(rt.request().postData());
    if (/supabase/.test(u)) return rt.fulfill({ json: null });
    return rt.abort();
  });
  if (app) await c.addInitScript(() => { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q)); });
  await c.addInitScript(([st, ios]) => {
    if (!localStorage.getItem('t.init')) {
      localStorage.setItem('t.init', '1');
      const two = Date.parse('2026-12-23T09:00:00Z');
      localStorage.setItem('lm.ask', JSON.stringify({ first: two, last: Date.parse('2026-12-24T09:00:00Z') }));
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.gdpr', '0'); localStorage.setItem('lm.nudge', JSON.stringify({ asked: [Date.parse('2026-12-24T09:00:00Z')], later: {}, no: ['nick', 'acct', 'city', 'news', 'install'] }));
      localStorage.setItem('qadam.v1', JSON.stringify(st));
    }
    let sub = null, perm = 'default';
    const mk = () => ({ endpoint: 'https://push/1', toJSON: () => ({ endpoint: 'https://push/1', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => { sub = null; return true; } });
    const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => (sub = mk()) }, addEventListener() {}, update: async () => {}, showNotification: async (t, o) => { (window.__shown ??= []).push([t, o.body, o.tag]); } };
    if (ios) { delete window.PushManager; delete window.Notification; }
    else {
      Object.defineProperty(window, 'Notification', { value: { get permission() { return perm; }, requestPermission: async () => (perm = window.__deny ? 'denied' : window.__close ? 'default' : 'granted') }, configurable: true });
      window.PushManager = window.PushManager || function () {};
      Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, removeEventListener() {}, controller: null }, configurable: true });
    }
  }, [{ version: 1, habits: [{ id: 'h1', action: 'Коран, 1 страница', min: '1 аят', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-12-01' }], log: {}, hard: {}, notes: {}, prayers: days, quran: { surah: 18, ayah: 11, translation: true, size: 1 }, settings: { place: lang === 'en' ? 'Kazan' : 'Казань', placeBy: 'me', lat: 55.79, lng: 49.12, method: 'MuslimWorldLeague', madhab: 'hanafi', name: 'Тимур', me, lang, theme, path: 'steady' } }, ios]);
  const p = await c.newPage(); await p.clock.setFixedTime(new Date(at)); p.saved = saved; p.ctx = c; p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  return p;
}
module.exports = { phone, srv, BASE, OUT, ok, wait, chromium };
const SHEET = '.rmd-sheet';
const mark = async (p, n = 1) => { await p.locator('.dl-dot').nth(n).click(); await wait(2200); };
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
const acts = (p) => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('lm.use.q') || '{}')).join(' '));
const open = async (br, o, q = '') => { const p = await phone(br, o); await p.goto(BASE + '/app/' + q); await p.locator('nav button').first().waitFor({ timeout: 15000 }); await wait(2500); return p; };
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });

const toPage = async (p) => {
  await p.locator('.me-btn').first().click(); await wait(1200);
  await p.locator('button', { hasText: 'Открыть профиль' }).click(); await wait(1200); await p.locator('.menu-row', { hasText: 'Настройки' }).click(); await wait(800); await p.locator('.menu-row', { hasText: 'Уведомления' }).first().click(); await wait(900);
};
const T = {
  async main(br) {
    const p = await open(br, {});
    ok(await p.locator(SHEET).count() === 0, 'nothing on opening');
    await mark(p);
    ok(await p.locator(SHEET + ' h3').innerText() === 'Напомнить тебе об Асре?', 'after the marked prayer: about the next one');
    await shot(p, '1-ask');
    await p.locator('button.rmd-opt').first().click(); await p.locator('.rmd-set').waitFor();
    let st = await state(p);
    ok(st.settings.reminders.on && /^2026-12-25T/.test(st.settings.reminders.since) && st.settings.reminders.azkar, 'on, with the date of consent and the adhkar');
    ok(await p.locator('.rmd-set input:checked').count() === 4, 'the ready set is on'); await p.waitForFunction(() => window.__shown);
    const [t, body, tag] = (await p.evaluate(() => window.__shown))[0]; ok(/^Ас-саляму алейкум/.test(t) && /^Всё работает\. Следующее напоминание: Аср, 13:2\d\.$/.test(body) && tag === 'welcome', 'the greeting comes at once: ' + body);
    await wait(300); await shot(p, '2-done');
    await p.locator('.rmd-set .rmd-row', { hasText: 'Азкары' }).click();
    await p.locator('.rmd-sheet .pri-btn').click(); await wait(2500);
    ok((await state(p)).settings.reminders.azkar === false, 'the adhkar are switched off right there');
    const last = p.saved.at(-1).p_prefs;
    ok(last.azkar === false && last.prayers.length === 5 && last.city === 'Казань' && last.ainame === 'Юсуф' && last.seen === '2026-12-25' && last.ok && last.back && last.friday, 'the server gets the choice');
    ok(last.tips.length > 8 && last.tips[0] === 'c_habits' && last.tips[1] === 'c_quran', 'topics as codes');
    ok(!/страница|1 аят/.test(JSON.stringify(last)), 'no habit names leave the phone');
    ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async first(br) {
    const p = await open(br, { app: true, days: {}, name: 'Тимур' }); await p.locator('.fr').waitFor(); await wait(400); await shot(p, '20-first');
    ok(await p.locator('.fr li').count() === 3 && /Время Асра/.test(await p.locator('.fr li').first().innerText()), 'from the icon: the screen at once, no prayer marked');
    ok(await p.evaluate(() => { const b = document.querySelector('.fr .pri-btn').getBoundingClientRect(); return b.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }), 'the button is in sight');
    await p.evaluate(() => { window.__close = true; }); await p.locator('.fr .pri-btn').click(); await wait(400);
    ok(await p.locator('.fr').count() === 1 && !p.saved.length, 'the question of the phone closed without an answer: tap again');
    await p.evaluate(() => { window.__close = false; }); await p.locator('.fr .pri-btn').click(); await p.locator('.rmd-set').waitFor(); await wait(400); await shot(p, '21-first-done');
    ok(p.saved.at(-1).p_prefs.azkar === true && (await p.evaluate(() => window.__shown))[0][0] === 'Ас-саляму алейкум, Тимур!', 'on, greeted by name');
    await p.locator('.rmd-sheet .pri-btn').click(); await p.reload(); await wait(5000); ok(await p.locator('.fr').count() === 0, 'never again'); ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async firstno(br) {
    const p = await open(br, { app: true, days: {}, me: 'f', theme: 'dark' }); await p.locator('.fr').waitFor(); await wait(400); await shot(p, '22-first-sister-dark');
    await p.locator('.fr .em-later').click(); await p.locator('.sp-mail').waitFor(); await p.locator('.em-later').click(); await p.clock.setFixedTime(new Date('2026-12-27T09:20:00Z')); await p.reload(); await wait(5000); ok(await p.locator('.fr').count() === 0, '«Не сейчас»: the screen does not come back');
    await mark(p, 0); await p.locator('.sis-opt', { hasText: 'Вовремя' }).click(); await wait(2200); ok(await p.locator(SHEET).count() === 0, 'day 2: silence');
    await p.clock.setFixedTime(new Date('2026-12-29T09:20:00Z')); await p.reload(); await wait(4500); await mark(p, 0); await p.locator('.sis-opt', { hasText: 'Вовремя' }).click(); await wait(2200); ok(await p.locator(SHEET).count() === 1, 'after 3 days once more, at a marked prayer');
  },
  async firstdeny(br) {
    const p = await open(br, { app: true, days: {}, lang: 'en', width: 340 }); await p.evaluate(() => localStorage.setItem('lm.lang', 'en')); await p.locator('.fr').waitFor(); await wait(300); await shot(p, '23-first-en');
    ok(!/[А-Яа-я]/.test((await p.locator('.fr').innerText())), 'English'); await p.evaluate(() => { window.__deny = true; }); await p.locator('.fr .pri-btn').click(); await p.locator(SHEET + ' .rt-steps').waitFor(); await wait(300); await shot(p, '24-denied-en');
    ok(/App info/.test(await p.locator(SHEET).innerText()) && !/[А-Яа-я]/.test(await p.locator(SHEET).innerText()) && !p.saved.length, 'refused by the phone: where to allow it, and Telegram');
    const q = await open(br, { app: true, days: {} }, '?go=remind'); await wait(2500); ok(await q.locator('.fr').count() === 0, 'opened by a link: not now'); const w = await open(br, { days: {} }); await wait(2500); ok(await w.locator('.fr').count() === 0, 'in a browser: no screen');
  },
  async later(br) {
    const p = await open(br, {});
    await mark(p); await p.locator(SHEET + ' .em-later').click(); await wait(300);
    await mark(p, 1); await mark(p, 1); await mark(p, 1);
    ok(await p.locator(SHEET).count() === 0, '«Не сейчас»: not again today');
    await p.clock.setFixedTime(new Date('2026-12-29T09:20:00Z')); await p.reload(); await wait(4000);
    await p.locator('button', { hasText: 'Продолжить' }).click({ timeout: 1500 }).catch(() => {}); await wait(500); await mark(p, 1); // «Рады тебе снова» stands first
    ok(await p.locator(SHEET).count() === 1, 'once more after 3 days'); await p.locator(SHEET + ' .em-later').click();
    await p.clock.setFixedTime(new Date('2027-02-03T09:20:00Z')); await p.reload(); await wait(4000); await p.locator('button', { hasText: 'Продолжить' }).click({ timeout: 1500 }).catch(() => {}); await wait(500); await mark(p, 1);
    ok(await p.locator(SHEET).count() === 0, 'after the second «Не сейчас» never');
  },
  async denied(br) {
    const p = await open(br, {}); await p.evaluate(() => { window.__deny = true; }); await mark(p); await p.locator('button.rmd-opt').first().click(); await wait(500);
    ok(/не разрешил/.test(await p.locator(SHEET + ' h3').innerText()) && await p.locator(SHEET + ' .rt-steps li').count() === 3 && !(await state(p)).settings.reminders?.on, 'refused by the phone: says so, stays off');
  },
  async ios(br) {
    const p = await open(br, { ios: true }); await mark(p); await p.locator('button.rmd-opt').first().click(); await wait(400); await shot(p, '3-iphone');
    ok(await p.locator(SHEET + ' .rt-steps li').count() === 3 && !p.saved.length, 'iPhone without the icon: how to install, nothing promised');
  },
  async sister(br) {
    const p = await open(br, { me: 'f', theme: 'dark' }); await mark(p); await p.locator('.sis-opt', { hasText: 'Вовремя' }).click(); await wait(2200); await shot(p, '4-sister-dark');
    ok(await p.locator(SHEET).count() === 1, 'sister, dark theme');
  },
  async en(br) {
    const p = await open(br, { lang: 'en', width: 340 }); await p.evaluate(() => { localStorage.setItem('lm.lang', 'en'); }); await mark(p);
    const t = await p.locator(SHEET).innerText(); ok(!/[А-Яа-я]/.test(t), 'English: ' + t.slice(0, 60)); await p.locator('button.rmd-opt').first().click(); await wait(600); await shot(p, '5-en');
    ok(!/[А-Яа-я]/.test(await p.locator(SHEET).innerText()), 'English, the second step');
  },
  async page(br) {
    const p = await open(br, {});
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('qadam.v1')); s.settings.reminders = { on: false, prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], before: 0, muhasaba: '' }; localStorage.setItem('qadam.v1', JSON.stringify(s)); });
    await p.goto(BASE + '/app/?go=to&s=quran&from=tip'); await wait(3500);
    ok(/Коран/.test(await p.locator('body').innerText()) && !/from=|go=/.test(p.url()), 'the notification about the Quran opens the Quran, the address is clean');
    ok(/push\|tap_tip/.test(await acts(p)), 'the return is counted');
    await p.goto(BASE + '/app/'); await wait(3000); await p.locator('.me-btn').first().click(); await wait(1200);
    await p.locator('button', { hasText: 'Открыть профиль' }).click(); await wait(1200); await p.locator('.menu-row', { hasText: 'Настройки' }).click(); await wait(800); await p.locator('.menu-row', { hasText: 'Уведомления' }).first().click(); await wait(900);
    const sw = (t) => p.locator('.rmd-row', { hasText: t }).locator('input');
    await p.locator('.rmd-row', { hasText: 'На этот телефон' }).click(); await wait(600);
    ok(await sw('На этот телефон').isChecked(), 'the phone switch turns it on');
    await p.screenshot({ path: OUT + '6-page.png', fullPage: true });
    await p.locator('.rmd-freq button', { hasText: 'По пятницам' }).click(); await wait(300);
    ok(await sw(/^Время намаза/).isDisabled() && !(await sw('Если меня давно нет').isChecked()) && await sw('Польза в пятницу').isChecked(), 'Fridays only: the rest is off and says why');
    await p.locator('.rmd-freq button', { hasText: 'Каждый намаз' }).click(); await p.locator('.rmd-row', { hasText: /^Время намаза/ }).click(); await wait(300);
    ok((await state(p)).settings.reminders.prayers.length === 0, 'prayer times off'); await p.locator('.rmd-row', { hasText: /^Время намаза/ }).click();
    await p.locator('.rmd-more summary').click(); await wait(300); ok(await p.locator('.chips5 button').count() === 5, 'fine-tuning is kept');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    await p.locator('.rmd-row', { hasText: 'На этот телефон' }).click(); await wait(500);
    ok(!(await state(p)).settings.reminders.on, 'and off again'); ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async tg(br) {
    const p = await open(br, {}); await mark(p);
    const a = p.locator(SHEET + ' a.rmd-opt'); await wait(300);
    ok(/^https:\/\/t\.me\/Living_muslim_bot\?start=rm[0-9a-f]{32}$/.test(await a.getAttribute('href')), 'a link to the bot'); await shot(p, '7-tg-ask');
    const key = await p.evaluate(() => JSON.parse(localStorage.getItem('lm.tg')).k); ok(!(await a.getAttribute('href')).includes(key), 'the key itself stays here');
    await a.click(); await p.locator('.rmd-wait').waitFor(); await shot(p, '8-tg-wait');
    const s = p.ctx.tg.find((x) => x[0] === 'lm_tg_save')[1].p_prefs; ok(s.city === 'Казань' && s.ainame === 'Юсуф' && s.adhan === null && !/страница/.test(JSON.stringify(s)), 'the server gets the city and the name, no habit names');
    p.ctx.tgOn = true; await p.locator('.rmd-freq').waitFor({ timeout: 8000 }); ok(true, '«Старт» is noticed by itself');
    await p.locator('.rmd-freq button', { hasText: 'Раз в день' }).click(); await p.locator('.rmd-sheet .pri-btn').click(); await wait(2500);
    const st = (await state(p)).settings.reminders; ok(!st.on && st.freq === 'day', 'notifications of the phone stay off');
    ok(p.ctx.tg.filter((x) => x[0] === 'lm_tg_save').pop()[1].p_prefs.freq === 'day', 'once a day reaches Telegram');
    p.ctx.tgOver = { freq: 'fri', courses: false, evil: 1 }; await p.reload(); await wait(6000);
    const r2 = (await state(p)).settings.reminders; ok(r2.freq === 'fri' && r2.courses === false && !('evil' in r2), 'what was said to the bot comes back here'); ok(!p.ctx.tgOver, 'and is taken over once');
    await toPage(p); ok(await p.locator('.rmd-row', { hasText: 'Telegram' }).locator('input').isChecked(), 'connected in the settings'); await p.screenshot({ path: OUT + '9-tg-page.png', fullPage: true });
    await p.locator('.rmd-row', { hasText: 'Telegram' }).click(); await p.locator('.rmd-go').waitFor(); ok(p.ctx.tg.some((x) => x[0] === 'lm_tg_off') && !(await p.evaluate(() => JSON.parse(localStorage.getItem('lm.tg') || '{}').on)), 'switched off, the server forgets the chat');
    await p.screenshot({ path: OUT + '10-tg-off.png' }); ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async way(br) {
    const p = await open(br, {}, '?go=pings'); await shot(p, '13-pings');
    await p.locator('.rmd-to').click(); await wait(800); ok(await p.locator('.rmd-freq').count() === 1 && await p.locator('.rmd-go').count() === 1, 'from the list of reminders to «Куда»');
    const q = await open(br, {}, '?go=remind'); ok(await q.locator('.rmd-go').count() === 1, 'a direct link opens it'); ok(!p.errs.length && !q.errs.length, 'no errors');
  },
  async mail(br) {
    const sign = (p) => p.addInitScript(() => { if (!localStorage.getItem('t.auth')) { localStorage.setItem('t.auth', '1'); localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_at: Date.now() + 864e5, user: { id: 'u1', email: 'timur@example.com', name: 'Тимур' } })); } });
    const g = await open(br, {}); await mark(g); await shot(g, '14-mail-ask');
    await g.locator('button.rmd-opt', { hasText: 'На почту' }).click(); await g.locator('.em-in').waitFor(); await wait(300); await shot(g, '15-mail-sign');
    ok(await g.locator('.em-chk').count() === 0 && await g.locator(SHEET).count() === 0 && /На какую почту писать/.test(await g.locator('.em-sheet').innerText()), 'a guest: one sheet, asks where to write'); ok(!g.ctx.mail, 'nothing is sent before the sign-in');
    await g.locator('.em-later').click(); await wait(400); ok(await g.locator('button.rmd-opt').count() >= 2 && !(await g.evaluate(() => localStorage.getItem('lm.mailr.want'))), '«Позже» comes back to the choice');
    const p = await phone(br, {}); await sign(p); await p.goto(BASE + '/app/'); await p.locator('nav button').first().waitFor({ timeout: 15000 }); await wait(4500);
    ok(p.ctx.mail.every((x) => !x || !('on' in x)), 'opening the app turns nothing on'); await mark(p);
    await p.locator('button.rmd-opt', { hasText: 'На почту' }).click(); await p.locator(SHEET, { hasText: 'Письмо придёт в пятницу' }).waitFor(); await shot(p, '16-mail-done');
    const on = p.ctx.mail.find((x) => x?.on); ok(on.src === 'sheet' && on.lang === 'ru' && on.tz === 'Europe/Moscow' && on.seen === '2026-12-25' && !/страница/.test(JSON.stringify(on)), 'signed in: one tap, only what the letters need');
    await p.locator(SHEET + ' .pri-btn').click(); await p.goto(BASE + '/app/?go=remind'); await p.locator('.rmd-freq').waitFor(); await wait(800);
    const row = p.locator('.rmd-row', { hasText: 'Почта' }); ok(await row.locator('input').isChecked() && /timur@example\.com/.test(await row.innerText()), 'the switch is on and shows the address'); await p.screenshot({ path: OUT + '17-mail-page.png', fullPage: true });
    p.ctx.mailBad = true; await row.click(); await wait(600); ok(await row.locator('input').isChecked() && /Не получилось/.test(await p.locator('.rmd-msg').innerText()), 'no connection: stays on and says so');
    p.ctx.mailBad = false; await row.click(); await wait(600); ok(!(await row.locator('input').isChecked()) && p.ctx.mailOn === false, 'off');
    await p.evaluate(() => localStorage.setItem('lm.mailr.want', String(Date.now()))); await p.goto(BASE + '/app/'); await wait(6500); ok(p.ctx.mailOn === true, 'the wish survives the reload of the sign-in');
    let sent = ''; p.on('request', (q) => { if (/rpc\/lm_use$/.test(q.url())) sent += q.postData(); }); // the queue goes to the server after 3 s
    await p.goto(BASE + '/app/?go=to&s=quran&from=mail_friday'); await wait(3000); ok(/tap_mail_friday/.test(await acts(p) + sent), 'the return from a letter is counted');
    ok(!g.errs.length && !p.errs.length, 'no errors ' + g.errs + p.errs);
  },
  async mailen(br) {
    const p = await open(br, { lang: 'en', width: 340 }); await p.evaluate(() => localStorage.setItem('lm.lang', 'en')); await mark(p); const t = await p.locator(SHEET).innerText(); ok(/By email/.test(t) && !/[А-Яа-я]/.test(t), 'English'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
    await p.locator('button.rmd-opt', { hasText: 'By email' }).click(); await p.locator('.em-in').waitFor(); ok(!/[А-Яа-я]/.test(await p.locator('.em-sheet').innerText()), 'English, the sign-in'); await shot(p, '18-mail-en');
  },
  async tgios(br) {
    const p = await open(br, { ios: true, lang: 'en', width: 340 }); await p.evaluate(() => localStorage.setItem('lm.lang', 'en')); await mark(p); await wait(300); await shot(p, '11-tg-ios-en');
    ok(/In Telegram/.test(await p.locator(SHEET + ' .rmd-opt').first().innerText()), 'iPhone without the icon: Telegram comes first');
    await p.locator(SHEET + ' a.rmd-opt').click(); await wait(300); ok(!/[А-Яа-я]/.test(await p.locator(SHEET).innerText()), 'English'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');
  },
  async gate(br) {
    const p = await phone(br, {}); await p.addInitScript(() => { if (!sessionStorage.getItem('g')) { sessionStorage.setItem('g', '1'); localStorage.removeItem('qadam.v1'); } });
    await p.goto(BASE + '/app/?go=to&s=quran&from=tg_tip&via=tg'); await p.locator('#tg-gate').waitFor(); await shot(p, '12-gate');
    ok(/^intent:\/\/localhost.*go=to&s=quran&from=tg_tip#Intent/.test(await p.locator('#tg-gate a').getAttribute('href')), 'inside Telegram: opens the app, on the same place');
    await p.locator('#tg-gate button').click(); await p.locator('nav button').first().waitFor({ timeout: 15000 }); ok(await p.locator('#tg-gate').count() === 0, '«Продолжить здесь» goes on');
    const q = await open(br, {}, '?go=to&s=quran&from=tg_tip&via=tg'); ok(await q.locator('#tg-gate').count() === 0 && /push\|tap_tg_tip/.test(await acts(q)) && !/via=|from=/.test(q.url()), 'with data here: no page between, the return is counted');
  },
};
if (require.main === module) (async () => {
  const br = await chromium.launch(); let bad = 0;
  const names = process.argv[2] ? [process.argv[2]] : Object.keys(T);
  for (let i = 0; i < names.length; i += 3) await Promise.all(names.slice(i, i + 3).map((n) => T[n](br).catch((e) => { bad++; console.log(`[${n}]`, String(e.message).slice(0, 500)); })));
  await br.close(); srv.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
