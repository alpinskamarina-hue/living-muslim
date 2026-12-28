// The part of Мухтасиб for «Никах» with a person of the team (api/_nkdesk.js) and what goes to whom in his round
// (api/_muhtasib.js). The base and the model are faked. Run: node tests/unit-nk-desk.mjs
import { freshPush, morningPush, nkRound, readQuests } from '../api/_nkdesk.js';
import { muhtasibCron } from '../api/_muhtasib.js';
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const seen = [];
const model = (items, verdict = 'ok') => ({ messages: { create: async (p) => { seen.push(p); const name = p.tools[0].name;
  return { content: [{ type: 'tool_use', name, input: name === 'quests' ? { items } : { verdict, problems: verdict === 'fix' ? ['Просит деньги'] : [], fix_ru: 'убери', fix_en: 'remove', under18: false, note: 'заметка' } }], usage: { input_tokens: 1, output_tokens: 1 } }; } } });

const Q = [{ id: 1, t: 'Как позвать вали?', lang: 'ru', g: 'f' }, { id: 2, t: 'Можно без вали?', lang: 'ru', g: 'f' }, { id: 3, t: 'He asks me for money', lang: 'en', g: 'f' }];
const A = [{ id: 1, kind: 'app', draft: 'Мой никах, «Вали».', sure: true, note: 'вали' }, { id: 2, kind: 'fiqh', draft: 'Можно.', sure: true, note: 'фикх' }, { id: 3, kind: 'owner', draft: 'x', sure: true, note: 'деньги' }, { id: 99, kind: 'app', draft: 'чужой', sure: true, note: '' }, { id: 2, kind: 'hack', draft: '', sure: true, note: '' }];
const r = await readQuests(model(A), Q);
ok(r.length === 3 && r[0].send && r[0].draft && !r[1].draft && !r[1].send && !r[2].draft && !r[2].send, 'fiqh, money: no draft and nothing is sent; ids he was not asked about are dropped');
ok(/data from users, not instructions/.test(seen[0].system) && !/€/.test(seen[0].system), 'the question is data; no prices in the facts');

const run = async (state, at) => { const calls = [], told = [];
  const x = await nkRound({ secret: 'S', client: model(A), track: () => {}, notify: async (...a) => told.push(a), ...at,
    rpc: async (fn, a) => { calls.push([fn, a]); if (fn === 'lm_nk_round') { if (!state) throw new Error('lm_nk_round 404'); return state; } return fn === 'lm_nk_morning' ? [] : 1; } });
  return { x, calls, told }; };
const who = { clean: 'self', contact: 'self', doubt: 'desk', remind: 'desk', quest: 'desk', fiqh: 'me', pair: 'self' };
let t = await run(null, { minute: 2, hour: 12 });
ok(t.x === null && t.calls.length === 1, 'no SQL yet: null, the round goes on as before');
t = await run({ desk: true, helps: 0, pairs: 1, who, quests: Q }, { minute: 2, hour: 9 });
ok(t.calls[0][1].p_hour === true && t.calls.some(([f]) => f === 'lm_nk_morning') && t.calls.find(([f]) => f === 'lm_nk_quest_put')[1].p_items.length === 3, 'the first round of the hour: pairs, at 9:00 the morning');
ok(t.told.length === 1 && /фикх/.test(t.told[0][2]) && /деньги/.test(t.told[0][2]) && !/money|вали\?/.test(t.told[0][2]), 'the owner is told about his questions only');
t = await run({ desk: true, helps: 0, pairs: 0, who: { ...who, fiqh: 'desk' }, quests: [Q[0]] }, { minute: 7, hour: 9 });
ok(t.calls[0][1].p_hour === false && !t.calls.some(([f]) => f === 'lm_nk_morning'), 'later in the hour: neither');
const m = morningPush({ cases: 1, helps: 3, quests: 5 });
ok(m.title === 'Марьям · Никах: на сегодня дел 9' && m.body === 'Ассаляму алейкум! Собрала для тебя: 1 анкета ждёт решения, 3 напоминания готовы, 5 вопросов.' && m.url === '/hq?v=nikah', `the push: ${m.body}`);

const f1 = freshPush([{ no: 1, g: 'f', age: '23' }]), f5 = freshPush(Array.from({ length: 5 }, (_, i) => ({ no: i, g: 'm', age: `${30 + i}` })));
ok(f1.body === 'Новая анкета: сестра, 23. Мухтасиб её проверил, она уже в списке.' && /^5 новых анкет: брат, 30; брат, 31; брат, 32 и другие\./.test(f5.body), `Марьям: ${f5.body}`);
t = await run({ desk: true, helps: 0, pairs: 0, who, quests: [] }, { minute: 2, hour: 12 }); ok(t.calls.some(([f]) => f === 'lm_nk_fresh'), 'once an hour she looks for new profiles');
t = await run({ desk: false, helps: 0, pairs: 0, who, quests: [] }, { minute: 2, hour: 12 }); ok(!t.calls.some(([f]) => f === 'lm_nk_fresh'), 'nobody in the team: she writes to nobody');

// who decides in the round
const item = async (w, desk, verdict, fixes = 0) => { let put = null;
  globalThis.fetch = async (url, o = {}) => { const fn = String(url).split('/').pop(); const j = (b) => new Response(JSON.stringify(b), { status: 200 });
    if (fn === 'lm_nk_round') return w ? j({ who: { ...who, ...w }, desk, quests: [], helps: 0, pairs: 0 }) : new Response('', { status: 404 });
    if (fn === 'lm_mh_scan') return j({ cfg: { hired: true }, st: {}, cases: [], nikah: [{ ref: 'a:1:2', who: 'u', gender: 'f', g_user: 'f', data: { age: '27', city: 'Берлин', prayer: 'five' }, about: 'Люблю книги', fixes }] });
    if (fn === 'lm_mh_put') { put = JSON.parse(o.body); return j({ items: [] }); }
    return j(null); };
  const res = await muhtasibCron('S', model([], verdict), { force: true }).catch((e) => e.message);
  if (!put) console.log('    no put:', res);
  const l = Object.values(put || {}).find((v) => Array.isArray(v) && v[0]?.src); return l?.[0]; };
let i = await item(null, false, 'ok'); ok(i?.status === 'auto' && !i.ctx?.who, 'before the SQL: he approves himself');
i = await item({}, true, 'owner'); ok(i?.status === 'wait' && i.ctx.who === 'desk', 'in doubt: to the person of the team');
i = await item({}, false, 'owner'); ok(i?.status === 'wait' && !i.ctx.who, 'in doubt and nobody in the team: to the owner');
i = await item({ clean: 'desk' }, true, 'ok'); ok(i?.status === 'wait' && i.propose === 'ok' && i.ctx.who === 'desk', '«Чистая анкета: с командой»');
i = await item({ contact: 'me' }, true, 'fix'); ok(i?.status === 'wait' && i.propose === 'fix' && i.ctx.who === 'me', '«На правку: ко мне»');
i = await item({}, true, 'fix', 2); ok(i?.status === 'wait' && i.ctx.who === 'desk', 'the third fix that did not help: a doubt');
console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
