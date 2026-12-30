// «Работа» (30.12.2026): the shelf, the form, the ads, freelance, one's own people, the hidden ones with the reason, the check,
// a letter, the CV and the rehearsal (the model is played), English without a Russian word, narrow and dark. The ads are real samples.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-jobs.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/jobs/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const S = JSON.parse(fs.readFileSync(__dirname + '/jobs-samples.json', 'utf8'));
(async () => {
  const J = await import('../api/_jobs.js'), P = J.PARSE;
  const remote = J.merge([P.himalayas(S.himalayas), P.jobicy(S.jobicy), P.fourday(S.fourday)]), slow = J.merge([P.remotive(S.remotive)]), se = J.merge([P.se(S.se, 'plumber')]);
  // Adzuna in the shape of its documentation; the ads are made up
  const az = J.merge([J.parseAz({ results: [1, 2].map((i) => ({ id: 'z' + i, title: ['Loodgieter onderhoud', 'Loodgieter bij brouwerij'][i - 1], company: { display_name: 'Test BV ' + i }, location: { display_name: 'Utrecht' }, created: new Date(Date.now() - 864e5).toISOString(), redirect_url: 'https://www.adzuna.nl/details/' + i, description: 'Onderhoud in woningen.', salary_is_predicted: '1', salary_min: 30000 })) }, 'nl', 'plumber')]);
  const AI = { letter: { note: 'Одна страница', letter: 'Hello, I am a plumber.', gloss: 'О себе' }, prep: { q: [{ q: 'Tell us about yourself', tr: 'Расскажи о себе', tip: 'Опыт' }] }, say: { good: 'Ясно', fix: 'Короче', better: 'I am a plumber.' }, cv: { cv: 'PLUMBER\n6 years', miss: ['Права'] }, tr: { title: 'Сантехник', what: 'Ремонт', need: '- Опыт\n- Права B' }, check: { title: 'Маркетолог', halal: 'no', halal_why: 'Кредиты', scam: 'ask', scam_why: 'Только Telegram', says: [], ask: ['Кто клиенты?'], skill: 'marketing' } };
  const br = await chromium.launch();
  const open = async (lang, theme, width, url, down) => {
    const c = await br.newContext({ viewport: { width, height: 844 }, locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = []; p.asked = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.halal.lang', lang);
      s.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'one@test.dev' } }));
      s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'f', path: 'steady', onboarded: true, lang, theme } })); }, [lang, theme]);
    await p.route('**/*.supabase.co/**', (r) => r.fulfill({ json: [] }));
    await p.route('**/api/hit**', (r) => { const u = r.request().url(); if (!u.includes('svc=jobs')) return r.fulfill({ json: { ok: true, country: 'NL' } }); p.asked.push(u); if (down) return r.fulfill({ status: 503, body: '' }); return r.fulfill({ json: u.includes('set=remote') ? remote : u.includes('set=slow') ? slow : u.includes('set=az') ? (u.includes('land=nl&cat=plumber') ? az : { rows: [], hid: [], miss: [] }) : u.includes('cat=plumber') ? se : { rows: [], hid: [] } }); });
    await p.route('**/api/ask', (r) => { let q = {}; try { q = r.request().postDataJSON(); } catch { /* */ } return r.fulfill({ json: q.op === 'jobs' ? { out: AI[q.kind] } : { ok: true } }); });
    await p.goto(B + url); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
    p.shot = async (n, full) => { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}${lang}-${theme}-${width}-${n}.png`, fullPage: !!full }); };
    p.fits = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${lang} ${theme} ${width}: ${n} fits`);
    p.tap = (t) => p.locator('.jb button', { hasText: t }).first().click(); p.tab = (n) => p.locator('.jb-nav button').nth(n).click();
    return p;
  };
  const start = async (p) => { await p.locator('.gsh-cta .svs-b1, .gsh-cta button').first().click(); await p.locator('.jb').waitFor(); };
  const ru = async (theme, w) => {
    const p = await open('ru', theme, w, '/app/?go=svc&s=jobs'); await p.locator('.gsh-head h1').waitFor(); await p.shot('0-store'); await start(p); await p.shot('1-form', true); await p.fits('the form');
    ok(!p.asked.length, 'nothing is asked before the answers');
    ok(await p.locator('.jb .tb-gold').isDisabled(), 'an empty form does not go on');
    await p.tap('На месте'); await p.tap('Удалённо'); await p.tap('Сантехник'); await p.tap('Дизайн'); await p.tap('Тексты и переводы'); await p.locator('.jb-sel').first().selectOption('bg'); await p.tap('Показать работу'); await p.locator('.jb-card').first().waitFor();
    ok(await p.getByText('Рядом с домом').isVisible(), 'BG: says honestly there is no platform near home'); await p.shot('2-near', true);
    await p.tap('Показать эти страны'); await p.getByText('Rörmokare inom service').waitFor(); ok(p.asked.some((u) => u.includes('set=se&cat=plumber')), 'Sweden is asked for plumbers'); await p.getByText('Loodgieter onderhoud').first().waitFor();
    const mark = p.locator('.jb-card', { hasText: 'Loodgieter onderhoud' }).locator('.jb-az'), bx = await mark.boundingBox(); ok(await mark.getAttribute('href') === 'https://www.adzuna.nl' && bx.width >= 116 && bx.height >= 23, 'the name of Adzuna is on its ad, large enough'); ok(!/·\s*\d+$|Скрыли вакансий/m.test(await p.locator('.jb').innerText()), 'no numbers of ads next to Adzuna'); await p.shot('3-pick', true); await p.fits('the ads');
    await p.locator('.jb-card .tb-save').first().click(); await p.locator('.jb-card .jb-open').first().click(); await p.getByText('Как спросить о намазе').waitFor(); await p.shot('4-ad', true); await p.fits('an ad');
    ok(/^https:/.test(await p.getByText('Откликнуться на сайте').getAttribute('href')), 'one applies on the site of the source');
    await p.tap('Перевести и объяснить'); await p.getByText('Ремонт').waitFor();
    await p.tap('Написать письмо'); await p.locator('.jb textarea').fill('6 лет сантехник, есть права B'); await p.locator('.jb .tb-gold').click(); await p.getByText('Hello, I am a plumber.').waitFor(); await p.shot('5-letter', true);
    await p.tap('Репетиция'); await p.tap('Начать репетицию'); await p.getByText('Tell us about yourself').waitFor(); await p.locator('.jb textarea').fill('I am a plumber'); await p.tap('Проверить ответ'); await p.getByText('Можно так:').waitFor(); await p.shot('6-prep', true); ok(true, 'the letter and the rehearsal');
    while (await p.locator('.jb .tb-back').count() && !(await p.locator('.jb-nav').count())) await p.locator('.jb .tb-back').first().click();
    await p.tap('Что мы скрыли'); ok(await p.locator('.jb-gd.no').count() > 0, 'the hidden ones have a reason'); await p.shot('7-hidden', true); await p.locator('.jb .tb-back').click();
    await p.tab(1); ok(await p.locator('.jb-card').count() > 0, 'freelance'); await p.fits('freelance');
    await p.tab(2); await p.shot('8-own', true); await p.fits('one’s own people');
    await p.tab(3); ok(await p.getByText('Loodgieter onderhoud').count() > 0, 'the saved ad and the letter are kept'); await p.shot('9-mine', true);
    await p.tap('Проверить вакансию'); await p.locator('.jb textarea').fill('Маркетолог. Мы сервис, который даёт потребительские кредиты. Пишите только в Telegram.'); await p.locator('.jb .tb-gold').click(); await p.getByText('Похоже, работа с запретным').waitFor(); await p.shot('10-check', true); await p.fits('the check');
    await p.locator('.jb .tb-back').click(); await p.tap('Резюме'); await p.locator('.jb textarea').first().fill('6 лет сантехник, есть права B'); await p.locator('.jb .tb-gold').click(); await p.locator('.jb textarea').last().waitFor(); await p.shot('11-cv', true); await p.fits('the CV');
    await p.reload(); await p.waitForTimeout(500); ok(await p.evaluate(() => JSON.parse(localStorage.getItem('lm.jobs')).cv.includes('PLUMBER')), 'kept on the phone'); ok(!p.errs.length, 'no errors ' + p.errs.join()); await p.context().close();
  };
  const en = async () => {
    const p = await open('en', 'light', 390, '/app/?go=svc&s=jobs'); await start(p); const cyr = async (n) => { const t = await p.locator('.jb').innerText(), m = t.match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!m, `en: ${n} has no Russian ${m || ''}`); };
    await p.tap('Show all professions'); await cyr('the form'); await p.tap('On site'); await p.tap('Remote'); await p.tap('Plumber'); await p.tap('Writing'); await p.locator('.jb-sel').first().selectOption('bg'); await p.tap('Show jobs'); await p.locator('.jb-card').first().waitFor(); await cyr('the ads');
    await p.tap('Show these countries'); await p.locator('.jb-card .jb-open').first().click(); await cyr('an ad'); await p.locator('.jb .tb-back').click(); for (const i of [1, 2, 3]) { await p.tab(i); await cyr('tab ' + i); } ok(!p.errs.length, 'en: no errors ' + p.errs.join()); await p.context().close();
  };
  const off = async () => { const p = await open('ru', 'light', 390, '/app/?go=svc&s=jobs', true); await start(p); await p.tap('Фриланс'); await p.tap('Дизайн'); await p.tap('Показать работу'); await p.getByText('Площадки сейчас не отвечают').waitFor(); ok(true, 'the platforms are silent: said plainly'); await p.context().close(); };
  const R = await Promise.allSettled([ru('light', 390), ru('dark', 340), en(), off()]); for (const r of R) if (r.status === 'rejected') ok(false, String(r.reason).slice(0, 400));
  await br.close(); console.log(bad ? `${bad} BAD` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
