// «Сира» for a person from outside (29.12.2026): no account, no invitation, and our server does not answer at all. The page has its words
// before JavaScript, the episodes open and play, the link is shared, the tile stands in «Сервисы». No database.
// Run: npm run build with the keys in src/siraOpen.json (or in VITE_SIRA_KEYS); LM_DIST=$PWD/dist node tests/e2e-sira-open.cjs [episode …]
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/sira/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5271, BASE = `http://localhost:${PORT}`, EPS = process.argv.slice(2).map(Number);
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
(async () => {
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/sira(\?|$)/.test(r.url)) r.url = '/sira.html'; });
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (path, o = {}) => {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block', ...o });
    await c.route((u) => !['localhost', ''].includes(u.hostname), (r) => r.abort());
    await c.addInitScript(() => { if (window.top === window) navigator.share = async (d) => { window.shared = d; }; });
    const p = await c.newPage(); p.setDefaultTimeout(40000); p.on('pageerror', (e) => ok(false, `page: ${e.message.slice(0, 200)}`));
    await p.goto(BASE + path); return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
  try {
    const raw = await open('/sira', { javaScriptEnabled: false }); ok((await raw.locator('#sira-text li').count()) >= 26 && await raw.locator('meta[name=robots]').count() === 0, 'without JavaScript: all open episodes in words, open to search'); await shot(raw, 'o0-words');
    const p = await open('/sira'); await p.locator('.sra-map[data-st=ok]').waitFor(); await p.waitForTimeout(1500); await shot(p, 'o1-guest');
    ok(await p.locator('#sira-text').count() === 0 && (await p.locator('.sra-card h2').textContent()) === 'Аравия до ислама', 'a guest is at the map at once, no door');
    for (const n of EPS.length ? EPS : [1, 24, 25, 26]) {
      await p.locator('.sra-nav button', { hasText: 'Путь' }).click(); await p.locator('.sra-part li button', { hasText: new RegExp(`^${n}\\. `) }).click(); await p.locator('.sra-sheet .sra-b').click();
      const f = p.frameLocator('.sira-play iframe'); await f.locator('#go', { hasText: /^Слушать$/ }).waitFor(); await f.locator('#ld').waitFor({ state: 'detached' }); await f.locator('#go').click(); await p.waitForTimeout(2500);
      ok(await p.frames().find((x) => x.url().startsWith('blob:')).evaluate(() => Number(document.querySelector('#sl').value) > 0), `episode ${n} opens and plays`);
      if (n !== (EPS.at(-1) ?? 26)) { await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' }); }
    }
    await p.frames().find((x) => x.url().startsWith('blob:')).evaluate(() => parent.postMessage('sira-end', '*')); await p.locator('.sra-stop .sra-b').click();
    while (await p.locator('.sra-quiz').count()) {
      if (await p.locator('.sra-opts button').count()) await p.locator('.sra-opts button').first().click(); else { await p.locator('.sra-qmap[data-st=ok]').waitFor(); await p.locator('.sra-qmap .sra-pin').first().click({ force: true }); }
      await p.locator('.sra-quiz > .sra-b').click(); await p.waitForTimeout(300);
    }
    await p.locator('.sra-take').waitFor(); await p.locator('.sra-row', { hasText: 'Поделиться «Сирой»' }).click();
    await p.locator('.hs-sheet .hs-apps').waitFor(); await shot(p, 'o2-share'); await p.locator('.hs-apps button', { hasText: 'Ещё' }).click();
    ok(await p.evaluate(() => /\/sira(\?|$)/.test(window.shared?.url) && /серия \d+/.test(window.shared.text)), 'the episode is shared by a link'); await p.locator('.hs-dim').click({ position: { x: 20, y: 20 } }); await p.locator('.sra-row', { hasText: 'Living Muslim' }).scrollIntoViewIfNeeded(); await shot(p, 'o2-after');
    await p.locator('.sra-full .sra-x').click(); await p.locator('.sra-nav button', { hasText: 'Вместе' }).click(); await p.locator('text=Позови близких').waitFor(); await p.screenshot({ path: `${OUT}o3-together.png`, fullPage: true });
    ok(await p.locator('.sira-guests').count() === 0 && await p.locator('a.sra-row[href="/app/"]').count() === 1, '«Вместе»: no list of people, a quiet line about Living Muslim');
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'nothing is wider than the phone');
    await p.reload(); await p.locator('.sra-prog', { hasText: 'Пройдено 1 из 40' }).waitFor(); ok(true, 'the path is kept on this phone');
    const d = await open('/sira', { viewport: { width: 1360, height: 860 } }); await d.locator('.sra-map[data-st=ok]').waitFor(); await d.waitForTimeout(1500); await shot(d, 'o4-desktop');
  } catch (e) { ok(false, e.message.slice(0, 600)); const pg = br.contexts().at(-1)?.pages()[0]; if (pg) await shot(pg, 'o-fail').catch(() => {}); }
  await br.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
