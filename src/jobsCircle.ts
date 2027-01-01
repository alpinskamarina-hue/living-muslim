// The circle «Работа по миру» on the phone (supabase/jobs-circle.sql, mockup approved 01.01.2027): its posts, «Вступить», the way in and back.
// The vacancies themselves are drawn by components/CircleJobs.tsx, downloaded only where a digest is shown.
import { useCallback, useEffect, useState } from 'react';
import { isCloud, serverHas } from './cloud';
import { snapGet, snapPut } from './snap';
import { jobsCircleGet, postSeen, type Post, type PostList } from './posts';
import { track } from './usage';

const SNAP = 'posts.jobs';
/** Joining is a mark on this phone: the circle then stands in «Чаты» with the number of new digests. */
const IN = 'lm.jobsCircle', EV = 'lm-jobscircle';
export const inJobs = (): boolean => { try { return localStorage.getItem(IN) === '1'; } catch { return false; } };
export function joinJobs(on: boolean) {
  try { if (on) localStorage.setItem(IN, '1'); else localStorage.removeItem(IN); } catch { /* */ }
  if (on) track('jobs', 'circle-join');
  window.dispatchEvent(new Event(EV));
}
export function useInJobs(): boolean {
  const [v, set] = useState(inJobs);
  useEffect(() => { const f = () => set(inJobs()); window.addEventListener(EV, f); return () => window.removeEventListener(EV, f); }, []);
  return v;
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
/** post: open this digest at once (the way back from a vacancy). */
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
