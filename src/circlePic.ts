// The picture of a circle (28.12.2026, Ильгиз: «чтобы запоминалось, кругов же много»). Server part: supabase/circle-photo.sql.
// Until that SQL is on the server nothing of it is shown and the circles keep the icons of their kind.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { cloudMe, cloudRpc, ensureMe, isCloud, isDm, meRpc, myCircles, serverHas } from './cloud';
import { snapGet, snapPut } from './snap';

/** 'lib:<id>' of the collection or a small square picture as a data URL; '' is the icon of the kind. */
export type Pic = string;
export const picSrc = (pic: Pic) => (pic.startsWith('lib:') ? `/app/circle-pics/${pic.slice(4)}.webp` : pic);

interface Rec { v: string; pic: Pic }
type Pics = Record<string, Rec>;
let pics: Pics | null = null;
const subs = new Set<() => void>();
const all = (): Pics => (pics ??= snapGet<Pics>('pics') ?? {});
const put = (p: Pics) => { pics = p; snapPut('pics', p); subs.forEach((f) => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export const useCirclePic = (code?: string): Pic => useSyncExternalStore(sub, () => (code ? all()[code]?.pic ?? '' : ''));
/** The pictures my circles already have: a new circle is offered others first. */
export const takenPics = () => Object.values(all()).map((r) => r.pic);

let has: Promise<boolean> | null = null;
export const picsReady = () => (has ??= isCloud ? serverHas('lm_circle_pics', { p_uid: null, p_token: null, p_have: {} }) : Promise.resolve(false)).then((r) => { if (!r) has = null; return r; });
export function usePicsReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { let on = true; void picsReady().then((r) => { if (on) setOk(r); }); return () => { on = false; }; }, []);
  return ok;
}

// Chosen, but the network was gone right then: sent again with the next look at the circles.
const WAIT = 'lm.picWait';
const waiting = (): Record<string, Pic> => { try { return JSON.parse(localStorage.getItem(WAIT) || '{}') ?? {}; } catch { return {}; } };
const setWaiting = (w: Record<string, Pic>) => { try { if (Object.keys(w).length) localStorage.setItem(WAIT, JSON.stringify(w)); else localStorage.removeItem(WAIT); } catch { /* */ } };

/** 'ok' | 'auth' | 'bad' | 'error' */
export async function setCirclePic(code: string, pic: Pic): Promise<string> {
  const r = await meRpc<string>('lm_circle_pic_set', { p_code: code, p_pic: pic }).catch(() => 'error');
  if (r === 'ok') {
    const p = { ...all() };
    if (pic) p[code] = { v: '', pic }; else delete p[code];
    put(p);
  }
  return r;
}
/** For a circle just made: the choice is not lost when the network is. */
export async function setNewPic(code: string, pic: Pic) {
  if (await setCirclePic(code, pic) !== 'error') return;
  setWaiting({ ...waiting(), [code]: pic });
}

let at = 0;
let busy: Promise<void> | null = null;
/** Fresh pictures of my circles, at most once a minute. Only the changed ones come down. */
export function refreshPics(force = false): Promise<void> {
  if (busy) return busy;
  if (!isCloud || !cloudMe() || !myCircles().some((c) => !isDm(c.code)) || (!force && Date.now() - at < 60000)) return Promise.resolve();
  return (busy = (async () => {
    if (!(await picsReady())) return;
    const w = waiting();
    for (const code of Object.keys(w)) if (await setCirclePic(code, w[code]) !== 'error') { const x = waiting(); delete x[code]; setWaiting(x); }
    const old = all();
    const r = await meRpc<Record<string, { v: string; pic?: Pic }> | null>('lm_circle_pics', { p_have: Object.fromEntries(Object.entries(old).map(([c, x]) => [c, x.v])) }).catch(() => null);
    if (!r) return;
    at = Date.now();
    const next: Pics = {};
    for (const [c, x] of Object.entries(r)) { const pic = x.pic ?? old[c]?.pic; if (pic) next[c] = { v: x.v, pic }; }
    // set on this phone while the answer was on its way
    for (const [c, x] of Object.entries(all())) if (x !== old[c]) next[c] = x;
    if (JSON.stringify(next) !== JSON.stringify(all())) put(next);
  })().finally(() => { busy = null; }));
}
/** Keeps the pictures fresh while a screen with circles is open. */
export function usePicsFresh() {
  useEffect(() => {
    void refreshPics();
    const f = () => { if (document.visibilityState === 'visible') void refreshPics(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
}

/** The picture on the page of an invitation, for someone who is not in the circle yet. */
export function useFacePic(code: string): Pic {
  const [pic, setPic] = useState('');
  useEffect(() => {
    let on = true;
    setPic('');
    if (code) void cloudRpc<string | null>('lm_circle_pic_face', { p_code: code }).then((p) => { if (on) setPic(p ?? ''); }).catch(() => {});
    return () => { on = false; };
  }, [code]);
  return pic;
}
/** «Найти круг»: pictures of open circles, by their public ids. */
export function useOpenPics(ids: string[]): Record<string, Pic> {
  const [m, setM] = useState<Record<string, Pic>>({});
  const key = ids.join();
  useEffect(() => {
    if (!key) return;
    let on = true;
    void cloudRpc<Record<string, Pic> | null>('lm_circle_pics_open', { p_ids: key.split(',') }).then((r) => { if (on && r) setM(r); }).catch(() => {});
    return () => { on = false; };
  }, [key]);
  return m;
}

/** «Нарисовать под название»: three pictures, or why not: 'limit' | 'busy' | 'words' (the name is not something to draw) | 'error' */
export async function drawPics(name: string, title: string, kind: string): Promise<Pic[] | 'limit' | 'busy' | 'words' | 'error'> {
  try {
    const me = await ensureMe(name);
    const r = await fetch('/api/circle-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'draw', uid: me.uid, token: me.token, title, kind }) });
    const j = await r.json().catch(() => null) as { pics?: Pic[]; error?: string } | null;
    if (j?.pics?.length) return j.pics;
    return j?.error === 'limit' || j?.error === 'busy' || j?.error === 'words' ? j.error : 'error';
  } catch { return 'error'; }
}
