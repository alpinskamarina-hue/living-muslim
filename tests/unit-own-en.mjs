// What was saved in Russian stands in English in the English app, and the saved copy keeps its own words (src/i18n.ts own, ownState).
// Run: node tests/unit-own-en.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'own-')), out = join(dir, 'm.mjs');
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
try {
  await build({ stdin: { contents: "export * from './src/i18n'; export { EN } from './src/en'; import './src/places';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', external: [], banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);globalThis.location={pathname:'/en/',search:'',host:'x'};" } });
  const { own, ownState, ownStateBack, setEN, EN } = await import(out);
  setEN(EN);
  ok(own('Арабский 10 минут') === 'Arabic 10 minutes', 'a habit from a template');
  ok(own('«Юность и торговля», серия 5') === '“Youth and trade”, episode 5', 'a phrase with values inside: ' + own('«Юность и торговля», серия 5'));
  ok(own('Участник') === 'Member' && own('Казань') === 'Kazan', 'the name given by the app, a city');
  ok(own('Позвонить маме вечером') === 'Позвонить маме вечером' && own('Call mum') === 'Call mum' && own(undefined) === undefined, 'the words of the person stay');
  const s = { version: 1, habits: [{ id: 'a', action: 'Арабский 10 минут', min: '1 фраза вслух' }, { id: 'b', action: 'Моя привычка', min: '' }], log: {}, settings: { place: 'Казань', name: 'Марат' } };
  const was = JSON.stringify(s), v = ownState(s);
  ok(v.habits[0].action === 'Arabic 10 minutes' && v.habits[0].min === '1 phrase aloud' && v.habits[1] === s.habits[1] && v.settings.place === 'Kazan' && v.settings.name === 'Марат' && JSON.stringify(s) === was, 'the state on the screen: ' + v.habits[0].min);
  ok(ownState(s).habits === v.habits, 'the same objects each time: nothing is drawn twice');
  const b = ownStateBack({ ...v, habits: [...v.habits, { id: 'c', action: 'Mine', min: '' }] });
  ok(b.habits[0].action === 'Арабский 10 минут' && b.settings.place === 'Казань' && b.habits.length === 3 && b.habits[2].action === 'Mine', 'saved back in its own words');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(fails ? `${fails} FAILED` : 'ok'); process.exit(fails ? 1 : 0);
