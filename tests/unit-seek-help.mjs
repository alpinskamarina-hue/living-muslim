// The assistant and «Что я сейчас ищу» (src/seekHelp.ts): which service, when it speaks, when it is silent. node tests/unit-seek-help.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, localStorage };
const stub = { name: 's', setup(b) {
  b.onResolve({ filter: /^\.\/(steps|usage|i18n)$/ }, (a) => ({ path: a.path, namespace: 's' }));
  b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export const sectionActs=()=>null; export const track=(...a)=>{(globalThis.T??=[]).push(a.join(":"))}; export const _t=(x)=>x;' }));
} };
const js = (await build({ entryPoints: [new URL('../src/seekHelp.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', plugins: [stub] })).outputFiles[0].text;
const H = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const DAY = 864e5, at = (n) => new Date(Date.now() + n * DAY).toISOString(), d = (n) => at(n).slice(0, 10);
const w = (kind, o = {}) => ({ kind, mode: '', title: '', note: '', vis: 'circles', updated: at(-4), until: d(56), side: 'seek', ...o });
const on = {}, due = (list, set = on, u = 'A') => { H.keepWishes(u, list); return H.seekDue(u, set); };

assert.equal(H.svcFor('job', 'seek'), 'jobs'); assert.equal(H.svcFor('job', 'hire'), 'seekers'); assert.equal(H.svcFor('study', 'arabic'), 'arabic');
assert.equal(H.svcFor('nikah'), null); assert.equal(H.svcFor('job', 'seek', 'help'), null);
for (const [k, x] of Object.entries(H.EXPLAIN)) { assert.equal(x.how.length, 3, k); for (const f of ['what', 'good', 'line', 'btn', 'name']) assert.ok(x[f], `${k}.${f}`); }

assert.equal(due([w('job', { mode: 'seek' })])?.svc, 'jobs');
assert.equal(due([w('job', { mode: 'seek', updated: at(-2) })]), null, 'not before three days');
assert.equal(due([w('nikah')]), null, 'никах is never brought up');
assert.equal(due([w('nikah', { until: d(1) })]), null, 'not at its end either');
assert.equal(due([w('job', { side: 'help' })]), null, '«Могу помочь» is not a search');
assert.equal(due([w('job', { mode: 'seek' })], { aiSeek: false }), null, 'switched off');
assert.deepEqual(H.wishesOf('A', { aiSeek: false }), []); assert.equal(H.wishesOf('A', on).length, 1);
assert.equal(H.seekDue('B', on), null, 'another person on this phone sees nothing of it');

// Once: after it was shown it does not come back; a wish taken away and put again is new.
let n = due([w('job', { mode: 'seek' })]); H.seekShown('A', n);
assert.equal(due([w('job', { mode: 'seek' })]), null); due([]); assert.ok(due([w('job', { mode: 'seek' })]));
assert.deepEqual(globalThis.T, ['seek:offer_jobs']);
H.seekNever('A', 'job'); assert.equal(due([w('job', { mode: 'seek' })]), null, '«Мне это не нужно»');
// The service was opened: nothing to explain.
store.set('lm.secs', JSON.stringify({ umrah: Date.now() })); assert.equal(due([w('umrah')]), null);
// The end of the term, asked once for one date; a long-gone wish is left alone.
n = due([w('umrah', { until: d(2), updated: at(-58) })]); assert.equal(n.how, 'end'); assert.equal(n.over, false); H.seekShown('A', n);
assert.equal(due([w('umrah', { until: d(2), updated: at(-58) })]), null);
assert.equal(due([w('home', { until: d(-3), updated: at(-63) })]).over, true);
assert.equal(due([w('home', { until: d(-30), updated: at(-90) })]), null);
console.log('ALL OK');
