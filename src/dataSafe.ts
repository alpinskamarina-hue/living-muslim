// «Твои данные — только у тебя» (макет 04.12, утверждён). Personal data lives on the phone (qadam.v1).
// Three ways to protect it: the home screen (the browser stops clearing it), a file copy, and, for people
// who signed in, a copy in the cloud (supabase/backup.sql) that comes back on a new phone.
import { needConsent } from './consent';
import type { AppState } from './types';
import { accessToken, authMe } from './auth';
import { isCounted } from './store';
import { isStandalone } from './push';
import { clockForCloud, forCloud, mergeStates, record, same, type Clock } from './sync';
import { mergeExtra, scanExtra, type Extra, type Marks } from './syncExtra';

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
    const t = await call<string>('lm_backup_put', { p_data: forCloud(s), p_stats: statsOf(s) });
    put(AT, JSON.stringify({ u: authMe()?.id, t: t ? Date.parse(t) || Date.now() : Date.now() }));
    window.dispatchEvent(new Event('lm-cloud'));
    return true;
  } catch { return false; }
}
export interface Peek { stats: Stats; updated_at: string }
export async function cloudPeek(): Promise<Peek | null> { try { return await call<Peek | null>('lm_backup_peek'); } catch { return null; } }
export async function cloudGet(): Promise<AppState | null> { try { const d = (await call<{ data: AppState } | null>('lm_backup_get'))?.data ?? null; if (d) delete (d as { __sync?: unknown }).__sync; return d; } catch { return null; } }

export async function setCloud(on: boolean) {
  const id = authMe()?.id;
  if (!id) return;
  if (on && !(await needConsent('cloud'))) return;
  if (on) put(OFF, null);
  else { put(OFF, id); put(AT, null); meta.at = ''; saveMeta(); await call('lm_backup_delete').catch(() => {}); }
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

// ---- Sync between devices (07.12) ----
// One cloud row per person holds the merged copy plus its clock (data.__sync.c). Each device: notes when it
// changed each piece (record), and on sync pulls the cloud copy if it changed, merges piece by piece (sync.ts),
// shows the result and sends it back if the cloud lacks something. Old app versions that still overwrite the row
// without a clock lose nothing for good: every device keeps its copy and its clock and sends it again next time.
const META = 'lm.sync';
interface Meta { u: string; at: string; c: Clock; rev: number; sent: number; /** src/syncExtra.ts: the keys besides AppState */ x?: Marks }
let meta: Meta = (() => { try { const m = JSON.parse(get(META) || 'null'); if (m && typeof m.c === 'object') return { u: '', at: '', rev: 0, sent: 0, ...m }; } catch { /* */ } return { u: '', at: '', c: {}, rev: 0, sent: 0 }; })();
let saveT: ReturnType<typeof setTimeout> | null = null;
function saveMeta(now = false) {
  if (saveT) clearTimeout(saveT);
  const w = () => { saveT = null; put(META, JSON.stringify(meta)); };
  if (now) w(); else saveT = setTimeout(w, 400);
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (saveT) saveMeta(true); });

/** A change made on this device: remember when each piece changed. */
export function noteChange(prev: AppState, next: AppState) {
  if (record(prev, next, meta.c)) { meta.rev++; saveMeta(); }
}

type Apply = (fn: (cur: AppState) => AppState) => void;
let running: Promise<number> | null = null;

/** Pull, merge and push. Returns how many marks came from other devices (for the short note), -1 when it could not run. */
export function syncNow(getLocal: () => AppState, apply: Apply): Promise<number> {
  if (!cloudOn()) return Promise.resolve(-1);
  if (running) return running;
  running = run(getLocal, apply).catch(() => -1).finally(() => { running = null; tried = true; window.dispatchEvent(new Event('lm-synced')); });
  return running;
}

let tried = false;
/** Signed in, but what the person has on their other devices has not come yet: too early to greet them as a newcomer. */
export const syncAwaited = () => cloudOn() && !tried && !(meta.u === authMe()?.id && meta.at);

async function push(s: AppState, clock: Clock, rev: number, x: Extra) {
  const t = await call<string>('lm_backup_put', { p_data: { ...forCloud(s), __sync: { c: clockForCloud(clock, s), x } }, p_stats: statsOf(s) });
  meta.at = t ?? '';
  meta.sent = rev;
  saveMeta(true);
  put(AT, JSON.stringify({ u: authMe()?.id, t: t ? Date.parse(t) || Date.now() : Date.now() }));
  window.dispatchEvent(new Event('lm-cloud'));
}

/** Keep on this device what belongs to it (where it is, text size, colours) when taking another copy whole. */
const keepDevice = (cloud: AppState, here: AppState): AppState => {
  const { place, lat, lng, placeBy, textScale, theme } = here.settings;
  return { ...cloud, version: 1, settings: { ...cloud.settings, place, lat, lng, placeBy, textScale, theme } };
};

async function run(getLocal: () => AppState, apply: Apply): Promise<number> {
  const me = authMe()?.id;
  if (!me) return -1;
  // Another account on this phone before: its data is not mixed into this one, this account's copy is shown.
  const other = Boolean(meta.u) && meta.u !== me;
  if (meta.u !== me) { meta = { u: me, at: '', c: other ? {} : meta.c, rev: meta.rev + 1, sent: 0, x: other ? {} : meta.x }; saveMeta(true); }
  const x = (meta.x ??= {});
  if (scanExtra(x)) { meta.rev++; saveMeta(); }
  const peek = await call<Peek | null>('lm_backup_peek');
  const rev = meta.rev;
  if (!peek) { await push(getLocal(), meta.c, rev, mergeExtra(x, undefined).x); return 0; }
  if (peek.updated_at === meta.at) {
    if (meta.sent !== rev) await push(getLocal(), meta.c, rev, mergeExtra(x, undefined).x);
    return 0;
  }
  const row = await call<{ data: AppState & { __sync?: { c?: Clock; x?: Extra } } } | null>('lm_backup_get');
  const data = row?.data;
  if (!data || !Array.isArray(data.habits)) { await push(getLocal(), meta.c, rev, mergeExtra(x, undefined).x); return 0; }
  const rc: Clock = (data.__sync?.c && typeof data.__sync.c === 'object') ? data.__sync.c : {};
  const rx = data.__sync?.x && typeof data.__sync.x === 'object' ? data.__sync.x : undefined;
  delete data.__sync;
  // copies made before 28.12 held «Мой цикл» too: it is not taken from there, and the copy is written again without it
  const clean = forCloud(data), dirty = !same(clean, data) || Object.keys(rc).some((k) => k.startsWith('sis'));
  delete data.sis;
  const before = statsOf(getLocal()).marks;
  let out: AppState = getLocal();
  let clock: Clock = meta.c;
  // Merge into whatever is on screen at that moment, so a tap made while the cloud was answering is kept.
  const mergeInto = (cur: AppState) => {
    if (other) { out = keepDevice(data, cur); clock = { ...rc }; }
    else { const m = mergeStates(cur, data, meta.c, rc, isEmpty(cur)); out = m.state; clock = m.clock; }
    return same(out, cur) ? cur : out;
  };
  mergeInto(getLocal());
  if (!same(out, getLocal())) apply(mergeInto);
  // anything changed here while the cloud was answering is noted first
  if (scanExtra(x)) meta.rev++;
  const ex = mergeExtra(x, rx, other);
  meta.c = clock;
  meta.at = peek.updated_at;
  saveMeta(true);
  if (dirty || ex.push || !same(forCloud(out), clean) || meta.rev !== rev) await push(out, clock, meta.rev, ex.x);
  else { meta.sent = rev; saveMeta(true); }
  return Math.max(0, statsOf(out).marks - before);
}
