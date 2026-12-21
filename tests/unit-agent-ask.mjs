// «Спросить» of every assistant (api/_agent_ask.js) against local Postgres lmtest: each agent's own state goes to the
// model, only the owner may ask, a lasting instruction comes back as a rule only for those that keep rules.
// Run: node tests/unit-agent-ask.mjs (pg from PG_NM, default /tmp/nm/node_modules)
import { createRequire } from 'module';
const require = createRequire(`${process.env.PG_NM || '/tmp/nm/node_modules'}/`);
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
await db.connect();
const q = (s, a) => db.query(s, a).then((r) => r.rows);
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  const body = o.body ? JSON.parse(o.body) : null;
  if (!u.includes('/rest/v1/rpc/')) return new Response('', { status: 404 });
  const fn = u.split('/rpc/')[1];
  const auth = String(o.headers?.Authorization || '');
  const claims = auth.startsWith('Bearer h.') ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()) : null;
  const t = (await q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc p where proname = $1`, [fn]))[0];
  if (!t) return json({ message: 'no fn' }, 404);
  const m = {}; (t.n || []).forEach((n, i) => { m[n] = t.t[i]; });
  const keys = Object.keys(body || {});
  const vals = keys.map((k) => (body[k] === null ? null : typeof body[k] === 'object' ? JSON.stringify(body[k]) : String(body[k])));
  try {
    await q('begin'); await q(`set local role ${claims ? 'authenticated' : 'anon'}`);
    await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || { role: 'anon' })]);
    const r = await q(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${m[k] || 'text'}`).join(', ')})) r`, vals);
    await q('commit');
    return json(r[0].r);
  } catch (e) { await q('rollback'); return json({ message: e.message }, 400); }
};
const asked = [];
const client = { messages: { create: async (p) => {
  asked.push(p);
  const last = p.messages[p.messages.length - 1].content;
  const text = /задани/i.test(last) ? 'Подготовил задачу, нажми «Поставить».\nЗАДАЧА: rashid | Проверь, что /news/ramadan-2027 есть в Google.' : /всегда/i.test(last) ? 'Хорошо, так и буду.\nПРАВИЛО: Всегда ставить флаг страны в заголовок' : 'За неделю 3 новости, 2 опубликованы.';
  return { content: [{ type: 'text', text }], usage: { input_tokens: 2000, output_tokens: 200 }, stop_reason: 'end_turn' };
} } };
const { agentAsk, AGENTS } = await import('../api/_agent_ask.js');
const tok = (email) => `h.${Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-a000-000000000001', email, role: 'authenticated' })).toString('base64url')}.s`;
await q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
const call = async (b, t = tok('owner@test.dev')) => { const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; } }; await agentAsk(res, b, t, { hq: client }); return res; };

for (const a of Object.keys(AGENTS)) {
  const n = asked.length;
  const r = await call({ agent: a, q: 'Что нового?', hist: [{ me: true, t: 'привет' }, { me: false, t: 'Ас-саляму алейкум' }] });
  const p = asked[n];
  const sys = p?.system || '';
  check(r.code === 200 && r.body.say.includes('3 новости') && !r.body.rule, `${a}: answers`);
  check(sys.includes(AGENTS[a].team ? '«Обращения»' : AGENTS[a].name) && sys.includes('YOUR DATA') && !sys.includes('"unavailable"'), `${a}: speaks as itself from ${AGENTS[a].fn[0]}`);
  check(p && p.messages.length === 3 && p.messages[0].role === 'user', `${a}: the talk goes along`);
}
let r = await call({ agent: 'khabar', q: 'Всегда ставь флаг страны' });
check(r.body.rule === 'Всегда ставить флаг страны в заголовок' && !r.body.say.includes('ПРАВИЛО'), 'khabar: a lasting instruction comes back as a rule');
r = await call({ agent: 'khazin', q: 'Всегда пиши суммы в евро' });
check(!r.body.rule && asked[asked.length - 1].system.includes('keep no rules'), 'khazin: keeps no rules');
r = await call({ agent: 'khabar', q: 'x' }, tok('stranger@test.dev'));
check(r.code === 403, 'a stranger gets 403');
// Tasks between the assistants (07.12.2026): only at the owner's word, the card comes back as task.
r = await call({ agent: 'khabar', q: 'Дай Рашиду задание проверить подборку про Рамадан' });
check(r.body.task?.to === 'rashid' && r.body.task.t.includes('ramadan-2027') && !r.body.say.includes('ЗАДАЧА'), 'khabar: a task for Рашид comes back as a card');
check(asked[asked.length - 1].system.includes('ЗАДАЧА:') && !/khabar = /.test(asked[asked.length - 1].system), 'the task words are in the prompt, without himself');
r = await call({ agent: 'khadija', q: 'Что зависло?' });
check(asked[asked.length - 1].system.includes('team_tasks'), 'khadija sees the team tasks');
const { taskOf, stuckLine } = await import('../api/_rashid_tasks.js');
check(taskOf('Ок.\nЗАДАЧА: nobody | x').task === null, 'taskOf: an unknown assistant is not a task');
check(taskOf('Готово.\n**ЗАДАЧА: hakim | Почини /qibla.**').task?.t === 'Почини /qibla.', 'taskOf: markdown around the line');
const old = new Date(Date.now() - 5 * 86400000).toISOString();
const line = stuckLine([{ to: 'hakim', t: 'Почини /qibla', st: 'ok', sent: old }, { to: 'hakim', t: 'b', st: 'took', sent: old }, { to: 'rashid', t: 'c', st: 'ok', sent: new Date().toISOString() }, { to: 'khabar', t: 'd', st: 'done', sent: old }]);
check(line.includes('Хаким 2') && !line.includes('Рашид') && line.includes('Почини /qibla') && line.includes('5 дн.'), `stuckLine: ${line}`);
check(stuckLine([]) === '', 'stuckLine: nothing stuck → no line');
r = await call({ agent: 'nobody', q: 'x' });
check(r.code === 400, 'an unknown assistant: 400');
await db.end();
console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
