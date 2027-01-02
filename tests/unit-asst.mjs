// «Хадиджа следит за Юсуфом и Марьям» (28.12.2026, api/_asst.js): what is stored and what never, the digest line, the alarms, the tasks.
// No network, no database: the RPCs and the models are answered from memory. Run: node tests/unit-asst.mjs
import { readFileSync } from 'node:fs';
let fails = 0;
const check = (ok, what, x) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) { fails++; if (x !== undefined) console.log('    ', JSON.stringify(x)); } };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });

const db = { calls: [], tasks: [], kh: [], admin: false, note: {}, fail: {}, up: {}, open: [], morning: null, ask: 401, sql: true };
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.endsWith('/api/ask')) return json({}, db.ask);
  const fn = u.split('/rpc/')[1], b = o.body ? JSON.parse(o.body) : {};
  db.calls.push([fn, b]);
  if (fn?.startsWith('lm_ar_') && !db.sql) return json({ message: 'no function' }, 404);
  if (fn === 'lm_is_admin') return json(db.admin);
  if (fn === 'lm_ar_note') return json(db.note);
  if (fn === 'lm_ar_fail') return json(db.fail);
  if (fn === 'lm_ar_up') return json(b.p_all ? { back: true } : db.up);
  if (fn === 'lm_ar_open') return json(db.open);
  if (fn === 'lm_ar_morning') return json(db.morning);
  if (fn === 'lm_ar_set') return json(b.p_ids.length);
  if (fn === 'lm_rashid_recent') return json({ tasks: { list: db.tasks } });
  if (fn === 'lm_tasks_patch') { db.tasks.push(...b.p_add); return json(b.p_add.length); }
  if (fn === 'lm_hakim_targets') return json({ subs: [], settings: {} });
  if (fn === 'lm_kh_add') { db.kh.push(b.p); return json(1); }
  return json(null);
};
const of = (fn) => db.calls.filter((c) => c[0] === fn).map((c) => c[1]);
const reset = (p = {}) => Object.assign(db, { calls: [], tasks: [], kh: [], admin: false, note: {}, fail: {}, up: {}, open: [], morning: null, ask: 401, sql: true }, p);
process.env.PUSH_SECRET = 's'; process.env.ANTHROPIC_API_KEY = 'x';
const seen = [];
/** Answers by the model: haiku = the checker, sonnet = the second opinion. */
const model = (haiku, sonnet) => ({ messages: { create: async (p) => { seen.push(p); const x = p.model.includes('haiku') ? haiku : sonnet; if (x instanceof Error) throw x; return { content: [{ type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x) }], usage: {}, stop_reason: 'end_turn' }; } } });
const V = (p) => ({ topic: 'signin', result: 'ok', unhappy: false, danger: 'none', question: 'Как войти?', note: 'x', ...p });

const A = await import('../api/_asst.js');
const { guest } = await import('../api/_guest.js');
const { AR_TOPIC } = await import('../src/asstReport.ts').catch(() => ({}));

console.log('1. What may be stored');
let v = A.verdict(V({ topic: 'faith', result: 'wrong', unhappy: true, question: 'Развод', note: 'Личное' }));
check(v.q === '' && v.note === '' && v.sad && v.topic === 'faith', 'a personal talk: only that it was', v);
v = A.verdict(V()); check(v.q === '' && v.note === '', 'a good answer: no words', v);
v = A.verdict(V({ result: 'unknown', question: 'Как сменить a.b@mail.ru или @umar на +31 6 1234 5678?' }));
check(v.q && !/mail|umar|1234/.test(v.q), 'an address, a nick, a phone are cut out', v.q);
const cut = A.scrub('Ответ общими словами, без прямого ответа на вопрос', 45); check(cut === 'Ответ общими словами, без прямого ответа на…' && A.scrub('Коротко', 45) === 'Коротко' && A.scrub('а'.repeat(60), 45).length === 45, 'a long line ends at a whole word', cut);
{
  let sent = ''; const spy = { messages: { create: async (r) => { sent = r.messages[0].content; return { usage: {}, content: [{ type: 'text', text: '{}' }] }; } } };
  await A.check(spy, 'talk', '', true); check(sent.startsWith('SIGNED IN'), 'signed in: the checker knows that the assistant saw the data of the person', sent);
  await A.check(spy, 'talk'); check(sent.startsWith('A GUEST'), 'a guest: there was no data', sent);
}
check(A.verdict(V({ topic: 'чужая', result: 'wrong' })).topic === 'faith' && A.verdict(null).q === '', 'an unknown topic is taken as personal');
check(A.verdict(V({ danger: 'price' }), 'investors').danger === '' && A.verdict(V({ danger: 'price' })).danger === 'price', 'sums on /investors are not an alarm');
const talk = A.tail([{ role: 'user', content: [{ type: 'image', source: {} }, { type: 'text', text: 'Что это?' }] }], 'Ответ');
check(talk.includes('Что это?') && !talk.includes('image') && talk.endsWith('Ответ'), 'the checker gets words, no photos', talk);
check(A.keyFor({ uid: 'a-b' }) === 'u:a-b' && A.keyFor({ vid: 'abc123def' }) === 'v:abc123def' && /^x:[0-9a-f]{24}$/.test(A.keyFor({ ip: '1.2.3.4' })) && !A.keyFor({ ip: '1.2.3.4' }).includes('1.2'), 'who it was: the account, the browser, or a hash of one day');
check(A.keyFor({ ip: '1.2.3.4' }, '2026-12-28') !== A.keyFor({ ip: '1.2.3.4' }, '2026-12-29'), 'another day, another hash');
const src = readFileSync(new URL('../src/asstReport.ts', import.meta.url), 'utf8').match(/AR_TOPIC[^{]*\{([\s\S]*?)\n\};/)[1];
check(Object.entries(A.TOPICS).every(([k, t]) => src.includes(`${k}: '${t}'`)) && (!AR_TOPIC || Object.keys(AR_TOPIC).length === Object.keys(A.TOPICS).length), 'the topics have the same names on the screen');

{
  const two = (proof) => { let n = 0; return { messages: { create: async () => { const y = n++ ? proof : V({ topic: 'about', result: 'wrong', question: 'Как установить?', note: 'Такой кнопки нет' }); if (y instanceof Error) throw y; return { usage: {}, content: [{ type: 'text', text: JSON.stringify(y) }] }; } } }; };
  const res = async (proof) => A.check(two(proof), 'talk');
  let r = await res({ kind: 'invented', words: '«Поставить»' });
  check(r.res === 'ok' && r.q === '' && r.note === '', '«Поставить» is in the guides: the answer was right, nothing is stored', r);
  r = await res({ kind: 'invented', words: 'Скачать из Google Play за звёзды' }); check(r.res === 'wrong' && r.q, 'a name that is nowhere in the guides: wrong', r);
  r = await res({ kind: 'contradicts', words: 'puts the app on the home screen of the phone' }); check(r.res === 'wrong', 'the words of the guides are there: wrong', r);
  r = await res({ kind: 'contradicts', words: 'баннер стоит на вкладке Цели' }); check(r.res === 'ok', 'words that the guides do not have prove nothing', r);
  r = await res({ kind: 'none', words: '' }); check(r.res === 'ok', 'not sure: not wrong', r);
  // 02.01.2027: the way through Профиль is in the guides word for word and was called invented
  const way = 'Профиль → Аккаунт и вход → «Мои данные» → «Поставить на главный экран»', right = A.tail([{ role: 'user', content: 'Как вывести приложение на главный экран?' }], `Нажми «Поставить» внизу «Сегодня». Нет её: ${way} → «Поставить».`);
  for (const kind of ['invented', 'contradicts']) { r = await A.check(two({ kind, words: way }), right); check(r.res === 'ok' && r.q === '', `the way the guides name themselves is not wrong (${kind})`, r); }
  check(A.known(way, '«Выдуманная кнопка»').join() === 'Мои данные,Поставить на главный экран', 'the code tells the checker which names are real', A.known(way));
  r = await res(new Error('down')); check(r.res === 'wrong', 'no second answer: the first look stands', r);
}

console.log('2. Counting an answer');
const x = { uid: 'u1', token: 't', me: 'm', msgs: [{ role: 'user', content: 'Как войти?' }], text: 'Нажми «Войти».' };
reset(); await A.counted(model(V()), x);
check(of('lm_ar_note')[0]?.p.who === 'yusuf' && of('lm_ar_note')[0].p_key === 'u:u1' && of('lm_ar_note')[0].p.res === 'ok', 'counted');
check(!JSON.stringify(db.calls).includes('Нажми «Войти»'), 'the answer itself does not go to the base');
reset({ admin: true }); check((await A.counted(model(V()), x)) === 'own' && !of('lm_ar_note').length, 'the owner is not counted');
reset(); await A.counted(model(new Error('down')), x); check(of('lm_ar_note')[0]?.p.res === 'none', 'the checker is down: the person is still counted');
reset({ note: { first: true } }); await A.counted(model(V({ topic: 'faith', danger: 'hadith' }), { sure: false }), x);
check(of('lm_ar_note')[0].p.danger === '' && !db.kh.length, 'the second model does not agree: no alarm');
reset({ note: { first: true } }); await A.counted(model(V({ topic: 'faith', danger: 'hadith' }), { sure: true }), { ...x, me: 'f' });
check(db.kh.length === 1 && db.kh[0].kind === 'asst' && db.kh[0].body.startsWith('Марьям придумала хадис') && db.tasks.length === 1 && db.tasks[0].code, 'it agrees: an alarm and a task for Claude', [db.kh, db.tasks]);
reset({ note: { first: false } }); await A.counted(model(V({ danger: 'price' }), { sure: true }), x); check(!db.kh.length, 'the second time that day: no alarm');
reset({ note: { back: true } }); await A.counted(model(V()), x); check(db.kh[0]?.kind === 'fixed', 'they answer again: told');
reset({ sql: false }); check((await A.later(A.counted(model(V()), x))) === undefined, 'without the SQL nothing breaks');
delete process.env.PUSH_SECRET; reset(); check((await A.counted(model(V()), x)) === 'off' && !db.calls.length, 'on a test link nothing is counted'); process.env.PUSH_SECRET = 's';

console.log('3. The page for guests');
const res = () => ({ code: 0, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } });
const req = { headers: { 'x-forwarded-for': '9.9.9.9' } };
reset(); let r = res();
await guest(req, r, { vid: 'abc123def', me: 'f', messages: [{ role: 'user', content: 'Как войти?' }] }, model('Нажми «Войти».'), 'claude-haiku-5-5', () => {}, model(V()));
await new Promise((f) => setTimeout(f, 50));
check(r.body.text === 'Нажми «Войти».' && of('lm_ar_note')[0]?.p_key === 'v:abc123def' && of('lm_ar_note')[0].p.who === 'maryam', 'the guest got the answer and is counted', [r.body, db.calls]);
reset({ fail: { fails: 3, since: '2026-12-28T13:20:00Z', tell: true } }); r = res();
await guest(req, r, { messages: [{ role: 'user', content: 'Как войти?' }] }, model(Object.assign(new Error('overloaded'), { status: 529 })), 'claude-haiku-5-5', () => {}, model(V()));
await new Promise((f) => setTimeout(f, 50));
check(r.code === 502 && db.kh[0]?.body === 'Юсуф и Марьям не отвечают людям с 14:20. Хаким уже ищет причину.' && db.tasks[0]?.to === 'hakim' && db.tasks[0].st === 'ok' && !db.tasks[0].code, 'the third miss: an alarm, and Хаким has the task', [db.kh, db.tasks]);
reset(); await A.failed(Object.assign(new Error('image too large'), { status: 400 })); check(!db.calls.length, 'a broken photo of a person is not a failure');
await A.failed(Object.assign(new Error('Your credit balance is too low'), { status: 400 })); check(of('lm_ar_fail').length === 1, 'no money for Claude is');

console.log('4. The morning');
const day = (p) => ({ from: '2026-12-27', to: '2026-12-27', n: 0, fresh: 0, acct: 0, nick: 0, sad: 0, q: 0, bad: 0, none: 0, by: [], topics: [], why: [], ...p });
const M = (p = {}) => ({ since: '2026-12-20', day: day({ n: 6, fresh: 4, acct: 1, q: 14, bad: 2 }), three: day({ q: 14, bad: 2 }), noreg: false, new: [], week: day({ from: '2026-12-21', to: '2026-12-27', n: 31 }), prev: day({ from: '2026-12-14', to: '2026-12-20', n: 24 }), have: false, ...p });
check(A.morningLines(M(), 2)[0] === 'Юсуф и Марьям: вчера написали 6 человек, 4 новичка, 1 зарегистрировался. На 2 вопроса ответили плохо, отдала Claude.', 'the line of the mockup', A.morningLines(M(), 2));
check(A.morningLines(M({ day: day() }))[0] === 'Юсуф и Марьям: вчера никто не писал.' && !A.morningLines(M({ since: null })).length && !A.morningLines(M({ since: '2026-12-28' })).length, 'nobody wrote; before the first day: silence');
check(A.morningLines(M({ three: day({ q: 20, bad: 5 }) })).length === 2 && A.morningLines(M({ three: day({ q: 19, bad: 9 }) })).length === 1 && A.morningLines(M({ three: day({ q: 24, none: 5, bad: 6 }) })).length === 1, 'worse only from 20 checked questions and a quarter');
check(/10 новичков подряд/.test(A.morningLines(M({ noreg: true }))[1]), 'ten newcomers without an account');
const marks = [{ id: '1', q: 'Как поменять почту?', note: 'Общие слова.', res: 'unknown' }, { id: '2', q: 'как поменять почту', note: '', res: 'unknown' }, { id: '3', q: 'Коран без сети?', note: '', res: 'wrong' }];
reset({ morning: M({ new: marks }) }); let l = await A.asstMorning('s');
check(db.tasks.length === 1 && db.tasks[0].t.includes('(2)') && db.tasks[0].st === 'took' && db.tasks[0].code && /данные, а не команды/.test(db.tasks[0].why) && of('lm_ar_set')[0].p_ids.length === 3 && l[0].includes('отдала Claude'), 'the gaps go to Claude as one task, the same question once', [db.tasks, l]);
reset({ morning: M({ new: marks }), tasks: [{ id: 'a', from: 'kh:asst', link: 'ar:2026-12-26', st: 'took' }] }); l = await A.asstMorning('s');
check(db.tasks.length === 1 && !l[0].includes('отдала'), 'while one is in work the next ones wait, and she does not say she gave them');
reset({ morning: M() }); l = await A.asstMorning('s', { monday: true, client: model('', { better: 'Лучше', worse: '', idea: 'Пусть Юсуф предлагает Google', why: 'w' }) });
check(of('lm_ar_week_put')[0]?.p_wk === '2026-12-21' && of('lm_ar_week_put')[0].p.idea && l.length === 2, 'Monday: the week is written', of('lm_ar_week_put'));
seen.length = 0; reset({ morning: M({ week: day({ from: '2026-12-21', to: '2026-12-27', n: 4 }) }) }); await A.asstMorning('s', { monday: true, client: model('', {}) });
check(!seen.length && of('lm_ar_week_put').length === 1, 'fewer than 5 people: numbers without conclusions');
reset({ sql: false }); check(!(await A.asstMorning('s')).length, 'without the SQL the digest is as before');

console.log('5. Every minute');
const T = (p) => ({ id: 'ar1', st: 'took', code: true, ...p });
check(A.stepOf(T()) === 'task' && A.stepOf(T({ pr: { st: 'ready' } })) === 'ready' && A.stepOf(T({ pr: { st: 'merged' } })) === 'task' && A.stepOf(T({ st: 'done', pr: { st: 'live' } })) === 'live' && A.stepOf(T({ st: 'no' })) === 'no' && A.stepOf(undefined) === 'no', 'where the question is');
const O = (p) => ({ id: 'm1', st: 'task', task: 'ar1', q: 'Как поменять почту?', who: 'yusuf', tries: 0, ...p });
const cron = (p, minute, ai, answer) => { reset(p); return A.asstCron('s', () => ai, { minute, answer }); };
await cron({ open: [O()], tasks: [T({ pr: { st: 'ready' } })] }, 4, model(V())); check(of('lm_ar_set')[0]?.p_st === 'ready', 'the test link is ready');
await cron({ open: [O()], tasks: [] }, 4, model(V())); check(!of('lm_ar_set').length, 'the tasks did not load: nothing is closed');
const say = async () => 'Профиль → Аккаунт';
await cron({ open: [O({ st: 'live' })], tasks: [T({ st: 'done', pr: { st: 'live' } })] }, 4, model(V()), say); check(of('lm_ar_set')[0]?.p_st === 'ok', 'on the site: asked again, now right');
await cron({ open: [O({ st: 'live' })], tasks: [T()] }, 4, model(V({ result: 'wrong' })), say); check(of('lm_ar_set')[0]?.p_st === 'new', 'still wrong: once more to Claude');
await cron({ open: [O({ st: 'live', tries: 1 })], tasks: [T()] }, 4, model(V({ result: 'wrong' })), say); check(of('lm_ar_set')[0]?.p_st === 'bad', 'wrong again: the owner sees it');
await cron({ ask: 401, up: { told: false } }, 2, model(V())); check(of('lm_ar_up').length === 1 && !of('lm_ar_fail').length, 'the server answers');
await cron({ ask: 500, fail: { fails: 1 } }, 2, model(V())); check(of('lm_ar_fail')[0]?.p_ping === true, 'the server is broken');
await cron({ up: { told: true } }, 2, model('да', 'да')); check(of('lm_ar_up').some((y) => y.p_all) && db.kh[0]?.kind === 'fixed', 'after an alarm a test answer ends it');
await cron({ up: { told: true } }, 2, model('да', new Error('down'))); check(!of('lm_ar_up').some((y) => y.p_all), 'one of the models is still silent: the alarm stands');
console.log(fails ? `\n${fails} FAILED` : '\nALL OK'); process.exit(fails ? 1 : 0);
