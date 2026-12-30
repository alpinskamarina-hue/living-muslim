// «Работа» (30.12.2026): the answers of the platforms become our rows, what is not allowed is hidden with its reason.
// tests/jobs-samples.json are real answers of 30.12.2026, shortened. Run: node tests/unit-jobs.mjs
import { readFileSync } from 'node:fs';
import { PARSE, merge, parseNo, jobsHealth } from '../api/_jobs.js';
import { CATS, catsOf, fits, judge, needsLang, saysOf, shapeOf } from '../src/jobsRules.js';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } n++; console.log('✓', m); };
const S = JSON.parse(readFileSync(new URL('./jobs-samples.json', import.meta.url), 'utf8'));

const L = { himalayas: PARSE.himalayas(S.himalayas), jobicy: PARSE.jobicy(S.jobicy), fourday: PARSE.fourday(S.fourday), remotive: PARSE.remotive(S.remotive), se: PARSE.se(S.se, 'plumber') };
for (const [k, v] of Object.entries(L)) ok(v.length && v.every((x) => x && x.t && x.u.startsWith('https://') && x.at > 1.7e9 && x.s === k), `${k}: ${v.length} объявл. со ссылкой и датой`);
ok(L.himalayas[0].sal.per === 'hour' && L.himalayas[0].ty === 'contract', 'Himalayas: ставка в час, контракт');
ok(L.jobicy.some((x) => x.h === 'adult') && L.jobicy.some((x) => x.d.includes('insurance')), 'Jobicy: «ИИ-подруги» скрыты, страхование помечено');
ok(L.se[0].cat[0] === 'plumber' && L.se[0].l === 'sv', 'Швеция: сантехник, язык объявления шведский');

const wwr = PARSE.wwr(`<rss><channel><item><media:content url="x"/><title>Acme &amp;amp; Co: Product Designer</title><region>Anywhere in the World</region><category>Design</category><type>Contract</type><description>&lt;p&gt;Flexible hours, prayer room.&lt;/p&gt;</description><pubDate>Tue, 29 Dec 2026 10:00:00 +0000</pubDate><guid>https://weworkremotely.com/remote-jobs/acme-product-designer</guid><link>https://weworkremotely.com/remote-jobs/acme-product-designer?utm=1</link></item></channel></rss>`)[0];
ok(wwr.t === 'Product Designer' && wwr.c.startsWith('Acme') && wwr.f.pray && wwr.f.flex && wwr.cat[0] === 'design' && !wwr.u.includes('?'), 'We Work Remotely: RSS, фирма и должность, молитвенная комната');
const rok = PARSE.remoteok([{ legal: 'x' }, { id: 1, position: 'Casino Manager', company: 'Itâ\u0080\u0099s', url: 'https://remoteok.com/remote-jobs/1', date: '2026-12-29T00:00:00Z', tags: [], description: 'online casino' }, { id: 2, position: 'Writer', company: 'B', url: 'https://evil.example/1', date: '2026-12-29T00:00:00Z' }]);
ok(rok[0].h === 'gambling' && rok[0].c === 'It’s' && rok[1] === null, 'Remote OK: казино скрыто, буквы целые, чужая ссылка не проходит');

const e = (uuid, status, title, at) => ({ id: uuid, date_modified: at, _feed_entry: { uuid, status, title, businessName: 'Rør AS', municipal: 'OSLO' } });
const no = parseNo([{ items: [e('aaaaaaaa', 'ACTIVE', 'Rørlegger søkes', '2026-12-28T10:00:00Z'), e('bbbbbbbb', 'ACTIVE', 'Tømrer', '2026-12-28T11:00:00Z')] }, { items: [e('aaaaaaaa', 'INACTIVE', 'Rørlegger søkes', '2026-12-29T10:00:00Z'), e('cccccccc', 'ACTIVE', 'Førsteamanuensis', '2026-12-29T10:00:00Z')] }]);
ok(no.length === 1 && no[0].cat[0] === 'builder' && no[0].g === 'Oslo', 'Норвегия: закрытое убрано, профессия узнана');

const now = Date.parse('2026-12-30T08:00:00Z');
const m = merge([[...L.jobicy, ...L.jobicy], L.se, [wwr, { ...wwr, id: 'x:2', s: 'jobicy' }], [{ ...wwr, id: 'x:3', t: 'Old', ex: 1 }]], now);
ok(m.rows.filter((x) => x.t === 'Product Designer').length === 1 && !m.rows.some((x) => x.t === 'Old' || x.h), 'Повторы склеены, закрытые убраны');
ok(m.hid.length && m.hid.every((x) => x.h && !x.x), 'Скрытые отдельно, с причиной');

const hide = (t, x = '') => judge(t, x).hide;
for (const [t, x, w] of [['Bartender', '', 'alcohol'], ['Marketing Manager · PayNow', 'We are a buy now, pay later company', 'interest'], ['Кредитный специалист', '', 'interest'], ['Оператор', 'Внести депозит 500 рублей, страховой взнос', 'scam'], ['Reviewer', 'Write positive reviews for hotels', 'fake'], ['Support · SlotsX', 'iGaming leader', 'gambling'], ['Djurskötare · Grisfarm AB', '', 'pork'], ['Pizzabagare', '', ''], ['Barista', 'coffee house', ''], ['Barnskötare', '', ''], ['Повар', 'Халяль-кафе', ''], ['Software Engineer', `${'We build maps. '.repeat(40)} Perks: beer on Fridays, casino night`, ''], ['Marketing Specialist', 'We sell children books. Health insurance is covered.', '']]) ok(hide(t, x) === w, `${t}: ${w || 'видно'}`);
ok(!judge('Designer', 'Benefits: health insurance, dental').doubt.includes('insurance'), 'Медстраховка сотрудника не помечает вакансию');
ok(judge('Kock · Restaurang Oslo', '').doubt.includes('bar') && !judge('VVS-montör', 'Du är en bra chef').doubt.length, 'Повару подсказка про алкоголь и свинину, сантехнику нет');

{ const a = shapeOf('tr', { title: 'Сантехник', what: 'Ремонт', need: '- права B\n- опыт' }), b = shapeOf('tr', { what: 'x', need: '["a","b"]', give: [{ pay: '30' }] }), c = shapeOf('prep', { q: '[{"q":"Why?","tip":"t"}]' });
  ok(a.need.join() === 'права B,опыт' && a.give.length === 0 && a.how === '' && b.need.length === 2 && b.give[0] === '30' && c.q[0].q === 'Why?' && shapeOf('tr', { title: 'x' }) === null && shapeOf('check', { halal_why: 'x' }).ask.length === 0, 'ответ модели другого вида не роняет экран'); }
ok(!catsOf('Chip Design & EDA Expert').includes('design') && !catsOf('English to Slovak UI & Marketing Linguist').includes('design') && catsOf('Senior Product Designer')[0] === 'design', 'чипы и CAD не попадают в «Дизайн»');
ok(!/\(\?<[!=]/.test(readFileSync(new URL('../src/jobsRules.js', import.meta.url), 'utf8')), 'нет выражений, на которых не откроется старый iPhone');
ok(catsOf('умею делать отопление, сантехнику, ещё сварка').join() === 'plumber,welder' && catsOf('вожу грузовик, водитель')[0] === 'driver' && catsOf('I translate texts')[0] === 'texts', 'Профессия узнаётся из своих слов');
ok(CATS.filter((c) => c.hand).length >= 12 && CATS.filter((c) => c.hand).every((c) => c.se && c.no), 'Рабочих профессий не меньше 12, у каждой слова Швеции и Норвегии');
ok(fits('Europe', 'nl') && fits('', 'kz') && fits('Worldwide', 'xx') && !fits('USA', 'nl') && fits('Italy, Portugal, Netherlands', 'nl') && !fits('Australia', 'us') && fits('EMEA', 'eg'), 'Удалёнка подходит стране');
ok(needsLang('Korean Quality Control', ['ru', 'en']) && !needsLang('English to Russian linguist', ['ru', 'en']) && needsLang('German Support', ['en']), 'Чужой язык в названии');
ok(!saysOf('We respect every faith').pray, 'О намазе только то, что сказано');

const said = [], real = globalThis.fetch;
globalThis.fetch = async (u) => (String(u).includes('jobtechdev') ? new Response(JSON.stringify(S.se)) : new Response('no', { status: 503 }));
await jobsHealth(async (k, l, r, x) => said.push([k, x.title]), async (k) => said.push([k, 'ok']), Date.parse('2026-12-30T08:10:00Z'));
globalThis.fetch = real;
ok(said.some((x) => x[0] === 'jobs:jobicy' && x[1].includes('молчит')) && said.some((x) => x[0] === 'jobs:se' && x[1] === 'ok'), 'Хаким замечает, что площадка молчит');
console.log(`\n${n} проверок`);
