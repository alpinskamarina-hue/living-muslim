// Башир · his own opinion as the reply (31.12.2026, api/_bashir_voice.js): only his words, an open line about the translation
// where AI text is forbidden, nobody rewrites them. The network and the model are faked. Run: node tests/unit-bashir-voice.mjs
import assert from 'node:assert/strict';
import { SAID_LINE, noAi } from '../src/redditPlan.js';

assert.equal(noAi('r/islam'), true); assert.equal(noAi('https://www.reddit.com/r/Converts/comments/1/x/'), true);
assert.equal(noAi('r/islamabad'), false); assert.equal(noAi('r/MuslimLounge'), false); assert.equal(noAi('@islam'), false);
assert.equal(noAi('r/reverts', { reverts: { ai: true } }), true);

const item = (id, place, body, x = {}) => ({ id, status: 'draft', plat: 'reddit', place, title: '', body, reply: 'Bashir wrote this', lang: 'en', link_line: '', code: 'c', ...x });
let items, st, saveR = 0;
const json = (b) => new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => {
  const fn = String(u).split('/rpc/')[1], a = JSON.parse(o.body || '{}');
  if (fn === 'lm_is_admin') return json(true);
  if (fn === 'lm_bashir_state') return json({ cfg: {}, st, items });
  if (fn === 'lm_bashir_save') { if (saveR !== -1) st = { ...st, ...a.p_st }; return json(saveR); }
  if (fn === 'lm_bashir_edit') { const d = items.find((x) => x.id === a.p_id); if (d.status !== 'draft') return json(null); Object.assign(d, a.p_patch); return json(d); }
  return json(null);
};
let answer, asked = 0;
const client = { messages: { create: async (p) => { asked++; return { content: [{ type: 'tool_use', name: p.tools[0].name, input: answer }], usage: { input_tokens: 1, output_tokens: 1 } }; } } };
const { bashirVoice } = await import('../api/_bashir_voice.js');
const { bashirFix } = await import('../api/_bashir.js');
const go = (b) => bashirVoice('t', client, 's', b);
const reset = () => { st = {}; saveR = 0; items = [item(1, 'r/islam', 'Nervous before Umrah'), item(2, 'r/MuslimLounge', 'How to keep Fajr?'), item(3, '@x', 'Как подготовиться?', { plat: 'x', lang: 'ru', reply: 'Ответ Башира' })]; };
const RU = 'Брат, я тоже волновался, это нормально.', EN = "Brother, I was nervous too, it's normal.";

reset(); answer = { ok: true, said: 'другое', out: EN };
let r = await go({ id: 1, text: RU });
assert.equal(r.item.reply, `${EN}\n\n${SAID_LINE}`, 'r/islam: the translation is named openly');
assert.equal(st.mine[1].said, RU, 'typed words stay letter for letter');
assert.deepEqual(await bashirFix('t', client, 1, 'короче', 's'), { error: 'own' }, 'nobody rewrites his words');
assert.deepEqual(await go({ id: 1, back: true }), { error: 'none' }, 'no text of Башир in r/islam');
r = await go({ id: 2, text: RU });
assert.equal(r.item.reply, EN, 'no line where AI text is not forbidden');
await go({ id: 2, text: `${RU} Да.` });
assert.equal((await go({ id: 2, back: true })).item.reply, 'Bashir wrote this', 'the first text of Башир comes back, also after a correction');
assert.ok(st.mine[1], 'the other one is kept');
const n = asked;
r = await go({ id: 3, text: RU });
assert.equal(r.item.reply, RU, 'a Russian post: his words, no translation'); assert.equal(st.mine[3].tr, false);
reset(); items = [item(1, 'r/islam', 'Q')];
assert.deepEqual(await bashirFix('t', client, 1, 'короче', 's'), { error: 'own' }, 'r/islam: no rewriting by the model at all');
answer = { ok: true, said: RU, out: RU }; assert.deepEqual(await go({ id: 1, text: RU }), { error: 'model' }, 'not translated: not saved');
answer = { ok: true, said: RU, out: 'word '.repeat(500) }; assert.deepEqual(await go({ id: 1, text: RU }), { error: 'long' }, 'the open line is never cut off');
assert.equal(items[0].reply, 'Bashir wrote this');
assert.deepEqual(await go({ id: 1, text: 'да' }), { error: 'short' });
answer = { ok: true, said: RU, out: EN }; saveR = -1;
assert.deepEqual(await go({ id: 1, text: RU }), { error: 'nosecret' }); assert.equal(items[0].reply, 'Bashir wrote this');
saveR = 0; items[0].status = 'done'; assert.deepEqual(await go({ id: 1, text: RU }), { error: 'none' });
assert.ok(asked > n);
console.log('unit-bashir-voice: ok');
