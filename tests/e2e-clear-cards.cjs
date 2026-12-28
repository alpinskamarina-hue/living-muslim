// «Понятные карточки» (28.12.2026): «Нужно от тебя» with plain words, links, «Подробнее», «Сделал» closes the named task.
// The server is faked. Run: npm run build, then node tests/e2e-clear-cards.cjs
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.env.OUT || path.join(__dirname, 'shots', 'clear-cards') + '/'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); let f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'app', 'index.html');
  r.setHeader('Content-Type', T[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const iso = (d = 0) => new Date(Date.now() - d * 864e5).toISOString();
(async () => {
  const { plainKey } = await import('../src/plainRules.js');
  const T1 = 'Закрыть задачи w2026-12-14-0 и r53nkev. Пятую тему из r53nkev («how to start praying salah as a beginner») не писать заново, а закрыть усилением /blog/kak-chitat-namaz/ (совет уже был).';
  const T2 = 'Открыть Facebook под своим профилем, зайти в уведомления и во «Входящие» страницы Living Muslim, посмотреть 2 непрочитанных уведомления и, если там вопросы от людей, передать их помощнику для плана недели.';
  const T3 = 'Открыть кнопку «Get it reviewed sooner» из письма, посмотреть сумму и решить вручную, стоит ли платить.';
  const T4 = 'Проверить вход в r53nkev и 5f0320c.';
  const t = (id, from, text, hum) => ({ id, to: 'owner', from, st: 'ok', at: iso(), sent: iso(), t: text, why: 'Остаток задачи', ...(hum ? { hum: { ...hum, of: plainKey(text) } } : {}) });
  const list = [
    t('a1', 'week:2026-12-28', T1, { q: 'Обе задачи для блога уже сделаны, нажми «Сделал»', p: '«Дуа за умершего» и «5 тем для статей». Пятая тема войдёт в готовую статью «Как читать намаз».', no: 'задачи просто повисят в списке', done: ['«Дуа за умершего»: статья готова', '«5 тем для статей»: 4 статьи готовы'], yes: 'Сделал', nope: 'Не надо', first: 'yes', closes: ['r53nkev'] }),
    t('a2', 'safir:rest', T2, { q: 'Посмотри 2 уведомления в Facebook', p: 'Сафир не может войти под твоим именем. Если там вопрос от человека, перешли его Сафиру.', no: 'человек может остаться без ответа', yes: 'Сделал', nope: 'Не надо', first: 'link', link: { t: 'Открыть Facebook', url: 'https://www.facebook.com/notifications' } }),
    t('a3', 'bashir:rest', T3, { q: 'Платить AlternativeTo за быструю проверку?', p: 'Это каталог программ. Бесплатно нас тоже проверят, только позже.', no: 'ждём бесплатно', yes: 'Заплатил', nope: 'Не платить', first: 'nope', link: { t: 'Узнать цену', url: 'https://alternativeto.net/' } }),
    t('a4', 'hakim:rest', T4),
    { id: 'r53nkev', to: 'blog', from: 'geo', st: 'took', at: iso(2), sent: iso(2), t: '5 тем для статей' },
  ];
  const rashid = { cfg: { hired: true, props: [{ id: 'p1', t: 'Не сравнивать ИИ-поиск с прошлой неделей, если ответы пришли меньше чем на половину вопросов. Писать «сравнения нет».', why: 'Ответы пришли на 15 из 39 вопросов. Рост может быть случайным.', at: iso() }] }, tasks: { list }, weeks: [], days: [], geo: [], reviews: {}, urls: { fresh: [], by: {} }, serp: [], st: {} };
  const hakim = { last: [], day: [], reports: [], incidents: [], today: { people: 0, signins: 0, errors: 0 }, subs: 0, open: [{ id: 5, k: 'owner_push', title: 'Пуши команды тебе: ни один твой телефон не подписан', level: 'yellow', info: { who: 'срочное', todo: 'Открой Штаб' }, opened: iso(0.5) }],
    settings: { stale_prs: [{ n: 100, t: 'Халяль-сканер: «Поделиться сканером» на главном', at: iso(24), br: 'x', url: 'https://github.com' }, { n: 76, t: 'Брату не показывать сестринские круги', at: iso(25), br: 'y', url: 'https://github.com' }] } };
  await new Promise((r) => srv.listen(5231, r));
  const b = await chromium.launch(); const sent = [];
  const open = async (vp) => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.addInitScript(() => localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'owner@test.dev', name: 'Ильгиз' } })));
    await c.route(/supabase\.co|\/api\//, (r) => { const u = r.request().url();
      if (u.includes('lm_tasks_patch_admin')) { sent.push(r.request().postDataJSON()); return r.fulfill({ contentType: 'application/json', body: '2' }); }
      const body = u.includes('lm_rashid_state') ? rashid : /lm_admin_hakim(_state|_data)?$/.test(u) || u.includes('lm_admin_hakim') ? hakim : u.endsWith('lm_is_admin') ? true : u.endsWith('lm_team_me') ? { role: 'super', fresh: true, email: 'owner@test.dev', name: 'Ильгиз', perms: {}, countries: [] } : null;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto('http://localhost:5231/hq'); await p.locator('.need-box').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(700);
    const f = p.locator('.need-fold', { hasText: 'Ещё' }); if (await f.count()) await f.first().click(); await p.waitForTimeout(200); return p;
  };
  const p = await open({ width: 390, height: 844 });
  const box = (k) => p.locator(`[data-need="${k}"]`);
  const heads = await p.locator('.need-box h4').allInnerTexts(); console.log(heads);
  ok(!/w2026|r53nkev|5f0320c|\/blog\//.test(await p.locator('.hq-inbox, body').first().innerText()), 'no ids on the closed cards');
  ok((await box('inc5').innerText()).includes('Включи уведомления Штаба'), 'Хаким: what to do'); ok(heads.some((x) => /^Нужны ли ещё 2 старые заготовки/.test(x)), 'old works by name');
  ok((await box('rs-p1').locator('h4').innerText()).startsWith('Не сравнивать'), 'the rule itself is the question');
  ok(await box('rs-o-a2').locator('a.p').getAttribute('href') === 'https://www.facebook.com/notifications', 'the link is the green button');
  ok(await box('rs-o-a3').locator('button.p').innerText() === 'Не платить', 'his own words on the buttons');
  ok(await p.evaluate(() => [...document.querySelectorAll('.need-box, .need-box *')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'phone: the cards fit');
  await p.screenshot({ path: OUT + '1-phone.png', fullPage: true });
  await box('rs-o-a1').locator('.need-more').first().click(); const more = await box('rs-o-a1').innerText();
  ok(more.includes('Как написал Рашид') && more.includes('r53nkev') && more.includes('4 статьи готовы'), '«Подробнее»: done and the original');
  await box('rs-o-a1').screenshot({ path: OUT + '2-more.png' });
  await box('rs-o-a1').locator('.need-b button.p').click(); await p.waitForTimeout(500);
  const pt = sent[0]?.p_patch || {}; ok(pt.a1?.st === 'done' && pt.r53nkev?.st === 'done', '«Сделал» closes the task it names too');
  ok(!p.errs.length, 'no page errors ' + p.errs);
  const w = await open({ width: 1280, height: 850 }); ok(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !w.errs.length, 'laptop'); await w.screenshot({ path: OUT + '3-laptop.png', fullPage: true });
  await b.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
