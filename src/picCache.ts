// Photos this person has already opened (circle chats, posts, stories) stay on the device, so opening the same chat
// again does not download them again (24.12.2026). Before this they lived only until the page was reloaded.
// IndexedDB, one record per person and photo: another account on the same phone never gets someone else's copies.
// Signing out clears everything. Photos of /nikah and documents are never kept here.
// Voice messages and videos of the chats are kept the same way once opened; the server forgets voices after 30 days too.

const DB = 'lm-pics';
const DAY = 86400000;
const TTL = 30 * DAY; // since it was downloaded
const MAX = 200 * 1024 * 1024; // all photos, voices and videos together; above it the ones not opened for longest go first
type Kind = 'chat' | 'voice' | 'post' | 'upost' | 'ufile' | 'story';
interface Meta { k: string; size: number; mime: string; exp: number; used: number }

/** Grows on sign-out: a photo asked for before it must not be saved after it. */
let gen = 0;
let puts = 0;

const who = () => { try { return String(JSON.parse(localStorage.getItem('lm.cloud') || 'null')?.uid || ''); } catch { return ''; } };
const keyOf = (kind: Kind, id: number) => { const u = who(); return u ? `${u}:${kind}:${id}` : ''; };

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'k' }); r.result.createObjectStore('data'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/** One transaction over both stores; resolves when it is really written. */
async function run<T>(mode: IDBTransactionMode, fn: (meta: IDBObjectStore, data: IDBObjectStore, out: (v: T) => void) => void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((res, rej) => {
      let v: T | undefined;
      const tx = db.transaction(['meta', 'data'], mode);
      tx.oncomplete = () => res(v);
      tx.onerror = tx.onabort = () => rej(tx.error);
      fn(tx.objectStore('meta'), tx.objectStore('data'), (x) => { v = x; });
    });
  } finally { db.close(); }
}

/** Expired photos go; when there are too many, the ones not opened for longest go too. */
const prune = () => run('readwrite', (meta, data) => {
  const q = meta.getAll();
  q.onsuccess = () => {
    const now = Date.now();
    const all = (q.result as Meta[]).sort((a, b) => b.used - a.used);
    const total = all.reduce((s, m) => s + m.size, 0);
    let sum = 0;
    for (const m of all) {
      sum += m.size;
      if (m.exp < now || (total > MAX && sum > MAX * 0.8)) { meta.delete(m.k); data.delete(m.k); }
    }
  };
});

async function get(k: string): Promise<Blob | null> {
  return (await run<Blob>('readwrite', (meta, data, out) => {
    const q = meta.get(k);
    q.onsuccess = () => {
      const m = q.result as Meta | undefined;
      if (!m || m.exp < Date.now()) return;
      const d = data.get(k);
      d.onsuccess = () => {
        if (!(d.result instanceof ArrayBuffer)) return;
        out(new Blob([d.result], { type: m.mime }));
        meta.put({ ...m, used: Date.now() });
      };
    };
  })) ?? null;
}

async function put(k: string, blob: Blob, ttl: number, at: number) {
  if (!/^(image|audio|video)\//.test(blob.type)) return;
  const buf = await blob.arrayBuffer();
  if (at !== gen) return;
  try {
    await run('readwrite', (meta, data) => {
      const now = Date.now();
      meta.put({ k, size: buf.byteLength, mime: blob.type, exp: now + ttl, used: now } satisfies Meta);
      data.put(buf, k);
    });
    if (puts++ % 20 === 0) await prune();
  } catch (e) {
    // the phone is out of space: give ours back
    if ((e as DOMException | null)?.name === 'QuotaExceededError') await picClear();
  }
}

/** The photo or voice from this device, or load() and keep it for the next time. */
export async function picKeep(kind: Kind, id: number, load: () => Promise<Blob | null>, ttl = TTL): Promise<Blob | null> {
  const k = keyOf(kind, id), at = gen;
  if (k) { const b = await get(k).catch(() => null); if (b) return b; }
  const b = await load();
  if (b && k) void put(k, b, ttl, at).catch(() => {});
  return b;
}

/** A photo or voice I have just sent: no need to download it later. */
export function picPut(kind: Kind, id: number, blob: Blob) {
  const k = keyOf(kind, id);
  if (k) void put(k, blob, TTL, gen).catch(() => {});
}

/** The numbers of everything of one kind that is kept here for this person. */
export async function picIds(kind: Kind): Promise<number[]> {
  const pre = keyOf(kind, 0).slice(0, -1);
  if (!pre) return [];
  const ks = await run<IDBValidKey[]>('readonly', (meta, _data, out) => { const q = meta.getAllKeys(); q.onsuccess = () => out(q.result); });
  return (ks ?? []).map(String).filter((k) => k.startsWith(pre)).map((k) => Number(k.slice(pre.length))).filter((n) => n > 0);
}

/** Deleted in the app: the copy goes too. */
export function picDrop(kind: Kind, ids: number[]) {
  const ks = ids.map((id) => keyOf(kind, id)).filter(Boolean);
  if (ks.length) void run('readwrite', (meta, data) => ks.forEach((k) => { meta.delete(k); data.delete(k); })).catch(() => {});
}

/** Sign-out: forget every photo. Never holds the sign-out longer than 2 seconds. */
export async function picClear() {
  gen++;
  const done = run('readwrite', (meta, data) => { meta.clear(); data.clear(); }).then(() => {}, () => {});
  try { void caches.delete('lm-links').catch(() => {}); } catch { /* no caches here */ } // previews of links (src/linkPrev.ts)
  await Promise.race([done, new Promise<void>((r) => setTimeout(r, 2000))]);
}

export function b64Blob(b64: string, mime: string) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}
