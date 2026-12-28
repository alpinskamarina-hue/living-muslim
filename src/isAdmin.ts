// «Это владелец?» lives apart from the admin screens (components/Admin.tsx), so the app's first screen does not
// download the whole «Для владельца» (about 170 KB compressed) for every visitor. Only the owner opens those screens.
import { useEffect, useState } from 'react';
import { accessToken, authMe } from './auth';
import { setOwner } from './plan';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export async function adminCall<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) { let m = ''; try { const j = await r.json(); m = j.message || j.hint || ''; } catch { /* */ } throw new Error(`${r.status} ${m}`.trim()); }
  return (await r.json()) as T;
}

const CACHE = 'lm.admin';
/** True when the signed-in email is an owner. Remembered for the session so the menu row does not flicker. */
export function useIsAdmin(): boolean {
  const [ok, setOk] = useState(() => { try { return sessionStorage.getItem(CACHE) === '1'; } catch { return false; } });
  useEffect(() => {
    if (!authMe()) { setOk(false); setOwner(false); return undefined; }
    let off = false, n = 0, timer: ReturnType<typeof setTimeout> | undefined;
    // no answer (no network, the laptop has just woken up): the owner's «Штаб» stays as it was, and we ask again
    const later = () => { if (!off && n < 6) timer = setTimeout(ask, 2000 * 2 ** n++); };
    const ask = () => {
      adminCall<boolean>('lm_is_admin', {}).then((v) => {
        if (off) return;
        if (v === null && authMe()) { later(); return; }
        setOk(Boolean(v)); if (v !== null) setOwner(Boolean(v)); if (v) notTrackDefault(); try { sessionStorage.setItem(CACHE, v ? '1' : '0'); } catch { /* */ }
      }).catch((e) => { if (!/^404/.test(String((e as Error)?.message))) later(); /* 404: server without admin.sql yet */ });
    };
    ask();
    return () => { off = true; clearTimeout(timer); };
  }, []);
  return ok;
}

// The owner's own phone is not counted in visits (public/hit.js reads lm.notrack). On by default for the owner;
// '0' means he switched it off himself, so it is left alone.
export const NOTRACK = 'lm.notrack';
function notTrackDefault() { try { if (localStorage.getItem(NOTRACK) === null) localStorage.setItem(NOTRACK, '1'); } catch { /* */ } }
