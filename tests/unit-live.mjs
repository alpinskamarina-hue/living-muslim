// The line of the live talk (api/live.js, api/_live.js) between a fake phone and a fake voice model.
// Run: node --experimental-test-module-mocks tests/unit-live.mjs
import { readFileSync } from 'node:fs';
import { mock } from 'node:test';
import WebSocket, { WebSocketServer } from 'ws';
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } console.log('✓', m); };
const until = async (f, m) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 4000) ok(false, m); await new Promise((r) => setTimeout(r, 15)); } ok(true, m); };

const model = new WebSocketServer({ port: 0 }), got = []; let up = null, auth = '';
model.on('connection', (ws, req) => { up = ws; auth = req.headers.authorization; ws.on('message', (d) => { const e = JSON.parse(d); got.push(e); if (e.type === 'session-update') ws.send('{"type":"session-created"}'); }); });
let who = 'owner', left = true;
const at = (p) => new URL(`../api/${p}`, import.meta.url).href;
mock.module('ai', { namedExports: { gateway: { experimental_realtime: () => ({ getServerWebSocketConfig: async () => ({ url: `ws://localhost:${model.address().port}`, headers: { Authorization: 'Bearer k' } }) }) } } });
mock.module(at('_who_can.js'), { namedExports: { whoCan: async () => who } });
mock.module(at('_rl.js'), { namedExports: { take: async () => left } });
globalThis.fetch = async (_u, o) => ({ ok: o.headers.Authorization === 'Bearer good', json: async () => ({ id: 'u1' }) });

const { default: server } = await import(at('live.js'));
await new Promise((r) => server.listen(0, r));
const host = `localhost:${server.address().port}`;
const phone = (hi, origin = `http://${host}`) => {
  const ws = new WebSocket(`ws://${host}/api/live`, { origin }), p = { ws, msgs: [], bytes: 0, closed: false, send: (o) => ws.send(JSON.stringify(o)) };
  ws.on('message', (d, bin) => { if (bin) p.bytes += d.length; else p.msgs.push(JSON.parse(d)); });
  ws.on('close', () => { p.closed = true; });
  ws.on('open', () => { if (hi) { p.send(hi); ws.send(Buffer.alloc(2400)); } });
  return p;
};
const bye = async (p, why, m) => { await until(() => p.closed && p.msgs.some((x) => x.t === 'bye' && x.why === why), m); };
const hi = { t: 'hi', token: 'good', lang: 'ru', about: 'Name of the person: Тест.', greet: true };

await bye(phone(hi, 'https://evil.example'), 'origin', 'a page of another site is refused');
await bye(phone({ ...hi, token: 'bad' }), 'closed', 'without an account it is closed');
who = ''; await bye(phone(hi), 'closed', 'for everybody else it is closed');
who = 'owner'; left = false; await bye(phone(hi), 'limit', 'the daily limit'); left = true;
ok(!got.length, 'none of them reached the voice model');

const p = phone(hi);
await until(() => p.msgs.some((x) => x.t === 'ready'), 'the owner is on the line');
const s = got[0].config;
ok(auth === 'Bearer k' && /You are Хадиджа/.test(s.instructions) && /Тест/.test(s.instructions) && s.voice === 'Sulafat' && s.tools.map((t) => t.name).join() === 'open_section,ask_app,end_talk,open_chat,read_chats,write_message,send_message' && /only after they say yes/.test(s.instructions), 'the model gets the voice, the name and the tools');
// the map of the sections (обращение №14): what she may open = what the phone can open
const { sectionIds, sectionMap } = await import(at('_sections.js'));
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const phoneIds = [...src('voiceSections.ts').split('PLACES')[1].split('/** The place')[0].matchAll(/(\w+): (?:\{ go:|hq\()/g)].map((m) => m[1]);
const ids = sectionIds(true), open = s.tools[0].parameters.properties.screen.enum;
ok(ids.length === new Set(ids).size && [...ids].sort().join() === [...phoneIds].sort().join(), `the map and the phone have the same ${ids.length} places`);
ok(open.join() === ids.join() && s.instructions.includes(sectionMap(true)), 'the owner gets the whole map');
ok(!sectionIds(false).some((x) => x.startsWith('hq')) && !/Штаб/.test(sectionMap(false)), 'the rooms of the team are only in the map of the owner');
await until(() => got.some((e) => e.type === 'input-audio-append' && Buffer.from(e.audio, 'base64').length === 2400), 'words said while joining are not lost');
ok(got.some((e) => e.type === 'conversation-item-create' && /Greet them/.test(e.item.text)) && got.some((e) => e.type === 'response-create'), 'she is asked to greet');
const down = (e) => up.send(JSON.stringify(e));
down({ type: 'audio-delta', delta: Buffer.alloc(4800).toString('base64') }); down({ type: 'audio-transcript-delta', delta: 'Салам', itemId: 'i' }); down({ type: 'custom', rawType: 'voiceActivity', raw: { voiceActivity: { type: 'ACTIVITY_START' } } }); down({ type: 'custom', rawType: 'voiceActivity', raw: { voiceActivity: { type: 'ACTIVITY_END' } } }); down({ type: 'speech-started' });
await until(() => p.bytes === 4800 && ['her', 'you', 'think', 'hush'].every((t) => p.msgs.some((x) => x.t === t)), 'her voice, her words and an interruption reach the phone');
const n = got.filter((e) => e.type === 'response-create').length;
down({ type: 'function-call-arguments-done', callId: 'c1', name: 'open_section', arguments: '{"screen":"quran"}' });
await until(() => p.msgs.some((x) => x.t === 'do' && x.name === 'open_section'), 'the phone is asked to open a section');
p.send({ t: 'did', id: 'other', out: 'x' }); p.send({ t: 'did', id: 'c1', out: 'open' });
await until(() => got.some((e) => e.item?.type === 'function-call-output' && e.item.callId === 'c1' && e.item.output === 'open') && got.filter((e) => e.type === 'response-create').length === n, 'the answer goes back once, she goes on by herself');
p.ws.close(); await until(() => up.readyState >= 2, 'the phone hangs up: the model is let go at once');
who = 'member'; got.length = 0; const k = phone({ ...hi, greet: false, before: 'Person: да' });
await until(() => k.msgs.some((x) => x.t === 'ready'), 'the second person is on the line');
ok(!got[0].config.tools[0].parameters.properties.screen.enum.includes('hq') && got[0].config.tools.length === 3 && !/open_chat|read_chats|send_message/.test(got[0].config.instructions) && /You are Марьям/.test(got[0].config.instructions) && /do not greet/.test(got[0].config.instructions) && !got.some((e) => e.type === 'response-create'), 'Марьям goes on without a second salam');
got.length = 0; const c = phone({ ...hi, greet: false, called: true });
await until(() => c.msgs.some((x) => x.t === 'ready'), 'called by name: on the line');
ok(/called you by your name/.test(got[0].config.instructions) && !got.some((e) => e.type === 'response-create'), 'she answers what was said, without a salam of her own'); c.ws.close();
got.length = 0; const k0 = phone({ ...hi, greet: false }); await until(() => k0.msgs.some((x) => x.t === 'ready'), 'on the line again');
const now = Date.now; Date.now = () => now() + 250_000;
const again = () => k0.msgs.some((x) => x.t === 'bye');
down({ type: 'audio-delta', delta: 'AAAA' }); down({ type: 'response-done' }); down({ type: 'custom', rawType: 'voiceActivity', raw: { voiceActivity: { type: 'ACTIVITY_START' } } });
await new Promise((r) => setTimeout(r, 1800)); ok(!again(), 'after four minutes: not while the person speaks');
down({ type: 'response-done' }); await bye(k0, 'again', 'but in a pause the phone joins again with the words so far'); Date.now = now;
const k2 = phone({ ...hi, greet: false }); await until(() => k2.msgs.some((x) => x.t === 'ready'), 'joined again');
up.close(); await bye(k2, 'again', 'the model is gone: the phone is told to join again');
process.exit(0);
