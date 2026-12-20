// «Руки помощникам» (20.12.2026): the loop does steps with tools, writes the journal, keeps the limits; undo and
// «Применить» only for the owner. Network and model are fakes here. node tests/unit-team-hands.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.ANTHROPIC_API_KEY = 'test';
process.env.TG_BOT_TOKEN = 'bot';
const { HANDS, handOn, handsRun, handsOwner, MAX_STEPS } = await import('../api/_hands.js');

let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };

// ---- a fake Supabase ----
const calls = [];
let journalId = 100;
const future = new Date(Date.now() + 2 * 86400000).toISOString();
const ITEMS = [
  { id: 1, at: future, kind: 'tg', status: 'sched', topic: 'Хадис о намерении', script: { text: 'старый' }, pub: {} },
  { id: 2, at: future, kind: 'tg', status: 'sched', topic: 'Повтор хадиса', script: { text: 'повтор' }, pub: {} },
  { id: 14, at: new Date(Date.now() - 86400000).toISOString(), kind: 'tg', status: 'out', topic: 'Пост №14', script: { text: 'пусть каждый са дела' }, pub: { tg: { id: 77, url: 'https://t.me/x/77' } } },
];
let ACTS = {};
let HANDS_CFG = {};
globalThis.fetch = async (url, o = {}) => {
  const fn = String(url).split('/rpc/')[1];
  const body = o.body ? JSON.parse(o.body) : {};
  calls.push({ fn, body });
  const j = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v), json: async () => v });
  if (fn === 'lm_team_hands') return j({ cfg: HANDS_CFG, today: 0 });
  if (fn === 'lm_safir_state') return j({ items: ITEMS, cfg: {} });
  if (fn === 'lm_safir_srv') return j({ ids: [] });
  if (fn === 'lm_safir_data') return j({ items: ITEMS, cfg: { tg_chat: '@lm' }, tok: {} });
  if (fn === 'lm_team_act_add') { journalId++; ACTS[journalId] = { id: journalId, ...body.p_a, status: body.p_a.status || 'done', at: new Date().toISOString(), done_at: new Date().toISOString() }; return j(journalId); }
  if (fn === 'lm_team_act_get') return j(ACTS[body.p_id] || null);
  if (fn === 'lm_team_act_set') { Object.assign(ACTS[body.p_id], body.p_patch); return j(ACTS[body.p_id]); }
  if (fn === 'lm_is_admin') return j(true);
  if (fn === 'lm_admin_learn_rule') return j(5);
  if (String(url).includes('api.telegram.org')) return j({ ok: true, result: {} });
  return j(null);
};
// ---- a fake model: plays the given turns ----
const model = (turns) => {
  let i = 0;
  return { messages: { create: async (p) => { const t = turns[Math.min(i++, turns.length - 1)]; model.last = p; return { model: 'claude-sonnet-5-5', usage: { input_tokens: 3000, output_tokens: 200 }, ...t }; } } };
};
const use = (name, input, k = name) => ({ type: 'tool_use', id: `tu_${k}_${Math.random()}`, name, input });
const sink = () => ({ code: 200, body: null, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; } });

await ok('every hand has a risk and a Russian name; src/hands.ts mirrors the list', () => {
  const src = readFileSync(new URL('../src/hands.ts', import.meta.url), 'utf8');
  for (const [a, list] of Object.entries(HANDS)) for (const h of list) {
    assert.ok(['read', 'auto', 'wait'].includes(h.risk), h.name);
    assert.ok(src.includes(`{ name: '${h.name}', risk: '${h.risk}', ru: '${h.ru}' }`), `${a}.${h.name}`);
  }
});
await ok('switches: whole assistant off, one hand off', () => {
  assert.equal(handOn({}, 'safir', 'safir_post_skip'), true);
  assert.equal(handOn({ off: { safir: true } }, 'safir', 'safir_post_skip'), false);
  assert.equal(handOn({ tool: { 'safir.safir_post_skip': false } }, 'safir', 'safir_post_skip'), false);
  assert.equal(handOn({ tool: { 'safir.safir_post_skip': false } }, 'safir', 'safir_post_move'), true);
});
await ok('Сафир: two steps (skip a repeat, edit a draft) → done, journal with undo', async () => {
  calls.length = 0;
  const client = model([
    { stop_reason: 'tool_use', content: [use('safir_post_skip', { id: 2, why: 'повтор хадиса' }), use('safir_post_edit', { id: 1, text: 'новый текст' })] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Убрал повтор, поправил пост.' }] },
  ]);
  const r = await handsRun({ x: { id: 't1', to: 'safir', t: 'Проверь план и убери повторы' }, token: 'tok', secret: 's', client });
  assert.equal(r.steps.length, 2);
  assert.ok(r.steps.every((s) => s.ok && s.act));
  const srv = calls.filter((c) => c.fn === 'lm_safir_srv').map((c) => c.body.p_upd[0]);
  assert.deepEqual(srv[0], { id: 2, patch: { status: 'skip' } });
  assert.equal(srv[1].patch.script.text, 'новый текст');
  const j = calls.filter((c) => c.fn === 'lm_team_act_add').map((c) => c.body.p_a);
  assert.deepEqual(j[0].undo, { fn: 'safir', id: 2, patch: { status: 'sched' } });
  assert.equal(j[1].undo.patch.script.text, 'старый');
  assert.ok(model.last.tools.some((t) => t.name === 'safir_out_fix'));
});
await ok('a published post is not changed by itself (typo trust off): edit refused, out_fix waits for «Применить»', async () => {
  calls.length = 0;
  HANDS_CFG = { trust: { safir_typo: false } };
  const client = model([
    { stop_reason: 'tool_use', content: [use('safir_post_edit', { id: 14, text: 'x' }), use('safir_out_fix', { id: 14, net: 'tg', text: 'пусть каждое дело', why: 'опечатка' })] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] },
  ]);
  const r = await handsRun({ x: { id: 't2', to: 'safir', t: 'исправь опечатку в №14' }, token: 'tok', secret: 's', client });
  assert.equal(calls.filter((c) => c.fn === 'lm_safir_srv').length, 0, 'nothing written to the item');
  const w = r.steps.find((s) => s.wait);
  assert.ok(w && w.act);
  assert.equal(ACTS[w.act].status, 'wait');
  assert.equal(ACTS[w.act].data.before, 'пусть каждый са дела');
  HANDS_CFG = {};
});
await ok(`at most ${MAX_STEPS} tool calls`, async () => {
  calls.length = 0;
  const many = { stop_reason: 'tool_use', content: [1, 2, 3].map((k) => use('safir_post_move', { id: 1, at: future }, k)) };
  const client = model([many, many, many, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }]);
  const r = await handsRun({ x: { id: 't3', to: 'safir', t: 'перенеси' }, token: 'tok', secret: 's', client });
  assert.equal(r.steps.length, MAX_STEPS);
});
await ok('hands off → no model call, the old answer', async () => {
  HANDS_CFG = { off: { safir: true } };
  const client = model([{ stop_reason: 'end_turn', content: [] }]);
  model.last = null;
  const r = await handsRun({ x: { id: 't4', to: 'safir', t: 'x' }, token: 'tok', secret: 's', client });
  assert.equal(r.steps.length, 0); assert.equal(model.last, null);
  HANDS_CFG = {};
});
await ok('not run SQL → no steps (answers as before)', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async (u, o) => (String(u).includes('lm_team_hands') ? { ok: false, status: 404, text: async () => 'PGRST202' } : f(u, o));
  const r = await handsRun({ x: { id: 't5', to: 'safir', t: 'x' }, token: 'tok', secret: 's', client: model([]) });
  assert.equal(r.off, 'sql');
  globalThis.fetch = f;
});
await ok('«Откатить»: undo runs, the reason becomes a rule; twice is refused', async () => {
  const id = Object.values(ACTS).find((a) => a.kind === 'safir_post_skip').id;
  calls.length = 0;
  const res = sink();
  await handsOwner(res, { act: 'undo', id, why: 'это не повтор' }, 'tok', 's');
  assert.equal(res.code, 200);
  assert.deepEqual(calls.find((c) => c.fn === 'lm_safir_srv').body.p_upd[0], { id: 2, patch: { status: 'sched' } });
  assert.equal(ACTS[id].status, 'undone');
  assert.ok(calls.some((c) => c.fn === 'lm_admin_learn_rule'));
  const res2 = sink();
  await handsOwner(res2, { act: 'undo', id }, 'tok', 's');
  assert.equal(res2.code, 409);
});
await ok('«Откатить» after 24 hours is refused', async () => {
  const id = Object.values(ACTS).find((a) => a.kind === 'safir_post_edit' && a.status === 'done').id;
  ACTS[id].done_at = new Date(Date.now() - 25 * 3600000).toISOString();
  const res = sink();
  await handsOwner(res, { act: 'undo', id }, 'tok', 's');
  assert.equal(res.body.error, 'late');
});
await ok('a stranger gets nothing', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async (u, o) => (String(u).includes('lm_is_admin') ? { ok: true, status: 200, text: async () => 'false' } : f(u, o));
  const res = sink();
  await handsOwner(res, { act: 'undo', id: 101 }, 'tok', 's');
  assert.equal(res.code, 403);
  globalThis.fetch = f;
});
await ok('«Применить»: Telegram edits the message by the bot, the item gets the new text', async () => {
  const id = Object.values(ACTS).find((a) => a.kind === 'safir_out_fix').id;
  calls.length = 0;
  const res = sink();
  await handsOwner(res, { act: 'apply', id }, 'tok', 's');
  assert.equal(res.code, 200, JSON.stringify(res.body));
  const tg = calls.find((c) => c.fn === undefined && c.body.message_id === 77);
  assert.ok(tg && /пусть каждое дело/.test(tg.body.text || tg.body.caption));
  assert.equal(calls.find((c) => c.fn === 'lm_safir_srv').body.p_upd[0].patch.script.text, 'пусть каждое дело');
  assert.equal(ACTS[id].status, 'applied');
});
console.log(`\n${n} ok`);
