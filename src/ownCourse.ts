// Our own short video courses (13.12.2026, макет /mnt/project-files/courses-paid/mockup.png утверждён):
// made by Муаллим (api/_muallim.js) and kept in lm_courses with kind 'lm' and plan.lm. Faith courses are free;
// skill courses cost €1 from the wallet («Кошелёк курсов»: top up €5 first, then take a course for €1, Ильгиз 13.12).
// Until payments are on (svcStore PAY_ON / ?store=pay) every course is open, with the price crossed out.
import { ensureMe, meRpc } from './cloud';
import { owned, payMode } from './svcStore';
import type { QuizQ, VideoItem } from './videos';

export interface LmLesson {
  id: string; title: string; min: number;
  video: { yt?: string; mp4?: string; poster?: string };
  text?: string[]; sum?: string[]; act?: string; quiz?: QuizQ[]; src?: string;
}
export interface LmPlan { v: 1; job: number; price: 'free' | 'eur1'; faith: boolean; outcomes: string[]; src: string[]; sub?: string; lessons: LmLesson[]; min: number }

export const lmOf = (it?: VideoItem | null): LmPlan | null => ((it?.kind === 'lm' && (it.plan as { lm?: LmPlan } | undefined)?.lm) || null);
export const isPaidLm = (it: VideoItem) => lmOf(it)?.price === 'eur1';
export const lmPoster = (it: VideoItem) => lmOf(it)?.lessons?.[0]?.video?.poster || '';
export const lessonKey = (it: VideoItem, l: LmLesson) => `${it.id}:${l.id}`;

// ---- the wallet ----
const K_W = 'lm.wallet';
interface Wallet { cents: number; own: string[]; at: number }
const rd = (): Wallet => { try { return JSON.parse(localStorage.getItem(K_W) || 'null') ?? { cents: 0, own: [], at: 0 }; } catch { return { cents: 0, own: [], at: 0 }; } };
const wr = (w: Wallet) => { try { localStorage.setItem(K_W, JSON.stringify(w)); } catch { /* full */ } };
export const walletCached = () => rd();
/** Asks the server: balance in cents and the courses already taken. */
export async function walletSync(ensure = false): Promise<Wallet> {
  try {
    // the wallet sheet: a person who wants to pay gets the identity of the cloud (as circles and payments do)
    if (ensure) await ensureMe('').catch(() => null);
    const r = await meRpc<{ cents: number; own: string[] } | null>('lm_wallet_mine');
    if (r) { const w = { cents: Number(r.cents) || 0, own: r.own || [], at: Date.now() }; wr(w); return w; }
  } catch { /* not signed in, or muallim.sql not run yet */ }
  return rd();
}
export type BuyResult = { ok: true; cents?: number } | { error: 'low' | 'course' | 'auth' | 'net'; cents?: number };
export async function buyCourse(id: string): Promise<BuyResult> {
  try {
    await ensureMe('').catch(() => null);
    const r = await meRpc<{ ok?: boolean; error?: string; cents?: number } | null>('lm_course_buy', { p_course: id });
    if (!r) return { error: 'auth' };
    if (r.ok) { const w = rd(); wr({ cents: r.cents ?? w.cents, own: [...new Set([...w.own, id])], at: Date.now() }); return { ok: true, cents: r.cents }; }
    return { error: (r.error as 'low' | 'course') || 'net', cents: r.cents };
  } catch (e) { return { error: String((e as Error).message).includes('identity') ? 'auth' : 'net' }; }
}

/** Is this lesson open for me? The first lesson of a paid course is always free. */
export function lessonOpen(it: VideoItem, idx: number): boolean {
  const p = lmOf(it);
  if (!p || p.price === 'free' || idx === 0 || !payMode()) return true;
  return rd().own.includes(it.id) || owned('all');
}
export const courseOpen = (it: VideoItem) => lessonOpen(it, 1);
