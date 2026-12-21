// «Одно решение в день» (20.12.2026): the pick by points, the morning and evening pushes, the same weights on both sides.
// node tests/unit-day-one.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { ONE_W, onePick, onePush, checkedToday } = await import('../api/_khadija.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };

await ok('the pick: weight + 5 for each more, empty groups out', () => {
  const g = onePick({ fb: 4, safir: 8, bashir: 0, khabar: 3, rashid: 3 });
  assert.equal(g[0].k, 'fb'); assert.equal(g[0].pts, 40);
  assert.equal(g[1].k, 'safir'); assert.equal(g[1].pts, 38);
  assert.ok(!g.some((x) => x.k === 'bashir'));
  assert.equal(onePick({ khazin: 1, fb: 1 })[0].k, 'khazin');
});
await ok('morning push: one decision, no list', () => {
  const t = onePush('am', { fb: 4, safir: 8, khabar: 3 }, 0, { n: 0, line: '' });
  assert.match(t, /Одно решение на сегодня: обращения людей \(4\)/);
  assert.ok(!/Сафир|Хабар/.test(t));
  assert.match(onePush('am', {}, 0, { n: 0, line: '' }), /решать нечего/);
});
await ok('evening push: 3 lines — checked, urgent, tomorrow first', () => {
  const t = onePush('pm', { safir: 2 }, 1, { n: 11, line: 'Сафир 4, Рашид 3' });
  assert.match(t, /Проверено ✓ сегодня: 11 \(Сафир 4, Рашид 3\)/);
  assert.match(t, /Срочного было: 1/);
  assert.match(t, /завтра первым: ролики и посты Сафира \(2\)/);
});
await ok('checked today: only done with a check, today in Amsterdam', () => {
  const now = new Date();
  const day = now.toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
  const list = [
    { to: 'safir', st: 'done', done: now.toISOString(), proof: { st: 'ok' } },
    { to: 'safir', st: 'done', done: now.toISOString(), proof: { st: 'ok' } },
    { to: 'hakim', st: 'done', done: now.toISOString(), pr: { st: 'live' } },
    { to: 'rashid', st: 'done', done: now.toISOString() },
    { to: 'katiba', st: 'done', done: '2020-01-01T10:00:00Z', proof: { st: 'ok' } },
  ];
  const c = checkedToday(list, day);
  assert.equal(c.n, 3); assert.match(c.line, /^Сафир 2/);
});
await ok('src/dayOne.ts has the same weights', () => {
  const s = readFileSync(new URL('../src/dayOne.ts', import.meta.url), 'utf8');
  const m = s.match(/ONE_W: Record<string, number> = (\{[^}]+\})/);
  const ts = Function(`return ${m[1]}`)();
  assert.deepEqual(ts, ONE_W);
});
console.log(`\n${n} ok`);
