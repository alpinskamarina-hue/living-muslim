// The check 18+ in «Никах»: the decision in code, what goes to the model and to the base (api/_nkage.js), the pushes about calls.
// The base and the model are faked. Run: node tests/unit-nk-age.mjs
import { decide, nkAge } from '../api/_nkage.js';
import { agePush, nkRound } from '../api/_nkdesk.js';
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const X = { face: 'good', live: 'yes', same: 'yes', task1: true, task2: true, age_low: 29, age: 33, age_high: 38 };
const d = (x, o = {}) => decide(x && { ...X, ...x }, { th: 25, age: 34, ...o }).join(':');
ok(d({}) === 'ok:', 'an adult passes');
ok(d({ age: 23, age_low: 19, age_high: 27 }, { age: 24 }) === 'second:young' && d({ age: 23, age_low: 19, age_high: 27 }, { age: 24, th: 21 }) === 'ok:', 'below the threshold: a person decides');
ok(d({ age: 26, age_low: 17, age_high: 30 }) === 'second:young', 'could be 17: a person decides, whatever the threshold');
ok(d({ age: 15, age_low: 13, age_high: 17 }, { age: 18 }) === 'second:young', 'a teenager does not pass');
ok(d({ age: 50, age_low: 45, age_high: 55 }, { age: 25 }) === 'second:mismatch' && d({ age: 41, age_low: 36, age_high: 46 }, { age: 34 }) === 'ok:', 'far from the profile: a person; a small gap is fine');
ok(d({}, { age: null }) === 'ok:', 'no age in the profile: no comparison');
ok(d({ live: 'no' }) === 'second:fake' && d({ same: 'no' }) === 'second:fake', 'a photo of a screen, another person');
ok(['live', 'same'].every((k) => d({ [k]: 'unsure' }) === 'bad:bad') && d({ task2: false }) === 'bad:bad' && d({ face: 'bad' }) === 'bad:bad', 'unclear: once more');
ok(d(null) === 'bad:bad' && d({ age: 'x' }) === 'bad:bad' && d({ age_low: 40 }) === 'bad:bad' && d({ age: undefined }) === 'bad:bad', 'nonsense never passes');

const shot = 'A'.repeat(200), me = { uid: '11111111-1111-4111-a111-111111111111', token: 't' };
const run = async (x, b = {}, o = {}, ctx = { tasks: ['left', 'smile'], th: 25, age: 34 }) => {
  const calls = []; let sent = null; const out = {};
  const res = { status(s) { out.s = s; return this; }, json(j) { out.j = j; return this; } };
  await nkAge(res, { me, shots: [shot, shot, shot], ...b }, { messages: { create: async (p) => { sent = p; if (x === 'boom') throw new Error('down'); return { content: [{ type: 'tool_use', name: 'look', input: { ...X, ...x } }], usage: {} }; } } }, 'SEK',
    async (fn, a) => { calls.push([fn, a]); return fn === 'lm_nikah_age_take' ? ctx : { res: a.p_res }; }, o);
  return { ...out, calls, sent };
};
let r = await run({});
ok(r.s === 200 && r.j.res === 'ok' && !('age' in r.j) && !('saw' in r.j), 'the phone gets one word');
ok(!JSON.stringify(r.sent).includes('34') && r.sent.messages[0].content.filter((c) => c.type === 'image').length === 3, 'the model gets three pictures and never the age of the profile');
ok(JSON.stringify(Object.keys(r.calls[1][1]).sort()) === '["p_res","p_secret","p_token","p_uid","p_why"]' && !JSON.stringify(r.calls).includes('AAAA'), 'the base gets the word, not the picture or the number');
r = await run('boom'); ok(r.s === 502 && r.calls.length === 1, 'the model is down: no try is taken away');
r = await run({}, {}, {}, { error: 'old' }); ok(r.s === 409 && !r.sent, 'old tasks: the model is not asked');
r = await run({}, {}, { limited: true }); ok(r.j.res === 'second' && !r.sent, 'too many tries today: a person, no cost');
r = await run({}, { shots: [shot, shot] }); ok(r.s === 400 && !r.calls.length, 'three pictures or nothing');
r = await run({}, { shots: [shot, shot, 'data:xx,' + shot] }); ok(r.s === 400, 'only clean base64');
r = await run({}, { try: { tasks: ['left', 'up'] } }); ok(r.s === 403 && !r.sent, '«Проба» is closed for others');
r = await run({}, { me: undefined, try: { tasks: ['left', 'up'] } }, { owner: true }); ok(r.s === 200 && r.j.saw.age === 33 && !r.calls.length, '«Проба» shows the numbers to the owner and writes nothing');
r = await run({}, { try: { tasks: ['toString', 'up'] } }, { owner: true }); ok(r.s === 400, 'only known tasks');

const slot = '2026-12-28T18:00:00Z';
ok(agePush({ k: 'new', g: 'f', age: '20', slot }, true).desk && !agePush({ k: 'new', g: 'f', slot }, false).desk && !agePush({ k: 'soon', g: 'm', slot }, true).desk && !agePush({ k: 'desk_ok', g: 'f' }, true).desk, 'who gets which push');
ok(/19:00/.test(agePush({ k: 'new', g: 'm', age: '22', slot }, true).text), agePush({ k: 'new', g: 'm', age: '22', slot }, true).text);
const told = []; const base = { secret: 'S', client: null, track: () => {}, notify: async (...a) => told.push(a), minute: 12, hour: 12 };
const x = await nkRound({ ...base, rpc: async (f) => (f === 'lm_nk_round' ? { desk: true, who: {} } : { list: [{ k: 'desk_no', g: 'f', age: '19' }], members: [] }) });
ok(told.length === 1 && x.out.includes('age 1'), 'the round tells the owner');
ok((await nkRound({ ...base, rpc: async (f) => { if (f === 'lm_nk_round') return { desk: true, who: {} }; throw new Error(`${f} 404`); } })).out.length === 0, 'without the SQL the round goes on');
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
