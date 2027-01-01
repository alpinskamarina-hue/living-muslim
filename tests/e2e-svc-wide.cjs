// Services on a computer (01.01.2027, Ильгиз: «слева меню, посередине сервис, справа намазы»): every service fills the middle, the menu
// and the prayer times stay in sight, nothing sticks out; on the phone nothing changes.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-svc-wide.cjs   ONLY=quran,jobs WIDTHS=1280 DARK=1 to run a part
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/svc-wide/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { if (!c) { console.log('✗', m); bad++; } };
const IDS = ['jobs', 'business', 'tibb', 'arabic', 'english', 'books', 'food', 'workout', 'quran', 'sadaqa', 'zakat', 'basket', 'tasbih', 'focus', 'azkar', 'dua', 'mosques', 'ramadan', 'safar', 'khutba', 'qibla', 'quit', 'prayer', 'mentor', 'videos', 'umrah', 'nikah'].filter((x) => !process.env.ONLY || process.env.ONLY.split(',').includes(x));
const WIDTHS = (process.env.WIDTHS || '1280,1774,820,390').split(',').map(Number), DARK = !!process.env.DARK;
const NK = { mine: { gender: 'm', data: { age: '27', city: 'Амстердам', name: 'Тест' }, about: '', active: true, status: 'ok', circles: [], shared: [], wali: null, wali_ok: false, photos: [] }, wards: [], inbox: [], sent: [] };
(async () => {
  const br = await chromium.launch(), q = WIDTHS.flatMap((w) => IDS.map((id) => [w, id])), n = q.length;
  const one = async (w, id) => {
    const c = await br.newContext({ viewport: { width: w, height: 900 }, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(), errs = []; p.setDefaultTimeout(7000); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((theme) => { const s = localStorage; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      s.setItem('lm.cloud', JSON.stringify({ uid: 'c1', token: 't', name: 'Тест', circles: [] }));
      s.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'one@test.dev' } }));
      if (!s.getItem('qadam.v1')) s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'm', path: 'steady', onboarded: true, lang: 'ru', theme, words: false, aiFab: false } })); }, DARK ? 'dark' : 'light');
    await p.route('**/*.supabase.co/**', (r) => { const u = r.request().url(); return !/lm_nikah_(me|today|feed)/.test(u) ? r.fulfill({ status: 404, json: { code: 'PGRST202' } }) : r.fulfill({ json: /lm_nikah_me/.test(u) ? NK : /today/.test(u) ? null : [] }); });
    await p.route('**/api/**', (r) => r.request().url().includes('/api/hit') && !/metal|nisab/.test(r.request().url()) ? r.fulfill({ json: { ok: true, country: 'NL', rows: [], hid: [] } }) : r.fulfill({ status: 503, body: '' }));
    const at = `${id} ${w}`;
    try {
      await p.goto(`${B}/app/?go=svc&s=${id}`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
      await p.locator('.gsh-cta button').filter({ hasText: /Открыть|Попробовать/ }).first().click(); await p.waitForTimeout(1300);
      const m = await p.evaluate((w) => {
        const vis = (s) => [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0), top = (e) => { if (!e) return false; const b = e.getBoundingClientRect(), x = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!x && (e.contains(x) || x.contains(e)); };
        const rail = vis('.lm-rail, .rail, aside.dr, [class*="rail"]:not(.app)'), R = w >= 1100 ? innerWidth - 316 : innerWidth, L = w >= 1100 ? 240 : 92;
        const out = [...document.querySelectorAll('.app .sess *, .app .um-app *, .app .tb *, .app .qt-page *')].filter((e) => { const b = e.getBoundingClientRect(); if (!b.width || !b.height || (b.right <= R + 2 && b.left >= L - 2)) return false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowX)) return false; return getComputedStyle(e).position !== 'fixed'; }).map((e) => e.className || e.tagName);
        // the service itself: how much of the middle it takes
        const b = [...document.querySelectorAll('[data-dcols], .sess, .um-app, .tb, .screen')].map((e) => e.getBoundingClientRect().width), menu = [...document.querySelectorAll('.app button')].find((e) => /^\D*Сегодня\D*$/.test(e.textContent) && e.getBoundingClientRect().left < L && e.getBoundingClientRect().width);
        return { cols: document.querySelectorAll('[data-dcols]').length, over: document.documentElement.scrollWidth - innerWidth, out: out.slice(0, 3), wide: Math.max(...b) / (R - L), menu: top(menu), rail: top(rail) };
      }, w);
      ok(m.over <= 1, `${at}: fits the screen (${m.over})`); ok(!errs.length, `${at}: no errors ${errs[0]}`);
      if (w < 700) ok(!m.cols, `${at}: the phone keeps its one column`);
      else { ok(m.menu, `${at}: the menu is in sight`); ok(w < 1100 || m.rail, `${at}: the prayer times are in sight`); ok(m.wide > 0.93, `${at}: fills the middle (${m.wide.toFixed(2)})`); ok(!m.out.length, `${at}: sticks out ${m.out.join(' | ')}`); }
      await p.screenshot({ path: `${OUT}${w}${DARK ? 'd' : ''}-${id}.png` });
    } catch (e) { await p.screenshot({ path: `${OUT}fail-${w}-${id}.png` }).catch(() => {}); ok(false, `${at}: ${errs[0] || ""} ${e.message.split('\n')[0]}`); }
    await c.close();
  };
  await Promise.all([...Array(5)].map(async () => { while (q.length) await one(...q.shift()); })); await br.close();
  console.log(bad ? `${bad} BAD of ${n} screens` : `ALL OK, ${n} screens`); process.exit(bad ? 1 : 0);
})();
