// «Наставник» without a network: the services and their places, the knowledge, the plan (changes, «Отменить», ticks by themselves, the strip,
// one hint a day), the checker and the watch of Хаким. Run: node tests/unit-mentor.mjs (esbuild in node_modules)
import { createRequire } from 'module';
import { mkdtempSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗', m, c ? '' : JSON.stringify(x)); };
const ls = {}; globalThis.localStorage = { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } };
globalThis.location ??= { search: '', pathname: '/app/', hash: '', hostname: 'x', href: 'https://x/app/' };
globalThis.document ??= { documentElement: { lang: 'ru', dataset: {}, classList: { add() {}, remove() {}, toggle() {} } }, addEventListener() {}, querySelector: () => null, cookie: '' };
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const src = (p) => new URL(`../src/${p}`, import.meta.url).pathname;
const r = await esbuild.build({ stdin: { contents: `export * from '${src('mentor.ts')}'; export * from '${src('mentorSvc.ts')}'; export { placeOf } from '${src('voiceSections.ts')}';`, resolveDir: src('') }, bundle: true, format: 'esm', write: false, platform: 'node', external: ['@capacitor/*', 'canvas', 'pdfjs-dist', '*?url'], loader: { '.json': 'json' }, define: { 'import.meta.env': '{}' }, logLevel: 'error' });
const f = mkdtempSync('/tmp/mt-') + '/m.mjs'; writeFileSync(f, r.outputFiles[0].text);
const M = await import(f);
const { M_DIRS, M_OFFER, mPlaces } = await import('../src/mentorDirs.js');
const { M_KNOW, knowText } = await import('../src/mentorKnow.js');

// the services
const gone = mPlaces().filter((p) => !M.placeOf(p));
ok(!gone.length, 'every place of a task exists in the app', gone);
const live = Object.keys(M_DIRS).filter((d) => !M_DIRS[d].legacy);
ok(live.length === 16 && live.every((d) => M.svcOf(d)), '16 services, each known on the phone', live.filter((d) => !M.svcOf(d)));
ok(M_OFFER.every((x) => M.goName(x)), 'each hint has a name for its button');
ok(live.every((d) => M_KNOW[d]?.k?.length && M_KNOW[d].src.length), 'each service has its folder of knowledge with sources', live.filter((d) => !M_KNOW[d]?.src?.length));
ok(knowText(['food']).length > 300 && !knowText(['food']).includes([].concat(M_KNOW.umrah.k)[0].slice(0, 60)), 'only the folders of the chosen services go to the model');
for (const [t, ...want] of [['Хочу в умру и дочитать книгу', 'umrah', 'books'], ['учить арабский и чаще читать Коран', 'arabic', 'quran'], ['хочу похудеть и заниматься спортом', 'food', 'workout'], ['I want to learn English', 'english'], ['бросить курить', 'quit']]) {
  const g = M.guessDirs(t); ok(want.every((d) => g.includes(d)), `«${t}»`, g);
}

// the plan
const D = '2027-01-11', it = (id, dir, p) => ({ id, dir, t: `дело ${id}`, ...p });
const m0 = { on: true, dirs: ['quran', 'azkar', 'books'], min: 30, when: 'fajr', goal: 'g', week: 1, mem: [], days: [{ d: D, items: [it('b', 'books', { at: 'isha', go: 'books', min: 20 }), it('a', 'azkar', { at: 'fajr', go: 'azkar' }), it('q', 'quran', { at: 'fajr', go: 'quran', min: 10 })] }, { d: '2027-01-12', items: [it('q2', 'quran')] }] };
ok(M.inOrder(m0.days[0]).map((x) => x.id).join() === 'a,q,b', 'the day stands by the prayers');
const a = { marks: [], edits: [{ id: 'b', t: 'дело b', day: '2027-01-12' }], add: [{ day: D, dir: 'azkar', t: 'лёгкое', at: 'isha' }], drop: ['q'], remember: ['болеет'], quick: [] };
const x = M.applyAnswer(m0, a, D);
ok(x.l.length === 3 && x.m.days[0].items.map((y) => y.t).join() === 'дело a,лёгкое' && x.m.days[1].items.some((y) => y.id === 'b') && x.m.mem.length === 1, 'one phrase changes several services at once', x);
const done = { ...x.m, days: x.m.days.map((d) => ({ ...d, items: d.items.map((y) => (y.id === 'a' ? { ...y, done: 1 } : y)) })) };
const u = M.undoTo(done, m0.days);
ok(u.days[0].items.length === 3 && u.days[0].items.find((y) => y.id === 'a').done === 1 && u.days[1].items.length === 1, '«Отменить» brings the plan back and keeps what is done');
ok(M.applyAnswer({ ...m0, days: [{ d: D, items: [it('z', 'quran', { done: 1 })] }] }, { ...a, edits: [], add: [], drop: ['z'] }, D).m.days[0].items.length === 1, 'a done task is never taken away');

// ticks by themselves
const S = (p) => ({ version: 1, habits: [], log: {}, prayers: {}, settings: { me: 'm' }, quran: { surah: 18, ayah: 1 }, mentor: m0, ...p });
let s = S(); const first = M.autoTicks(s, D); ok(first?.got.length === 0 && first.m.snap.d === D, 'in the morning only the picture is taken');
s = { ...s, mentor: first.m }; ok(M.autoTicks(s, D) === null, 'nothing done, no tick');
const t1 = M.autoTicks({ ...s, quran: { surah: 18, ayah: 11 } }, D); ok(t1?.got.map((y) => y.id).join() === 'q' && t1.m.days[0].items.find((y) => y.id === 'q').auto, 'ten ayahs read: the tick of the Quran only', t1?.got);
const off = { ...t1.m, days: t1.m.days.map((d) => ({ ...d, items: d.items.map((y) => (y.id === 'q' ? { ...y, done: undefined } : y)) })) };
ok(M.autoTicks({ ...s, quran: { surah: 18, ayah: 11 }, mentor: off }, D) === null, 'a tick the person took off does not come back');
ok(M.autoTicks({ ...S(), mentor: { ...m0, paused: true } }, D) === null, 'on pause nothing happens');

// the strip and the messages
ok(M.stripOf(m0, 'quran', D).now === 'дело q' && M.stripOf(m0, 'food', D) === null && M.stripOf({ ...m0, paused: true }, 'quran', D) === null, 'the line inside a service: only for what it leads');
const hid = { ...m0, dirs: ['quit'], days: [{ d: D, items: [it('k', 'quit', { t: 'твоё решение: курение' })] }] };
ok(!/курен/.test(M.amText(hid, D, 'Али') + M.pmText({ ...hid, days: [{ d: D, items: [{ ...hid.days[0].items[0], done: 1 }] }] }, D)), '«Хочу оставить» is never named in a push');
const fri = S({ mentor: { ...m0, days: [{ d: '2027-01-15', items: [] }] } });
ok(M.hintOf(fri, '2027-01-15', null)?.open === 'khutba' && M.hintOf({ ...fri, settings: { me: 'f' } }, '2027-01-15', null)?.open !== 'khutba' && M.hintOf({ ...fri, mentor: { ...fri.mentor, hints: false } }, '2027-01-15', null) === null, 'one hint for the day; none when switched off');
const rings = M.mentorRings(s, D, () => null); ok(rings.length <= 9 && rings.some((y) => y.k.startsWith('am')), 'at most nine reminders for three days', rings.length);
ok(!M.mentorFacts(S({ nikah: { name: 'секрет' }, cycle: { days: ['x'] }, mentor: { ...m0, dirs: ['nikah'] } }), ['nikah', 'quran'], D).join().includes('секрет'), '«Никах» is not read');

// the checker and Хаким
const C = await import('../api/_mentor_check.js');
const v = C.mtVerdict({ topic: 'personal', result: 'wrong', unhappy: true, danger: 'none', question: 'Болит спина', note: 'x' });
ok(v.q === '' && v.note === '' && v.danger === '' && v.sad, 'the words of a personal talk are emptied by the code');
ok(C.mtVerdict({ topic: 'app', result: 'weak', question: 'Как перенести дело? mail@x.dev', note: 'n' }).q.includes('перенести') && !C.mtVerdict({ topic: 'app', result: 'weak', question: 'Пиши mail@x.dev', note: '' }).q.includes('mail@x.dev'), 'an address is cut out');
ok(C.mtVerdict(null).res === 'none', 'no answer of the checker = not checked');
const day = { from: '2027-01-10', to: '2027-01-10', n: 3, plans: 2, q: 9, bad: 1, none: 0 };
const l = C.mtLines({ since: '2027-01-01', day, three: { q: 30, bad: 10, none: 0 }, probe: { at: 'x', ok: false, plan: false, chat: true, push: true } }, 1);
ok(l.length === 2 && /3 человека, новых планов 2/.test(l[0]) && /отдала Claude/.test(l[0]) && /не составляет планы/.test(l[0]) && /хуже/.test(l[1]), 'the line of Хадиджа', l);
ok(C.mtLines({ since: null, day: { ...day, n: 0 }, probe: {} }).length === 0, 'silent until somebody has started');
const T = (x) => Date.parse(x);
ok(C.probeDue({}, T('2027-01-11T04:52:00Z')) && !C.probeDue({}, T('2027-01-11T09:52:00Z')) && !C.probeDue({ at: '2027-01-11T04:50:00Z', ok: true }, T('2027-01-11T04:55:00Z')) && C.probeDue({ at: '2027-01-11T04:50:00Z', ok: false, bad: 1 }, T('2027-01-11T05:05:00Z')), 'three checks a day, a miss again in 15 minutes');
ok(C.rulesText({ rules: [{ t: 'Будь краток', kind: 'do' }], notes: [], examples: [] }).includes('safety rules above always win') && C.rulesText(null) === '', 'the rules of the owner go in under the safety rules');
const { mentorPushOk } = await import('../api/push-tick.js');
ok(['04:50:01', '12:50:00', '20:50:59', '22:59:30'].every((x) => mentorPushOk(T(`2027-01-11T${x}Z`)) === true), 'the check of the reminders passes when they work');
// a plan of the model in any form it was seen to take, and never an empty week for a person
{
  const { mentorProbe } = await import('../api/_mentor.js');
  const it = [{ dir: 'quran', t: 'Сура 18, аяты 1–10', at: 'fajr', go: 'quran', min: 15 }];
  const week = Array.from({ length: 7 }, () => ({ items: it }));
  const run = async (...plans) => {
    let n = 0; const seen = [];
    const client = { messages: { create: async (p) => {
      // the plan is an answer bound to a schema (02.01.2027: as a tool it came broken), the talk is a tool
      if (p.tools) return { usage: {}, stop_reason: 'tool_use', content: [{ type: 'tool_use', name: p.tools[0].name, input: { text: 'Отдохни.' } }] };
      seen.push(p.output_config.format);
      const days = plans[Math.min(n++, plans.length - 1)];
      return { usage: {}, stop_reason: 'end_turn', content: [{ type: 'text', text: days === 'cut' ? '{"goal":"g","days":[{"items":[{"dir"' : JSON.stringify({ goal: 'g', hello: 'h', review: [], changes: [], days }) }] };
    } } };
    return { got: await mentorProbe(client), plans: seen.length, format: seen[0] };
  };
  for (const [name, days] of Object.entries({ 'a list': week, 'a JSON text': JSON.stringify(week), 'days as lists': week.map((d) => d.items), 'items as text': week.map((d) => ({ items: JSON.stringify(d.items) })), 'one level deeper': { days: week }, 'another key': week.map((d) => ({ d: '2026-12-30', tasks: d.items })) })) {
    const r = await run(days);
    ok(r.got.plan === true && r.plans === 1, `a plan sent as ${name} is read`);
  }
  const again = await run([], week);
  ok(again.got.plan === true && again.plans === 2, 'an empty plan is asked for once more');
  const cut = await run('cut', week);
  ok(cut.got.plan === true && cut.plans === 2, 'a plan cut off in the middle is asked for once more');
  // what the API demands of a schema: every object is closed and names all its fields
  const closed = (x) => (x?.type !== 'object' || (x.additionalProperties === false && Object.keys(x.properties).every((k) => x.required.includes(k)))) && Object.values(x?.properties || {}).concat(x?.items || []).every(closed);
  ok(again.format.type === 'json_schema' && closed(again.format.schema), 'the plan is bound to a closed schema');
  const none = await run([]);
  ok(none.got.plan === false && none.plans === 2, 'still empty: refused, not an empty week');
}
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
