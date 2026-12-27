// The name in a short piece of speech (api/_meet.js) and how the phone finds such pieces (src/ears.ts).
// Run: node tests/unit-ears.mjs
import { build } from 'esbuild';
import { heard, named } from '../api/_meet.js';
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } console.log('✓', m); };
for (const t of ['Хадиджа!', 'Слушай, хадижа, открой Коран', 'Хатиджа.', 'Khadija', 'Hadija?', 'Адиджа, ты меня слышишь?', 'Кадиджа, открой Коран.']) ok(named(t, 'owner') && !named(t, 'member'), `«${t}» calls Хадиджа`);
for (const t of ['Марьям!', 'Мариам, привет', 'Марям.', 'Мария.', 'Maryam']) ok(named(t, 'member') && !named(t, 'owner'), `«${t}» calls Марьям`);
for (const t of ['', 'Ходит же он каждый день.', 'Ходили мы в магазин', 'Она надела новую одежду', 'Подожди, один же', 'Сходи же туда', 'Мария пришла домой', 'Марка машины', 'Салам алейкум']) ok(!named(t, 'owner') && !named(t, 'member'), `«${t}» calls nobody`);
for (const t of ['Эй, ходи же!', 'Ходить же.', 'Ходи, Джа.']) ok(heard(t, 'Хадиджа!', 'owner') && !heard(t, 'Ходи же', 'owner'), `«${t}» is the name only when the second ear hears it too`);
for (const t of ['', 'Сходи же ты в магазин', 'Сегодня хорошая погода']) ok(!heard(t, 'Хадиджа, ты здесь?', 'owner'), `«${t}»: the second ear alone is not believed`);
ok(!named('Хадиджа', ''), 'nobody else has a name to call');

const r = await build({ entryPoints: ['src/ears.ts'], bundle: true, write: false, format: 'esm', external: ['./live', './meet'], plugins: [{ name: 'no', setup(b) { b.onResolve({ filter: /^\.\/(live|meet)$/ }, () => ({ path: 'x', namespace: 'no' })); b.onLoad({ filter: /.*/, namespace: 'no' }, () => ({ contents: 'export const tapMic=0,wakeSound=0,sayName=0,meetWho=0;' })); b.onResolve({ filter: /errlog$/ }, () => ({ path: 'e', namespace: 'er' })); b.onLoad({ filter: /.*/, namespace: 'er' }, () => ({ contents: 'export const logError=0;' })); } }] });
const { pieces, wav64 } = await import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`);
const hear = (list) => { const out = [], f = pieces((a, b) => out.push([a, b])); list.forEach(([v, n]) => { for (let i = 0; i < n; i++) f(v * (0.9 + (i % 3) * 0.1)); }); return out; };
let p = hear([[0.002, 40], [0.08, 14], [0.002, 40]]);
ok(p.length === 1 && p[0][0] <= 38 && p[0][0] >= 30 && p[0][1] >= 54 && p[0][1] <= 64, 'one word: one piece with a little before and after it');
ok(!hear([[0.002, 400]]).length && !hear([[0.002, 40], [0.3, 2], [0.002, 40]]).length, 'silence and a knock are not speech');
p = hear([[0.002, 40], [0.08, 200], [0.002, 40]]);
ok(p.length >= 3 && p.every(([a, b]) => b - a <= 60) && p.slice(1).every((x, i) => x[0] < p[i][1]), 'a long speech: pieces of three seconds that overlap');
ok(hear([[0.02, 2400], [0.02, 200]]).filter((x) => x[0] > 2400).length === 0, 'an even noise becomes the silence of this room');
ok(hear([[0.02, 2400], [0.2, 14], [0.02, 40]]).some((x) => x[0] > 2385), 'and a voice over it is heard');
const w = Buffer.from(wav64([new Int16Array(1200).buffer, new Int16Array(1200).buffer], 24000), 'base64');
ok(w.toString('latin1', 0, 4) === 'RIFF' && w.length === 44 + 4800 && w.readUInt32LE(24) === 24000, 'a piece goes as WAV');
