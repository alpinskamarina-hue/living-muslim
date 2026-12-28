// Согласие с документами (макет 07.12.2026, утверждён Ильгизом). GDPR: the terms and the privacy policy apply from the
// first open (one line on the first screen and on the cookie bar), and the explicit consent of Art. 9 (data that
// reveals one's faith) is asked once, the first time anything goes to the server: sign-in, cloud copy, a circle
// (identity), a nikah profile. Until then everything stays on the phone and nothing is asked.
// Every consent is kept with the version of the documents and the time: here on the phone and, for a signed-in person,
// on the server (supabase/consent.sql). When the documents change (DOCS_VER), people who agreed see «Мы обновили условия» once.
import { accessToken, authMe } from './auth';

/** The date of the documents now on the site (/terms, /privacy, /rules). Bump it when they change. */
export const DOCS_VER = '2026-12-06';
/** What changed in this version, for «Мы обновили условия». */
export const DOCS_NEWS_RU = ['правила оплаты и возврата (Pro, криптовалюта)', 'правила для постов, сторис и чатов', 'никах только с 18 лет', 'кнопка «Удалить аккаунт»'];
export const DOCS_NEWS_EN = ['payment and refund rules (Pro, crypto)', 'rules for posts, stories and chats', 'nikah for 18+ only', 'a «Delete account» button'];

export type CWhy = 'signin' | 'circle' | 'cloud' | 'nikah' | 'existing' | 'update';
export interface Consent { v?: string; at?: number; faith?: number; off?: number }

const KEY = 'lm.docs'; // not lm.consent: that one is the Google Analytics choice (public/ga.js)
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const PUB = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export function getConsent(): Consent { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } }
function put(c: Consent) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ } window.dispatchEvent(new Event('lm-consent')); }

// Not on claude.ai previews (window.claude is set by cloud.ts on our own site too, so only the host name tells).
const live = () => typeof location !== 'undefined' && !/claude|anthropic/.test(location.hostname);

/** Both consents given for the current documents. */
export const consentOk = (c = getConsent()) => c.v === DOCS_VER && Boolean(c.faith);

type Opener = (why: CWhy) => Promise<boolean>;
let opener: Opener | null = null;
export function registerConsentSheet(f: Opener | null) { opener = f; }

/** Before data first goes to the server. Resolves true when it may go (already agreed, or agreed now). */
export async function needConsent(why: CWhy): Promise<boolean> {
  if (!live() || consentOk()) return true;
  if (!opener) return true; // no UI mounted (service pages): their own lines cover it
  return opener(why);
}

/** The person ticked both boxes. */
export function giveConsent() {
  const now = Date.now();
  put({ v: DOCS_VER, at: now, faith: now });
  void syncConsent();
}

/** «Мы обновили условия» → «Принимаю» (Art. 9 consent stays as it was). */
export function acceptUpdate() {
  const c = getConsent();
  put({ ...c, v: DOCS_VER, at: Date.now() });
  void syncConsent();
}

/** Withdraw the Art. 9 consent: the caller turns off the cloud copy, leaves circles, hides the nikah profile. */
export function withdrawFaith() {
  const c = getConsent();
  put({ ...c, faith: undefined, off: Date.now() });
  void syncConsent();
}

/** On open: what to show, if anything. Someone who already uses the server but never agreed sees the full sheet once a day. */
export function dueOnOpen(hasServer: boolean): 'existing' | 'update' | null {
  if (!live()) return null;
  const c = getConsent();
  if (c.v && c.v !== DOCS_VER && c.faith) return 'update';
  if (hasServer && !consentOk(c) && !c.off) {
    try { const d = new Date().toISOString().slice(0, 10); if (localStorage.getItem('lm.docs.asked') === d) return null; localStorage.setItem('lm.docs.asked', d); } catch { /* */ }
    return 'existing';
  }
  return null;
}

/** Keep the record on the server for a signed-in person (best effort; older server without consent.sql is fine). */
export async function syncConsent(): Promise<void> {
  if (!live() || !authMe()) return;
  const c = getConsent();
  if (!c.v) return;
  try {
    const t = await accessToken();
    if (!t) return;
    await fetch(`${SB}/rest/v1/rpc/lm_consent_set`, {
      method: 'POST', headers: { apikey: PUB, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_ver: c.v, p_faith: Boolean(c.faith), p_lang: typeof document !== 'undefined' ? document.documentElement.lang || '' : '' }),
    });
  } catch { /* offline: next time */ }
}
