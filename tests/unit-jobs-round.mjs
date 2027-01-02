// «Помощник сам обходит компании» (02.01.2027): whom the nightly round looks at, what it keeps, when it stops.
// Run: node tests/unit-jobs-round.mjs
import { idOf, kmOf, nearOf, round, roundTick, rowOf } from '../api/_jobsRound.js';
import { nearWords } from '../api/_jobsAgent.js';
import { shape, telOf } from '../api/_jobsSite.js';
let n = 0;
const ok = (c, m, x) => { if (!c) { console.error('✗', m, x === undefined ? '' : JSON.stringify(x)); process.exit(1); } n++; console.log('✓', m); };
const near = { cats: ['beauty'], cc: 'uz', lat: 41.31, lng: 69.28, city: 'Ташкент', km: 10 }, now = Date.UTC(2027, 0, 4);
ok(nearOf({ ...near, cats: ['zzz'] }) === null && nearOf({ ...near, lat: 'x' }) === null && nearOf({ ...near, km: 900 }).km === 50 && nearOf({ ...near, cc: '<b>' }).cc === 'xx', 'Чужие значения не проходят');
ok(Math.round(kmOf({ lat: 52.37, lng: 4.9 }, { lat: 51.92, lng: 4.48 })) === 58, 'Амстердам — Роттердам, 58 км', kmOf({ lat: 52.37, lng: 4.9 }, { lat: 51.92, lng: 4.48 }));
ok(idOf('https://www.a.uz/x') === idOf('http://a.uz/') && idOf('https://a.uz') !== idOf('https://b.uz') && /^site:[a-f0-9]{16}$/.test(idOf('https://a.uz')), 'Одна компания, сколько бы ни было страниц');

const P = (g, km, site = `https://${g}.uz/`, name = g) => ({ g, name, site, km });
const SAY = { a: { st: 'ok', n: 'Salon A', v: [{ o: 'Usta', t: 'Мастер маникюра', s: '2/2', p: '5 mln', c: 'beauty' }, { o: 'Oshpaz', t: 'Повар', c: 'cook' }], m: 'hr@a.uz', u: 'https://a.uz/ish', l: 'uz', tel: '+998' },
  b: { st: 'ok', n: '', v: [{ o: 'Kosmetolog', t: 'Косметолог', c: 'beauty' }], m: '', tel: '+998901112233', u: '', l: '' }, c: { st: 'ok', v: [{ o: 'Oshpaz', t: 'Повар', c: 'cook' }], m: 'x@c.uz' }, d: { st: 'closed' } };
let read = [], finds = [];
const opt = (pages, o = {}) => ({ now, may: async () => true, find: async (w, k, t) => { finds.push([k, t]); return pages.shift() || { l: [], next: '' }; }, read: async (u) => { const k = new URL(u).hostname.split('.')[0]; read.push(k); if (k === 'boom') throw new Error('x'); return SAY[k] || { st: 'ok', v: [] }; }, ...o });
const one = await round({ near, n: 0, skip: ['old'], had: [idOf('https://had.uz')], lang: 'ru' }, {}, opt([{ next: '', l: [P('b', 1), P('a', 3), P('c', 2), P('d', 2), P('old', 1), P('far', 30), P('none', 1, ''), P('had', 1), P('boom', 4), P('bar', 1, 'https://bar.uz', 'Beer bar casino')] }]));
ok(read.sort().join() === 'a,b,boom,c,d', 'Смотрим только новые, близкие, со своим сайтом, не харам и без прошлых откликов', read);
ok(one.rows.length === 2 && one.rows[0].c === 'Salon A' && one.rows[0].to === 'hr@a.uz' && one.rows[1].c === 'b.uz' && one.rows[1].tel === '+998901112233' && !one.rows[0].tel, 'Первая та, кому можно написать; у второй телефон', one.rows);
ok(one.rows[0].cat[0] === 'beauty' && one.rows[0].tr === 'Мастер маникюра' && one.rows[0].km === 3 && !JSON.stringify(one.rows).includes('Повар'), 'Только своя профессия');
ok(one.seen.find((x) => x.g === 'a').st === 'seek' && one.seen.find((x) => x.g === 'c').st === 'none' && one.seen.find((x) => x.g === 'boom').st === 'closed' && one.seen.find((x) => x.g === 'none').st === 'nosite' && !one.seen.some((x) => x.g === 'far' || x.g === 'old'), 'Что запомнили', one.seen);
ok(!JSON.stringify(one).includes('"name"') && finds.length === 3, 'Названий из Google не храним, не больше трёх поисков', finds);
ok(rowOf(SAY.c, P('c', 2), nearOf(near)) === null && rowOf(SAY.d, P('d', 2), nearOf(near)) === null, 'Чужая профессия и закрытый сайт: не для утра');

{ finds = []; read = []; const many = (k) => Array.from({ length: 20 }, (_, i) => P(`${k}${i}`, 1 + i / 10));
  const r = await round({ near, n: 1, lang: 'ru' }, {}, opt([{ l: many('x'), next: 't' }]));
  ok(read.length === 15 && finds.length === 1 && r.seen.length === 15 && r.n === 2 && r.rest === 0, 'Не больше 15 сайтов за ночь, остальные в другую', [read.length, finds, r.n]); }
{ finds = []; const r = await round({ near, n: 0, skip: ['x0', 'x1'], lang: 'ru' }, {}, opt([{ l: [P('x0', 1), P('x1', 1)], next: 'tok' }])); ok(finds[1][1] === 'tok' && finds[1][0] === finds[0][0] && finds[2][0] !== finds[0][0] && r.rest === 3, 'Нового мало: следующая страница, потом другой вид, потом отдых', finds); }
{ let left = 1; const r = await round({ near, n: 0, lang: 'ru' }, {}, opt([{ l: [], next: '' }], { may: async () => left-- > 0 })); ok(r.seen.length === 0 && await round({ near, n: 0 }, {}, opt([], { may: async () => false })) === null, 'Поиски на сегодня кончились: ночь не засчитана'); }

process.env.VITE_GMAPS_KEY = 'x';
{ const calls = []; const rpc = async (f, a) => { calls.push([f, a]); return f === 'lm_ja_near_due' ? [{ uid: 'u1', near, n: 0, day: '2027-01-04', lang: 'ru', skip: [], had: [] }, { uid: 'u2', near, n: 0, day: '2027-01-04', skip: [], had: [] }] : true; };
  let k = 0; const s = await roundTick(rpc, 's', {}, opt([{ l: [P('a', 1)], next: '' }], { may: async () => { if (k++ > 2) return false; return true; } }));
  ok(calls.filter((x) => x[0] === 'lm_ja_near_put').length >= 1 && /seek/.test(s), 'Обход записан', s);
  ok(await roundTick(async () => { throw new Error('lm_ja_near_due 404'); }, 's', {}) === '', 'Базы ещё нет: тихо'); }
ok(nearWords({ n: 1, job: one.rows[0] }, false).title === '1 компания рядом ищет людей' && nearWords({ n: 3, job: {} }, false).title === '3 компании рядом ищут людей' && nearWords({ n: 5 }, false).title.startsWith('5 компаний') && /3 companies near you are hiring/.test(nearWords({ n: 3 }, true).title), 'Слова уведомления');
ok(telOf([{ html: '<!-- <a href="tel:+1">x</a> --><a href="tel:+998%2090-111 22 33">x</a>' }]) === '+998901112233' && telOf([{ html: 'tel:12' }]) === '', 'Телефон с сайта');
ok(shape({ jobs: [], n: 'Salon Nur' }, '', [], 'Salon Nur | Toshkent').n === 'Salon Nur' && shape({ jobs: [], n: 'Apple' }, 'x', [], 'Salon').n === '', 'Имя компании только с её сайта');
console.log(`\n${n} checks OK`);
