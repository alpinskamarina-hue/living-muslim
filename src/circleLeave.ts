// Leaving a circle, handing it over, deleting it and bringing it back (supabase/circle-leave.sql, 27.12.2026).
// Until that SQL is on the server hasLeave() is false and the circle keeps its old «Покинуть круг».
import { useEffect, useState } from 'react';
import { callGuard, forgetCircle, isCloud, keepCircle, kindId, meRpc, myCircles, serverHas } from './cloud';

export const hasLeave = () => serverHas('lm_circle_leave', { p_uid: null, p_token: null, p_code: null, p_next: null });

/** 'ok' | 'next' | 'alone' | 'dm' | 'auth' | 'error' */
export const leaveIt = (code: string, next?: string) => meRpc<string>('lm_circle_leave', { p_code: code, p_next: next ?? null }).catch(() => 'error');
/** 'ok' | 'not_owner' | 'dm' | 'auth' | 'error' */
export const deleteIt = (code: string) => meRpc<string>('lm_circle_delete', { p_code: code }).catch(() => 'error');
/** null: too late. undefined: no answer from the server. */
export const restoreIt = (code: string) => meRpc<{ code: string; title: string; kind: string } | null>('lm_circle_restore', { p_code: code })
  .then((r) => { if (r) put({ ...last, mine: last.mine.filter((x) => x.code !== code) }); return r; }).catch(() => undefined);

export interface Mine { code: string; title: string; kind: string; until: string }
export interface Gone { code: string; title: string; kind: string; by: string; g: string }
interface Answer { mine: Mine[]; gone: Gone[]; back: { code: string; title: string; kind: string }[] }
const NONE: Answer = { mine: [], gone: [], back: [] };

let last: Answer = NONE;
let asked = 0;
const subs = new Set<(a: Answer) => void>();
const put = (a: Answer) => { last = a; subs.forEach((f) => f(a)); };

/** Asks what was deleted or came back, and makes the list on this phone match. */
export async function refreshGone(force = false) {
  if (!isCloud || (!force && Date.now() - asked < 20000)) return;
  asked = Date.now();
  const a = await meRpc<Answer | null>('lm_circle_gone', {}).catch(() => null);
  if (!a) return;
  const had = myCircles().length;
  const open = [...a.gone, ...a.mine].filter((x) => forgetCircle(x.code)).length > 0;
  for (const c of a.back) {
    keepCircle({ code: c.code, title: c.title, kind: kindId(c.kind) });
    void meRpc('lm_circle_gone_ok', { p_code: c.code, p_back: true }).catch(() => {});
  }
  put(a);
  // the circle on the screen is gone, or the first one is back: the whole tab is built anew
  if ((open || (!had && a.back.length > 0)) && !callGuard.live()) { try { sessionStorage.setItem('lm.tab', 'circle'); } catch { /* */ } location.reload(); }
}

export function useGone(): Answer {
  const [a, setA] = useState(last);
  useEffect(() => {
    subs.add(setA);
    void refreshGone();
    const v = () => { if (document.visibilityState === 'visible') void refreshGone(); };
    document.addEventListener('visibilitychange', v);
    const t = setInterval(v, 60000);
    return () => { subs.delete(setA); document.removeEventListener('visibilitychange', v); clearInterval(t); };
  }, []);
  return a;
}

export async function goneSeen(code: string) {
  put({ ...last, gone: last.gone.filter((x) => x.code !== code) });
  await meRpc('lm_circle_gone_ok', { p_code: code, p_back: false }).catch(() => {});
}

/** Those who wrote in the chat and left: their messages keep the name. */
export function useLeft(code: string | undefined): Record<string, { name: string; avatarUrl: string; color: string }> {
  const [l, setL] = useState<{ code?: string; who: Record<string, { name: string; avatarUrl: string; color: string }> }>({ who: {} });
  useEffect(() => {
    if (!isCloud || !code) return;
    let on = true;
    void hasLeave().then((h) => (h ? meRpc<{ uid: string; name: string; color: string }[]>('lm_circle_left', { p_code: code }) : []))
      .then((r) => { if (on) setL({ code, who: Object.fromEntries((r ?? []).map((u) => [u.uid, { name: u.name, color: u.color, avatarUrl: '' }])) }); }).catch(() => {});
    return () => { on = false; };
  }, [code]);
  return l.code === code ? l.who : {};
}
