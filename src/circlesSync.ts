// The list of my circles is the same on the phone and on the laptop (28.12.2026, Ильгиз). It is kept on each device
// (cloud.ts, 'lm.cloud') and used to come from the server only once, at sign-in: a circle made on the phone later never
// came to the laptop. Now the device compares its list with the server's when the app opens, comes back to the screen and every 30 s.
import { authMe } from './auth';
import { applyCircles, callGuard, cloudMe, isCloud, isDm, kindId, meRpc, myCircles, type CircleRef } from './cloud';
import { loadDms } from './dm';

const SEEN = 'lm.circ.srv'; // {u, codes}: what the server listed last; only such a circle can be «left on another device»
const EVERY = 30_000;
let asked = 0, busy = false;
/** Not in the server's list and never seen there: how many answers in a row. Such chats stayed in the list for ever (29.12.2026). */
const ghosts = new Map<string, number>();

const typing = () => { const e = document.activeElement as HTMLElement | null; return Boolean(e && (/^(INPUT|TEXTAREA)$/.test(e.tagName) || e.isContentEditable)); };
const codes = () => myCircles().map((c) => c.code).join();

export async function syncCircles(force = false): Promise<void> {
  const me = cloudMe();
  if (!isCloud || !authMe() || !me || busy || (!force && Date.now() - asked < EVERY / 2)) return;
  asked = Date.now(); busy = true;
  try {
    // first the chats of two: they are in the server's list as well, and must not look like circles
    if (!(await loadDms())) return;
    const before = codes();
    const list = await meRpc<{ code: string; title: string; kind: string }[] | null>('lm_circles').catch(() => null);
    // an empty answer is also what a refused token gets: nothing is taken away because of it
    if (!list?.length || cloudMe()?.uid !== me.uid) return;
    let seen: string[] = [];
    try { const s = JSON.parse(localStorage.getItem(SEEN) || 'null'); if (s?.u === me.uid && Array.isArray(s.codes)) seen = s.codes; } catch { /* */ }
    const on = new Set(list.map((c) => c.code)), mine = myCircles(), have = new Set(mine.map((c) => c.code));
    const gone: string[] = [];
    for (const c of mine) {
      if (on.has(c.code)) { ghosts.delete(c.code); continue; }
      if (!seen.includes(c.code)) {
        // maybe just joined here: only after three answers without it, and when the circle itself says that I am not in it
        const n = (ghosts.get(c.code) ?? 0) + 1;
        ghosts.set(c.code, n);
        if (n < 3 || (await meRpc<unknown>('lm_chat_list', { p_code: c.code, p_after: 1, p_before: 2 }).catch(() => 1)) !== null) continue;
      }
      // taken out by the owner: the circle itself says so (Circle.tsx), it does not just vanish
      const out = await meRpc<boolean | unknown[]>('lm_kicked', { p_code: c.code }).catch(() => true);
      if (out !== true) gone.push(c.code);
    }
    const add: CircleRef[] = list.filter((c) => !have.has(c.code) && !isDm(c.code)).map((c) => ({ code: c.code, title: c.title, kind: kindId(c.kind) }));
    const named: CircleRef[] = list.filter((c) => c.title && have.has(c.code) && !isDm(c.code)).map((c) => ({ code: c.code, title: c.title, kind: kindId(c.kind) }));
    // joined or left something here while the server was answering: the answer is old, the next one counts
    if (before !== codes()) return;
    const first = !currentHere(), closes = gone.includes(cloudMe()?.circle ?? '');
    if ((closes || (first && add.length)) && (callGuard.live() || typing())) return; // the page would be built anew: later
    const changed = applyCircles(add, named, gone);
    try { localStorage.setItem(SEEN, JSON.stringify({ u: me.uid, codes: [...on] })); } catch { /* */ }
    if (!changed) return;
    if (closes || (first && add.length)) { location.reload(); return; }
    window.dispatchEvent(new Event('lm-circles'));
  } finally { busy = false; }
}
const currentHere = () => { const me = cloudMe(); return Boolean(me?.circle && me.circles?.some((c) => c.code === me.circle)); };

/** Starts once with the app. */
export function watchCircles(): () => void {
  const go = () => { if (document.visibilityState === 'visible') void syncCircles(); };
  const t0 = setTimeout(go, 1500), t = setInterval(go, EVERY);
  document.addEventListener('visibilitychange', go); window.addEventListener('focus', go);
  return () => { clearTimeout(t0); clearInterval(t); document.removeEventListener('visibilitychange', go); window.removeEventListener('focus', go); };
}
