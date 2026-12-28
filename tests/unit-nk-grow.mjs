// «Рост Никаха» without a base: words, times, letters, the mark of a link. Run: node tests/unit-nk-grow.mjs (esbuild in NODE_PATH or node_modules)
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import vm from 'vm';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
let n = 0; const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } n++; console.log('OK', m); };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const load = async (f) => { const r = await esbuild.build({ entryPoints: [new URL(f, import.meta.url).pathname], bundle: true, format: 'esm', write: false, platform: 'neutral', mainFields: ['module', 'main'], external: ['react'], define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' }, logLevel: 'error' }); return r.outputFiles[0].text; };
const g = await (async () => { const { mkdtempSync, writeFileSync, symlinkSync } = require('fs'); const d = mkdtempSync('/tmp/nkg-'); symlinkSync(new URL('../node_modules', import.meta.url).pathname, d + '/node_modules'); writeFileSync(d + '/a.mjs', await load('../src/nkGrow.ts')); return import(d + '/a.mjs'); })();

for (const [w, tz, iso] of [['2027-01-14T20:00', 'Asia/Almaty', '2027-01-14T15:00:00.000Z'], ['2027-07-01T20:00', 'Europe/Amsterdam', '2027-07-01T18:00:00.000Z'], ['2027-03-28T12:00', 'Europe/Amsterdam', '2027-03-28T10:00:00.000Z'], ['2027-01-01T00:30', 'Europe/Moscow', '2026-12-31T21:30:00.000Z']]) {
  ok(g.fromWall(w, tz) === iso && g.wall(iso, tz) === w, `${w} in ${tz} and back`);
}
ok(g.slugOf('Имам Рустам, Казань!') === 'imam-rustam-kazan' && g.slugOf('Щука') === 'schuka' && g.slugOf('☪') === '', 'the address of a partner from the name');
ok(g.balance(18, 5).startsWith('Сестёр больше') && g.balance(5, 18).startsWith('Братьев больше') && g.balance(10, 11).startsWith('Почти'), 'the balance');
const base = { goal: { set: true, n: 10, got: 4 }, team: { partners: 2, meet: { at: '', tz: '', n: 1 } }, src: [] };
ok(/ещё двух таких/.test(g.ngHint({ ...base, src: [{ k: 'p:a', t: 'Амина', opens: 9, made: 4, f: 3 }, { k: 's1', t: 'x', opens: 90, made: 2, f: 0 }] })), 'hint: a partner is better than the posts');
ok(/Партнёров пока нет/.test(g.ngHint({ ...base, team: { partners: 0, meet: null } })) && /анкет нет/.test(g.ngHint({ ...base, src: [{ k: 'tg', t: '', opens: 90, made: 0, f: 0 }] })) && /До цели 6 анкет/.test(g.ngHint(base)), 'the other hints');
const t0 = Date.parse('2027-01-14T15:00:00Z'), m = { at: '2027-01-14T15:00:00Z', dur: 60, url: 'https://x.y', done_at: null };
const now = (x, t) => g.meetSteps(x, t).find((s) => s[1] === 'now')?.[0];
ok(now({ ...m, url: '' }, t0 - 9e7) === 'Ссылка' && now(m, t0 - 9e7) === 'Зовём' && now(m, t0) === 'Эфир' && now(m, t0 + 4e6) === 'Итог' && !now({ ...m, done_at: 'x' }, t0 + 9e7), 'the steps of a meeting');
ok(g.srcName({ k: '', t: '' }) === 'Не знаем, откуда' && g.srcName({ k: 'net:instagram.com', t: '' }) === 'Instagram' && g.srcName({ k: 'p:a', t: 'Амина, женский круг' }) === 'Партнёр: Амина, женский круг', 'names of the sources');

const S = await import('../api/_nkgrow.js');
const l = S.interestLetter({ tok: 'a'.repeat(32), g: 'f', lang: 'ru', email: 'x@y.z' });
ok(/Брат нажал/.test(l.html) && /mail\?k=a{32}&amp;a=nk/.test(l.html) && !/x@y\.z/.test(l.html) && /Сестра нажала/.test(S.interestLetter({ tok: 'a', g: 'm' }).html), 'the letter about interest: no names, one tap to switch it off');
for (const k of ['day', 'hour', 'moved', 'off']) for (const lang of ['ru', 'en']) { const x = S.meetNote({ k, lang, title: '<b>Тема', at: '2027-01-14T15:00:00Z', tz: 'Asia/Almaty', code: 'abcdef1234', tok: 't' }); ok(x.html.includes('&lt;b&gt;Тема') && !x.html.includes('<b>Тема') && x.url.endsWith('/nikah/m/abcdef1234') && /20:00/.test(x.html), `${k} ${lang}: safe text, the time of the sister`); }
const w = S.weekLines({ goal: { set: true, n: 10, got: 6, who: 'f' }, made: 7, rooms: 3, n: 2, best: { k: 'p:a', t: 'Амина', made: 4 }, block: { t: 'Сваха ждёт ответа', s: '2 дня' } });
ok(w.length === 3 && /6 из 10 новых сестёр/.test(w[0]) && /Амина/.test(w[1]) && /и ещё 1/.test(w[2]) && S.weekLines(null).length === 0, 'three lines on Friday');

// public/hit.js: the mark of a link
const hit = readFileSync(new URL('../public/hit.js', import.meta.url), 'utf8');
const run = (path, search = '', referrer = '', was = '') => {
  const ls = { 'lm.vid': 'v', ...(was ? { 'lm.nk.src': was } : {}) };
  const c = { localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); } }, location: { pathname: path, search, hostname: 'living-muslim.app' }, document: { referrer, currentScript: { getAttribute: () => 'nikah' }, addEventListener() {}, visibilityState: 'hidden' }, screen: { width: 400, height: 800 }, navigator: {}, addEventListener() {}, setInterval() {}, setTimeout() {}, clearTimeout() {}, URL, URLSearchParams, Intl, Date, Math, String, JSON };
  c.window = c; vm.runInNewContext(hit, c); return (ls['lm.nk.src'] ?? '').split('|')[0];
};
for (const [a, x] of [[['/nikah', '?p=Amina'], 'p:amina'], [['/en/nikah/m/abcdef1234'], 'm:abcdef1234'], [['/blog/x', '?src=s12&n=tg'], 's12'], [['/nikah/a/abcdef12'], 'a'], [['/nikah', '', 'https://t.me/x'], 'r:t.me'], [['/nikah', '', 'https://t.me/x', 'p:amina|1'], 'p:amina'], [['/', '', 'https://t.me/x'], ''], [['/quran', '?p=3'], ''], [['/nikah', '?p=<x>'], '']]) ok(run(...a) === x, `${a.join(' ')} → «${x}»`);
console.log(`\n${n} checks passed`);
