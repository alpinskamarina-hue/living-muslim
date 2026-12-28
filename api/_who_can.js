// Who may use a room of «Штаб» through the server (26.12.2026): the owner, or a person of the team whose right in the
// section is «Делает» (supabase/karina-hq.sql, lm_can). Before that SQL is run only the owner, as always.
// Not a Vercel function (the «_»).
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function call(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return r.json();
}

/** 'owner' | 'member' | ''. */
export async function whoCan(section, token) {
  if (!token) return '';
  if ((await call('lm_is_admin', {}, token).catch(() => false)) === true) return 'owner';
  return (await call('lm_can', { p_section: section }, token).catch(() => false)) === true ? 'member' : '';
}

/** One line in the journal of the team, in the name of the person. Never stops the work. */
export const teamNote = (section, what, target, token) => call('lm_team_note', { p_section: section, p_what: what, p_target: String(target || '').slice(0, 120) }, token).catch(() => false);
