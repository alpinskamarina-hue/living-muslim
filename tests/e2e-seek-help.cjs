// The assistant and «Что я сейчас ищу» (src/seekHelp.ts): the card under a wish, «Что это · Какая тебе польза · Как начать», the reminder after
// 3 days, «Ещё ищешь?», the switch. The server is a stub.
// Run: npm run build; (node scripts/app-serve.mjs 5260 &); node tests/e2e-seek-help.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.SITE || 'http://localhost:5260', OUT = process.env.LM_SHOTS || __dirname + '/shots/seek-help/'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) bad++; };
const DAY = 864e5, at = (n) => new Date(Date.now() + n * DAY).toISOString();
const wish = (kind, mode, age, left) => ({ kind, mode, title: '', note: '', vis: 'circles', side: 'seek', scope: 'circles', updated: at(-age), until: at(left).slice(0, 10) });
(async () => {
  const br = await chromium.launch();
  const phone = async (list, o = {}) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: o.en ? 'en-GB' : 'ru-RU', timezoneId: 'Europe/Amsterdam' }), p = await c.newPage(); p.setDefaultTimeout(9000);
    p.errs = []; p.calls = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.addInitScript((o) => { const s = localStorage, five = Date.now() - 5 * 864e5; if (s.getItem('qadam.v1')) return;
      for (const [k, v] of Object.entries({ 'lm.consent': 'no', 'lm.onb': 'done', 'lm.ai.hint': '1', 'lm.installHide': String(Date.now() + 9e11) })) s.setItem(k, v);
      const J = (k, v) => s.setItem(k, JSON.stringify(v));
      J('lm.docs', { v: '2026-12-06', at: Date.now(), faith: Date.now() }); J('lm.ask', { first: five }); J('lm.ai.tipd', { d: new Date().toISOString().slice(0, 10), n: 3 });
      J('lm.fb', { first: five, asked: [Date.now() - 20 * 864e5], keys: ['d1', 'd3', 'd7'], real: true });
      J('lm.cloud', { uid: 'c1', token: 't', name: 'Тимур', circles: o.circles ?? [] });
      J('lm.auth', { access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 36e5, user: { id: 'u1', email: 'one@test.dev' } });
      J('qadam.v1', { version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: 'Тимур', me: 'm', path: 'steady', onboarded: true, lang: o.en ? 'en' : 'ru', theme: o.dark ? 'dark' : 'light', words: false, ...o.set } }); }, o);
    await p.route('**/*.supabase.co/**', (r) => {
      const fn = r.request().url().split('/').pop(), a = JSON.parse(r.request().postData() || '{}'), J = (x) => r.fulfill({ json: x });
      if (/^lm_(intent_set|seek_found)$/.test(fn)) p.calls.push([fn, a]);
      if (fn === 'lm_intents_mine') return J({ city: 'Амстердам', list });
      if (fn === 'lm_intents_feed') return J([]);
      if (fn === 'lm_intent_set') { list = list.filter((x) => x.kind !== a.p_kind); if (a.p) list.push({ ...wish(a.p_kind, a.p.mode, 0, 60), ...a.p }); return J('ok'); }
      if (fn === 'lm_seek_found') { list = list.filter((x) => x.kind !== a.p_kind); return J({ ok: true }); }
      if (/^lm_common$/.test(fn)) return J(null);
      if (fn === 'lm_open_list') return J(['study', 'family'].map((kind, i) => ({ id: 'o' + i, title: ['Коран по пятницам', 'Семьи города'][i], kind, about: '', who: 'all', join: 'open', lang: 'ru', city: '', max: 20, verified: false, n: 4, today: 0, member: false, asked: null })));
      return r.fulfill({ status: 404, json: { code: 'PGRST202' } });
    });
    await p.route('**/api/**', (r) => r.fulfill({ status: 503, body: '' }));
    await p.goto(`${B}/app/`); await p.waitForTimeout(1500);
    p.me = async () => { await p.locator('.me-btn, .me-av, [aria-label="Профиль"]').first().click(); await p.locator('.rg-row', { hasText: 'Мой профиль' }).click(); await p.waitForTimeout(900); await p.shot('x-me'); };
    p.seek = async () => { await p.me(); await p.getByText('Изменить').first().click(); await p.waitForTimeout(600); await p.getByText('Что я сейчас ищу').first().click(); await p.waitForTimeout(900); };
    p.shot = (n) => p.screenshot({ path: `${OUT}${n}.png` }); p.end = async (m) => { ok(!p.errs.length, `${m}: no errors ${p.errs[0] ?? ''}`); await c.close(); };
    return p;
  };
  const part = async (n, f) => { if (process.env.ONLY && !process.env.ONLY.split(',').includes(n)) return; try { await f(); } catch (e) { ok(false, `${n}: ${e.message.split('\n')[0]}`); } };
  await Promise.all([
    part('card', async () => {
      const p = await phone([]); await p.seek(); await p.shot('0-page');
      await p.getByRole('switch', { name: 'Работа' }).click(); await p.waitForTimeout(500);
      const card = p.locator('.sxp-card'); await card.scrollIntoViewIfNeeded(); await p.shot('1-card');
      ok(/вакансии под тебя/.test(await card.innerText()), 'a wish just switched on: the card about «Работа»');
      await card.getByText('Что это и как пользоваться').click(); await p.waitForTimeout(500); await p.shot('2-sheet');
      const sh = await p.locator('[aria-modal="true"]').last().innerText();
      ok(/Что это/i.test(sh) && /Какая тебе польза/i.test(sh) && /Как начать/i.test(sh) && await p.locator('.sxp ol li').count() === 3, 'the sheet: what it is, what good, three steps');
      await p.locator('[aria-modal="true"] .pri-btn').last().click(); await p.waitForTimeout(1500); await p.shot('3-work');
      ok(!await p.locator('.sxp').count() && /Что ищешь\?/.test(await p.locator('body').innerText()), 'the button opens «Работа»'); await p.end('card');
    }),
    part('remind', async () => {
      const p = await phone([wish('nikah', '', 5, 50), wish('umrah', 'go', 5, 50)]); await p.locator('.ai-nudge-bt.seek').waitFor({ timeout: 25000 }); await p.shot('4-remind');
      const t = await p.locator('.ai-nudge').innerText(); ok(/Умра/.test(t) && !/ника/i.test(t), 'three days later: about umrah, nothing about nikah');
      await p.getByText('Показать, как это работает').click(); ok(await p.locator('.sxp ol li').count() === 3, 'it opens the explanation');
      await p.reload(); await p.waitForTimeout(14000); ok(!await p.locator('.ai-nudge-bt.seek').count(), 'once only'); await p.end('remind');
    }),
    part('end', async () => {
      const p = await phone([wish('study', 'quran', 59, 1)], { dark: true }); await p.locator('.ai-nudge-bt.seek').waitFor({ timeout: 25000 }); await p.shot('5-end');
      await p.getByText('Да, продлить').click(); await p.getByText('продлено на 60 дней').waitFor(); await p.shot('6-extended');
      ok(p.calls[0]?.[0] === 'lm_intent_set' && p.calls[0][1].p.days === 60 && p.calls[0][1].p.mode === 'quran', '«Да, продлить» keeps the wish and adds 60 days'); await p.end('end');
    }),
    part('found', async () => {
      const p = await phone([wish('job', 'seek', 62, -2)], { en: true }); await p.locator('.ai-nudge-bt.seek').waitFor({ timeout: 25000 }); await p.shot('7-en');
      ok(!/[А-Яа-я]/.test(await p.locator('.ai-nudge').innerText()), 'English has no Russian in it');
      await p.getByText('Found it').click(); await p.waitForTimeout(700); ok(p.calls[0]?.[0] === 'lm_seek_found', '«Found it» takes the wish off'); await p.end('found');
    }),
    ...[['nocircle', []], ['circle', [{ code: 'AAAA22', title: 'Братья', kind: 'brothers' }]]].map(([n, circles]) => part(n, async () => {
      const p = await phone([wish('study', 'quran', 5, 50)], { circles }); await p.locator('.ai-nudge-bt.seek').waitFor({ timeout: 25000 });
      await p.getByText('Показать, как это работает').click(); await p.locator('[aria-modal="true"] .pri-btn').last().click(); await p.waitForTimeout(2500); await p.shot(`9-${n}`);
      const t = await p.locator('.oc-cat').innerText(); ok(/Коран по пятницам/.test(t) && !/Семьи города/.test(t), `${n}: «Найти круг» with «Учёба» chosen`); await p.end(n);
    })),
    part('off', async () => {
      const p = await phone([wish('umrah', 'go', 5, 50)], { set: { aiSeek: false } }); await p.waitForTimeout(14000); ok(!await p.locator('.ai-nudge-bt.seek').count(), 'switched off: silent');
      await p.me(); await p.locator('button', { hasText: 'Настройки' }).first().click(); await p.getByText('Помощник Юсуф').first().click(); await p.waitForTimeout(700);
      const sw = p.locator('.ai-switch', { hasText: 'Советовать по тому, что я ищу' }); await sw.scrollIntoViewIfNeeded(); await p.shot('8-switch'); ok(!await sw.locator('input').isChecked(), 'the switch is off'); await sw.click(); ok(await sw.locator('input').isChecked(), 'and turns on'); await p.end('off');
    }),
  ]);
  await br.close(); console.log(bad ? `${bad} BAD` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
