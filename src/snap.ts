// The circle opens at once from what this phone saw last (24.12.2026, Ильгиз: «в круге долго загружается лента, чаты»),
// and fresh data comes in the background. Kept here: the circle's state, the last messages of a chat, the rows of «Чаты»,
// the posts of «Лента». IndexedDB, as JSON text, one record per person and thing: another account on the same phone
// never gets someone else's copies. Signing out clears everything (src/auth.ts).
// The copies are read into memory once, at the start of the app, so a screen can take them without waiting.

const DB = 'lm-snap';
const STORE = 'snap';
const MAX_AGE = 14 * 86400000; // an older copy is not shown: too much has changed
const MAX_LEN = 1_500_000; // characters; anything bigger is not worth keeping
interface Rec { at: number; v: string }

const mem = new Map<string, Rec>();
/** Changed or removed since the last write. */
const dirty = new Set<string>();
let timer: number | undefined;
/** After sign-out nothing is kept until the page is opened again. */
let off = typeof indexedDB === 'undefined';

const who = () => { try { return String(JSON.parse(localStorage.getItem('lm.cloud') || 'null')?.uid || ''); } catch { return ''; } };
const full = (k: string) => { const u = who(); return u && !off ? `${u}|${k}` : ''; };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function load() {
  const me = who();
  if (off || !me) return;
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      const keys = st.getAllKeys(), vals = st.getAll();
      vals.onsuccess = () => {
        const now = Date.now();
        (keys.result as string[]).forEach((k, i) => {
          const r = vals.result[i] as Rec;
          if (!k.startsWith(`${me}|`) || !r?.v || now - r.at > MAX_AGE) { st.delete(k); return; }
          if (!off && !mem.has(k) && !dirty.has(k)) mem.set(k, r); // something newer may already have come from the server
        });
      };
      tx.oncomplete = () => res();
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
    db.close();
  } catch { /* private mode: no copies, everything still works */ }
}

/** The copies are in memory. Never holds the app longer than 150 ms. */
export const snapReady: Promise<void> = Promise.race([load(), new Promise<void>((r) => setTimeout(r, 150))]);

async function flush() {
  clearTimeout(timer); timer = undefined;
  if (off || !dirty.size) return;
  const ks = [...dirty];
  dirty.clear();
  try {
    const db = await open();
    if (off) { db.close(); return; }
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    for (const k of ks) { const r = mem.get(k); if (r) st.put(r, k); else st.delete(k); }
    tx.oncomplete = tx.onerror = tx.onabort = () => db.close();
  } catch { /* no room or private mode */ }
}
const later = () => { timer ??= window.setTimeout(() => void flush(), 1500); };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(); });

/** What this phone saw last, or null. Every call gives its own object, so it may be changed freely. */
export function snapGet<T>(key: string): T | null {
  const r = mem.get(full(key));
  if (!r) return null;
  try { return JSON.parse(r.v) as T; } catch { return null; }
}

export function snapPut(key: string, v: unknown) {
  const k = full(key);
  if (!k) return;
  const s = JSON.stringify(v);
  if (!s || s.length > MAX_LEN) { if (mem.delete(k)) { dirty.add(k); later(); } return; }
  const old = mem.get(k);
  if (old?.v === s && Date.now() - old.at < 86400000) return; // the same again: nothing to write
  mem.set(k, { at: Date.now(), v: s });
  dirty.add(k);
  later();
}

/** Forgets the copies whose key starts with one of these (a circle I left, a person I blocked). */
export function snapDrop(...starts: string[]) {
  for (const s of starts) {
    const p = full(s);
    if (p) for (const k of [...mem.keys()]) if (k.startsWith(p)) { mem.delete(k); dirty.add(k); }
  }
  if (dirty.size) later();
}

/** Sign-out: forget everything. Never holds the sign-out longer than 2 seconds. */
export async function snapClear() {
  off = true;
  mem.clear(); dirty.clear(); clearTimeout(timer);
  if (typeof indexedDB === 'undefined') return;
  const done = open().then((db) => new Promise<void>((res) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); res(); };
  })).catch(() => {});
  await Promise.race([done, new Promise<void>((r) => setTimeout(r, 2000))]);
}
