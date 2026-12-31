// «Сира» (/sira, 27.12.2026; open to everybody from 29.12.2026): a guest, an invited person, the owner. The server still keeps the keys of
// what is not out yet (supabase/sira.sql). What a guest sees: tests/e2e-sira-open.cjs.
// Run: a database with tests/e2e-pre.sql, the files listed in tests/e2e-sira-nick.cjs (and the keys of public/sira-data, LM_SIRA_KEYS=<file.sql>);
// npm run build; LM_DIST=$PWD/dist node tests/e2e-sira.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/sira/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5247, BASE = `http://localhost:${PORT}`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const O = 'owner@test.dev', G = 'mama@test.dev', S = 'stranger@test.dev';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const as = (email) => ({ sub: L.uidOf(email), email, role: 'authenticated' });
(async () => {
  await L.db.connect(); const q = L.q;
  await q('delete from lm_sira_access'); await q('delete from lm_sira_people'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Owner', 'super', now())`, [O]);
  if (process.env.LM_SIRA_KEYS) await L.db.query(fs.readFileSync(process.env.LM_SIRA_KEYS, 'utf8'));
  // The server itself, past the page.
  const call = async (email, sql) => {
    await q('begin'); await q(`set local role ${email ? 'authenticated' : 'anon'}`);
    await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? as(email) : { role: 'anon' })]);
    try { const r = await q(`select ${sql} r`); await q('commit'); return r[0].r; } catch (e) { await q('rollback'); return 'ERR ' + e.message; }
  };
  ok(/^ERR permission/.test(await call(null, 'lm_sira_me()')), 'a guest: the server refuses');
  const no = await call(S, 'lm_sira_me()'); ok(no.ok === false && !no.keys, 'a stranger with an account: no, and no keys');
  ok(await call(S, `lm_sira_add('${S}', '')`) === 'no' && await call(S, 'lm_sira_list()') === null && await call(S, `lm_sira_remove('${G}')`) === 'no', 'a stranger cannot add himself, see or change the list');
  for (const t of ['lm_sira_keys', 'lm_sira_access']) for (const w of [S, O, null]) ok(/^ERR permission/.test(await call(w, `(select count(*) from ${t})`)), `${t} is not readable directly (${w || 'guest'})`);
  ok(await call(O, `lm_sira_add(' MAMA@test.dev ', 'Мама')`) === 'ok' && await call(O, `lm_sira_add('nope', '')`) === 'email', 'the owner adds an email; a typo is refused');
  const yes = await call(G, 'lm_sira_me()'); ok(yes.ok && !yes.owner && Object.keys(yes.keys).length === 26, 'the invited person gets the keys, not the rights');
  ok(await call(G, `lm_sira_add('${S}', '')`) === 'no' && await call(G, 'lm_sira_list()') === null, 'the invited person cannot invite others or see the list');
  ok(await call(O, `lm_sira_remove('${G}')`) === 'ok' && (await call(G, 'lm_sira_me()')).ok === false, 'removed: closed at once');

  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/sira(\?|$)/.test(r.url)) r.url = '/sira.html'; });
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = async (email, size = { width: 390, height: 844 }) => {
    const p = await L.phone(br, email || 'guest'); await p.setViewportSize(size); p.setDefaultTimeout(15000);
    if (email) await p.addInitScript(([tok, u]) => { if (window.top === window) { localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', u.id); } }, [`h.${b64(as(email))}.s`, { id: L.uidOf(email), email }]);
    p.got = []; p.on('request', (r) => { if (/sira-data\/.*bin/.test(r.url())) p.got.push(r.url()); });
    await p.goto(BASE + '/sira'); return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
  try {
    let p = await page(null); await p.locator('.sra-card').waitFor(); await shot(p, '1-guest');
    await p.locator('.sra-nav button', { hasText: 'Вместе' }).click(); await p.locator('button', { hasText: 'Войти' }).click(); await p.locator('.em-sheet').waitFor(); await p.waitForTimeout(500); await shot(p, '2-signin');
    p = await page(S); await p.locator('.sra-card').waitFor(); await p.locator('.sra-nav button', { hasText: 'Вместе' }).click(); ok(await p.locator('.sira-guests').count() === 0, 'a person with an account enters, without the list of people');

    const us = (w) => w.locator('.sra-nav button', { hasText: 'Вместе' }).click();
    p = await page(O); await us(p); await p.locator('.sira-guests').waitFor();
    ok(await p.locator('.sira-guests input[type=email]').count() === 0, 'the owner adds by nick only (tests/e2e-sira-nick.cjs)');
    await call(O, `lm_sira_add('${G}', 'Мама')`); await p.reload(); await us(p);
    await p.locator('.sira-guests li').waitFor(); ok(await p.locator('.sira-guests li', { hasText: 'Мама' }).count() === 1, 'an email added before stays in the list');
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'the phone: nothing is wider than the screen'); await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}4-owner.png`, fullPage: true });

    await q(`update lm_sira_keys set key = '${'A'.repeat(43)}=' where ep in (1, 2, 26)`); // the database holds keys of old recordings: the open ones win
    p = await page(G); await p.locator('.sra-card').waitFor(); await us(p); ok(await p.locator('.sira-guests').count() === 0, 'the invited person sees the app without the list of people');
    if (process.env.LM_SIRA_KEYS || process.env.LM_KEYS) {
      for (const n of process.env.LM_SHORT ? [1, 29] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]) {
        await p.locator('.sra-nav button', { hasText: 'Путь' }).click(); await p.locator('.sra-part li button', { hasText: new RegExp(`^${n}\\. `) }).click(); await p.locator('.sra-sheet .sra-b').click();
        const f = p.frameLocator('.sira-play iframe'); await f.locator('#go').waitFor(); await f.locator('#ld').waitFor({ state: 'detached', timeout: 60000 });
        await f.locator('#go').click(); await p.waitForTimeout(2500);
        const fr = p.frames().find((x) => x.url().startsWith('blob:'));
        ok(await fr.evaluate(() => Number(document.querySelector('#sl').value) > 0), `episode ${n} opens and plays`);
        if (n < 29) { await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' }); }
        else { await fr.evaluate(() => parent.postMessage('sira-end', '*')); await p.locator('.sra-stop').waitFor(); await p.locator('.sra-full .sra-x').click(); await p.locator('.sra-part em').waitFor(); ok(true, 'the end of an episode is remembered'); }
      }
    }
    // «Сервисы»: the tile is there for everybody.
    const app = async (who, size) => {
      const w = await L.phone(br, 'app ' + (who || 'guest')); if (size) await w.setViewportSize(size); w.setDefaultTimeout(15000);
      await w.addInitScript(([tok, u]) => {
        if (window.top !== window || localStorage.getItem('lm.onb')) return;
        if (u) { localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', u.id); }
        localStorage.setItem('qadam.v1', JSON.stringify({ v: 1, joinedAt: '2026-11-01', habits: [], logs: {}, prayers: {}, settings: { name: 'Тест', city: 'Амстердам', lat: 52.37, lon: 4.9, onboarded: true } }));
        localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.onb', 'done');
      }, who ? [`h.${b64(as(who))}.s`, { id: L.uidOf(who), email: who, name: 'Тест' }] : ['', null]);
      await w.goto(BASE + '/app/?go=services'); await w.addStyleTag({ content: '.ai-nudge{display:none!important}' }); await w.locator('section[data-cat]').first().waitFor(); await w.waitForTimeout(1500); await w.locator('section[data-cat="study"] .link-btn').click(); await w.locator('.svs-list').waitFor(); return w;
    };
    const tile = (w) => w.locator('.svs-row', { has: w.locator('b', { hasText: /^Сира$/ }) });
    for (const [who, n] of [[null, 1], [S, 1], [G, 1], [O, 1]]) {
      const w = await app(who); ok(await tile(w).count() === n, `«Сира» in «Сервисы», ${who || 'guest'}: ${n ? 'yes' : 'no'}`);
      if (who === O) {
        await tile(w).scrollIntoViewIfNeeded(); await shot(w, '8-services'); await tile(w).locator('.svs-rt').click(); await w.locator('.gsh-cta').waitFor(); await shot(w, '9-service-page');
        await w.locator('.gsh-cta .svs-b1').click(); await w.locator('.sra-card').waitFor(); ok(new URL(w.url()).pathname === '/sira', '«Открыть» leads to /sira');
        await w.locator('.sra-top .sra-x').click(); await w.locator('section[data-cat], .svs-list').first().waitFor(); ok(true, '✕ leads back');
      }
    }

    p = await page(O, { width: 1360, height: 860 }); await us(p); await p.locator('.sira-guests li').waitFor(); await p.screenshot({ path: `${OUT}7-desktop.png`, fullPage: true });
    await p.locator('button', { hasText: 'Убрать из списка' }).click(); await p.locator('button', { hasText: 'Точно убрать?' }).click(); await p.locator('.sira-guests li').waitFor({ state: 'detached' });
    ok((await q('select count(*)::int c from lm_sira_access'))[0].c === 0, 'the owner removes the email on the page');
  } catch (e) { ok(false, e.message); }
  const bad = L.errors.filter((e) => !/permission denied/.test(e)); ok(bad.length === 0, 'no errors on the page ' + bad.slice(0, 5).join(' | '));
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
