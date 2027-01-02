// The common counters of habits (src/habitHits.ts): what is told, what never is, and that every ready habit of the app has its kind.
// Run: node tests/unit-habit-hits.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'hh-')), out = join(dir, 'm.mjs');
let fails = 0; const ok = (c, m, x) => { console.log(c ? '  ✓' : '  ✗', m, c || x === undefined ? '' : JSON.stringify(x)); if (!c) fails++; };
const load = async (path, tag) => {
  const f = join(dir, `${tag}.mjs`);
  await build({ stdin: { contents: "export * from './src/habitHits'; export { _t, setEN } from './src/i18n'; export { EN } from './src/en';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: f, logLevel: 'error', define: { 'import.meta.env': '{}' }, banner: { js: `import{createRequire}from'node:module';const require=createRequire(import.meta.url);globalThis.location={pathname:'${path}',search:'',host:'x',hostname:'living-muslim.app'};` } });
  const m = await import(f); m.setEN(m.EN); return m;
};
Object.defineProperty(globalThis, 'navigator', { value: { language: 'ru', userAgent: 'Mozilla', onLine: true }, configurable: true });
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const ready = new Set(files('src').filter((f) => !f.endsWith('habitHits.ts')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:action: |const name = (?:cl === 'ar' \? )?)_tj?\("([^"]+)"/g)].map((x) => x[1])));
try {
  for (const [path, tag] of [['/app/', 'ru'], ['/en/app/', 'en']]) {
    const M = await load(path, tag), miss = [...ready].filter((a) => M.habitKind(M._t(a, 15)) === 'own');
    ok(ready.size > 50 && !miss.length, `${tag}: every ready habit has its kind (${ready.size})`, miss);
    ok(M.habitKind('Позвонить Ахмаду насчёт долга') === 'own' && M.habitKind('Читать Коран с Юсуфом') === 'own', `${tag}: what a person wrote is «own»`);
  }
  const { habitHits, tellHabits, habitKind, HW_WEEKS } = await import(join(dir, 'ru.mjs'));
  const day = (n) => new Date(Date.UTC(2027, 0, 10 + n)).toISOString().slice(0, 10);
  const H = (x = {}) => ({ id: 'a', action: 'Азкары', min: '', anchor: 'isha', sphere: 'faith', status: 'active', createdAt: day(0), ...x });
  const S = (habits, log = {}, hw) => ({ habits, log, hw, settings: {}, trips: [] });
  const marks = (from, to, id = 'a') => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [day(from + i), { [id]: 'done' }]));
  let r = habitHits(S([H()]), day(0)); ok(r.hits.length === 1 && r.hits[0].k === 'azkar' && r.hits[0].w === 0 && r.hits[0].m === '2027-01', 'it began', r);
  ok(!habitHits(S([H()], {}, r.seen), day(3)).hits.length, 'told once');
  let w = habitHits(S([H()], marks(0, 15), r.seen), day(15)); ok(w.hits.map((x) => x.w).join() === '1,2', 'kept two weeks: both are told', w);
  ok(!habitHits(S([H()], marks(0, 15), w.seen), day(20)).hits.length, 'nothing new before the next step');
  ok(!habitHits(S([H()], marks(0, 2), r.seen), day(15)).hits.length, 'dropped: not told as kept');
  ok(habitHits(S([H()], marks(0, 2), r.seen), day(15)).seen[`a:${day(0)}`] === 0, 'and what was told is remembered');
  const none = [H({ createdAt: '2026-12-20' }), H({ ramadan: 1448 }), H({ status: 'archived' }), H({ status: 'queued' })];
  ok(none.every((h) => !habitHits(S([h]), day(1)).hits.length), 'old, of Ramadan, put away, waiting: not counted');
  ok(!Object.keys(habitHits(S([], {}, r.seen), day(1)).seen).length, 'a deleted habit is forgotten');
  const own = habitHits(S([H({ action: 'Секретное дело' })]), day(0)); ok(!JSON.stringify(own.hits).includes('Секрет') && own.hits[0].k === 'own' && Object.keys(own.hits[0]).join() === 'k,m,w', 'no words, no id leave the phone', own.hits);
  const sql = readFileSync('supabase/habit-watch.sql', 'utf8');
  ok(HW_WEEKS.every((x) => sql.includes(`'${x}'`)) && [...new Set([...ready].map((a) => habitKind(a)))].every((k) => sql.includes(`'${k}'`)), 'the server knows the same kinds and weeks');
  // the sending: remembered only when the server took it
  let sent = [], ans = new Response('true'), told = 0; globalThis.fetch = async (u, o) => { sent.push([u, JSON.parse(o.body)]); return ans; };
  location.hostname = 'x-habibi9.vercel.app'; await tellHabits(S([H()]), day(0), () => told++); ok(!sent.length, 'a test link tells nothing');
  location.hostname = 'living-muslim.app'; await tellHabits(S([H()]), day(0), () => told++); ok(sent.length === 1 && /lm_hw_hit$/.test(sent[0][0]) && told === 1, 'told and remembered', sent);
  ans = new Response('{}', { status: 404 }); await tellHabits(S([H()]), day(0), () => told++); await tellHabits(S([H()]), day(0), () => told++); ok(sent.length === 2 && told === 1, 'no function in the database yet: not remembered, not asked again until the next opening');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(fails ? `${fails} FAILED` : 'ok'); process.exit(fails ? 1 : 0);
