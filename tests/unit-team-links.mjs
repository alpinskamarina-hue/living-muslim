// Шаг 6 «Счётчик пользы связей»: linkOut / linkUse / linksToPause (api/_link_use.js = src/linkUse.ts), the pause in
// linkCheck, Башир 3 в день. node tests/unit-team-links.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const api = await import('../api/_link_use.js');
const tsSrc = transformSync(readFileSync(new URL('../src/linkUse.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm' }).code;
const ts = await import(`data:text/javascript;base64,${Buffer.from(tsSrc).toString('base64')}`);

let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const DAY = 86400000;
const now = Date.parse('2026-12-20T12:00:00Z');
const ago = (d) => new Date(now - d * DAY).toISOString();

const T = [
  { id: 'a', link: 'khabar_katiba:x', st: 'done', ans: 'Да, текст готов', proof: { st: 'ok', note: 'ответ есть' }, at: ago(1) },
  { id: 'b', link: 'khabar_katiba:y', st: 'done', made: { kind: 'draft', id: 7, at: ago(1) }, at: ago(1) },
  { id: 'c', link: 'khabar_safir:z', st: 'done', item: 41, done: ago(1), at: ago(1) },
  { id: 'd', link: 'khabar_safir:w', st: 'done', item: 39, done: ago(5), at: ago(5) },
  { id: 'e', link: 'khabar_safir:v', st: 'done', item: 38, proof: { st: 'ok', note: 'пост №38 вышел' }, at: ago(2) },
  { id: 'f', link: 'bashir_rashid:q', st: 'took', at: ago(1) },
  { id: 'g', link: 'amin_hakim:m', st: 'done', pr: { st: 'live' }, at: ago(3) },
  { id: 'h', st: 'done', at: ago(1) },
  { id: 'i', link: 'kutubi_katiba:old', st: 'done', at: ago(20) },
];

await ok('linkOut: text answer = none, draft / post out / PR live = out, post in plan = wait, open', () => {
  const o = Object.fromEntries(T.map((x) => [x.id, api.linkOut(x, now)]));
  assert.deepEqual(o, { a: 'none', b: 'out', c: 'wait', d: 'none', e: 'out', f: 'open', g: 'out', h: 'none', i: 'none' });
});
await ok('linkUse over 14 days by link', () => {
  const u = api.linkUse(T, 14, now);
  assert.deepEqual(u.khabar_katiba, { n: 2, out: 1, wait: 0, open: 0 });
  assert.deepEqual(u.khabar_safir, { n: 3, out: 1, wait: 1, open: 0 });
  assert.deepEqual(u.bashir_rashid, { n: 1, out: 0, wait: 0, open: 1 });
  assert.ok(!u.kutubi_katiba, 'older than 14 days');
});
await ok('src/linkUse.ts gives the same', () => {
  for (const x of T) assert.equal(ts.linkOut(x, now), api.linkOut(x, now), x.id);
  assert.deepEqual(ts.linkUse(T, 14, now), api.linkUse(T, 14, now));
  assert.equal(ts.IDLE_N, api.IDLE_N);
  assert.deepEqual([...ts.LINK_KEEP], [...api.LINK_KEEP]);
});
const five = (k, extra = {}) => Array.from({ length: 5 }, (_, i) => ({ id: `${k}${i}`, link: `${k}:${i}`, st: 'done', ans: 'текст', at: ago(i + 1), ...extra }));
await ok('5 in a row with nothing out → pause; one out among them → no', () => {
  assert.deepEqual(api.linksToPause(five('khabar_katiba'), {}, now), ['khabar_katiba']);
  const mixed = five('khabar_katiba'); mixed[2] = { ...mixed[2], made: { kind: 'draft', id: 1 } };
  assert.deepEqual(api.linksToPause(mixed, {}, now), []);
  assert.deepEqual(api.linksToPause(five('khabar_katiba').slice(0, 4), {}, now), [], 'only 4');
});
await ok('never the watch links to Хаким, never twice, not in the extra week', () => {
  assert.deepEqual(api.linksToPause(five('amin_hakim'), {}, now), []);
  assert.deepEqual(api.linksToPause(five('khabar_katiba'), { khabar_katiba: { at: ago(1) } }, now), []);
  assert.deepEqual(api.linksToPause(five('khabar_katiba'), { khabar_katiba: { keep: new Date(now + DAY).toISOString() } }, now), []);
  // the week passed: only tasks after the «ещё неделю» (pressed 8 days ago) count — 5 empty ones after it → pause again
  const keep = { khabar_katiba: { keep: new Date(now - DAY).toISOString() } };
  assert.deepEqual(api.linksToPause(five('khabar_katiba'), keep, now), ['khabar_katiba']);
  assert.deepEqual(api.linksToPause(five('khabar_katiba').map((x) => ({ ...x, at: new Date(Date.parse(x.at) - 8 * DAY).toISOString() })), keep, now), [], 'the old 5 do not');
});
await ok('linkIdle: paused only without keep', () => {
  assert.equal(api.linkIdle({ k: { at: 'x' } }, 'k'), true);
  assert.equal(api.linkIdle({ k: { keep: 'x' } }, 'k'), false);
  assert.equal(ts.linkIdle({ k: { at: 'x' } }, 'k'), true);
});

// linkCheck: a paused link gives no task
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1];
  const b = JSON.parse(o.body);
  const j = (v) => new Response(JSON.stringify(v), { status: 200 });
  if (fn === 'lm_team_owner_call' && b.p_fn === 'lm_admin_hakim_set') return j({ links: {}, links_idle: { khabar_katiba: { at: 'x' } } });
  if (fn === 'lm_rashid_recent') return j({ tasks: { list: [] } });
  return j(null);
};
const { linkCheck, linksReset } = await import('../api/_link_task.js');
await ok('linkCheck: the paused link gives nothing, the other does', async () => {
  linksReset();
  assert.equal(await linkCheck('s', 'khabar_katiba', { t: 'новость' }), null);
  const c = await linkCheck('s', 'khabar_safir', { t: 'новость' });
  assert.equal(c?.to, 'safir');
});
globalThis.fetch = realFetch;

await ok('Башир: 3 в день, лучшие сверху (rank, не reddit score)', async () => {
  const b = await import('../api/_bashir.js');
  assert.equal(b.DAY_CAP, 3);
  const s = readFileSync(new URL('../api/_bashir.js', import.meta.url), 'utf8');
  assert.match(s, /rank: Math\.max\(1, Math\.min\(100/);
  const bs = readFileSync(new URL('../src/bashir.ts', import.meta.url), 'utf8');
  assert.match(bs, /BS_TOP = 3/);
});
await ok('Катиба: ПОСТ → черновик (supabase/team-links.sql lm_katiba_add_srv, src link)', () => {
  const r = readFileSync(new URL('../api/_task_run.js', import.meta.url), 'utf8');
  assert.match(r, /lm_katiba_add_srv/);
  const q = readFileSync(new URL('../supabase/team-links.sql', import.meta.url), 'utf8');
  assert.match(q, /'link'\)\s*\n\s*returning/);
});
console.log(`${n} ok`);
