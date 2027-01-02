// «Работа» (30.12.2026): the answers of the platforms become our rows, what is not allowed is hidden with its reason.
// tests/jobs-samples.json are real answers of 30.12.2026, shortened. Run: node tests/unit-jobs.mjs
import { readFileSync } from 'node:fs';
import { PARSE, eachRecord, merge, noContacts, parseNo, jobsHealth } from '../api/_jobs.js';
import { mailIn, seal, unseal } from '../api/_jobsmail.js';
import { W } from '../api/_jobwords.js';
import { CATS, GROUPS, LANDS, LANGS, SOON, catsOf, catsOfIsco, findCats, fitOf, fits, judge, landName, needsLang, needsOf, saysOf, shapeOf } from '../src/jobsRules.js';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } n++; console.log('✓', m); };
const S = JSON.parse(readFileSync(new URL('./jobs-samples.json', import.meta.url), 'utf8'));

const L = { himalayas: PARSE.himalayas(S.himalayas), jobicy: PARSE.jobicy(S.jobicy), fourday: PARSE.fourday(S.fourday), remotive: PARSE.remotive(S.remotive), se: PARSE.se(S.se, 'plumber'), be: PARSE.be(S.be, 'plumber'), cz: S.cz.polozky.map((x) => PARSE.cz(x, { 'Obec/567850': ['Ústí nad Labem'] }, 25)), lv: PARSE.lv(S.lv).filter(Boolean) };
for (const [k, v] of Object.entries(L)) ok(v.length && v.every((x) => x && x.t && x.u.startsWith('https://') && x.at > 1.7e9 && x.s === k), `${k}: ${v.length} объявл. со ссылкой и датой`);
ok(L.himalayas[0].sal.per === 'hour' && L.himalayas[0].ty === 'contract', 'Himalayas: ставка в час, контракт');
ok(L.jobicy.some((x) => x.h === 'adult') && L.jobicy.some((x) => x.d.includes('insurance')), 'Jobicy: «ИИ-подруги» скрыты, страхование помечено');
ok(L.se[0].cat[0] === 'plumber' && L.se[0].l === 'sv', 'Швеция: сантехник, язык объявления шведский');

ok(L.be.every((x) => x.cat[0] === 'plumber' && x.l === 'fr' && x.u.includes('leforem.be')) && L.lv.some((x) => x.cat[0] === 'cook'), 'Бельгия: сантехник, французский, ссылка на Le Forem; Латвия: повар');
{ const [a, b, c] = L.cz; ok(a.cat.includes('welder') && a.f.abroad && a.l === 'cs' && a.g === 'Ústí nad Labem' && !b.f.abroad && b.cat[0] === 'plumber' && c.f.house, 'Чехия: сварщик, берут не из ЕС, город; у второго отметки нет; у третьего жильё');
  ok(a.sal.a === 24900 && !a.sal.b && a.sal.cur === 'CZK' && a.sal.e[0] === 1000 && a.u.endsWith('/67216856'), 'Чехия: «от 24 900 Kč», примерно 1000 €, ссылка на само объявление');
  ok(a.x.includes('Svařování') && !/Novotn|600 000|@|Kontakt/.test(JSON.stringify(L.cz)), 'Чехия: имя, телефон и почта человека не показаны'); }
ok(L.cz.every((x) => x.ml && unseal(x.ml) === 'x@example.cz') && !L.be.some((x) => x.ml) && !L.lv.some((x) => x.ml) && L.cz[0].ml !== L.cz[1].ml, 'почта для отклика: только запечатанной, открывает её наш сервер');
{ const d = structuredClone(S.se); d.hits[0].application_details = { email: 'jobb@example.se' }; d.hits[0].application_contacts = [{ email: 'anna@example.se' }]; const [a, b] = PARSE.se(d, 'plumber'); ok(unseal(a.ml) === 'jobb@example.se' && !b?.ml, 'Швеция: почта для откликов, а не почта «вопросы к Анне»'); }
{ const now = Date.now(), D = 864e5, t = seal('a@b.cz', now / 1000 + 86400, now); ok(unseal(t, now + 30 * D) === 'a@b.cz' && !unseal(t, now + 32 * D) && !unseal(`${t.slice(0, -2)}AA`) && !unseal('') && !unseal(null) && !seal('нет', 0), 'через 30 дней после закрытия вакансии адрес не открывается, чужая печать тоже'); }
ok(mailIn('Jan Novák <jan@firma.cz>; b@c.cz') === 'jan@firma.cz' && !mailIn('a@b.cz?bcc=x@y.zz') && !mailIn('a@b') && !mailIn('noreply@b.cz'), 'в письмо попадает только чистый адрес');
ok(noContacts('Nabízíme byt. Volejte 605 123 456! Ptejte se: Eva Malá. Praxe 2 roky.', ['Mal']).trim() === 'Nabízíme byt. Praxe 2 roky.', 'контакты уходят предложением, остальное на месте');
{ const got = [], text = Buffer.from('{"polozky":[{"a":"}{\\"","b":{"c":1}},{"a":"Ž"}]}'); await eachRecord([...text].map((x) => Buffer.from([x])), (x) => got.push(x)); ok(got.length === 2 && got[0].a === '}{"' && got[0].b.c === 1 && got[1].a === 'Ž', 'большой файл читается по кусочкам, даже по одному байту'); }

const wwr = PARSE.wwr(`<rss><channel><item><media:content url="x"/><title>Acme &amp;amp; Co: Product Designer</title><region>Anywhere in the World</region><category>Design</category><type>Contract</type><description>&lt;p&gt;Flexible hours, prayer room.&lt;/p&gt;</description><pubDate>Tue, 29 Dec 2026 10:00:00 +0000</pubDate><guid>https://weworkremotely.com/remote-jobs/acme-product-designer</guid><link>https://weworkremotely.com/remote-jobs/acme-product-designer?utm=1</link></item></channel></rss>`)[0];
ok(wwr.t === 'Product Designer' && wwr.c.startsWith('Acme') && wwr.f.pray && wwr.f.flex && wwr.cat[0] === 'design' && !wwr.u.includes('?'), 'We Work Remotely: RSS, фирма и должность, молитвенная комната');
const rok = PARSE.remoteok([{ legal: 'x' }, { id: 1, position: 'Casino Manager', company: 'Itâ\u0080\u0099s', url: 'https://remoteok.com/remote-jobs/1', date: '2026-12-29T00:00:00Z', tags: [], description: 'online casino' }, { id: 2, position: 'Writer', company: 'B', url: 'https://evil.example/1', date: '2026-12-29T00:00:00Z' }]);
ok(rok[0].h === 'gambling' && rok[0].c === 'It’s' && rok[1] === null, 'Remote OK: казино скрыто, буквы целые, чужая ссылка не проходит');

const e = (uuid, status, title, at) => ({ id: uuid, date_modified: at, _feed_entry: { uuid, status, title, businessName: 'Rør AS', municipal: 'OSLO' } });
const no = parseNo([{ items: [e('aaaaaaaa', 'ACTIVE', 'Rørlegger søkes', '2026-12-28T10:00:00Z'), e('bbbbbbbb', 'ACTIVE', 'Tømrer', '2026-12-28T11:00:00Z')] }, { items: [e('aaaaaaaa', 'INACTIVE', 'Rørlegger søkes', '2026-12-29T10:00:00Z'), e('cccccccc', 'ACTIVE', 'Førsteamanuensis', '2026-12-29T10:00:00Z')] }]);
ok(no.length === 1 && no[0].cat[0] === 'carpenter' && no[0].g === 'Oslo', 'Норвегия: закрытое убрано, профессия узнана');

const now = Date.parse('2026-12-30T08:00:00Z');
const m = merge([[...L.jobicy, ...L.jobicy], L.se, [wwr, { ...wwr, id: 'x:2', s: 'jobicy' }], [{ ...wwr, id: 'x:3', t: 'Old', ex: 1 }]], now);
ok(m.rows.filter((x) => x.t === 'Product Designer').length === 1 && !m.rows.some((x) => x.t === 'Old' || x.h), 'Повторы склеены, закрытые убраны');
ok(m.hid.length && m.hid.every((x) => x.h && !x.x), 'Скрытые отдельно, с причиной');

ok(!judge('Chef d’équipe en couverture', '').doubt.length && !judge("Chef(fe) d'équipe toiture", '').doubt.length && judge('Chef de partie', '').doubt.includes('bar') && judge('Head Chef', '').doubt.includes('bar'), 'бригадир кровельщиков не повар');
const hide = (t, x = '') => judge(t, x).hide;
for (const [t, x, w] of [['Bartender', '', 'alcohol'], ['Marketing Manager · PayNow', 'We are a buy now, pay later company', 'interest'], ['Кредитный специалист', '', 'interest'], ['Оператор', 'Внести депозит 500 рублей, страховой взнос', 'scam'], ['Reviewer', 'Write positive reviews for hotels', 'fake'], ['Support · SlotsX', 'iGaming leader', 'gambling'], ['Djurskötare · Grisfarm AB', '', 'pork'], ['Pizzabagare', '', ''], ['Barman', '', 'alcohol'], ['Sládek · Pivovar Samson', '', 'alcohol'], ['Ošetřovatel prasat', '', 'pork'], ['Úklid', 'Místo výkonu: Pivovarská č.p. 3, Vinařice', ''], ['Řidič', 'Výhody: bezúročné půjčky, 13. plat', ''], ['Finanční poradce', 'Nabízíme hypotéky', 'interest'], ['Barista', 'coffee house', ''], ['Barnskötare', '', ''], ['Повар', 'Халяль-кафе', ''], ['Software Engineer', `${'We build maps. '.repeat(40)} Perks: beer on Fridays, casino night`, ''], ['Marketing Specialist', 'We sell children books. Health insurance is covered.', '']]) ok(hide(t, x) === w, `${t}: ${w || 'видно'}`);
ok(!judge('Designer', 'Benefits: health insurance, dental').doubt.includes('insurance'), 'Медстраховка сотрудника не помечает вакансию');
ok(judge('Kock · Restaurang Oslo', '').doubt.includes('bar') && !judge('VVS-montör', 'Du är en bra chef').doubt.length, 'Повару подсказка про алкоголь и свинину, сантехнику нет');

{ const a = shapeOf('tr', { title: 'Сантехник', what: 'Ремонт', need: '- права B\n- опыт' }), b = shapeOf('tr', { what: 'x', need: '["a","b"]', give: [{ pay: '30' }] }), c = shapeOf('prep', { q: '[{"q":"Why?","tip":"t"}]' });
  { const f = shapeOf('form', { why: 'I fit.' }); ok(f.why === 'I fit.' && f.letter === '' && shapeOf('form', { letter: 'x' }) === null, 'ответы для формы: без главного не показываем'); }
  ok(a.need.join() === 'права B,опыт' && a.give.length === 0 && a.how === '' && b.need.length === 2 && b.give[0] === '30' && c.q[0].q === 'Why?' && shapeOf('tr', { title: 'x' }) === null && shapeOf('check', { halal_why: 'x' }).ask.length === 0, 'ответ модели другого вида не роняет экран'); }
ok(!catsOf('Chip Design & EDA Expert').includes('design') && !catsOf('English to Slovak UI & Marketing Linguist').includes('design') && catsOf('Senior Product Designer')[0] === 'design', 'чипы и CAD не попадают в «Дизайн»');
ok(!/\(\?<[!=]/.test(readFileSync(new URL('../src/jobsRules.js', import.meta.url), 'utf8')), 'нет выражений, на которых не откроется старый iPhone');
ok(catsOf('умею делать отопление, сантехнику, ещё сварка').join() === 'plumber,welder' && catsOf('вожу грузовик, водитель')[0] === 'driver' && catsOf('I translate texts')[0] === 'texts', 'Профессия узнаётся из своих слов');
ok(CATS.filter((c) => c.hand).length >= 50 && CATS.every((c) => GROUPS.some((g) => g[0] === c.g)) && CATS.filter((c) => c.hand).every((c) => W[c.id]?.se && W[c.id].be && W[c.id].lv && c.isco), 'Рабочих профессий не меньше 50, у каждой группа и слова всех стран');
ok(new Set(CATS.map((c) => c.id)).size === CATS.length && new Set(LANGS.map((l) => l[0])).size === LANGS.length && LANGS.length >= 50, 'Без повторов; языков не меньше 50');
ok(findCats('варю трубы').includes('welder') && findCats('водопроводчик')[0] === 'plumber' && findCats('xyzq').length === 0 && catsOfIsco('72121').includes('welder'), 'Поиск профессии своими словами и по чешскому коду');
ok(Object.keys(LANDS).join() === 'be,cz,lv,se' && !Object.keys(SOON).some((c) => LANDS[c]) && landName('no')[0] === 'Норвегия', 'Страны: есть и подключаем, старая Норвегия в сохранённом не ломает экран');
ok(fits('Europe', 'nl') && fits('', 'kz') && fits('Worldwide', 'xx') && !fits('USA', 'nl') && fits('Italy, Portugal, Netherlands', 'nl') && !fits('Australia', 'us') && fits('EMEA', 'eg'), 'Удалёнка подходит стране');
ok(needsLang('Korean Quality Control', ['ru', 'en']) && !needsLang('English to Russian linguist', ['ru', 'en']) && needsLang('German Support', ['en']), 'Чужой язык в названии');
ok(!saysOf('We respect every faith').pray, 'О намазе только то, что сказано');

const said = [], real = globalThis.fetch;
globalThis.fetch = async (u) => (String(u).includes('jobtechdev') ? new Response(JSON.stringify(S.se)) : new Response('no', { status: 503 }));
await jobsHealth(async (k, l, r, x) => said.push([k, x.title]), async (k) => said.push([k, 'ok']), Date.parse('2026-12-30T08:10:00Z'));
globalThis.fetch = real;
ok(said.some((x) => x[0] === 'jobs:jobicy' && x[1].includes('молчит')) && said.some((x) => x[0] === 'jobs:se' && x[1] === 'ok'), 'Хаким замечает, что площадка молчит');
{ const seen = []; globalThis.fetch = async (u) => (String(u).includes('jobtechdev') ? new Response(JSON.stringify(S.se)) : new Response('no', { status: String(u).includes('arbetsformedlingen.se/') ? 404 : 503 }));
  await jobsHealth(async (k) => seen.push(k), async () => {}, Date.parse('2026-12-30T08:10:00Z')); globalThis.fetch = real;
  ok(seen.includes('jobs:se:page') && !said.some((x) => x[0] === 'jobs:se:page' && x[1] !== 'ok'), 'Хаким замечает, что объявления не открываются; защита от роботов не тревога'); }
ok(L.cz[0].u.startsWith('https://up.gov.cz/volna-mista-v-cr#/volna-mista-detail/'), 'Чехия: объявления на новом адресе');

// шаг 2 (01.01.2027): «Подходишь ли ты», утреннее уведомление, собеседование
ok(needsOf('Požadujeme svářečský průkaz a praxe nutná.').join() === 'exp,weld' && needsOf('Permis: B.').join() === 'b' && needsOf('Permis: CE.').join() === 'ce' && needsOf('Řidičský průkaz sk. B, průkaz na VZV').join() === 'b,lift' && needsOf('CE-körkort och truckkort').join() === 'ce,lift' && !needsOf('Dobrý kolektiv, vlastní doprava, praxe výhodou').length, 'Документы и опыт узнаны словами страны');
const me = { how: ['near', 'remote'], cats: ['welder'], cc: 'uz', langs: ['ru'], lands: ['cz'], lv: {}, visa: true, house: true, pray: true, juma: false, part: false, hijab: false };
const J1 = { id: 'cz:1', s: 'cz', t: 'Svářeči', c: 'X', g: 'Brno', r: 0, ty: 'full', sal: null, cat: ['welder'], u: '', at: Date.parse('2027-01-02T05:00:00Z') / 1000, ex: 0, x: '', f: { abroad: true }, d: [], l: 'cs', n: ['weld'] };
const F = fitOf(J1, me), F2 = fitOf(J1, me, ['weld']), kk = (l, k) => l.filter((x) => x.k === k).map((x) => x.id).join();
ok(kk(F, 'yes') === 'cat,abroad' && kk(F, 'ask') === 'house,lang0,pray' && kk(F, 'need') === 'paper' && kk(F2, 'yes') === 'cat,abroad,paper', '«Подходишь ли ты»: да, спроси, нужно; «У меня есть» считается');
ok(fitOf({ ...J1, lg: ['cs'] }, { ...me, langs: ['cs'], lv: { cs: 1 } }).some((x) => x.id === 'lang' && x.k === 'need'), 'Немного языка ещё не «Да», если язык требуют');
const P = await import('../api/_jobsPush.js'), { events, quietText } = await import('../api/push-tick.js');
const at = Date.parse('2027-01-02T07:30:00Z'), day = '2027-01-02', prefs = { lang: 'ru', tz: 'Europe/Amsterdam', lat: 52, lng: 5, jobs: { a: me } };
const rows = [J1, { ...J1, id: 'cz:2', t: 'Svářeč CO2' }, { ...J1, id: 'cz:3', g: 'Praha', f: {} }, { ...J1, id: 'cz:4', g: 'Plzeň', at: at / 1000 - 90000 }, { ...J1, id: 'cz:5', g: 'Zlín', cat: ['cook'] }];
let asked = [];
const src = async (q) => { asked.push(q); return rows; };
const got = await P.jobsMorning(prefs, day, at, at + 60000, [], src);
ok(got.title === '3 свежие вакансии для тебя' && got.body === 'Сварщик. Чехия. Берут не из ЕС: 2.' && got.url === '/app/?go=jobs' && asked.includes('set=cz&cat=welder'), `Утро: ${got.title}. ${got.body}`);
ok((await P.jobsMorning({ ...prefs, lang: 'en' }, day, at, at, [], src)).body === 'Welder. Czechia. 2 take people from outside the EU.', 'Утро по-английски');
asked = [];
ok(await P.jobsMorning(prefs, day, at, at - 1, [], src) === null && await P.jobsMorning(prefs, day, at, at + 16 * 60000, [], src) === null && await P.jobsMorning(prefs, day, at, at, [got.key], src) === null && await P.jobsMorning({ ...prefs, jobs: null }, day, at, at, [], src) === null && !asked.length, 'Не чаще раза в день, только в своё время и только если просили');
ok((await P.jobsMorning(prefs, day, at, at, [], async () => [])).skip === true, 'Нет свежих: молчим');
const err = console.error; console.error = () => {}; ok(await P.jobsMorning(prefs, day, at, at, [], async () => { throw new Error('x'); }) === null, 'Площадки молчат: спросим через минуту'); console.error = err;
ok(P.isFresh({ at: Date.parse('2027-01-01') / 1000 }, at) && !P.isFresh({ at: Date.parse('2027-01-02') / 1000 }, at) && !P.isFresh({ at: Date.parse('2026-12-31') / 1000 }, at), 'Площадка даёт только день: каждый день один раз');
ok(P.wishOf({ jobs: { a: { how: 'x', cats: ['constructor', 5], lands: null } } }) === null, 'Чужие данные не ломают');
ok((await P.jobsMorning({ ...prefs, jobs: { a: me, c: 1 } }, day, at, at, [], src)).url === '/app/?go=jobchat', 'Чат включён: уведомление открывает чат');
{ const b = P.chatBody([{ ...J1, id: 'cz:9', g: 'Brno 9', f: {}, sal: undefined, salt: '' }, ...rows, { ...J1, id: 'cz:8', g: 'Olomouc' }], me, at); ok(b.k === 'day' && b.n === 5 && b.rows.length === 3 && !b.rows.some((j) => j.id === 'cz:9' || j.id === 'cz:5') && P.chatBody([rows[3]], me, at) === null, 'Чат: три лучших из свежих, без свежих сообщения нет'); }
{ const calls = [], rpc = async (f, a) => { calls.push([f, a]); return f === 'lm_job_chat_due' ? [{ uid: 'u', a: me, day, at }, { uid: 'v', a: {}, day, at }] : true; };
  ok(await P.jobsChatTick(rpc, 's', at, src) === '1 sent' && calls.length === 3 && calls.find((c) => c[1].p_uid === 'u')[1].p_body.n === 3 && calls.find((c) => c[1].p_uid === 'v')[1].p_body === null, 'Чат: сообщение тому, у кого утро, пустая анкета отмечена без сообщения');
  calls.length = 0; console.error = () => {}; await P.jobsChatTick(rpc, 's', at, async () => { throw new Error('x'); }); console.error = err; ok(!calls.some((c) => c[1].p_uid === 'u'), 'Чат: площадки молчат, день не отмечен, спросим через минуту');
  ok(await P.jobsChatTick(async () => { throw new Error('rpc lm_job_chat_due 404'); }, 's', at, src) === '', 'Чат: SQL ещё не запущен, молчим'); }
const w = Date.parse('2027-01-03T09:00:00Z'), ta = Date.parse('2027-01-02T17:00:00Z'), ev = (now) => events({ ...prefs, prayers: [], jobs: { t: [{ at: ta, w, g: 'Сварщик, Brno' }] } }, now).list.filter((e) => e.tag === 'jobs-talk');
ok(ev(ta).length === 1 && ev(ta)[0].at === ta && ev(ta)[0].title === 'Завтра в 10:00 разговор о работе' && ev(ta)[0].body === 'Сварщик, Brno. Повторим вопросы?' && !ev(w).length, 'Накануне собеседования одно напоминание');
ok(!/работ|Сварщ/i.test(JSON.stringify(quietText({ quiet: true }, ev(ta)[0]))), 'Тихий режим: на экране телефона ни слова о работе');
// «Поделиться» one vacancy (01.01.2027)
{ const { sharedAd } = await import('../src/jobsRules.js'), { jobWords } = await import('../api/_svc.js'), S = (o) => sharedAd((k) => o[k]);
  const c = S({ v: 'cz:123', w: 'welder', u: 'https://up.gov.cz/volna-mista-v-cr#/volna-mista-detail/123' }), h = S({ v: 'himalayas:acme/jobs/dev-1', w: 'dev', u: 'https://himalayas.app/companies/acme/jobs/dev-1' });
  ok(c.q.join() === 'set=cz&cat=welder,set=circle' && c.url.endsWith('/123') && h.q.join() === 'set=remote,set=circle' && h.url, 'Ссылка на вакансию: где искать');
  ok(S({ v: 'cz:1', u: 'https://evil.example/' }).url === '' && S({ v: 'cz:1', u: 'javascript:alert(1)' }).url === '' && S({ v: 'cz:1', u: 'https://up.gov.cz.evil.example/' }).url === '' && !S({ v: 'xx:1' }) && !S({ v: 'constructor:1' }) && !S({ v: 'cz:<b>' }) && !S({}) && S({ v: 'cz:1', w: 'toString' }).cat === '', 'Чужой адрес и чужие слова не проходят');
  ok(jobWords({ ...J1, s: 'cz', l: 'cs', cat: ['welder'], g: 'Praha', f: { abroad: true }, sal: { a: 75000, b: 85000, cur: 'CZK', per: 'month' } }, 'ru').join('|').replace(/\s/g, ' ') === 'Сварщик|Praha, Чехия · 75 000–85 000 Kč в месяц · берут не из ЕС', 'Слова под ссылкой'); }
// «Компании рядом» (01.01.2027)
const FM = await import('../src/jobsFirms.js'), { HOMES } = await import('../src/jobsRules.js');
ok(CATS.every((c) => FM.KINDS_OF[c.id] && FM.kindsOf([c.id]).every((k) => FM.KINDS[k]) && FM.kindsOf([c.id]).at(-1) === 'office') && Object.values(FM.KINDS).every((k) => k.n.length === 2 && k.q.length === 4 && k.q.every(Boolean)), 'У каждой профессии есть, что искать на карте');
ok(HOMES.every(([c]) => FM.talkOf(c).includes('en') && FM.sayOf(c).t && FM.sayOf(c).w.length === 2 && FM.talkOf(c).every((l) => LANGS.some((x) => x[0] === l))), 'Для каждой страны анкеты: язык письма, фраза для звонка, слова на сайте');
ok(FM.queryOf('weld', 'nl') === 'lasbedrijf' && FM.queryOf('weld', 'uz') === 'сварочные работы' && FM.queryOf('weld', 'be') === 'welding company' && FM.sayOf('uz').l === 'uz' && FM.sayOf('kg').l === 'ru', 'Ищем словами страны');
ok(!Object.values(FM.KINDS).some((k) => judge(k.n.join(' '), '').hide || judge(k.q.join(' '), '').hide), 'Среди видов компаний нет запретного');
{ let asked; const client = { messages: { create: async (x) => { asked = x; return { content: [{ type: 'tool_use', name: 'save_ask', input: { note: '', subject: 'Lasser zoekt werk', letter: 'Goedendag', gloss: 'Добрый день' } }], usage: {} }; } } }, { jobsAi } = await import('../api/_jobs.js');
  const call = async (b) => { const r = { status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, setHeader() {} }; await jobsAi(r, { kind: 'ask', lang: 'ru', ...b }, client); return r; };
  await call({ me: '6 лет сварщик, есть права B', to: 'nl', job: 'Welder', vac: 'Lasser MIG/MAG' }); ok(/<vacancy>Lasser MIG\/MAG<\/vacancy>/.test(JSON.stringify(asked.messages)) && /Do not name the company/.test(JSON.stringify(asked.messages)), 'Письмо на вакансию с сайта компании');
  const a = await call({ me: '6 лет сварщик, есть права B', to: 'nl', job: 'Welder', city: 'Роттердам' }), m = JSON.stringify(asked.messages);
  ok(a.code === 200 && a.body.out.subject === 'Lasser zoekt werk' && /Language of the letter: Dutch/.test(m) && /never name a company/.test(m) && !/<ad>/.test(m) && (await call({ me: 'мало' })).code === 400, 'Письмо компании: на языке страны, без названия компании'); }
console.log(`\n${n} проверок`);
