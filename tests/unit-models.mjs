// «Модель под задачу» (08.12.2026): routing, fallback to Sonnet, counting, samples, cache, gateway (api/_models.js,
// api/_aicost.js). Run: node tests/unit-models.mjs
process.env.ANTHROPIC_API_KEY = 'test-key';
process.env.PUSH_SECRET = 'S3';
process.env.VERCEL_OIDC_TOKEN = 'oidc-test';

let settings = {};
const calls = [];
const rpcs = [];
let haikuMode = 'ok'; // ok | empty | throw
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const body = init.body ? JSON.parse(init.body) : {};
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1];
    rpcs.push([fn, body]);
    if (fn === 'lm_hakim_targets') return json({ subs: [], settings });
    if (fn === 'lm_learn_for') return json(null);
    if (fn === 'lm_is_admin') return json(true);
    if (fn === 'lm_ai_samples') return json([{ at: '2026-12-08T10:00:00Z', model: 'sonnet', params: { model: 'claude-sonnet-5-5', max_tokens: 100, messages: [{ role: 'user', content: 'новость о мечети' }] }, out: 'Мечеть в Роттердаме открыла курсы' }]);
    return json(true);
  }
  if (u.includes('/v1/messages')) {
    calls.push({ host: new URL(u).host, auth: init.headers?.authorization || init.headers?.Authorization || (init.headers?.get && init.headers.get('authorization')), body });
    const m = body.model;
    if (/haiku/.test(m) && haikuMode === 'throw') return json({ type: 'error', error: { type: 'overloaded_error', message: 'overloaded' } }, 529);
    const empty = /haiku/.test(m) && haikuMode === 'empty';
    const content = empty ? [] : body.tools?.length ? [{ type: 'tool_use', id: 't1', name: body.tools[0].name, input: { ok: m } }] : [{ type: 'text', text: `Мечеть в Роттердаме открыла курсы (${m})` }];
    return json({ id: 'm', type: 'message', role: 'assistant', model: m, content, stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 } });
  }
  throw new Error(`unexpected fetch ${u}`);
};

const { aiClient } = await import('../api/_aicost.js');
const M = await import('../api/_models.js');

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.error('FAIL', name); } };
const reset = () => { calls.length = 0; rpcs.length = 0; };
const wait = () => new Promise((r) => setTimeout(r, 25));

// --- pure parts
ok(M.routeOf('nope', 'x', {}) === null, 'unknown task → no route');
ok(M.routeOf('amin.sort', 'claude-sonnet-5-5', {}).model === 'claude-sonnet-5-5', 'no choice → the code model');
const r1 = M.routeOf('amin.sort', 'claude-sonnet-5-5', { models: { 'amin.sort': 'haiku' } });
ok(r1.model === 'claude-haiku-5-5' && r1.cheaper, 'choice haiku → cheaper');
ok(M.routeOf('amin.sort', 'claude-sonnet-5-5', { models: { 'amin.sort': 'gw:openai/gpt-5-nano' } }).model === 'claude-sonnet-5-5', 'people task: gateway refused');
ok(M.routeOf('khabar.pick', 'claude-sonnet-5-5', { models: { 'khabar.pick': 'gw:openai/gpt-5-nano' } }).gw === 'openai/gpt-5-nano', 'no people: gateway allowed');
ok(M.routeOf('khabar.pick', 'claude-sonnet-5-5', { models: { 'khabar.pick': 'gw:deepseek/x' } }).model === 'claude-sonnet-5-5', 'unknown gateway model refused');
ok(M.routeOf('rashid.engine', 'claude-opus-5-5', { models: { 'rashid.engine': 'haiku' } }).model === 'claude-opus-5-5', 'fixed task stays');
ok(M.routeOf('muhtasib.urgent', 'claude-opus-5-5', { models: { 'muhtasib.urgent': 'sonnet' } }).cheaper === true, 'opus → sonnet is cheaper');
ok(M.weak({ content: [] }, {}) === true && M.weak({ content: [{ type: 'text', text: 'x' }] }, {}) === false, 'weak: empty');
ok(M.weak({ content: [{ type: 'text', text: 'x' }] }, { tools: [{ name: 'a', input_schema: {} }] }) === true, 'weak: no tool call');
ok(M.weak({ content: [{ type: 'text', text: 'x' }] }, { tools: [{ type: 'web_search_20260318', name: 'web_search' }] }) === false, 'weak: server tool ok with text');
ok(M.weak({ content: [{ type: 'text', text: '{bad' }] }, { output_config: { format: { type: 'json_schema' } } }) === true, 'weak: bad json');
const long = 'x'.repeat(4000);
ok(M.withCache({ system: long }).system[0].cache_control, 'cache: long string');
ok(M.withCache({ system: 'short' }).system === 'short', 'cache: short stays');
ok(M.withCache({ system: [{ type: 'text', text: long }, { type: 'text', text: 'learn' }] }).system[0].cache_control && !M.withCache({ system: [{ type: 'text', text: long }, { type: 'text', text: 'learn' }] }).system[1].cache_control, 'cache: first block only');
ok(M.alike('Мечеть открыла курсы', 'мечеть открыла новые курсы') >= 90 && M.alike('abc def ghi', 'xyz') === 0, 'alike');
ok(Object.values(M.TASKS).every((t) => M.MODELS[t.def] && M.MODELS[t.rec]), 'catalog: models exist');

// --- the wrapped client
const c = aiClient('amin');
reset(); settings = {};
let r = await c.messages.create({ task: 'amin.sort', model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
await wait();
ok(calls.length === 1 && calls[0].body.model === 'claude-sonnet-5-5' && !('task' in calls[0].body), 'no choice: sonnet, task not sent');
ok(rpcs.some(([f, b]) => f === 'lm_ai_task_add' && b.p_task === 'amin.sort' && b.p_model === 'sonnet'), 'task counted');
ok(rpcs.some(([f]) => f === 'lm_ai_sample_add'), 'trial task: sample kept');

reset(); settings = { models: { 'amin.sort': 'haiku' } }; haikuMode = 'ok';
await new Promise((res) => setTimeout(res, 21000)); // the settings cache of api/_pause.js lives 20 s
r = await c.messages.create({ task: 'amin.sort', model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
ok(calls.length === 1 && calls[0].body.model === 'claude-haiku-5-5' && r.model === 'claude-haiku-5-5', 'choice haiku used');
ok(rpcs.some(([f, b]) => f === 'lm_ai_cost_add' && b.p_model === 'claude-haiku-5-5'), 'cost counted on haiku');

reset(); haikuMode = 'empty';
r = await c.messages.create({ task: 'amin.sort', model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
ok(calls.length === 2 && calls[1].body.model === 'claude-sonnet-5-5' && r.model === 'claude-sonnet-5-5', 'empty haiku → sonnet');
ok(rpcs.some(([f, b]) => f === 'lm_ai_task_add' && b.p_fb === true), 'miss counted');

reset(); haikuMode = 'throw';
r = await c.messages.create({ task: 'amin.sort', model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
ok(r.model === 'claude-sonnet-5-5', 'haiku error → sonnet');
haikuMode = 'ok';

reset();
r = await c.messages.create({ task: 'amin.fix', model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
ok(calls[0].body.model === 'claude-sonnet-5-5' && !rpcs.some(([f]) => f === 'lm_ai_sample_add'), 'other task untouched, no sample');

reset();
r = await c.messages.create({ model: 'claude-sonnet-5-5', max_tokens: 50, messages: [{ role: 'user', content: 'hi' }] });
ok(calls.length === 1 && !rpcs.some(([f]) => f === 'lm_ai_task_add'), 'call without task: as before');

// gateway
const k = aiClient('khabar');
reset(); settings = { models: { 'khabar.pick': 'gw:openai/gpt-5-nano' } };
await new Promise((res) => setTimeout(res, 21000));
r = await k.messages.create({ task: 'khabar.pick', model: 'claude-sonnet-5-5', max_tokens: 50, system: 'sys', output_config: { effort: 'low' }, tools: [{ name: 'save', input_schema: { type: 'object' } }], messages: [{ role: 'user', content: 'hi' }] });
ok(calls[0].host === 'ai-gateway.vercel.sh' && calls[0].body.model === 'openai/gpt-5-nano', 'gateway host and model');
ok(calls[0].body.providerOptions?.gateway?.zeroDataRetention === true && !calls[0].body.output_config, 'gateway: ZDR on, Claude fields out');
ok(!rpcs.some(([f]) => f === 'lm_ai_cost_add'), 'gateway not counted as Claude');
ok(rpcs.some(([f, b]) => f === 'lm_ai_task_add' && b.p_model === 'gw:openai/gpt-5-nano' && b.p_usd > 0), 'gateway counted on the task');

// trial (owner op)
reset();
const out = {};
const res = { status(s) { out.s = s; return this; }, json(j) { out.j = j; return this; } };
await M.modelsOwner(res, { act: 'trial', task: 'khabar.pick', model: 'haiku' }, 'jwt', () => k);
ok(out.s === 200 && out.j.n === 1 && out.j.rows[0].now.includes('claude-haiku-5-5') && out.j.rows[0].alike >= 70, 'trial runs the sample on haiku');
ok(!rpcs.some(([f]) => f === 'lm_ai_sample_add'), 'trial keeps no new sample');
await M.modelsOwner(res, { act: 'trial', task: 'amin.sort', model: 'gw:openai/gpt-5-nano' }, 'jwt', () => k);
ok(out.s === 400, 'trial: gateway refused for people task');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
