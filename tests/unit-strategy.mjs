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
ok(S.stState(it('3.3'), {}, [], T) === 'next' && S.stState(it('3.3'), {}, [], '2027-02-01') === 'me', 'asked a month ahead, not in December about February');
ok(S.stState(it('4.1'), {}, [], T) === 'done' && S.stState(it('4.1'), { done: null }, [], T) === 'next', 'done in the plan can be taken back');
ok(S.stStage('2027-01-10').n === 1 && S.stStage('2027-01-11').n === 2 && S.stStage('2028-01-01').n === 5, 'stages');
ok(S.stTeam(it('1.2'))[0] === 'hakim' && S.stTeam(it('2.6'))[0] === 'katiba' && S.stTeam(it('5.1')).length === 6, 'whom to give');
ok(S.stTaskOf(it('1.2'), { note: 'важно' }).why.includes('Claude') && S.stTaskOf(it('1.2'), { note: 'важно' }).why.includes('важно'), 'the note goes with the task');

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
