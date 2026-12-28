// How «Сира» loads (28.12.2026, src/siraFiles.ts): the map opens with a small picture while the server is still thinking, the next episode
// comes before the tap, the second time nothing is downloaded, a lost connection is said and tried again. No database: the server's
// answer is made up, the keys are real. Run: npm run build; LM_SIRA_KEYS=<file.sql> node tests/e2e-sira-load.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const LIST = require('../src/siraList.json'); const PORT = 5263, BASE = `http://localhost:${PORT}`;
const keys = Object.fromEntries([...fs.readFileSync(process.env.LM_SIRA_KEYS, 'utf8').matchAll(/\((\d+), '([^']+)'\)/g)].map((m) => [m[1], m[2]]));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
(async () => {
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/sira(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block' });
  const p = await c.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => ok(false, 'page: ' + e.message.slice(0, 200)));
  let asked = [], cut = null, hold = null, answer = { ok: true, keys };
  await c.route((u) => u.hostname !== 'localhost', async (r) => {
    if (!/lm_sira_(me|open)/.test(r.request().url())) return r.abort();
    if (hold) await hold; return answer ? r.fulfill({ json: answer }) : r.abort();
  });
  await c.route('**/sira-data/*-*', (r) => { const f = r.request().url().split('/').pop(); asked.push(f); return cut?.(f) ? r.abort() : r.continue(); });
  await p.addInitScript(() => {
    if (window.top !== window) return; const u = { id: 'u1', email: 'a@test.dev' };
    localStorage.setItem('lm.auth', JSON.stringify({ access_token: 'h.e30.s', refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', 'u1');
  });
  const kept = () => p.evaluate(async () => (await (await caches.open('lm-sira')).keys()).map((r) => r.url.split('/').pop()));
  const until = async (f) => { for (let i = 0; i < 150; i++) { if (await f()) return true; await p.waitForTimeout(200); } return false; };
  const map = () => p.locator('.sra-map[data-st=ok]').waitFor(), f = p.frameLocator('.sira-play iframe');
  try {
    await p.goto(BASE + '/sira'); await map();
    ok(asked[0] === LIST.first || asked[1] === LIST.first, 'the first time the map opens with the small picture');
    ok(await until(async () => (await kept()).includes(LIST[1].voice)), 'the next episode comes to the device without a tap');
    ok(!(await kept()).some((x) => x === LIST[2].voice), 'only the next one');
    ok(LIST[1].maps.every((m) => asked.includes(LIST.tex[m + '.jpg'])) && !asked.includes(LIST.tex['sham.jpg']), 'only the land this episode needs');

    asked = []; let free; hold = new Promise((r) => { free = r; });
    await p.reload(); await map(); ok(true, 'the second time the map is there before the answer of the server');
    await p.locator('.sra-card .sra-b').click(); await p.locator('.sira-wait').waitFor(); await p.waitForTimeout(500);
    ok(await p.locator('.sira-wait .sira-btn').count() === 0, 'a tap before the answer waits for the key, no error'); free(); hold = null;
    await f.locator('#go:not([disabled])').waitFor(); await f.locator('#ld').waitFor({ state: 'detached' });
    ok(asked.length === 0, 'the second time nothing is downloaded ' + asked.join()); ok(await f.locator('#go').textContent() === 'Слушать', 'the button is as it was');
    await f.locator('#go').click(); const fr = p.frames().find((x) => x.url().startsWith('blob:'));
    ok(await until(() => fr.evaluate(() => Number(document.querySelector('#sl').value) > 0)), 'the voice plays'); await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' });

    // the voice does not come: the scene is there, the button says so and tries again
    const ep = async (n) => { await p.locator('.sra-nav button', { hasText: 'Путь' }).click(); await p.locator('.sra-part li button', { hasText: new RegExp(`^${n}\\. `) }).click(); };
    cut = (x) => x === LIST[21].voice; await ep(21); await p.locator('.sra-sheet .sra-b').click();
    await f.locator('#go', { hasText: 'Голос не загрузился' }).waitFor(); await p.screenshot({ path: '/tmp/sira-voice-err.png' }); cut = null; await f.locator('#go').click();
    await f.locator('#go', { hasText: /^Слушать$/ }).waitFor(); await f.locator('#go').click(); ok(await until(() => p.frames().find((x) => x.url().startsWith('blob:')).evaluate(() => Number(document.querySelector('#sl').value) > 0)), 'a lost voice is asked again and plays');
    await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' });
    cut = (x) => x.startsWith('5-') || x.startsWith('sham'); await ep(5); await p.locator('.sra-sheet .sra-b').click(); await p.locator('.sira-wait .sira-btn').waitFor(); cut = null;
    await p.locator('.sira-wait .sira-btn').click(); await f.locator('#go:not([disabled])').waitFor(); ok(true, 'a lost episode opens with «Повторить»'); await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' });

    // no net at all: the map and a clear word, then the keys come
    answer = null; await p.reload(); await map(); await p.locator('.sra-card .sra-b').click(); await p.locator('.sira-wait .sira-btn').waitFor(); answer = { ok: true, keys };
    await p.locator('.sira-wait .sira-btn').click(); await f.locator('#go:not([disabled])').waitFor(); ok(true, 'no net at the start: «Повторить» asks for the keys again');

    answer = { ok: false }; await p.goto(BASE + '/sira'); await p.locator('text=доступ пока не открыт').waitFor(); ok(await p.locator('.sra').count() === 0, 'the access is closed: the door is closed at once');
    asked = []; await p.reload(); await p.locator('text=доступ пока не открыт').waitFor(); await p.waitForTimeout(500); ok(asked.length === 0, 'and the next time nothing is loaded');
  } catch (e) { ok(false, e.message); await p.screenshot({ path: '/tmp/sira-load-fail.png' }); }
  await br.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
