// Chats on a bad connection (29.12.2026): nothing hangs, nothing is doubled, nothing is lost, chats I am not in go away.
// LM_DIST=dist LM_DB=<a database with all of supabase/*.sql> LM_PORT=5311 node tests/e2e-chat-reliable.cjs stall|twice|lost|file|ghost|count|blink
const L = require('./e2e-lib.cjs'); const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB });
const Q = async (s, a) => (await su.query(s, a)).rows; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = (n) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const photo = 'data:image/jpeg;base64,' + require('crypto').randomBytes(21000).toString('base64');
async function seed(o) { // {code:{members,msgs,title}}
  await Promise.all([L.db.connect(), su.connect()]);
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't1' $$`);
  await Q('grant execute on function public._lm_ok(uuid,text) to anon');
  const max = Math.max(...Object.values(o).map((x) => x.members));
  for (let n = 1; n <= max; n++) await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created, photo, show_photo) values ($1, 'nick' || $3, true, 'x', $2, 'm', '#8a5a2b', now() - interval '9 days', $4, true)`, [uid(n), n === 1 ? 'Тест' : 'Брат ' + n, String(n), photo]);
  for (const [c, x] of Object.entries(o)) {
    await Q('insert into circles(code, owner) values ($1, $2)', [c, uid(2)]);
    for (let n = 1; n <= x.members; n++) { await Q(`insert into members(code, uid, title, kind, joined) values ($1, $2, $3, 'brothers', now() - interval '9 days')`, [c, uid(n), x.title]);
      await Q(`insert into docs(code, coll, key, data) values ($1, 'circle', $2, $3)`, [c, uid(n), { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]); }
    await Q(`insert into chat_msgs(code, uid, body, created) select $1, ('00000000-0000-4000-a000-' || lpad((2 + i % $2::int)::text, 12, '0'))::uuid, $1 || ' сообщение ' || i || repeat(' слово и ещё немного текста', i % 4), now() - ($3::int - i) * interval '3 minutes' from generate_series(1, $3::int) i`, [c, x.members - 1, x.msgs]);
    await Q(`insert into chat_seen(code,uid,last_id) select $1,$2,max(id) from chat_msgs where code=$1 on conflict do nothing`, [c, uid(1)]);
  }
}
async function phone(br, o, port, cpu) {
  const pg = await L.phone(br, 'A'); await pg.context().routeWebSocket(/supabase\.co/, () => {});
  await pg.context().addInitScript(([u, cs]) => {
    window.__lt = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(e.duration))).observe({ entryTypes: ['longtask'] }); } catch {}
    if (localStorage.getItem('lm.cloud')) return;
    localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.rw.met', '1'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: 't1', name: 'Тест', circle: cs[0][0], circles: cs.map(([code, title]) => ({ code, title, kind: 'brothers' })) }));
  }, [uid(1), Object.entries(o).map(([c, x]) => [c, x.title])]);
  pg.cdp = await pg.context().newCDPSession(pg); if (cpu) await pg.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  pg.base = `http://localhost:${port}`;
  pg.go = async () => { await pg.goto(pg.base + '/app/'); await pg.locator('nav.nav button', { hasText: 'Круг' }).first().click(); await pg.locator('.cf-seg').waitFor({ timeout: 10000 }); await pg.locator('.cf-seg button', { hasText: 'Чаты' }).click(); };
  pg.open = async (c) => { await pg.locator('.wa-row', { hasText: o[c].title.split(' · ')[1] }).first().click(); await pg.locator('.cc-list', { hasText: `${c} сообщение ${o[c].msgs}` }).waitFor({ timeout: 10000 }); };
  return pg;
}
const O = { ra: { members: 3, msgs: 90, title: 'Братья · Первый' }, rb: { members: 3, msgs: 20, title: 'Братья · Второй' } };
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t); };
const PARTS = {
  // requests hang without an answer; then the network is fine again
  async stall({ pg, say, sees, net }) {
    await pg.open('ra'); await wait(1000); net.hang = true; await wait(6000); net.hang = false;
    await say('после зависания'); const ms = await sees('после зависания', 25000);
    ok(ms > 0, `the chat comes back by itself: ${ms} ms after the network`);
    net.hang = true; await wait(4000); net.hang = false; await say('сеть вернулась'); await pg.evaluate(() => window.dispatchEvent(new Event('online')));
    const m2 = await sees('сеть вернулась', 5000); ok(m2 > 0 && m2 < 3000, `at once when the phone says «online»: ${m2} ms`);
  },
  async twice({ pg, type, rows, net, bub }) {
    await pg.open('ra'); await wait(800);
    net.lose = true; await type('один раз'); await wait(1500);
    ok(await rows('один раз') === 1 && await bub('один раз') === 1 && !await pg.locator('.cc-m.failed').count(), 'a lost answer: one bubble, sent');
    // the answer is lost and the check after it does not get through either; the poll finds it later
    net.dead = true; await type('второй случай'); await wait(1200); ok(await pg.locator('.cc-m.failed').count() === 1, 'no connection at all: «Не отправлено»');
    ok(await rows('второй случай') === 1, 'though the server has it'); net.dead = false; await wait(4000);
    ok(await bub('второй случай') === 1 && !await pg.locator('.cc-m.failed').count(), 'when the connection is back it turns into the sent one'); net.lose = false;
    net.block = true; await type('третий'); await wait(1500); net.block = false; await pg.locator('.cc-m.failed').click(); await wait(2000);
    ok(await rows('третий') === 1 && await bub('третий') === 1 && !await pg.locator('.cc-m.failed').count(), 'really not sent: a tap sends it once');
    await type('да'); await type('да'); await wait(2500); ok(await rows('да') === 2 && await bub('да') === 2, 'the same words sent twice on purpose stay two');
    net.block = true; await type('да'); await wait(4500); net.block = false; ok(await pg.locator('.cc-m.failed').count() === 1, 'an older «да» is not taken for the unsent one');
    await pg.locator('.cc-m.failed').click({ button: 'right' }); await pg.locator('.cc-menu button', { hasText: 'Удалить' }).click(); await wait(500);
    ok(!await pg.locator('.cc-m.failed').count() && await rows('да') === 2, '«Удалить» throws the unsent one away'); ok(!pg.dialogs.length, 'without a question');
  },
  async lost({ pg, type, rows, net, bub, back }) {
    const field = () => pg.locator('textarea').last();
    await pg.open('ra'); await wait(500); await field().fill('черновик важный'); await back(); await pg.open('rb'); await wait(400);
    ok(await field().inputValue() === '', 'another chat has its own empty field'); await back(); await pg.open('ra'); await wait(500);
    ok(await field().inputValue() === 'черновик важный', 'the draft is there after another chat'); await wait(1800);
    await pg.go(); await pg.open('ra'); await wait(400); ok(await field().inputValue() === 'черновик важный', 'and after the app was opened anew');
    net.block = true; await type('без сети'); await wait(1200); ok(await field().inputValue() === '', 'a sent text leaves the field');
    await back(); await pg.open('rb'); await wait(400); ok(!await bub('без сети'), 'not shown in another chat'); await back(); await pg.open('ra').catch(() => {}); await wait(500);
    ok(await pg.locator('.cc-m.failed', { hasText: 'без сети' }).count() === 1, 'the unsent message waits after another chat'); await wait(1800);
    await pg.go(); await pg.open('ra'); await wait(400); ok(await pg.locator('.cc-m.failed', { hasText: 'без сети' }).count() === 1, 'and after the app was opened anew');
    net.block = false; await pg.locator('.cc-m.failed').click(); await wait(1800); ok(await rows('без сети') === 1 && await bub('без сети') === 1, 'a tap sends it once');
    await pg.go(); await pg.open('ra'); await wait(400); ok(await field().inputValue() === '' && !await pg.locator('.cc-m.failed').count(), 'nothing is left over');
  },
  async file({ pg, net }) {
    const files = async () => (await Q(`select count(*)::int n from chat_msgs where kind='file' and uid=$1`, [uid(1)]))[0].n;
    const pick = (name) => pg.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from('привет '.repeat(60)) });
    await pg.open('ra'); await wait(1200); const go = pg.locator('.cc-send').last();
    net.lose = true; await pick('one.txt'); await go.click(); await wait(2500); ok(await files() === 1 && await pg.locator('.cc-m', { hasText: 'one.txt' }).count() === 1, 'a file whose answer was lost: there once, sent');
    net.dead = true; await pick('two.txt'); await go.click(); await wait(2500); ok(await files() === 2, 'the server has the second one, the phone does not know');
    net.dead = net.lose = false; await go.click(); await wait(2500); ok(await files() === 2 && await pg.locator('.cc-m', { hasText: 'two.txt' }).count() === 1, '«Отправить» again does not make a second one');
  },
  // the numbers for Хаким (src/circleHits.ts, circle-watch.sql): each trouble once, nothing about whom
  async count({ pg, type, net }) {
    await pg.open('ra'); await wait(800);
    net.hang = false; net.dead = true; await wait(7500); await type('счёт'); await wait(1500); net.dead = false; await wait(4000); await pg.locator('.cc-m.failed').click(); await wait(1500);
    await pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(1000);
    const d = Object.fromEntries((await Q('select k, n from lm_cw_days')).map((x) => [x.k, x.n])); ok(d.open === 1 && d.lost === 1 && d.unsent === 1 && d.later === 1 && Object.keys(d).length === 4, `one of each: ${JSON.stringify(d)}`);
    ok(net.hits.length && net.hits.every((b) => Object.keys(b).join() === 'p' && !/[0-9a-f]{8}-|ra"/.test(JSON.stringify(b))), `only numbers leave the phone: ${JSON.stringify(net.hits)}`);
  },
  // one request that did not come through is not «Нет связи»; the phone asleep is not either; a real loss still is
  async blink({ pg, say, sees, net }) {
    await pg.open('ra'); await wait(3500); const seen = () => pg.evaluate(() => window.__noNet || 0);
    await pg.evaluate(() => { new MutationObserver(() => { if (/Нет связи, сообщения/.test(document.body.innerText)) window.__noNet = (window.__noNet || 0) + 1; }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    for (let i = 0; i < 2; i++) { net.once = true; for (let k = 0; k < 40 && net.once; k++) await wait(100); await wait(2500); }
    ok(!net.once && !await seen(), 'one broken request, twice: no «Нет связи»'); await say('после сбоя'); ok(await sees('после сбоя', 6000) > 0, 'messages go on coming');
    const see = (v) => pg.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    net.hang = true; await wait(3500); await see('hidden'); await wait(11000); net.hang = false; await see('visible'); await wait(2500);
    ok(!await seen(), 'the phone slept with a request on the way: no «Нет связи»'); await say('проснулся'); ok(await sees('проснулся', 6000) > 0, 'and the chat goes on');
    net.dead = true; await wait(5500); ok(await seen() > 0, 'no connection for real: it is said'); net.dead = false; await wait(3000);
    ok(!/Нет связи, сообщения/.test(await pg.locator('body').innerText()), 'and goes away when the connection is back');
  },
  // a chat I am not in goes away (three answers, 30 s each); a chat of mine stays
  async ghost({ pg }) {
    await Q(`delete from members where code='rb' and uid=$1`, [uid(1)]); const row = (t) => pg.locator('.wa-row', { hasText: t }).count();
    ok(await row('Второй') === 1, 'the dead chat is in the list'); const t0 = Date.now();
    while (Date.now() - t0 < 110000 && await row('Второй')) await wait(1000);
    ok(!await row('Второй'), `it has left by itself, ${Math.round((Date.now() - t0) / 1000)} s`); ok(await row('Первый') === 1, 'the living one stays');
  },
};
(async () => {
  const port = Number(process.env.LM_PORT || 5311), part = process.argv[2]; await seed(O); L.server(port);
  const br = await L.chromium.launch(), pg = await phone(br, O, port, 0), net = {};
  if (part === 'ghost') await pg.context().addInitScript(() => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'h.' + btoa(JSON.stringify({ sub: 'x', email: 'a@b.c', exp: 4e9 })) + '.s', refresh_token: 'r', expires_at: 4e9, user: { id: 'x', email: 'a@b.c' } })); });
  if (part === 'count') { // as on the real site, in a real browser
    await Q('truncate lm_cw_days'); net.hits = []; pg.base = 'https://living-muslim.app';
    await pg.context().addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); const ua = navigator.userAgent.replace('Headless', ''); Object.defineProperty(navigator, 'userAgent', { get: () => ua }); });
    await pg.context().route(/^https:\/\/living-muslim\.app\//, async (rt) => rt.fulfill({ response: await rt.fetch({ url: rt.request().url().replace('https://living-muslim.app', `http://localhost:${port}`) }) }));
  }
  await pg.context().route(/rest\/v1\/rpc\//, async (rt) => {
    if (net.hits && /lm_cw_hit/.test(rt.request().url())) net.hits.push(rt.request().postDataJSON());
    const u = rt.request().url(), send = /lm_chat_send/.test(u), file = /lm_chat_file_send/.test(u);
    if (net.hang) return; // never answered
    if (net.once && /lm_chat_list/.test(u)) { net.once = false; return rt.abort(); }
    if (send && net.lose) { const b = rt.request().postDataJSON(); await Q('select lm_chat_send($1,$2,$3,$4,$5,$6)', [b.p_uid, b.p_token, b.p_code, b.p_body, b.p_ref, b.p_kind]); return rt.abort(); }
    if (file && net.lose) { const b = rt.request().postDataJSON(); await Q('select lm_chat_file_send(p_uid => $1, p_token => $2, p_code => $3, p_kind => $4, p_meta => $5, p_body => $6, p_ref => $7, p_b64 => $8)', [b.p_uid, b.p_token, b.p_code, b.p_kind, b.p_meta, b.p_body, b.p_ref, b.p_b64]); return rt.abort(); }
    if (net.dead || (send && net.block)) return rt.abort();
    return rt.fallback();
  });
  await pg.go();
  await PARTS[part]({ pg, net, say: (t) => Q(`insert into chat_msgs(code,uid,body) values('ra',$1,$2)`, [uid(2), t]),
    sees: async (t, ms) => { const t0 = Date.now(); try { await pg.locator('.cc-list', { hasText: t }).waitFor({ timeout: ms }); return Date.now() - t0; } catch { return 0; } },
    type: async (t) => { await pg.locator('textarea').last().fill(t); await pg.locator('.cc-send').last().click(); }, back: async () => { await pg.goBack(); await wait(500); },
    rows: async (t) => (await Q('select count(*)::int n from chat_msgs where body=$1 and uid=$2', [t, uid(1)]))[0].n, bub: (t) => pg.locator('.cc-m', { hasText: t }).count() });
  const e = [...new Set(L.errors)].filter((x) => /PAGEERR/.test(x)); ok(!e.length, `no errors on the page ${e.join(' ')}`);
  console.log(bad ? `FAILED ${bad} of ${n}` : `ALL OK, ${n}`); await br.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
