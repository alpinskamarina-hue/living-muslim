// «Хаким следит за приложением» (29.12.2026): when the robot is sent, what its answer means, the line of the digest, the week, and that
// the words it looks for are still in the sources. No network, no database. Run: node tests/unit-app-watch.mjs
process.env.TZ = 'UTC';
import { readFileSync, readdirSync } from 'node:fs';
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '  ✓' : '  ✗ FAIL', m, c || x === undefined ? '' : JSON.stringify(x)); };
const W = await import('../api/_app_watch.js'), R = await import('../scripts/app-watch.mjs');
const at = (s) => new Date(`2026-12-${s}:00+01:00`), iso = (s) => at(s).toISOString();
const P = (t, ms = 900, x = {}) => ({ t, ok: true, ms, note: 'ok', at: iso('29T06:34'), ...x }), F = (t, note = 'Открылась главная', x = {}) => ({ t, ok: false, ms: 0, note, ...x });
const parts = (x = {}) => ({ today: P('Сегодня'), services: P('Страница «Сервисы»'), 's:zakat': P('Закят'), 's:azkar': P('Азкары'), 's:quran': P('Коран'), 's:basket': P('Корзина', 2100), 's:food': P('Питание'), 'c:sira': P('Сира'), ...x });
const run = (s, lvl = 'ok', x = {}, whole = true) => ({ at: iso(s), day: `2026-12-${s.slice(0, 2)}`, whole, lvl, title: '', data: { ms: { 's:basket': 2000, 's:zakat': 800 }, bad: {}, slow: [], ...x } });

console.log('when');
const y = run('28T06:34'), t = run('29T06:34'), D = (v, s) => W.due({ alarm: {}, cur: {}, last: null, full: null, ...v }, at(s));
ok(D({}, '29T06:30') === 'full' && D({ full: y, last: y }, '29T06:30') === 'full' && D({ full: y, last: y }, '29T06:29') === '', 'the full one at 06:30');
ok(D({ full: t, last: t }, '29T06:40') === '' && D({ full: y, last: y }, '29T09:03') === 'full', 'once a day, later if it was missed');
ok(D({ full: run('29T06:34', 'none'), last: run('29T06:34', 'none') }, '29T06:40') === '' && D({ full: run('29T06:34', 'none'), last: run('29T06:34', 'none') }, '29T06:50') === 'full', 'the robot did not run: again a quarter later');
ok(D({ full: t, last: t }, '29T10:20') === 'short' && D({ full: t, last: t }, '29T10:21') === '', 'a short one every hour');
ok(D({ full: t, last: t, lvl: 'once' }, '29T06:48') === 'again' && D({ full: t, last: t, lvl: 'once' }, '29T06:40') === '', 'a quarter after a failure');
ok(D({ full: t, last: run('29T10:20', 'bad'), alarm: { today: 'x' } }, '29T10:35') === 'again' && D({ full: t, last: t, lvl: 'bad' }, '29T10:20') === 'again' && D({ full: t, last: t, lvl: 'bad' }, '29T10:35') === '', 'while broken: every quarter; what is not urgent every hour');

console.log('what it means');
const J = (v, p, mode = 'full', now = '29T06:34', x = {}) => W.judge({ alarm: {}, cur: {}, runs: [y], ...v }, { mode, parts: p, shelves: [{ id: 'a', t: 'A', l: ['zakat'] }], ...x }, at(now));
const pic = { 's:zakat': 'data:image/jpeg;base64,AAAA' };
let j = J({}, parts()); ok(j.cur.lvl === 'ok' && !j.fresh.length && j.run.data.ms['s:zakat'] === 900, 'all is well');
const one = J({}, parts({ 's:zakat': F('Закят') }), 'full', '29T06:34', { shots: pic });
ok(one.cur.lvl === 'once' && !one.fresh.length && one.cur.title === '«Закят» не открывается' && one.cur.shots['s:zakat'], 'the first failure wakes nobody', one.cur);
const two = J({ cur: one.cur, alarm: one.alarm }, { today: P('Сегодня'), 's:zakat': F('Закят') }, 'again', '29T06:50');
ok(two.fresh[0] === 's:zakat' && two.cur.lvl === 'bad' && two.cur.sub === 'Остальное работает, сервисов 4 из 5.' && two.cur.found.t === '«Закят»: открылась главная' && two.cur.found.p === 'Проверил дважды, в 06:34 и в 06:50. Вчера всё было хорошо.' && two.cur.parts['s:quran'].ok && two.cur.shelves.length === 1, 'the second does; the rest is kept from the morning', two.cur);
const three = J({ cur: two.cur, alarm: two.alarm }, { 's:zakat': F('Закят') }, 'again', '29T07:06'); ok(!three.fresh.length && three.cur.parts['s:zakat'].n === 3 && three.cur.parts['s:zakat'].since === iso('29T06:34'), 'told once');
const four = J({ cur: three.cur, alarm: three.alarm }, { 's:zakat': P('Закят') }, 'again', '29T07:20'); ok(four.back[0] === 's:zakat' && !Object.keys(four.alarm).length && four.cur.lvl === 'ok' && !Object.keys(four.cur.shots).length, 'works again', four);
ok(J({ cur: one.cur }, { 's:zakat': F('Закят') }, 'again', '29T09:00').cur.lvl === 'once', 'far apart is not in a row');
const odd = J({ cur: J({}, parts({ 's:zakat': F('Закят', 'На экране не те слова, что обычно', { odd: true }) })).cur }, { 's:zakat': F('Закят', 'На экране не те слова, что обычно', { odd: true }) }, 'again', '29T06:50');
ok(odd.cur.lvl === 'bad' && !odd.fresh.length && /не те слова/.test(odd.cur.title), 'only other words: for the morning, not for the night', odd.cur);
const link = J({ cur: J({}, parts({ 's:zakat': F('Закят', 'Открылась главная', { link: '/zakat' }) })).cur }, { 's:zakat': F('Закят', 'Открылась главная', { link: '/zakat' }) }, 'again', '29T06:50'); ok(link.cur.found.t === 'По ссылке /zakat: открылась главная' && link.fresh.length === 1, 'its own address', link.cur.found);
ok(J({ cur: J({}, parts({ 's:azkar': F('Азкары') })).cur }, {}, 'again', '29T06:50').cur.title === '«Азкары» не открываются', 'many');
const allBad = Object.fromEntries(Object.entries(parts()).map(([k, p]) => [k, F(p.t, 'Сайт не ответил')])), a1 = J({}, allBad), a2 = J({ cur: a1.cur }, allBad, 'full', '29T06:50'); ok(a2.cur.title === 'Приложение не открывается' && a2.cur.sub === '' && a2.fresh.length === 7, 'everything', a2.cur);
const wk = ['22', '23', '24', '25'].map((d) => run(`${d}T06:34`));
const s = J({ runs: wk }, parts({ 's:basket': P('Корзина', 6100) })); ok(s.cur.lvl === 'warn' && s.cur.title === '«Корзина» открывается медленно' && s.cur.parts['s:basket'].was === 2000 && s.run.data.slow[0] === 's:basket', 'three times slower than usual', s.cur);
ok(W.usual({ runs: wk.slice(2) }, 's:basket') === 0 && !W.isSlow(1400, 200) && !W.isSlow(5000, 2000), 'what is usual: not before three checks');
ok(!J({ alarm: { 's:old': iso('28T10:00') }, cur: { parts: { 's:old': F('Старый') } } }, parts()).alarm['s:old'], 'a service taken off the shelves is not broken for ever');
ok(!J({}, parts({ 's:zakat': F('Закят') }), 'full', '29T06:34', { shots: { 's:zakat': 'javascript:1' } }).cur.shots['s:zakat'], 'a picture is only a picture');

console.log('the digest');
const L = (cur, full = t) => W.appLine({ full, cur }, '2026-12-29');
ok(L(j.cur) === 'Приложение: всё открывается, сервисов 5 из 5. Медленнее всех «Корзина», 2,1 секунды.', 'well', L(j.cur));
ok(L(two.cur) === 'Приложение: «Закят» не открывается. Остальное работает.', 'broken', L(two.cur)); ok(L(a2.cur) === 'Приложение: не открывается.', 'everything', L(a2.cur));
ok(L(s.cur) === 'Приложение: «Корзина» открывается 6,1 секунды, обычно 2 секунды. Остальное работает.', 'slow', L(s.cur));
ok(/с первого раза, перепроверяю/.test(L(one.cur)) && L(j.cur, y) === '' && /не получилось/.test(L(j.cur, run('29T06:34', 'none'))), 'once; no check; the robot did not run');

console.log('the robot');
const src = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(tsx?|json|js)$/.test(e.name) && !/en\.ts$/.test(e.name) && src.push(readFileSync(`${d}/${e.name}`, 'utf8')); };
walk('src'); src.push(readFileSync('landing/nikah-section.html', 'utf8')); const all = src.join('\n').replace(/\u00a0/g, ' ');
const store = readFileSync('src/svcStore.ts', 'utf8');
for (const [k, [re]] of Object.entries(R.WANT)) {
  // every alternative of the words must have at least one that is still written somewhere in the app
  const words = re.source.replace(/\\s/g, ' ').split(/\[ \\S\]\*|\||\(|\)/).map((x) => x.trim()).filter((x) => /^[А-Яа-яA-Za-z][А-Яа-яёA-Za-z0-9 ,.:-]{3,}$/.test(x));
  if (words.length && !words.some((w) => all.toLowerCase().includes(w.toLowerCase()))) ok(false, `${k}: none of its words is in the app any more`, words);
  if (!new RegExp(`['\\s{,]${k}['\\s,:\\]]`).test(store)) ok(false, `${k} is not in svcStore.ts`);
}
ok(true, `${Object.keys(R.WANT).length} services have words that are in the app`);
const TOD = 'До Зухра\nСейчас окно после Фаджра\nСегодня\nРазвитие\nЦели';
ok(R.instead(TOD, 'https://x/zakat') === 'Открылась главная' && R.instead(' ', 'https://x/app/') === 'Пустой экран' && R.instead('Найти сервис\nНамаз и Коран\nУчёба и другое', 'https://x/app/') === 'Осталась страница «Сервисы»' && /не те слова/.test(R.instead('Совсем другой экран с другими словами', 'https://x/zakat')), 'what is there instead');

console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
