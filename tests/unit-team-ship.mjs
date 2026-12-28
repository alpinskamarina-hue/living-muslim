// Шаг 7: проверка после выкладки (shipVerdict, errAt), старые PR (stalePick, branchUrl), строка «Claude сделал N» у Хадиджи.
import assert from 'node:assert/strict';

globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '', json: async () => null });
const { errAt, shipVerdict, stalePick, branchUrl, STALE_DAYS } = await import('../api/_ship.js');
const { shipReady, onePush } = await import('../api/_khadija.js');
let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('ok', name); };

t('errAt читает «DD.MM HH:MI» по UTC', () => {
  assert.equal(errAt('20.12 14:12', 2026), Date.UTC(2026, 11, 20, 14, 12));
  assert.equal(errAt('', 2026), 0);
});
const w = { at: '2026-12-20T14:10:00.000Z' };
t('старая ошибка и ошибка у одного телефона не считаются', () => {
  const v = shipVerdict(w, [{ msg: 'old', first: '20.12 13:00', phones: 9 }, { msg: 'one', first: '20.12 14:15', phones: 1 }], [{ path: '/', ok: true }]);
  assert.equal(v.ok, true);
});
t('новая ошибка на 2+ телефонах = плохо', () => {
  const v = shipVerdict(w, [{ msg: 'TypeError x', path: '/halal', first: '20.12 14:15', phones: 5 }], [{ path: '/', ok: true }]);
  assert.equal(v.ok, false);
  assert.match(v.lines[0], /5 телефонов на \/halal/);
});
t('страница не открывается = плохо', () => {
  const v = shipVerdict(w, [], [{ path: '/blog/x/', ok: false, status: 500 }]);
  assert.deepEqual(v.lines, ['/blog/x/ не открывается (500)']);
});
const now = Date.parse('2026-12-21T06:00:00Z');
const pr = (n, ref, days, state = 'open') => ({ number: n, state, title: `PR ${n}`, created_at: new Date(now - days * 86400000).toISOString(), html_url: `u${n}`, head: { ref } });
t(`старые PR: только claude/, открытые, старше ${STALE_DAYS} дней`, () => {
  const xs = stalePick([pr(52, 'claude/a', 28), pr(53, 'feature/b', 30), pr(54, 'claude/c', 3), pr(55, 'claude/d', 20, 'closed')], now);
  assert.deepEqual(xs.map((x) => x.n), [52]);
});
t('ссылка ветки как у Vercel', () => {
  assert.equal(branchUrl('claude/project-thread-31jelr'), 'https://living-muslim-git-claude-project-thread-31jelr-habibi9.vercel.app');
});
t('shipReady: только готовые без замечания и открытые', () => {
  assert.equal(shipReady([
    { st: 'took', pr: { st: 'ready' } }, { st: 'took', pr: { st: 'ready', note: 'x' } }, { st: 'done', pr: { st: 'ready' } }, { st: 'ok', pr: { st: 'build' } },
  ]), 1);
});
t('пуш утром и вечером несёт «Claude сделал N»', () => {
  assert.match(onePush('am', {}, 0, { n: 0, ship: 3 }), /Claude сделал 3: «Выложить все»/);
  assert.match(onePush('pm', {}, 0, { n: 0, ship: 2 }), /Claude сделал 2/);
  assert.doesNotMatch(onePush('pm', {}, 0, { n: 0 }), /Claude сделал/);
});
console.log(`Всё прошло: ${ok}/8`);
