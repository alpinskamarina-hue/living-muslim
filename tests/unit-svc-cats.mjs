// The shelves of «Сервисы» (src/svcStore.ts CATS): every service stands on exactly one, the front four belong to their shelf.
// Run: node --experimental-strip-types tests/unit-svc-cats.mjs (reads the source, no build needed)
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/svcStore.ts', import.meta.url), 'utf8');
const tiles = [...readFileSync(new URL('../src/components/Services.tsx', import.meta.url), 'utf8').matchAll(/add\(\{ id: '(\w+)'/g)].map((m) => m[1]);
const names = readFileSync(new URL('../src/components/AdminSvcReviews.tsx', import.meta.url), 'utf8');
const list = (t) => [...t.matchAll(/'(\w+)'/g)].map((m) => m[1]);
const cats = [...src.slice(src.indexOf('export const CATS'), src.indexOf('export const catOf')).matchAll(/id: '(\w+)'.*?ids: \[(.*?)\], top: \[(.*?)\]/g)].map((m) => ({ id: m[1], ids: list(m[2]), top: list(m[3]) }));
const picks = [...src.slice(src.indexOf('export const PICKS')).matchAll(/\{ id: '(\w+)', title/g)].map((m) => m[1]);
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗', m); };
ok(cats.length === 5 && tiles.length >= 29, `${cats.length} shelves, ${tiles.length} services`);
for (const t of tiles) { const n = cats.filter((c) => c.ids.includes(t)).length; if (n !== 1) ok(false, `«${t}» stands on ${n} shelves (src/svcStore.ts CATS)`); if (!new RegExp(`\\b${t}: '`).test(names)) ok(false, `«${t}» has no name in Штаб → «Отзывы» (AdminSvcReviews.tsx NAME)`); }
ok(cats.flatMap((c) => c.ids).every((x) => tiles.includes(x)), 'no unknown service on a shelf');
ok(cats.every((c) => c.top.length <= 4 && c.top.every((x) => c.ids.includes(x))), 'the front four are from the same shelf');
ok(picks.length >= 8 && picks.every((x) => tiles.includes(x)), 'the choice of the week exists');
// how many people use it (supabase/svc-people.sql, src/svcPeople.ts)
const sql = readFileSync(new URL('../supabase/svc-people.sql', import.meta.url), 'utf8'), pp = readFileSync(new URL('../src/svcPeople.ts', import.meta.url), 'utf8');
const arr = (n) => list(sql.slice(sql.indexOf(`function public.${n}()`)).match(/array\[([\s\S]*?)\]/)[1]), CLOSED = ['sira', 'games'];
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
ok(same(arr('_lm_svc_ids'), tiles.filter((t) => !CLOSED.includes(t))), 'the server counts every open service');
ok(same([...arr('_lm_svc_private'), ...CLOSED], list(pp.match(/const PRIVATE = \[(.*?)\]/)[1])), 'the private ones are the same on both sides');
ok(list(pp.match(/const TEAM: string\[\] = \[(.*?)\]/)[1]).every((x) => tiles.includes(x)), 'the choice of the team exists');
if (bad) process.exit(1); console.log('ALL OK');
