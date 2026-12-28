// Штаб → «Аналитика» → «Источники и сервисы» (supabase/funnel.sql, src/components/HqFunnel.tsx).
// Run: lmtest with admin.sql, visits-clean.sql, usage.sql; npm run build; node tests/e2e-funnel.cjs
const fs = require('fs'); const path = require('path'); const http = require('http');
const { Client } = require('pg'); const { chromium } = require('playwright');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
const OUT = process.env.LM_SHOTS || path.join(__dirname, 'shots', 'funnel');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) fails++; };

(async () => {
  await su.connect(); await su.query('begin');
  let data, week;
  try {
    for (const t of ['usage', 'visits', 'visits_other', 'safir_grp_posts', 'safir_groups', 'safir_items']) await su.query(`delete from ${t}`);
    await su.query(`create table if not exists crypto_pay(id uuid primary key default gen_random_uuid(), uid uuid, kind text, plan text, paid timestamptz);
      create table if not exists lm_nudge_steps(vid text primary key, uid uuid, steps jsonb default '{}');
      create table if not exists bashir_items(id bigserial, code text, place text);`);
    await su.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`);
    await su.query(`insert into safir_groups(plat,k,name,label,status) values ('fb','fb:a','Muslims in London','fb-muslims-london-gb','in'),('fb','fb:b','Reverts UK','fb-reverts-uk','in'),('tg','tg:c','Мусульмане Алматы','tg-almaty-kz','in')`);
    await su.query(`insert into safir_grp_posts(gid,svc,status) select id,'arabic','done' from safir_groups where k='fb:a'`);
    await su.query(`insert into safir_items(id,topic) values (77,'Рилс про намаз')`);
    await su.query(`insert into bashir_items(code,place) values ('abc234','r/reverts')`);
    const v = (vid, page, utm = '', ref = '', ago = 0, min = 0) => su.query(`insert into visits(day,vid,page,utm,ref,first_at) values ((now() at time zone 'utc')::date-$5::int,$1,$2,$3,$4,now()-make_interval(days=>$5::int)+make_interval(mins=>$6::int))`, [vid, page, utm, ref, ago, min]);
    const u = (vid, sec, act, ago = 0) => su.query(`insert into usage(day,vid,sec,act) values ((now() at time zone 'utc')::date-$4::int,$1,$2,$3)`, [vid, sec, act, ago]);
    // London group: 12 came to the Arabic landing, 5 opened it, 3 have an account, 2 tried, 1 paid by the phone, 1 by the account
    for (let i = 0; i < 12; i++) await v('lon' + i, 'arabic', 'fb-muslims-london-gb', 'facebook.com');
    for (let i = 0; i < 5; i++) await u('lon' + i, 'arabic', 'page');
    for (let i = 0; i < 2; i++) await u('lon' + i, 'acct', 'has');
    await u('lon0', 'store', 'trial_arabic'); await u('lon1', 'store', 'trial_arabic'); await u('lon0', 'store', 'paid_arabic');
    await su.query(`insert into lm_nudge_steps(vid,uid) values ('lon2','00000000-0000-4000-8000-000000000001')`);
    await su.query(`insert into crypto_pay(uid,kind,plan,paid) values ('00000000-0000-4000-8000-000000000001','svc','arabic:m',now()),('00000000-0000-4000-8000-000000000002','svc','food:m',now()),('00000000-0000-4000-8000-000000000003','sadaqa','m',now())`);
    await v('rev0', 'halal', 'fb-reverts-uk'); await u('rev0', 'halal', 'page');
    await v('tg0', 'new', 'tg-almaty-kz'); await u('tg0', 'newpath', 'page');
    await v('first', 'landing', 'fb-reverts-uk', '', 40); await v('first', 'app', 'tg-almaty-kz'); // first mark wins, even older than the period
    await v('late', 'landing', '', 'google.com', 1); await v('late', 'zakat', 's77', '', 0); await u('late', 'sadaqa', 'page'); // a mark wins over an earlier site
    await v('bash', 'quran', 'babc234'); await v('thr', 'landing', '', 'l.threads.com'); await v('fr', 'halal'); await u('fr', 'halal', 'from_friend');
    await v('goo', 'landing', '', 'google.com'); await v('blg', 'blog', 'blog:dua-na-iftar', 'google.com'); await v('blg', 'landing', '', '', 0, 5); await v('soc', 'landing', '', 't.me'); await v('ph', 'landing', 'producthunt');
    await v('oth', 'landing', '', 'example.org'); await v('non', 'app');  await u('non', 'services', 'open_basket'); await u('non', 'sadaqa', 'open');
    await v('old', 'landing', '', 'living-muslim.vercel.app', 20); await v('old', 'app', '', 'accounts.google.com', 0, 9); // our own address and the sign-in are not a source
    await v('mai', 'app', 'mail-welcome'); await v('mbk', 'landing'); await v('mbk', 'app', 'mail-welcome', '', 0, 5); // the first visit by a letter; a return by a letter
    await v('msm', 'app', 'mail-pro'); await su.query(`update visits set hits=2 where vid='msm'`); // came by itself, the letter later the same day
    await v('thp', 'landing', 'threads'); await v('lnk', 'landing', '', '', 3); await v('lnk', 'blog', 'blog:dua-na-iftar'); // read an article later: not its source
    await v('own', 'arabic', 'fb-muslims-london-gb'); await su.query(`insert into visits_other(day,vid,page,why) values (current_date,'own','app','me')`); await u('own', 'arabic', 'page');
    await u('robot', 'quran', 'page');
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'funnel.sql'), 'utf8');
    await su.query(sql); await su.query(sql);
    const call = async (d) => (await su.query('select lm_admin_funnel($1) x', [d])).rows[0].x;
    ok((await call(30)) === null, 'nobody but the owner gets the numbers');
    await su.query(`select set_config('request.jwt.claims','{"email":"owner@test.dev"}',true)`);
    data = await call(30); week = await call(7);
    const way = (r) => r && [r.c, r.o, r.a, r.t, r.y].map(Number).join(' ');
    const S = (k, key) => data.src.find((r) => r.kind === k && (key === undefined || r.key === key));
    ok(way(S('fb', 'fb-muslims-london-gb')) === '12 5 3 2 2', 'the London group: the whole way, without the phone of the owner', S('fb', 'fb-muslims-london-gb'));
    ok(S('fb', 'fb-muslims-london-gb')?.name === 'Muslims in London' && Number(S('fb', 'fb-muslims-london-gb').posts) === 1, 'its name and posts');
    ok(way(S('fb', 'fb-reverts-uk')) === '2 2 0 0 0', 'the first mark of a person wins', S('fb', 'fb-reverts-uk'));
    ok(S('safir')?.name === 'Рилс про намаз' && S('bashir')?.name === 'r/reverts', 'posts of Сафир and answers of Башир have names', [S('safir'), S('bashir')]);
    ok(['tg', 'friends', 'search', 'blog', 'social', 'mark', 'site'].every((k) => Number(S(k)?.c) === 1), 'one person in every other source', data.src);
    ok(S('social')?.key === 'Telegram', 'a social network has one name', S('social'));
    ok(Number(S('none').c) === 5 && !data.src.some((r) => r.kind === 'none' && r.key), 'unknown: five people, returns by a letter and later articles among them');
    ok(S('blog')?.key === 'dua-na-iftar' && S('mail')?.key === 'mail-welcome' && Number(S('mail').c) === 1, 'the article and the first visit by a letter', [S('blog'), S('mail')]);
    ok(Number(S('threads', '')?.c) === 1 && Number(S('threads', 'threads')?.c) === 1, 'Threads: with the mark and without');
    ok(data.mail.map((m) => m.key + m.c).join() === 'mail-welcome2,mail-pro1', 'who came back by a letter', data.mail);
    const total = data.src.reduce((a, r) => a + Number(r.c), 0);
    ok(total === Number(data.all.c) && total === 31, 'every person is in one source only', [total, data.all]);
    ok(Number(data.paid) === 2, 'payments of services in all (not sadaqa)', data.paid);
    const V = (id) => data.svc.find((r) => r.id === id);
    ok(way(V('arabic')) === '12 5 3 2 2', 'Arabic: the whole way', V('arabic'));
    ok(way(V('halal')) === '2 2 0 0 0' && way(V('zakat')) === '1 1 0 0 0' && way(V('sadaqa')) === '1 1 0 0 0' && way(V('new')) === '1 1 0 0 0' && way(V('basket')) === '1 1 0 0 0', 'free services', data.svc);
    ok(way(V('quran')) === '1 0 0 0 0', 'a robot is not counted', V('quran'));
    ok(data.cross.filter((r) => r.id === 'halal').map((r) => r.kind).sort().join() === 'fb,friends', 'where the people of a service came from');
    ok(Number(week.all.c) === 31 && Number((await call(0)).all.c) === 31, 'the period works', week.all);
    ok(Number((await su.query(`select has_function_privilege('anon','lm_admin_funnel(int)','execute')::int x`)).rows[0].x) === 0, 'closed for the public');
  } finally { await su.query('rollback'); await su.end(); }

  // ---- the screen ----
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
  const srv = http.createServer((q, r) => {
    let x = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!x.startsWith(DIST) || !fs.existsSync(x) || !fs.statSync(x).isFile()) x = path.join(DIST, 'app', 'index.html');
    r.setHeader('Content-Type', T[path.extname(x)] || 'application/octet-stream'); r.end(fs.readFileSync(x));
  }).listen(5207);
  const b = await chromium.launch(); const errs = [];
  const open = async (opt, dark) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, locale: 'ru-RU', deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
    await ctx.route((u) => u.hostname !== 'localhost', (r) => {
      const fn = r.request().url().split('/rpc/')[1];
      const J = (x) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      if (fn === 'lm_team_me') return J({ fresh: true, email: 'owner@test.dev', name: 'И', role: opt.role || 'super', perms: { stats: 'view' }, countries: [] });
      if (fn === 'lm_admin_funnel') return opt.no ? r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : J(JSON.parse(r.request().postData()).p_days === 7 ? week : data);
      return J(null);
    });
    const jwt = `x.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'owner@test.dev', exp: 4e9 })).toString('base64url')}.x`;
    await ctx.addInitScript((t) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'owner@test.dev' } })); localStorage.setItem('lm.lang', 'ru'); localStorage.setItem('lm.consent', 'no'); }, jwt);
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://localhost:5207/hq?v=stats' + (opt.way === false ? '' : '&t=way')); return p;
  };
  let p = await open({});
  await p.locator('.hqx-fn-row').first().waitFor({ timeout: 15000 });
  const row = (t) => p.locator('.hqx-fn-row', { hasText: t }).first();
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  ok(/14\s*пришли/.test(await row('Группы Facebook').innerText()), 'Facebook groups are one row', await row('Группы Facebook').innerText());
  ok((await p.locator('.hqx-fn-row').last().innerText()).startsWith('Неизвестно'), 'unknown is the last row'); ok(await wide(), 'nothing sticks out');
  await p.screenshot({ path: OUT + '/1-otkuda.png', fullPage: true });
  await row('Группы Facebook').click();
  ok(await row('Muslims in London').count() === 1 && await row('Арабский').count() === 1, 'a source: its groups and services');
  ok((await p.locator('.hqx-note').innerText()).includes('4 из 7 открыли сервис, но не создали аккаунт'), 'where people are lost'); ok(await wide(), 'nothing sticks out');
  await p.screenshot({ path: OUT + '/2-istochnik.png', fullPage: true });
  await p.locator('.hqx-fn-back').click();
  ok((await p.locator('.hqx-fn').innerText()).includes('Письмо «Ты зарегистрирован»'), 'returns by a letter are named');
  await row('Статьи блога').click(); const blogT = await row('пришли').innerText(); ok(await p.locator('.hqx-fn-row b', { hasText: 'Дуа на ифтар' }).count() === 1, 'an article has its title', blogT); await p.locator('.hqx-fn-back').click();
  await p.locator('.hqx-fn-seg button', { hasText: 'Сервисы' }).click();
  await p.screenshot({ path: OUT + '/3-servisy.png', fullPage: true });
  await p.locator('.hqx-fn-seg button', { hasText: /^Платные$/ }).click();
  ok(await p.locator('.hqx-fn-row').count() === 1 && /проба: 2 человека/.test(await row('Арабский').innerText()), 'only paid services'); 
  await p.locator('.hqx-fn-seg button', { hasText: 'Бесплатные' }).click();
  ok(await row('Арабский').count() === 0 && await row('Халяль-сканер').count() === 1, 'only free services');
  await row('Халяль-сканер').click();
  ok(await row('Поделились друзья').count() === 1 && !(await p.locator('.hqx-fn').innerText()).includes('Начали пробу'), 'a service: where from, no trial for a free one');
  await p.screenshot({ path: OUT + '/4-servis.png', fullPage: true });
  await p.locator('.hqx-fn-seg button', { hasText: '7 дней' }).click(); await p.waitForTimeout(200);
  ok(await p.locator('.hqx-fn-back').count() === 1, 'the period changes in place');
  p = await open({}, true); await p.locator('.hqx-fn-row').first().waitFor(); await p.screenshot({ path: OUT + '/5-dark.png' });
  p = await open({ no: true }); await p.locator('.hqx-note').waitFor(); ok((await p.locator('.hqx-note').innerText()).includes('funnel.sql'), 'before the SQL: a clear line');
  p = await open({ role: 'marketer' }); await p.waitForTimeout(1500); ok(await p.locator('.hqx-fn-tabs').count() === 0, 'a person of the team does not see this screen');
  ok(!errs.length, 'no page errors', errs);
  await b.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
