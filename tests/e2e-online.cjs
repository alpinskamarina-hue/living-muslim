// «Сейчас в приложении»: supabase/online.sql (who counts, rights, hours) and public/hit.js (when a sign is sent).
// Run: lmtest with e2e-pre.sql, admin.sql, visits-clean.sql, usage.sql, visits-svc.sql, usage-real.sql; node tests/e2e-online.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const file = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const ping = (p) => su.query('select lm_online_ping($1::jsonb)', [JSON.stringify({ app: true, country: 'NL', sec: 'today', ...p })]);
const stat = async (cc = null) => (await su.query('select lm_hq_online($1) j', [cc])).rows[0].j;
const kn = (a) => a.map((x) => `${x.k}:${x.n}`).join(' ');

async function db() {
  await su.connect(); await su.query('begin');
  try {
    await su.query(`create table if not exists lm_team(email text, countries text[], active boolean, until timestamptz);
      create table t_role(sup boolean, can boolean); insert into t_role values (true, true);
      create or replace function _lm_super_hq() returns boolean language sql as 'select sup from t_role'; create or replace function _lm_hq_fresh() returns boolean language sql as 'select true';
      create or replace function _lm_can(a text, b text) returns boolean language sql as 'select can from t_role'; create or replace function _lm_me() returns text language sql as $$ select 'a@t.dev'::text $$;
      create or replace function _lm_k(n bigint, sup boolean) returns bigint language sql immutable as 'select case when sup or n = 0 or n >= 5 then n else -1 end';`);
    const sql = file('supabase', 'online.sql'); await su.query(sql); await su.query(sql);
    let s = await stat(); ok(s.n === 0 && s.last === null && s.hours.length === 0, 'empty: an honest zero');
    for (const v of ['person0001', 'person0002', 'person0003', 'person0004', 'ownerphone']) await su.query(`insert into visits(vid, page) values ($1, 'app') on conflict do nothing`, [v]);
    await su.query(`insert into visits_other(vid, page, why) values ('ownerphone','app','me'),('robot00001','app','wave') on conflict do nothing`);
    await ping({ vid: 'person0001', sec: 'quran' }); await ping({ vid: 'person0002', country: 'DE' }); await ping({ vid: 'person0003', app: false, sec: 'landing' });
    await ping({ vid: 'person0004', sec: 'cycle' }); await ping({ vid: 'ownerphone' }); await ping({ vid: 'robot00001' }); await ping({ vid: 'unknown001' }); await ping({ vid: 'x' });
    s = await stat(); ok(s.n === 3 && s.site === 1, `3 in the app, 1 on the site; owner, robot, unknown refused (${s.n}/${s.site})`);
    ok(!kn(s.secs).includes('cycle') && kn(s.secs).includes('quran:1') && kn(s.countries) === 'NL:2 DE:1', 'sections and countries; «Мой цикл» never stored');
    ok(s.hours.length === 1 && s.hours[0].n === 3 && !!s.last, 'the hour remembers the most at one moment');
    s = await stat('DE'); ok(s.n === 1 && s.hours[0].n === 1, 'one country');
    await su.query(`update lm_online set at = now() - interval '3 minutes' where vid in ('person0001','person0002')`); await ping({ vid: 'person0004' });
    s = await stat(); ok(s.n === 1 && s.hours[0].n === 3, 'gone 2 minutes after closing; the hour keeps its peak');
    await su.query(`update lm_online set at = now() - interval '2 hours' where vid = 'person0001'`); await ping({ vid: 'person0004' });
    ok(Number((await su.query(`select count(*) c from lm_online where vid='person0001'`)).rows[0].c) === 0, 'the row of a person is removed after an hour');
    await su.query(`update t_role set sup = false`); await su.query(`delete from lm_team`); await su.query(`insert into lm_team(email, countries, active) values ('a@t.dev','{NL,DE}',true)`);
    s = await stat(); ok(s.n === -1 && s.last === null && s.hours === null, 'team, two countries: under 5 hidden, no last moment, no hours');
    s = await stat('US'); ok(s.countries.every((x) => ['NL', 'DE'].includes(x.k)), 'a foreign country is not shown');
    await su.query(`update t_role set can = false`); ok(await stat() === null, 'without the right: nothing');
    const r = (await su.query(`select has_function_privilege('anon','lm_online_ping(jsonb)','execute') a, has_function_privilege('anon','lm_hq_online(text)','execute') b, has_table_privilege('authenticated','lm_online','select') c, has_table_privilege('anon','lm_online_h','select') d`)).rows[0];
    ok(r.a && !r.b && !r.c && !r.d, 'the public can only send a sign');
  } finally { await su.query('rollback'); await su.end(); }
}

async function browser() {
  const b = await chromium.launch(); const HIT = file('public', 'hit.js');
  const open = async (url, page, o = {}) => {
    const c = await b.newContext(); const got = [];
    await c.route('**/*', (r) => { const u = r.request().url();
      if (u.endsWith('/hit.js')) return r.fulfill({ contentType: 'text/javascript', body: HIT });
      if (u.includes('/api/hit')) { got.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 204 }); }
      return r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><h1>x</h1><script src="/hit.js" data-page="${page}" defer></script></body>` }); });
    const p = await c.newPage(); await p.clock.install();
    await p.addInitScript((x) => { if (!x.robot) Object.defineProperty(navigator, 'webdriver', { get: () => false }); if (x.me) localStorage.setItem('lm.notrack', '1'); window.__lmSec = 'quran'; }, o);
    await p.goto('https://living-muslim.app' + url); await p.clock.runFor(5000); await p.waitForTimeout(150);
    return { p, got, min: async (n) => { await p.clock.runFor(n * 60000); await p.waitForTimeout(150); }, close: () => c.close() };
  };
  const pings = (x) => x.got.filter((g) => g.now).length;
  let x = await open('/app/', 'app'); ok(x.got.length === 1 && x.got[0].on === 1 && x.got[0].app === 1 && x.got[0].sec === 'quran', 'the visit itself is the first sign, with the section');
  await x.min(3); ok(pings(x) === 3, `then one a minute (${pings(x)})`);
  await x.p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await x.min(5); ok(pings(x) === 3, 'hidden: silent');
  await x.p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await x.p.waitForTimeout(150); ok(pings(x) === 4, 'back: at once');
  await x.min(60); const k = pings(x); ok(k >= 32 && k <= 35, `untouched: stops after half an hour (${k - 4})`);
  await x.p.mouse.click(5, 5); await x.min(1); ok(pings(x) === k + 1, 'touched again: goes on'); await x.close();
  x = await open('/', 'landing'); await x.min(2); ok(pings(x) === 0 && x.got[0].on === 0, 'landing, not touched: not counted');
  await x.p.mouse.click(5, 5); await x.min(1); ok(x.got.some((g) => g.up && g.on === 1 && g.app === 0) && pings(x) === 1, 'landing touched: on the site'); await x.close();
  x = await open('/arabic/app', 'arabic'); ok(x.got[0].app === 1 && x.got[0].sec === 'arabic', 'a mini-app is the app'); await x.close();
  x = await open('/hq', 'app'); await x.min(2); ok(pings(x) === 0 && x.got[0].on === 0, 'the Штаб is not the app'); await x.close();
  x = await open('/app/', 'app', { me: true }); await x.min(2); ok(pings(x) === 0, "the owner's phone: silent"); await x.close();
  x = await open('/app/', 'app', { robot: true }); await x.min(2); ok(pings(x) === 0, 'a robot: silent'); await x.close();
  await b.close();
}

async function api() {
  const calls = []; const real = global.fetch;
  global.fetch = async (u, o) => { calls.push({ fn: String(u).split('/').pop(), body: JSON.parse(o.body).p }); return { status: 204, ok: true }; };
  const h = (await import(path.join(__dirname, '..', 'api', 'hit.js'))).default;
  const run = async (body, host = 'living-muslim.app') => { calls.length = 0; const res = { setHeader() {}, status() { return res; }, json() { return res; }, end() {} };
    await h({ method: 'POST', query: {}, headers: { host, 'user-agent': 'Mozilla/5.0', 'x-vercel-ip-country': 'NL' }, body: { vid: 'person0001', page: 'app', app: 1, sec: 'quran', ...body } }, res); return calls.map((c) => c.fn).join(); };
  ok(await run({ on: 1 }) === 'lm_hit3,lm_online_ping' && calls[1].body.country === 'NL' && calls[1].body.app === true, 'a visit counts and is a sign');
  ok(await run({ on: 1, now: 1 }) === 'lm_online_ping', 'a sign alone is not a visit');
  ok(await run({}) === 'lm_hit3', 'an old page sends no sign');
  ok(await run({ on: 1, now: 1 }, 'test-habibi9.vercel.app') === '' && await run({ on: 1, now: 1, me: 1 }) === '', 'test links and the owner: nothing');
  global.fetch = real;
}

(async () => { await db(); await api(); await browser(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
