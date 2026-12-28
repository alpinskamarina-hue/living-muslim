// «Чтобы письмо с кодом не терялось» (28.12.2026): a slip in the address, where to look, «Письмо не дошло» on the landing,
// in its sign-in sheet and in the app; «не смогли войти» and «Письма с кодом» in the Штаб. The server is faked.
// Run: npm run build, then node tests/e2e-mail-safe.cjs [part…]   L=en: only the English landing.   SHOT=<dir> saves screenshots.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..', 'dist'), PORT = Number(process.env.PORT) || 5247, BASE = `http://localhost:${PORT}`, SHOT = process.env.SHOT || '';
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c || x === undefined ? '' : JSON.stringify(x)); };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/hq') p = '/app/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
let br;
async function phone(url, { dark = false, locale = 'ru-RU', small = false, noSql = false, owner = null } = {}) {
  const ctx = await br.newContext({ ...(owner?.wide ? { viewport: { width: 1280, height: 850 } } : devices[small ? 'iPhone SE' : 'iPhone 13']), defaultBrowserType: undefined, locale, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  const s = { otp: [], ev: [], st: '', polls: 0, missed: owner?.missed ?? null, wrote: null, errs: [] };
  await ctx.route('**/*', async (rt) => {
    const q = rt.request(), u = new URL(q.url()), body = () => JSON.parse(q.postData() || '{}');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const j = (b, st = 200) => rt.fulfill({ status: st, headers: H, contentType: 'application/json', body: JSON.stringify(b) });
    if (q.method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    if (u.search === '?op=mailstate') { s.polls++; return j({ st: s.st }); }
    if (u.search === '?op=mailmissed') { s.wrote = body().emails; return j({ sent: s.wrote.length, bad: 0 }); }
    if (u.hostname === 'localhost') return u.pathname.startsWith('/api/') ? j(owner ? null : {}) : rt.continue();
    if (/challenges\.cloudflare/.test(u.href)) return rt.fulfill({ status: 200, contentType: 'text/javascript', body: `window.turnstile={render:(e,o)=>{setTimeout(()=>o.callback&&o.callback('t'),20);return '1'},execute(){},reset(){},remove(){},ready:(f)=>f()}; window.onloadTurnstileCallback&&window.onloadTurnstileCallback();${(u.search.match(/onload=(\w+)/) || [])[1] ? `window.${u.search.match(/onload=(\w+)/)[1]}&&window.${u.search.match(/onload=(\w+)/)[1]}();` : ''}` });
    if (/auth\/v1\/otp/.test(u.pathname)) { s.otp.push(body().email); return j({}); }
    if (/auth\/v1\/verify/.test(u.pathname)) return j({ msg: 'expired' }, 403);
    if (/rpc\/lm_mail_ticket$/.test(u.pathname)) { s.ev.push(body()); return noSql ? j({}, 404) : j(true); }
    if (owner) {
      if (/lm_admin_mail_missed$/.test(u.pathname)) { if (body().p_act) { s.ok = true; s.missed = []; } return s.missed ? j(s.missed) : j({}, 404); }
      if (/lm_admin_mail_codes$/.test(u.pathname)) return owner.day ? j(owner.day) : j({}, 404);
      if (/lm_is_admin$/.test(u.pathname)) return j(true);
      if (/lm_team_me$/.test(u.pathname)) return j({ role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] });
      if (/lm_hq_stats$/.test(u.pathname)) return j(STATS);
    }
    if (/supabase\.co/.test(u.hostname)) return j(null);
    return rt.abort();
  });
  await ctx.addInitScript((o) => {
    if (location.hostname !== 'localhost') return; localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    if (o.dark) localStorage.setItem('qadam.v1', JSON.stringify({ version: 1, habits: [], log: {}, prayers: {}, notes: {}, sessions: [], books: [], goals: [], settings: { name: 'Умар', me: 'm', theme: 'dark', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', method: 'MuslimWorldLeague', madhab: 'shafi' } }));
    if (o.owner) localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } }));
  }, { owner: Boolean(owner), dark });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => s.errs.push(String(e)));
  // The minutes of waiting pass quickly: long pauses are eight times shorter, and skip() moves the clock of the page a minute on.
  if (!owner) await pg.addInitScript(() => { const st = window.setTimeout, now = Date.now; let add = 0; window.setTimeout = (f, ms, ...a) => st(f, ms >= 2500 ? ms / 8 : ms, ...a); Date.now = () => now() + add; window.__skip = (ms) => { add += ms; }; });
  await pg.goto(BASE + url);
  const shot = async (n, loc) => { if (!SHOT) return; fs.mkdirSync(SHOT, { recursive: true }); await pg.waitForTimeout(500); await (loc ?? pg).screenshot({ path: path.join(SHOT, n + '.png') }); };
  /** Waits until this is on the screen. */
  const till = async (sel, text) => { const l = text ? pg.locator(sel, { hasText: text }).first() : pg.locator(sel).first(); return l.waitFor({ timeout: 12000 }).then(() => true, () => false); };
  const skip = async (ms) => { await pg.evaluate((x) => window.__skip(x), ms); await pg.waitForTimeout(1300); };
  const fits = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  return { pg, s, shot, till, skip, fits };
}
const kn = (o) => Object.entries(o).map(([k, n]) => ({ k, n })), d = (i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
const STATS = { from: d(6), days: 7, ccs: null, super: true, mine: null, visitors: 110, visitors_prev: 80, app: 64, new_visitors: 90, returning: 21, active7: 64, accounts: 12, accounts_prev: 6, accounts_total: 42, mails: 9, guests_total: 20, news_total: 7,
  series: [54, 52].map((v, i) => ({ d: d(1 - i), v, l: v - 10, s: i })), countries: [{ k: 'DE', n: 26, l: 22 }], cities: kn({ 'Berlin, DE': 9 }), refs: kn({ direct: 40 }), devices: kn({ mobile: 95 }), langs: kn({ ru: 80 }), sections: kn({ quran: 20 }), services: kn({ prayer: 18 }) };

const runs = {
  async landing(l) {
    for (const en of l ? [l === 'en'] : [false, true]) {
      const { pg, s, shot, till, skip, fits } = await phone(en ? '/?home&lang=en' : '/?home', { locale: en ? 'en-US' : 'ru-RU', small: en });
      const f = pg.locator('.js-signup').first(), w = en ? 'en ' : 'ru ', X = en ? 'en-' : '';
      await f.locator('[name=name]').fill('Умар'); await f.locator('[name=email]').fill('umar@gmail.con'); await f.locator('button[type=submit]').click();
      ok(await till('.js-signup .ml-typo') && (await f.locator('.ml-typo b').innerText()) === 'umar@gmail.com' && !s.otp.length, w + 'landing: a slip is asked about, nothing sent');
      ok(en ? !/[А-Яа-я]/.test(await f.locator('.ml-typo').innerText()) : /опечатк/.test(await f.locator('.ml-typo').innerText()), w + 'the language'); await f.scrollIntoViewIfNeeded(); await shot(X + 'l1-typo');
      await f.locator('.ml-typo .y').click(); ok(await till('.js-signup .ml-st') && s.otp.join() === 'umar@gmail.com', w + 'landing: «Да, исправить» sends the code', s.otp);
      ok(await f.locator('.sent b').innerText() === 'umar@gmail.com' && await f.locator('.again').isDisabled(), w + 'landing: the address is seen, again after a minute'); await shot(X + 'l2-sent');
      s.st = 'ok'; ok(await till('.js-signup .ml-st.got'), w + 'landing: the mail service has it'); await shot(X + 'l3-ok'); const n = s.polls; await skip(61000); ok(s.polls === n, w + 'no more questions after that'); ok(await f.locator('.again').isEnabled(), w + 'a minute later: again');
      await f.locator('[name=code]').fill('12345678'); await f.locator('button[type=submit]').click(); await till('.js-signup .err', /./); ok(s.ev.some((e) => e.p_ev === 'bad') && !s.ev.some((e) => JSON.stringify(e).includes('12345678')), w + 'a wrong code is counted, not told');
      s.st = 'noaddr'; await f.locator('.again').click(); ok(await till('.js-signup .ml-lost'), w + 'landing: the letter came back'); ok(await f.locator('[name=email]').inputValue() === 'umar@gmail.com' && await f.locator('.code-step').isHidden() && await f.locator('[name=name]').isHidden(), w + 'landing: the address again'); await shot(X + 'l4-lost');
      await f.locator('button[type=submit]').click(); await till('.js-signup .err', /./); ok(s.otp.length === 2, w + 'not to the same dead address');
      s.st = ''; await f.locator('[name=email]').fill('umar1@gmail.com'); await f.locator('button[type=submit]').click(); ok(await till('.js-signup .ml-st') && s.otp[2] === 'umar1@gmail.com', w + 'landing: to the corrected one', s.otp);
      await f.locator('.other').click(); ok(await f.locator('[name=email]').isVisible() && await f.locator('.ml-lost').count() === 0, w + 'landing: «Изменить»'); ok(await pg.locator('.lmg-nudge').count() === 0, w + 'landing: the assistant does not cover the form'); ok(await fits() && !s.errs.length, w + 'landing: fits, no errors', s.errs);
    }
  },
  async sheet() {
    const { pg, s, shot, till, skip, fits } = await phone('/?home&login'); await till('.li-sheet');
    const q = pg.locator('.li-sheet'); await q.locator('button', { hasText: 'Код на почту' }).click();
    await q.locator('[name=email]').first().fill('umar@hotmil.com'); await q.locator('.m-in .go').click();
    ok(await till('.li-sheet .ml-typo') && !s.otp.length, 'sign in on the landing: a slip'); await shot('s1-typo'); await q.locator('.ml-typo .n').click();
    ok(await till('.li-sheet .ml-st') && s.otp.join() === 'umar@hotmil.com', '«Оставить мой» is respected', s.otp); await shot('s2-sent');
    s.st = 'full'; ok(await till('.li-sheet .ml-lost') && /нет места/.test(await q.locator('.ml-lost').innerText()), 'a full mailbox has its own words'); await shot('s3-lost');
    ok(await fits() && !s.errs.length, 'fits, no errors', s.errs);
  },
  async app() {
    for (const dark of [false, true]) {
      const { pg, s, shot, till, skip, fits } = await phone('/app/?go=login', { dark, small: dark }); const w = dark ? 'dark ' : 'light ', X = dark ? 'dark-' : '';
      if (!(await till('.em-in'))) { ok(false, w + 'the sheet opens'); await shot('x'); continue; }
      const go = pg.locator('.em-sheet .pri-btn.big-btn');
      await pg.fill('.em-in', 'umar@gmial.com'); await go.click(); ok(await till('.em-typo') && !s.otp.length, w + 'app: a slip'); await shot(X + 'a1-typo');
      await pg.locator('.em-typo .pri-btn').click(); ok(await till('.em-st') && s.otp.join() === 'umar@gmail.com' && await pg.locator('.em-to b').innerText() === 'umar@gmail.com', w + 'app: fixed and sent', s.otp); await shot(X + 'a2-sent');
      s.st = 'ok'; ok(await till('.em-st.ok'), w + 'app: delivered'); await skip(61000);
      s.st = 'noaddr'; await pg.locator('.em-later', { hasText: 'ещё раз' }).click(); ok(await till('.em-lost'), w + 'app: came back'); await shot(X + 'a3-lost');
      await pg.fill('.em-bad', 'umar2@gmail.com'); await pg.locator('.em-later', { hasText: 'всё же пришло' }).click(); await pg.fill('.em-code', '12345678'); await go.click(); await till('.em-err');
      ok(s.ev.some((e) => e.p_ev === 'bad'), w + 'app: a wrong code is counted'); ok(await fits() && !s.errs.length, w + 'app: fits, no errors', s.errs);
    }
  },
  async before() { // the SQL is not run yet: the form works as before
    const { pg, s, till } = await phone('/app/?go=login', { noSql: true }); await till('.em-in');
    await pg.fill('.em-in', 'umar@gmail.com'); await pg.locator('.em-sheet .pri-btn.big-btn').click(); ok(await till('.em-st') && s.otp.length === 1, 'before the SQL: the code is sent'); await pg.waitForTimeout(4000); ok(s.polls === 0 && !s.errs.length, 'and nobody is asked');
  },
  async hq() {
    const at = new Date(Date.now() - 864e5).toISOString(), later = new Date(Date.now() - 864e5 + 6e4).toISOString();
    const missed = [{ email: 'maryam@example.com', at, st: 'ok', bad: 0, lang: 'ru' }, { email: 'yusuf@example.com', at, st: 'ok', bad: 3, lang: 'en' }];
    const day = { day: d(1), week: { n: 26, ok: 24 }, list: [{ email: 'aisha@example.com', at, n: 1, st: 'ok', secs: 4, bad: 0, came: later, fixed: false }, { email: 'umar@example.com', at, n: 1, st: 'ok', secs: 3, bad: 0, came: later, fixed: true }, { email: 'maryam@example.com', at, n: 1, st: 'ok', secs: 3, bad: 0, came: null, fixed: false }, { email: 'yusuf@example.com', at, n: 2, st: 'ok', secs: 3, bad: 3, came: null, fixed: false }] };
    let x = await phone('/hq', { owner: { missed } }); const box = x.pg.locator('[data-need=mailmiss]'); await box.waitFor({ timeout: 15000 });
    const t = await box.innerText(); ok(/не смогли войти/.test(t) && /maryam@example\.com/.test(t) && /3 неверных кода/.test(t), 'Штаб: who and why', t); await x.shot('h1-card', box);
    await box.locator('button', { hasText: 'Написать им' }).click(); await box.locator('.need-mail').first().waitFor(); ok(x.s.wrote === null && await box.locator('.need-mail').count() === 2, 'Штаб: first the letter in both languages, nothing sent'); await x.shot('h2-letter', box);
    await box.locator('.hqx-btn', { hasText: 'Отправить' }).click(); await box.locator('text=Отправлено писем: 2').waitFor(); ok(x.s.wrote?.length === 2 && x.s.ok, 'Штаб: sent by his press, the card goes'); ok(await x.fits() && !x.s.errs.length, 'phone: fits', x.s.errs);
    x = await phone('/hq', { owner: { missed: [{ email: 'gone@example.com', at, st: 'noaddr', bad: 0, lang: '' }] } }); await x.pg.locator('[data-need=mailmiss]').waitFor({ timeout: 15000 });
    ok(!/Написать им/.test(await x.pg.locator('[data-need=mailmiss]').innerText()), 'Штаб: a dead address is not written to'); await x.shot('h3-dead', x.pg.locator('[data-need=mailmiss]'));
    for (const wide of [false, true]) { x = await phone('/hq?v=stats', { owner: { day, wide } }); const c = x.pg.locator('.hqx-mc'); await c.waitFor({ timeout: 15000 }); await x.pg.waitForTimeout(500); const v = await c.innerText();
      ok(/Письмо за 4 секунды, вход через 1 минуту/.test(v) && /Сначала опечатка/.test(v) && /код не введён/.test(v) && /24 из 26/.test(v), 'Аналитика: the day', v); await x.shot(wide ? 'h5-stats-wide' : 'h4-stats', c); ok(await x.fits() && !x.s.errs.length, 'fits', x.s.errs); }
    x = await phone('/hq?v=stats', { owner: {} }); await x.pg.locator('.hqx-st-tiles').waitFor({ timeout: 15000 }); await x.pg.waitForTimeout(600); ok(await x.pg.locator('.hqx-mc').count() === 0 && !x.s.errs.length, 'before the SQL the card is not there', x.s.errs);
  },
};
(async () => {
  await new Promise((r) => srv.listen(PORT, r)); br = await chromium.launch();
  const only = process.argv.slice(2).filter((x) => runs[x]);
  await Promise.all((only.length ? only : Object.keys(runs)).map((k) => runs[k](process.env.L).catch((e) => ok(false, `${k}: ${e.message.slice(0, 300)}`))));
  await br.close(); srv.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
