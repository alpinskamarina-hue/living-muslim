// Videos of posts, stories and chats in the file storage (25.12.2026, supabase/video-storage.sql). Before this they went
// through the database, which gives a request 3 seconds, and came down whole before playing. Now a video goes straight to
// the storage, starts going up as soon as it is chosen, and plays while it loads. Until the SQL is run mediaReady() is
// false and everything works the old way.
import { cloudMe, isCloud, meRpc, serverHas, STORE } from './cloud';
import { shrinkVideo, type ChatVideo } from './chatVideo';

let readyP: Promise<boolean> | null = null;
export function mediaReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  // a «no» may be a lost connection: ask again next time
  readyP ??= serverHas('lm_media_open', { p_uid: null, p_token: null, p_mime: '', p_size: 0 }).then((ok) => { if (!ok) readyP = null; return ok; });
  return readyP;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const aborted = () => new DOMException('aborted', 'AbortError');

/** One try. 'ok' | 'no' (the storage refuses: another try will not help) | 'net'. */
export function put(path: string, blob: Blob, mime: string, up: (f: number) => void, signal: AbortSignal): Promise<'ok' | 'no' | 'net'> {
  return new Promise((res, rej) => {
    if (signal.aborted) { rej(aborted()); return; }
    const x = new XMLHttpRequest();
    x.open('POST', `${STORE.url}/object/media/${path}`);
    for (const [k, v] of Object.entries(STORE.headers)) x.setRequestHeader(k, v);
    x.setRequestHeader('Content-Type', mime);
    x.setRequestHeader('Cache-Control', 'max-age=86400');
    // a connection that died silently: no bytes for 25 seconds, start again
    let quiet = 0;
    const alive = () => { clearTimeout(quiet); quiet = window.setTimeout(() => { x.onabort = null; x.abort(); end('net'); }, 25000); };
    const stop = () => { x.onabort = null; x.abort(); clearTimeout(quiet); rej(aborted()); };
    const end = (r: 'ok' | 'no' | 'net') => { clearTimeout(quiet); signal.removeEventListener('abort', stop); res(r); };
    x.upload.onprogress = (e) => { alive(); if (e.lengthComputable && e.total) up(e.loaded / e.total); };
    // «Duplicate»: the first try did arrive, only its answer was lost
    x.onload = () => end((x.status >= 200 && x.status < 300) || /"409"|Duplicate/.test(x.responseText) ? 'ok' : x.status >= 500 || x.status === 429 || x.status === 408 ? 'net' : 'no');
    x.onerror = () => end('net');
    signal.addEventListener('abort', stop, { once: true });
    alive();
    x.send(blob);
  });
}

interface Going { uid: string; p: Promise<{ r: string; path?: string }>; f: number; on: Set<(f: number) => void>; ac: AbortController; path?: string }
const going = new WeakMap<Blob, Going>();

/** Sends a video to the storage; called again for the same video it joins what is already going, or repeats what failed.
 *  r: 'ok' + path | the server's reason | 'net' | 'slow' | 'cancel'. */
export async function mediaUp(blob: Blob, up?: (f: number) => void): Promise<{ r: string; path?: string }> {
  const uid = cloudMe()?.uid ?? '';
  let g = going.get(blob);
  if (!g || g.uid !== uid) {
    const n: Going = { uid, f: 0, on: new Set(), ac: new AbortController(), p: Promise.resolve({ r: 'net' }) };
    going.set(blob, g = n);
    n.p = send(blob, n).catch((e) => ({ r: (e as Error)?.name === 'AbortError' ? 'cancel' : / net$|fetch|load failed|network/i.test(String((e as Error)?.message)) ? 'net' : 'slow' }));
    void n.p.then((r) => { if (r.r !== 'ok' && going.get(blob) === n) going.delete(blob); });
  }
  const me = g;
  if (up) { me.on.add(up); up(me.f); }
  try { return await me.p; } finally { if (up) me.on.delete(up); }
}

async function send(blob: Blob, g: Going): Promise<{ r: string; path?: string }> {
  const mime = blob.type.split(';')[0];
  const show = (f: number) => { g.f = f; g.on.forEach((x) => x(f)); };
  const again = [1000, 3000, 6000];
  let path = '';
  for (let i = 0; ; i++) {
    if (g.ac.signal.aborted) throw aborted();
    try {
      if (!path) {
        const o = await meRpc<{ r: string; path?: string }>('lm_media_open', { p_mime: mime, p_size: blob.size });
        if (o.r !== 'ok' || !o.path) return { r: o.r };
        path = g.path = o.path;
      }
      const r = await put(path, blob, mime, show, g.ac.signal);
      if (r === 'ok') { show(1); return { r: 'ok', path }; }
      if (r === 'no') return { r: 'slow' };
    } catch (e) { if ((e as Error)?.name === 'AbortError' || i === again.length) throw e; }
    if (i === again.length) return { r: 'net' };
    show(0);
    await pause(again[i]);
  }
}

/** The person changed his mind: stop sending and let the server forget the file. */
export function mediaDrop(blob: Blob) {
  const g = going.get(blob);
  if (!g) return;
  going.delete(blob);
  g.ac.abort();
  void g.p.then(() => { if (g.path) void meRpc('lm_media_drop', { p_path: g.path }).catch(() => {}); });
}
/** The upload is spent (it is in a post, story or message now) or the server lost it: the next try would send it anew. */
export const mediaForget = (blob: Blob) => { going.delete(blob); };
/** What the bucket takes; anything else goes the old way. */
export const mediaFits = (b: Blob) => /^video\/(mp4|webm|quicktime)(;|$)/.test(b.type);

// ---------- playing ----------
const HOURS = 6;
const links = new Map<string, { u: string; till: number }>();
/** A link that plays while it loads. The name of the file is given by the server only to those who may see it. */
export async function mediaUrl(path: string): Promise<string> {
  const c = links.get(path);
  if (c && c.till > Date.now()) return c.u;
  const r = await fetch(`${STORE.url}/object/sign/media/${path}`, { method: 'POST', headers: { ...STORE.headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: HOURS * 3600 }) });
  const j = (await r.json().catch(() => null)) as { signedURL?: string } | null;
  if (!r.ok || !j?.signedURL) return '';
  const u = STORE.url + j.signedURL;
  links.set(path, { u, till: Date.now() + (HOURS - 1) * 3600000 });
  return u;
}

// ---------- making smaller ahead of time ----------
interface Warm { p: Promise<ChatVideo | 'long' | 'novideo' | 'cancel'>; ac: AbortController; f: number; on: Set<(x: number) => void> }
const warm = new WeakMap<File, Warm>();
/** shrinkVideo() that can start before «Отправить»: the second call joins the first. */
export async function shrinkOnce(f: File, max: number, onProg?: (x: number) => void, signal?: AbortSignal): Promise<ChatVideo | 'long' | 'novideo' | 'cancel'> {
  let w = warm.get(f);
  if (!w) {
    const n: Warm = { ac: new AbortController(), f: 0, on: new Set(), p: Promise.resolve('cancel' as const) };
    warm.set(f, w = n);
    n.p = shrinkVideo(f, max, (x) => { n.f = x; n.on.forEach((o) => o(x)); }, n.ac.signal);
    void n.p.then((v) => { if (typeof v === 'string' && warm.get(f) === n) warm.delete(f); });
  }
  const me = w, stop = () => shrinkStop(f);
  if (signal?.aborted) { stop(); return 'cancel'; }
  signal?.addEventListener('abort', stop, { once: true });
  if (onProg) { me.on.add(onProg); onProg(me.f); }
  try { return await me.p; } finally { if (onProg) me.on.delete(onProg); signal?.removeEventListener('abort', stop); }
}
/** The chosen video is not needed: stop making it smaller, stop sending it. */
export function shrinkStop(f: File) {
  const w = warm.get(f);
  if (!w) return;
  warm.delete(f);
  w.ac.abort();
  void w.p.then((v) => { if (typeof v !== 'string') mediaDrop(v.blob); });
}
/** A video chosen in a chat: gets smaller and goes up while the words are being written. */
export async function warmVideo(f: File, max: number) {
  if (!cloudMe() || !(await mediaReady())) return;
  const v = await shrinkOnce(f, max);
  if (typeof v !== 'string') void mediaUp(v.blob);
}
