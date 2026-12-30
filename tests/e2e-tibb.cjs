// «Медицина Пророка ﷺ» (30.12.2026): the shelf, the questions and the red screen, a card, a dua with the counter and the reminder,
// the remedies, saved cards, the link of a friend, English without a Russian word, narrow and dark.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-tibb.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/tibb/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch();
  const open = async (lang, theme, width, url) => {
    const c = await br.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.halal.lang', lang);
      s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'f', path: 'steady', onboarded: true, lang, theme } })); }, [lang, theme]);
    await p.goto(B + url); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
    p.shot = async (n, full) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}${lang}-${theme}-${width}-${n}.png`, fullPage: !!full }); };
    p.fits = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${lang} ${width}: ${n} fits`);
    return p;
  };
  const start = async (p, en) => { await p.locator('.gsh-cta .svs-b1, .gsh-cta button').first().click(); await p.getByRole('heading', { name: en ? 'What happened?' : 'Что случилось?' }).waitFor(); };
  const ru = async (theme, w) => {
    const p = await open('ru', theme, w, '/app/?go=svc&s=tibb'); await p.locator('.gsh-head h1').waitFor(); await p.shot('0-store'); await start(p);
    await p.shot('1-home', true); await p.fits('home'); ok(await p.locator('.tb-tl button').count() === 6, 'six situations');
    for (const q of ['болит живот', 'не спит', 'кашель', 'температура', 'сглаз']) { await p.locator('.tb-find').fill(q); ok(await p.locator('.tb-list .tb-row').count() > 0, `search «${q}»`); }
    await p.locator('.tb-find').fill('ъъъъ'); ok(await p.getByText('Такой карточки пока нет').isVisible(), 'an honest answer when there is no card'); await p.locator('.tb-find').fill('');
    await p.locator('.tb-tl button', { hasText: 'Жар' }).click(); await p.shot('2-ask');
    ok(await p.locator('.tb-gold').isDisabled(), 'the card waits for the answers');
    await p.locator('.tb-qr').nth(0).locator('button').first().click(); await p.locator('.tb-qr').nth(1).locator('button').nth(1).click();
    ok(await p.locator('a.tb-call[href="tel:112"]').isVisible() && !(await p.locator('.tb-gold').count()), 'under 3 months with 38: only the doctor, no card to go to'); await p.shot('3-red', true); await p.fits('the red screen');
    await p.locator('.tb-back').click(); await p.locator('.tb-tl button', { hasText: 'Кашель' }).click();
    if (await p.locator('.tb-skip').count()) await p.locator('.tb-skip').click();
    await p.locator('.tb-st').waitFor(); await p.shot('4-card', true); await p.fits('a card');
    ok((await p.locator('.tb .tb-red').first().innerText()).includes('врачу') && await p.evaluate(() => document.querySelector('.tb-red').getBoundingClientRect().top < document.querySelector('.tb-q').getBoundingClientRect().top), 'the doctor stands before the hadith');
    await p.locator('.tb-save').click(); ok(await p.evaluate(() => localStorage.getItem('lm.tibb.saved')) === '["kashel"]', 'saved on the phone');
    await p.locator('.tb-row', { hasText: 'Дуа' }).first().click(); await p.locator('.tb-ring').waitFor(); await p.shot('5-dua', true); await p.fits('a dua');
    const n = +/\d+/.exec(await p.locator('.tb-ring small').innerText())[0]; for (let i = 0; i < n; i++) await p.locator('.tb-ring').click(); ok(await p.locator('.tb-ring b').innerText() === String(n), `the counter reaches ${n}`);
    await p.locator('.tb-rem').click(); await p.waitForTimeout(700);
    const pings = () => p.evaluate(() => (JSON.parse(localStorage.getItem('qadam.v1')).pings ?? []).map((x) => [x.at, x.text, x.prayer]));
    const l = await pings(); ok(l.length === 3 && l.every((x) => x[0] > Date.now() && x[2] === 'maghrib') && l[1][0] - l[0][0] > 23 * 36e5, 'three reminders after Maghrib'); await p.shot('6-remind', true);
    await p.locator('.tb-rem').click(); await p.waitForTimeout(700); ok((await pings()).length === 0, 'and off again');
    await p.locator('.tb-back').click(); await p.locator('.tb-gold', { hasText: 'Поделиться' }).click(); await p.locator('.hs-pcard, .sv-pcard, [role=dialog]').first().waitFor(); await p.shot('7-share'); await p.keyboard.press('Escape'); await p.goto(B + '/app/?go=svc&s=tibb'); await p.addStyleTag({ content: '.ai-nudge{display:none!important}' }); await start(p);
    ok(await p.locator('.tb-row', { hasText: 'Сохранённое' }).isVisible(), 'the saved card waits on the first screen');
    await p.locator('.tb-row', { hasText: 'Аптечка' }).click(); ok(await p.locator('.tb-row').count() === 10, 'ten remedies'); await p.shot('8-kit', true);
    await p.getByRole('button', { name: 'Правда ли это?' }).click(); await p.shot('9-claims', true); ok(await p.locator('.tb-v').count() === 7, 'seven sayings');
    await p.getByRole('button', { name: 'Средства' }).click(); await p.locator('.tb-row').first().click(); await p.shot('a-honey', true); ok(/год/.test(await p.locator('.tb-red').innerText()), 'honey: not under one year, first'); await p.fits('a remedy');
    await p.locator('.tb-back').click(); await p.locator('.tb-back').click(); await p.locator('.tb-sos').click(); await p.shot('b-sos', true);
    ok(!p.errs.length, `no page errors ${p.errs}`); await p.context().close();
  };
  const en = async () => {
    const p = await open('en', 'light', 390, '/app/?go=svc&s=tibb&lang=en'); await p.locator('.gsh-head h1').waitFor(); await start(p, true);
    const clean = async (n) => { const t = await p.locator('.tb').innerText(); ok(!/[а-яё]/i.test(t), `no Russian: ${n} ${(/.{0,20}[а-яё]+/i.exec(t) || [''])[0]}`); };
    await clean('home'); await p.shot('1-home', true); await p.locator('.tb-row').first().click(); await clean('all'); const k = await p.locator('.tb-row').count(); ok(k === 20, 'twenty situations');
    for (let i = 0; i < k; i++) { await p.locator('.tb-row').nth(i).click(); if (await p.locator('.tb-qr').count()) { await clean(`questions ${i}`); await p.locator('.tb-skip').click(); } await p.locator('.tb-st').waitFor(); await clean(`card ${i}`); await p.locator('.tb-back').click(); }
    await p.locator('.tb-row').first().click(); if (await p.locator('.tb-skip').count()) await p.locator('.tb-skip').click(); await p.shot('4-card', true); await p.locator('.tb-row').first().click(); await clean('dua'); await p.shot('5-dua', true);
    ok(!p.errs.length, `no page errors ${p.errs}`); await p.context().close();
  };
  const web = async () => {
    const p = await open('ru', 'light', 390, '/tibb/app'); await p.locator('.tb-tl').waitFor(); await p.shot('w-tibb', true); await p.fits('/tibb/app');
    await p.locator('.tb-tl button').nth(1).click(); await p.locator('.tb-back').waitFor(); ok(!p.errs.length, `/tibb without errors ${p.errs}`); await p.context().close();
    const q = await open('ru', 'dark', 340, '/tibb/med'); await q.locator('.tb-red').waitFor(); await q.shot('w-med', true); await q.fits('/tibb/med'); await q.context().close();
    const g = async (u) => { const r = await fetch(B + u, { redirect: 'manual' }); return [r.status, await r.text()]; };
    const [, h] = await g('/tibb/app'), [, c] = await g('/tibb/kashel'), [, e] = await g('/en/tibb/app'); ok(/rel="canonical" href="https:\/\/living-muslim\.app\/tibb"/.test(h) && /og-tibb-ru\.jpg/.test(h), '/tibb/app has its picture and the landing as its address'); ok(/name="robots" content="noindex/.test(c) && /Кашель/.test(c), "a friend's link to one card is not for search"); ok(/og-tibb-en\.jpg/.test(e), 'English has its own picture');
    ok((await g('/tibb/nothing'))[0] === 404, 'an unknown card is 404');
  };
  /** the landing /tibb: six situations, fourteen under «Ещё», the signs for 112, the kit, the button into the reference */
  const land = async (l, w) => {
    const e = l === 'en', n = `landing ${l} ${w}`, p = await open(l, 'light', w, `${e ? '/en' : ''}/tibb`); await p.locator('.bz-tabs').waitFor(); await p.fits('landing'); await p.evaluate(() => Promise.all([...document.querySelectorAll('.bz-shots img')].map((i) => { i.loading = 'eager'; return i.decode(); }))); await p.shot('landing', true);
    ok(/3 месяцев температура 38|under 3 months a temperature of 38/i.test(await p.locator('#bz-p0').innerText()), `${n}: fever warns about the smallest without questions`);
    for (let i = 0; i < 6; i++) { await p.locator('.bz-tabs button').nth(i).click(); if (await p.locator('.bz-pan:visible').count() !== 1 || !await p.locator(`#bz-p${i}`).isVisible()) ok(false, `${n}: tab ${i}`); }
    ok(await p.locator('.bz-in details').count() === 14 && await p.locator('.tl-kit details').count() === 10, `${n}: all twenty and ten remedies`);
    await p.evaluate(() => document.querySelectorAll('.al details').forEach((d) => { d.open = true; })); await p.fits('all open'); await p.shot('landing-open', true); ok(await p.locator('.tl-sos a[href="tel:112"]').isVisible(), `${n}: 112`);
    if (e) { const t = await p.locator('.al').innerText(); ok(!/[а-яё]/i.test(t), `${n}: no Russian ${(t.match(/.*[а-яё].*/i) ?? [''])[0]}`); }
    ok(await p.locator('.bz-shots img').first().getAttribute('src') === `/svc-page/tibb-1-${l}.webp`, `${n}: pictures in the language`);
    await p.locator('.al-hero .btn.gold').click(); await p.getByRole('heading', { name: e ? 'What happened?' : 'Что случилось?' }).waitFor(); ok(/\/tibb\/app$/.test(p.url()), `${n}: the button opens the reference`); ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  const run = [() => ru('light', 390), () => ru('dark', 340), en, web, () => land('ru', 390), () => land('en', 340), () => land('ru', 1280)].map((f) => f().catch((e) => ok(false, e.message.slice(0, 400)))); await Promise.all(run);
  await br.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})();
