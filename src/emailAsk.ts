// «Почта в нужный момент» (макет 02.12, утверждён): when the app may ask for an email, and the one door to the sheet.
// Rules: each moment once; «Позже» = no asking for 7 days; at most one ask a week; never on the first day;
// never when signed in. The person's own taps (Профиль, «Войти по почте», оплата) always open it.
import { authMe } from './auth';
import { needConsent } from './consent';

export type Why = 'streak' | 'circle' | 'install' | 'pay' | 'profile' | 'halal' | 'svc' | 'backup' | 'peek' | 'onboard' | 'remind' | 'prev' | 'back' | 'other';
const AUTO: Why[] = ['streak', 'circle', 'install'];
const KEY = 'lm.ask';
const WEEK = 7 * 864e5;

interface St { first?: number; last?: number; seen?: Partial<Record<Why, number>> }
const load = (): St => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const save = (s: St) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ } };

// The first time this code runs on a phone counts as its first day (existing users too: no ask on the update day).
(() => { if (typeof localStorage === 'undefined') return; const s = load(); if (!s.first) save({ ...s, first: Date.now() }); })();

const offClaude = () => typeof location === 'undefined' || !/claude|anthropic/.test(location.hostname);

/** Whole days since this phone first ran the app (for the assistant's day-3 «сохрани аккаунт»). */
export function daysSinceFirst(): number { const f = load().first; return f ? Math.floor((Date.now() - f) / 864e5) : 0; }

/** May the app ask on its own for this moment now? */
export function mayAsk(why: Why): boolean {
  if (!AUTO.includes(why) || authMe() || !offClaude()) return false;
  const s = load(), now = Date.now();
  if (s.seen?.[why]) return false;
  if (s.first && new Date(s.first).toDateString() === new Date(now).toDateString()) return false;
  if (s.last && now - s.last < WEEK) return false;
  return true;
}
function mark(why: Why) { const s = load(); save({ ...s, last: Date.now(), seen: { ...(s.seen ?? {}), [why]: Date.now() } }); }

export interface AskResult { email: string; signedIn: boolean }
type Opener = (why: Why) => Promise<AskResult | null>;
let opener: Opener | null = null;
export function registerEmailSheet(f: Opener | null) { opener = f; }

/** Opens the sheet (if allowed for an automatic moment). Resolves with the email, or null if the person said «Позже». */
export async function askEmail(why: Why): Promise<AskResult | null> {
  if (!opener) return null;
  if (AUTO.includes(why)) { if (!mayAsk(why) || document.querySelector('[aria-modal="true"]')) return null; mark(why); }
  // GDPR (07.12.2026): the account lives on the server, so the consent sheet comes first (once). Payment asks too.
  if (!authMe() && !(await needConsent('signin'))) return null;
  return opener(why);
}

/** For links that used to go to the landing's sign-in page. */
export const openSignIn = (e?: { preventDefault(): void }) => { if (opener && offClaude()) { e?.preventDefault(); void askEmail('other'); } };
