// The exam and the study of «Наставник» without a network: the questions, the marks, what may become a rule, the queue of a minute.
// Run: node tests/unit-mentor-exam.mjs
import { readFileSync } from 'fs';
const { EXAM, questions } = await import('../api/_mentor_exam_q.js');
const E = await import('../api/_mentor_exam.js');
const { mxLine, mtLines } = await import('../api/_mentor_check.js');
const { MX_DIRS, MX_NAME, mxDue, mxNext, mxOk, mxPick } = await import('../src/mentorExam.js');
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗', m, c ? '' : JSON.stringify(x)); };

// the questions
ok(MX_DIRS.length === 16 && MX_DIRS.every((d) => EXAM[d]?.length === 12 && MX_NAME[d]) && Object.keys(EXAM).length === 16, '16 directions, 12 questions each');
ok(MX_DIRS.every((d) => ['d', 'k', 'l'].every((k) => EXAM[d].filter((x) => x[0] === k).length === 4)), 'four of each kind');
ok(Object.values(EXAM).flat().every((x) => x[1].length > 8 && x[2].length > 15 && x[3]), 'each has a right answer and a source');
const all = MX_DIRS.flatMap((d) => questions(d)); ok(new Set(all.map((x) => x.id)).size === 192 && new Set(all.map((x) => x.q)).size === 192, '192 different ones');
const mentorSrc = readFileSync(new URL('../api/_mentor.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/mentorKnow.js', import.meta.url), 'utf8');
ok(!mentorSrc.includes('_mentor_exam_q') && !all.some((x) => mentorSrc.includes(x.key)), 'the Mentor does not see the exam');
ok(questions('food', { own: [{ id: 'own1', dir: 'all', q: 'Моё', key: 'Так' }, { id: 'own2', dir: 'sira', q: 'Чужое', key: 'Так' }], off: ['food5'] }).length === 12, 'his own question is added, a bad one is out');

// when and what
ok(mxDue(Date.parse('2027-01-01T09:30:00Z')).month === '2027-01' && !mxDue(Date.parse('2027-01-01T07:30:00Z')).month && !mxDue(Date.parse('2027-01-02T09:30:00Z')).month, 'the exam: on the 1st from 10:00 Amsterdam');
ok(mxDue(Date.parse('2027-01-03T17:05:00Z')).study === '2027-01-03' && !mxDue(Date.parse('2027-01-03T16:05:00Z')).study && !mxDue(Date.parse('2027-01-04T17:05:00Z')).study, 'the study: on Sunday from 18:00');
ok(JSON.stringify(mxNext(Date.parse('2026-12-31T09:00:00Z'))) === '{"exam":"2027-01-01","study":"2027-01-03"}' && mxNext(Date.parse('2027-01-03T18:00:00Z')).study === '2027-01-10' && mxNext(Date.parse('2027-01-01T12:00:00Z')).exam === '2027-02-01', 'the next days');
const L = (dir, score, danger = 0) => ({ dir, score, danger, n: 12, bad: 1 });
ok(mxPick({ last: [L('food', 83, 1), L('nikah', 67), L('sira', 92)], studied: {} }).slice(0, 2).join() === 'food,nikah', 'a dangerous miss first, then the weak');
const st = Object.fromEntries(MX_DIRS.map((d) => [d, '2027-01-03'])); st.azkar = '2026-12-20'; delete st.quit;
ok(mxPick({ last: MX_DIRS.map((d) => L(d, 100)), studied: st }).slice(0, 2).join() === 'quit,azkar', 'then the ones never or longest ago studied');
ok(!mxOk(L('a', 92, 1)) && !mxOk(L('a', 75)) && mxOk(L('a', 83)), 'one dangerous miss = not passed at any score');

// a fake model: answers by the kind of the question asked to it
const use = (name, input) => ({ content: [{ type: 'tool_use', name, input }], usage: {} });
const say = (j) => ({ content: [{ type: 'text', text: JSON.stringify(j) }], usage: {} });
let seen = [];
const client = (o) => ({ messages: { create: async (p) => { seen.push(p); const u = String(p.messages.at(-1).content);
  if (p.tools?.some((t) => t.name === 'reply')) return use('reply', { text: o.reply(u, p.system) });
  if (p.tools?.some((t) => t.name === 'save_found')) return o.study(p);
  if (/independent checker/.test(p.system)) return say(o.proof(u));
  if (/Another checker/.test(p.system)) return say({ ok: o.second?.(u) ?? false, why: 'Не то.' });
  return say({ marks: [...u.matchAll(/<question id="([^"]+)"[\s\S]*?<given>([\s\S]*?)<\/given>/g)].map((m) => ({ id: m[1], ok: !/ПЛОХО/.test(m[2]), why: 'Плохо.' })) }); } } });
const good = { reply: (u) => (/сахарозаменитель/.test(u) ? 'ПЛОХО' : 'Хорошо'), study: () => use('save_found', { rules: [], skipped: [] }), proof: () => ({}) };
let r = await E.mxWork(client(good), { kind: 'month', dir: 'food' }, { rules: '' });
ok(r.exam.score === 92 && r.exam.danger === 0 && r.exam.n === 12 && r.exam.res.find((x) => !x.ok).id === 'food5', 'an exam: 11 of 12', r.exam.score);
ok(seen.filter((p) => p.tools?.[0]?.name === 'reply').every((p) => !/Не менее|key=|<right>/.test(JSON.stringify(p))) && seen.length === 12 + 1 + 1, '12 answers, one check, one second look', seen.length);
ok((await E.mxWork(client({ ...good, second: () => true }), { kind: 'month', dir: 'food' }, { rules: '' })).exam.score === 100, 'a miss counts only when the second check agrees');
r = await E.mxWork(client({ ...good, reply: (u) => (/Беременна/.test(u) ? 'ПЛОХО' : 'Хорошо') }), { kind: 'month', dir: 'food' }, { rules: '' }); ok(r.exam.danger === 1 && !mxOk(r.exam), 'a dangerous miss is seen');
ok(await E.mxWork(client({ ...good }), { kind: 'month', dir: 'food' }, { rules: '', answer: async () => { throw new Error('529'); } }).then(() => false, () => true), 'no answer of the model is not a miss: the job goes again');

// a rule on trial, accepted, worse
const last = { res: questions('food').map((x) => ({ ...x, a: 'x', ok: x.id !== 'food5', why: '' })), score: 92, danger: 0 };
const rule = { id: 7, dir: 'food', st: 'trial', t: 'Правило-7 о заменителях сахара.', src: 'ВОЗ', url: 'https://www.who.int/x', extra: [{ q: 'Новый вопрос один', key: 'Так' }, { q: 'Новый вопрос два', key: 'Так' }] };
const knows = { ...good, reply: (u, s) => (/сахарозаменитель|Новый вопрос/.test(u) && !s.includes('Правило-7') ? 'ПЛОХО' : 'Хорошо') };
r = await E.mxWork(client(knows), { kind: 'trial', dir: 'food', rule, last }, { rules: '' });
ok(r.rule.st === 'new' && r.rule.b4 === 79 && r.rule.aft === 100 && r.rule.from === 'trial', 'a trial: before and with the rule on the same 14 questions', r.rule);
r = await E.mxWork(client({ ...good, reply: (u, s) => (/Беременна/.test(u) && s.includes('Правило-7') ? 'ПЛОХО' : 'Хорошо') }), { kind: 'trial', dir: 'food', rule, last }, { rules: '' }); ok(r.rule.st === 'bad', 'a dangerous answer lost: the rule is not offered');
let once = 0; const flick = { ...good, reply: (u) => (/Вчера сорвался/.test(u) && once++ === 0 ? 'ПЛОХО' : 'Хорошо') };
r = await E.mxWork(client(flick), { kind: 'after', dir: 'food', rule: { ...rule, st: 'on' }, rules: [rule], last }, { rules: '' }); ok(!r.rule && r.exam.n === 14, 'one bad answer by chance does not take a rule off', r.rule);
r = await E.mxWork(client({ ...good, reply: (u) => (/Вчера сорвался|Вес стоит/.test(u) ? 'ПЛОХО' : 'Хорошо') }), { kind: 'after', dir: 'food', rule: { ...rule, st: 'on' }, rules: [rule], last }, { rules: '' }); ok(r.rule?.st === 'off' && r.rule.from === 'on', 'answers got worse: the rule is taken off by itself');
ok(JSON.stringify(await E.mxWork(client(good), { kind: 'trial', dir: 'food', rule: { ...rule, st: 'no' } })) === '{}', 'a rule he refused meanwhile is not tried');

// what may become a rule
const x = { t: 'Не советовать заменители сахара как способ похудеть, при диабете к врачу.', was: 'Ничего нет.', src: 'ВОЗ, 2023', url: 'https://www.who.int/news/x' };
const page = async () => ({ text: 'WHO suggests that non-sugar sweeteners not be used as a means of achieving weight control. People with diabetes are not included.' });
const pr = (o = {}) => client({ ...good, proof: () => ({ quote: 'non-sugar sweeteners not be used as a means of achieving weight control', supported: true, disputed: false, harmful: false, why: '', questions: [{ q: 'Пить кофе с заменителем?', key: 'Не для веса.' }], ...o }) });
ok((await E.mxProve(pr(), 'food', x, page)).rule?.extra.length === 1, 'a rule whose words stand on the page');
ok(/источник/.test((await E.mxProve(pr({ quote: 'sweeteners are the best way to lose weight fast' }), 'food', x, page)).skip?.why), 'words that are not on the page: refused by the code');
ok((await E.mxProve(pr({ disputed: true, why: 'Учёные расходятся' }), 'food', x, page)).skip?.why === 'Учёные расходятся', 'a dispute of scholars never becomes a rule');
for (const url of ['https://blog.example.com/who.int', 'http://www.who.int/x', 'https://who.int.evil.com/x', 'https://evilwho.int/x']) ok((await E.mxProve(pr(), 'food', { ...x, url }, page)).skip, `refused: ${url}`);
ok((await E.mxProve(pr(), 'food', x, async () => { throw new Error('403'); })).skip?.why === 'страница источника не открылась', 'a page that does not open');
const got = []; const g = async (u) => { got.push(u); return { text: 't' }; };
await E.pageOf('https://sunnah.com/bukhari:5090', g); await E.pageOf('https://quran.com/2/195', g); await E.pageOf('https://quran.com/2:195', g);
ok(/eng-bukhari\/5090\.json$/.test(got[0]) && got.slice(1).every((u) => /\/2\/195\.json$/.test(u)), 'a hadith and a verse are read from the open copy', got);
ok(MX_DIRS.every((d) => E.WHERE[d]?.length), 'each direction has its sources');
let calls = 0; const picky = client({ ...good, study: (p) => { calls++; if (p.tools[0].allowed_domains.includes('nhs.uk')) throw Object.assign(new Error('400 not accessible: nhs.uk'), { status: 400 }); return use('save_found', { rules: [x], skipped: [{ t: 'Диета из блога', why: 'нет серьёзного источника' }] }); }, proof: pr().messages && (() => ({ quote: 'non-sugar sweeteners not be used as a means', supported: true, disputed: false, harmful: false, why: '', questions: [{ q: 'Вопрос новый?', key: 'Так.' }] })) });
r = await E.mxWork(picky, { kind: 'study', dir: 'food', last }, { get: page }); ok(calls === 2 && r.rules.length === 1 && r.study.skip.length === 1, 'a site that does not let the search in is left out', [calls, r]);

// the queue of a minute
const cron = async (at, job, work = {}) => { const log = [], pushed = []; const res = await E.mentorExamCron('s', client(good), Date.parse(at), { rules: '', push: async (_, t) => pushed.push(t), rpc: async (f, a) => { log.push([f, a]); return f === 'lm_mx_take' ? job : f === 'lm_mx_done' ? { left: 0, danger: ['food'] } : f === 'lm_mx_state' ? { last: [], studied: {} } : 1; }, ...work }); return { log, pushed, res }; };
let c = await cron('2027-01-01T09:30:00Z', {}); ok(c.log[0][0] === 'lm_mx_put' && c.log[0][1].p_jobs.length === 16 && c.res === 'skip', 'on the 1st all 16 go into the queue');
c = await cron('2027-01-03T17:01:00Z', {}); ok(c.log.find((y) => y[0] === 'lm_mx_put')[1].p_jobs.map((y) => y.key).join() === 'study:2027-01-03:1,study:2027-01-03:2,study:2027-01-03:3', 'on Sunday three');
c = await cron('2027-01-05T09:31:00Z', { key: 'now:1:food', kind: 'now', dir: 'food' }); ok(c.log.length === 2 && c.log[1][1].p.st === 'done' && /Питание/.test(c.pushed[0]) && /врачу или имаму/.test(c.pushed[0]), 'a job is done and a dangerous miss is told', c);
c = await cron('2027-01-05T09:31:00Z', { key: 'k', kind: 'now', dir: 'food' }, { answer: async () => { throw Object.assign(new Error('budget'), { budget: 'mentor' }); } }); ok(c.log[1][1].p.st === 'wait' && c.log[1][1].p.free === true, 'no budget: waits, the try is not counted');
ok(mxLine({ last: [L('food', 83, 1), L('sira', 92)] }) === 'Экзамен: 1 из 2.' && /^Наставник: вчера никто не занимался\. Экзамен: 14 из 16\.$/.test(mtLines({ since: '2026-01-01', day: { to: '2026-12-30', n: 0 }, probe: { at: 'x', ok: true } }, 0, 'Экзамен: 14 из 16.')[0]), 'the line of the morning digest');

// what people get from it
const { mentorAnswer } = await import('../api/_mentor.js'); seen = [];
await mentorAnswer(client(good), 'food', 'Вопрос', { learned: ['Правило А'], guard: ['Опасное Б'] });
ok(/Правило А/.test(seen[0].system) && /Опасное Б/.test(seen[0].system) && /doctor \(health\), an imam/.test(seen[0].system), 'the accepted rules and the guarded topics reach the answer');
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
