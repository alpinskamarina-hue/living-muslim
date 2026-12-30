// «Штаб» → «Стратегия»: the plan and the rules of its states (src/strategy.ts).
// Run: node tests/unit-strategy.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = join(mkdtempSync(join(tmpdir(), 'strat-')), 's.mjs');
await build({ entryPoints: ['src/strategy.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', external: ['canvas'] });
const S = await import(out);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const it = S.stItem, T = '2026-12-28';

ok(S.ST_DIRS.map((d) => d.items.length).join() === '8,12,11,9,6,6' && S.ST_ALL.length === 52, 'six directions, 52 points');
ok(new Set(S.ST_ALL.map((x) => x.id)).size === 52 && S.ST_ALL.every((x) => S.stDir(x.id).items.includes(x) && x.why && x.ready && (x.done || x.due || x.when)), 'every point: its direction, why, when ready, a date or a reason to wait');
ok(S.ST_ALL.every((x) => /^[1-9]\.\d{1,2}$/.test(x.id)), 'the ids fit the check in strategy.sql');

const task = (o) => ({ id: 'a1', to: 'katiba', t: 'x', why: '', st: 'took', at: new Date().toISOString(), from: 'strategy', ...o });
ok(S.stState(it('2.6'), {}, [], T) === 'next', 'ahead');
ok(S.stState(it('2.6'), {}, [], '2027-01-11') === 'late', 'the date passed');
ok(S.stState(it('2.6'), { due: '2027-01-17' }, [], '2027-01-11') === 'next', 'moved');
ok(S.stState(it('2.6'), { tk: 'a1', to: 'katiba' }, [task()], T) === 'work', 'given = in work');
ok(S.stState(it('2.6'), { tk: 'a1', to: 'katiba' }, [task({ st: 'done' })], T) === 'check', 'the assistant finished: Ильгиз looks, the point does not close by itself');
ok(S.stState(it('2.6'), { tk: 'a1', to: 'katiba' }, [task({ st: 'no' })], T) === 'next', 'refused: ahead again');
ok(S.stState(it('2.6'), { tk: 'a1', to: 'katiba' }, [], T) === 'next', 'the team forgot the task after 30 days: not «in work» for ever');
ok(S.stState(it('2.1'), {}, [], T) === 'me' && S.stState(it('2.1'), { me: T }, [], T) === 'next', 'his part is asked, then not');
ok(S.stState(it('3.5'), {}, [], T) === 'next' && S.stState(it('3.5'), {}, [], '2027-02-01') === 'me', 'asked a month ahead, not in December about February');
ok(S.stState(it('4.1'), {}, [], T) === 'done' && S.stState(it('4.1'), { done: null }, [], T) === 'next', 'done in the plan can be taken back');
ok(S.stStage('2027-01-10').n === 1 && S.stStage('2027-01-11').n === 2 && S.stStage('2028-01-01').n === 5, 'stages');
ok(S.stTeam(it('1.2'))[0] === 'hakim' && S.stTeam(it('2.6'))[0] === 'katiba' && S.stTeam(it('5.1')).length === 6, 'whom to give');
// «Начать»: one tap = a task for everybody in the point
const parts = (id, m = {}, to) => S.stParts(it(id), m, to);
ok(parts('1.2').length === 1 && parts('1.2')[0].code && parts('1.2')[0].to === 'hakim' && /тестовую ссылку/.test(parts('1.2')[0].why), "Claude's own point goes straight to him");
ok(parts('2.6').map((p) => p.to).join() === 'katiba,rashid' && parts('2.6')[0].then === 'claude' && !parts('2.6')[1].then, 'a page: the material goes on to Claude once');
ok(parts('1.3').map((p) => `${p.to}${p.code ? '!' : ''}`).join() === 'hakim!,rashid' && parts('3.1').map((p) => p.to).join() === 'safir', 'shared: each gets a part, his own part is not a task');
ok(!parts('5.1').length && !parts('1.5').length && !parts('3.5').length, 'only his points have nothing to start');
ok(parts('2.6', { note: 'важно' })[0].why.startsWith('Заметка Ильгиза: важно') && S.ST_ALL.every((x) => parts(x.id, { note: 'я'.repeat(8000) }).every((p) => p.why.length <= 1250)), 'the note goes first and all fits');
ok(parts('2.6', {}, 'bashir').length === 1 && S.stGoes(it('2.6')) === 'Катиба и Рашид, потом Claude' && S.stGoes(it('1.3')) === 'Claude и Рашид', 'somebody else; who gets it');
{
  const m = { tk: 'a1', tks: ['a1', 'a2'], to: 'katiba' };
  const kid = task({ id: 'h1', to: 'hakim', code: true, parent: 'a1', from: 'katiba:code' }), hint = task({ id: 'n1', to: 'safir', st: 'ok', parent: 'a1', from: 'katiba:note' });
  const all = [task({ st: 'done' }), task({ id: 'a2', to: 'rashid', st: 'done' }), kid, hint, task({ id: 'zz' })];
  ok(S.stTasks(m, all).map((y) => y.id).join() === 'a1,a2,h1', 'the point follows what went on to Claude, not the hints');
  ok(S.stState(it('2.6'), m, all, T) === 'work' && S.stState(it('2.6'), m, all.map((y) => ({ ...y, st: 'done' })), T) === 'check', 'finished only when all are');
  ok(S.stState(it('2.6'), m, all.map((y) => (y.id === 'h1' ? { ...y, pr: { n: 1, url: '', st: 'ready' } } : y)), T) === 'me', 'the test link waits for him');
  ok(S.stState(it('2.6'), m, all.map((y) => ({ ...y, st: 'no' })), T) === 'next', 'stopped');
}

{
  // his turn comes after the others (28.12: «Мне что, нужно нажать «Сделал», чтобы работа была сделана?»)
  const m = { tk: 'a1', tks: ['a1'] }, t = (st) => [task({ st, code: true, to: 'hakim' })];
  ok(S.stState(it('1.7'), {}, [], T) === 'next' && S.stState(it('1.7'), m, t('took'), T) === 'work', 'Claude prepares: nothing is asked of him');
  ok(S.stState(it('1.7'), m, t('done'), T) === 'me' && S.stState(it('1.7'), { ...m, me: T }, t('done'), T) === 'check', 'prepared: his turn, then «Проверь»');
  ok(S.stBefore(it('1.7'), {}).join() === '1.2,1.3,1.4,1.5' && !S.stBefore(it('5.2'), { 'i:5.1': { done: T } }).length, 'what must be ready first');
  ok(S.ST_ALL.every((x) => !x.me || x.me.ok) && S.ST_ALL.every((x) => (x.after ?? []).every((id) => it(id))), 'every button says what it means');
}
{
  // finished work closes the point, a closed point leaves no tasks (30.12)
  const m = { tk: 'a1', tks: ['a1'], gave: '2026-12-28T10:00:00Z' }, D = '2026-12-29T09:00:00Z';
  const y = (o) => [task({ to: 'hakim', code: true, st: 'done', done: D, from: 'strategy', t: 'Стратегия, пункт 1.4: Страница', ...o })];
  const live = { pr: { n: 1, url: '', st: 'live' } }, F = (id, k, t) => S.stFinished(it(id), k, t);
  ok(F('1.4', m, y(live)) === '2026-12-29' && !F('1.4', m, y({ ...live, st: 'took' })) && !F('1.4', m, y({})), 'on the site = done; still open or only words = not');
  ok(!F('1.4', { ...m, done: null }, y(live)) && !F('1.4', { ...m, off: D }, y(live)), 'his «Вернуть в работу» wins');
  ok(!F('1.4', { ...m, gave: '2026-12-30T10:00:00Z' }, y(live)), 'started again: the old round does not close it');
  ok(!F('4.6', m, y({ to: 'rashid', code: undefined, proof: { st: 'ok', note: 'ответ есть', at: D } })) && F('4.6', m, y({ to: 'rashid', code: undefined, proof: { st: 'ok', note: 'страница открывается', at: D } })), 'an answer alone does not close a point, a check does');
  ok(!F('1.7', m, y(live)) && F('1.7', { ...m, me: T }, y({})) === '2026-12-29' && !F('3.1', { ...m, me: T }, y({})), 'his last step closes it, a middle one does not');
  ok(F('1.6', {}, y({ id: 'zz', t: 'Стратегия, пункт 1.6: сделано', proof: { st: 'ok', note: 'x', at: D, pt: '1.6' } })) === '2026-12-29', 'Claude said it is done, nobody pressed «Начать»');
  const open = [...y({ st: 'took', done: undefined }), task({ id: 'k', parent: 'a1', from: 'hakim:rest' }), task({ id: 'p', parent: 'a1', from: 'hakim:code', pr: { n: 2, url: '', st: 'ready' } }), task({ id: 'other' })];
  ok(S.stLeft(it('1.4'), {}, open).map((x) => x.id).join() === 'a1,k', 'tasks of a closed point; what waits for «Выложить» stays');
}
const q = (named, cited, o = {}) => ({ q: 'q', ru: true, at: T, by: { claude: { named, cited, brands: ['Athan'], hosts: ['rustore.ru'] } }, ...o });
const geo = (len, at = '2026-12-27T10:00:00Z') => ({ k: 'g', at, v: { at, total: len, named: 2, by_engine: {}, brands: [], res: Array.from({ length: len }, (_, i) => q(i < 2, i === 0)) } });
const num = (s, d = {}, day = T) => Object.fromEntries(S.stNums(s, d, day).map((x) => [x.k, x]));
ok(num({ geo: [geo(39)], days: [] }).named.v === null && num({ geo: [geo(15)], days: [] }).named.v === 2, 'only an even check of 15 counts against the target');
ok(num({ geo: [geo(39)], days: [] }).cited.v === 1 && num({ geo: [geo(39, '2026-10-01T10:00:00Z')], days: [] }).cited.v === null, 'links of the month; an old check is not «0»');
ok(num(null).visits.v === null && num(null).bing.v === null && num(null).links.v === 2 && num(null, { 'n:links': { n: 7, at: T } }).links.v === 7, 'no data is a dash, not a zero');
ok(num({ geo: [], days: [{ v: { bing: { index: 5, until: T, at: T } } }] }).bing.v === 5 && num(null, {}, '2027-04-01').bing.goal === 400, 'Bing and the next target');
ok(S.stMissing({ geo: [geo(8)] }).length === 5 && S.stMissing({ geo: [geo(8)] })[0].brands[0] === 'Athan', 'five questions without us');

ok(S.stLastMonth('2027-01-31') === null && S.stLastMonth('2027-02-01') === '2027-01' && S.stLastMonth('2028-01-05') === '2027-12', 'the first review is on 1 February');
const r = S.stParse('**ИТОГ:** Нас назвали 4 раза.\n\nСРАБОТАЛО: пункт 2.6\nУБРАТЬ: 3.4, цифры не читают; 2.10 рано. Рост 1.5% и 12.2.2027\nДАЛЬШЕ: 5.4, 2.2');
ok(r.sum === 'Нас назвали 4 раза.' && r.good === 'пункт 2.6' && r.next === '5.4, 2.2', 'four parts');
ok(r.dropIds.includes('3.4') && r.dropIds.includes('2.10') && !r.dropIds.includes('2.2'), 'the points to drop ' + r.dropIds);
ok(S.stParse('УБРАТЬ: нечего').dropIds.length === 0 && S.stParse('Просто текст').sum === 'Просто текст', 'nothing to drop; another shape is shown whole');
ok(S.stReviewTask('2027-01', { 'i:2.6': { done: '2027-01-09' } }, S.stNums(null, {})).why.includes('2.6 Усилить'), 'the task knows what was closed');
ok(S.stReviewTask('2027-01', Object.fromEntries(S.ST_ALL.map((x) => [`i:${x.id}`, { done: '2027-01-09' }])), S.stNums(null, {})).why.length <= 1380, 'the task fits what the assistant reads');
console.log(`OK ${n}`);
