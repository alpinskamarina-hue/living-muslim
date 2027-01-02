// The tasks for Claude reach the log every hour without the owner's Chrome (02.01.2027, claudeHourly in api/_hakim.js).
// No network, no database. Run: node tests/unit-claude-tasks.mjs
import assert from 'node:assert/strict';
const now = new Date().toISOString(), T = (id, p) => ({ id, to: 'hakim', st: 'took', code: true, at: now, sent: now, t: `Задача ${id}`, why: 'x'.repeat(2000), ...p });
let list = [
  T('new'), T('answered', { ask: { q: 'Делать?', ans: 'Давай' } }), T('note', { pr: { n: 1, st: 'ready', note: 'поправь' } }), T('closed', { pr: { n: 2, st: 'closed' } }),
  T('asked', { ask: { q: 'Делать?' } }), T('ready', { pr: { n: 3, st: 'ready' } }), T('merged', { pr: { n: 4, st: 'merged' } }), T('done', { st: 'done' }), T('fresh', { st: 'ok', code: false }),
];
let down = false;
globalThis.fetch = async (u) => (down ? new Response('x', { status: 500 }) : new Response(JSON.stringify(String(u).endsWith('lm_rashid_recent') ? { tasks: { list } } : null), { headers: { 'content-type': 'application/json' } }));
const { claudeHourly } = await import('../api/_hakim.js');
const log = console.log;
const run = async () => { const out = []; console.log = (x) => out.push(x); try { await claudeHourly('s'); } finally { console.log = log; } return out; };
const join = (out) => JSON.parse(out.map((x, i) => { assert.ok(x.startsWith(`[claude-tasks ${i + 1}/${out.length}] `) && x.length < 3600, x.slice(0, 40)); return x.replace(/^\[[^\]]+\] /, ''); }).join(''));
const out = await run();
assert.ok(out.length > 1, 'a long list goes in several lines');
const d = join(out);
assert.deepEqual(d.tasks.map((x) => x.id), ['new', 'answered', 'note', 'closed'], 'only what waits for Claude');
assert.equal(d.tasks[1].ask.owner_answer, 'Давай'); assert.equal(d.tasks[2].pr.owner_note, 'поправь');
list = []; assert.deepEqual(join(await run()).tasks, [], 'nothing to do is written too');
down = true; await assert.rejects(run(), 'the base is down: no line, not an empty list');
console.log('ALL OK');
