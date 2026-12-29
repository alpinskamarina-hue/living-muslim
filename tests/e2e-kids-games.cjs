// «Детские игры» for everybody (29.12.2026, supabase/kids-games-open.sql): a person without a profile opens the tile and plays the whole
// «Город света» for free. Then the same with the payment switched on (kids-games-pay.sql): the mosque free, the rest by subscription.
// Run: a database with the files of e2e-sira-nick.cjs, but kids-games.sql in place of sira and sira-nick, and the real key in
// lm_games_keys, both 'city' and 'city-free' (not in the repository), then founders.sql, store-pay.sql, muallim.sql, kids-games-pay.sql; npm run build; LM_DB=<it> LM_DIST=$PWD/dist node tests/e2e-kids-games.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs'), crypto = require('crypto');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/games/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5251, BASE = `http://localhost:${PORT}`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const O = 'owner@test.dev', S = 'stranger@test.dev';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const as = (email) => ({ sub: L.uidOf(email), email, role: 'authenticated' });
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
// 1 owner, 2 the guest, 3 closed «Личные», 4 blocked the owner, 5 hidden from the search, 6 a sister, 7 a stranger
const P = [[1, 'Ильгиз', 'ilgiz', 'm'], [2, 'Рустам', 'rustam', 'm'], [3, 'Рушан', 'rushan', 'm'], [4, 'Руслан', 'ruslan', 'm'], [5, 'Рузиль', 'ruzil', 'm'], [6, 'Румия', 'rumiya', 'f'], [7, 'Чужой', 'chuzhoy', 'm']];
(async () => {
  // Its own connection: the pages switch the role on the shared one, and a query of the test could fall in between.
  const own = new (require('pg').Client)({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
  await L.db.connect(); await own.connect(); const q = async (sql, a) => (await own.query(sql, a)).rows;
  await q('truncate users cascade'); await q('truncate circles cascade'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Owner', 'super', now())`, [O]);
  for (const [n, name, nick, g] of P) await q(`insert into users(uid, nick, token_hash, name, gender, created) values ($1, $2, $3, $4, $5, now() - interval '9 days')`, [uid(n), nick, crypto.createHash('sha256').update('t' + n).digest('hex'), name, g]);
  await q('update users set auth_id = $1 where uid = $2', [L.uidOf(O), uid(1)]); await q('update users set auth_id = $1 where uid = $2', [L.uidOf(S), uid(7)]);
  await q(`update users set ask_from = 'none' where uid = $1`, [uid(3)]); await q(`update users set findable = false where uid = $1`, [uid(5)]);
  await q('insert into blocks(uid, other) values ($1, $2)', [uid(4), uid(1)]);
  const call = async (email, sql) => {
    await q('begin'); await q(`set local role ${email ? 'authenticated' : 'anon'}`);
    await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? as(email) : { role: 'anon' })]);
    try { const r = await q(`select ${sql} r`); await q('commit'); return r[0].r; } catch (e) { await q('rollback'); return 'ERR ' + e.message; }
  };
  const sqlFile = async (f) => { await q(fs.readFileSync(`${__dirname}/../supabase/${f}.sql`, 'utf8')); };
  const enter = (n, t = 't' + n) => call(null, `lm_games_all('${uid(n)}', '${t}')`);
  const keys = (a) => Object.keys(a.keys || {}).sort().join();
  ok(/^ERR permission/.test(await call(null, `lm_games_invite('${uid(2)}')`)) && (await call(S, `lm_games_invite('${uid(7)}')`)).r === 'no', 'a guest and a stranger cannot invite');
  ok((await call(S, `lm_games_find('ru')`)).length === 0 && await call(S, 'lm_games_people()') === null && await call(S, `lm_games_drop('${uid(2)}')`) === 'no', 'a stranger cannot search, see or change the list');
  for (const w of [O, null]) for (const t of ['lm_games_people', 'lm_games_keys']) ok(/^ERR permission/.test(await call(w, `(select count(*) from ${t})`)), `${t} is not readable directly (${w || 'guest'})`);
  for (const w of [O, null]) ok(/^ERR permission/.test(await call(w, '_lm_games_keys()')), `the keys function is closed (${w || 'guest'})`);
  ok(!(await call(S, 'lm_games_me()')).keys && /^ERR permission/.test(await call(null, 'lm_games_me()')) && (await call(O, 'lm_games_me()')).keys.city.length === 44, 'the key goes to the owner, not to a stranger');
  await sqlFile('kids-games-open'); await sqlFile('kids-games-open');
  for (const [a, w] of [[await call(null, 'lm_games_all()'), 'without a profile'], [await enter(2), 'with a profile'], [await enter(2, 'wrong'), 'with a wrong token']]) ok(a.ok && !a.paid && !a.owner && keys(a) === 'city,city-free', `free for everybody: ${w}`);
  ok((await call(O, `lm_games_find('ru')`)).map((x) => x.nick).sort().join() === 'rumiya,rushan,rustam', 'the search hides those who blocked the owner or hid themselves');
  const cl = await call(O, `lm_games_invite('${uid(3)}')`); ok(cl.r === 'ok' && cl.sent === false && (await q('select count(*)::int c from chat_msgs'))[0].c === 0, 'closed «Личные»: the access is open, nothing is written');
  ok((await call(O, `lm_games_invite('${uid(4)}')`)).r === 'who', 'the one who blocked the owner is not added');
  await q('delete from lm_games_people');
  // The subscription (kids-games-pay.sql): without it only the key of the free game, with it both, and only for the paid time.
  await q('truncate svc_grants'); await q('truncate crypto_pay cascade'); await q('truncate pro_grants'); await sqlFile('kids-games-pay');
  ok(keys(await call(null, 'lm_games_all()')) === 'city-free', 'the payment is on: without a profile only the mosque');
  const keysOf = async (n) => { const a = await enter(n); return `${a.paid}:${Object.keys(a.keys || {}).sort().join()}`; };
  ok(await keysOf(7) === 'false:city-free', 'not paid: only the key of the mosque');
  for (const [svc, until, want] of [['arabic', '1 month', 'false:city-free'], ['games', '-1 day', 'false:city-free'], ['games', '1 month', 'true:city,city-free'], ['all', '1 month', 'true:city,city-free'], ['allm', '1 month', 'true:city,city-free']]) {
    await q('truncate svc_grants'); await q(`insert into svc_grants(uid, svc, until, source) values ($1, $2, now() + $3::interval, 'test')`, [uid(7), svc, until]);
    ok(await keysOf(7) === want, `${svc}, ${until}: ${want}`);
  }
  await q('truncate svc_grants'); await q(`insert into pro_grants(uid, until, forever, source) values ($1, null, true, 'founder:x')`, [uid(7)]);
  await q(`insert into svc_grants(uid, svc, until, source) values ($1, 'games', now() + interval '1 month', 'test')`, [uid(7)]); ok(keys(await enter(7, 'wrong')) === 'city-free', 'a wrong token does not open what another has paid for'); await q('truncate svc_grants');
  const fo = await enter(7); ok(fo.paid && fo.until === null && fo.keys.city, 'a founder for good: everything, with no date'); await q('truncate pro_grants');
  for (const f of [`_lm_games_until('${uid(7)}')`, '_lm_games_keys_for(true)']) ok(/^ERR permission/.test(await call(S, f)), `${f.split('(')[0]} is closed`);
  const { STORE } = await import('../api/_crypto.js'); for (const t of ['m', 'y']) ok(Number((await q('select _lm_store_eur($1, $2) e', ['games', t]))[0].e) === STORE[`games:${t}`], `the price games:${t} is the same in the database and on the server`);

  const srv = L.server(PORT);
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const NUDGE = '.ai-nudge{display:none!important}';
  const open = async (n, email, url) => {
    const p = await L.phone(br, 'p' + n); p.setDefaultTimeout(25000);
    await p.addInitScript(([tok, u, me]) => {
      if (window.top !== window || localStorage.getItem('lm.onb')) return;
      if (u) { localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', u.id); }
      if (me) localStorage.setItem('lm.cloud', JSON.stringify(me));
      localStorage.setItem('qadam.v1', JSON.stringify({ v: 1, joinedAt: '2026-11-01', habits: [], logs: {}, prayers: {}, settings: { name: me?.name || 'Гость', me: 'm', city: 'Амстердам', lat: 52.37, lon: 4.9, onboarded: true } }));
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.onb', 'done');
    }, [email ? `h.${b64(as(email))}.s` : '', email && { id: L.uidOf(email), email }, n && { uid: uid(n), token: 't' + n, name: P[n - 1][1], circles: [] }]);
    await p.goto(BASE + url); await p.addStyleTag({ content: NUDGE }); return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
  const tile = (p) => p.locator('section[data-cat="family"] .svt-sm', { hasText: 'Детские игры' });
  const narrow = async (p) => await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0;
  try {
    // Free for everybody: a person without a profile.
    await sqlFile('kids-games-open');
    let g = await open(0, null, '/app/?go=services'); await tile(g).first().waitFor(); await tile(g).first().scrollIntoViewIfNeeded(); await shot(g, 'g1-tile'); ok(true, 'everybody sees the tile, without a profile too');
    await tile(g).first().click(); await g.locator('.svs-cta .svs-b1').waitFor(); await shot(g, 'g1b-service'); ok(/Пока бесплатно для всех/.test(await g.locator('.gsh-head').innerText()), 'the page of the service: free for everybody');
    await g.locator('.svs-cta .svs-b1').click(); await g.locator('.kgm-full iframe').waitFor(); ok(true, '«Играть» on the page of the service opens the game itself'); await g.waitForTimeout(800); await g.goBack(); await g.locator('.kgm-full').waitFor({ state: 'detached' }); await g.locator('.kgm-play:not([disabled])').waitFor(); await g.waitForTimeout(500); await shot(g, 'g2-page');
    const t0 = await g.locator('.kgm').innerText(); ok(/Пока бесплатно/.test(t0) && !/€|Оплатить|подписке|платная|приглашению|бета/i.test(t0) && await narrow(g), 'free: no price, no payment, no invitation');
    ok(await g.locator('.kgm-play').count() === 1 && await g.locator('.kgm-own, .kgm-terms').count() === 0, 'one button');
    await g.locator('.kgm-play').click(); await g.locator('.kgm-full iframe').waitFor();
    const ff = await (await g.locator('.kgm-full iframe').elementHandle()).contentFrame(); await ff.waitForFunction(() => window.__ready === 1, null, { timeout: 60000 }); await g.waitForTimeout(1200); await shot(g, 'g3-free-game');
    ok(await ff.evaluate(() => Object.keys(ASSETS.names).includes('market')), 'the whole city, not only the mosque'); await ff.locator('#back').click(); await g.locator('.kgm-full').waitFor({ state: 'detached' });
    await g.context().close();
    let o = await open(1, O, '/app/?go=games'); await o.locator('.kgm-play:not([disabled])').waitFor(); await o.waitForTimeout(400); await shot(o, 'g4-owner'); ok(await o.locator('.kgm-own, .kgm-terms').count() === 0 && await o.locator('.kgm-play').count() === 1, 'the owner sees the same');

    // The payment switched on (here with ?store=pay on the device).
    await sqlFile('kids-games-pay'); await call(O, `lm_games_invite('${uid(2)}')`);
    const m = await q('select m.*, d.a, d.b from chat_msgs m join dms d on d.code = m.code'); ok(m.length === 1 && m[0].b === uid(2), 'an older invitation in «Личные»');
    await o.evaluate(() => localStorage.setItem('lm.store.pay', '1')); await o.goto(BASE + '/app/?go=games'); await o.addStyleTag({ content: NUDGE }); await o.locator('.kgm-own').waitFor();
    g = await open(2, null, `/app/?chat=${m[0].code}`); await g.evaluate(() => localStorage.setItem('lm.store.pay', '1')); await g.locator('.cc-game').waitFor(); await g.waitForTimeout(700); await shot(g, 'g5-message');
    await g.locator('.cc-game').click(); await g.locator('.kgm-play.line').waitFor(); ok(await g.locator('.kgm-own').count() === 0, 'one tap on the message and the person is on the page, with no sign-in');
    await g.waitForTimeout(500); await shot(g, 'g5b-unpaid'); ok(await narrow(g) && await g.locator('text=€23,99').count() === 1, 'not paid: the plaque, both prices, the free mosque');
    await g.locator('.kgm-play.line').click(); await g.locator('.kgm-full iframe').waitFor();
    const f0 = await (await g.locator('.kgm-full iframe').elementHandle()).contentFrame(); await f0.waitForFunction(() => window.__ready === 1, null, { timeout: 60000 });
    ok(await f0.evaluate(() => Object.keys(ASSETS.names).join() === 'm1,m2,m4,m3' && !/€|оплат/i.test(document.body.innerText)), 'the free game holds only the mosque, no other places, no prices');
    await f0.evaluate(() => localStorage.setItem('lm_city_1', JSON.stringify({ p: ['base', 'walls', 'portal', 'drum', 'dome', 'm1', 'm2'], z: 1, done: 1, c: 1 })));
    await f0.locator('#back').click(); await g.locator('.kgm-full').waitFor({ state: 'detached' });
    await g.locator('.kgm-play.line').click(); const f1 = await (await g.locator('.kgm-full iframe').elementHandle()).contentFrame(); await f1.waitForFunction(() => window.__ready === 1, null, { timeout: 60000 });
    await f1.locator('#go').click(); await f1.locator('#fin').waitFor(); await g.waitForTimeout(6000); ok(await f1.evaluate(() => G.P.dome.m.visible && G.P.dome.placed), 'the built mosque is still there'); await shot(g, 'g5c-free-end'); await f1.locator('#city').click(); await g.locator('.kgm-full').waitFor({ state: 'detached' }); ok(await g.locator('.kgm-terms').isVisible(), 'after the mosque: back to the page of the adult');
    const [pay] = await q(`select lm_store_prepare($1, 't2', 'games', 'y', 'a@test.dev', 'ru') p`, [uid(2)]); await q('select _lm_crypto_give($1)', [pay.p.id]); await q('select _lm_crypto_give($1)', [pay.p.id]);
    const [gr] = await q(`select count(*)::int n, extract(day from max(until) - now())::int d from svc_grants where uid = $1`, [uid(2)]); ok(gr.n === 1 && gr.d >= 364, 'the payment opens a year, once');
    await g.goto(BASE + '/app/?go=games'); await g.addStyleTag({ content: '.ai-nudge{display:none!important}' }); await g.locator('.kgm-ok').waitFor(); await g.waitForTimeout(500); await shot(g, 'g5d-paid'); ok(await g.locator('.kgm-play.line').count() === 0, 'paid: «Играть» and the date');
    await g.evaluate(() => localStorage.removeItem('lm_city_1'));
    await g.locator('.kgm-card .kgm-play').click(); await g.locator('.kgm-full iframe').waitFor();
    const f = await (await g.locator('.kgm-full iframe').elementHandle()).contentFrame();
    await f.waitForFunction(() => window.__ready === 1, null, { timeout: 60000 }); await g.waitForTimeout(1500); await shot(g, 'g6-game'); ok(true, 'the game opens over the whole screen');
    const box = await g.locator('.kgm-full').boundingBox(); ok(box.width === 390 && box.height === 844 && await g.evaluate(() => Boolean(document.elementFromPoint(195, 820)?.closest('.kgm-full')) && Boolean(document.elementFromPoint(350, 720)?.closest('.kgm-full'))), 'nothing of the app is above the game');
    ok(await f.evaluate(() => { localStorage.setItem('lm_city_probe', '1'); return localStorage.getItem('lm.onb'); }) === 'done' && await g.evaluate(() => localStorage.getItem('lm_city_probe')) === '1', 'the game keeps its progress on the phone');
    await f.locator('#back').click(); await g.locator('.kgm-full').waitFor({ state: 'detached' }); ok(await g.locator('.kgm-card .kgm-play').isVisible(), '«back» in the game returns to the page');
    await g.locator('.kgm-card .kgm-play').click(); await g.locator('.kgm-full iframe').waitFor(); await g.waitForTimeout(800); await g.goBack(); await g.locator('.kgm-full').waitFor({ state: 'detached' }); ok(await g.locator('.kgm-card .kgm-play').isVisible(), 'and so does the «Back» of the phone');
    await g.evaluate(() => localStorage.setItem('lm_city_1', JSON.stringify({ p: ['base', 'walls', 'portal', 'drum', 'dome', 'm1', 'm2'], z: 1, done: 1, c: 1, cs: 1, g: 1, gs: 1, b: 1, bs: 1 })));
    await g.locator('.kgm-card .kgm-play').click(); const c = await (await g.locator('.kgm-full iframe').elementHandle()).contentFrame();
    await c.waitForFunction(() => window.__ready === 1, null, { timeout: 60000 }); await c.locator('#go').click(); await c.locator('#pgo').waitFor(); await g.waitForTimeout(2500); await shot(g, 'g7-map');
    await c.locator('.pin[data-k=market]').dispatchEvent('click'); await c.locator('#pgo').click(); await g.waitForTimeout(3000); await shot(g, 'g8-market');
    await c.locator('#back').click(); await c.locator('#pgo').waitFor(); await g.waitForTimeout(2500); ok(await g.locator('.kgm-full').count() === 1, '«back» inside a place returns to the map of the city');
    await c.locator('#back').click(); await g.locator('.kgm-full').waitFor({ state: 'detached' }); ok(true, 'and from the map to the app');
    await g.locator('.kgm .pro-back').click(); await tile(g).first().waitFor(); ok(true, 'the tile is in their «Сервисы»');

    // The owner looks as a guest and goes through a payment of a test link (the server without keys: demo).
    const { default: api } = await import('../api/_crypto.js');
    await o.route('**/api/invest?op=crypto-*', async (rt) => { const rq = rt.request(), res = { h: {}, c: 200, setHeader() {}, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; }, end() { return this; } };
      const u = new URL(rq.url()); await api(u.searchParams.get('op'), { method: rq.method(), headers: rq.headers(), query: Object.fromEntries(u.searchParams), body: rq.postData() ? JSON.parse(rq.postData()) : undefined }, res); return rt.fulfill({ status: res.c, contentType: 'application/json', body: JSON.stringify(res.j) }); });
    await o.locator('.kgm-own button').click(); await o.locator('.kgm-terms').waitFor(); ok(true, 'the owner sees the page as a guest does'); await o.locator('.kgm-terms button').first().click(); await shot(o, 'g9-owner-as-guest');
    await o.locator('.kgm-card .kgm-play').first().click(); await o.locator('.cp-coin').first().waitFor(); await o.locator('.cp-soon').scrollIntoViewIfNeeded(); await shot(o, 'g10-coins'); ok(/2[.,]99/.test(await o.locator('.cp-card.row').innerText()), 'the coins, €2.99');
    await o.locator('.cp-coin').first().click(); await o.locator('.cp-amt').waitFor(); await o.locator('.cp-done').waitFor({ timeout: 60000 }); await shot(o, 'g11-done'); await o.locator('.cp-done .pri-btn').click();
    await o.locator('.kgm-ok').waitFor(); await shot(o, 'g12-opened'); ok((await q('select count(*)::int n from svc_grants where uid = $1', [uid(1)]))[0].n === 0, 'demo: the page opens, nothing is granted'); await o.locator('.kgm-own button').click(); await o.locator('.kgm-terms').waitFor({ state: 'detached' });

  } catch (e) { ok(false, e.message); }
  const bad = L.errors.filter((e) => !/permission denied|open-meteo/.test(e)); ok(bad.length === 0, 'no errors on the page ' + bad.slice(0, 5).join(' | '));
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
