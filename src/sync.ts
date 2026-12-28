// Sync between devices for people who signed in (07.12): the phone and the laptop see the same marks.
// Every device keeps its own copy (qadam.v1) and a «clock»: when each small piece last changed on it
// (a habit mark on a day, a prayer, a habit, a setting...). The cloud row holds the latest merged copy with
// its clock. Merging takes, piece by piece, the side that changed it last, so marks made on two devices add
// up instead of the last device overwriting everything, and an unmark is carried over too.
import type { AppState } from './types';

/** path → ms when it last changed on some device. */
export type Clock = Record<string, number>;

const SEP = '\u001f';
/** Objects are opened this deep: log → day → habit, prayers → day → prayer, settings → offsets → fajr. */
const DEPTH = 3;
/** Pieces that belong to the device, not the person: where the phone is now, text size, colours. And «Мой цикл» with the days
 *  without prayer (sis): the app promises that it never leaves the phone. */
const LOCAL = new Set(['version', '__sync', 'sis', ['settings', 'place'], ['settings', 'lat'], ['settings', 'lng'], ['settings', 'placeBy'], ['settings', 'textScale'], ['settings', 'theme']].map((p) => (Array.isArray(p) ? p.join(SEP) : p)));

/** What may leave this device. Without «Мой цикл»; a missed fast says only «other» instead of the period; plans not at all when the
 *  person chose «Только на этом телефоне». */
export function forCloud(s: AppState): AppState {
  const { sis: _sis, ...out } = s;
  if (Object.values(s.ramadan?.fasts ?? {}).includes('period')) out.ramadan = { ...s.ramadan!, fasts: Object.fromEntries(Object.entries(s.ramadan!.fasts).map(([d, m]) => [d, m === 'period' ? 'other' : m])) };
  if (s.plansSet?.store === 'phone') delete out.plans;
  return out;
}
/** The times of what stays here do not go either. */
export function clockForCloud(c: Clock, s: AppState): Clock {
  const plans = s.plansSet?.store === 'phone';
  return Object.fromEntries(Object.entries(c).filter(([k]) => !/^sis(\u001f|#|$)/.test(k) && !(plans && /^plans(#|$)/.test(k))));
}

type Kind = 'obj' | 'ids' | 'leaf' | 'none';
const isObj = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const isIds = (x: unknown): x is { id: string | number }[] =>
  Array.isArray(x) && x.every((e) => isObj(e) && (typeof e.id === 'string' || typeof e.id === 'number'));
const kind = (x: unknown): Kind => (x === undefined ? 'none' : isObj(x) ? 'obj' : isIds(x) ? 'ids' : 'leaf');
const join = (p: string, k: string) => (p ? p + SEP + k : k);
const depthOf = (p: string) => (p ? p.split(SEP).length : 0);

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || !a || !b || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>;
  const ka = Object.keys(ao).filter((k) => ao[k] !== undefined), kb = Object.keys(bo).filter((k) => bo[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(ao[k], bo[k]));
}

/** How a node is opened: as an object (by key), as a list of things with an id (by id), or as one piece. */
function shape(path: string, a: unknown, b: unknown): 'obj' | 'ids' | 'leaf' {
  const ka = kind(a), kb = kind(b);
  if (ka === 'none' && kb === 'none') return 'leaf';
  if (depthOf(path) < DEPTH && (ka === 'obj' || ka === 'none') && (kb === 'obj' || kb === 'none')) return 'obj';
  // A list of things with an id is opened by id: habits, goals, books, plans...
  if ((ka === 'ids' || ka === 'none') && (kb === 'ids' || kb === 'none')) return 'ids';
  return 'leaf';
}
const idKey = (path: string, id: string | number) => path + '#' + String(id);

/** Write into `clock` the time `now` for every piece that differs between `prev` and `next`. Returns how many. */
export function record(prev: unknown, next: unknown, clock: Clock, now = Date.now(), path = ''): number {
  if (prev === next || LOCAL.has(path)) return 0;
  const s = shape(path, prev, next);
  let n = 0;
  if (s === 'obj') {
    const a = (prev ?? {}) as Record<string, unknown>, b = (next ?? {}) as Record<string, unknown>;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) n += record(a[k], b[k], clock, now, join(path, k));
    return n;
  }
  if (s === 'ids') {
    const a = new Map(((prev ?? []) as { id: string | number }[]).map((e) => [String(e.id), e]));
    const b = new Map(((next ?? []) as { id: string | number }[]).map((e) => [String(e.id), e]));
    for (const k of new Set([...a.keys(), ...b.keys()])) {
      if (!same(a.get(k), b.get(k))) { clock[idKey(path, k)] = now; n++; }
    }
    return n;
  }
  if (!same(prev, next)) { clock[path] = now; n++; }
  return n;
}

function pick(path: string, a: unknown, b: unknown, ca: Clock, cb: Clock, preferB: boolean): unknown {
  if (same(a, b)) return a;
  const ta = ca[path] ?? 0, tb = cb[path] ?? 0;
  if (ta > tb) return a;
  if (tb > ta) return b;
  // Nobody knows when (copies from before sync): keep what exists, and on a fresh device take the cloud.
  if (a === undefined) return b;
  if (b === undefined) return a;
  return preferB ? b : a;
}

function mergeNode(path: string, a: unknown, b: unknown, ca: Clock, cb: Clock, preferB: boolean): unknown {
  if (LOCAL.has(path)) return a === undefined ? b : a;
  const s = shape(path, a, b);
  if (s === 'obj') {
    const ao = (a ?? {}) as Record<string, unknown>, bo = (b ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) {
      const v = mergeNode(join(path, k), ao[k], bo[k], ca, cb, preferB);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (s === 'ids') {
    const al = (a ?? []) as { id: string | number }[], bl = (b ?? []) as { id: string | number }[];
    const am = new Map(al.map((e) => [String(e.id), e])), bm = new Map(bl.map((e) => [String(e.id), e]));
    const order = [...new Set([...al.map((e) => String(e.id)), ...bl.map((e) => String(e.id))])];
    const out: unknown[] = [];
    for (const k of order) {
      const v = pick(idKey(path, k), am.get(k), bm.get(k), ca, cb, preferB);
      if (v !== undefined) out.push(v);
    }
    return out;
  }
  return pick(path, a, b, ca, cb, preferB);
}

/** Merge this device's copy (a) with the cloud's (b). preferB: this device has nothing of its own yet. */
export function mergeStates(a: AppState, b: AppState, ca: Clock, cb: Clock, preferB = false): { state: AppState; clock: Clock } {
  const state = mergeNode('', a, b, ca, cb, preferB) as AppState;
  state.version = 1;
  const clock: Clock = { ...cb };
  for (const [k, t] of Object.entries(ca)) if (!(clock[k] >= t)) clock[k] = t;
  return { state, clock };
}
