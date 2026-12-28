// Шаг 5: tasksDiff / tasksWrite / tasksPatch (api/_tasks_db.js), runsSave (api/_runs.js), logLine (src/teamRuns.ts logic).
import assert from 'node:assert/strict';

let calls = [];
let mode = 'ok';
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1];
  const body = JSON.parse(o.body);
  calls.push({ fn, body });
  const res = (code, j) => ({ ok: code < 300, status: code, text: async () => (j === undefined ? '' : JSON.stringify(j)), json: async () => j });
  if (fn === 'lm_tasks_patch' || fn === 'lm_tasks_patch_admin') return mode === 'nosql' ? res(404, { message: 'no fn' }) : res(200, 1);
  if (fn === 'lm_rashid_recent' || fn === 'lm_rashid_state') return res(200, { tasks: { list: [{ id: 'a', st: 'ok', t: 'A' }, { id: 'b', st: 'took', t: 'B' }] } });
  if (fn === 'lm_runs_add') return res(200, { streak: body.p_parts.rashid && !body.p_parts.rashid[1] ? ['rashid'] : [], fixed: body.p_parts.safir?.[1] ? ['safir'] : [] });
  if (fn === 'lm_hakim_incident') return res(200, body.p_op === 'open' ? { id: 1, new: true } : body.p_op === 'close' ? { id: 1, title: 'Сафир: не работает', notified: true } : {});
  return res(200, true);
};
process.env.PUSH_SECRET = '';

const { tasksDiff, tasksWrite, tasksPatch, _tasksReset } = await import('../api/_tasks_db.js');
let ok = 0;
const t = (name, f) => Promise.resolve().then(f).then(() => { ok++; console.log('✓', name); });

await t('diff: changed fields, removed field, add, nothing for same', () => {
  const before = [{ id: 'a', st: 'ok', t: 'A', redo: 3 }, { id: 'b', st: 'took', t: 'B' }];
  const after = [{ id: 'n', st: 'ok', t: 'N' }, { id: 'a', st: 'took', t: 'A', redo: undefined, took: 'x' }, { id: 'b', st: 'took', t: 'B' }];
  const d = tasksDiff(before, after);
  assert.deepEqual(d.patch, { a: { st: 'took', redo: null, took: 'x' } });
  assert.equal(d.add.length, 1);
  assert.equal(d.add[0].id, 'n');
  assert.deepEqual(d.del, []);
});
await t('diff: nested object compared whole', () => {
  const d = tasksDiff([{ id: 'a', proof: { st: 'wait' } }], [{ id: 'a', proof: { st: 'ok', note: 'n' } }]);
  assert.deepEqual(d.patch, { a: { proof: { st: 'ok', note: 'n' } } });
});
await t('diff: a task dropped from a short list is deleted', () => {
  const d = tasksDiff([{ id: 'a' }, { id: 'b' }], [{ id: 'a' }]);
  assert.deepEqual(d.del, ['b']);
});
await t('write: only the change goes with the secret', async () => {
  calls = [];
  const n = await tasksWrite([{ id: 'a', st: 'ok' }], [{ id: 'a', st: 'done' }], { by: 'Сафир', secret: 'S' });
  assert.equal(n, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, 'lm_tasks_patch');
  assert.equal(calls[0].body.p_secret, 'S');
  assert.deepEqual(calls[0].body.p_patch, { a: { st: 'done' } });
  assert.equal(calls[0].body.p_by, 'Сафир');
});
await t('write: owner token → admin fn; nothing changed → no call', async () => {
  calls = [];
  await tasksWrite([{ id: 'a', st: 'ok' }], [{ id: 'a', st: 'ok' }], { token: 'JWT' });
  assert.equal(calls.length, 0);
  await tasksWrite([{ id: 'a', st: 'ok' }], [{ id: 'a', st: 'no' }], { token: 'JWT' });
  assert.equal(calls[0].fn, 'lm_tasks_patch_admin');
});
await t('write: before SQL (404) → the whole list as before', async () => {
  mode = 'nosql'; _tasksReset(); calls = [];
  const n = await tasksWrite([{ id: 'a', st: 'ok' }], [{ id: 'a', st: 'done' }], { secret: 'S' });
  assert.equal(n, -1);
  assert.deepEqual(calls.map((c) => c.fn), ['lm_tasks_patch', 'lm_rashid_save']);
  assert.deepEqual(calls[1].body.p_kv[0].v.list, [{ id: 'a', st: 'done' }]);
  calls = [];
  await tasksWrite([{ id: 'a', st: 'ok' }], [{ id: 'a', st: 'took' }], { token: 'JWT' });
  assert.deepEqual(calls.map((c) => c.fn), ['lm_rashid_kv_set'], 'remembers the table is missing');
  mode = 'ok'; _tasksReset();
});
await t('patch by id; before SQL reads the fresh list and writes it whole', async () => {
  calls = [];
  await tasksPatch({ b: { nudge: 1 } }, { secret: 'S', by: 'связи' });
  assert.equal(calls[0].fn, 'lm_tasks_patch');
  assert.deepEqual(calls[0].body.p_patch, { b: { nudge: 1 } });
  mode = 'nosql'; _tasksReset(); calls = [];
  await tasksPatch({ b: { nudge: 1, st: null } }, { secret: 'S' });
  const w = calls.find((c) => c.fn === 'lm_rashid_save');
  assert.deepEqual(w.body.p_kv[0].v.list, [{ id: 'a', st: 'ok', t: 'A' }, { id: 'b', t: 'B', nudge: 1 }]);
  mode = 'ok'; _tasksReset();
});

const { runsSave, RUN_PARTS } = await import('../api/_runs.js');
await t('runs: 3 errors → Хаким incident run:rashid + urgent push; fixed → closed + «Починилось»', async () => {
  calls = [];
  const r = await runsSave('S', 4200, { rashid: [300, false, 'error: Search Console 403'], safir: [1200, true, 'plan'] });
  assert.match(r, /broke rashid/);
  assert.match(r, /fixed safir/);
  const open = calls.find((c) => c.fn === 'lm_hakim_incident' && c.body.p_op === 'open');
  assert.equal(open.body.p_k, 'run:rashid');
  assert.equal(open.body.p_level, 'red');
  assert.match(open.body.p_title, /^Рашид: не работает 3 раза подряд · Search Console 403/);
  assert.equal(open.body.p_info.agent, 'rashid');
  assert.ok(calls.some((c) => c.fn === 'lm_hakim_incident' && c.body.p_op === 'close' && c.body.p_k === 'run:safir'));
});
await t('runs: every part of push-tick has a name', () => {
  for (const k of ['push', 'chat', 'ai', 'umrah', 'asks', 'seek', 'nikah', 'posts', 'ga', 'hakim', 'blog', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'safir', 'kutubi', 'muhtasib', 'uposts', 'khadija', 'rashid', 'links', 'prs']) assert.ok(RUN_PARTS[k], k);
});

// push-tick: every run('name') / part('name') is in RUN_PARTS and in src/teamRuns.ts RUN_NAME
const fs = await import('node:fs');
await t('push-tick parts = RUN_PARTS = RUN_NAME', () => {
  const src = fs.readFileSync(new URL('../api/push-tick.js', import.meta.url), 'utf8');
  const names = [...src.matchAll(/(?:run|part)\('([a-z]+)'/g)].map((m) => m[1]);
  assert.ok(names.length >= 24);
  const ts = fs.readFileSync(new URL('../src/teamRuns.ts', import.meta.url), 'utf8');
  for (const n of names) { assert.ok(RUN_PARTS[n], `api ${n}`); assert.ok(new RegExp(`\\b${n}: \\[`).test(ts), `ts ${n}`); }
});

console.log(`${ok}/10`);
