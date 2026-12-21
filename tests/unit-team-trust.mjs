// «Доверие по риску» (20.12.2026): what goes out by itself, the night and the daily limit, trust going down, «Снять».
// node tests/unit-team-trust.mjs
import assert from 'node:assert/strict';
const { smallFix, sfAutoAt, nightMove, teamTrustTick, MAX_DAY } = await import('../api/_team_trust.js');
const { amsterdam } = await import('../api/_safir.js');

let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const H = 3600000;
const noonAms = (dayOff = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + dayOff); d.setUTCHours(11, 0, 0, 0); return d.getTime(); };

await ok('small fix vs new text', () => {
  assert.equal(smallFix('…и пусть каждый са дела будет ради Аллаха', '…и пусть каждое дело будет ради Аллаха'), true);
  assert.equal(smallFix('Короткий пост о терпении и о том, как сохранить спокойствие', 'Совсем другой текст о другом'), false);
  assert.equal(smallFix('', 'x'), false);
});
await ok('night 22:00–07:00 Amsterdam moves to 07:30', () => {
  const late = noonAms() + 11 * H; // 23:00 or so in Amsterdam
  const m = amsterdam(new Date(nightMove(late)));
  assert.equal(`${m.hh}:${m.mm}`, '7:30');
  const day = noonAms();
  assert.equal(nightMove(day), day);
});
await ok('only a Telegram post with text, from the plan, not stopped, not old', () => {
  const now = noonAms();
  const x = { id: 5, kind: 'tg', status: 'script', at: new Date(now + 20 * 60000).toISOString(), script: { text: 'пост' } };
  assert.ok(sfAutoAt(x, {}, now));
  assert.equal(sfAutoAt({ ...x, kind: 'reel' }, {}, now), 0);
  assert.equal(sfAutoAt({ ...x, status: 'plan' }, {}, now), 0);
  assert.equal(sfAutoAt({ ...x, script: { text: '' } }, {}, now), 0);
  assert.equal(sfAutoAt(x, { trust: { stop_ids: [5] } }, now), 0);
  assert.equal(sfAutoAt(x, { trust: { safir_tg: false } }, now), 0);
  assert.equal(sfAutoAt(x, { trust: { all_off: true } }, now), 0);
  assert.equal(sfAutoAt({ ...x, at: new Date(now - 7 * H).toISOString() }, {}, now), 0);
});
await ok('src/hands.ts has the same rules', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../src/hands.ts', import.meta.url), 'utf8');
  for (const k of ['safir_tg', 'safir_typo', 'rashid_week', 'bashir_old']) assert.ok(s.includes(`${k}: {`), k);
  assert.ok(s.includes("at < now - 6 * 3600000"));
});

// ---- the tick with a fake base ----
const calls = [];
let CFG = {};
let ITEMS = [];
let TASKS = [];
let BASHIR = [];
let RECENT = [];
globalThis.fetch = async (url, o = {}) => {
  const body = o.body ? JSON.parse(o.body) : {};
  let fn = String(url).split('/rpc/')[1];
  let args = body;
  if (fn === 'lm_team_owner_call') { fn = body.p_fn; args = body.p_args; }
  calls.push({ fn, args });
  const j = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v), json: async () => v });
  if (fn === 'lm_team_hands') return j({ cfg: CFG });
  if (fn === 'lm_safir_data') return j({ cfg: { hired: true }, items: ITEMS });
  if (fn === 'lm_rashid_state') return j({ cfg: { hired: true }, tasks: { list: TASKS } });
  if (fn === 'lm_bashir_state') return j({ items: BASHIR });
  if (fn === 'lm_bashir_act') return j({ r: 'ok' });
  if (fn === 'lm_katiba_list') return j({ drafts: [] });
  if (fn === 'lm_team_acts_recent') return j(RECENT);
  if (fn === 'lm_team_act_add') return j(1);
  return j(null);
};
const soon = (m) => new Date(Date.now() + m * 60000).toISOString();

await ok(`Сафир: posts due in 35 min go out, at most ${MAX_DAY} a day; a later one waits`, async () => {
  calls.length = 0;
  const h = amsterdam().hh;
  ITEMS = [1, 2, 3, 4].map((id) => ({ id, kind: 'tg', status: 'script', at: soon(5 + id), topic: `t${id}`, script: { text: 'x' } }))
    .concat([{ id: 9, kind: 'tg', status: 'script', at: soon(180), topic: 'later', script: { text: 'x' } }]);
  await teamTrustTick('s');
  const sched = calls.filter((c) => c.fn === 'lm_safir_srv').map((c) => c.args.p_upd[0]);
  if (h >= 7 && h < 21) {
    assert.equal(sched.length, MAX_DAY);
    assert.ok(sched.every((u) => u.patch.status === 'sched' && u.patch.script.auto));
    assert.ok(!sched.some((u) => u.id === 9));
  } else assert.ok(sched.length <= MAX_DAY); // at night they move to 07:30 and wait
  const j = calls.filter((c) => c.fn === 'lm_team_act_add').map((c) => c.args.p_a).filter((a) => a.kind === 'safir_auto');
  assert.equal(j.length, sched.length);
  if (j[0]) assert.deepEqual(j[0].undo, { fn: 'safir_unpub', id: j[0].data.id });
  ITEMS = [];
});
await ok('Рашид: weekly tasks go to the team without «Поставить» (after 30 min)', async () => {
  calls.length = 0;
  TASKS = [{ id: 'w1', to: 'hakim', st: 'new', t: 'проверь', at: new Date(Date.now() - H).toISOString() }, { id: 'w2', to: 'katiba', st: 'new', t: 'пост', at: new Date().toISOString() }];
  await teamTrustTick('s');
  // шаг 5 (api/_tasks_db.js): only the change of w1 goes, w2 is not touched
  const p = calls.find((c) => c.fn === 'lm_tasks_patch').args.p_patch;
  assert.equal(p.w1.st, 'ok');
  assert.ok(!p.w2);
  TASKS = [];
});
await ok('Башир: drafts older than 3 days to the archive, one journal line with «Вернуть»', async () => {
  calls.length = 0;
  BASHIR = [{ id: 1, status: 'draft', created: new Date(Date.now() - 5 * 86400000).toISOString() }, { id: 2, status: 'draft', created: new Date().toISOString() }];
  await teamTrustTick('s');
  assert.deepEqual(calls.filter((c) => c.fn === 'lm_bashir_act').map((c) => [c.args.p_id, c.args.p_act]), [[1, 'skip']]);
  const a = calls.filter((c) => c.fn === 'lm_team_act_add').map((c) => c.args.p_a).find((x) => x.kind === 'bashir_old');
  assert.deepEqual(a.undo, { fn: 'bashir_back', ids: [1] });
  BASHIR = [];
});
await ok('trust goes down after 2 «Снять» in a week, and notifies', async () => {
  calls.length = 0;
  RECENT = [{ kind: 'safir_auto', status: 'undone', at: new Date().toISOString(), note: 'Откатил Ильгиз: не та картинка' }, { kind: 'safir_auto', status: 'undone', at: new Date().toISOString(), note: 'Откатил Ильгиз' }];
  await teamTrustTick('s');
  const set = calls.find((c) => c.fn === 'lm_team_hands_srv_set');
  assert.equal(set.args.p_cfg.trust.safir_tg, false);
  assert.match(set.args.p_cfg.trust.back.safir_tg.why, /не та картинка/);
  // undos from before the owner gave trust back do not count again
  calls.length = 0;
  CFG = { trust: { up: { safir_tg: new Date(Date.now() + 1000).toISOString() } } };
  await teamTrustTick('s');
  assert.equal(calls.filter((c) => c.fn === 'lm_team_hands_srv_set').length, 0);
  RECENT = []; CFG = {};
});
await ok('«Всё через меня» stops everything', async () => {
  calls.length = 0;
  CFG = { trust: { all_off: true } };
  ITEMS = [{ id: 1, kind: 'tg', status: 'script', at: soon(5), topic: 't', script: { text: 'x' } }];
  assert.equal(await teamTrustTick('s'), 'trust: all off');
  assert.equal(calls.filter((c) => c.fn === 'lm_safir_srv').length, 0);
  CFG = {}; ITEMS = [];
});
console.log(`\n${n} ok`);
