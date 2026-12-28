// «Сира» in «Сервисы» (27.12.2026): is the section open for this person? Only the answer is kept on the device; the page /sira
// asks the server itself every time (supabase/sira.sql, sira-nick.sql), so a remembered «yes» only shows the map while the answer
// is on the way: the keys of the episodes are never kept.
import { useEffect, useState } from 'react';
import { authMe } from './auth';
import { cloudMe, meRpc } from './cloud';
import { adminCall } from './isAdmin';

const K = 'lm.sira.me';
const AGAIN = 12 * 3600_000;
type Known = { u: string; ok: boolean; at: number };
const whoAmI = () => authMe()?.id || cloudMe()?.uid || '';
function known(): Known | null {
  const me = whoAmI();
  if (!me) return null;
  try { const k = JSON.parse(localStorage.getItem(K) || 'null') as Known | null; return k && k.u === me ? k : null; } catch { return null; }
}
export function siraKnown(ok: boolean) {
  const me = whoAmI();
  if (me) try { localStorage.setItem(K, JSON.stringify({ u: me, ok, at: Date.now() })); } catch { /* full */ }
}
export const siraMine = (): boolean => known()?.ok === true;

/** Asks the server at most twice a day and draws the screen again when the answer changed. */
export function useSira(): void {
  const [, draw] = useState(0);
  useEffect(() => {
    const k = known();
    if (!whoAmI() || (k && Date.now() - k.at < AGAIN)) return;
    const ask = async () => {
      const byMail = authMe() ? await adminCall<{ ok: boolean }>('lm_sira_me', {}) : null;
      const ok = byMail?.ok || (cloudMe() ? (await meRpc<{ ok: boolean }>('lm_sira_open', { p_peek: true })).ok : false);
      siraKnown(ok); if (ok !== (k?.ok ?? false)) draw((n) => n + 1);
    };
    ask().catch(() => { /* next time */ });
  }, []);
}
