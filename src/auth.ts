// Email sign-in (Supabase Auth). The landing page signs people in with a one-time code; a click on the
// link in the same email lands here with the session in the address hash. Both end up in localStorage 'lm.auth'.

import { picClear } from './picCache';
import { snapClear } from './snap';
import { friendSignedIn, phOnce, trackOnce } from './usage';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const LS = 'lm.auth';

export interface AuthSession { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string; name?: string; via?: string } }

function load(): AuthSession | null {
  try { const x = JSON.parse(localStorage.getItem(LS) || 'null'); return x?.access_token && x?.user?.email ? x : null; } catch { return null; }
}

// «Источники и сервисы» (23.12.2026): this phone has an account. Once per device, only the fact, never who.
if (load()) trackOnce('acct', 'has');

function save(x: AuthSession | null) {
  const was = load()?.user?.id ?? '';
  try { if (x) localStorage.setItem(LS, JSON.stringify(x)); else localStorage.removeItem(LS); } catch { /* private mode */ }
  // «Ты зарегистрирован» (06.12): a new sign-in on this phone (not a token refresh) is noted, the app shows the welcome once.
  if (x?.user && x.user.id !== was) { try { localStorage.setItem('lm.authNew', x.user.id); } catch { /* */ } }
  try { window.dispatchEvent(new Event('lm:auth')); } catch { /* */ }
  // Signed in after coming by a friend's service link: the owner's «Сервисы» counts it (once).
  // PostHog funnel step «signed_in» (once per device, only how: code or Google; never the email).
  if (x?.user && x.user.id !== was) phOnce('signed_in', { via: x.user.via === 'google' ? 'google' : 'code' });
  if (x?.user) { trackOnce('acct', 'has'); friendSignedIn(); void import('./refLink').then((m) => m.refStarted(true)); }
}

function decodeJwt(t: string): any {
  try {
    const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4)))));
  } catch { return null; }
}

/** Builds a session from tokens; user details come from the token itself, so no network call is needed. */
function fromTokens(access_token: string, refresh_token: string, expires_in?: number): AuthSession | null {
  const c = decodeJwt(access_token);
  if (!c?.sub || !c?.email) return null;
  return {
    access_token, refresh_token,
    expires_at: c.exp ? c.exp * 1000 : Date.now() + (expires_in || 3600) * 1000,
    user: { id: c.sub, email: c.email, name: c.user_metadata?.name || c.user_metadata?.full_name || undefined, via: c.app_metadata?.provider || undefined },
  };
}

/** Name from sign-up, so the app can greet the person. Keeps the landing's record if there is one. */
function rememberName(s: AuthSession) {
  try {
    const rec = JSON.parse(localStorage.getItem('lm.signup') || 'null');
    if ((!rec?.name || (rec.email && s.user.email && rec.email.toLowerCase() !== s.user.email.toLowerCase())) && (s.user.name || rec?.email)) localStorage.setItem('lm.signup', JSON.stringify({ name: s.user.name, email: s.user.email, pending: false }));
  } catch { /* */ }
}

// ---- Google (Supabase OAuth). Google sends the person back to /app/#access_token=…, read below like the email link. ----
const GPEND = 'lm.gpend';

/** Goes to Google. `why` = which moment (for the admin stats), `news` = the newsletter tick, both applied on return. */
export function signInWithGoogle(why: string, news: boolean, lang?: string, choose = false) {
  try { localStorage.setItem(GPEND, JSON.stringify({ why, news, lang: lang || '', at: Date.now() })); } catch { /* */ }
  const back = location.origin + '/app/';
  // `choose`: Google shows the list of accounts instead of quietly taking the last one
  location.href = `${SB}/auth/v1/authorize?provider=google${choose ? '&prompt=select_account' : ''}&redirect_to=${encodeURIComponent(back)}`;
}

// ---- «Привязать Google» (28.12.2026, mockup approved): one more way into the same account. Needs «Allow manual linking» in Supabase Auth. ----
const GLINK = 'lm.glink';

/** Goes to Google to add it to this account. Comes back only when it did not start: 'off' = switched off in Supabase. */
export async function linkGoogle(easy = false): Promise<'off' | 'net' | 'fail'> {
  const t = await accessToken(), me = authMe();
  if (!t || !me) return 'fail';
  try {
    const back = location.origin + '/app/';
    const r = await fetchT(`${SB}/auth/v1/user/identities/authorize?provider=google&prompt=select_account&skip_http_redirect=true&redirect_to=${encodeURIComponent(back)}`, { headers: { apikey: KEY, Authorization: `Bearer ${t}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !/^https:\/\//.test(j?.url || '')) return /manual.?linking/i.test(`${j?.error_code || ''} ${j?.msg || ''}`) ? 'off' : 'fail';
    localStorage.setItem(GLINK, JSON.stringify({ u: me.id, at: Date.now(), easy }));
    location.href = j.url;
    return await new Promise<never>(() => {}); // the page is leaving
  } catch { return 'net'; }
}

/** How the trip to Google ended, set once at start-up: 'busy' = that Google already has an account of its own here. */
export let linkEnd: '' | 'ok' | 'busy' | 'fail' = '';
/** The trip began at «Входить без письма?» (components/EasyIn.tsx), which says that it worked. */
export let linkEasy = false;
export const linkEndSeen = () => { linkEnd = ''; };

/** Takes Google off this account (the server allows it only while another way in stays). */
export async function unlinkGoogle(id: string): Promise<boolean> {
  const t = await accessToken();
  if (!t) return false;
  try { return (await fetchT(`${SB}/auth/v1/user/identities/${id}`, { method: 'DELETE', headers: { apikey: KEY, Authorization: `Bearer ${t}` } })).ok; } catch { return false; }
}

/** First return from Google: newsletter tick + moment (mail.sql) and the sign-up list, like the code path does. */
function afterGoogle(s: AuthSession) {
  let p: { why?: string; news?: boolean; lang?: string; at?: number } | null = null;
  try { p = JSON.parse(localStorage.getItem(GPEND) || 'null'); localStorage.removeItem(GPEND); } catch { /* */ }
  if (!p || Date.now() - (p.at || 0) > 30 * 60_000) return;
  const headers = { apikey: KEY, 'Content-Type': 'application/json' };
  fetch(`${SB}/rest/v1/rpc/lm_mail_set`, { method: 'POST', keepalive: true, headers: { ...headers, Authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ p_news: p.news ? true : null, p_why: p.why || 'google' }) }).catch(() => {});
  if (s.user.name) fetch(`${SB}/rest/v1/rpc/lm_signup`, { method: 'POST', keepalive: true, headers,
    body: JSON.stringify({ p_name: s.user.name, p_email: s.user.email, p_lang: p.lang || 'ru', p_source: 'google' }) }).catch(() => {});
}

/** Magic-link return: #access_token=…&refresh_token=… in the address. Runs once at start-up. */
export let authError = '';
(function readHash() {
  if (typeof location === 'undefined' || !location.hash) return;
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('error_description')) authError = h.get('error_description') || '';
  const at = h.get('access_token'), rt = h.get('refresh_token');
  let link: { u: string; at: number; easy?: boolean } | null = null;
  try { link = JSON.parse(localStorage.getItem(GLINK) || 'null'); if (at || authError) localStorage.removeItem(GLINK); } catch { /* */ }
  if (link && Date.now() - link.at < 30 * 60_000 && load()?.user.id === link.u) {
    linkEasy = Boolean(link.easy);
    if (authError) { linkEnd = /already.?(exists|linked)/i.test(`${h.get('error_code')} ${authError}`) ? 'busy' : 'fail'; authError = ''; history.replaceState(null, '', location.pathname); return; }
    if (at) linkEnd = decodeJwt(at)?.sub === link.u ? 'ok' : 'fail';
    if (linkEnd === 'fail') { history.replaceState(null, '', location.pathname); return; } // never into somebody else's account
  }
  if (at && rt) {
    const s = fromTokens(at, rt, Number(h.get('expires_in')) || undefined);
    if (s) { save(s); rememberName(s); afterGoogle(s); }
  }
  if (at || authError) history.replaceState(null, '', location.pathname + location.search);
})();

/** Signed in from a blog article ("Sign in to comment"): go back to its comments. Set by the blog page, lives 30 minutes. */
(function blogBack() {
  try {
    const b = JSON.parse(localStorage.getItem('lm.blogBack') || 'null');
    if (!b || !load()) return;
    localStorage.removeItem('lm.blogBack');
    if (Date.now() - (b.at || 0) < 30 * 60_000 && /^\/(en\/)?blog\/[a-z0-9-]+\/$/.test(b.u)) location.replace(b.u + '#comments');
  } catch { /* */ }
})();

/** Signed in with Google from a service's own page (/halal, /prayer, …): Google lands on /app/, go back there. Lives 30 minutes. */
(function halalBack() {
  try {
    const b = JSON.parse(localStorage.getItem('lm.halalBack') || 'null');
    if (!b) return;
    if (!load()) { if (Date.now() - (b.at || 0) > 30 * 60_000) localStorage.removeItem('lm.halalBack'); return; }
    localStorage.removeItem('lm.halalBack');
    if (Date.now() - (b.at || 0) < 30 * 60_000 && (b.u === '/sira' || b.u === '/en/sira' || /^\/(en\/)?halal(\/\d{8,14})?(\?go=(\d{8,14}|photo))?$/.test(b.u) || /^\/(en\/)?(prayer(\/[a-z0-9-]{2,40}|\/country\/[a-z0-9-]{2,40})?|m\/[a-z0-9-]{3,30}|qibla(\/[a-z0-9-]{2,40})?|dua(\/[a-z0-9-]{2,60})?|tibb(\/[a-z0-9-]{2,60})?|jobs(\/app)?|business(\/[a-z0-9-]{2,60})?|namaz|how-to-pray|zakat|azkar|khutba|courses|new|food|umrah|books|ramadan(-2027(\/[a-z0-9-]{2,40})?)?|arabic|workout|ask|basket(\/[A-Za-z0-9]{4,12})?|test\/(umrah|salah|hard)|quran(\/\d{1,3}(\/\d{1,3})?)?|course\/[\w-]{1,64})$/.test(b.u)) && !/^\/(en\/)?(sira|halal|prayer|qibla|dua|tibb|jobs|business|namaz|how-to-pray|zakat|test|quran|azkar|khutba|courses|course|new|food|umrah|basket|books|ramadan|arabic|workout|ask)(\/|$)/.test(location.pathname)) location.replace(b.u);
  } catch { /* */ }
})();

export function authMe(): AuthSession['user'] | null { return load()?.user ?? null; }

/** fetch that gives up: right after a laptop wakes up a request can hang without an answer. */
export const fetchT = (url: string, init: RequestInit, ms = 15_000): Promise<Response> => {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...init, signal: c.signal }).finally(() => clearTimeout(t));
};

let refreshing: Promise<string | null> | null = null;
/** One refresh at a time in this tab, and (navigator.locks) one tab at a time: a refresh token may be used only once. */
function refresh(old: string): Promise<string | null> {
  if (refreshing) return refreshing;
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  refreshing = Promise.resolve(locks ? locks.request('lm.auth', () => refreshNow(old)) : refreshNow(old)).catch(() => null).finally(() => { refreshing = null; });
  return refreshing;
}
async function refreshNow(old: string): Promise<string | null> {
  const s = load();
  if (!s) return null;
  // another tab has refreshed while this one was waiting
  if (s.access_token !== old && s.expires_at - Date.now() > 60_000) return s.access_token;
  try {
    const r = await fetchT(`${SB}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    const now = load();
    if (!r.ok) {
      if (now && now.refresh_token !== s.refresh_token) return now.expires_at - Date.now() > 60_000 ? now.access_token : null;
      if (r.status === 400 || r.status === 401) save(null);
      return null;
    }
    const j = await r.json();
    if (!load()) return null; // signed out meanwhile
    const n = fromTokens(j.access_token, j.refresh_token, j.expires_in);
    if (n) save(n);
    return n?.access_token ?? null;
  } catch { return null; }
}

/** A valid access token, refreshed if it is about to expire. Null when signed out or the refresh failed: after a failure
 *  without an answer authMe() still gives the person, so «no network» and «signed out» can be told apart. */
export async function accessToken(): Promise<string | null> {
  const s = load();
  if (!s) return null;
  return s.expires_at - Date.now() > 60_000 ? s.access_token : refresh(s.access_token);
}

/** The server refused this token (401) though the clock of this device says it is good: get a new one. */
export async function renewToken(bad: string): Promise<string | null> {
  const s = load();
  if (!s) return null;
  return s.access_token !== bad ? accessToken() : refresh(bad);
}

export async function signOut() {
  const s = load();
  save(null);
  try { indexedDB.deleteDatabase('lm-hq'); } catch { /* the copy of «Штаб» (src/hqCache.ts) */ }
  await Promise.all([picClear(), snapClear()]); // photos (src/picCache.ts) and the copies of «Круг» (src/snap.ts) on this device
  if (!s) return;
  try { await fetch(`${SB}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${s.access_token}` } }); } catch { /* signed out locally anyway */ }
}

/** Where "Sign in" goes: the landing's form in sign-in mode. */
export const signInUrl = '/?home&login#join';

// ---- Sign-in inside the app (EmailSheet): the same code-by-email as the landing, without leaving the app ----

async function post(path: string, body: unknown, bearer?: string) {
  const r = await fetch(SB + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body: j as any };
}

/** Sends the code. 'wait' = asked too often, 'email' = address refused, 'none' = no such account (only with `old`), 'fail' = anything else.
 *  `old`: only into an account that exists already, a typo must not make one more. */
export async function sendCode(email: string, name: string, lang: string, captcha: string, old = false): Promise<'ok' | 'wait' | 'email' | 'none' | 'fail' | 'net'> {
  try {
    const r = await post('/auth/v1/otp?redirect_to=' + encodeURIComponent(location.origin + '/app/'),
      { email, create_user: !old, ...(old ? {} : { data: { name, lang } }), gotrue_meta_security: { captcha_token: captcha } });
    if (r.ok) return 'ok';
    if (r.status === 429) return 'wait';
    if (old && (r.body?.error_code === 'otp_disabled' || /signups not allowed/i.test(r.body?.msg || ''))) return 'none';
    if (r.status === 400 && /email/i.test(r.body?.msg || r.body?.error_description || '') && !/captcha/i.test(r.body?.msg || '')) return 'email';
    return 'fail';
  } catch { return 'net'; }
}

/** Checks the code and keeps the session, like the landing does. */
export async function verifyCode(email: string, code: string): Promise<AuthSession | null> {
  try {
    const r = await post('/auth/v1/verify', { type: 'email', email, token: code });
    if (!r.ok || !r.body?.access_token) return null;
    const s = fromTokens(r.body.access_token, r.body.refresh_token, r.body.expires_in);
    if (s) { save(s); rememberName(s); }
    return s;
  } catch { return null; }
}

/** Newsletter consent (stored with its date, GDPR) and which moment brought the email. Needs mail.sql. */
export async function mailSet(p: { news?: boolean; why?: string }): Promise<boolean> {
  const t = await accessToken();
  if (!t) return false;
  try { const r = await post('/rest/v1/rpc/lm_mail_set', { p_news: p.news ?? null, p_why: p.why ?? null }, t); return r.ok; } catch { return false; }
}
export async function mailMe(): Promise<{ news: boolean; remind: boolean; stopped: boolean; ram?: string | null } | null> {
  const t = await accessToken();
  if (!t) return null;
  try { const r = await post('/rest/v1/rpc/lm_mail_me', {}, t); return r.ok && r.body ? { news: Boolean(r.body.news), remind: Boolean(r.body.remind), stopped: Boolean(r.body.stopped), ram: typeof r.body.ram === 'string' ? r.body.ram : null } : null; } catch { return null; }
}
/** Consent from the payment sheet, before the person has signed in: kept by the address they typed. */
export async function mailConsentByEmail(email: string, why: string): Promise<void> {
  try { await post('/rest/v1/rpc/lm_mail_consent', { p_email: email, p_why: why }); } catch { /* */ }
}

// ---- Свой пароль (07.12.2026): Профиль → Аккаунт. A password is an extra way in; the code by email and Google keep working. ----

/** gId: the Google that may be taken off here (another address than the account's own; the same address would join again by itself). */
export interface LoginInfo { google: boolean; gMail: string; gId: string; pwAt: string | null; lastSignIn: number; confirmed: number; easy: number }

/** How this account signs in: Google linked? Password set (date)? When was the last real sign-in (not a token refresh)? */
export async function loginInfo(): Promise<LoginInfo | null> {
  const t = await accessToken();
  if (!t) return null;
  try {
    const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${t}` } });
    if (!r.ok) return null;
    const u = await r.json();
    const ids: string[] = (u.identities || []).map((i: any) => i.provider);
    const provs: string[] = u.app_metadata?.providers || [];
    const g = (u.identities || []).find((i: any) => i.provider === 'google'), gMail = String(g?.identity_data?.email || g?.email || '');
    const other = ids.length > 1 && gMail.toLowerCase() !== String(u.email || '').toLowerCase();
    return { gMail, gId: g && other ? String(g.identity_id || '') : '', google: ids.includes('google') || provs.includes('google'), pwAt: u.user_metadata?.lm_pw_at || null, lastSignIn: Date.parse(u.last_sign_in_at || '') || 0, confirmed: Date.parse(u.email_confirmed_at || '') || 0, easy: Number(u.user_metadata?.lm_easy) || 0 };
  } catch { return null; }
}

/** How and when (seconds) the person really signed in on this device: Supabase keeps it in the token, a refresh does not change it. */
export function signedBy(): { how: string; at: number } | null {
  const a = decodeJwt(load()?.access_token || '')?.amr;
  const x = Array.isArray(a) ? a.find((m: any) => m?.method && Number(m.timestamp)) : null;
  return x ? { how: String(x.method), at: Number(x.timestamp) } : null;
}

/** A small mark kept in the account itself (user_metadata). */
export async function putMeta(data: Record<string, unknown>): Promise<boolean> {
  const t = await accessToken();
  if (!t) return false;
  try { return (await fetchT(`${SB}/auth/v1/user`, { method: 'PUT', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) })).ok; } catch { return false; }
}

export const pwLikeMail = (pw: string, email: string) => { const u = (email || '').split('@')[0].toLowerCase(), p = pw.toLowerCase(); return u.length >= 3 && (p.includes(u) || u.includes(p)); };

/** Sets the password. 'reauth' = signed in too long ago (Supabase asks for a fresh sign-in), 'same' = the old one, 'weak' = refused. */
export async function setPassword(pw: string, others: boolean, lang: string): Promise<'ok' | 'reauth' | 'same' | 'weak' | 'fail' | 'net'> {
  const t = await accessToken();
  if (!t) return 'fail';
  try {
    const r = await fetch(`${SB}/auth/v1/user`, { method: 'PUT', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw, data: { lm_pw_at: new Date().toISOString() } }) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const m = `${j.error_code || j.code || ''} ${j.msg || j.message || ''}`;
      if (/reauthentication/i.test(m)) return 'reauth';
      if (/same_password|different from the old/i.test(m)) return 'same';
      if (/weak|short|characters/i.test(m)) return 'weak';
      return 'fail';
    }
    if (others) await fetch(`${SB}/auth/v1/logout?scope=others`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}` } }).catch(() => {});
    void fetch('/api/invest?op=pwdone', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, others }) }).catch(() => {});
    return 'ok';
  } catch { return 'net'; }
}

/** Sign out on every other phone and computer; this one stays signed in. */
export async function signOutOthers(): Promise<boolean> {
  const t = await accessToken();
  if (!t) return false;
  try { const r = await fetch(`${SB}/auth/v1/logout?scope=others`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}` } }); return r.ok; } catch { return false; }
}
