// A syntax error in api/ does not break `vite build`: the site goes out and the function dies on its first request
// (25.12.2026: an apostrophe in api/_tools.js switched off every assistant for 9 hours). So the build stops here.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const files = ['api', 'src'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.m?js$/.test(f)).map((f) => `${d}/${f}`));
let bad = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error(`check-api: ${f}\n${r.stderr}`); }
}
if (bad) process.exit(1);
console.log(`check-api: ${files.length} files ok`);
