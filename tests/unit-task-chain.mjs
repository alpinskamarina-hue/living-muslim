// «Хвосты» без конца (21.12.2026): a follow-up (rest / note) never spawns another; one open task per assistant per chain.
// node tests/unit-task-chain.mjs
import assert from 'node:assert/strict';
const { chainOf, openInChain, followBlock } = await import('../api/_task_check.js');

const L = [
  { id: 'a', to: 'bashir', from: 'chat:owner', st: 'done', t: 'Найди вопросы' },
  { id: 'b', to: 'rashid', from: 'bashir:note', parent: 'a', st: 'done', t: 'Пришли список 13' },
  { id: 'c', to: 'hakim', from: 'rashid:rest', parent: 'b', st: 'ok', t: 'Выгрузи список 13' },
  { id: 'x', to: 'safir', from: 'chat:owner', st: 'ok', t: 'Другое' },
];
assert.deepEqual(chainOf(L, 'c'), { root: 'a', depth: 3 });
assert.deepEqual(chainOf([{ id: 'p', parent: 'q' }, { id: 'q', parent: 'p' }], 'p').depth, 2); // a loop in parents does not hang
assert.equal(openInChain(L, L[0], 'hakim')?.id, 'c');
assert.equal(openInChain(L, L[3], 'hakim'), null);
assert.ok(followBlock(L, L[1], 'hakim'), 'a note does not give a rest');
assert.ok(followBlock(L, L[2], 'bashir'), 'a rest does not give a note');
assert.ok(followBlock(L, L[0], 'hakim'), 'Хаким already has a task in this chain');
assert.ok(followBlock(L, L[3], 'safir'), 'not to itself');
assert.equal(followBlock(L, L[3], 'hakim'), '', 'a first task may give one follow-up');
console.log('✓ unit-task-chain 9/9');
