// «Сухур и ифтар на почту» on the pages of Ramadan (src/components/RamadanMail.tsx). npm run build; node tests/e2e-ramadan-mail.cjs
process.env.PORT ??= '5233';
const fs = require('fs'), path = require('path');
const { phone, srv, BASE, OUT, ok, wait, chromium } = require('./e2e-reminders.cjs');
// The server gives the app's page at these addresses (api/_svc.js); here the app itself is put there.
const open = async (br, url, { auth, ram = null, bad, want, ...o } = {}) => {
  const p = await phone(br, o); p.asked = [];
  const html = fs.readFileSync(path.join(__dirname, '../dist/app/index.html'), 'utf8');
  await p.context().route(/localhost:\d+\/(en\/)?ramadan/, (rt) => rt.fulfill({ contentType: 'text/html', body: html }));
  await p.context().route(/rpc\/lm_mail_me/, (rt) => rt.fulfill({ json: { news: false, remind: false, back: true, stopped: false, ram } }));
  await p.context().route(/rpc\/lm_mail_ramadan/, (rt) => { const b = JSON.parse(rt.request().postData()).p; p.asked.push(b); return bad ? rt.fulfill({ status: 404, json: {} }) : rt.fulfill({ json: { ram: b.city } }); });
  await p.addInitScript(([a, w]) => { if (a) localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_at: Date.now() + 864e5 * 30, user: { id: 'u1', email: 'timur@example.com' } })); if (w) localStorage.setItem('lm.ram.want', JSON.stringify({ city: w, at: Date.now() })); }, [auth, want]);
  await p.goto(BASE + url); await wait(2500); return p;
};
const C = '.rmm', fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const T = {
  async city(br) {
    const p = await open(br, '/ramadan-2027/kazan', { auth: true }); await p.locator(C).scrollIntoViewIfNeeded(); await p.locator(C).screenshot({ path: OUT + '30-ram-card.png' }); await p.screenshot({ path: OUT + '30-ram-page.png' });
    ok(/в Казани на почту/.test(await p.locator(C).innerText()) && !p.asked.length, 'the city of the page, nothing is on yet'); await p.locator(C + ' .pri-btn').click(); await p.locator(C, { hasText: 'Расписание придёт 1 февраля на timur@example.com' }).waitFor();
    ok(p.asked[0].city === 'kazan' && p.asked[0].lang === 'ru' && p.asked[0].tz === 'Europe/Moscow', 'one press'); await p.locator(C).screenshot({ path: OUT + '31-ram-on.png' }); ok(await fits(p) && !p.errs.length, 'fits, no errors ' + p.errs);
  },
  async guest(br) {
    const p = await open(br, '/en/ramadan-2027/kazan', { lang: 'en', width: 340 }); ok(!/[А-Яа-я]/.test(await p.locator(C).innerText()), 'English'); await p.locator(C + ' .pri-btn').click(); await p.locator('.em-sheet input[type=email]').waitFor(); await wait(300); await p.screenshot({ path: OUT + '32-ram-mail.png' });
    ok(!/[А-Яа-я]/.test(await p.locator('.em-sheet').innerText()) && await p.locator('.em-sheet input[type=checkbox]').count() === 0 && await fits(p), 'asks for the email, no other consent in it'); await p.locator('.em-later').click(); ok(!p.asked.length && await p.evaluate(() => localStorage.getItem('lm.ram.want')) === null, '«Later» leaves nothing');
  },
  async back(br) {
    let p = await open(br, '/ramadan-2027/kazan', { auth: true, want: 'moscow' }); await p.locator(C, { hasText: 'Готово' }).waitFor(); ok(p.asked[0].city === 'moscow', 'the wish before a sign-in that reloads the page');
    p = await open(br, '/ramadan-2027/kazan', { auth: true, ram: 'kazan' }); ok(/Готово/.test(await p.locator(C).innerText()) && !p.asked.length, 'already on');
    p = await open(br, '/ramadan-2027/kazan', { auth: true, bad: true }); await p.locator(C + ' .pri-btn').click(); await p.locator(C + ' .em-err').waitFor(); ok(true, 'the server does not answer: says so');
  },
  async page(br) {
    let p = await open(br, '/ramadan', { auth: true, theme: 'dark' }); await p.locator(C).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '33-ram-ramadan.png' }); ok(await p.locator(C).count() === 1 && await fits(p) && !p.errs.length, 'on /ramadan too');
    p = await open(br, '/ramadan-2027/kazan', { auth: true, at: '2027-02-10T09:00:00Z' }); await p.locator(C + ' .pri-btn').click(); await p.locator(C, { hasText: 'в ближайшие два дня' }).waitFor(); ok(true, 'in Ramadan: within two days');
    p = await open(br, '/ramadan-2027/kazan', { auth: true, at: '2027-03-05T09:00:00Z' }); ok(await p.locator(C).count() === 0, 'gone at the end of Ramadan');
  },
};
(async () => {
  const br = await chromium.launch(); let bad = 0; const only = process.argv.slice(2);
  await Promise.all(Object.entries(T).filter(([k]) => !only.length || only.includes(k)).map(([k, f]) => f(br).catch((e) => { bad++; console.log(k, e.message.slice(0, 400)); })));
  await br.close(); srv.close(); console.log(bad ? 'FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
