// «Штаб» opens at once from the copy of its last data on this device (14.12.2026), and fresh data
// comes in the background. The copy lives in IndexedDB (it is ~1 MB, too big for localStorage),
// one record per signed-in person, so another account on the same phone never sees it.
import { authMe } from './auth';

const DB = 'lm-hq';
const STORE = 'snap';
const MAX_AGE = 3 * 86400000; // an older copy is not shown: too much has changed

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

const who = () => authMe()?.id || '';

export async function hqSnapGet<T extends { at: number }>(): Promise<T | null> {
  const id = who();
  if (!id || typeof indexedDB === 'undefined') return null;
  try {
    const db = await open();
    const x = await new Promise<T | undefined>((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(id);
      r.onsuccess = () => res(r.result as T | undefined);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return x && x.at && Date.now() - x.at < MAX_AGE ? x : null;
  } catch { return null; }
}

export async function hqSnapPut(v: { at: number }) {
  const id = who();
  if (!id || typeof indexedDB === 'undefined') return;
  try {
    const db = await open();
    await new Promise<void>((res) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(v, id);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
    db.close();
  } catch { /* private mode: no copy, Штаб still works */ }
}

/** On sign-out: forget every copy. */
export function hqSnapClear() {
  try { indexedDB.deleteDatabase(DB); } catch { /* */ }
}

// ===== one live copy of each assistant's data (23.12.2026) =====
// Opening a room used to download the data of the whole team again (~30 requests, 1 MB, 4–9 s). Now a room opens from
// what «Штаб» already holds and refreshes only itself; its fresh data goes back to «Штаб» through hqOn.
const mem = new Map<string, unknown>();
const flying = new Map<string, Promise<unknown>>();
const subs = new Set<(k: string, v: unknown) => void>();
let memWho = '';
const mine = () => { const w = who(); if (w !== memWho) { mem.clear(); flying.clear(); memWho = w; } return mem; };

/** What «Штаб» already knows about this assistant, or null. */
export const hqPeek = <T,>(k: string): T | null => (mine().get(k) as T | undefined) ?? null;

export function hqTake(k: string, v: unknown) {
  mine().set(k, v);
  subs.forEach((f) => f(k, v));
}

/** From the copy on the device: only what has not come from the server yet, nobody is told. */
export function hqSeed(d: Record<string, unknown>) {
  const m = mine();
  for (const [k, v] of Object.entries(d)) if (v != null && !m.has(k)) m.set(k, v);
}

export function hqOn(f: (k: string, v: unknown) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

/** Load one part. The same part already on its way is not asked twice; force (after a change) always asks again,
 * and an older answer that comes later never replaces the newer one. */
export function hqLoad<T>(k: string, fn: () => Promise<T>, force = false): Promise<T> {
  mine();
  const now = flying.get(k) as Promise<T> | undefined;
  if (now && !force) return now;
  // asked again meanwhile: wait for that newer answer, or take it if it is already here
  const newer = () => (flying.get(k) as Promise<T> | undefined) ?? Promise.resolve(mine().get(k) as T);
  const p: Promise<T> = fn().then(
    (v) => { if (flying.get(k) !== p) return newer(); flying.delete(k); hqTake(k, v); return v; },
    (e) => { if (flying.get(k) !== p) return newer(); flying.delete(k); throw e; },
  );
  flying.set(k, p);
  return p;
}
