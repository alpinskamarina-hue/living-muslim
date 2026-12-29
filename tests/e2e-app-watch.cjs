// «Приложение» in the room of Хаким (29.12.2026, src/components/AppWatch.tsx) and its line in the digest of Хадиджа. The server is faked.
// Run: npm run build, then NODE_PATH=$(npm root -g) node tests/e2e-app-watch.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'app-watch') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }), add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mon = add(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) - 7);
const now = `${today}T05:34:00Z`, P = (t, ms, note, x = {}) => ({ t, ok: true, ms, note, at: now, ...x }), F = (t, note, x = {}) => ({ t, ok: false, ms: 0, note, at: now, n: 2, ...x });
const parts = (x = {}) => ({ today: P('Сегодня', 1100, 'Намазы и привычки на месте'), growth: P('Развитие', 900, 'Коран, сунна-намазы, книги, курсы'), goals: P('Цели', 800, 'Цели, Планы и Прогресс'), services: P('Страница «Сервисы»', 1200, 'Все полки на месте'),
  's:prayer': P('Время намаза', 900, 'Время пяти намазов на месте'), 's:quran': P('Коран', 1300, 'Список сур на месте'), 's:mosques': P('Мечети рядом', 1900, 'Карта и список на месте'), 's:zakat': P('Закят', 800, 'Калькулятор на месте'), 's:sadaqa': P('Садака', 800, 'Дни садаки на месте'), 's:basket': P('Корзина', 2100, 'Список и бюджет на месте'), 'c:sira': P('Сира', 400, 'Страница и файлы отвечают'), ...x });
const shelves = [{ id: 'a', t: 'Намаз и Коран', l: ['prayer', 'quran', 'mosques'] }, { id: 'b', t: 'Рамадан, умра и садака', l: ['zakat', 'sadaqa'] }, { id: 'c', t: 'Семья и дом', l: ['basket'] }];
let id = 0; const run = (day, lvl = 'ok', title = 'Всё открывается', ms = {}) => ({ id: ++id, at: `${day}T05:34:00Z`, day, whole: true, lvl, title, data: { ms: { 's:basket': 2200, 's:mosques': 2000, 's:quran': 1600, 's:zakat': 700, ...ms } } });
const past = [...[0, 1, 2, 3, 4, 5, 6].map((n) => run(add(mon, n - 7))), ...[0, 1, 2, 3, 4, 5, 6].map((n) => run(add(mon, n), n === 2 ? 'warn' : 'ok', n === 2 ? '«Корзина» открывается медленно' : '', { 's:basket': 2900, 's:mosques': 1900, 's:quran': 1300 }))];
const cur = { at: now, parts: parts(), shelves, shots: {}, lvl: 'ok', title: 'Всё открывается', sub: '', found: null }, good = run(today);
const base = (x = {}, c = {}) => ({ today, now: new Date().toISOString(), alarm: {}, req: null, last: good, full: good, runs: [...past, good], errors: 2, errors_was: 3, cur: { ...cur, ...c }, ...x });
const kh = { cfg: null, items: [], digests: [{ id: 1, day: today, slot: 'am', at: `${today}T07:00:00Z`, pushed: 1, data: {}, text: 'Срочного нет. Нужно от тебя: 1 (статья).\nПриложение: всё открывается, сервисов 27 из 27. Медленнее всех «Корзина», 2,1 секунды.\nКруг: всё работает, сообщение дошло за 0,3 секунды.' }] };
const hk = { last: [], day: [], open: [], settings: {}, reports: [], incidents: [], today: { people: 1, signins: 0, errors: 0 }, subs: 1 };
(async () => {
  await new Promise((r) => srv.listen(5243, r)); const b = await chromium.launch(); let checks = 0;
  // the picture the robot sends: a real small jpeg of the size it takes
  const sp = await b.newPage({ viewport: { width: 390, height: 440 } }); await sp.setContent('<body style="margin:0;background:#11553a;color:#fff;font:700 30px serif;padding:30px">До Зухра · 11:43</body>'); const pic = `data:image/jpeg;base64,${(await sp.screenshot({ type: 'jpeg', quality: 45 })).toString('base64')}`; await sp.close();
  const open = async (d, { vp = { width: 390, height: 844 }, dark = false, q = 'agent=hakim&tab=app', wait = '.cw-top, .hk .hk-warn' } = {}) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.addInitScript((k) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })); if (k) localStorage.setItem('lm.theme', 'dark'); }, dark);
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url(); const js = (x, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
      if (u.includes('hakim=app')) { checks++; return js({ error: 'PUSH_SECRET is not set' }, 403); }
      if (u.endsWith('lm_admin_aw')) return d ? js(d) : js({}, 404);
      return js(u.endsWith('lm_kh_state') ? kh : u.endsWith('lm_admin_hakim') ? hk : u.includes('lm_rashid_state') ? { cfg: { hired: true }, st: {}, days: [], weeks: [], geo: [], serp: [], reviews: {}, tasks: { list: [] }, urls: { known: 0, fresh: [], by: {} } } : u.endsWith('lm_is_admin') ? true : u.endsWith('lm_team_me') ? { role: 'super', fresh: true, email: 'owner@test.dev', nick: '' } : null); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(`http://localhost:5243/hq?${q}`); await p.locator(wait).first().waitFor({ timeout: 15000 }); await p.waitForTimeout(500); return p;
  };
  const text = (p) => p.locator('.hk').innerText(), shot = (p, n) => p.screenshot({ path: OUT + n + '.png', fullPage: true });
  const fits = (p) => p.evaluate(() => [...document.querySelectorAll('.kh-dig, .kh-dig *')].filter((e) => !(e instanceof SVGElement)).every((e) => e.getBoundingClientRect().right <= innerWidth + 0.5));
  const broke = base({ alarm: { 's:zakat': now } }, { parts: parts({ 's:zakat': F('Закят', 'Открылась главная') }), shots: { 's:zakat': pic }, lvl: 'bad', title: '«Закят» не открывается', sub: 'Остальное работает, сервисов 5 из 6.', task: true, urgent: true, found: { t: '«Закят»: открылась главная', p: 'Проверил дважды, в 06:34 и в 06:50. Вчера всё было хорошо.', k: 's:zakat' } });
  const slow = base({}, { parts: parts({ 's:basket': P('Корзина', 6100, 'Список и бюджет на месте', { slow: true, was: 2000 }) }), lvl: 'warn', title: '«Корзина» открывается медленно', sub: 'Остальное работает.', task: true, found: { t: 'Открывается 6,1 секунды', p: 'Обычно 2 секунды. Проверил дважды подряд.', k: 's:basket' } });
  const [p, br, s, un, first, none, going] = await Promise.all([open(base()), open(broke), open(slow), open(null), open(base({ last: null, full: null, runs: [], errors: 0, errors_was: 0, cur: {} })), open(base({ last: { ...good, lvl: 'none' } })), open(base({ req: { mode: 'full', at: now } }))]);
  let t = await text(p); await shot(p, '1-ok');
  ok(/Проверено сегодня в/.test(t) && t.includes('Всё открывается') && /Сегодня[\s\S]*1,1 с[\s\S]*Развитие[\s\S]*0,9 с[\s\S]*Цели[\s\S]*0,8 с[\s\S]*Страница «Сервисы»[\s\S]*1,2 с/.test(t) && t.includes('Сервисы внутри: 6 из 6') && /Намаз и Коран\s*3 из 3/.test(t), 'the day', t);
  ok(/Ошибки на телефонах людей\s*вчера, обычно около 3 в день\s*2/.test(t) && t.includes('Среда: «Корзина» открывается медленно') && /Корзина\s+2,2 с\s+2,9 с\s+Мечети рядом\s+2,0 с\s+1,9 с\s+Коран/.test(t), 'the errors, the week', t);
  ok(!await p.locator('.aw-sh .cw-row').first().isVisible(), 'the shelves are closed while all is well'); await p.locator('.aw-sh summary').first().click(); ok((await text(p)).includes('Карта и список на месте'), 'a shelf opens'); await shot(p, '2-shelf');
  ok(await fits(p) && !p.errs.length, 'fits a phone, no page errors', p.errs);
  await p.getByRole('button', { name: 'Проверить сейчас' }).click(); await p.locator('.hk-warn', { hasText: 'только на основном сайте' }).waitFor(); ok(checks === 1, '«Проверить сейчас» on a test link says why not');
  await p.locator('.cw-how summary').click(); ok((await text(p)).includes('Аккаунта у него нет'), 'how he checks');
  t = await text(br); await shot(br, '3-broken'); ok(t.includes('«Закят» не открывается') && t.includes('Вот что увидел робот:') && t.includes('Хаким уже ищет причину') && /Рамадан, умра и садака\s*1 из 2/.test(t) && await br.locator('.aw-sh[open] .hk-dot.r').count() === 2 && await br.locator('.aw-shot').evaluate((e) => e.naturalWidth > 0), 'broken: the shelf is open, the picture is there', t);
  t = await text(s); await shot(s, '4-slow'); ok(t.includes('Обычно 2,0 с') || t.includes('Отдал Claude'), 'slow', t);
  ok((await text(un)).includes('app-watch.sql'), 'before the SQL it says so'); t = await text(first); ok(t.includes('Первая проверка будет') && !t.includes('Итог недели') && !t.includes('Сервисы внутри'), 'the first day', t);
  t = await text(none); ok(t.includes('Проверить не получилось') && t.includes('ничего не говорит') && t.includes('Ниже прошлая проверка'), 'the robot did not run', t); ok(await going.getByRole('button', { name: /Робот проверяет/ }).isDisabled(), 'on its way');
  const [k, dk] = await Promise.all([open(base(), { q: 'agent=khadija', wait: '.kh-dig' }), open(broke, { vp: { width: 340, height: 700 }, dark: true })]);
  ok(await k.locator('.kh-dig p b', { hasText: 'Приложение:' }).count() === 1, 'the line of the digest'); await shot(k, '5-digest'); ok(await fits(dk), 'a small dark phone'); await shot(dk, '6-dark');
  await k.locator('.kh-dig a', { hasText: 'Открыть отчёт' }).first().click(); await k.locator('.aw .cw-top').waitFor({ timeout: 10000 }); ok(true, '«Открыть отчёт» leads to the tab');
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
