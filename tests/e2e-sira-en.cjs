// «Сира» in English: an episode with `voiceEn` plays the English recording with its own times, another one the Russian voice under English
// subtitles; the Russian page plays what it played. Run after npm run build: LM_DIST=$PWD/dist node tests/e2e-sira-en.cjs [episode …]
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/sira/'; fs.mkdirSync(OUT, { recursive: true });
const LIST = require('../src/siraList.json'), PORT = 5290 + Number(process.argv[2] || 0), BASE = `http://localhost:${PORT}`, RU = /[а-яё]/i;
const EPS = process.argv.slice(2).map(Number);
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sec = (m) => { const [a, b] = m.split(':').map(Number); return a * 60 + b; };
(async () => {
  const srv = L.server(PORT); srv.prependListener('request', (r) => { const m = /^(\/en)?\/sira(\?|$)/.exec(r.url); if (m) r.url = `${m[1] ?? ''}/sira.html`; });
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const play = async (lang, n) => {
    const en = lang === 'en', c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: en ? 'en-GB' : 'ru-RU', serviceWorkers: 'block' }), got = [];
    await c.route((u) => !['localhost', ''].includes(u.hostname), (r) => r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => ok(false, `page: ${e.message.slice(0, 200)}`)); p.on('request', (r) => got.push(r.url().split('/').pop()));
    await p.goto(BASE + (en ? '/en/sira' : '/sira')); await p.locator('.sra-map[data-st=ok]').waitFor();
    await p.locator('.sra-nav button').nth(1).click(); await p.locator('.sra-part li button', { hasText: new RegExp(`^${n}\\. `) }).click(); await p.locator('.sra-sheet .sra-b').click();
    const f = p.frameLocator('.sira-play iframe'); await f.locator('#go', { hasText: en ? /^Listen$/ : /^Слушать$/ }).waitFor(); await f.locator('#ld').waitFor({ state: 'detached' });
    const fr = p.frames().find((x) => x.url().startsWith('blob:')), want = (en && LIST[n].voiceEn) || LIST[n].voice, other = want === LIST[n].voice ? LIST[n].voiceEn : LIST[n].voice;
    const start = await fr.evaluate(() => document.body.innerText); if (en) ok(!RU.test(start) && /voice is in Russian/.test(start) === !LIST[n].voiceEn, `${lang} ${n}: the first screen says the truth about the voice`);
    ok(got.includes(want) && !got.includes(other), `${lang} ${n}: the right recording is loaded`);
    await p.screenshot({ path: `${OUT}${lang}${n}-start.png` }); await f.locator('#go').click(); await p.waitForTimeout(1500);
    const tl = en && LIST[n].voiceEn ? require(`../src/siraEn/${n}.json`).tl : null, D = await fr.evaluate(() => document.querySelector('audio')?.duration ?? null);
    if (D != null) ok(Math.abs(D - sec((tl && LIST[n].minEn) || '0:0')) < 1.5 || !tl, `${lang} ${n}: the recording is ${D.toFixed(1)} s`);
    for (const i of tl ? [.12, .5, .9].map((q) => Math.floor(tl.SUB.length * q)) : []) {
      const [a, b, t] = tl.SUB[i]; await fr.evaluate((v) => { const s = document.querySelector('#sl'); s.value = String(v * Number(s.max)); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, (a + .2) / tl.DUR);
      await p.waitForTimeout(900); const s = await fr.evaluate(() => document.body.innerText); ok(s.includes(t) && !RU.test(s), `${lang} ${n}: at ${a.toFixed(0)}–${b.toFixed(0)} s «${t.slice(0, 50)}»`); await p.screenshot({ path: `${OUT}${lang}${n}-${i}.png` });
    }
    await c.close();
  };
  try { for (const n of EPS.length ? EPS : [1, 4]) await play('en', n); if (!EPS.length || EPS.includes(1)) await play('ru', 1); } catch (e) { ok(false, e.message.slice(0, 600)); }
  await br.close(); srv.close(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
