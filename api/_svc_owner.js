// «Связи» (08.12.2026, макет team-boost экран 6): a task between the assistants is answered on the server every 15 minutes,
// without the owner opening «Штаб». The answering code reads the owner's own data with his token; here the token is the
// word 'svc' and each such read goes through lm_team_owner_call (supabase/team-boost.sql): only the owner's read
// functions named there, with the push secret. Nothing else is opened.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
export const SVC = 'svc';
let SECRET = '';
/** Set once per cron run (the push secret). */
export const svcUse = (secret) => { SECRET = secret || ''; };
/** The push secret of this run (api/_tasks_db.js writes the tasks with it). */
export const svcSecret = () => SECRET;
export async function svcRpc(fn, args) {
  if (!SECRET) throw new Error(`${fn} svc: no secret`);
  const r = await fetch(`${SB}/rest/v1/rpc/lm_team_owner_call`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: SECRET, p_fn: fn, p_args: args || {} }), signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`${fn} svc ${r.status} ${(await r.text()).slice(0, 120)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
