// «Хаким отвечает за Круг» (29.12.2026): when a check is due, what it means, the line of the digest, the screen's picture and the week.
// No network, no database. Run: node tests/unit-circle-watch.mjs
process.env.TZ = 'UTC';
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '  ✓' : '  ✗ FAIL', m, c || x === undefined ? '' : JSON.stringify(x)); };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const W = await import('../api/_circle_watch.js');
const at = (s) => new Date(`2026-12-${s}:00+01:00`); // Amsterdam, winter
const P = (ms = 1200, x = {}) => ({ ok: true, ms, note: 'ok', ...x }), F = (title, note = 'n') => ({ ok: false, ms: 0, title, note });
const parts = (x = {}) => ({ msg: P(), circ: P(600), feed: P(1900, { kb: 100, pic: 200 }), call: P(800), ...x });
const run = (s, lvl = 'ok', p = parts(), whole = true, x = {}) => ({ id: +at(s), at: at(s).toISOString(), day: `2026-12-${s.slice(0, 2)}`, whole, lvl, title: '', data: { parts: p, ...x } });
const view = (x = {}) => ({ today: '2026-12-29', alarm: {}, last: null, full: null, runs: [], hits: {}, since: null, ...x });

console.log('when');
const D = (v, s) => W.due(view(v), at(s)), y = run('28T06:30');
ok(D({}, '29T06:30') === 'full' && D({ full: y, last: y }, '29T06:30') === 'full' && D({ full: y, last: y }, '29T06:15') === '', 'the full one at 06:30');
const t = run('29T06:30'); ok(D({ full: t, last: t }, '29T06:45') === '' && D({ full: t, last: t }, '29T06:27') === '', 'once a day');
ok(D({ full: y, last: y }, '29T09:00') === 'full', 'missed in the night of the server: later in the morning'); ok(D({ full: run('29T06:30', 'none'), last: run('29T06:30', 'none') }, '29T06:45') === 'full', 'the check itself did not run: again');
ok(D({ full: t, last: t }, '29T10:27') === 'short' && D({ full: t, last: t }, '29T10:42') === '' && D({ full: t, last: t }, '29T10:28') === '', 'a short one every hour');
const o = run('29T10:27', 'once', parts(), false); ok(D({ full: t, last: o }, '29T10:42') === 'again' && D({ full: t, last: o }, '29T10:30') === '', 'a quarter after a failure');
ok(D({ full: t, last: run('29T10:42', 'bad', parts(), false), alarm: { msg: 'x' } }, '29T10:57') === 'again', 'every quarter while it is broken');

console.log('what it means');
const J = (v, p, whole = true, now = '29T06:42') => W.judge(view(v), p, whole, at(now)), no = F('Сообщения не доходят');
ok(J({}, parts()).lvl === 'ok', 'all is well'); let j = J({ last: y }, parts({ msg: no })); ok(j.lvl === 'once' && !Object.keys(j.alarm).length, 'the first failure is no alarm', j);
j = J({ last: run('29T06:30', 'once', parts({ msg: no })) }, parts({ msg: no })); ok(j.lvl === 'bad' && j.alarm.msg && j.sub === 'Остальное работает.', 'the second is', j);
j = J({ last: run('29T04:30', 'once', parts({ msg: no })) }, parts({ msg: no })); ok(j.lvl === 'once', 'two failures far apart are not two in a row', j);
j = J({ last: run('29T06:30', 'once', parts({ msg: no })) }, parts({ feed: F('Лента не открывается') })); ok(j.lvl === 'once', 'another part failed: also the first time');
j = J({ last: run('29T06:30', 'once', parts({ msg: F('Голосовые не доходят') })) }, parts({ msg: F('Голосовые не доходят') })); ok(j.lvl === 'bad' && !j.alarm.msg, 'a voice message is not for the night', j);
j = J({ alarm: { call: 'x' }, last: run('29T06:30', 'bad') }, parts()); ok(j.back[0] === 'call' && !j.alarm.call, 'works again');
const wk = ['22', '23', '24', '25', '26'].map((d) => run(`${d}T06:30`));
ok(W.usual(view({ runs: wk }), 'feed') === 1900 && W.usual(view({ runs: wk.slice(3) }), 'feed') === 0, 'what is usual: not before three checks');
ok(W.isSlow(6100, 1900) && !W.isSlow(5000, 1900) && !W.isSlow(900, 200) && !W.isSlow(6000, 0), 'slow = three times and more than 1.5 s');
j = J({ runs: wk, last: y }, parts({ feed: P(6100, { slow: true, kb: 110, pic: 4000 }) })); ok(j.lvl === 'warn' && j.title === 'Лента открывается медленно' && /фото/.test(j.found.t) && /4000 КБ, обычно около 200/.test(j.found.p), 'slow, and why: heavy photos', j);
ok(/тяжелее/.test(J({ runs: wk }, parts({ feed: P(6100, { slow: true, kb: 900, pic: 200 }) })).found.t) && /вся база/.test(J({ runs: wk }, parts({ msg: P(9000, { slow: true }), circ: P(9000, { slow: true }), feed: P(9000, { slow: true }) })).found.t) && /сам запрос/.test(J({ runs: wk }, parts({ circ: P(6000, { slow: true }) })).found.t), 'other reasons');
const H = (lost, was = 5) => ({ '2026-12-28': { open: 200, lost }, ...Object.fromEntries(['22', '23', '24', '25', '26'].map((d) => [`2026-12-${d}`, { open: 200, lost: was }])) });
const few = H(30); delete few['2026-12-22']; ok(J({ hits: few }, parts()).lvl === 'ok', 'four days of numbers are not «usual» yet');
ok(J({ hits: H(30) }, parts()).title === 'Чат чаще теряет связь у людей' && J({ hits: H(8) }, parts()).lvl === 'ok' && J({ hits: H(30, 20) }, parts()).lvl === 'ok' && J({ hits: { '2026-12-28': { open: 200, lost: 50 } } }, parts()).lvl === 'ok', 'people: only when clearly more often than the week before');

console.log('the digest');
const L = (v, d = '2026-12-29') => W.circleLine(view(v), d);
ok(L({ full: t, last: t }) === 'Круг: всё работает, сообщение дошло за 1,2 секунды.', 'well', L({ full: t, last: t }));
ok(L({ full: y, last: y }) === '' && L({}) === '', 'no check today: no line');
const s = run('29T06:30', 'warn', parts({ feed: P(6000, { slow: true, was: 2000 }) }), true, { sub: 'Остальное работает.' }); ok(L({ full: s, last: s }) === 'Круг: Лента открывается 6 секунд, вчера было 2. Остальное работает.', 'slow', L({ full: s, last: s }));
const b = { ...run('29T07:42', 'bad', parts({ msg: no }), false), title: 'Сообщения не доходят' }; ok(L({ full: t, last: b }) === 'Круг: сообщения не доходят.', 'broken after the morning check', L({ full: t, last: b }));
ok(/не получилось/.test(L({ full: run('29T06:30', 'none') })), 'the check did not run: it says so');
ok(/ 1 секунду\./.test(L({ full: run('29T06:30', 'ok', parts({ msg: P(1000) })) })) && / 0,3 секунды\./.test(L({ full: run('29T06:30', 'ok', parts({ msg: P(300) })) })), 'the words of the seconds');

console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
