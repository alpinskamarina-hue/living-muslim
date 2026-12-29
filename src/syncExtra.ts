// What the person has besides AppState (their talk with the assistant, the game «Город света», chat fonts…) lies in its own
// localStorage keys. 28.12.2026 (Ильгиз: «чтобы заново не было»): these keys travel between the person's devices too, inside
// the same cloud row (data.__sync.x), so versions of the app that do not know them drop them without harm.
// Every key has a time of its last change on some device. Settings: the later one wins. Lists: both sides add up.
// Not here on purpose: «Мой цикл», files (books, umrah documents, voice records), the assistant's own photo.

/** t: when it changed (0: before this sync existed). cut: when the person cleared it; older lines of a list do not come back. */
export interface XItem { t: number; v: string; cut?: number }
export type Extra = Record<string, XItem>;
/** What this device knew last: the item without its text, only a mark of it. */
export type Marks = Record<string, { t: number; h: string; cut?: number }>;

type Join = (a: string, b: string, cut: number) => string;
const parse = <T,>(s: string, d: T): T => { try { return (JSON.parse(s) as T) ?? d; } catch { return d; } };
/** The same answer whichever device asks. */
const more = (a: string, b: string) => (a.length !== b.length ? (a.length > b.length ? a : b) : a > b ? a : b);

interface Line { at?: number; role?: string; id?: string; content?: string; text?: string; fb?: { id: number; kind: string } }
/** Two copies of one conversation: every line once, in order of time, the last `keep`. */
const lines = (keep: number, key: (m: Line) => string): Join => (a, b, cut) => {
  const by = new Map<string, Line>();
  for (const m of [...parse<Line[]>(a, []), ...parse<Line[]>(b, [])]) {
    if (!m || typeof m !== 'object' || (m.at ?? 0) <= cut) continue;
    const k = key(m), had = by.get(k);
    by.set(k, had && more(JSON.stringify(had), JSON.stringify(m)) === JSON.stringify(had) ? had : m);
  }
  const all = [...by].sort(([ka, x], [kb, y]) => (x.at ?? 0) - (y.at ?? 0) || (ka < kb ? -1 : 1)).map(([, m]) => m).slice(-keep);
  return all.length ? JSON.stringify(all) : '';
};
const DAY = 86400_000, GAP = [1, 3, 10, 30];
/** «Сира»: of two answers to one question the later one counts (it is known from when the question comes back). */
const answers: Join = (a, b) => {
  type M = Record<string, { ep: number; lv: number; due: number }>;
  const x = parse<M>(a, {}), y = parse<M>(b, {}), out: M = {};
  const when = (q: M[string]) => q.due - (GAP[q.lv] ?? 0) * DAY;
  for (const k of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) out[k] = !x[k] ? y[k]! : !y[k] ? x[k]! : when(y[k]!) > when(x[k]!) ? y[k]! : x[k]!;
  return Object.keys(out).length ? JSON.stringify(out) : '';
};
const numbers: Join = (a, b) => { const l = [...new Set([...parse<number[]>(a, []), ...parse<number[]>(b, [])])].sort((x, y) => x - y); return l.length ? JSON.stringify(l) : ''; };

/** Voice messages listened to: both sides add up, the newest thousand (HEARD_MAX in src/heard.ts). */
const heard: Join = (a, b, cut) => { const s = numbers(a, b, cut); return s ? JSON.stringify(parse<number[]>(s, []).slice(-1000)) : ''; };

/** null: the later one wins. */
const KEYS: Record<string, Join | null> = {
  'lm.fw': null, 'lm.fw.n': null,
  'lm_city_1': null,
  'lm.sira.done': numbers, 'lm.sira.q': answers, 'lm.sira.deed': null,
  'lm.ai.chat': lines(60, (m) => (m.fb ? `fb${m.fb.id}${m.fb.kind}` : `${m.at}${m.role}${m.at ? '' : m.content}`)),
  'lm.ai.mem': null,
  'lm.mentor.chat': lines(120, (m) => m.id || `${m.at}${m.role}`),
  'lm.chatFont': null, 'lm.chatBg': null,
  'lm.tr.know': null, 'lm.tr.auto': null,
  'lm.heard': heard,
  'lm.halal.opts': null, 'lm.halal.mine': null,
  'lm.svc.pin': null,
};
/** Longer than this stays on its device: the whole cloud row may hold 5 MB. */
const MAX = 600_000;

const read = (k: string): string => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const mark = (s: string) => { if (!s) return ''; let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}.${h.toString(36)}`; };

/** Looks what changed on this device since the last time and notes when. Returns true when something did. */
export function scanExtra(m: Marks, now = Date.now()): boolean {
  let any = !m[ONB] && /^(done|skip)$/.test(read(ONB));
  for (const k of Object.keys(KEYS)) {
    const v = read(k), h = mark(v), was = m[k];
    if (was ? was.h === h : !h) continue;
    // seen for the first time: nobody knows when it was written, so it must not win over another device
    m[k] = { t: was ? now : 0, h, ...(was && !h && KEYS[k] ? { cut: now } : was?.cut ? { cut: was.cut } : {}) };
    any = true;
  }
  return any;
}

const joinOne = (k: string, a: XItem, b: XItem): XItem => {
  const cut = Math.max(a.cut ?? 0, b.cut ?? 0), j = KEYS[k], t = Math.max(a.t, b.t);
  const v = j ? j(a.v, b.v, cut) : a.t !== b.t ? (a.t > b.t ? a.v : b.v) : more(a.v, b.v);
  return { t, v, ...(cut ? { cut } : {}) };
};

/** Adds up this device and the cloud, writes the result here. `other`: the device held another account, so only the cloud counts.
 *  Returns what belongs into the cloud, whether the cloud lacks something, and the keys that changed here. */
export function mergeExtra(m: Marks, cloud: Extra | undefined, other = false): { x: Extra; push: boolean; came: string[] } {
  const x: Extra = {}, came: string[] = [];
  let push = false;
  for (const k of Object.keys(KEYS)) {
    const here = read(k), c = cloud?.[k], theirs = c && typeof c.v === 'string' && typeof c.t === 'number' ? c : undefined;
    const mine: XItem | undefined = other ? undefined : m[k] && { t: m[k]!.t, v: here, ...(m[k]!.cut ? { cut: m[k]!.cut } : {}) };
    const it = mine && theirs ? joinOne(k, mine, theirs) : mine ?? theirs ?? (other ? { t: 0, v: '' } : undefined);
    if (!it) continue;
    if (it.v !== here) {
      try { if (it.v) localStorage.setItem(k, it.v); else localStorage.removeItem(k); came.push(k); } catch { if (theirs) x[k] = theirs; continue; /* no room here */ }
    }
    m[k] = { t: it.t, h: mark(it.v), ...(it.cut ? { cut: it.cut } : {}) };
    if (it.v.length > MAX) { if (theirs) x[k] = theirs; continue; }
    if (!it.v && !it.t) continue;
    x[k] = it;
    if (!theirs || theirs.v !== it.v || theirs.t !== it.t || (theirs.cut ?? 0) !== (it.cut ?? 0)) push = true;
  }
  if (onceMet(m, x, cloud)) push = true;
  if (came.length) tell(came);
  return { x, push, came };
}

/** The first acquaintance («Помощник покажет приложение за 2 минуты») happens once for a person, not once for a device. Only «it is over»
 *  travels; when somebody walks through it again on one device, that stays there. Returns true when the cloud did not know yet. */
const ONB = 'lm.onb';
function onceMet(m: Marks, x: Extra, cloud: Extra | undefined): boolean {
  const over = (v?: string) => v === 'done' || v === 'skip', here = read(ONB), before = Boolean(m[ONB]), there = over(cloud?.[ONB]?.v);
  if (there && !before && !over(here)) { try { localStorage.setItem(ONB, 'done'); window.dispatchEvent(new Event(ONB)); } catch { /* */ } }
  if (there || over(here)) m[ONB] = { t: 0, h: 'over' };
  if (!there && !m[ONB]) return false;
  x[ONB] = there ? cloud![ONB]! : { t: 0, v: 'done' };
  return !there;
}

/** The screens that are open read their keys again. */
function tell(keys: string[]) {
  if (typeof window === 'undefined') return;
  for (const k of keys) window.dispatchEvent(new StorageEvent('storage', { key: k, newValue: read(k) || null, storageArea: localStorage }));
  window.dispatchEvent(new CustomEvent('lm-extra', { detail: keys }));
  if (keys.some((k) => k.startsWith('lm.tr.'))) window.dispatchEvent(new Event('lm-tr'));
}
