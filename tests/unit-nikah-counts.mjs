// Мухтасиб knows how many profiles of «Никах» there are (api/_agent_ask.js nikahCounts). No database: the answers of
// Supabase are faked. Run: node tests/unit-nikah-counts.mjs
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st });
let db = {};
const asked = [];
globalThis.fetch = async (u, o = {}) => {
  let fn = String(u).split('/rpc/')[1];
  const b = JSON.parse(o.body || '{}');
  if (fn === 'lm_team_owner_call') { fn = b.p_fn; if (fn === 'lm_mh_nikah') return json({ message: 'fn not allowed' }, 400); }
  asked.push(fn);
  return fn in db ? json(db[fn]) : json({ message: 'no fn' }, 404);
};
const { agentAsk, nikahCounts } = await import('../api/_agent_ask.js');
const { SVC, svcUse } = await import('../api/_svc_owner.js');
const full = {
  lm_is_admin: true, lm_mh_state: { wait: [] },
  lm_admin_nikah: { profiles: 8, listed: 7, sisters: 2, reports: [{ name: 'СЕКРЕТ', about: 'СЕКРЕТ' }] },
  lm_mh_nikah: { queue: 0, owner: 1, rechk: 0, shown: 7, list: [{ name: 'СЕКРЕТ' }] },
};
db = full;
let c = await nikahCounts('t');
check(c.total === 8 && c.published === 7 && c.published_sisters === 2 && c.open_complaints === 1, 'all, published, sisters, complaints');
check(c.waiting_for_your_check === 0 && c.waiting_for_owner === 1, 'waiting: 0 stays 0');
let sys = '';
const res = { status(x) { this.code = x; return this; }, json(x) { this.body = x; return this; } };
const client = { messages: { create: async (p) => { sys = p.system; return { content: [{ type: 'text', text: 'Всего 8' }], usage: {} }; } } };
await agentAsk(res, { agent: 'muhtasib', q: 'Сколько анкет?' }, 't', { hq: client });
check(res.code === 200 && sys.includes('"nikah_profiles_now":{"total":8,"published":7'), 'the counts go to the model');
check(!sys.includes('СЕКРЕТ'), 'no names and no texts of profiles');
svcUse('secret');
c = await nikahCounts(SVC);
check(c.total === 8 && c.waiting_for_your_check === 'not visible in this answer', 'a task answered by the server: what it may not read is not 0');
db = { lm_is_admin: true };
c = await nikahCounts('t');
check(c.total === 'not visible in this answer' && c.open_complaints === 'not visible in this answer', 'no answer of the base is not 0');
if (fails) process.exit(1);
