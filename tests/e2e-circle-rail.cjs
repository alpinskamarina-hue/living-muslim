// «Лента» of Круг on a laptop keeps the column on the right (02.01.2027, Ильгиз: «так же, как и в других разделах»): prayer times, «Сейчас», the assistant.
// Next to a chat and on a phone or tablet there is none. Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-circle-rail.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/circle-rail/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { if (!c) { console.log('✗', m); bad++; } };
(async () => {
  const br = await chromium.launch();
  await Promise.all([[1774, true], [1440, true], [1100, true], [1440, false], [834, true], [390, true]].map(async ([w, member]) => {
    const at = `${w}${member ? '' : ' newcomer'}`, c = await br.newContext({ viewport: { width: w, height: 900 }, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(), errs = [];
    p.setDefaultTimeout(8000); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((member) => { const s = localStorage; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      const cir = { code: 'abcdef123456', title: 'Утренний Коран', kind: 'brothers' };
      s.setItem('lm.cloud', JSON.stringify({ uid: 'c1', token: 't', name: 'Тест', circles: member ? [cir] : [], ...(member ? { circle: cir.code } : {}) }));
      s.setItem('lm.auth', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'one@test.dev' } }));
      if (!s.getItem('qadam.v1')) s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'm', path: 'steady', onboarded: true, lang: 'ru', theme: 'light', words: false } })); }, member);
    await p.route('**/*.supabase.co/**', (r) => { const u = r.request().url(); return /lm_state/.test(u) ? r.fulfill({ json: { members: [], rows: [] } }) : r.fulfill({ status: 404, json: { code: 'PGRST202' } }); });
    await p.route('**/api/**', (r) => r.fulfill({ status: 503, body: '' }));
    const look = () => p.evaluate(() => { const b = (s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return r && r.width ? [Math.round(r.left), Math.round(r.right)] : null; };
      return { rail: b('.dk-rail'), feed: b('.cw-feed'), list: b('.cw-list'), fab: b('.ai-fab'), prayers: document.querySelectorAll('.dk-rail .dk-pr').length, ask: b('.dk-ai-in'), over: document.documentElement.scrollWidth - innerWidth }; });
    const tab = async (t) => { await p.locator('.cf-seg [role=tab]', { hasText: t }).click(); await p.waitForTimeout(500); };
    try {
      await p.goto(`${B}/app/`); await p.addStyleTag({ content: '.ai-nudge,.toast{display:none!important}' });
      await p.locator('nav.nav > button', { hasText: 'Круг' }).first().click(); await p.locator('.cf-seg').waitFor(); await p.waitForTimeout(900);
      let m = await look(); const desk = w >= 1100;
      await p.screenshot({ path: `${OUT}${w}${member ? '' : 'n'}-feed.png` });
      ok(!!m.rail === desk, `${at}: the column with «Лента» ${JSON.stringify(m)}`); ok(m.over <= 1, `${at}: fits the screen`);
      if (desk) { ok(m.prayers === 6 && m.ask, `${at}: prayer times and the assistant`); ok(!m.fab, `${at}: no second round button`); ok(m.feed && m.feed[0] >= 92 && m.feed[1] <= m.rail[0], `${at}: the feed does not go under the column`);
        await p.locator('.dk-ai-in').click(); await p.waitForTimeout(700); ok(await p.locator('.ai-sheet, .ai-page, [class*="ai-"] textarea').count(), `${at}: the assistant opens`);
        await p.reload(); await p.locator('nav.nav > button', { hasText: 'Круг' }).first().click(); await p.locator('.cf-seg').waitFor(); await p.waitForTimeout(700); }
      await tab('Чаты'); m = await look(); await p.screenshot({ path: `${OUT}${w}${member ? '' : 'n'}-chats.png` });
      ok(!!m.rail === (desk && !member), `${at}: «Чаты» keep their room`); if (desk && member) ok(m.list, `${at}: the list of chats is on the left`);
      await tab('Лента'); ok(!!(await look()).rail === desk, `${at}: back in «Лента»`);
      await p.locator('nav.nav > button', { hasText: 'Цели' }).first().click(); await p.waitForTimeout(500); ok(!!(await look()).rail === desk, `${at}: the other sections are as before`);
      ok(!errs.length, `${at}: no errors ${errs[0]}`);
    } catch (e) { await p.screenshot({ path: `${OUT}fail-${w}.png` }).catch(() => {}); ok(false, `${at}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }));
  await br.close(); console.log(bad ? `${bad} BAD` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
