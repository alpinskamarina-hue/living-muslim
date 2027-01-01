// The circle «Работа по миру» on the phone (supabase/jobs-circle.sql, mockup approved 01.01.2027): its posts, «Вступить», the way in and back.
// The vacancies themselves are drawn by components/CircleJobs.tsx, downloaded only where a digest is shown.
import { useCallback, useEffect, useState } from 'react';
import { cloudMe, cloudRpc, ensureMe, isCloud, meRpc, serverHas, signupName } from './cloud';
import { snapGet, snapPut } from './snap';
import { jobsCircleGet, postSeen, type Post, type PostList } from './posts';
import { track } from './usage';
import type { SocComment } from './social';

const SNAP = 'posts.jobs';
/** Joined: the circle stands in «Чаты» with the number of what is new. The mark on this phone follows the server (supabase/jobs-group.sql);
 *  who joined before the server counted people is added there by the first look (SYNC is not set yet). */
const IN = 'lm.jobsCircle', SYNC = 'lm.jobsCircleSrv', EV = 'lm-jobscircle';
const has = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const put = (k: string, on: boolean) => { try { if (on) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } catch { /* */ } };
export const inJobs = (): boolean => has(IN);
const mark = (on: boolean) => { put(IN, on); window.dispatchEvent(new Event(EV)); };
export function useInJobs(): boolean {
  const [v, set] = useState(inJobs);
  useEffect(() => { const f = () => set(inJobs()); window.addEventListener(EV, f); return () => window.removeEventListener(EV, f); }, []);
  return v;
}

// ----- the open group (supabase/jobs-group.sql): how many are in, the chat, what is new -----
export interface JobsGroup { n: number; in: boolean; mute: boolean; new: number; last: { by: string; body: string; at: string; mine: boolean } | null }
export type TalkMsg = SocComment & { re: { by: string; body: string } | null };
let group: JobsGroup | null = null;
const tell = (g: JobsGroup | null) => { if (!g) return; group = g; window.dispatchEvent(new Event(EV)); };
/** False until jobs-group.sql is run: then there is no number and no «Общение», and joining is only the mark on this phone. */
const ready = () => (isCloud ? serverHas('lm_jobs_group', { p_uid: null, p_token: null }) : Promise.resolve(false));
async function look() {
  if (!(await ready())) return;
  const me = cloudMe();
  let g = await cloudRpc<JobsGroup>('lm_jobs_group', { p_uid: me?.uid ?? null, p_token: me?.token ?? null }).catch(() => null);
  if (!g) return;
  if (g.in) { put(IN, true); put(SYNC, true); }
  else if (has(SYNC)) { put(IN, false); put(SYNC, false); } // left on another phone
  else if (inJobs() && me) { g = (await meRpc<JobsGroup | null>('lm_jobs_join', { p_on: true }).catch(() => null)) ?? g; put(SYNC, g.in); }
  tell(g);
}
/** False: no connection, nothing changed. */
export async function joinJobs(on: boolean): Promise<boolean> {
  if (await ready()) {
    try {
      if (on && !cloudMe()) await ensureMe(signupName());
      if (cloudMe()) { const g = await meRpc<JobsGroup | null>('lm_jobs_join', { p_on: on }); if (!g) return false; put(SYNC, on); put(IN, on); tell(g); }
    } catch { return false; }
  }
  mark(on);
  track('jobs', on ? 'circle-join' : 'circle-leave');
  return true;
}
export function useJobsGroup(on: boolean) {
  const [g, setG] = useState(group);
  useEffect(() => {
    if (!on) return undefined;
    const f = () => setG(group), see = () => { if (document.visibilityState === 'visible') void look(); };
    window.addEventListener(EV, f); see();
    const t = window.setInterval(see, 60000);
    return () => { window.removeEventListener(EV, f); clearInterval(t); };
  }, [on]);
  return g;
}
export async function muteJobs(mute: boolean): Promise<boolean> {
  const ok = await meRpc<boolean>('lm_jobs_mute', { p_mute: mute }).catch(() => false);
  if (ok && group) tell({ ...group, mute });
  return ok;
}
/** null: not in the circle; undefined: no connection. */
export const talkGet = (before?: number) => meRpc<{ msgs: TalkMsg[] } | null>('lm_jobs_talk', { p_before: before ?? null }).then((r) => r?.msgs ?? null).catch(() => undefined);
export const talkSay = (body: string, re: number | null) => meRpc<{ r: string; id?: number; status?: string }>('lm_jobs_say', { p_body: body, p_re: re }).catch(() => ({ r: 'net' } as { r: string; id?: number; status?: string }));
export function talkSeen(last: number) {
  if (group?.new) tell({ ...group, new: 0 });
  void meRpc('lm_jobs_seen', { p_last: last }).catch(() => null);
}

/** The digests of 14 days. d null: not loaded yet or not on the server. */
export function useJobsPosts(on: boolean) {
  const [d, setD] = useState<PostList | null>(() => (on ? snapGet<PostList>(SNAP) : null));
  const load = useCallback(async () => {
    if (!isCloud || !(await serverHas('lm_jobs_circle', { p_uid: null, p_token: null }))) return;
    const r = await jobsCircleGet();
    if (r) { const x = { can: false, posts: r.posts }; setD(x); snapPut(SNAP, x); }
  }, []);
  useEffect(() => {
    if (!on) return undefined;
    void load();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 300000);
    return () => clearInterval(t);
  }, [on, load]);
  const patch = (p: Post) => setD((x) => (x ? { ...x, posts: x.posts.map((y) => (y.id === p.id ? p : y)) } : x));
  const seen = postSeen('jobs');
  return { d, load, patch, fresh: (d?.posts ?? []).filter((p) => p.at > seen).length };
}
export type JobsApi = ReturnType<typeof useJobsPosts>;

// ----- the way in: from a post, from a vacancy back to its digest -----
const GO = 'lm.jobsCircleGo';
/** post: open this digest at once (the way back from a vacancy); -1: «Общение». */
export function openJobsCircle(post = 0) { try { sessionStorage.setItem(GO, String(post)); } catch { /* */ } window.dispatchEvent(new Event('lm-jobscircle-open')); }
export const askedJobsCircle = (): boolean => { try { return sessionStorage.getItem(GO) !== null; } catch { return false; } };
export function takeJobsCircle(): number { try { const v = Number(sessionStorage.getItem(GO)); sessionStorage.removeItem(GO); return v || 0; } catch { return 0; } }

// ----- «откликнулись»: an application to a vacancy that was opened from the circle -----
const IDS = 'lm.jobsCircleAds';
const ids = (): string[] => { try { const v = JSON.parse(localStorage.getItem(IDS) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export const noteAd = (id: string) => { try { localStorage.setItem(IDS, JSON.stringify([id, ...ids().filter((x) => x !== id)].slice(0, 100))); } catch { /* */ } };
/** Called with the applications whenever they are saved (src/jobs.ts). */
export function noteApps(apps: string[]) {
  const l = ids();
  if (!l.length) return;
  const got = l.filter((x) => apps.includes(x));
  if (!got.length) return;
  try { localStorage.setItem(IDS, JSON.stringify(l.filter((x) => !got.includes(x)))); } catch { /* */ }
  track('jobs', 'circle-apply', got.length);
}
