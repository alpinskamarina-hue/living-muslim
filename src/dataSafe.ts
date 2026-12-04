// «Твои данные — только у тебя» (макет 04.12, утверждён). Personal data lives on the phone (qadam.v1).
// Three ways to protect it: the home screen (the browser stops clearing it), a file copy, and, for people
// who signed in, a copy in the cloud (supabase/backup.sql) that comes back on a new phone.
import type { AppState } from './types';
import { accessToken, authMe } from './auth';
import { isCounted } from './store';
import { isStandalone } from './push';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const FILE = 'lm.fileBak';
const OFF = 'lm.cloudOff';
const AT = 'lm.cloudAt';
const MONTH = 31 * 864e5;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* */ } };

// Ask the browser not to clear our storage on its own. Installed apps usually get it at once.
if (typeof navigator !== 'undefined') { try { void (navigator.storage as any)?.persist?.(); } catch { /* */ } }

export interface Stats { habits: number; days: number; marks: number; notes: number }
export function statsOf(s: AppState): Stats {
  let marks = 0;
  const days = new Set<string>();
  for (const [d, day] of Object.entries(s.log ?? {})) for (const m of Object.values(day ?? {})) if (isCounted(m)) { marks++; days.add(d); }
  for (const [d, day] of Object.entries(s.prayers ?? {})) if (Object.keys(day ?? {}).length) days.add(d);
  return { habits: (s.habits ?? []).filter((h) => h.status !== 'archived').length, days: days.size, marks, notes: Object.values(s.notes ?? {}).filter(Boolean).length };
}
export const isEmpty = (s: AppState) => { const x = statsOf(s); return !x.habits && !x.marks && !x.days; };

// ---- File copy ----
export const fileAt = (): number => Number(get(FILE) || 0);
export const fileSaved = () => put(FILE, String(Date.now()));
export const fileFresh = () => Date.now() - fileAt() < MONTH;

// ---- Cloud copy ----
export const signedIn = () => Boolean(authMe());
export const cloudOn = () => signedIn() && get(OFF) !== (authMe()?.id ?? '');
export const cloudAt = (): number => { try { const x = JSON.parse(get(AT) || 'null'); return x?.u === authMe()?.id ? Number(x.t) : 0; } catch { return 0; } };

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('signin');
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: fn === 'lm_backup_put', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (r.status === 404) throw new Error('nosql');
  if (!r.ok) throw new Error('net');
  const txt = await r.text();
  return (txt ? JSON.parse(txt) : null) as T;
}

export async function cloudSave(s: AppState): Promise<boolean> {
  if (!cloudOn()) return false;
  try {
    const t = await call<string>('lm_backup_put', { p_data: s, p_stats: statsOf(s) });
    put(AT, JSON.stringify({ u: authMe()?.id, t: t ? Date.parse(t) || Date.now() : Date.now() }));
    window.dispatchEvent(new Event('lm-cloud'));
    return true;
  } catch { return false; }
}
export interface Peek { stats: Stats; updated_at: string }
export async function cloudPeek(): Promise<Peek | null> { try { return await call<Peek | null>('lm_backup_peek'); } catch { return null; } }
export async function cloudGet(): Promise<AppState | null> { try { return (await call<{ data: AppState } | null>('lm_backup_get'))?.data ?? null; } catch { return null; } }

export async function setCloud(on: boolean) {
  const id = authMe()?.id;
  if (!id) return;
  if (on) put(OFF, null);
  else { put(OFF, id); put(AT, null); await call('lm_backup_delete').catch(() => {}); }
  window.dispatchEvent(new Event('lm-cloud'));
}

// ---- Restore on a new phone: asked once per account on this phone ----
const ASKED = 'lm.restoreAsked';
export const restoreAsked = () => get(ASKED) === authMe()?.id;
export const restoreDone = () => put(ASKED, authMe()?.id ?? '');

/** How many of the three protections are on: home screen, a fresh file copy, the cloud. */
export function shield() {
  const home = isStandalone(), file = fileFresh(), cloud = cloudOn();
  return { home, file, cloud, n: [home, file, cloud].filter(Boolean).length };
}

// ---- The one-time sheet at 7 days ----
const ASK = 'lm.safeAsk';
export function safeAskDue(): boolean {
  try {
    const x = JSON.parse(get(ASK) || 'null') as { at?: number; later?: boolean } | null;
    if (!x?.at) return true;
    return Boolean(x.later) && Date.now() - x.at > 30 * 864e5;
  } catch { return true; }
}
export const safeAskSeen = (later: boolean) => put(ASK, JSON.stringify({ at: Date.now(), later }));
