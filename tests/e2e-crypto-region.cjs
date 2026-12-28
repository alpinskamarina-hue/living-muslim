// Crypto is not offered in Russia (28.12.2026): the screens. No database: Supabase is silent, the crypto server is the real one without keys.
// Run after `npm run build`: node tests/e2e-crypto-region.cjs [folder for the pictures]
process.env.LM_DIST ||= `${__dirname}/../dist`;
const { server, chromium } = require('./e2e-lib.cjs');
const PORT = 4187, OUT = process.argv[2];
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };

(async () => {
  delete process.env.NOWPAYMENTS_API_KEY;
  const { default: api } = await import('../api/_crypto.js');
  const srv = server(PORT), br = await chromium.launch();
  const open = async (path, { tz, country, locale = 'ru-RU' }) => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale, timezoneId: tz });
    const errs = [];
    await ctx.addInitScript((l) => { localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ga', 'no'); localStorage.setItem('lm.lang', l); }, locale.slice(0, 2));
    await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
    await ctx.route('**/api/invest?op=crypto-*', async (rt) => {
      const rq = rt.request(), u = new URL(rq.url()), res = { h: {}, c: 200, setHeader() {}, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; }, end() { return this; } };
      await api(u.searchParams.get('op'), { method: rq.method(), headers: { 'x-vercel-ip-country': country }, query: Object.fromEntries(u.searchParams), body: rq.postData() ? JSON.parse(rq.postData()) : undefined }, res);
      return rt.fulfill({ status: res.c, contentType: 'application/json', body: JSON.stringify(res.j) });
    });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.errs = errs;
    await p.goto(`http://localhost:${PORT}/app/${path}`); await p.waitForTimeout(3500);
    return p;
  };
  const text = (p) => p.evaluate(() => document.body.innerText);
  const shot = async (p, n) => { if (!OUT) return; await p.locator('.sq-crypto, .fd-crypto, .cp-sp, .tiny-note').last().scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {}); await p.locator('text=Позже').first().click({ timeout: 500 }).catch(() => {}); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const NO = /Из России оплатить в приложении пока нельзя/, CR = /крипт|USDT|crypto/i;

  for (const [n, path, o] of [
    ['ru-support', '?sadaqa=x&k=support', { tz: 'Europe/Moscow', country: 'RU' }],
    ['ru-vpn', '?sadaqa=x&k=support', { tz: 'Asia/Yekaterinburg', country: 'NL' }],
    ['ru-ip', '?sadaqa=x&k=support', { tz: 'Asia/Dubai', country: 'RU' }],
    ['ru-link', '?region=ru&sadaqa=x&k=support', { tz: 'Europe/Amsterdam', country: 'NL' }],
    ['ru-founders', '?founder=open', { tz: 'Europe/Moscow', country: 'RU' }],
    ['ru-gift', '?sadaqa=x&k=gift', { tz: 'Europe/Moscow', country: 'RU' }],
    ['ru-letter', '?go=cpay&s=11111111-1111-1111-1111-111111111111', { tz: 'Europe/Moscow', country: 'RU' }],
  ]) {
    const p = await open(path, o), t = await text(p); await shot(p, n);
    ok(!CR.test(t), `${n}: not a word about crypto`); if (/support|vpn|ip|link|founders/.test(n)) ok(NO.test(t), `${n}: says it plainly`);
    ok(!p.errs.length, `${n}: no errors ${p.errs[0] || ''}`); await p.context().close();
  }
  for (const [n, path, o] of [
    ['kz-support', '?sadaqa=x&k=support', { tz: 'Asia/Almaty', country: 'KZ' }],
    ['uz-founders', '?founder=open', { tz: 'Asia/Tashkent', country: 'UZ' }],
    ['gb-support', '?sadaqa=x&k=support', { tz: 'Europe/London', country: 'GB', locale: 'en-GB' }],
  ]) {
    const p = await open(path, o), t = await text(p); await shot(p, n);
    ok(CR.test(t) && !NO.test(t), `${n}: crypto is offered as before`);
    if (n === 'kz-support') { await p.locator('input[type=checkbox]').first().check({ force: true }); await p.locator('.sq-crypto').first().click(); await p.locator('.cp-coin').first().waitFor(); await shot(p, 'kz-coins'); ok(true, 'kz: the coins open'); }
    ok(!p.errs.length, `${n}: no errors ${p.errs[0] || ''}`); await p.context().close();
  }
  await br.close(); srv.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
