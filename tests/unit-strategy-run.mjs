// «Стратегия» → «Начать»: the server side. The assistant's material goes on to Claude by itself (api/_task_run.js).
// The base and the model are faked. Run: node tests/unit-strategy-run.mjs
import assert from 'node:assert/strict';
const { taskRun, pointLine } = await import('../api/_task_run.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const iso = new Date().toISOString();
const T = (o) => ({ id: 'a1', to: 'katiba', t: 'Стратегия, пункт 2.6: Усилить', why: 'Готово, когда: вышла.', st: 'ok', at: iso, sent: iso, from: 'strategy', ...o });

ok(/Claude/.test(pointLine(T({ then: 'claude' }))) && /КОД: да/.test(pointLine(T())) && pointLine(T({ from: 'board' })) === '' && pointLine(T({ t: 'Стратегия: итог за январь 2027' })) === '', 'only points of the plan; the review keeps its own shape');

async function run(task, say) {
  let list = [task]; const asked = [];
  globalThis.fetch = async (u, o = {}) => {
    const fn = String(u).split('/').pop(); let a = {}; try { a = JSON.parse(o.body); } catch { /* */ }
    let r = null;
    if (fn === 'lm_is_admin') r = true;
    if (fn === 'lm_rashid_state' || fn === 'lm_rashid_recent') r = { cfg: { hired: true }, st: {}, days: [], weeks: [], geo: [], serp: [], tasks: { list } };
    if (/^lm_tasks_patch/.test(fn)) { list = [...(a.p_add || []), ...list.map((y) => ({ ...y, ...(a.p_patch?.[y.id] || {}) }))]; r = 1; }
    return new Response(JSON.stringify(r), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const msg = { content: [{ type: 'text', text: say }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } };
  const make = async (q) => { asked.push(JSON.stringify(q)); return msg; };
  const client = { messages: { create: make, stream: (q) => ({ finalMessage: () => make(q) }) }, beta: { messages: { create: make } } };
  const AI = new Proxy({}, { get: () => client });
  const res = { code: 200, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, setHeader() {} };
  await taskRun(res, { id: task.id }, 'tok', AI, '', null);
  return { res, list, asked };
}
{
  const { res, list, asked } = await run(T({ then: 'claude' }), 'Ответ: намаз читают так.\nПлан: 1, 2, 3.');
  ok(res.code === 200, `answered ${res.code} ${JSON.stringify(res.body)}`);
  ok(asked.some((q) => /нажал «Начать»/.test(q)), 'the assistant is told to prepare the material');
  const kid = list.find((y) => y.parent === 'a1');
  ok(kid && kid.to === 'hakim' && kid.code && kid.st === 'took' && /намаз читают так/.test(kid.why), 'Claude has the task with the material');
  ok(list.find((y) => y.id === 'a1').st === 'done' && list.length === 2, 'her part is done, one task more');
}
{
  const { list } = await run(T(), 'Нужна правка сайта.\nКОД: да');
  ok(list.find((y) => y.parent === 'a1')?.code, 'it turned out to need code: straight to Claude');
}
{
  const { list } = await run(T(), 'Сделала, вот текст.');
  ok(list.length === 1 && list[0].st === 'done', 'no code: nothing more');
}
{
  const { list } = await run(T({ from: 'board', t: 'Другая задача' }), 'Нужна правка.\nКОД: да');
  const kid = list.find((y) => y.parent === 'a1');
  ok(kid && !kid.code && kid.st === 'ok', 'other tasks still go through Хаким');
}
console.log(`OK ${n}`);
