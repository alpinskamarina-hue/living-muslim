// «Работа по миру»: how the vacancies are chosen and worded, and which are closed (api/_jobsCircle.js). Run: node tests/unit-jobs-circle.mjs
import { readFileSync } from 'node:fs';
import { PARSE, merge } from '../api/_jobs.js';
import { choose, closedOf, monthly, slim, words } from '../api/_jobsCircle.js';
import { chatBody, jobsChatTick, jobsMorning } from '../api/_jobsPush.js';
let n = 0; const ok = (c, m, x) => { if (!c) { console.error('✗', m, x ?? ''); process.exit(1); } n++; console.log('✓', m); };
const S = JSON.parse(readFileSync(new URL('./jobs-samples.json', import.meta.url), 'utf8')), now = Date.now(), at = Math.floor(now / 1000) - 3600;
const sal = (a, cur = 'CZK', per = 'month') => ({ a, b: 0, cur, per });
const j = (i, cat, o = {}) => ({ id: `cz:${i}`, s: 'cz', t: `T${i}`, c: `F${i}`, g: 'Brno', u: 'https://up.gov.cz/x', at, ex: 0, x: 'y', l: 'cs', cat: [cat], d: [], f: { abroad: true }, sal: sal(60000 + i), ...o });
const C = ['welder', 'plumber', 'electrician', 'driver', 'cook', 'cleaner'];
ok(monthly(sal(50000)) === 2000 && monthly(sal(20, 'EUR', 'hour')) === 3360 && monthly(undefined) === 0 && monthly(sal(5, 'XXX')) === 0, 'pays are compared as euros a month');
const base = C.map((c, i) => j(i, c)), five = choose('europe', [...base, j(9, 'welder')], [], now);
ok(five.length >= 4 && five.length <= 5 && new Set(five.map((x) => x.cat[0])).size === five.length, 'at most five, every one another trade', five.map((x) => x.cat[0]));
ok(five.every((x, i) => !i || monthly(x.sal) <= monthly(five[i - 1].sal)), 'the best paid first');
const no = (o, m) => ok(!choose('europe', [j(1, 'welder', o)], [], now).length, `not chosen: ${m}`);
no({ sal: undefined }, 'without a pay'); no({ sal: sal(20000) }, 'a small pay'); no({ sal: sal(900000) }, 'an unbelievable pay'); no({ h: 'alcohol' }, 'forbidden'); no({ d: ['bank'] }, 'doubtful'); no({ c: 'FTMO s.r.o.' }, 'speculation'); no({ at: at - 50 * 86400 }, 'an old ad'); no({ ex: at + 86400 }, 'one that closes tomorrow'); no({ s: 'himalayas' }, 'remote in the European digest');
const used = [{ ...j(1, 'plumber'), cat: 'plumber', day: new Date(now - 6 * 864e5).toISOString().slice(0, 10), kind: 'europe' }];
ok(!choose('europe', base, used, now).some((x) => x.id === 'cz:1') && !choose('europe', [j(77, 'plumber', { t: 'T1', c: 'F1' })], used, now).length, 'nothing twice, not even under another number');
ok(!('ml' in slim(j(1, 'cook', { ml: 'sealed' }))) && slim(j(1, 'cook', { ml: 'sealed' })).m === 1 && !('m' in slim(j(1, 'cook'))), 'the address of an employer is not kept, only a mark');
const far = merge([PARSE.himalayas(S.himalayas), PARSE.jobicy(S.jobicy), PARSE.fourday(S.fourday), PARSE.remotive(S.remotive)]).rows.map((x) => ({ ...x, at, ex: 0 })), r = choose('remote', far, [], now);
ok(r.every((x) => !x.h && !x.d.length && monthly(x.sal) >= 700), `remote, of real answers: ${r.length}`);
{ const h = (i, t, cat, a, per = 'year') => ({ ...j(i, cat), id: `h:${i}`, s: 'himalayas', g: '', t, sal: sal(a, 'USD', per) }), one = (...x) => choose('remote', [h(...x)], [], now).length;
  ok(!one(1, '$6K Monthly Customer Service Agent', 'support', 60000) && !one(2, 'Appointment Setter | OTE', 'admin', 50000) && !one(3, 'Chief Technology Officer (CTO)', 'dev', 120000) && !one(4, 'Support Agent', 'support', 200000) && one(5, 'Support Agent', 'support', 40000) === 1 && one(6, 'Backend Engineer', 'dev', 150000) === 1, 'remote: no lures in the title, no directors, no unbelievable pay for the trade');
  const two = [{ ...h(7, 'Backend Engineer', 'dev', 150000), c: 'Big' }, { ...h(8, 'Frontend Engineer', 'dev', 90000), c: 'Other' }]; ok(choose('remote', two, [{ ...h(9, 'Old', 'tester', 9), c: 'Big', cat: 'tester', kind: 'remote', day: new Date(now).toISOString().slice(0, 10) }], now)[0].c === 'Other', 'one firm does not come every day'); }
const w = words('europe', five); ok(w.card.t.includes(`${five.length} ваканси`) && !/[а-яё]/i.test(w.en) && !/[а-яё]/i.test(w.card.t_en + w.card.s_en) && w.card.jobs.rows.length === five.length && w.body.includes('в месяц'), 'the words in two languages', w.en);
ok(words('remote', [1, 2].map((i) => j(i, C[i]))).card.t.startsWith('2 удалёнки') && words('europe', [j(1, 'cook')]).card.t.startsWith('1 вакансия'), 'the numbers are declined');
const rows = [j(1, 'cook'), j(2, 'cook'), j(3, 'cook', { ex: 1 }), { ...j(4, 'cook'), id: 'h:4', s: 'himalayas', u: 'https://himalayas.app/a' }, { ...j(5, 'cook'), id: 'h:5', s: 'himalayas', u: 'https://evil.example/a' }], asked = [];
const off = await closedOf(rows, { now, list: async () => ['cz:2'], page: async (u) => { asked.push(u); return 404; } });
ok([...off].sort().join() === 'cz:2,cz:3,h:4' && asked.length === 1, 'closed: gone from the list, past its day, its page gone; a strange address is not opened', [...off]);
ok((await closedOf(rows.slice(0, 2), { now, list: async () => { throw new Error('down'); } })).size === 0 && (await closedOf([rows[3]], { now, page: async () => 503 })).size === 0, 'a list or a page that does not answer closes nothing');
// the morning message of who asked in the circle: the digests of the last day, as chosen
const pd = Math.floor((now - 14 * 36e5) / 1000), dig = [...['cook', 'welder', 'driver', 'cleaner', 'plumber', 'electrician'].map((c, i) => ({ ...j(i, c), pd, f: { abroad: i < 4, house: i === 0 } })), { ...j(8, 'cook'), id: 'h:8', s: 'himalayas', pd, f: {} }, { ...j(9, 'cook'), pd: pd - 86400 }];
const a = (r, e, o = {}) => ({ dg: { r, e }, langs: [], five: true, ...o }), ids = (b) => (b?.rows || []).map((x) => x.id);
ok(ids(chatBody(dig, a(true, false), now, 5)).join() === 'h:8', '«Удалёнка» alone; yesterday’s digest does not come again');
ok(ids(chatBody(dig, a(false, true), now, 5)).length === 5 && !chatBody(dig, a(false, false), now, 5), '«Европа»: up to five');
ok(chatBody(dig, a(false, true, { oa: true }), now, 5).n === 4 && ids(chatBody(dig, a(true, true, { oh: true }), now, 5)).sort().join() === 'cz:0,h:8', '«берут не из ЕС» and «с жильём» concern only work on site');
{ const q = [], put = []; const r = await jobsChatTick(async (f, x) => (f === 'lm_job_chat_due' ? [{ uid: 'u', day: 'd', at: now, a: a(true, true) }] : put.push(x)), 's', now, async (u) => { q.push(u); return dig; }); ok(r === '1 sent' && q.join() === 'set=circle' && put[0].p_body.rows.length === 5, 'the chat «Работа» reads only the circle and gets five', [r, q]); }
{ const m = await jobsMorning({ jobs: { a: a(true, true), c: 1 }, lang: 'ru' }, 'd', now, now, [], async () => dig); ok(m.title === '7 свежих вакансий для тебя' && m.url.endsWith('go=jobchat'), 'the notification opens the chat', m); }
console.log(`all ${n} ok`);
