// Anonymous section counter for the owner's analytics («Для владельца» → «Разделы»).
// Counts only which section was opened and a few main actions inside it, per random device id (lm.vid, the same one
// the visit counter uses). Never content: no names, texts, notes, goals, amounts. «Мой цикл» is never counted.
// One row per device + section + action + day on the server; repeat actions only add to its counter.
import { useEffect } from 'react';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const QK = 'lm.use.q';
const ONCE = 'lm.use.once';
const OK = /^[a-z0-9_:-]{1,48}$/;
const OK_ACT = /^[A-Za-z0-9_:.-]{1,60}$/; // course ids from YouTube keep their case
/** Sections that are never counted, whatever calls them. */
const NEVER = new Set(['cycle', 'period']);

type Q = Record<string, number>; // "day|sec|act" → n

const utcDay = () => new Date().toISOString().slice(0, 10);

function ls(): Storage | null { try { return window.localStorage; } catch { return null; } }

export function deviceId(): string {
  const s = ls();
  let v = s?.getItem('lm.vid') ?? '';
  if (!/^[a-z0-9]{8,40}$/.test(v)) {
    v = (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 24);
    try { s?.setItem('lm.vid', v); } catch { /* private mode */ }
  }
  return v;
}

function readQ(): Q { try { return JSON.parse(ls()?.getItem(QK) || '{}') as Q; } catch { return {}; } }
function writeQ(q: Q) { try { ls()?.setItem(QK, JSON.stringify(q)); } catch { /* full */ } }

let timer: ReturnType<typeof setTimeout> | undefined;
let last = '';

// PostHog (public/ga.js loads it only after the cookie consent). Before that, events wait in window.__lmPh and go
// out the moment the person agrees; with «Отказаться» they are dropped. Same rule as the counter: sections and
// actions only, never content.
declare global { interface Window { posthog?: { capture: (e: string, p?: Record<string, unknown>) => void }; __lmPh?: [string, Record<string, unknown>][] | null } }
export function ph(event: string, props: Record<string, unknown> = {}) {
  try {
    if (window.posthog?.capture) { window.posthog.capture(event, props); return; }
    if (window.__lmPh === null) return; // consent refused
    (window.__lmPh ??= []).push([event, props]);
    if (window.__lmPh.length > 200) window.__lmPh.shift();
  } catch { /* */ }
}

// Funnel steps for PostHog (08.12.2026, Хаким's weekly «где теряем людей»): each goes once per device, no content.
const PH_ONCE = 'lm.ph.once';
/** Sends `event` to PostHog only the first time on this device. */
export function phOnce(event: string, props: Record<string, unknown> = {}) {
  const s = ls();
  let seen: string[] = [];
  try { seen = JSON.parse(s?.getItem(PH_ONCE) || '[]') as string[]; } catch { /* */ }
  if (seen.includes(event)) return;
  seen.push(event);
  try { s?.setItem(PH_ONCE, JSON.stringify(seen)); } catch { /* */ }
  ph(event, props);
}

/**
 * «first_habit» and «first_mark» from the app state. The first time this runs on a device that already has habits
 * (people from before 08.12), their steps are noted silently, so old users do not look like new ones in the funnel.
 */
export function phMilestones(habits: number, markedFn: () => boolean) {
  const s = ls();
  if (!s) return;
  const raw = s.getItem(PH_ONCE);
  if (raw && raw.includes('first_habit') && raw.includes('first_mark')) return;
  const marked = markedFn();
  if (raw === null) {
    const seen: string[] = [];
    if (habits > 0) seen.push('first_habit');
    if (marked) seen.push('first_mark');
    try { s.setItem(PH_ONCE, JSON.stringify(seen)); } catch { /* */ }
    return;
  }
  if (habits > 0) phOnce('first_habit');
  if (marked) phOnce('first_mark');
}

/** Count one action in a section (act 'open' when the section is opened). */
export function track(sec: string, act = 'open', n = 1) {
  if (NEVER.has(sec) || !OK.test(sec) || !OK_ACT.test(act) || !(n > 0)) return;
  const q = readQ();
  const k = `${utcDay()}|${sec}|${act}`;
  q[k] = Math.min(100000, (q[k] ?? 0) + Math.round(n));
  writeQ(q);
  if (!timer) timer = setTimeout(flush, 5000);
  if (act !== 'open' && !act.startsWith('via:')) ph('section_action', { section: sec, action: act });
}

/** A section was opened. Also notes where the person came from (the section opened before it). */
export function openSec(sec: string) {
  if (NEVER.has(sec)) return;
  // The assistant may say one line the first time a section is opened (aiNudge.ts).
  try { window.dispatchEvent(new CustomEvent('lm:sec', { detail: sec })); } catch { /* */ }
  (window as { __lmSec?: string }).__lmSec = sec; // public/hit.js: where the person is now, for «Сейчас в приложении»
  // When each section was last opened, so the assistant does not explain what the person already uses (src/seekHelp.ts).
  try { const k = 'lm.secs', x = JSON.parse(ls()?.getItem(k) || '{}') as Record<string, number>; x[sec] = Date.now(); ls()?.setItem(k, JSON.stringify(x)); } catch { /* */ }
  track(sec, 'open');
  if (last && last !== sec) track(sec, `via:${last}`.slice(0, 48));
  ph('section_open', { section: sec, from: last || undefined });
  last = sec;
}

/** Count an action only once ever on this device (a course started, a book finished). */
export function trackOnce(sec: string, act: string) {
  const s = ls();
  let seen: string[] = [];
  try { seen = JSON.parse(s?.getItem(ONCE) || '[]') as string[]; } catch { /* */ }
  const k = `${sec}|${act}`;
  if (seen.includes(k)) return;
  seen.push(k);
  try { s?.setItem(ONCE, JSON.stringify(seen.slice(-800))); } catch { /* */ }
  track(sec, act);
}

// Services (04.12.2026, «Для владельца» → «Сервисы»): who came by a friend's link and who of them signed in later.
const FF = 'lm.svc.ff';
/** A service page opened from a link someone shared (?r=s, or a friend's product page): counted once per device and
 * service; the service is remembered, so a later sign-in on this device counts for it (friendSignedIn). */
export function fromFriend(sec: string, signedIn: boolean) {
  trackOnce(sec, 'from_friend');
  if (signedIn) return; // already has an account: not a sign-in this link brought
  try { if (!ls()?.getItem(FF)) ls()?.setItem(FF, JSON.stringify({ s: sec, done: false })); } catch { /* */ }
}
/** Call when the person is signed in: counts «friend_signin» once for the service that brought them. */
export function friendSignedIn() {
  // «Экран встречи»: this device was met by Юсуф and Марьям and now has an account
  try { if (ls()?.getItem('lm.meet.seen')) trackOnce('meet', 'acct'); } catch { /* */ }
  try {
    const v = JSON.parse(ls()?.getItem(FF) || 'null') as { s: string; done: boolean } | null;
    if (!v || v.done || !OK.test(v.s)) return;
    track(v.s, 'friend_signin');
    ls()?.setItem(FF, JSON.stringify({ ...v, done: true }));
  } catch { /* */ }
}

/** Open a section when this screen appears. */
export function useSec(sec: string | undefined | false) {
  useEffect(() => { if (sec) openSec(sec); }, [sec]);
}

interface Batch { id: string; items: { d: string; s: string; a: string; n: number }[] }
const FK = 'lm.use.f';
let sending = false;

/** Sends the batch in flight (or makes one from the queue). A batch keeps its id until the server answers, so a batch
 * cut off by leaving the page is sent again on the next visit and the server counts it only once. */
export async function flush() {
  timer = undefined;
  if (sending) return;
  const st = ls();
  let b: Batch | null = null;
  try { b = JSON.parse(st?.getItem(FK) || 'null') as Batch | null; } catch { b = null; }
  if (!b) {
    const q = readQ();
    const keys = Object.keys(q).slice(0, 60);
    if (!keys.length) return;
    const from = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    b = { id: Math.random().toString(36).slice(2, 12) + Date.now().toString(36), items: keys.map((k) => { const [d, s1, a] = k.split('|'); return { d, s: s1, a, n: q[k] }; }).filter((x) => x.d >= from) };
    const rest: Q = { ...q };
    keys.forEach((k) => delete rest[k]);
    try { st?.setItem(FK, JSON.stringify(b)); } catch { return; }
    writeQ(rest);
  }
  sending = true;
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_use`, { method: 'POST', keepalive: true, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_vid: deviceId(), p_items: b.items, p_bid: b.id }) });
    if (r.status >= 500) throw new Error(String(r.status));
    try { st?.removeItem(FK); } catch { /* */ }
  } catch {
    sending = false;
    if (!timer) timer = setTimeout(flush, 60000);
    return;
  }
  sending = false;
  if (Object.keys(readQ()).length && !timer) timer = setTimeout(flush, 2000);
}

if (typeof document !== 'undefined') {
  // keepalive lets the last batch finish when the page is hidden or left.
  const now = () => { if (timer) clearTimeout(timer); void flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') now(); });
  window.addEventListener('pagehide', now);
  // A batch left from the last visit, or counts not sent yet.
  try { if (ls()?.getItem(FK) || ls()?.getItem(QK)) timer = setTimeout(flush, 3000); } catch { /* */ }
}
