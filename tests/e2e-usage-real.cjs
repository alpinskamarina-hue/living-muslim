// The section counter keeps real visitors in `usage` and everybody else in `usage_other` (supabase/usage-real.sql), and a
// marked link (?src=…) to a paid service shows its landing first, the mark goes on to the mini-app.
// Run: lmtest with admin.sql, visits-clean.sql, usage.sql, visits-svc.sql; npm run build; node tests/e2e-usage-real.cjs
const fs = require('fs');
const path = require('path');
const http = require('http');
const { Client } = require('pg');
const { chromium } = require('playwright');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const n = async (sql, a) => Number(Object.values((await su.query(sql, a)).rows[0])[0]);
const use = (vid, bid, items) => su.query('select lm_use($1,$2::jsonb,$3)', [vid, JSON.stringify(items), bid]);
const hit = (vid, page, why = '', utm = '') => su.query("select lm_hit2($1,$2,'',$3,'NL','Utrecht','mobile','ru','living-muslim.app',$4)", [vid, page, utm, why]);
const today = new Date().toISOString().slice(0, 10);
const it = (s, a, k = 1) => ({ d: today, s, a, n: k });

(async () => {
  await su.connect();
  await su.query('begin'); // everything is rolled back at the end
  try {
    await su.query('delete from usage'); await su.query('delete from visits'); await su.query('delete from visits_other');
    // Before the file is run: a robot, a real person and the owner's phone are all in usage.
    await su.query(`insert into usage(day,vid,sec,act,n) values (current_date,'robotold1','qibla','page',1),(current_date,'personold1','quran','page',2),(current_date,'ownerold1','quran','page',9)`);
    await hit('personold1', 'app'); await hit('ownerold1', 'app'); await hit('ownerold1', 'app', 'me');
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'usage-real.sql'), 'utf8');
    await su.query(sql);
    ok(await n('select count(*) from usage') === 1 && await n(`select count(*) from usage where vid='personold1' and n=2`) === 1, 'old rows: only the real person stays');
    ok(await n('select count(*) from usage_other') === 2, 'old rows of the robot and the owner are moved, not deleted');
    await su.query(sql);
    ok(await n('select count(*) from usage') === 1 && await n('select count(*) from usage_other') === 2, 'the file can be run again');

    await use('robotnew1', 'batch001', [it('qibla', 'page'), it('qibla', 'city')]);
    ok(await n(`select count(*) from usage where vid='robotnew1'`) === 0 && await n(`select count(*) from usage_other where vid='robotnew1'`) === 2, 'an unknown browser is kept apart');
    await hit('robotnew1', 'qibla', 'robot');
    ok(await n(`select count(*) from usage where vid='robotnew1'`) === 0, 'a marked robot stays apart');

    await use('person001', 'batch001', [it('halal', 'page')]);
    await hit('person001', 'halal', '', 'fb-uk');
    ok(await n(`select n from usage where vid='person001'`) === 1 && await n(`select count(*) from usage_other where vid='person001'`) === 0, 'the visit came later: the rows move to usage');
    await use('person001', 'batch002', [it('halal', 'page', 2)]);
    await use('person001', 'batch002', [it('halal', 'page', 2)]);
    ok(await n(`select n from usage where vid='person001'`) === 3, 'then counted at once, a repeated batch only once');
    await use('person001', 'batch003', [it('cycle', 'open')]);
    ok(await n(`select count(*) from usage where vid='person001'`) === 1, '«Мой цикл» is still never counted');
    await hit('ownerold1', 'app'); await use('ownerold1', 'batch001', [it('quran', 'page')]);
    ok(await n(`select count(*) from usage where vid='ownerold1'`) === 0, "the owner's phone stays apart");
    for (const p of ['services', 'investors', 'news', 'contacts', 'rules', 'terms']) await hit('person002', p);
    ok(await n(`select count(*) from visits where vid='person002'`) === 6, 'six more pages are counted');
    ok(await n(`select count(*) from pg_class where relname='usage_other' and relrowsecurity`) === 1 && await n(`select has_table_privilege('anon','usage_other','select')::int`) === 0, 'usage_other is closed for the public');
    ok(await n(`select has_function_privilege('anon','lm_use(text,jsonb,text)','execute')::int + has_function_privilege('anon','lm_hit2(text,text,text,text,text,text,text,text,text,text)','execute')::int`) === 2 && await n(`select has_function_privilege('anon','_lm_real(text)','execute')::int`) === 0, 'the public can only send counts');
  } finally { await su.query('rollback'); await su.end(); }

  // ---- links with a mark ----
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/api/hit') { r.statusCode = 204; return r.end(); }
    for (const f of [p, p + '.html', path.join(p, 'index.html')]) {
      const x = path.join(DIST, f);
      if (x.startsWith(DIST) && fs.existsSync(x) && fs.statSync(x).isFile()) { r.setHeader('Content-Type', T[path.extname(x)] || 'application/octet-stream'); return r.end(fs.readFileSync(x)); }
    }
    r.setHeader('Content-Type', 'text/html'); r.end('<title>app</title>');
  }).listen(5196);
  const b = await chromium.launch();
  const open = async (url, pre, ref) => {
    const ctx = await b.newContext({ locale: url.startsWith('/en') ? 'en-US' : 'ru-RU' });
    await ctx.route((u) => u.hostname !== 'localhost', (r) => (r.request().url().includes('googletagmanager') ? r.fulfill({ contentType: 'text/javascript', body: '' }) : r.abort()));
    const p = await ctx.newPage(); const hits = [];
    p.on('request', (r) => { if (r.url().endsWith('/api/hit') && r.method() === 'POST') hits.push(JSON.parse(r.postData())); });
    if (pre) await p.addInitScript(pre);
    await p.goto('http://localhost:5196' + url, { waitUntil: 'load', referer: ref });
    await p.waitForTimeout(400);
    return { p, ctx, hits, at: () => { const u = new URL(p.url()); return u.pathname + u.search; } };
  };
  const list = ['arabic', 'english', 'umrah', 'nikah', 'food', 'workout', 'books'].flatMap((s) => (s === 'english' ? [`/${s}`] : [`/${s}`, `/en/${s}`]));
  await Promise.all(list.map(async (s) => {
    const x = await open(`${s}?src=fb-test`);
    const links = await x.p.$$eval('a[href*="/app"]', (a) => a.map((e) => e.getAttribute('href')));
    const own = links.filter((h) => h.startsWith(`${s}/app`));
    ok(x.at().startsWith(`${s}?`) && own.length > 0 && own.every((h) => h.includes('src=fb-test')), `${s}: the landing opens, its ${own.length} buttons carry the mark`);
    await x.p.mouse.wheel(0, 500); await x.p.waitForTimeout(400);
    ok(x.hits.length === 1 && x.hits[0].utm === 'fb-test', `${s}: the visit has the mark`);
    await x.ctx.close();
  }));
  let x = await open('/arabic?pwa=1'); ok(x.at().startsWith('/arabic/app?pwa=1'), 'the installed icon still opens the mini-app'); await x.ctx.close();
  x = await open('/nikah?src=s7', () => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x' }))); ok(x.at() === '/nikah/app?src=s7', 'signed in: straight to the mini-app, with the mark'); await x.ctx.close();
  x = await open('/?src=threads', () => localStorage.setItem('lm.signup', '1')); ok(x.at() === '/app/?src=threads', 'a returning person goes to the app, with the mark'); await x.ctx.close();
  x = await open('/?home=1', null, 'https://living-muslim.vercel.app/'); await x.p.mouse.wheel(0, 300); await x.p.waitForTimeout(300); ok(x.hits[0] && x.hits[0].ref === '', 'our old address is not a source'); await x.ctx.close();
  x = await open('/arabic?r=s'); await x.p.mouse.wheel(0, 300); await x.p.waitForTimeout(300); ok(x.hits[0] && x.hits[0].utm === 'share', '«Поделиться» is a source'); await x.ctx.close();
  x = await open('/investors/'); await x.p.mouse.wheel(0, 300); await x.p.waitForTimeout(300); ok(x.hits[0] && x.hits[0].page === 'investors', '/investors sends a visit'); await x.ctx.close();
  for (const [u, m] of [['/blog/dua-na-iftar/', 'blog:dua-na-iftar'], ['/blog/dua-na-iftar/?src=threads', 'threads'], ['/blog/dua-na-iftar/?r=s', 'share'], ['/blog/', '']]) {
    x = await open(u); await x.p.mouse.wheel(0, 300); await x.p.waitForTimeout(300); ok(x.hits[0] && x.hits[0].page === 'blog' && x.hits[0].utm === m, `${u}: the mark «${m}»`); await x.ctx.close();
  }
  await b.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
