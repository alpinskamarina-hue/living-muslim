// «Писать тебе по пятницам?» once after signing in (src/components/RegStatus.tsx MailAsk). npm run build; node tests/e2e-mail-yes.cjs
process.env.PORT ??= '5231';
const { phone, srv, BASE, OUT, ok, wait, chromium } = require('./e2e-reminders.cjs');
const open = async (br, o = {}, me = {}, info = { fresh: true, sent: true }) => {
  const p = await phone(br, o); p.order = [];
  await p.context().route(/op=welcome/, (rt) => { p.order.push('welcome'); p.sent = JSON.parse(rt.request().postData()); return rt.fulfill({ json: { created_at: '2026-12-25T09:00:00Z', ...info } }); });
  await p.context().route(/rpc\/lm_mail_me/, (rt) => { p.order.push('me'); return rt.fulfill({ json: { news: false, remind: false, back: true, stopped: false, ...me } }); });
  await p.addInitScript((l) => { if (l) localStorage.setItem('lm.lang', l); if (localStorage.getItem('t.auth')) return; localStorage.setItem('t.auth', '1'); localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_at: Date.now() + 864e5 * 30, user: { id: 'u1', email: 'timur@example.com' } })); localStorage.setItem('lm.authNew', 'u1'); }, o.lang === 'en' ? 'en' : '');
  await p.goto(BASE + '/app/'); await p.locator('.rg-welcome').waitFor({ timeout: 15000 }); await wait(1500); return p;
};
const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' }), S = '.ma-sheet', close = async (p) => { await p.locator('.rg-wbox > .pri-btn').click(); await wait(500); };
const T = {
  // a question in «Добро пожаловать» (api/_letters.js welcomeAsks): the assistant opens and answers, a reload does not ask again
  async asks(br) {
    for (const signed of [true, false]) {
      const p = await phone(br), sent = []; await p.context().route(/\/api\/ask/, (rt) => { sent.push(rt.request().postData()); return rt.fulfill({ json: { text: 'Начни с намаза.', content: [{ type: 'text', text: 'Начни с намаза.' }] } }); });
      if (signed) await p.addInitScript(() => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', expires_at: Date.now() + 864e5 * 30, user: { id: 'u1', email: 'timur@example.com' } })));
      await p.goto(`${BASE}/app/?src=mail-welcome&from=mail_welcome&ask=${encodeURIComponent('С чего мне начать?')}`); await wait(4000); await shot(p, `23-letter-ask-${signed}`);
      const q = sent.filter((x) => (x || '').includes('С чего мне начать?')).length, url = new URL(p.url());
      ok(q === (signed ? 1 : 0), signed ? 'the question of the letter goes out once' : 'not signed in: nothing is sent'); ok(url.searchParams.has('ask') === !signed && !url.searchParams.has('from'), signed ? 'the address is clean' : 'the question waits in the address for the sign-in');
      if (signed) { await p.reload(); await wait(3000); ok(sent.filter((x) => (x || '').includes('С чего мне начать?')).length === 1, 'a reload does not ask again'); }
    }
  },
  async yes(br) {
    const p = await open(br); ok(await p.locator(S).count() === 0 && p.sent.tz === 'Europe/Moscow' && p.sent.she === false, 'the welcome first, alone');
    ok(p.order.join() === 'welcome,me', 'the letter before the question'); await close(p); await p.locator(S).waitFor(); await wait(400); await shot(p, '20-signin-ask');
    ok(/timur@example\.com/.test(await p.locator(S).innerText()) && !(p.ctx.mail ?? []).some((x) => x?.on), 'asks and shows where, nothing is on yet');
    p.ctx.mailBad = true; await p.locator(S + ' .pri-btn').click(); await p.locator(S + ' .em-err').waitFor(); p.ctx.mailBad = false;
    await p.locator(S + ' .pri-btn').click(); await p.locator(S, { hasText: 'Письмо придёт в пятницу' }).waitFor(); await wait(300); await shot(p, '21-signin-yes');
    const on = p.ctx.mail.filter((x) => x?.on).pop(); ok(on.src === 'signin' && on.back === true && on.friday === true, 'one press: Fridays, day 2 and day 7'); await p.locator(S + ' .pri-btn').click(); ok(await p.locator(S).count() === 0 && !p.errs.length, 'closed, no errors');
  },
  async no(br) {
    const p = await open(br, { lang: 'en', width: 340, theme: 'dark', me: 'f' }); ok(p.sent.she === true, 'a sister'); await close(p); await p.locator(S).waitFor(); await wait(400); await shot(p, '22-signin-en');
    ok(!/[А-Яа-я]/.test(await p.locator(S).innerText()) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'English, fits 340');
    await p.locator(S + ' .em-later').click(); ok(await p.locator(S).count() === 0 && !(p.ctx.mail ?? []).some((x) => x?.on), '«No» turns nothing on');
    await p.evaluate(() => { localStorage.setItem('lm.authNew', 'u1'); localStorage.removeItem('lm.reg'); }); await p.reload(); await p.locator('.rg-welcome').waitFor(); await wait(1500); await close(p); ok(await p.locator(S).count() === 0, 'not asked twice');
  },
  async skip(br) { for (const me of [{ news: true }, { remind: true }, { stopped: true }]) { const p = await open(br, {}, me); await close(p); ok(await p.locator(S).count() === 0, 'not asked: ' + JSON.stringify(me)); await p.context().close(); } },
};
(async () => {
  const br = await chromium.launch(); let bad = 0; const only = process.argv.slice(2);
  await Promise.all(Object.entries(T).filter(([k]) => !only.length || only.includes(k)).map(([k, f]) => f(br).catch((e) => { bad++; console.log(k, e.message); })));
  await br.close(); srv.close(); console.log(bad ? 'FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
