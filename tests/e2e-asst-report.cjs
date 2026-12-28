// «Юсуф и Марьям» in the room of Хадиджа (28.12.2026, src/components/AsstReport.tsx): the digest line, the report, the week.
// The server is faked. Run: npm run build, then NODE_PATH=$(npm root -g) node tests/e2e-asst-report.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'asst-report') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const S = (p) => ({ from: '2026-12-27', to: '2026-12-27', n: 0, fresh: 0, acct: 0, nick: 0, sad: 0, q: 0, bad: 0, none: 0, by: [], topics: [], why: [], ...p });
const by = (a, b) => [{ who: 'yusuf', n: a[0], q: a[1], bad: a[2], none: 0 }, { who: 'maryam', n: b[0], q: b[1], bad: b[2], none: 0 }];
const yday = S({ n: 6, fresh: 4, acct: 1, nick: 1, sad: 1, q: 14, bad: 2, by: by([4, 9, 2], [2, 5, 0]), topics: [{ t: 'faith', n: 5 }, { t: 'signin', n: 4 }, { t: 'prayer', n: 3 }, { t: 'nikah', n: 2 }], why: [{ who: 'yusuf', q: 'Не удалось войти по коду.', note: 'Юсуф дважды дал один и тот же совет.' }] });
const mark = (id, st, p) => ({ id, day: '2026-12-27', who: 'yusuf', res: 'unknown', q: 'Как поменять почту в аккаунте?', note: 'Ответил общими словами, кнопку не назвал.', st, task: '', tries: 0, ...p });
const report = { since: '2026-12-10', today: S(), yday, cur: yday, silent: null,
  marks: [mark('1', 'task'), mark('2', 'ready', { res: 'wrong', q: 'Можно ли слушать Коран без интернета?', note: 'Сказал «нет», а в приложении это есть.' }), mark('3', 'ok', { who: 'maryam', q: 'Где посмотреть прошлые звонки?', note: '', day: '2026-12-26' })],
  week: { wk: '2026-12-21', better: 'Не знали ответа 4 раза вместо 9: справочник дополнен.', worse: 'Трое недовольны, все из-за кода для входа.', idea: 'Пусть Юсуф сразу предлагает вход через Google', why: 'Код из письма не нашли трое.', st: '',
    sum: S({ from: '2026-12-21', to: '2026-12-27', n: 31, fresh: 19, acct: 6, nick: 4, bad: 4, sad: 3 }), prev: S({ from: '2026-12-14', to: '2026-12-20', n: 24, fresh: 15, acct: 3, nick: 2, bad: 9, sad: 2 }) } };
const kh = { cfg: null, items: [], digests: [{ id: 1, day: '2026-12-28', slot: 'am', at: '2026-12-28T07:00:00Z', pushed: 1, data: {}, text: 'Ас-саляму алейкум, Ильгиз. Срочного нет. Нужно от тебя: 1 (статьи 1).\nХаким: сайт работал весь день.\nЮсуф и Марьям: вчера написали 6 человек, 4 новичка, 1 зарегистрировался. На 2 вопроса ответили плохо, отдала Claude.' }] };
(async () => {
  await new Promise((r) => srv.listen(5233, r));
  const b = await chromium.launch(); const sent = [];
  const open = async (vp, rep, dark, q = '') => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.addInitScript((d) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })); if (d) localStorage.setItem('lm.theme', 'dark'); }, dark);
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url(); const js = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (/lm_tasks_patch_admin|lm_admin_ar_idea/.test(u)) { sent.push([u.split('/rpc/')[1], r.request().postDataJSON()]); if (u.includes('idea')) rep.week.st = 'yes'; return js(1); }
      if (u.endsWith('lm_admin_ar')) return rep ? js(rep) : r.fulfill({ status: 404, body: '{}' });
      return js(u.endsWith('lm_kh_state') ? kh : u.includes('lm_rashid_state') ? { cfg: { hired: true }, st: {}, days: [], weeks: [], geo: [], serp: [], reviews: {}, tasks: { list: [] }, urls: { known: 0, fresh: [], by: {} } } : u.endsWith('lm_is_admin') ? true : u.endsWith('lm_team_me') ? { role: 'super', fresh: true, email: 'owner@test.dev', nick: '' } : null); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(`http://localhost:5233/hq?agent=khadija${q}`); await p.locator('.kh-room').waitFor({ timeout: 15000 }); await p.waitForTimeout(600); return p;
  };
  const fits = (p) => p.evaluate(() => [...document.querySelectorAll('.kh-room .kh-dig, .kh-room .kh-dig *, .ar-n *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 0.5));
  const p = await open({ width: 390, height: 844 }, report);
  const line = p.locator('.kh-dig p', { hasText: 'Юсуф и Марьям:' });
  ok(await line.locator('b').innerText() === 'Юсуф и Марьям:', 'the line of the digest'); await p.screenshot({ path: OUT + '1-digest.png', fullPage: true });
  await p.getByRole('button', { name: 'Открыть отчёт' }).click(); await p.locator('.ar-n').waitFor();
  const t = await p.locator('.kh-room').innerText();
  ok(/6\s*написали/.test(t) && t.includes('4 человека, 9 вопросов, ответил на 7') && t.includes('2 человека, 5 вопросов, ответила на 5') && t.includes('Недоволен 1 человек'), 'the numbers of yesterday', t);
  ok(['Claude дописывает справочник', 'Готово, ждёт твоего «Выложить»', 'Проверила: теперь отвечает верно', 'Юсуф ответил неточно', 'Марьям не знала ответа'].every((x) => t.includes(x)), 'the cards', t);
  ok(/Написали\s+24\s+31/.test(t) && t.includes('Стало хуже'), 'the week', t); ok(await fits(p), 'phone: all fits'); await p.screenshot({ path: OUT + '2-report.png', fullPage: true });
  await p.getByRole('button', { name: 'Отдать Claude' }).click(); await p.locator('.ar-st', { hasText: 'Отдано Claude' }).waitFor();
  const task = sent.find((x) => x[0] === 'lm_tasks_patch_admin')?.[1].p_add?.[0]; ok(task?.code && task.st === 'took' && task.from === 'kh:week' && /итоге недели/.test(task.by), '«Отдать Claude» makes the task', sent);
  await p.getByRole('button', { name: 'Сегодня', exact: true }).last().click(); ok((await p.locator('.kh-room').innerText()).includes('Никто не писал.'), 'an empty day');
  await p.getByRole('button', { name: 'Срочное сразу' }).click(); ok(await p.locator('.kh-sw', { hasText: 'Не отвечают людям' }).locator('input').isChecked(), 'the switch of the alarm'); ok(!p.errs.length, 'no page errors', p.errs);
  const n = await open({ width: 390, height: 844 }, { ...report, since: null, marks: [], week: null }, false, '&tab=asst'); ok((await n.locator('.kh-room').innerText()).includes('Отчёт начнётся'), 'the first day, opened from a push'); await n.screenshot({ path: OUT + '3-empty.png' });
  const x = await open({ width: 390, height: 844 }, null, false, '&tab=asst'); ok((await x.locator('.kh-room').innerText()).includes('assistants-report.sql'), 'before the SQL it says so');
  const s = await open({ width: 340, height: 700 }, { ...report, silent: '2026-12-28T13:20:00Z' }, true, '&tab=asst'); ok(await fits(s) && (await s.locator('.kh-urg').innerText()).includes('с 14:20'), 'a small dark phone, the alarm'); await s.screenshot({ path: OUT + '4-dark.png', fullPage: true });
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
