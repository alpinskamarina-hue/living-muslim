// Robots of AI go through (api/_security.js, THE RULE; «Стратегия» 4.4): what counts as closed, and what Hakim says about it.
// Run: node tests/unit-ai-bots.mjs
import { aiDrop, aiShut, aiVisits, secRound } from '../api/_security.js';
let fails = 0;
const ok = (c, what, more) => { console.log(c ? '  ✓' : '  ✗', what); if (!c) { fails++; if (more !== undefined) console.log('     ', JSON.stringify(more)); } };
const rule = (type, value, action = 'deny', extra = {}) => ({ name: 'Р', active: true, conditionGroup: [{ conditions: [{ type, op: 'sub', value, ...extra }] }], action: { mitigate: { action } } });
const shut = (c) => aiShut(c).length > 0;

ok(!shut({}) && !shut(null), 'no settings: open');
ok(!shut({ managedRules: { bot_protection: { active: true, action: 'log' } } }), 'Bot Protection «log», as now: open');
ok(!shut({ managedRules: { bot_protection: { active: true, action: 'challenge' } } }), 'Bot Protection «challenge»: Vercel lets verified robots through');
ok(shut({ managedRules: { bot_protection: { active: true, action: 'deny' } } }), 'Bot Protection «deny»: closed');
ok(shut({ managedRules: { ai_bots: { active: true, action: 'deny' } } }), 'AI Bots «deny»: closed');
ok(shut({ managedRules: { ai_bots: { active: true, groups: { 'ai-crawlers': { action: 'deny' } } } } }), 'one group of AI Bots «deny»: closed');
ok(!shut({ managedRules: { ai_bots: { active: false, action: 'deny' } } }) && !shut({ managedRules: { ai_bots: { active: true, action: 'log' } } }), 'AI Bots off or «log»: open');
ok(shut({ rules: [rule('user_agent', 'GPTBot')] }) && shut({ rules: [rule('user_agent', 'claude-user', 'rate_limit')] }) && shut({ rules: [rule('bot_category', ['ai_crawler'], 'challenge')] }), 'a rule of ours against them: closed');
ok(!shut({ rules: [rule('user_agent', 'GPTBot', 'bypass'), rule('ip_address', '1.2.3.4'), { ...rule('user_agent', 'GPTBot'), active: false }, rule('user_agent', 'GPTBot', 'deny', { neg: true }), rule('bot_category', 'email')] }), 'let through, an address, a rule switched off, other robots: open');

process.env.VERCEL_TOKEN = 'test';
let cfg = {}, up = true;
globalThis.fetch = async (u) => { const x = String(u);
  if (x.includes('/firewall/')) return { ok: up, status: up ? 200 : 500, json: async () => (up ? cfg : {}) };
  return { ok: true, status: 200, text: async () => JSON.stringify({ deny_hour: 0, top: [], new_auth_hour: 0, db_mb: 50, ai_tool_max: 0 }) }; };
const round = async () => { const r = [], s = []; await secRound('x', async (k, level, _, extra) => { r.push([k, level, extra]); }, async (k) => { s.push(k); }, Date.parse('2026-12-30T12:00:00Z')); return { r, s }; };
let a = await round();
ok(!a.r.length && a.s.includes('sec:aibots'), 'open: the incident is closed', a);
cfg = { managedRules: { ai_bots: { active: true, action: 'deny' } } }; a = await round();
ok(a.r.length === 1 && a.r[0][0] === 'sec:aibots' && a.r[0][2].sample.includes('AI Bots'), 'closed: Hakim raises it and names what closes', a);
up = false; a = await round();
ok(!a.r.length && !a.s.includes('sec:aibots'), 'Vercel silent: neither raised nor closed', a);

// «Стратегия» 4.5: the numbers of 16–29.12 as Vercel gave them, with the day they took the whole site.
const real = { 'oai-searchbot': [4790, 7873, 1545, 29, 137, 197, 445, 433, 438, 620, 514, 210, 284, 407], gptbot: [4, 8289, 79, 5, 19, 31, 22, 64, 83, 84, 84, 43, 107, 91], claudebot: [0, 1767, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'claude-user': [0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 174, 237], 'chatgpt-user': [8, 20, 6, 12, 12, 8, 14, 5, 10, 6, 9, 7, 10, 13], perplexitybot: [2, 0, 4, 2, 0, 5, 0, 2, 0, 11, 0, 0, 0, 2] };
const NOW = Date.parse('2026-12-30T04:20:00Z');
let bots = real, vis = true, hidden = false, asked = 0, sent;
const old = globalThis.fetch;
globalThis.fetch = async (u, o) => { if (!String(u).includes('/observability/')) return old(u, o);
  asked++; sent = JSON.parse(o.body);
  const t0 = Date.parse(sent.timeRange.start);
  return { ok: vis, status: vis ? 200 : 403, json: async () => (vis ? { series: Object.entries(bots).flatMap(([botName, n]) => n.map((x, i) => ({ timestamp: new Date(t0 + i * 86400e3).toISOString(), dimensions: { botName }, values: { n: x } }))), meta: hidden ? { excludedIntervals: [{}] } : {} } : { error: { message: 'no' } }) }; };
const roundAt = async (t) => { const r = [], s = []; await secRound('x', async (k, level, _, extra) => { r.push([k, level, extra]); }, async (k) => { s.push(k); }, t); return { r, s }; };
up = true; cfg = {};
let v = await aiVisits(NOW);
ok(sent.timeRange.start === '2026-12-16T00:00:00Z' && sent.timeRange.end === '2026-12-30T00:00:00Z', 'asks 14 full days', sent.timeRange);
ok(v.usual === 575 && v.before === 481 && v.who[0].t === 'ChatGPT' && v.who[1].n === 411 && v.who[2].n === 15, 'usual day 575 against 481, and who came', v);
a = await roundAt(NOW);
ok(!a.r.length && a.s.includes('sec:aivisits'), 'the real two weeks: no alarm, though the sum fell from 25 000 to 4 000', a);
bots = Object.fromEntries(Object.entries(real).map(([k, n]) => [k, n.map((x, i) => (i < 7 ? x : Math.floor(x / 4)))])); a = await roundAt(NOW);
ok(a.r.length === 1 && a.r[0][0] === 'sec:aivisits' && a.r[0][1] === 'yellow' && /481/.test(a.r[0][2].sample), 'half as often: Hakim says it, with the numbers', a);
bots = { ...real, perplexitybot: [2, 1, 4, 2, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0] }; a = await roundAt(NOW);
ok(a.r.length === 1 && /Perplexity не заходил/.test(a.r[0][2].sample), 'one of them stopped coming: named', a);
ok(!aiDrop({ usual: 2, before: 10, who: [] }).length, 'too few before: silent');
vis = false; a = await roundAt(NOW);
ok(!a.r.length && !a.s.includes('sec:aivisits'), 'Vercel does not give the numbers: neither raised nor closed', a);
vis = true; hidden = true; a = await roundAt(NOW);
ok(!a.r.length && !a.s.includes('sec:aivisits'), 'a period hidden by Vercel is not «no visits»', a);
asked = 0; await roundAt(NOW + 5 * 3600e3); ok(asked === 0, 'other hours: not asked');
console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
