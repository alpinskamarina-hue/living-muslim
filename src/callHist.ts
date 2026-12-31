// Call history, «Круг» → «Звонки» (24.12.2026): what supabase/call-history.sql keeps and shows. The screens are in
// components/CallHistory.tsx. The calls themselves are made by calls.ts and room.ts.
import { useCallback, useEffect, useState } from 'react';
import { isCloud, meRpc, serverHas } from './cloud';
import type { AvatarPick } from './avatar';
import { useCall } from './calls';
import { useRoom } from './room';
import { _t } from './i18n';

/** A private call, or a conversation of a circle (then `uid` is who started it and `name` is the circle). */
export interface HistItem {
  t: 'call' | 'room'; id: string; code: string; at: string; out: boolean; k: string; sec: number;
  /** how long it rang */ rang: number;
  miss: boolean; uid: string; name: string; color: string; avatar: AvatarPick; photo: string; kind: string; people: number; /** I was in it */ mine: boolean; /** a video call (dm-video.sql) */ v?: boolean;
}
export interface HistPage { items: HistItem[]; more: boolean; total: { n: number; sec: number } | null }
export interface HistRoom { id: string; code: string; at: string; sec: number; starter: string; who: { uid: string; name: string; color: string; avatar: AvatarPick; photo: string; sec: number }[] }
/** Calls in a row that make one line: «Абдуллах (3)». */
export interface HistRow { it: HistItem; ids: string[] }

let readyP: Promise<boolean> | null = null;
/** The database part (call-history.sql) is there. Until then there is no «Звонки» tab. */
export function histReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.histOn') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_calls_new', { p_uid: null, p_token: '' }).then((ok) => { if (ok) try { sessionStorage.setItem('lm.histOn', '1'); } catch { /* */ } return ok; });
  return readyP;
}
export function useHistReady() {
  const [ok, setOk] = useState(() => { try { return sessionStorage.getItem('lm.histOn') === '1'; } catch { return false; } });
  useEffect(() => { void histReady().then(setOk); }, []);
  return ok;
}

export const histPage = (p: { missed?: boolean; before?: string; peer?: string } = {}) =>
  meRpc<HistPage | null>('lm_calls_list', { p_missed: Boolean(p.missed), p_before: p.before ?? null, p_peer: p.peer ?? null }).catch(() => null);
export const histRoom = (id: string) => meRpc<HistRoom | null>('lm_calls_room', { p_room: id }).catch(() => null);
/** Removes from my own list: some calls, everything with one person, or (nothing given) all of it. */
export const histHide = (p: { ids?: string[]; peer?: string } = {}) =>
  meRpc<boolean>('lm_calls_hide', { p_ids: p.ids ?? null, p_peer: p.peer ?? null }).catch(() => false);

/** Runs `f` now and then, and soon after a call of mine is over. */
export function useCallsRefresh(on: boolean, f: () => void) {
  const call = useCall(), room = useRoom();
  const busy = Boolean(call || room);
  useEffect(() => {
    if (!on) return;
    const go = () => { if (document.visibilityState === 'visible') f(); };
    const first = window.setTimeout(go, busy ? 1500 : 0);
    const t = window.setInterval(go, 30000);
    window.addEventListener('lm-bell', go); document.addEventListener('visibilitychange', go);
    return () => { clearTimeout(first); clearInterval(t); window.removeEventListener('lm-bell', go); document.removeEventListener('visibilitychange', go); };
  }, [on, busy, f]);
}

/** The red number on «Звонки»: how many people have a missed call I have not seen. */
export function useMissed(on: boolean): [number, () => void] {
  const [n, setN] = useState(0);
  const load = useCallback(() => { void meRpc<number | null>('lm_calls_new').then((x) => setN(x ?? 0)).catch(() => {}); }, []);
  useCallsRefresh(on, load);
  return [n, () => setN(0)];
}

const dayOf = (iso: string) => new Date(iso).toDateString();
/** The same person, the same day, the same unanswered kind, one after another: one line. A talk always has its own. */
export function histRows(l: HistItem[]): HistRow[] {
  const o: HistRow[] = [];
  for (const it of l) {
    const p = o[o.length - 1];
    if (p && it.t === 'call' && p.it.t === 'call' && p.it.uid === it.uid && !talked(it) && !talked(p.it) && p.it.miss === it.miss && p.it.out === it.out && dayOf(p.it.at) === dayOf(it.at)) p.ids.push(it.id);
    else o.push({ it, ids: [it.id] });
  }
  return o;
}
export const talked = (x: { k: string; sec: number }) => x.k === 'done' || x.sec > 0;

/** «45 сек», «4 мин 12 сек», «18 мин», «1 ч 26 мин». */
export function lenOf(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m >= 60) return _t("{0} ч {1} мин", Math.floor(m / 60), m % 60);
  if (m >= 10 || (m && sec % 60 === 0)) return _t("{0} мин", m);
  return m ? _t("{0} мин {1} сек", m, sec % 60) : _t("{0} сек", sec);
}
/** Why there was no talk. */
export const noTalk = (k: string) => (k === 'declined' ? _t("отклонён") : k === 'cancelled' ? _t("отменён") : k === 'busy' ? _t("занято") : k === 'fail' ? _t("не соединилось") : _t("без ответа"));
