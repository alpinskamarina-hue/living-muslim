// Visit counter: a visit is sent only after 4 s on screen or a scroll/tap; automated browsers and the owner's
// phone carry a mark; the server sorts test links, robots, data-centre towns and the owner apart.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const HIT = fs.readFileSync(path.join(__dirname, '..', 'public', 'hit.js'), 'utf8');
const PAGE = '<!doctype html><html><body style="height:3000px"><h1>x</h1><script src="/hit.js" data-page="landing" defer></script></body></html>';

async function page(ctx, pre) {
  const beacons = [];
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.endsWith('/hit.js')) return r.fulfill({ contentType: 'text/javascript', body: HIT });
    if (u.includes('/api/hit')) { beacons.push({ t: Date.now(), body: JSON.parse(r.request().postData() || '{}') }); return r.fulfill({ status: 204 }); }
    return r.fulfill({ contentType: 'text/html', body: PAGE });
  });
  const p = await ctx.newPage();
  if (pre) await p.addInitScript(pre);
  const t0 = Date.now();
  await p.goto('https://living-muslim.app/');
  return { p, beacons, t0 };
}

(async () => {
  const b = await chromium.launch();
  // 1) Robot that leaves after 2 s: nothing sent.
  let ctx = await b.newContext();
  let x = await page(ctx);
  await x.p.waitForTimeout(2000);
  ok(x.beacons.length === 0, 'nothing sent in the first 2 seconds');
  await x.p.close();
  await new Promise((r) => setTimeout(r, 300));
  ok(x.beacons.length === 0, 'closed after 2 s: never counted');
  await ctx.close();

  // 2) Stays on screen: sent once after ~4 s, marked as automated (Playwright sets navigator.webdriver).
  ctx = await b.newContext();
  x = await page(ctx);
  await x.p.waitForTimeout(5000);
  ok(x.beacons.length === 1, 'sent once after 4 s on screen');
  ok(x.beacons[0] && x.beacons[0].t - x.t0 >= 3900, 'not before 4 s');
  ok(x.beacons[0] && x.beacons[0].body.wd === 1, 'automated browser carries wd=1');
  ok(x.beacons[0] && x.beacons[0].body.page === 'landing' && /^[a-z0-9]{8,}$/.test(x.beacons[0].body.vid), 'page and id sent');
  await ctx.close();

  // 3) A scroll counts at once; the owner's phone carries me=1; nothing is sent twice.
  ctx = await b.newContext();
  x = await page(ctx, () => { localStorage.setItem('lm.notrack', '1'); Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
  await x.p.waitForTimeout(500);
  await x.p.mouse.wheel(0, 600);
  await x.p.waitForTimeout(400);
  ok(x.beacons.length === 1 && x.beacons[0].t - x.t0 < 3000, 'scroll counts at once');
  ok(x.beacons[0] && x.beacons[0].body.me === 1 && x.beacons[0].body.wd === 0, 'owner phone carries me=1, a normal browser wd=0');
  await x.p.waitForTimeout(4500);
  await x.p.mouse.click(10, 10);
  ok(x.beacons.length === 1, 'sent only once per page open');
  ok(x.beacons[0].body.act === 1 && !!x.beacons[0].body.tz, 'a wheel is a touch; the time zone is sent');
  await ctx.close();

  // 3b) Counted after 4 s without a touch, then tapped: one short «up» message. A script's scroll is not a touch.
  ctx = await b.newContext();
  x = await page(ctx);
  await x.p.waitForTimeout(300);
  await x.p.evaluate(() => window.scrollTo(0, 500));
  await x.p.waitForTimeout(400);
  ok(x.beacons.length === 1 && x.beacons[0].body.act === 0, "a script's scroll is not a touch");
  await x.p.mouse.click(10, 10); await x.p.mouse.click(12, 12);
  await x.p.waitForTimeout(300);
  ok(x.beacons.length === 2 && x.beacons[1].body.act === 1 && x.beacons[1].body.up === 1, 'a later tap goes once as «up»');
  await ctx.close();
  await b.close();

  // 4) Server: which table and reason.
  const calls = [];
  global.fetch = async (u, o) => { calls.push({ fn: u.split('/rpc/')[1], body: ((b) => (b.p ? { ...b.p, p_why: b.p.why, p_host: b.p.host } : b))(JSON.parse(o.body)) }); const no = process.env.NO_HIT3 && u.endsWith('lm_hit3'); return { ok: !no, status: no ? 404 : 204 }; };
  const { default: handler } = await import(path.join(__dirname, '..', 'api', 'hit.js'));
  const run = async (host, body, city = '', ua = 'Mozilla/5.0 (iPhone)') => {
    calls.length = 0;
    const res = { setHeader() {}, status() { return this; }, end() {}, json() {} };
    await handler({ method: 'POST', query: {}, headers: { host, 'user-agent': ua, 'x-vercel-ip-city': encodeURIComponent(city), 'x-vercel-ip-country': 'US' }, body: JSON.stringify({ vid: 'abcdefgh12', page: 'landing', ...body }) }, res);
    return calls[0];
  };
  ok((await run('living-muslim.app', {})).body.p_why === '', 'real visitor on living-muslim.app: counted');
  ok((await run('www.living-muslim.app', {})).body.p_why === '', 'www counted');
  ok((await run('living-muslim.vercel.app', {})).body.p_why === '', 'old address counted');
  ok((await run('living-muslim-git-x-habibi9.vercel.app', {})).body.p_why === 'test', 'test link: test');
  ok((await run('living-muslim.app', { wd: 1 })).body.p_why === 'robot', 'automated browser: robot');
  ok((await run('living-muslim.app', { me: 1 })).body.p_why === 'me', 'owner phone: me');
  ok((await run('living-muslim.app', {}, 'Ashburn')).body.p_why === 'dc', 'Ashburn: dc');
  ok((await run('living-muslim.app', {}, 'Luleå')).body.p_why === 'dc', 'Luleå: dc');
  ok((await run('living-muslim.app', {}, 'New York City')).body.p_why === '', 'New York: counted');
  ok((await run('living-muslim.app', {}, '', 'Googlebot/2.1')) === undefined, 'bot user agent: not sent at all');
  ok((await run('living-muslim.app', {})).body.p_host === 'living-muslim.app', 'host sent');
  ok((await run('living-muslim.app', { tz: 'Europe/Moscow', act: 1 })).body.tzc === 'RU', 'the time zone becomes a country');
  ok((await run('living-muslim.app', { tz: 'UTC' })).body.tzc === '', 'UTC is no country');
  ok((await run('living-muslim.app', { ref: 'm.facebook.com' }, 'Forest City')).body.p_why === 'fb', 'Facebook server: fb');
  ok((await run('living-muslim.app', { ref: 'm.facebook.com', act: 1 }, 'Fort Worth')).body.p_why === '', 'a person from Facebook who touched the page: counted');
  ok((await run('living-muslim.app', { ref: 'google.com' }, 'Fort Worth')).body.p_why === '', 'Fort Worth not from Facebook: counted');
  process.env.NO_HIT3 = '1';
  await run('living-muslim.app', {});
  ok(calls.length === 2 && calls[1].fn === 'lm_hit2' && calls[1].body.p_why === '', 'before the SQL: falls back to the old counter');
  await run('living-muslim.app', { act: 1, up: 1 });
  ok(calls.length === 1, 'before the SQL: «up» is not counted as a second visit');
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
