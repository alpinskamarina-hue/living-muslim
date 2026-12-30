// «Исламский бизнес» (30.12.2026): the shelf and its paid mark, the situations, the check of a deal, both opinions, the zakat,
// the draft that catches a wrong condition, the question, saved cards, a friend's link, English without a Russian word, narrow and dark.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-business.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/business/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch();
  const open = async (lang, theme, width, url) => {
    const c = await br.newContext({ serviceWorkers: 'block', viewport: { width, height: 844 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(); p.setDefaultTimeout(9000); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.halal.lang', lang);
      s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'f', path: 'steady', onboarded: true, lang, theme } })); }, [lang, theme]);
    await p.goto(B + url); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
    p.shot = async (n, full) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}${lang}-${theme}-${width}-${n}.png`, fullPage: !!full }); };
    p.fits = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${lang} ${width}: ${n} fits`);
    return p;
  };
  const metal = (p) => p.route(/svc=metal/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ at: '2026-12-30', gold: 125, silver: 2, rates: { USD: 1, EUR: 0.86 } }) }));
  const ru = async (theme, w) => {
    const n = `ru ${theme} ${w}`, p = await open('ru', theme, w, '/app/?go=svc&s=business'); await metal(p); await p.locator('.gsh-head h1').waitFor(); await p.shot('0-store');
    const shop = await p.locator('body').innerText(); ok(/Платный сервис/.test(shop) && !/Бесплатно навсегда/.test(shop.split('Исламский бизнес')[1] ?? ''), `${n}: it says that it is paid`);
    await p.locator('.gsh-cta .svs-b1, .gsh-cta button').first().click(); await p.getByRole('heading', { name: 'Что решаешь?' }).waitFor(); await p.shot('1-home', true); await p.fits('home');
    ok(await p.locator('.tb-tl button').count() === 6 && await p.getByText('Платный сервис').count() > 0, `${n}: six situations, the paid line`);
    for (const [q, t] of [['клиент не платит', 'Клиент не платит'], ['взять кредит', 'Беру кредит'], ['дропшиппинг', 'чего ещё нет']]) { await p.locator('.tb-find').fill(q); ok((await p.locator('.tb-list .tb-row').first().innerText()).includes(t), `${n}: search «${q}»`); }
    await p.locator('.tb-find').fill('ъъъъ'); ok(await p.getByText('Такой карточки пока нет').isVisible(), `${n}: an honest answer`); await p.locator('.tb-find').fill('');
    // a card
    await p.locator('.tb-tl button', { hasText: 'рассрочку' }).click(); await p.locator('.isb-box.no').waitFor(); await p.shot('2-card', true); await p.fits('a card');
    ok(await p.locator('.isb-box.yes').isVisible() && await p.locator('.isb-ask').isVisible() && await p.locator('.isb-src a[href*="iifa-aifi.org"]').count() > 0, `${n}: allowed, not allowed, the source, whom to ask`);
    await p.locator('.tb-save').click(); await p.locator('.tb-back').click(); ok(await p.getByRole('button', { name: /Сохранённое/ }).isVisible(), `${n}: saved`);
    await p.locator('.tb-tl button', { hasText: 'Акции' }).click(); ok(await p.locator('.isb-op').count() === 2, `${n}: both opinions`); await p.shot('3-differ', true); await p.fits('opinions');
    await p.locator('.isb-ask').click(); await p.getByRole('heading', { name: 'Подготовить вопрос' }).waitFor(); ok(await p.locator('.tb-gold').isDisabled(), `${n}: an empty question is not sent`);
    await p.locator('.isb-f textarea').first().fill('Хочу купить акции завода'); ok(await p.locator('.tb-gold').isEnabled(), `${n}: the question is ready`); await p.shot('4-ask', true); await p.fits('the question');
    await p.locator('.tb-back').click(); await p.locator('.tb-back').click();
    // the check of a deal
    await p.locator('.isb-deal').click(); const say = async (l) => { for (let i = 0; i < 5; i++) await p.locator('.isb-q5').nth(i).getByRole('button', { name: l[i], exact: true }).click(); };
    await say(['Да', 'Нет', 'Да', 'Да', 'Нет']); ok(await p.getByText('Одно место стоит исправить').isVisible() && await p.getByRole('heading', { name: 'Ты продаёшь то, чего у тебя пока нет' }).isVisible(), `${n}: one risk`); await p.waitForTimeout(500); await p.shot('5-deal', true); await p.fits('the check');
    await say(['Да', 'Нет', 'Да', 'Да', 'Да']); ok(await p.getByText('помех не видно').isVisible(), `${n}: a clean deal`);
    await say(['Не знаю', 'Да', 'Нет', 'Нет', 'Это услуга']); ok(await p.locator('.isb-res section').count() === 4, `${n}: four places`);
    await p.locator('.tb-back').click();
    // the zakat
    await p.locator('.tb-row', { hasText: 'Закят с бизнеса' }).click(); const z = p.locator('.isb-zr input'); for (const [i, v] of [[0, '12000'], [1, '5000'], [2, '3000'], [3, '4000']]) await z.nth(i).fill(v);
    ok(/400\s€/.test(await p.locator('.isb-due b').innerText()), `${n}: 400 € of 16 000 €`); await p.shot('6-zakat', true); await p.fits('zakat');
    await p.getByRole('switch').click(); ok(/500\s€/.test(await p.locator('.isb-due b').innerText()), `${n}: 500 € without the debts`);
    await z.nth(0).fill('10'); await z.nth(1).fill('10'); await z.nth(2).fill(''); ok(/меньше нисаба/.test(await p.locator('.isb-due').innerText()), `${n}: below the nisab`);
    await p.getByRole('button', { name: 'Напомнить через лунный год' }).click(); ok(await p.getByRole('button', { name: /отменить/ }).isVisible(), `${n}: the reminder is set`);
    await p.locator('.tb-back').click();
    // the draft
    await p.locator('.tb-row', { hasText: 'Черновики договоров' }).click(); await p.locator('.tb-row', { hasText: 'Партнёрство' }).click();
    const f = p.locator('.isb-f'); const put = (t, v) => f.filter({ hasText: t }).locator('input,textarea').first().fill(v);
    await put('Первый партнёр', 'Ахмад'); await put('Второй партнёр', 'Ибрахим'); await put('Общее дело', 'Пекарня'); await put('Вклад первого', '30000'); await put('Вклад второго', '20000'); await put('Доля прибыли', '50');
    const doc = await p.locator('.isb-doc').innerText(); ok(/Ахмад 60%, Ибрахим 40%/.test(doc) && /Ахмад 50%, Ибрахим 50%/.test(doc) && await p.getByText('Прибыль не по вкладу').isVisible(), `${n}: loss 60/40, profit 50/50`);
    await put('Своё условие', 'Ибрахим получает 500 € каждый месяц'); ok(await p.getByText('Так писать нельзя').isVisible() && await p.locator('.tb-gold').isDisabled() && !(await p.locator('.isb-doc').innerText()).includes('500 €'), `${n}: a fixed sum is caught`); await p.shot('7-doc', true); await p.fits('the draft');
    await p.locator('.tb-back').click(); await p.locator('.tb-back').click();
    await p.locator('.tb-row', { hasText: 'Правда ли это' }).click(); ok(await p.locator('.tb-v').count() === 8, `${n}: eight sayings`); await p.shot('8-claims', true); await p.fits('sayings'); await p.locator('.tb-back').click();
    await p.locator('.tb-row', { hasText: 'Консультанты' }).click(); ok(await p.getByText('будут платными').isVisible() && !/\d+\s?€/.test(await p.locator('.isb').innerText()), `${n}: consultants: paid, no price`); await p.shot('9-cons'); await p.locator('.tb-back').click();
    await p.locator('.tb-row', { hasText: 'Все ситуации' }).click(); const N = await p.locator('.tb-row').count(); ok(N === 20, `${n}: twenty situations`);
    if (w === 340) for (let i = 0; i < N; i++) { await p.locator('.tb-row').nth(i).click(); await p.locator('.isb-ask').first().waitFor(); if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) ok(false, `${n}: card ${i} is too wide`); await p.locator('.tb-back').click(); }
    await p.locator('.tb-back').click(); await p.locator('.tb-row', { hasText: 'Наставник' }).click(); await p.locator('.mn-tiles').first().waitFor(); ok(await p.locator('.mn-tiles button', { hasText: 'Исламский бизнес' }).count() === 1, `${n}: «Наставник» can lead it`);
    ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  const en = async () => {
    const p = await open('en', 'light', 390, '/app/?go=svc&s=business&lang=en'); await metal(p); await p.locator('.gsh-cta .svs-b1, .gsh-cta button').first().click(); await p.getByRole('heading', { name: 'What are you deciding?' }).waitFor(); await p.shot('1-home', true);
    const clean = async (n) => { const t = await p.locator('.isb').innerText(); ok(!/[а-яё]/i.test(t), `en: no Russian on ${n} ${(t.match(/.*[а-яё].*/i) ?? [''])[0]}`); };
    await clean('home'); await p.locator('.tb-row', { hasText: 'All situations' }).click(); for (let i = 0; i < 20; i++) { await p.locator('.tb-row').nth(i).click(); await p.locator('.isb-ask').first().waitFor(); await clean(`card ${i}`); await p.locator('.tb-back').click(); } await p.locator('.tb-back').click();
    for (const t of ['Zakat on a business', 'Is it really', 'Consultants']) { await p.locator('.tb-row', { hasText: t }).click(); await clean(t); await p.locator('.tb-back').click(); }
    await p.locator('.isb-deal').click(); for (let i = 0; i < 5; i++) await p.locator('.isb-q5').nth(i).getByRole('button', { name: "I don't know" }).click(); await clean('the check'); await p.locator('.tb-back').click();
    await p.locator('.tb-row', { hasText: 'Drafts of contracts' }).click(); for (let i = 0; i < 4; i++) { await p.locator('.tb-row').nth(i).click(); await clean(`draft ${i}`); await p.locator('.tb-back').click(); }
    ok(!p.errs.length, `en: no errors ${p.errs}`); await p.context().close();
  };
  const web = async () => {
    const p = await open('ru', 'light', 390, '/business/rassrochka'); await p.locator('.isb-box.no').waitFor(); ok(true, 'a friend opens the very card'); await p.fits('/business/rassrochka'); await p.shot('web-card', true);
    await p.locator('.tb-back').click(); await p.getByRole('heading', { name: 'Что решаешь?' }).waitFor(); await p.shot('web-home', true); ok(!p.errs.length, `web: no errors ${p.errs}`); await p.context().close();
    const g = async (u) => { const r = await br.newContext().then((c) => c.request.get(B + u)); return [r.status(), await r.text()]; };
    const [a, h] = await g('/business/app'), [b, c] = await g('/business/kredit'), [d] = await g('/business/net-takoy'), [e, x] = await g('/en/business/app');
    ok(a === 200 && /Коран, 2:275/.test(h) && /Платный сервис/.test(h) && !/noindex/.test(h), 'the page has its answer without JavaScript and is for search'); ok(b === 200 && /noindex/.test(c), 'a card is not for search'); ok(d === 404, 'an unknown address is 404'); ok(e === 200 && /Taking a business loan/.test(x), 'English page');
  };
  /** the landing /business: the six situations, the rest under «Ещё 14 ситуаций», the button leads straight to the check */
  const land = async (l, w) => {
    const n = `landing ${l} ${w}`, e = l === 'en', p = await open(l, 'light', w, `${e ? '/en' : ''}/business`); await p.locator('.bz-tabs').waitFor(); await p.fits('landing');
    for (let i = 0; i < 6; i++) { await p.locator('.bz-tabs button').nth(i).click(); if (await p.locator('.bz-pan:visible').count() !== 1 || !await p.locator(`#bz-p${i}`).isVisible()) ok(false, `${n}: tab ${i}`); }
    await p.locator('.bz-all > summary').click(); ok(await p.locator('.bz-in details').count() === 14, `${n}: six and fourteen are all twenty`); await p.locator('.bz-in summary').first().click(); await p.fits('all open'); await p.shot('landing', true);
    if (e) { for (const d of await p.locator('.al details:not([open]) > summary').all()) if (await d.isVisible()) await d.click(); const t = await p.locator('.al').innerText(); ok(!/[а-яё]/i.test(t), `${n}: no Russian ${(t.match(/.*[а-яё].*/i) ?? [''])[0]}`); }
    ok(await p.locator('.bz-shots img').first().getAttribute('src') === `/svc-page/business-2-${l}.webp`, `${n}: pictures in the language`);
    await p.locator('.al-hero .btn.gold').click(); await p.locator('.isb-q5').first().waitFor(); ok(/\/business\/app\?v=deal/.test(p.url()), `${n}: straight to the check`); await p.shot('landing-deal');
    await p.locator('.tb-back').click(); await p.getByRole('heading', { name: e ? 'What are you deciding?' : 'Что решаешь?' }).waitFor(); ok(!p.errs.length, `${n}: no errors ${p.errs}`); await p.context().close();
  };
  await Promise.all([ru('light', 390), ru('dark', 340), en(), web(), land('ru', 390), land('en', 340), land('ru', 1280)].map((x) => x.catch((e) => ok(false, e.message.slice(0, 700)))));
  await br.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
