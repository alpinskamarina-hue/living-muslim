// «Штаб» → «Стратегия»: overview, a direction, a point given to Катиба, a note, the month's review; before the SQL the marks
// stay in the browser. The server is faked. Run: npm run build, then node tests/e2e-strategy.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = process.env.LM_DIST || path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'strategy') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const res = (q, brands, named = false) => ({ q, ru: true, at: '', by: { claude: { named, cited: false, brands, hosts: ['rustore.ru', 'reddit.com'] } } });
const rashid = (at) => ({ cfg: { hired: true }, st: {}, weeks: [], serp: [], reviews: {}, urls: { known: 0, fresh: [], by: {} },
  days: [{ k: 'day:x', at, v: { at, bing: { at, until: at.slice(0, 10), index: 5 }, fresh: {}, stuck: [], known: 1 } }],
  geo: [{ k: 'geo:x', at, v: { at, total: 39, named: 7, by_engine: {}, brands: [], refs: { from: '2026-12-19', to: '2026-12-25', total: 9, by: {}, pages: [] },
    res: Array.from({ length: 30 }, (_, i) => res(`Какое приложение выбрать, вопрос ${i + 1}`, ['Athan', 'Muslim Pro', 'Pillars'], i < 7)) } }] });
const ANS = 'ИТОГ: Нас назвали 4 раза, люди пришли на Никах.\nСРАБОТАЛО: 2.6 вернулся в поиск.\nУБРАТЬ: 3.4, цифры почти не читают.\nДАЛЬШЕ: 5.4, 2.2';

(async () => {
  await new Promise((r) => srv.listen(5198, r));
  const b = await chromium.launch();
  const open = async (vp, { tz = 'Europe/Amsterdam', sql = true, day = '2026-12-28', url = '/hq?v=strategy', data = {}, theme, list = [], wait = '.stg h2, .stg .hq-empty' } = {}) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: tz, colorScheme: theme || 'light' }); const db = { ...data }, tasks = list.map((x) => ({ ...x })), calls = []; let down = false;
    await c.clock.setFixedTime(new Date(`${day}T12:00:00Z`));
    await c.addInitScript((day) => { localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.parse(`${day}T12:00:00Z`) + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })); }, day);
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url().split('/').pop(); let a = {}; try { a = r.request().postDataJSON() || {}; } catch { /* a beacon */ } calls.push([u, a]);
      const say = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (/^lm_strategy/.test(u) && (!sql || down)) return r.fulfill({ status: down ? 500 : 404, body: '{}' });
      if (u === 'lm_strategy_get') return say(db);
      if (u === 'lm_strategy_set') { if (a.p_v === null) delete db[a.p_k]; else db[a.p_k] = a.p_v; return say(true); }
      if (u === 'lm_rashid_state') return say({ ...rashid(`${day}T07:00:00Z`), tasks: { list: tasks } });
      if (u === 'lm_tasks_patch_admin') { tasks.unshift(...a.p_add); for (const [id, p] of Object.entries(a.p_patch)) { const x = tasks.find((y) => y.id === id); for (const [k, v] of Object.entries(p)) if (v === null) delete x[k]; else x[k] = v; } return say(1); }
      if (u === 'ask' && a.op === 'task') { const x = tasks.find((y) => y.id === a.id); x.st = 'took'; if (x.then) { x.st = 'done'; tasks.unshift({ id: 'h' + x.id, to: 'hakim', from: x.to + ':code', parent: x.id, t: x.t + ' · поставить на сайт', why: '', st: 'took', code: true, at: `${day}T12:01:00Z`, sent: `${day}T12:01:00Z`, took: `${day}T12:01:00Z` }); } x.ans = x.to === 'rashid' ? ANS : 'Взяла. Пришлю черновик до 10 января.'; x.ans_at = `${day}T12:01:00Z`; return say({ ans: x.ans, st: x.st }); }
      if (u === 'lm_team_me') return say({ role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] });
      return say(null); });
    const p = await c.newPage(); Object.assign(p, { errs: [], db, tasks, calls, down: (x) => { down = x; } }); p.on('pageerror', (e) => p.errs.push(e.message)); p.on('dialog', (d) => { p.said = d.message(); return p.no ? d.dismiss() : d.accept(); });
    await p.goto('http://localhost:5198' + url); await p.locator(wait).first().waitFor({ timeout: 15000 }); await p.waitForTimeout(400); return p;
  };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && ![...document.querySelectorAll('.stg *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }));
  const text = (p) => p.locator('.stg').innerText();
  const desk = async () => {
    const p = await open({ width: 1400, height: 900 }); let t = await text(p);
    ok(/Этап 1 из 5 · Порядок, до 10 января · готово 4 из 52/.test(t), 'the head'); ok((await p.locator('.hqx-tabs button').allInnerTexts())[1] === 'Стратегия', 'second in the menu');
    ok((await p.locator('.stg-num b').allInnerTexts()).map((x) => x.replace(/\s*изменить/, '')).join() === '–,0,9,2,5', 'five numbers ' + (await p.locator('.stg-num b').allInnerTexts()));
    ok(/Утвердить описание в 25 слов\s*до 5 января · 2 минуты/.test(t) && await p.locator('.stg-dirs > button').count() === 7, 'asked of him; six directions and the review'); ok(await fits(p), 'laptop fits'); await p.screenshot({ path: OUT + '1-obzor.png' });
    await p.locator('.stg-num button').click(); await p.locator('.stg-num input').fill('4'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); ok(p.db['n:links']?.n === 4, 'the number of sites is written');
    await p.locator('.stg-dirs > button').nth(1).click(); ok(/готово 0 из 12/.test(await text(p)) && await p.locator('.stg-row').count() === 12 && /st=2$/.test(p.url()), 'a direction');
    await p.screenshot({ path: OUT + '2-napravlenie.png' });
    await p.locator('.stg-row', { hasText: '2.12' }).locator('[role=checkbox]').click(); await p.waitForTimeout(150); ok(p.db['i:2.12']?.done === '2026-12-28' && /готово 1 из 12/.test(await text(p)), 'a tick closes a point');
    await p.locator('.stg-row', { hasText: '2.12' }).locator('[role=checkbox]').click(); await p.waitForTimeout(150); ok(!('i:2.12' in p.db), 'a second tick takes it back');
    await p.locator('.stg-row', { hasText: '2.6 ' }).locator('.stg-open').click(); await p.screenshot({ path: OUT + '3-punkt.png', fullPage: true });
    await p.locator('textarea').fill('Мой опыт: учился у отца'); await p.locator('.stg-btn.g.big', { hasText: 'Начать' }).click(); await p.locator('.tsa').nth(1).waitFor(); t = await text(p);
    const by = (to) => p.tasks.filter((x) => x.to === to);
    ok(by('katiba').length === 1 && by('rashid').length === 1 && by('katiba')[0].from === 'strategy' && by('katiba')[0].why.includes('учился у отца'), 'one tap: Катиба and Рашид have tasks, with the note'); ok(p.db['i:2.6'].tks.length === 2 && p.db['i:2.6'].note, 'the point remembers them');
    ok(by('hakim').length === 1 && by('hakim')[0].code && /У Claude/.test(t) && /Взяла\. Пришлю/.test(t), 'the material went on to Claude, all three are on the point');
    await p.screenshot({ path: OUT + '4-v-rabote.png', fullPage: true });
    await p.locator('button', { hasText: 'Остановить' }).click(); await p.locator('.stg-btn.g.big').waitFor(); ok(p.tasks.every((x) => x.st === 'no' || x.st === 'done') && !p.db['i:2.6'].tk, 'stopped, the tasks too');
    await p.locator('.stg-btn.g.big').click(); await p.waitForTimeout(500); ok(by('katiba').length === 1 && by('rashid').length === 1, 'started again: the same tasks, no doubles');
    p.tasks.forEach((x) => { x.st = 'done'; }); await p.reload(); await p.locator('.stg-pill.check').first().waitFor(); ok(!p.db['i:2.6'].done, 'all finished: «Проверь», the point waits for him');
    await p.locator('.stg-btn', { hasText: /^Готово$/ }).click(); await p.waitForTimeout(150); ok(p.db['i:2.6'].done === '2026-12-28', 'closed by him');
    await p.goBack(); await p.waitForTimeout(200); ok(/st=2$/.test(p.url()) && await p.locator('.stg-row').count() === 12, '«назад» works');
    await p.locator('.hqx-tabs button', { hasText: 'Стратегия' }).click(); await p.locator('.stg-hd').waitFor(); ok(!/st=/.test(p.url()), 'the menu opens the first screen');
    await p.locator('.stg-btn', { hasText: 'Весь план' }).click(); ok(await p.locator('.stg-row').count() === 52 && await fits(p), 'the whole plan'); await p.screenshot({ path: OUT + '5-ves-plan.png' });
    await p.locator('.stg-row', { hasText: '1.2 ' }).locator('.stg-go').click(); await p.waitForTimeout(300); ok(by('hakim').some((x) => x.code && x.st === 'took' && /пункт 1\.2/.test(x.t)), 'started from the list: Claude has it');
    await p.locator('.stg-row', { hasText: '3.4 ' }).locator('.stg-go').click(); await p.waitForTimeout(500);
    await p.locator('.stg-top button').click(); t = await p.locator('.stg-now').innerText(); ok(/Сейчас в работе · 2/.test(t) && /Claude/.test(t) && /Сафир/.test(t) && await p.locator('.stg-who').count() === 2 && await fits(p), 'who does what is on the first screen'); await p.screenshot({ path: OUT + '1b-v-rabote.png' });
    await p.locator('.stg-run').first().click(); ok(/st=/.test(p.url()), 'a line opens the point'); await p.goto('http://localhost:5198/hq?v=strategy&st=plan'); await p.locator('.stg-row').first().waitFor();
    p.down(true); const before = await p.locator('.stg-row.done').count(); await p.locator('.stg-row:not(.done) [role=checkbox]').first().click(); await p.locator('.my-toast').waitFor(); ok(/Не сохранилось/.test(await p.locator('.my-toast').innerText()) && await p.locator('.stg-row.done').count() === before, 'not saved: said, and the tick goes away');
    ok(!p.errs.length, 'no errors ' + p.errs);
  };
  const phone = async () => {
    const p = await open({ width: 390, height: 844 }); ok(await fits(p), 'phone: overview fits'); await p.screenshot({ path: OUT + '6-tel-obzor.png', fullPage: true });
    for (const [st, f] of [['2', '7-tel-napravlenie'], ['5.1', '8-tel-punkt'], ['itog', '9-tel-itog'], ['plan', '']]) { await p.goto(`http://localhost:5198/hq?v=strategy&st=${st}`); await p.locator('.stg-top').waitFor(); await p.waitForTimeout(300); ok(await fits(p), `phone: ${st} fits`); if (f) await p.screenshot({ path: OUT + f + '.png', fullPage: true }); }
    ok(!p.calls.some(([u]) => u === 'ask'), 'nobody asks Рашид before 1 February');
    await p.goto('http://localhost:5198/hq?v=strategy&st=5.1'); await p.locator('.stg-btn', { hasText: 'Утверждаю' }).click(); await p.waitForTimeout(150); ok(p.db['i:5.1']?.done === '2026-12-28' && await p.locator('.stg-team, .stg-go').count() === 0 && await p.locator('button', { hasText: 'Начать' }).count() === 0, 'approved = done, nothing to give away');
    await p.goto('http://localhost:5198/hq?v=strategy&st=5.3'); ok(await p.locator('.stg-card.you .stg-btn').isDisabled(), 'an answer is asked: first the words'); await p.locator('textarea').fill('t.me/x'); await p.locator('textarea').blur(); await p.locator('.stg-btn:enabled', { hasText: 'Я прислал ссылки' }).click(); await p.waitForTimeout(150); ok(p.db['i:5.3']?.me && !p.db['i:5.3'].done, 'his part of a shared point does not close it');
    await p.locator('.stg-btn', { hasText: 'Отложить' }).click(); await p.waitForTimeout(150); ok(p.db['i:5.3'].due === '2027-01-17', 'moved a week'); ok(!p.errs.length, 'phone: no errors ' + p.errs);
    await p.goto('http://localhost:5198/hq?v=strategy'); await p.locator('.stg-go').first().click(); await p.locator('.stg-run').waitFor(); await p.waitForTimeout(300); ok(await fits(p), 'phone: with work fits'); await p.screenshot({ path: OUT + '6b-tel-v-rabote.png', fullPage: true });
    const w = await open({ width: 320, height: 640 }); ok(await fits(w), '320 fits'); const m = await open({ width: 820, height: 1100 }); ok(await fits(m), 'tablet fits');
    const n = await open({ width: 390, height: 844 }, { theme: 'dark' }); await n.screenshot({ path: OUT + '10-temnaya.png', fullPage: true });
  };
  const turn = async () => {
    { const q = await open({ width: 390, height: 844 }, { url: '/hq?v=strategy&st=1.4' }); q.no = true; await q.locator('.stg-btn', { hasText: /^Готово$/ }).click(); await q.waitForTimeout(150); ok(/нужна кнопка «Начать»/.test(q.said) && !q.db['i:1.4'], '«Готово» on a point nobody worked on asks first'); }
    const p = await open({ width: 390, height: 844 }, { tz: 'Europe/Sofia', url: '/hq?v=strategy&st=1.7' }); let t = await text(p);
    ok(/Твой шаг будет позже/.test(t) && /Сначала нажми «Начать»/.test(t) && !/Я отправил/.test(t) && /Сначала нужны пункты: 1\.2/.test(t), 'his step waits'); await p.screenshot({ path: OUT + '12-pozzhe.png', fullPage: true });
    await p.locator('.stg-btn.g.big').click(); await p.locator('text=У Claude').waitFor(); t = await text(p); ok(/возьмёт сегодня в 14:07/.test(t) && /Сейчас работает Claude/.test(t) && !/Ждёт тебя/.test(t), 'Sofia: his own clock, Claude works ' + (t.match(/возьмёт[^\n]*/) || '')); await p.screenshot({ path: OUT + '13-claude-gotovit.png', fullPage: true });
    p.tasks[0].st = 'done'; await p.reload(); await p.locator('.stg-card.you').waitFor(); t = await text(p); ok(/Я отправил заявку/.test(t) && /Работу она не запускает/.test(t) && /Ждёт тебя/.test(t), 'prepared: now it is his turn'); await p.screenshot({ path: OUT + '14-tvoy-shag.png', fullPage: true });
    await p.locator('.stg-btn', { hasText: 'Я отправил' }).click(); await p.waitForTimeout(150); ok(p.db['i:1.7'].me, 'marked'); ok(await fits(p) && !p.errs.length, 'turn: fits, no errors ' + p.errs);
  };
  const self = async () => {
    const D = '2026-12-28T11:00:00Z', X = (id, n, o = {}) => ({ id, to: 'hakim', from: 'strategy', code: true, t: `Стратегия, пункт ${n}: x`, why: '', st: 'took', at: D, sent: D, took: D, ...o });
    const list = [X('s6', '1.6', { st: 'done', done: D, proof: { st: 'ok', note: 'Опубликовано', at: D, pt: '1.6' } }), X('s4', '1.4'), X('s7', '1.7', { hold: 'ждём, когда OpenAI проверит компанию', by: 'ждём, когда OpenAI проверит компанию' })];
    const data = () => ({ 'i:1.6': { tk: 's6', tks: ['s6'] }, 'i:1.4': { done: '2026-12-28', tk: 's4', tks: ['s4'] }, 'i:1.7': { tk: 's7', tks: ['s7'] } });
    const p = await open({ width: 390, height: 844 }, { data: data(), list }); await p.waitForTimeout(500);
    ok(p.db['i:1.6'].done === '2026-12-28' && p.tasks.find((x) => x.id === 's4').st === 'done', 'finished work ticks the point; a ticked point closes its task');
    ok(p.tasks.find((x) => x.id === 's7').st === 'took' && /ждём, когда OpenAI проверит компанию/.test(await p.locator('.stg-now').innerText()), 'not finished: it says what we wait for'); ok(await fits(p), 'self: fits'); await p.screenshot({ path: OUT + '15-samo.png', fullPage: true });
    await p.goto('http://localhost:5198/hq?v=strategy&st=1.6'); await p.locator('.stg-btn', { hasText: 'Вернуть в работу' }).click(); await p.waitForTimeout(400); ok(p.db['i:1.6'].done === null, '«Вернуть в работу» stays');
    const h = await open({ width: 390, height: 844 }, { data: data(), list, url: '/hq', wait: '.hqx' }); for (let i = 0; i < 30 && h.tasks.find((x) => x.id === 's4').st !== 'done'; i++) await h.waitForTimeout(250);
    ok(h.db['i:1.6'].done && h.tasks.find((x) => x.id === 's4').st === 'done', 'the same when he opens only the Штаб'); ok(!p.errs.length && !h.errs.length, 'self: no errors ' + p.errs + h.errs);
  };
  const nosql = async () => {
    const p = await open({ width: 390, height: 844 }, { sql: false, url: '/hq?v=strategy&st=4' }); await p.locator('.stg-row [role=checkbox]').first().click(); await p.waitForTimeout(150); await p.reload(); await p.locator('.stg-row').first().waitFor();
    ok(await p.locator('.stg-row.done').count() === 4, 'before the SQL a tick survives a reload'); await p.locator('.stg-top button').click(); ok(/только в этом браузере/.test(await text(p)), 'and he is told'); 
    const q = await open({ width: 390, height: 844 }); await q.evaluate(() => localStorage.setItem('lm.strategy', JSON.stringify({ 'i:4.4': { done: '2026-12-28' } }))); await q.reload(); await q.locator('.stg-hd').waitFor(); await q.waitForTimeout(200);
    ok(q.db['i:4.4']?.done && await q.evaluate(() => localStorage.getItem('lm.strategy')) === null, 'after the SQL the marks move to the base');
  };
  const itog = async () => {
    const p = await open({ width: 390, height: 844 }, { day: '2027-02-02' }); await p.waitForTimeout(600); ok(p.tasks.length === 1 && p.tasks[0].to === 'rashid' && p.db['m:2027-01']?.ans === ANS, 'after the month Рашид is asked once, his answer is kept');
    await p.reload(); await p.locator('.stg-itog').waitFor(); await p.waitForTimeout(400); ok(p.tasks.length === 1 && p.calls.filter(([u]) => u === 'ask').length === 1, 'not twice');
    await p.locator('.stg-itog').click(); ok(/Итог: январь/.test(await text(p)) && /Нас назвали 4 раза/.test(await text(p)) && await p.locator('.stg-q').count() === 5, 'the review'); await p.screenshot({ path: OUT + '11-itog-yanvar.png', fullPage: true });
    await p.locator('.stg-btn', { hasText: 'Согласен' }).click(); await p.waitForTimeout(150); ok(p.db['i:3.4']?.off && await p.locator('.stg-drop').count() === 0, 'dropped with his consent'); ok(!p.errs.length, 'review: no errors ' + p.errs);
  };
  const run = (f) => f().catch((e) => { ok(false, e.message.slice(0, 400)); });
  await Promise.all([desk, phone, turn, self, nosql, itog].map(run));
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
