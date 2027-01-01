// «Работа» (30.12.2026): the shelf, the form, the ads, freelance, one's own people, the hidden ones with the reason, the check,
// a letter, the CV and the rehearsal (the model is played), English without a Russian word, narrow and dark. The ads are real samples.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-jobs.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/jobs/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const S = JSON.parse(fs.readFileSync(__dirname + '/jobs-samples.json', 'utf8'));
(async () => {
  const J = await import('../api/_jobs.js'), P = J.PARSE;
  const remote = J.merge([P.himalayas(S.himalayas), P.jobicy(S.jobicy), P.fourday(S.fourday)]), slow = J.merge([P.remotive(S.remotive)]), se = J.merge([P.se(S.se, 'plumber')]), be = J.merge([P.be(S.be, 'plumber')]), lv = J.merge([P.lv(S.lv)]), cz = J.merge([S.cz.polozky.map((x) => P.cz(x, { 'Obec/567850': ['Ústí nad Labem'] }, 25)).map((x) => ({ ...x, cat: ['plumber', 'welder'] }))]);
  const AI = { letter: { note: 'Одна страница', letter: 'Hello, I am a plumber.\n\n[name]', gloss: 'О себе' }, prep: { q: [{ q: 'Tell us about yourself', tr: 'Расскажи о себе', tip: 'Опыт' }] }, say: { good: 'Ясно', fix: 'Короче', better: 'I am a plumber.' }, cv: { cv: 'PLUMBER\n6 years', miss: ['Права'] }, tr: { title: 'Сантехник', what: 'Ремонт', need: '- Опыт\n- Права B' }, check: { title: 'Маркетолог', halal: 'no', halal_why: 'Кредиты', scam: 'ask', scam_why: 'Только Telegram', says: [], ask: ['Кто клиенты?'], skill: 'marketing' } };
  const br = await chromium.launch();
  const open = async (lang, theme, width, url, down, ua) => {
    const c = await br.newContext({ ...(ua ? { userAgent: ua } : {}), viewport: { width, height: 844 }, locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = []; p.asked = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.halal.lang', lang);
      s.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'one@test.dev' } }));
      s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'f', path: 'steady', onboarded: true, lang, theme } })); }, [lang, theme]);
    await p.route('**/*.supabase.co/**', (r) => r.fulfill({ json: [] }));
    await p.route('**/rpc/lm_job_chat**', (r) => r.fulfill({ status: 404, json: { code: 'PGRST202' } }));
    await p.route('**/api/hit**', (r) => { const u = r.request().url(); if (!u.includes('svc=jobs')) return r.fulfill({ json: { ok: true, country: 'NL' } }); p.asked.push(u); if (down) return r.fulfill({ status: 503, body: '' }); return r.fulfill({ json: u.includes('set=remote') ? remote : u.includes('set=slow') ? slow : u.includes('set=se&cat=plumber') ? se : u.includes('set=be&cat=plumber') ? be : u.includes('set=cz&cat=plumber') ? cz : u.includes('set=lv') ? lv : { rows: [], hid: [] } }); });
    await p.route('**/api/ask', (r) => { let q = {}; try { q = r.request().postDataJSON(); } catch { /* */ } return r.fulfill({ json: q.op === 'jobs' && q.kind === 'mail' ? { mail: q.ml ? 'prace@example.cz' : '' } : q.op === 'jobs' ? { out: AI[q.kind] } : { ok: true } }); });
    await p.goto(B + url); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
    p.shot = async (n, full) => { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}${lang}-${theme}-${width}-${n}.png`, fullPage: !!full }); };
    p.fits = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${lang} ${theme} ${width}: ${n} fits`);
    p.tap = (t) => p.locator('.jb button', { hasText: t }).first().click(); p.tab = (n) => p.locator('.jb-nav button').nth(n).click();
    /** opens a field of the form, ticks the lines of its list and closes it */
    p.pick = async (field, ...l) => { await p.locator('.jb-field').nth(field).click(); const d = p.locator('.jb-full'); await d.waitFor(); for (const t of l) { await d.locator('input[type="text"], textarea').first().fill(t); await d.locator('.jb-tick', { hasText: t }).first().click(); } await d.locator('.jb-foot button').click(); await d.waitFor({ state: 'detached' }); };
    return p;
  };
  const start = async (p) => { await p.locator('.gsh-cta .svs-b1, .gsh-cta button').first().click(); await p.locator('.jb').waitFor(); };
  const ru = async (theme, w) => {
    const p = await open('ru', theme, w, '/app/?go=svc&s=jobs'); await p.locator('.gsh-head h1').waitFor(); await p.shot('0-store'); await start(p); await p.shot('1-form', true); await p.fits('the form');
    ok(!p.asked.length, 'nothing is asked before the answers');
    ok(await p.locator('.jb .tb-gold').isDisabled(), 'an empty form does not go on');
    await p.tap('На месте'); await p.tap('Удалённо'); await p.pick(0, 'Сантехник', 'Дизайн', 'Тексты и переводы');
    await p.locator('.jb-field').nth(0).click(); await p.locator('.jb-full .jb-grp').first().waitFor(); await p.shot('1b-professions'); await p.fits('the list of professions');
    { const d = p.locator('.jb-full'); await d.locator('input[type="text"], textarea').first().fill('варю трубы'); ok(await d.locator('.jb-tick', { hasText: 'Сварщик' }).count() === 1, 'one’s own words find the welder'); await p.goBack(); await d.waitFor({ state: 'detached' }); ok(await p.locator('.jb-field').count() >= 4, '«Back» closes the list, the form stays'); }
    const LF = (await p.locator('.jb-field').count()) - 2; // without the countries the field is hidden
    await p.locator('.jb-field').nth(LF).click(); { const d = p.locator('.jb-full'); await d.locator('input[type="text"], textarea').first().fill('Турецкий'); await d.locator('.jb-tick').first().click(); await d.locator('.jb-lang', { hasText: 'Турецкий' }).getByText('Немного').click(); await p.shot('1c-languages'); await p.fits('the list of languages'); await d.locator('.jb-foot button').click(); } ok(await p.locator('.jb-field', { hasText: 'Турецкий (немного)' }).count() === 1, 'a language with its level');
    await p.locator('.jb-field').nth(1).click(); await p.locator('.jb-full .jb-soon').first().waitFor(); await p.locator('.jb-full .jb-soon button').first().click(); await p.shot('1d-countries'); await p.locator('.jb-full .jb-foot button').click(); await p.shot('1e-filled', true);
    await p.tap('Показать работу'); await p.locator('.jb-card').first().waitFor();
    await p.shot('2-near', true);
    await p.tap('Показать все эти страны'); await p.getByText('Rörmokare inom service').waitFor(); ok(p.asked.some((u) => u.includes('set=se&cat=plumber')), 'Sweden is asked for plumbers'); ok(p.asked.filter((u) => u.includes('set=lv')).length === 1, 'Latvia is asked once');
    { const all = await p.locator('.jb-card').count(); await p.tap('Берут иностранцев'); const n = await p.locator('.jb-card').count(); ok(n > 0 && n < all && n === await p.locator('.jb-card', { hasText: 'Берут не из ЕС' }).count(), 'only those who take people from outside the EU'); await p.shot('3a-abroad', true); await p.locator('.jb-card .jb-open').first().click(); await p.getByText('Берут граждан стран не из ЕС').waitFor(); ok((await p.locator('.jb a', { hasText: 'На сайте' }).getAttribute('href')).startsWith('https://up.gov.cz/volna-mista-v-cr#/volna-mista-detail/'), 'the Czech ad opens at its new address'); ok(await p.locator('.jb').getByText('примерно 1').count() > 0, 'about how much in euros'); await p.shot('3b-czech', true); await p.locator('.jb .tb-back').click(); await p.tap('Берут иностранцев'); } await p.shot('3-pick', true); await p.fits('the ads');
    { const c = p.locator('.jb-card', { hasText: 'Rörmokare inom service' }).first(); await c.locator('.tb-save').click(); await c.locator('.jb-open').click(); } await p.getByText('Как спросить о намазе').waitFor(); await p.shot('4-ad', true); await p.fits('an ad');
    ok(/^https:/.test(await p.getByText('Откликнуться на сайте').getAttribute('href')), 'one applies on the site of the source');
    await p.tap('Перевести и объяснить'); await p.getByText('Ремонт').waitFor();
    await p.tap('Написать письмо'); await p.locator('.jb textarea').fill('6 лет сантехник, есть права B'); await p.locator('.jb .tb-gold').click(); await p.getByText('Hello, I am a plumber.').waitFor(); await p.shot('5-letter', true);
    await p.tap('Репетиция'); await p.tap('Начать репетицию'); await p.getByText('Tell us about yourself').waitFor(); await p.locator('.jb textarea').fill('I am a plumber'); await p.tap('Проверить ответ'); await p.getByText('Можно так:').waitFor(); await p.shot('6-prep', true); ok(true, 'the letter and the rehearsal');
    while (await p.locator('.jb .tb-back').count() && !(await p.locator('.jb-nav').count())) await p.locator('.jb .tb-back').first().click();
    await p.tap('Скрыли'); ok(await p.locator('.jb-gd.no').count() > 0, 'the hidden ones have a reason'); await p.shot('7-hidden', true); await p.locator('.jb .tb-back').click();
    await p.tab(1); ok(await p.locator('.jb-card').count() > 0, 'freelance'); await p.fits('freelance');
    await p.tab(2); await p.shot('8-own', true); await p.fits('one’s own people');
    await p.tab(3); await p.locator('.jb-seg button').nth(1).click(); ok(await p.getByText('Rörmokare inom service').count() > 0, 'the saved ad and the letter are kept'); await p.shot('9-mine', true);
    await p.locator('.jb-seg button').nth(2).click(); await p.tap('Проверить вакансию'); await p.locator('.jb textarea').fill('Маркетолог. Мы сервис, который даёт потребительские кредиты. Пишите только в Telegram.'); await p.locator('.jb .tb-gold').click(); await p.getByText('Похоже, работа с запретным').waitFor(); await p.shot('10-check', true); await p.fits('the check');
    await p.locator('.jb .tb-back').click(); await p.locator('.jb .tb-row', { hasText: 'Резюме' }).first().click(); await p.locator('.jb textarea').first().fill('6 лет сантехник, есть права B'); await p.locator('.jb .tb-gold').click(); await p.locator('.jb textarea').last().waitFor(); await p.shot('11-cv', true); await p.fits('the CV');
    await p.reload(); await p.waitForTimeout(500); ok(await p.evaluate(() => JSON.parse(localStorage.getItem('lm.jobs')).cv.includes('PLUMBER')), 'kept on the phone'); ok(!p.errs.length, 'no errors ' + p.errs.join()); await p.context().close();
  };
  const en = async () => {
    const p = await open('en', 'light', 390, '/app/?go=svc&s=jobs'); await start(p); const cyr = async (n) => { const t = await p.locator('.jb').innerText(), m = t.match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `en: ${n} has no Russian ${m || ''}`); };
    await cyr('the form'); await p.tap('On site'); await p.tap('Remote'); await p.pick(0, 'Plumber', 'Writing'); for (const i of [0, 1, 2, 3]) { await p.locator('.jb-field').nth(i).click(); const t = await p.locator('.jb-full').innerText(), m = t.match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `en: list ${i} has no Russian ${m || ''}`); await p.locator('.jb-full .jb-foot button').click(); } await p.tap('Show jobs'); await p.locator('.jb-card').first().waitFor(); await cyr('the ads');
    await p.tap('Show all these countries'); await p.getByText('Rörmokare inom service').waitFor(); await cyr('the ads on site'); await p.locator('.jb-card .jb-open').first().click(); await cyr('an ad'); await p.locator('.jb .tb-back').click(); for (const i of [1, 2, 3]) { await p.tab(i); await cyr('tab ' + i); } ok(!p.errs.length, 'en: no errors ' + p.errs.join()); await p.context().close();
  };
  const off = async () => { const p = await open('ru', 'light', 390, '/app/?go=svc&s=jobs', true); await start(p); await p.tap('Фриланс'); await p.pick(0, 'Дизайн'); await p.tap('Показать работу'); await p.getByText('Площадки сейчас не отвечают').waitFor(); ok(true, 'the platforms are silent: said plainly'); await p.context().close(); };
  /** the landing /jobs: a tap on a trade shows real ads, the buttons lead into the service with the form filled */
  const land = async (l, w) => {
    const e = l === 'en', n = `landing ${l} ${w}`, p = await open(l, 'light', w, `${e ? '/en' : ''}/jobs`); await p.evaluate(() => localStorage.removeItem('lm.auth')); await p.goto(`${B}${e ? '/en' : ''}/jobs`); await p.locator('.jl-chips').first().waitFor();
    await p.locator('.jl-out').scrollIntoViewIfNeeded(); await p.locator('.jl-ads a').first().waitFor(); ok(p.asked.some((u) => u.includes('set=se&cat=plumber')), `${n}: the first trade opens by itself`);
    ok((await p.locator('.jl-ads a').evaluateAll((x) => x.map((a) => a.href))).every((u) => /^https:\/\/((www\.)?arbetsformedlingen\.se|www\.leforem\.be|up\.gov\.cz)\//.test(u)), `${n}: an ad opens at its source`);
    await p.locator('.jl-chips button[data-c="design"]').click(); await p.locator('.jl-ads a, .jl-out p').first().waitFor(); await p.fits(n); await p.locator('.jl-chips button[data-c="plumber"]').click(); await p.locator('.jl-ads a').first().waitFor();
    await p.evaluate(() => Promise.all([...document.querySelectorAll('.bz-shots img')].map((i) => { i.loading = 'eager'; return i.decode(); }))); ok(await p.locator('.bz-shots img').first().getAttribute('src') === `/svc-page/jobs-1-${l}.webp`, `${n}: pictures in the language`);
    await p.shot('landing', true); await p.evaluate(() => document.querySelectorAll('.al details').forEach((d) => { d.open = true; })); await p.fits(`${n}, all open`);
    if (e) { const t = await p.locator('.al').innerText(); ok(!/[а-яё]/i.test(t), `${n}: no Russian ${(t.match(/.*[а-яё].*/i) ?? [''])[0]}`); }
    await p.locator('.jl-out .btn').click(); await p.waitForURL(/\/jobs\/app\?cat=plumber&move=1/); await p.locator('.jb').waitFor(); ok(await p.locator('.jb .tb-gold').isEnabled(), `${n}: the form is filled with the trade`);
    await p.locator('.jb .tb-gold').click(); await p.locator('.jb-card').first().waitFor(); await p.goto(`${B}${e ? '/en' : ''}/jobs/app?v=check`); await p.locator('.jb textarea').waitFor(); ok(!p.errs.length, `${n}: the check opens, no errors ${p.errs}`); await p.context().close();
  };
  /** step 2 (01.01.2027): «Подходишь ли ты», the visa, «Мои отклики», the morning message */
  const step2 = async (l, theme, w) => {
    const e = l === 'en', T = (ru, x) => (e ? x : ru), n = `step 2 ${l} ${w}`, p = await open(l, theme, w, '/app/?home');
    const cyr = async (k) => { if (!e) return; const m = (await p.locator('.jb').innerText()).match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `${n}: ${k} has no Russian ${m || ''}`); };
    const row = cz.rows.find((j) => j.f.abroad); row.n = ['weld']; row.lg = [];
    const DAY = 864e5, a = { how: ['near'], cats: [row.cat[0]], words: '', cc: 'uz', move: false, langs: ['ru'], pray: true, juma: false, part: false, hijab: false, lands: ['cz', 'se', 'be'], lv: {}, visa: true, house: true, want: [] };
    const other = (i, t) => ({ ...row, id: `cz:x${i}`, t, g: 'Ostrava' });
    await p.evaluate(([a, old, no]) => { localStorage.setItem('lm.jobs', JSON.stringify({ a, apps: [old, no], saved: [], gone: [], sent: {} })); 
      const s = JSON.parse(localStorage.getItem('qadam.v1')); s.settings.reminders = { on: true, prayers: [], before: 0, muhasaba: '' }; localStorage.setItem('qadam.v1', JSON.stringify(s)); }, [a, { j: other(1, 'Instalatér'), at: Date.now() - 8 * DAY, st: 'wait' }, { j: other(2, 'Topenář'), at: Date.now() - 20 * DAY, st: 'no' }]);
    const saved = []; await p.route('**/rpc/lm_push_save', (r) => { saved.push(r.request().postDataJSON().p_prefs); return r.fulfill({ json: true }); }); await p.route('**/rpc/lm_push_known', (r) => r.fulfill({ json: true }));
    await p.addInitScript(() => { const sub = { endpoint: 'https://push.test/1', toJSON: () => ({ endpoint: 'https://push.test/1', keys: { p256dh: 'a', auth: 'b' } }), unsubscribe: async () => true }, reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => sub }, showNotification: async () => {} };
      const sw = navigator.serviceWorker; sw.getRegistration = async () => reg; sw.register = async () => reg; Object.defineProperty(sw, 'ready', { get: async () => reg }); Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted'; });
    await p.goto(`${B}/app/?go=jobs`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' }); await p.locator('.jb-card').first().waitFor(); ok(true, `${n}: the address of the message opens the service`);
    ok(new RegExp(T('Подходит: \\d из \\d', 'Fits: \\d of \\d')).test(await p.locator('.jb-card').first().innerText()), `${n}: a card says how much fits`);
    ok(!saved.some((x) => x.jobs), `${n}: nothing of «Работа» goes to the server before the switch`);
    await p.shot('s2-list'); await p.locator('.jb-sw').click(); await p.locator('.jb-sw[aria-checked="true"]').waitFor(); await p.waitForTimeout(400);
    { const j = saved.filter((x) => x.jobs).pop()?.jobs; ok(j?.a?.cats[0] === a.cats[0] && Object.keys(j.a).sort().join() === 'cats,cc,how,lands,langs,lv,visa' && !j.t, `${n}: the switch sends only the wishes`); }
    await cyr('the list'); await p.fits(`${n} list`);
    await p.locator('.jb-card', { hasText: T('Берут не из ЕС', /outside the EU|non-EU/i) }).first().locator('.jb-open').click(); const fit = p.locator('.jb-fit'); await fit.waitFor();
    const num = async () => (await p.locator('.jb-fitl span').innerText()).match(/\d+/)[0]; const was = Number(await num()); await fit.locator('button').first().click(); ok(Number(await num()) === was + 1, `${n}: «У меня есть» counts`);
    ok(await p.locator('.jb-visa[open]').isVisible(), `${n}: who needs a visa sees the steps at once`); await cyr('an ad'); await p.shot('s2-ad', true); await p.fits(`${n} ad`);
    await p.context().route('https://up.gov.cz/**', (r) => r.fulfill({ body: 'ok' })); const [pop] = await Promise.all([p.waitForEvent('popup'), p.locator('.jb .tb-r2 a.tb-wh').click()]); ok(pop.url().startsWith('https://up.gov.cz/volna-mista-v-cr#/volna-mista-detail/'), `${n}: the button opens the ad itself`); await pop.close();
    await p.tap(T('Да, отправлен', 'Yes, sent')); ok(await p.locator('.jb-sure').count() === 0, `${n}: the application is kept`); await p.locator('.jb .tb-back').click();
    await p.tab(3); await p.locator('.jb-week').waitFor(); ok(await p.locator('.jb-app').count() === 3, `${n}: three applications`); await cyr('the applications'); await p.shot('s2-apps', true); await p.fits(`${n} applications`);
    await p.locator('.jb-app', { hasText: row.g }).first().locator('.jb-qr button').first().click(); const d = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10); await p.locator('.jb-when input[type="date"]').fill(d); await p.locator('.jb-when .jb-green').click(); await p.waitForTimeout(400);
    { const j = saved.pop()?.jobs; ok(j?.t?.length === 1 && Object.keys(j.t[0]).sort().join() === 'at,g,w' && j.t[0].at < j.t[0].w, `${n}: the interview will be reminded of`); } await cyr('an interview'); await p.shot('s2-talk', true);
    await p.locator('.jb-week .jb-qr button').first().click(); await p.locator('.jb textarea').fill('6 лет сантехник, есть права B'); await p.locator('.jb .tb-gold').click(); await p.getByText('Hello, I am a plumber.').waitFor(); await p.locator('.jb .tb-back').click(); ok(await p.locator('.jb-week').count() === 0, `${n}: the week is asked about once`);
    await p.locator('.jb-seg button').nth(1).click(); await cyr('the saved'); await p.locator('.jb-seg button').nth(2).click(); await cyr('the CV'); await p.fits(`${n} CV`);
    await p.tab(0); await p.locator('.jb-sw').click(); await p.waitForTimeout(400); ok(!saved.pop()?.jobs?.a, `${n}: switched off, the server forgets`); ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  /** an application by letter (01.01.2027): the letter, the name, the links of a computer, of Android and of an iPhone, the question after it */
  const mail = async (l, theme, w, ua, kind) => {
    const e = l === 'en', T = (ru, x) => (e ? x : ru), n = `mail ${l} ${theme} ${w} ${kind}`, p = await open(l, theme, w, '/app/?home', false, ua);
    const a = { how: ['near'], cats: ['plumber'], words: '', cc: 'nl', move: false, langs: ['ru', 'cs'], pray: true, juma: false, part: false, hijab: false, lands: ['cz', 'be'], lv: {}, visa: true, house: false, want: [] };
    await p.evaluate((a) => localStorage.setItem('lm.jobs', JSON.stringify({ a, apps: [], saved: [], gone: [], sent: {}, me: '6 лет сантехник, есть права B', cv: 'PLUMBER 6 years' })), a);
    await p.goto(`${B}/app/?go=jobs`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' }); await p.locator('.jb-card').first().waitFor();
    await p.locator('.jb-card', { hasText: T('Чехия', 'Czechia') }).first().locator('.jb-open').click(); await p.getByText(T('Работодатель принимает отклики по почте', 'The employer takes applications by email')).waitFor(); await p.shot(`m-${kind}-ad`, true); await p.fits(`${n} ad`);
    ok(!/@example/.test(await p.locator('.jb').innerText()), `${n}: the address is not on the ad`);
    await p.tap(T('Откликнуться письмом', 'Apply by letter')); await p.locator('.jb button.tb-gold').click(); await p.locator('.jb-to', { hasText: 'prace@example.cz' }).waitFor();
    ok(await p.locator('.jb a.tb-gold').count() === 0, `${n}: no letter without a name`); await p.locator('.jb-name input').fill('Timur Karimov'); await p.locator('.jb-letter', { hasText: 'Timur Karimov' }).waitFor();
    await p.tap(T('Исправить', 'Edit')); await p.locator('.jb textarea.jb-cv').fill('Dobrý den & ahoj\n\nTimur Karimov'); await p.tap(T('Готово', 'Done')); await p.locator('.jb-addcv input').check(); await p.shot(`m-${kind}-letter`, true); await p.fits(`${n} letter`);
    const g = await p.locator('.jb a.tb-gold').getAttribute('href'), o = await p.locator('.jb a.tb-wh[href^="mailto:"]').getAttribute('href'), body = decodeURIComponent(o.split('&body=')[1]);
    ok(o.startsWith('mailto:prace@example.cz?subject=Reakce%20na%20nab') && body === 'Dobrý den & ahoj\r\n\r\nTimur Karimov\r\n\r\n---\r\n\r\nPLUMBER 6 years', `${n}: the mail of the phone gets the address, the subject, the text and the CV`);
    ok(g.startsWith({ web: 'https://mail.google.com/mail/?view=cm&fs=1&to=prace%40example.cz&su=', android: 'intent:prace@example.cz?subject=', ios: 'googlegmail://co?to=prace%40example.cz&subject=' }[kind]) && g.includes('&body=Dobr%C3%BD') && (kind !== 'android' || g.endsWith(';scheme=mailto;package=com.google.android.gm;end')), `${n}: Gmail`);
    if (e) { const t = await p.locator('.jb').innerText(), m = t.replace(/О себе|Одна страница/g, '').match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `${n}: no Russian ${m || ''}`); }
    if (kind === 'web') { await p.context().route('https://mail.google.com/**', (r) => r.fulfill({ body: 'ok' })); const [pop] = await Promise.all([p.waitForEvent('popup'), p.locator('.jb a.tb-gold').click()]); await pop.close(); }
    else { await p.evaluate(() => document.addEventListener('click', (ev) => { if (ev.target.closest('a[href^="intent:"],a[href^="googlegmail:"]')) ev.preventDefault(); })); await p.locator('.jb a.tb-gold').click(); }
    await p.locator('.jb-sure', { hasText: T('Письмо отправлено?', 'Has the letter been sent?') }).waitFor(); await p.shot(`m-${kind}-sure`, true);
    await p.locator('.jb .tb-back').click(); ok(await p.locator('.jb-sure').count() === 1, `${n}: the ad asks too`); await p.tap(T('Откликнуться письмом', 'Apply by letter')); ok((await p.locator('.jb-letter').innerText()).includes('ahoj'), `${n}: the corrected letter is still there`); await p.locator('.jb .tb-back').click();
    await p.tap(T('Да, отправлен', 'Yes, sent')); await p.locator('.jb .tb-back').click(); await p.tab(3); await p.locator('.jb-app', { hasText: T('Отклик письмом: сегодня', 'Applied by letter: today') }).waitFor(); await p.shot(`m-${kind}-apps`, true);
    ok(!(await p.evaluate(() => localStorage.getItem('lm.jobs'))).includes('@example'), `${n}: the address is not kept on the phone`); ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  const UA = { android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };
  const mails = () => Promise.all([mail('ru', 'light', 390, undefined, 'web'), mail('en', 'dark', 340, UA.android, 'android'), mail('ru', 'dark', 390, UA.ios, 'ios')]);
  if (process.env.LM_MAIL) { await mails(); await br.close(); console.log(bad ? `\n${bad} FAILED` : '\nALL OK'); process.exit(bad ? 1 : 0); }
  /** the chat «Работа» in «Круг → Чаты» (01.01.2027): the nick, the first message at once, without notifications, back and forth, off and deleted */
  const chat = async (l, theme, w, hasNick) => {
    const e = l === 'en', T = (ru, x) => (e ? x : ru), n = `chat ${l} ${theme} ${w}`, p = await open(l, theme, w, '/app/?home');
    const cyr = async (k) => { if (!e) return; const t = (await p.locator('.jc').innerText()), m = t.match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `${n}: ${k} has no Russian ${m || ''}`); };
    const me = { uid: '00000000-0000-4000-8000-000000000001', token: 't', name: 'Timur' }, a = { how: ['near'], cats: ['plumber'], words: '', cc: 'uz', move: false, langs: ['ru'], pray: true, juma: false, part: false, hijab: false, lands: ['cz', 'se', 'be'], lv: {}, visa: true, house: false, want: [] };
    let row = null, id = 0; const sent = [];
    await p.evaluate(([me, a, has]) => { const s = localStorage; s.setItem('lm.jobs', JSON.stringify({ a, apps: [], saved: [], gone: [], sent: {} })); s.setItem('lm.nk.circle', '1'); if (has) { s.setItem('lm.cloud', JSON.stringify(me)); s.setItem('lm.profile', JSON.stringify({ nick: 'timur', name: 'Timur' })); } }, [me, a, hasNick]);
    await p.route('**/rpc/**', (r) => { const f = r.request().url().split('/rpc/')[1].split('?')[0]; let b = {}; try { b = r.request().postDataJSON() || {}; } catch { /* */ }
      if (!f.startsWith('lm_job_chat')) return hasNick ? r.fulfill({ status: 404, json: {} }) : r.fallback(); // the rest of «Круг» is not here
      if (!b.p_uid) return r.fulfill({ body: 'null', contentType: 'application/json' });
      if (f === 'lm_job_chat_set') { sent.push(b); if (b.p_on) { row ||= { on: true, unread: 0, msgs: [] }; row.on = true; if (b.p_first && !row.msgs.length) { row.msgs.push({ id: ++id, at: new Date().toISOString(), b: b.p_first }); row.unread = 1; } } else if (row) row.on = false; }
      if (f === 'lm_job_chat_seen') { row.unread = 0; return r.fulfill({ json: true }); } if (f === 'lm_job_chat_del') { row = null; return r.fulfill({ json: true }); }
      return r.fulfill({ body: JSON.stringify(row), contentType: 'application/json' }); });
    await p.goto(`${B}/app/?go=jobs`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' }); await p.locator('.jb-card').first().waitFor(); await p.waitForTimeout(300);
    await p.locator('.jb-sw').click();
    if (!hasNick) { await p.getByText(T('Чтобы получать сообщения, нужен ник', 'You need a nick to get messages')).first().waitFor(); ok(!sent.length, `${n}: without a nick nothing is sent`); await p.shot('c0-nick'); await p.context().close(); return; }
    await p.locator('.jb-sw[aria-checked="true"]').waitFor(); ok(sent.length === 1 && sent[0].p_first.rows.length === 3 && Object.keys(sent[0].p_a).sort().join() === 'cats,cc,how,lands,langs,lv,visa', `${n}: on without notifications, only the wishes and the first three`);
    await p.shot('c1-switch'); await p.locator('.jb-morn .jb-green').click(); await p.locator('.jc-job').first().waitFor(); ok(await p.locator('.jc-job').count() === 3, `${n}: three vacancies in the chat`); await cyr('the chat'); await p.fits(n); await p.shot('c2-chat');
    await p.locator('.jc-job').first().click(); await p.locator('.jb-fit').waitFor(); await p.locator('.jb .tb-back').first().click(); await p.locator('.jc-job').first().waitFor(); ok(true, `${n}: a vacancy opens and «Назад» returns to the chat`);
    await p.locator('.jc .wa-back').click(); await p.locator('.jc-row').waitFor(); ok(await p.locator('.jc-row em').count() === 0, `${n}: read, no number`); await p.shot('c3-list');
    row.msgs.push({ id: ++id, at: new Date().toISOString(), b: { ...row.msgs[0].b, k: 'day', n: 4 } }); row.unread = 1; await p.goto(`${B}/app/?go=jobchat`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' }); await p.getByText(T('Сегодня 4 свежие вакансии для тебя.', '4 fresh jobs for you today.')).waitFor(); ok(true, `${n}: the notification opens the chat`); await cyr('the morning'); await p.shot('c4-morning');
    await p.locator('.jc-foot button').nth(1).click(); await p.getByText(T('Присылать снова', 'Send again')).waitFor(); ok(sent[sent.length - 1].p_on === false && await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('lm.jobs')); return !m.morning && !m.chat; }), `${n}: switched off in the chat, the switch in «Работа» too`);
    await p.locator('.jc-foot button').nth(1).click(); await p.getByText(T('Не присылать', 'Stop sending')).waitFor(); p.on('dialog', (d) => d.accept()); await p.locator('.jc .wa-hbtn').click(); await p.locator('.dm-menu .red').click(); await p.locator('.jc').waitFor({ state: 'detached' }); await p.waitForTimeout(300); ok(!row && await p.locator('.jc-row').count() === 0, `${n}: deleted`);
    ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  if (process.env.LM_CHAT) { await Promise.all([chat('ru', 'light', 390, true), chat('en', 'dark', 340, true), chat('ru', 'light', 390, false)]); await br.close(); console.log(bad ? `\n${bad} FAILED` : '\nALL OK'); process.exit(bad ? 1 : 0); }
  const ONLY2 = process.env.LM_STEP2;
  const R = await Promise.allSettled(ONLY2 ? [step2('ru', 'light', 390), step2('ru', 'dark', 340), step2('en', 'light', 390)] : [step2('ru', 'light', 390), step2('ru', 'dark', 340), step2('en', 'light', 390), mails(), land('ru', 390), land('en', 1280), ru('light', 390), ru('dark', 340), en(), off()]); for (const r of R) if (r.status === 'rejected') ok(false, String(r.reason).slice(0, 400));
  await br.close(); console.log(bad ? `${bad} BAD` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
