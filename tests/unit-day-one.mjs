// «Одно решение в день» (20.12.2026): the pick by points, the morning and evening pushes, the same weights on both sides.
// node tests/unit-day-one.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { ONE_W, onePick, onePush, checkedToday, realWait, selfDone, askCount, digestText } = await import('../api/_khadija.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };

await ok('the pick: weight + 5 for each more, empty groups out', () => {
  const g = onePick({ fb: 4, safir: 8, bashir: 0, khabar: 3, rashid: 3 });
  assert.equal(g[0].k, 'fb'); assert.equal(g[0].pts, 40);
  assert.equal(g[1].k, 'safir'); assert.equal(g[1].pts, 38);
  assert.ok(!g.some((x) => x.k === 'bashir'));
  assert.equal(onePick({ khazin: 1, fb: 1 })[0].k, 'khazin');
});
await ok('morning push: the question itself, no list', () => {
  const t = onePush('am', { fb: 4, safir: 8, khabar: 3 }, 0, { n: 0, line: '' });
  assert.match(t, /Главный вопрос на сегодня: что ответить людям \(4 обращения\)\? Есть ещё 2, не срочно\./);
  assert.ok(!/Сафир|Хабар/.test(t));
  assert.match(onePush('am', {}, 0, { n: 0, line: '' }), /От тебя ничего не нужно/);
});
await ok('evening push: checked, urgent, taken off, the question for tomorrow', () => {
  const t = onePush('pm', { safir: 2 }, 1, { n: 11, line: 'Сафир 4, Рашид 3', drop: 1 });
  assert.match(t, /Проверено ✓ сегодня: 11 \(Сафир 4, Рашид 3\)/);
  assert.match(t, /Срочного было: 1/);
  assert.match(t, /Сняла несделанное: 1/);
  assert.match(t, /Главный вопрос на завтра: опубликовать 2 поста Сафира\?/);
});
await ok('what really waits: no paused assistants, with articles, questions of Claude and his own tasks', () => {
  const S = { pause: { bashir: { mode: 'pause', until: '2099-01-01T00:00:00Z' } } };
  const tasks = [{ to: 'owner', st: 'ok' }, { to: 'owner', st: 'done' }, { to: 'rashid', st: 'took', ask: { q: '?' } }, { to: 'blog', st: 'took', ask: { q: '?', kind: 'due' } }];
  const blog = { list: [{ lang: 'en', slug: 'dua-en', pair: 'dua', status: 'pending', title: 'Dua' }, { lang: 'ru', slug: 'dua', pair: 'dua-en', status: 'pending', title: 'Дуа' }, { lang: 'ru', slug: 'old', status: 'approved' }] };
  const w = realWait({ bashir: 4, safir: 13, khabar: 0 }, tasks, S, { blog, safir: { items: [{ status: 'plan' }] } });
  assert.deepEqual(w, { safir: 13, claude: 1, own: 1, blog: 1 });
  assert.match(onePush('am', w, 0, { n: 0, line: '' }), /одобрить посты Сафира на неделю\? Есть ещё 3/);
  assert.match(onePush('am', realWait({}, [], {}, { blog }), 0, { n: 0, line: '' }), /выпустить статью «Дуа»\?/);
});
await ok('27.12: mood answers are not «обращения», posts Катиба puts out herself are not questions, the count is of questions', () => {
  const now = Date.parse('2026-12-27T07:00:00Z');
  const fb = { items: [{ status: 'new', kind: 'praise' }, { status: 'done', kind: 'bug' }, { status: 'new', kind: 'question', trig: 'mail' }] };
  const kt = { cfg: { auto: true }, drafts: [{ id: 1, status: 'draft', day: '2026-12-27' }, { id: 2, status: 'draft', day: '2026-12-27' }] };
  const w = realWait({ fb: 7, safir: 14, katiba: 2 }, [], {}, { fb, kt, now });
  assert.deepEqual(w, { safir: 14 });
  assert.equal(askCount({ safir: 14, blog: 1, own: 2 }), 4);
  const c = realWait({}, [], {}, { bcm: 2 });
  assert.deepEqual(c, { bcm: 2 }); assert.equal(askCount(c), 2); assert.match(onePush('am', c, 0, { n: 0, line: '' }), /показать 2 комментария под статьями\?/);
  assert.deepEqual(realWait({ fb: 7, katiba: 2 }, [], {}, { now }), { fb: 7, katiba: 2 });
  assert.equal(realWait({ fb: 7 }, [], {}, { fb: { items: [{ status: 'new', kind: 'bug' }] }, now }).fb, 1);
  assert.equal(realWait({ katiba: 2 }, [], {}, { kt: { ...kt, cfg: { auto: true, stop_ids: [2] } }, now }).katiba, 1);
  assert.match(digestText('am', { items: [], wait: { safir: 14, blog: 1 } }).text, /Нужно от тебя: 2 \(ролики Сафира 14, статьи 1\)/);
});
await ok('the evening names what was taken off', () => {
  const now = Date.now();
  const s = selfDone([{ to: 'blog', t: 'Статья про аят', kd: { k: 'drop', at: new Date(now).toISOString() } }, { to: 'hakim', t: 'x', kd: { k: 'ext', at: new Date(now).toISOString() } }, { to: 'hakim', t: 'y', kd: { k: 'ext', at: '2020-01-01' } }], now - 86400000);
  assert.equal(s.n, 2); assert.equal(s.drop, 1); assert.match(s.lines[0], /Авторы блога.*Статья про аят/); assert.match(s.lines[1], /дала ещё 2 дня: 1/);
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
