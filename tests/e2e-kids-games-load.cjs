// How «Город света» loads (28.12.2026, src/kidsGames.ts): the first screen needs only two parts, the rest comes while the child plays,
// the second time nothing is downloaded, a lost connection is waited out. No database: the server's answer is made up, the keys are real.
// Run: npm run build; LM_GAMES_KEYS=<folder with games-key.txt and games-key-free.txt> node tests/e2e-kids-games-load.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const LIST = require('../src/gamesList.json').city; const PORT = 5262, BASE = `http://localhost:${PORT}`;
const key = fs.readFileSync(process.env.LM_GAMES_KEYS + '/games-key.txt', 'utf8').trim();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
// The parts of the daily task and of the money jar are asked for only when the whole city is lit.
const LATER = ['archp', 'archw', 'bank', 'square', 'quarter', 'bakery', 'library', 'observ', 'pier', 'ramadan', 'street', 'streetE', 'streetD', 'ep1', 'ep2', 'ep3'], CITY = Object.keys(LIST).filter((k) => !LATER.includes(k) && !k.startsWith('en_')); // en_*: the English recordings, only in the English app
const DONE = { p: ['base', 'walls', 'portal', 'drum', 'dome', 'm1', 'm2'], z: 1, done: 1, c: 1, cs: 1 };
(async () => {
  const srv = L.server(PORT);
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'ru-RU', serviceWorkers: 'block' });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('    page:', e.message.slice(0, 200)));
  let asked = [], cut = false; const Mbit = +(process.env.MBIT || 0); let free = Date.now();
  await c.route('**/games-data/*.bin', async (r) => {
    const f = r.request().url().split('/').pop(); asked.push(Object.keys(LIST).find((k) => LIST[k].file === f) || f);
    if (cut) return r.abort();
    if (Mbit) { const body = fs.readFileSync(`${__dirname}/../public/games-data/${f}`); free = Math.max(free, Date.now()) + body.length * 8 / Mbit / 1000; await new Promise((x) => setTimeout(x, free - Date.now())); return r.fulfill({ body }).catch(() => {}); }
    return r.continue().catch(() => {});
  });
  await c.route('**/rpc/lm_games_all', (r) => r.fulfill({ json: { ok: true, paid: true, keys: { city: key } } }));
  await p.addInitScript(() => {
    if (window.top !== window || localStorage.getItem('lm.onb')) return;
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: '00000000-0000-4000-a000-000000000002', token: 't2', name: 'Рустам', circles: [] }));
    localStorage.setItem('qadam.v1', JSON.stringify({ v: 1, joinedAt: '2026-11-01', habits: [], logs: {}, prayers: {}, settings: { name: 'Рустам', me: 'm', city: 'Амстердам', lat: 52.37, lon: 4.9, onboarded: true } }));
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.onb', 'done');
  });
  const page = async () => { await p.goto(BASE + '/app/?go=games'); await p.addStyleTag({ content: '.ai-nudge{display:none!important}' }); await p.locator('.kgm-play:not([disabled])').waitFor({ timeout: 25000 }); };
  const play = async () => { const t = Date.now(); await p.locator('.kgm-play').click(); const e = await p.locator('.kgm-full iframe').elementHandle({ timeout: 90000 }); const f = await e.contentFrame(); await f.waitForFunction(() => window.__ready === 1, null, { timeout: 90000 }); return [f, Date.now() - t]; };
  const all = (f) => f.waitForFunction((n) => window.G && G.parts().filter(Boolean).length >= n, CITY.length - 1, { timeout: 90000 });
  try {
    await page(); const [f, ms] = await play(); console.log(`    first time: ${ms} ms from the tap${Mbit ? ` at ${Mbit} Mbit/s` : ''}`);
    ok(asked.slice(0, 2).sort().join() === 'm1,page', 'before the first screen only the page and the mosque are downloaded');
    if (Mbit) { const t = Date.now(); await f.locator('#go').click(); await f.waitForFunction(() => G.st === 'busy' || G.st === 'build', null, { timeout: 90000 }); console.log(`    from «Начать строить» to the building: ${Date.now() - t} ms`); }
    await all(f); ok(asked.slice().sort().join() === CITY.slice().sort().join(), 'the rest came by itself, each part once');
    asked = []; await page(); const [f2, ms2] = await play(); await all(f2); console.log(`    second time: ${ms2} ms from the tap`);
    ok(asked.length === 0, `the second time nothing is downloaded (${asked})`);
    // An old part on the device, and a connection lost between the first screen and the city.
    await p.evaluate(async (s) => { localStorage.setItem('lm_city_1', s); const c = await caches.open('lm-games'); for (const r of await c.keys()) if (!/-(page|m1)-/.test(r.url)) await c.delete(r); await c.put('/games-data/city-m1-old.bin', new Response('x')); }, JSON.stringify(DONE));
    asked = []; await page(); cut = true; const [f3] = await play(); await f3.locator('#go').click(); await f3.locator('#lx').waitFor({ timeout: 15000 });
    ok(/Нет интернета/.test(await f3.locator('#load p').innerText()), 'without the internet the game says so and lets the child out'); if (process.env.LM_SHOTS) await p.screenshot({ path: process.env.LM_SHOTS + 'load-offline.png' });
    cut = false; await f3.waitForFunction(() => G.city.mode === 'map', null, { timeout: 40000 }); ok(asked.includes('map'), 'the connection is back: the city opens by itself');
    ok(!(await p.evaluate(async () => (await (await caches.open('lm-games')).keys()).some((r) => /old/.test(r.url)))), 'a part of an old version has left the device');
    if (process.env.LM_SHOTS) { await p.waitForTimeout(2500); await p.screenshot({ path: process.env.LM_SHOTS + 'load-map.png' }); }
    // The English app: the same parts, every word on the screen and in the voice is English (src/gameEn.js), the progress is the same.
    await p.evaluate(() => { const st = JSON.parse(localStorage.getItem('qadam.v1')); st.settings.lang = 'en'; localStorage.setItem('qadam.v1', JSON.stringify(st)); });
    asked = []; await page(); const [f4] = await play(); await f4.locator('#go').click(); await f4.waitForFunction(() => G.city.mode === 'map', null, { timeout: 40000 }); await f4.locator('#pgo').waitFor(); await p.waitForTimeout(1500);
    const seen = await f4.evaluate(() => ({ t: document.body.innerText, m: [...(LM_TR.missing || [])], l: document.documentElement.lang, vo: Object.keys(parent.lmGameVo).length }));
    ok(/Bridge/.test(seen.t) && !/[А-Яа-яЁё]/.test(seen.t) && !seen.m.length && seen.l === 'en' && seen.vo > 50, `in the English app the game is in English, ${seen.vo} English recordings have come (${seen.m.join('; ')})`);
    ok(!asked.some((x) => ['page', 'm1', 'map'].includes(x)) && asked.includes('en_map'), 'the same downloaded parts serve both languages'); if (process.env.LM_SHOTS) await p.screenshot({ path: process.env.LM_SHOTS + 'load-en.png' });
  } catch (e) { ok(false, e.message.slice(0, 400)); if (process.env.LM_SHOTS) await p.screenshot({ path: process.env.LM_SHOTS + 'load-fail.png' }); }
  await br.close(); srv.close?.(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
