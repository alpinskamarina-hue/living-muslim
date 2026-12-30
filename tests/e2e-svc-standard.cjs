// One look for every service (29.12.2026): the covers on the shelves, the page of each service, «Поделиться» at all of them,
// the links /s/<id> and the pictures messengers get. Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-svc-standard.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/standard/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const ALL = ['prayer', 'quran', 'mosques', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'sira', 'nikah', 'basket', 'games', 'food', 'focus', 'qibla', 'azkar', 'dua', 'tasbih', 'khutba', 'english', 'videos', 'books', 'mentor', 'new', 'tests', 'halal', 'workout', 'quit', 'tibb', 'jobs', 'business'];
const src = fs.readFileSync(__dirname + '/../src/svcShop.ts', 'utf8');
(async () => {
  const br = await chromium.launch();
  const open = async (lang, theme, width, url = '/app/?tab=services') => {
    const c = await br.newContext({ viewport: { width, height: width > 700 ? 900 : 844 }, locale: lang === 'en' ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }); const p = await c.newPage(); p.setDefaultTimeout(8000); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'm', path: 'steady', onboarded: true, lang, theme } })); }, [lang, theme]);
    await p.goto(B + url + (lang === 'en' ? '&lang=en' : '')); return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const broken = (p, q) => p.evaluate(async (q) => { const l = [...document.querySelectorAll(q)]; for (const i of l) { i.loading = 'eager'; await i.decode().catch(() => {}); } return l.filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')); }, q);
  const walk = async (lang, theme, width) => {
    const COVERS = lang === 'en' ? ALL.filter((x) => x !== 'english') : ALL; // no course of English for those who read English
    const p = await open(lang, theme, width), t = `${lang} ${theme} ${width}`; await p.locator('.sh-row').first().waitFor();
    const ids = await p.locator('.sh-row img').evaluateAll((l) => l.map((i) => i.getAttribute('src').replace(/^.*\/|\.webp$/g, '')));
    ok(COVERS.every((x) => ids.includes(x)) && ids.length === COVERS.length, `${t}: ${ids.length} covers on the shelves`);
    const br0 = await broken(p, '.sh-row img'), w0 = await wide(p); ok(!br0.length && w0 <= 0, `${t}: the pictures are there, nothing is wider than the screen ${br0.join(' ')} ${w0}`);
    await p.screenshot({ path: `${OUT}shelves-${lang}-${width}.png`, fullPage: true });
    const wrong = [];
    for (const id of COVERS) {
      await p.locator(`.sh-row img[src$="/${id}.webp"]`).evaluate((i) => i.parentElement.click()); await p.locator('.gsh-cover').waitFor();
      const f = await p.locator('.sp-facts > *').allInnerTexts(), n = await p.locator('.gsh-shots img').count(), sh = (new RegExp(`${id}: \\{.*shots: '(\\d*)'`).exec(src) || [])[1] ?? '';
      const txt = [...f, await p.locator('.gsh-head').innerText(), await p.locator('.gsh-cta').innerText()].join(' ');
      if (f.length < (id === 'games' ? 2 : 3) || (id !== 'games' && n !== sh.length) || (await broken(p, '.gsh-shots img, .gsh-cover img')).length || await wide(p) > 0 || (lang === 'en' && /[а-яё]/i.test(txt)) || !(await p.locator('.gsh-cta .svs-b3').count())) wrong.push(`${id} ${f.length} ${n}/${sh.length}`);
      if (width === 390) await p.screenshot({ path: `${OUT}${id}-${lang}.png` });
      await p.locator('.gsh-cover button').click(); await p.locator('.sh-row').first().waitFor();
    }
    ok(!wrong.length, `${t}: each page has the cover, the facts, the screens and «Поделиться» ${wrong.join(', ')}`); ok(!p.errs.length, `${t}: no errors ${p.errs[0] || ''}`); await p.context().close();
  };
  const links = async () => {
    const p = await open('ru', 'dark', 390, '/app/?go=svc&s=tasbih'); await p.locator('.gsh-head h1').waitFor(); ok(await p.locator('.gsh-head h1').innerText() === 'Тасбих', 'a link opens the page of the service');
    ok(await p.locator('.gsh-cta .svs-b3').innerText().then((x) => /Поделиться/.test(x)), 'it has «Поделиться»');
    await p.locator('.gsh-cta .svs-b3').click(); await p.locator('.ny-sheet').waitFor(); await p.locator('.ny-sheet button').first().click(); await p.locator('.hs-pcard').waitFor(); await p.evaluate(() => { window.open = (h) => { window.__h = h; return null; }; }); await p.locator('.hs-apps button', { hasText: 'WhatsApp' }).click();
    ok(/\/s\/tasbih\?r=s/.test(decodeURIComponent(await p.evaluate(() => window.__h || ''))), 'its link is /s/tasbih'); await p.context().close();
    const q = await open('ru', 'light', 390, '/app/?go=svc&s=focus'); await q.locator('.gsh-cta .svs-b3').click(); await q.waitForFunction(() => document.querySelector('.hs-pc-pic')?.naturalWidth === 1200); await q.screenshot({ path: `${OUT}share-focus.png` }); ok(true, 'the sheet shows the picture'); await q.context().close();
    const g = async (u) => (await fetch(B + u, { redirect: 'manual' })).text(); const img = (h) => (/og:image" content="([^"]+)"/.exec(h) || [])[1] || '';
    for (const [u, i] of [['/s/sadaqa', 'og-sadaqa-ru.jpg'], ['/s/tasbih', 'og-tasbih-ru.jpg'], ['/en/qibla', 'og-qibla-en.jpg'], ['/halal', 'og-halal-ru.jpg'], ['/english', 'og-english-ru.jpg'], ['/en/s/safar', 'og-safar-en.jpg'], ['/quran', 'og-quran-ru.jpg'], ['/en/zakat', 'og-zakat-en.jpg'], ['/nikah', 'og-nikah-ru.jpg'], ['/en/umrah', 'og-umrah-en.jpg'], ['/food', 'og-food-ru.jpg'], ['/arabic', 'og-arabic-ru.jpg'], ['/basket', 'og-basket-ru.jpg'], ['/sira', 'og-sira-ru.jpg'], ['/quran/36', 'svc=img']]) { const h = await g(u); ok(img(h).includes(i) && (!u.includes('/s/') || /noindex/.test(h)), `${u}: ${img(h).slice(-40)}`); }
    ok((await fetch(`${B}/s/nothing`, { redirect: 'manual' })).status === 302, 'an unknown id goes to the list of services');
  };
  // a screen in full: swipe, two fingers, a double tap, «Back»
  const full = async () => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ru-RU' }); const p = await c.newPage(); p.setDefaultTimeout(8000);
    await p.addInitScript(() => { const s = localStorage; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); });
    await p.goto(B + '/app/?go=svc&s=quran'); await p.locator('.gsh-shots button').nth(1).tap(); await p.locator('.gsh-full').waitFor();
    const cdp = await c.newCDPSession(p), touch = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
    const swipe = async (a, b, y = 400) => { await touch('touchStart', [a, y]); for (let k = 1; k <= 6; k++) await touch('touchMove', [a + ((b - a) * k) / 6, y]); await touch('touchEnd'); await p.waitForTimeout(250); };
    const at = () => p.locator('.gsh-fn b').textContent(), size = () => p.locator('.gsh-fbox img').evaluate((i) => Math.round(new DOMMatrix(getComputedStyle(i).transform).a * 100) / 100);
    await p.waitForFunction(() => document.querySelector('.gsh-fbox img').complete); const b = await p.locator('.gsh-fbox img').boundingBox();
    ok(await at() === '2 / 3' && b.height > 700 && b.width > 360, `a tap opens the screen in full ${Math.round(b.width)}×${Math.round(b.height)}`); await p.screenshot({ path: `${OUT}full.png` });
    await swipe(300, 80); ok(await at() === '3 / 3', 'a swipe goes to the next one'); await swipe(300, 80); ok(await at() === '3 / 3', 'the last one stays'); await swipe(80, 300); ok(await at() === '2 / 3', 'a swipe back');
    await touch('touchStart', [180, 400], [210, 400]); for (let k = 1; k <= 6; k++) await touch('touchMove', [180 - k * 12, 400], [210 + k * 12, 400]); await touch('touchEnd'); await p.waitForTimeout(250); const z = await size(); ok(z > 1.5, `two fingers bring it closer: ×${z}`); await p.screenshot({ path: `${OUT}full-near.png` });
    await swipe(300, 80); ok(await size() === z && await at() === '2 / 3', 'closer, a finger moves the picture, not the page');
    const dbl = async () => { for (let k = 0; k < 2; k++) { await touch('touchStart', [195, 300]); await touch('touchEnd'); } await p.waitForTimeout(400); };
    await dbl(); ok(await size() === 1, 'a double tap takes it back'); await dbl(); ok(await size() === 2.5, 'a double tap brings it closer');
    await p.goBack(); await p.locator('.gsh-full').waitFor({ state: 'detached' }); ok(await p.locator('.gsh-head h1').isVisible(), '«Back» closes only the picture');
    await p.locator('.gsh-shots button').first().tap(); await p.locator('.gsh-fx').tap(); await p.locator('.gsh-full').waitFor({ state: 'detached' }); await p.waitForTimeout(200); ok(await p.locator('.gsh-head h1').isVisible(), '✕ closes only the picture');
    await p.locator('.gsh-shots button').first().focus(); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight'); ok(await at() === '2 / 3', 'the arrows of the keyboard'); await p.keyboard.press('Escape'); await p.locator('.gsh-full').waitFor({ state: 'detached' }); await c.close();
  };
  await Promise.all([full(), walk('ru', 'dark', 390), walk('en', 'light', 390), walk('ru', 'light', 340), walk('ru', 'dark', 1280), links()]);
  await br.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
