// Шаг 5 «Таблица задач» (20.12.2026, supabase/team-runs.sql): the team's tasks are one row each in lm_team_tasks, and
// every writer sends only what it changed (lm_tasks_patch with the push secret, lm_tasks_patch_admin with the owner's
// token). Before this, 15 places wrote the whole list back and the last one erased the others' changes.
// tasksWrite(before, after) works out the change itself, so a place that used to write `after` whole only has to say
// what it read (`before`). If team-runs.sql is not run yet, it writes the whole list as before.
import { SVC, svcRpc, svcSecret } from './_svc_owner.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function call(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const e = new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 160)}`);
    e.status = r.status;
    throw e;
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What changed from `before` to `after` (lists of tasks with id): {patch: {id: {field: value|null}}, add: [...], del: [...]}. */
export function tasksDiff(before, after) {
  const was = new Map((before || []).filter((x) => x && x.id).map((x) => [x.id, x]));
  const now = new Map((after || []).filter((x) => x && x.id).map((x) => [x.id, x]));
  const patch = {}, add = [], del = [];
  for (const [id, y] of now) {
    const x = was.get(id);
    if (!x) { add.push(JSON.parse(JSON.stringify(y))); continue; }
    const p = {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (k === 'id') continue;
      const a = x[k], b = y[k];
      if (b === undefined) { if (a !== undefined) p[k] = null; } else if (!same(a, b)) p[k] = b;
    }
    if (Object.keys(p).length) patch[id] = JSON.parse(JSON.stringify(p, (_, v) => (v === undefined ? null : v)));
  }
  // a task that fell off the end (the list is trimmed to 200 and 30 days) is not deleted: the base trims it itself
  for (const id of was.keys()) if (!now.has(id) && (after || []).length < 200) del.push(id);
  return { patch, add, del };
}

let missing = false; // team-runs.sql not run: write the whole list as before

/**
 * Save the change from `before` to `after`.
 * secret — the push secret (cron); token — the owner's token, or SVC (the server acting for him: uses the secret).
 * legacy — how to write the whole list when the table is not there yet: async (list) => void.
 */
export async function tasksWrite(before, after, { by = 'server', secret = '', token = '', legacy } = {}) {
  const d = tasksDiff(before, after);
  if (!Object.keys(d.patch).length && !d.add.length && !d.del.length) return 0;
  const sec = secret || (token === SVC ? svcSecret() : '') || (!token ? process.env.PUSH_SECRET || '' : '');
  if (!missing) {
    try {
      const args = { p_patch: d.patch, p_add: d.add, p_del: d.del, p_by: String(by).slice(0, 60) };
      const n = sec ? await call('lm_tasks_patch', { p_secret: sec, ...args }) : await call('lm_tasks_patch_admin', args, token);
      if (n !== null && n !== undefined) return n;
    } catch (e) {
      // 404 = the function is not in the base yet
      if (e.status === 404) missing = true; else throw e;
    }
  }
  if (legacy) { await legacy(after); return -1; }
  if (sec) await call('lm_rashid_save', { p_secret: sec, p_kv: [{ k: 'tasks', v: { list: after } }], p_st: {} });
  else if (token === SVC) await svcRpc('lm_rashid_kv_set', { p_k: 'tasks', p_v: { list: after } });
  else await call('lm_rashid_kv_set', { p_k: 'tasks', p_v: { list: after } }, token);
  return -1;
}

/** Change fields of tasks by id without having the list: {id: {field: value|null}}. */
export async function tasksPatch(patch, { by = 'server', secret = '', token = '' } = {}) {
  if (!patch || !Object.keys(patch).length) return 0;
  const sec = secret || (token === SVC ? svcSecret() : '') || (!token ? process.env.PUSH_SECRET || '' : '');
  if (!missing) {
    try {
      const args = { p_patch: patch, p_add: [], p_del: [], p_by: String(by).slice(0, 60) };
      const n = sec ? await call('lm_tasks_patch', { p_secret: sec, ...args }) : await call('lm_tasks_patch_admin', args, token);
      if (n !== null && n !== undefined) return n;
    } catch (e) {
      if (e.status === 404) missing = true; else throw e;
    }
  }
  const view = sec ? await call('lm_rashid_recent', { p_secret: sec, p_days: 1 }) : token === SVC ? await svcRpc('lm_rashid_state', { p_days: 1 }) : await call('lm_rashid_state', { p_days: 1 }, token);
  const list = view?.tasks?.list;
  if (!list) return 0;
  const next = list.map((x) => {
    const p = patch[x.id];
    if (!p) return x;
    const y = { ...x };
    for (const [k, v] of Object.entries(p)) { if (v === null || v === undefined) delete y[k]; else y[k] = v; }
    return y;
  });
  await tasksWrite(list, next, { by, secret: sec, token });
  return -1;
}

/** Only for tests. */
export const _tasksReset = () => { missing = false; };
