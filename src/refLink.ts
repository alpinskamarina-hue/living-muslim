// Личная ссылка (step 2 of the services' growth, mockup approved 05.12.2026, /mnt/project-files/services-link/).
// Every «Поделиться» can carry a short code of who shares (?f=CODE). The friend sees «Тебе это прислал <имя>»;
// the person sees only numbers in Профиль → «Твои ссылки» (supabase/ref-links.sql). Never who came.
import { authMe } from './auth';
import { own } from './i18n';
import { cloudMe, cloudRpc, ensureMe, isCloud, signupName } from './cloud';
import { dayKey } from './dates';
import { deviceId } from './usage';

const MINE = 'lm.ref.mine';
const ON = 'lm.ref.on';
const CAME = 'lm.ref.came';
const SEEN = 'lm.ref.seen';
const SAID = 'lm.ref.said';
const IN = 'lm.ref.in';
export const REF_RE = /^[a-z0-9]{4,10}$/;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** «Подписать моим именем» in the share sheet: on unless turned off. */
export const refOn = () => isCloud && get(ON) !== '0';
export const setRefOn = (v: boolean) => put(ON, v ? '1' : '0');
export const myRefCode = () => { const c = get(MINE); return c && REF_RE.test(c) ? c : null; };
/** The name from «Профиль» settings (what the person typed) wins over the Google or e-mail account name. */
const settingsName = () => { try { return own(String(JSON.parse(localStorage.getItem('qadam.v1') || '{}')?.settings?.name || '').trim()); } catch { return ''; } };
export const myRefName = () => (settingsName() || cloudMe()?.name || signupName() || authMe()?.name || '').trim();
const NAMED = 'lm.ref.named';

/** Tell the server which first name to show behind my code (once per change of name). */
export async function syncRefName(name = myRefName()): Promise<void> {
  const nm = name.trim().split(/\s+/)[0]?.slice(0, 30) ?? '';
  if (!isCloud || nm.length < 2 || !myRefCode() || get(NAMED) === nm) return;
  try {
    const me = await ensureMe(name.trim());
    await cloudRpc('lm_ref_setname', { p_uid: me.uid, p_token: me.token, p_name: nm });
    put(NAMED, nm);
  } catch { /* old server without the function, or offline: try again next time */ }
}

/** My code: made once on the server (needs a name for the circle identity). */
export async function ensureRefCode(name?: string): Promise<string | null> {
  const have = myRefCode();
  if (have) { void syncRefName(name || myRefName()); return have; }
  const nm = (name || myRefName()).trim();
  if (!isCloud || nm.length < 2) return null;
  try {
    const me = await ensureMe(nm);
    const c = await cloudRpc<string>('lm_ref_code', { p_uid: me.uid, p_token: me.token });
    if (c && REF_RE.test(c)) { put(MINE, c); void syncRefName(nm); return c; }
  } catch { /* offline: the link goes without a name */ }
  return null;
}

/** A link with my code (or without any, when signing is off). */
export function withRef(url: string, code: string | null): string {
  try {
    const u = new URL(url, location.origin);
    u.searchParams.delete('f');
    if (code) u.searchParams.set('f', code);
    return u.toString();
  } catch { return url; }
}

const hit = (code: string, sec: string, act: 'open' | 'start' | 'circle') =>
  cloudRpc<boolean>('lm_ref_hit', { p_code: code, p_vid: deviceId(), p_sec: sec, p_act: act }).catch(() => false);

interface Came { c: string; s: string; d: string; st?: boolean; ci?: boolean }
const came = (): Came | null => { try { const x = JSON.parse(get(CAME) || 'null'); return x?.c && REF_RE.test(x.c) ? x : null; } catch { return null; } };

/** The code a friend's link came with (?f=…), not my own. */
export function refInUrl(): string | null {
  try {
    const f = (new URLSearchParams(location.search).get('f') || '').toLowerCase();
    return REF_RE.test(f) && f !== myRefCode() ? f : null;
  } catch { return null; }
}

/** The code left by the landing (an invite opened there first): goes into the address, so the rest works as usual. Once. */
export function refFromLanding() {
  const f = get(IN);
  if (!f) return;
  try { localStorage.removeItem(IN); } catch { /* */ }
  if (!REF_RE.test(f) || f === myRefCode() || refInUrl()) return;
  try { const u = new URL(location.href); u.searchParams.set('f', f); history.replaceState(history.state, '', u); } catch { /* */ }
}

/** A service page opened by someone's link: counted once per device and service; the first link is remembered. */
export function refOpened(sec: string): string | null {
  const f = refInUrl();
  if (!f || !isCloud) return null;
  void hit(f, sec, 'open');
  if (!came()) put(CAME, JSON.stringify({ c: f, s: sec, d: dayKey(new Date()) } satisfies Came));
  return f;
}

/** «Начали сами»: the person who came by a link is back another day, or signs in. */
export function refStarted(signedIn = false) {
  const x = came();
  if (!x || x.st || !isCloud) return;
  if (!signedIn && x.d === dayKey(new Date())) return;
  put(CAME, JSON.stringify({ ...x, st: true }));
  void hit(x.c, x.s, 'start');
}

/** Joined a circle by a link that carried a code. */
export function refJoinedCircle() {
  const f = refInUrl() ?? came()?.c ?? null;
  const x = came();
  if (!f || !isCloud || (x && x.ci)) return;
  if (x) put(CAME, JSON.stringify({ ...x, ci: true }));
  void hit(f, 'circle', 'circle');
}

/** The first name behind a code, for «Тебе это прислал …». */
export async function refNameOf(code: string): Promise<string> {
  try { return ((await cloudRpc<string | null>('lm_ref_name', { p_code: code })) || '').slice(0, 30); } catch { return ''; }
}

export interface RefStats { open: number; start: number; circle: number; by: { sec: string; n: number }[]; new: number; newsec: string | null }

/** My numbers for the last days; «new» counts opens since I last looked (or since the toast). */
export async function refStats(days = 30, since?: string): Promise<RefStats | null> {
  const me = cloudMe();
  if (!me || !myRefCode()) return null;
  try {
    return await cloudRpc<RefStats | null>('lm_ref_stats', { p_uid: me.uid, p_token: me.token, p_days: days, p_since: since ?? get(SEEN) ?? new Date().toISOString() });
  } catch { return null; }
}
export const refSeenNow = () => put(SEEN, new Date().toISOString());

/** Once a day on opening the app: who came since the last look → the quiet note and the dot on the avatar. */
export async function refNews(): Promise<RefStats | null> {
  if (!myRefCode()) return null;
  const today = dayKey(new Date());
  if (get(SAID) === today) return null;
  if (!get(SEEN)) { refSeenNow(); return null; }
  const s = await refStats(30);
  if (!s || s.new <= 0) return null;
  put(SAID, today);
  refSeenNow();
  put(DOT, '1');
  window.dispatchEvent(new Event('lm:refdot'));
  return s;
}
const DOT = 'lm.ref.dot';
/** The dot on my avatar: somebody came by my link and I have not looked at «Твои ссылки» yet. */
export const refDot = () => get(DOT) === '1';
export const refDotOff = () => { put(DOT, '0'); window.dispatchEvent(new Event('lm:refdot')); };
/** The code of the friend's link this phone first came by («1 действие = 1 день», src/rewards.ts). */
export const cameCode = (): string | null => came()?.c ?? null;
