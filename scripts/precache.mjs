// After `vite build`: writes dist/app/precache.json, the list of files the app's first screen needs
// (the entry, the main app code, their styles). public/sw.js downloads them in the background when a new
// release appears, so the next open of the home-screen app is instant and does not wait for the network.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash as sha } from 'node:crypto';

const MF = 'dist/.vite/manifest.json';
if (!existsSync(MF)) { console.log('precache: no manifest (single build), skipped'); process.exit(0); }
const m = JSON.parse(readFileSync(MF, 'utf8'));

// Static import closure of an entry (its own file, the chunks it imports at load, and their styles).
function closure(key, out) {
  const e = m[key];
  if (!e || out.has(e.file)) return;
  out.add(e.file);
  for (const c of e.css ?? []) out.add(c);
  for (const i of e.imports ?? []) closure(i, out);
}
const files = new Set();
closure('index.html', files);           // src/main.tsx
// The app itself (main.tsx imports it dynamically): the chunk named boot among the entry's dynamic imports.
const bootKey = (m['index.html']?.dynamicImports ?? []).find((k) => /\/boot-[^/]+\.js$/.test(m[k]?.file || ''));
if (!bootKey) throw new Error('precache: boot chunk not found in the manifest');
closure(bootKey, files);
// English dictionary: only English phones need it; sw.js takes it when the phone speaks English.
const en = new Set();
closure('src/en.ts', en);
for (const f of files) en.delete(f);

const list = [...files].map((f) => '/' + f);
const enList = [...en].map((f) => '/' + f);
const v = sha('sha1').update(list.concat(enList).join('\n')).digest('hex').slice(0, 10);
writeFileSync('dist/app/precache.json', JSON.stringify({ v, files: list, en: enList }));
console.log(`precache: ${list.length} files + ${enList.length} en (v ${v})`);
