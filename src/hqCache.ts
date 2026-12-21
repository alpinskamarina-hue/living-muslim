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
