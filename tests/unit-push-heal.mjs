// A dead push subscription is made anew (src/push.ts healSub), supabase/push-heal.sql. node tests/unit-push-heal.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /^\.\/(assistant|cloud|adhan|chat|emailAsk)$/ }, (a) => ({ path: a.path, namespace: 's' }));
  b.onLoad({ filter: /.*/, namespace: 's' }, (a) => ({ contents: { './assistant': 'export const aiName=()=>"x"', './cloud': 'export const isCloud=true', './adhan': 'export const adhanServer=()=>null', './chat': 'export const linkPush=async()=>{globalThis.W.links++}', './emailAsk': '' }[a.path], loader: 'js' }));
} };
const code = (await build({ entryPoints: [new URL('../src/push.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', plugins: [stub] })).outputFiles[0].text;

let seq = 0, n = 0;
async function world({ perm = 'granted', sub = false, saved = false, sql = true, linked = false }) {
  const W = { db: new Set(), hakim: new Set(), links: 0, made: 0, asked: 0 };
  const mk = () => { const endpoint = `https://push/${++seq}`; const s = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => { if (W.cur === s) W.cur = null; return true; } }; return s; };
  W.cur = sub ? mk() : null;
  if (saved) W.db.add(W.cur.endpoint);
  if (linked) W.hakim.add(W.cur.endpoint);
  const reg = { pushManager: { getSubscription: async () => W.cur, subscribe: async () => { W.made++; return (W.cur = mk()); } } };
  const def = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  def('W', W);
  def('Notification', { permission: perm, requestPermission: async () => { W.asked++; return perm; } });
  def('window', { addEventListener() {}, PushManager: 1, Notification: 1 });
  def('document', { readyState: 'complete' });
  def('matchMedia', () => ({ matches: false }));
  def('navigator', { userAgent: 'x', language: 'ru', serviceWorker: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  def('fetch', async (u, o) => {
    const fn = u.split('/').pop(), a = JSON.parse(o.body);
    if (fn === 'lm_push_save') W.db.add(a.p_endpoint);
    if (fn === 'lm_push_delete') W.db.delete(a.p_endpoint);
    if (fn === 'lm_push_known' && !sql) return { ok: false, status: 404 };
    return { ok: true, json: async () => W.db.has(a.p_endpoint) };
  });
  W.call = async (fn, a) => { if (fn === 'lm_admin_hakim_has_sub') return W.hakim.has(a.p_endpoint); if (!W.db.has(a.p_endpoint)) return 'no push'; W.hakim.add(a.p_endpoint); return 'ok'; };
  W.m = await import(`data:text/javascript;base64,${Buffer.from(`${code}\n//${++seq}`).toString('base64')}`);
  return W;
}
const S = { lat: 1, lng: 1, method: 'x', madhab: 'shafi' }, P = { on: true, prayers: [], before: 0, muhasaba: '' };
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const alive = (W) => W.cur && W.db.has(W.cur.endpoint);

await ok('dead on the server: opening the app makes a new one, linked to the person', async () => { const W = await world({ sub: true }); const old = W.cur.endpoint; await W.m.syncPush(S, P); await new Promise((r) => setTimeout(r, 20)); assert.ok(alive(W)); assert.notEqual(W.cur.endpoint, old); assert.equal(W.links, 1); assert.equal(W.asked, 0); });
await ok('no subscription but allowed: made quietly', async () => { const W = await world({}); await W.m.syncPush(S, P); assert.ok(alive(W)); assert.equal(W.asked, 0); });
await ok('living one is kept', async () => { const W = await world({ sub: true, saved: true }); await W.m.syncPush(S, P); assert.equal(W.made, 0); });
await ok('reminders off or not allowed: nothing is made', async () => { let W = await world({}); await W.m.syncPush(S, { ...P, on: false }); assert.equal(W.made, 0); W = await world({ perm: 'default' }); await W.m.syncPush(S, P); assert.equal(W.made + W.asked, 0); assert.equal(await W.m.pushState(), 'denied'); });
await ok('«Включить» with a dead one gives a living one', async () => { const W = await world({ sub: true }); assert.equal(await W.m.enablePush(S, P), ''); assert.equal(W.made, 1); assert.ok(alive(W)); assert.equal(await W.m.pushState(), 'on'); });
await ok('before the SQL: works as before', async () => { const W = await world({ sub: true, sql: false }); await W.m.syncPush(S, P); assert.equal(W.made, 0); assert.ok(alive(W)); assert.equal(await W.m.pushState(), 'on'); });
await ok('Штаб: linked but dead is repaired and linked again', async () => { const W = await world({ sub: true, linked: true }); assert.equal(await W.m.ownerPushCheck(W.call), 'on'); assert.ok(alive(W) && W.hakim.has(W.cur.endpoint)); });
await ok('Штаб: no subscription shows «Включить», the button works', async () => { const W = await world({}); assert.equal(await W.m.ownerPushCheck(W.call), 'off'); assert.equal(W.made, 0); assert.equal(await W.m.ownerPushOn(W.call), ''); assert.ok(W.hakim.has(W.cur.endpoint)); });
await ok('app and Штаб at once: one new subscription', async () => { const W = await world({ sub: true, linked: true }); await Promise.all([W.m.syncPush(S, P), W.m.ownerPushCheck(W.call)]); assert.equal(W.made, 1); assert.ok(alive(W)); });
console.log(`${n} ok`);
