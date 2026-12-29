// «Круг» in the room of Хаким (29.12.2026, src/components/CircleWatch.tsx) and its line in the digest of Хадиджа. The server is faked.
// Run: npm run build, then NODE_PATH=$(npm root -g) node tests/e2e-circle-watch.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'circle-watch') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }), add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mon = add(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) - 7);
const P = (ms, note, x = {}) => ({ ok: true, ms, note, ...x });
const parts = (x = {}) => ({ msg: P(1200, 'Текст, голосовое и фото дошли, двойных нет'), circ: P(600, 'Список открылся, цифра непрочитанных верная'), feed: P(1900, 'Посты и фото на месте'), call: P(800, 'Вызов дошёл, сервер связи отвечает'), ...x });
let id = 0; const run = (day, lvl = 'ok', title = 'Круг работает', p = parts(), x = {}, whole = true, hm = '05:30') => ({ id: ++id, at: `${day}T${hm}:00Z`, day, whole, lvl, title, data: { parts: p, sub: '', found: null, ...x } });
const past = [...[0, 1, 2, 3, 4, 5, 6].map((n) => run(add(mon, n - 7), 'ok', '', parts({ msg: P(1400, ''), feed: P(2000, '') }))), ...[0, 1, 2, 3, 4, 5, 6].map((n) => run(add(mon, n), n === 3 ? 'warn' : 'ok', n === 3 ? 'Лента открывается медленно' : '', parts({ msg: P(1000, ''), feed: P(2600, '') })))];
const hits = { [add(today, -1)]: { open: 212, lost: 3, unsent: 2, later: 2, call: 9 } }; for (let n = 0; n < 7; n++) { hits[add(mon, n - 7)] ??= { open: 100, lost: 4, unsent: 2 }; hits[add(mon, n)] ??= { open: 100, lost: 1, unsent: 1 }; }
const good = run(today), base = (x) => ({ today, now: new Date().toISOString(), alarm: {}, last: good, full: good, runs: [...past, good], hits, since: add(mon, -7), ...x });
const slow = run(today, 'warn', 'Лента открывается медленно', parts({ feed: P(6100, 'Посты и фото на месте', { slow: true, was: 1900 }) }), { sub: 'Остальное работает.', task: true, found: { t: 'Долго грузятся фото в новых постах', p: 'Самое большое весит 4000 КБ, обычно около 300 КБ.' } });
const msgBad = { msg: { ok: false, ms: 0, title: 'Сообщения не доходят', note: 'x' }, call: P(800, 'Вызов дошёл') };
const broken = run(today, 'bad', 'Сообщения не доходят', msgBad, { task: true, urgent: true, found: { t: 'Сообщения не доходят', p: 'Сервер принял сообщение, но второй участник не увидел его за 10 секунд.' } }, false, '09:20');
const fixed = run(today, 'ok', 'Круг работает', { msg: P(900, 'Сообщение дошло'), call: P(700, 'Вызов дошёл') }, {}, false, '10:20');
const kh = { cfg: null, items: [], digests: [{ id: 1, day: today, slot: 'am', at: `${today}T07:00:00Z`, pushed: 1, data: {}, text: 'Срочного нет. Нужно от тебя: 1 (статья).\nКруг: всё работает, сообщение дошло за 1,2 секунды.\nЮсуф и Марьям: вчера написали 6 человек.' }] };
const hk = { last: [], day: [], open: [], settings: {}, reports: [], incidents: [], today: { people: 1, signins: 0, errors: 0 }, subs: 1 };
(async () => {
  await new Promise((r) => srv.listen(5241, r)); const b = await chromium.launch(); let checks = 0;
  const open = async (d, { vp = { width: 390, height: 844 }, dark = false, q = 'agent=hakim&tab=circle', wait = '.cw-top, .hk .hk-warn' } = {}) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.addInitScript((k) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })); if (k) localStorage.setItem('lm.theme', 'dark'); }, dark);
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url(); const js = (x, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.includes('hakim=circle')) { checks++; return js({ error: 'PUSH_SECRET is not set' }, 403); }
      if (u.endsWith('lm_admin_cw')) return d ? js(d) : js({}, 404);
      return js(u.endsWith('lm_kh_state') ? kh : u.endsWith('lm_admin_hakim') ? hk : u.includes('lm_rashid_state') ? { cfg: { hired: true }, st: {}, days: [], weeks: [], geo: [], serp: [], reviews: {}, tasks: { list: [] }, urls: { known: 0, fresh: [], by: {} } } : u.endsWith('lm_is_admin') ? true : u.endsWith('lm_team_me') ? { role: 'super', fresh: true, email: 'owner@test.dev', nick: '' } : null); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(`http://localhost:5241/hq?${q}`); await p.locator(wait).first().waitFor({ timeout: 15000 }); await p.waitForTimeout(500); return p;
  };
  const text = (p) => p.locator('.hk').innerText(), shot = (p, n) => p.screenshot({ path: OUT + n + '.png', fullPage: true });
  const fits = (p) => p.evaluate(() => [...document.querySelectorAll('.kh-dig, .kh-dig *')].filter((e) => !(e instanceof SVGElement)).every((e) => e.getBoundingClientRect().right <= innerWidth + 0.5));
  const [p, s, br, fx, un, first, none] = await Promise.all([open(base()), open(base({ last: slow, full: slow })), open(base({ last: broken, alarm: { msg: broken.at } })), open(base({ last: fixed, full: run(today, 'once', 'Сообщения не доходят', parts(msgBad)) })), open(null), open(base({ last: null, full: null, runs: [], hits: {}, since: null })), open(base({ last: run(today, 'none', 'Проверить не получилось', undefined, { parts: undefined }) }))]);
  let t = await text(p); await shot(p, '1-ok');
  ok(/Проверено сегодня в/.test(t) && t.includes('Круг работает') && /Сообщения[\s\S]*1,2 с[\s\S]*Круги[\s\S]*0,6 с[\s\S]*Лента[\s\S]*1,9 с[\s\S]*Звонки[\s\S]*0,8 с/.test(t), 'the day', t);
  ok(t.includes('из 212 открытий') && t.includes('все потом дошли') && t.includes('из 9 звонков'), 'the people yesterday');
  ok(/Сообщение доходит\s+1,4 с\s+1,0 с/.test(t) && /Чат терял связь\s+28\s+\d+/.test(t) && t.includes('Четверг: Лента открывается медленно') && t.includes('Лента открывается за 2,6 с вместо 2,0.') && t.includes('Сообщение доходит за 1,0 с вместо 1,4.'), 'the week', t);
  ok(await fits(p) && !p.errs.length, 'fits a phone, no page errors', p.errs);
  await p.getByRole('button', { name: 'Проверить сейчас' }).click(); await p.locator('.hk-warn', { hasText: 'только на основном сайте' }).waitFor(); ok(checks === 1, '«Проверить сейчас» on a test link says why not');
  await p.locator('.cw-how summary').click(); ok((await text(p)).includes('удаляются со всеми сообщениями'), 'how he checks');
  t = await text(s); await shot(s, '2-slow'); ok(t.includes('Лента открывается медленно') && t.includes('Остальное работает.') && t.includes('Вчера было 1,9 с') && t.includes('Долго грузятся фото') && t.includes('Отдал Claude, исправление придёт тебе на «Выложить»'), 'slower', t);
  t = await text(br); await shot(br, '3-broken'); ok(t.includes('Сообщения не доходят') && t.includes('Хаким уже ищет причину') && t.includes('Посты и фото на месте') && await br.locator('.cw-row .hk-dot.r').count() === 1, 'broken by day: the rest is from the morning', t);
  ok((await text(fx)).includes('Круг работает') && !await fx.locator('.cw-row .hk-dot.r').count(), 'works again after a failure');
  ok((await text(un)).includes('circle-watch.sql'), 'before the SQL it says so'); t = await text(first); ok(t.includes('Первая проверка будет') && t.includes('Телефоны только начали считать') && !t.includes('Итог недели'), 'the first day', t); await shot(first, '4-first');
  t = await text(none); ok(t.includes('Проверить не получилось') && t.includes('ничего не известно'), 'the check did not run: it does not say «works»', t);
  const [k, dk] = await Promise.all([open(base(), { q: 'agent=khadija', wait: '.kh-dig' }), open(base({ last: slow, full: slow }), { vp: { width: 340, height: 700 }, dark: true })]);
  ok(await k.locator('.kh-dig p b', { hasText: 'Круг:' }).count() === 1, 'the line of the digest'); await shot(k, '5-digest'); ok(await fits(dk), 'a small dark phone'); await shot(dk, '6-dark');
  await k.locator('.kh-dig a', { hasText: 'Открыть отчёт' }).click(); await k.locator('.cw-top').waitFor({ timeout: 10000 }); ok(true, '«Открыть отчёт» leads to the tab');
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
