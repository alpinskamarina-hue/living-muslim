// «Сира» in «Сервисы» (27.12.2026): is the section open for this person? Only the answer is kept on the device; the page /sira
// asks the server itself every time (supabase/sira.sql), so a remembered «yes» opens nothing.
import { useEffect, useState } from 'react';
import { authMe } from './auth';
import { adminCall } from './isAdmin';

const K = 'lm.sira.me';
const AGAIN = 12 * 3600_000;
type Known = { u: string; ok: boolean; at: number };
function known(): Known | null {
  const me = authMe();
  if (!me) return null;
  try { const k = JSON.parse(localStorage.getItem(K) || 'null') as Known | null; return k && k.u === me.id ? k : null; } catch { return null; }
}
export function siraKnown(ok: boolean) {
  const me = authMe();
  if (me) try { localStorage.setItem(K, JSON.stringify({ u: me.id, ok, at: Date.now() })); } catch { /* full */ }
}
export const siraMine = (): boolean => known()?.ok === true;

/** Asks the server at most twice a day and draws the screen again when the answer changed. */
export function useSira(): void {
  const [, draw] = useState(0);
  useEffect(() => {
    const k = known();
    if (!authMe() || (k && Date.now() - k.at < AGAIN)) return;
    adminCall<{ ok: boolean }>('lm_sira_me', {}).then((m) => { if (!m) return; siraKnown(m.ok); if (m.ok !== (k?.ok ?? false)) draw((n) => n + 1); }).catch(() => { /* next time */ });
  }, []);
}
