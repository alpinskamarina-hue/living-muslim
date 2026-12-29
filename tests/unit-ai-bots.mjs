// Robots of AI go through (api/_security.js, THE RULE; «Стратегия» 4.4): what counts as closed, and what Hakim says about it.
// Run: node tests/unit-ai-bots.mjs
import { aiShut, secRound } from '../api/_security.js';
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
const round = async () => { const r = [], s = []; await secRound('x', async (k, level, _, extra) => { r.push([k, level, extra]); }, async (k) => { s.push(k); }); return { r, s }; };
let a = await round();
ok(!a.r.length && a.s.includes('sec:aibots'), 'open: the incident is closed', a);
cfg = { managedRules: { ai_bots: { active: true, action: 'deny' } } }; a = await round();
ok(a.r.length === 1 && a.r[0][0] === 'sec:aibots' && a.r[0][2].sample.includes('AI Bots'), 'closed: Hakim raises it and names what closes', a);
up = false; a = await round();
ok(!a.r.length && !a.s.includes('sec:aibots'), 'Vercel silent: neither raised nor closed', a);
console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
