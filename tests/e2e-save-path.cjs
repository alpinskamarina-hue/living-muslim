// «Сохрани свой путь» (29.12.2026): the account right after installing, once more at 3 days, «Мы уже знакомы?» after the browser was cleaned.
// The server is a stub. npm run build; node tests/e2e-save-path.cjs [part…]   shots: tests/shots/reminders/sp-*.png
process.env.PORT ||= '5247';
const { phone, srv, BASE, OUT, ok, wait, chromium } = require('./e2e-reminders.cjs');
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'), ID = 'a0000000-0000-4000-8000-000000000001';
const SH = '.em-sheet', D3 = { '2026-12-23': { fajr: 'ontime', asr: 'late' }, '2026-12-24': { fajr: 'ontime' }, '2026-12-25': { fajr: 'ontime' } };
const shot = (p, n) => p.screenshot({ path: `${OUT}sp-${n}.png` });
/** o.empty: nothing in the storage. o.old: the account existed before, its copy is in the cloud. o.ask: what was asked before. */
async function start(br, o = {}, q = '') {
  const p = await phone(br, { app: true, days: {}, name: 'Тимур', ...o }), s = (p.s = { google: 0, claims: 0 });
  await p.ctx.route(/supabase\.co|\/api\/invest|turnstile/, (rt) => {
    const u = rt.request().url(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const j = (x) => rt.fulfill({ headers: H, json: x });
    if (rt.request().method() === 'OPTIONS') return rt.fulfill({ status: 204, headers: H });
    if (/turnstile/.test(u)) return rt.fulfill({ contentType: 'text/javascript', body: `window.turnstile={render:(e,o)=>{setTimeout(()=>o.callback&&o.callback('t'),20);return '1'},execute(){},reset(){},remove(){},ready:(f)=>f(),getResponse:()=>'t'};window.lmTsOnload&&window.lmTsOnload();` });
    if (/api\/invest/.test(u)) return j({ created_at: '2026-10-01T00:00:00Z', fresh: !o.old, sent: false });
    if (/auth\/v1\/authorize/.test(u)) { s.google++; return rt.fulfill({ contentType: 'text/html', body: 'google' }); }
    if (/auth\/v1\/otp/.test(u)) return j({});
    if (/auth\/v1\/verify/.test(u)) return j({ access_token: `${b64({ alg: 'none' })}.${b64({ sub: ID, email: 't@mail.com', exp: 2e9, user_metadata: {}, app_metadata: { provider: 'email' } })}.x`, refresh_token: 'r', expires_in: 99999 });
    if (/rpc\/lm_claim$/.test(u)) { s.claims++; return j({ uid: ID, token: 't', name: 'Тимур', same: !o.old }); }
    if (/rpc\/lm_circles$/.test(u)) return j(o.old ? [{ code: 'abcd1234', title: 'Семья', kind: 'family' }] : []);
    if (o.old && /rpc\/lm_backup_peek$/.test(u)) return j({ stats: {}, updated_at: '2026-12-24T10:00:00Z' });
    if (o.old && /rpc\/lm_backup_get$/.test(u)) return j({ data: { version: 1, habits: [1, 2, 3, 4, 5].map((i) => ({ id: 'c' + i, action: 'Дело ' + i, min: '1', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-11-01' })), log: {}, notes: {}, prayers: Object.fromEntries([...Array(20)].map((_, i) => [`2026-12-0${i + 1}`.replace(/0(\d\d)$/, '$1'), { fajr: 'ontime', isha: 'ontime' }])), settings: { name: 'Тимур', me: 'm', place: 'Казань', lat: 55.8, lng: 49.1, placeBy: 'me' } } });
    return /lm_use|lm_push/.test(u) ? rt.fallback() : j(null);
  });
  await p.ctx.addInitScript(([empty, ask, docs, ran]) => {
    if (location.hostname !== 'localhost' || localStorage.getItem('t.sp')) return;
    if (empty) localStorage.clear();
    if (ask) localStorage.setItem('lm.ask', JSON.stringify(ask));
    if (ran) localStorage.setItem('lm.firstrun', '1');
    if (docs) localStorage.removeItem('lm.docs');
    localStorage.setItem('t.sp', '1'); localStorage.setItem('t.init', '1');
  }, [o.empty, o.ask, o.nodocs, o.ran]);
  await p.goto(BASE + '/app/' + q); return p;
}
const head = (p) => p.locator(SH + ' h3').innerText();
const mail = async (p) => { await p.locator('.em-in').first().fill('t@mail.com'); await p.locator(SH + ' .pri-btn').click(); await p.locator('.em-code').waitFor(); await p.fill('.em-code', '123456'); await p.locator(SH + ' .pri-btn').click(); };
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const T = {
  async offer(br) {
    const p = await start(br, { ask: { first: Date.parse('2026-12-25T09:00:00Z') } });
    await p.locator('.fr .em-later').click({ timeout: 15000 }); await p.locator('.sp-mail').waitFor(); await wait(400); await shot(p, '1-offer');
    ok(await head(p) === 'Сохрани свой путь' && /круги и переписки/.test(await p.locator(SH).innerText()) && await fits(p), 'the first day, right after the notifications');
    await p.click('.sp-mail'); await p.locator('.em-in').waitFor(); await shot(p, '2-mail'); await p.locator(SH + ' .em-later').click(); ok(await p.locator('.sp-mail').count() === 1, '«Назад» returns to the choice');
    await p.locator(SH + ' .em-later').click(); await wait(300); ok(await p.locator(SH).count() === 0, '«Позже» closes it'); await p.reload(); await wait(5000); ok(await p.locator('.sp-mail').count() === 0, 'and it does not come back'); ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async sign(br) {
    const p = await start(br, { me: 'f', nodocs: true }); await p.locator('.fr .em-later').click({ timeout: 15000 }); await p.locator('.sp-mail').click();
    await p.locator('.cs-sheet').waitFor(); ok(await p.locator('.sp-mail').count() === 0, 'the consent comes after the tap, alone on the screen'); await p.locator('.cs-sheet .em-later').click(); await p.locator('.sp-mail').click(); await p.locator('.cs-sheet').waitFor();
    for (const c of await p.locator('.cs-sheet input[type=checkbox]').all()) await c.check(); await p.locator('.cs-sheet .pri-btn').click(); await p.locator('.em-in').waitFor(); await mail(p);
    await p.locator('.sp-done').waitFor(); await wait(500); await shot(p, '3-done'); const t = await p.locator('.sp-done').innerText();
    ok(/Твой путь сохранён/.test(t) && /t@mail\.com/.test(t) && /Мой цикл/.test(t), 'saved; a sister is told about «Мой цикл»'); await p.locator('.sp-done .pri-btn').click(); await wait(300); ok(await p.locator('.sp-done').count() === 0, 'closed'); await p.reload(); await wait(4000); ok(await p.locator('.sp-done, .sp-mail').count() === 0, 'never again'); ok(!p.errs.length, 'no errors ' + p.errs);
  },
  async google(br) { const p = await start(br, { lang: 'en', width: 340, theme: 'dark' }); await p.evaluate(() => localStorage.setItem('lm.lang', 'en')); await p.locator('.fr .em-later').click({ timeout: 15000 }); await p.locator('.sp-mail').waitFor(); await wait(300); await shot(p, '4-en-dark'); ok(!/[А-Яа-я]/.test(await p.locator(SH).innerText()) && await fits(p), 'English, narrow'); await p.locator(SH + ' .g-btn').first().click(); await wait(800); ok(p.s.google === 1, 'to Google'); },
  async streak(br) {
    const inst = Date.parse('2026-12-23T08:00:00Z'), p = await start(br, { days: D3, ran: true, ask: { first: inst, last: inst, seen: { install: inst } } });
    await p.locator('.sp-nums').waitFor({ timeout: 12000 }); await wait(300); await shot(p, '5-streak');
    ok(await head(p) === '3 дня подряд, МашаАллах!' && /4\s*намаза/.test(await p.locator('.sp-nums').innerText()), 'once more at 3 days, with what is there'); await p.locator(SH + ' .em-later').click(); await p.reload(); await wait(5000); ok(await p.locator(SH).count() === 0, 'then never');
  },
  async web(br) { const p = await start(br, { app: false }); await wait(6000); ok(await p.locator('.sp-mail, .km').count() === 0, 'in a browser: nothing'); const q = await start(br, { app: false, empty: true }); await wait(5000); ok(await q.locator('.km').count() === 0 && await q.locator('.lmm').count() === 1, 'a newcomer in a browser: the meeting as before'); },
  async fresh(br) { const p = await start(br, { empty: true }); await p.locator('.km').waitFor({ timeout: 15000 }); await wait(400); await shot(p, '6-know'); ok(await fits(p), 'fits'); await p.locator('.km .g-btn').click(); await p.locator('.lmm').waitFor(); ok(await p.locator('.km').count() === 0, '«впервые»: the meeting'); await p.reload(); await wait(4500); ok(await p.locator('.km').count() === 0, 'asked once'); ok(!p.errs.length, 'no errors ' + p.errs); },
  async back(br) {
    const p = await start(br, { empty: true, old: true, ask: { first: 1 } }); await p.evaluate(() => { localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: 1, faith: 1 })); }); await p.reload();
    await p.locator('.km .pri-btn').click({ timeout: 15000 }); await p.locator('.em-in').waitFor(); await wait(300); await shot(p, '7-signin'); await p.locator(SH + ' .em-later').click(); ok(await p.locator('.km').count() === 1, '«Позже»: back to the question');
    await p.locator('.km .pri-btn').click(); await mail(p); await p.locator('.rg-welcome').waitFor({ timeout: 15000 }); await p.locator('.rg-welcome .sp-nums').waitFor({ timeout: 15000 }); await wait(500); await shot(p, '8-back');
    const t = await p.locator('.rg-welcome').innerText(); ok(/С возвращением, Тимур/.test(t) && /40\s*намазов/.test(t) && /20\s*дней пути/.test(t) && /5\s*привычек/.test(t) && /круги и ник на месте/.test(t), 'everything is back');
    await p.locator('.rg-wbox .pri-btn').click(); await wait(4500); ok(await p.locator('.km, .lmm, .sp-mail').count() === 0, 'no meeting, no offer after that'); await p.locator('button', { hasText: 'Продолжить как было' }).click(); await p.locator('.fr').waitFor({ timeout: 8000 }); ok(await p.locator('.fr').count() === 1, 'the notifications are asked about again'); ok(!p.errs.length, 'no errors ' + p.errs);
  },
};
(async () => {
  const br = await chromium.launch(); let bad = 0;
  await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(T)).map((k) => T[k](br).then(() => console.log('OK ' + k), async (e) => { bad++; for (const c of br.contexts()) for (const q of c.pages()) if (process.env.DBG) console.log((await q.locator('.em-sheet').allInnerTexts()).join().slice(0,300)); console.log('FAIL ' + k + ': ' + String(e.message).slice(0, 400)); })));
  await br.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
