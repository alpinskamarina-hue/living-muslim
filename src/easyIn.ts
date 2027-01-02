// «Входить без письма?» (02.01.2027, mockup /mnt/project-files/login-again/mockup.png, approved). Some phones lose the sign-in
// (the browser was cleaned, a private tab, another browser), and the person types a code from a letter again and again.
// Who came back by a code and has neither a password nor Google is offered one of them: components/EasyIn.tsx.
// Twice at most for an account. Counted in the account itself (user_metadata.lm_easy): this phone forgets, that is the point.
import { authMe, signedBy, loginInfo, putMeta } from './auth';

const LS = 'lm.easy'; // the sign-in (its time) this phone has already asked about
const DAY = 86400;
const MAX = 2;

let yes = false;
/** The offer is about to open: another question after the welcome screen waits for another time. */
export const easySoon = () => yes;

/** This sign-in was a code, not the first one of the account, and nothing easier is set. */
export async function easyDue(): Promise<number | null> {
  yes = false;
  const by = authMe() && signedBy();
  if (!by || (by.how !== 'otp' && by.how !== 'magiclink') || Date.now() / 1000 - by.at > DAY) return null;
  try { if (localStorage.getItem(LS) === String(by.at)) return null; } catch { return null; }
  const i = await loginInfo();
  // confirmed by this very code = a newcomer
  if (!i || i.google || i.pwAt || !i.confirmed || i.confirmed / 1000 > by.at - 60 || i.easy >= MAX) return null;
  yes = true;
  return i.easy;
}

export function easyShown(n: number) {
  yes = false;
  const by = signedBy();
  try { if (by) localStorage.setItem(LS, String(by.at)); } catch { /* */ }
  void putMeta({ lm_easy: n + 1 });
}

/** Asks the browser not to throw our data away when the phone runs out of space. No window: Firefox would show one, so not there. */
export async function keepData() {
  try {
    if (!authMe() || /firefox|fxios/i.test(navigator.userAgent) || !navigator.storage?.persist || await navigator.storage.persisted()) return;
    await navigator.storage.persist();
  } catch { /* an old browser */ }
}
