// «Хадиджа решила сама» (26.12.2026, макет hq-clear): pauses, advice, checks that are not Ильгиз's work, his own tasks.
// node tests/unit-kh-self.mjs
import assert from 'node:assert/strict';
const { ladderPass, checkWork, hisTask } = await import('../api/_task_check.js');
const DAY = 86400000, now = Date.parse('2026-12-26T12:00:00Z');
const iso = (t) => new Date(t).toISOString();
const S = { pause: { bashir: { mode: 'pause', until: '2027-01-01T08:00:00Z' } } };
const t = (o) => ({ id: 'a', to: 'hakim', from: 'rashid', t: 'Дело', st: 'took', at: iso(now - 6 * DAY), sent: iso(now - 6 * DAY), due: iso(now - 3 * DAY), lad: 3, ...o });
const one = (x, at = now) => ladderPass([x], at, S);
let n = 0;
const ok = (name, f) => { f(); n++; console.log('✓', name); };

ok('an old open card «Срок прошёл» is decided by her', () => {
  const p = one(t({ ask: { q: 'Срок прошёл', kind: 'due' } }));
  assert.equal(p.list[0].ask, undefined); assert.equal(p.list[0].kd.k, 'ext'); assert.equal(p.list[0].ext, 1);
});
ok('a real question to him stays', () => {
  const x = t({ ask: { q: 'Собрать список?', by: 'Claude' } });
  assert.deepEqual(one(x).list[0], x);
});
ok('a pause: the date waits, no decision, no second write', () => {
  const p = one(t({ to: 'bashir', ask: { q: 'Срок', kind: 'due' }, ans: 'ответил' }));
  assert.equal(p.self.length, 0); assert.equal(p.list[0].st, 'took'); assert.equal(p.list[0].ask, undefined);
  assert.ok(Date.parse(p.list[0].due) > Date.parse('2027-01-01T08:00:00Z'));
  assert.deepEqual(one(p.list[0], now + 300000).list[0], p.list[0]);
});
ok('a pause without an end does not write every 5 minutes', () => {
  const off = { pause: { bashir: { mode: 'off' } } };
  const a = ladderPass([t({ to: 'bashir' })], now, off).list[0];
  assert.deepEqual(ladderPass([a], now + 300000, off).list[0], a);
});
ok('answered advice is taken into account once, his own task still waits for «Принять»', () => {
  const p = one(t({ to: 'khabar', from: 'rashid:note', ans: 'Принял', due: iso(now + DAY), lad: 0 }));
  assert.equal(p.list[0].st, 'done'); assert.equal(p.list[0].kd.k, 'once');
  assert.equal(one(t({ to: 'khabar', from: 'board', ans: 'Принял', due: iso(now + DAY), lad: 0 })).list[0].st, 'took');
});
ok('«проверь, что книга на полке» goes to Хаким, once', () => {
  const x = t({ to: 'owner', from: 'kutubi:rest', st: 'ok', t: 'Проверь, что книга стоит на полке «Для всех»', due: undefined });
  const p = one(x);
  assert.equal(p.list[0].to, 'hakim'); assert.equal(p.list[0].kd.k, 'give');
  assert.equal(one({ ...x, own: true }).list[0].to, 'owner');
  for (const s of ['Проверь уведомления в Facebook', 'Проверь оплату Brevo', 'Реши, платить ли AlternativeTo', 'Проверьте']) assert.equal(checkWork(s), false, s);
});
ok('his own tasks and a pull request are never taken off', () => {
  for (const o of [{ from: 'board' }, { from: 'fb:idea' }, { ask: { q: '?', ans: 'Собрать' } }, { pr: { n: 1, st: 'ready' } }]) {
    const x = one(t({ ext: 1, ...o })).list[0];
    assert.equal(x.st, 'took'); assert.equal(x.kd.k, 'ext'); assert.equal(x.ext, 2);
  }
  assert.equal(hisTask({ from: 'rashid' }), false);
  assert.equal(one(t({ ext: 1 })).list[0].st, 'no');
});
console.log(`\n${n} ok`);
