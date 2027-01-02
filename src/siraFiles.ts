// The files of «Сира» (public/sira-data): downloaded once, kept on the device (Cache Storage), one download for all who ask at the
// same time: the early one and the tap. A name has the hash of the file in it, so a kept file is never out of date.
import LIST from './siraList.json';
import { LANG } from './i18n';

export const DATA = '/sira-data/';
const STORE = 'lm-sira'; // public/sw.js keeps it (KEEP)
const VOICES = 8; // the voice of an episode is about 4 MB: this many stay on the device, the oldest leave first
const SIZE = LIST.size as Record<string, number>;
type Ep = { page: string; voice: string; voiceEn?: string; minEn?: string; extra: string; maps: string[] };
export const epFiles = (n: number): Ep => (LIST as unknown as Record<string, Ep>)[n]!;
/** The voice in the language of the app. An episode without an English recording keeps the Russian one. */
export const voiceOf = (n: number): string => (LANG === 'en' && epFiles(n).voiceEn) || epFiles(n).voice;
export const TEX = LIST.tex as Record<string, string>;
export const landOf = (n: number): string[] => epFiles(n).maps.flatMap((m) => [`${m}.jpg`, `${m}_h.png`]);

type Load = { got: number; ons: Set<() => void>; bytes: Promise<Uint8Array> };
const loads = new Map<string, Load>();
const store = async (): Promise<Cache | null> => { try { return await caches.open(STORE); } catch { return null; } };

function download(file: string): Load {
  const had = loads.get(file); if (had) return had;
  const l: Load = { got: 0, ons: new Set(), bytes: Promise.resolve(new Uint8Array()) }, size = SIZE[file];
  const tell = (n: number) => { l.got = n; l.ons.forEach((f) => f()); };
  l.bytes = (async () => {
    const c = await store(), kept = await c?.match(DATA + file).then((r) => r?.arrayBuffer()).catch(() => undefined);
    if (kept && kept.byteLength === size) { tell(size); return new Uint8Array(kept); }
    const r = await fetch(DATA + file);
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const parts: Uint8Array[] = []; let n = 0;
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tell(n); }
    if (n !== size) throw new Error('size');
    const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    await c?.put(DATA + file, new Response(all)).catch(() => { /* no room: the next time it is downloaded again */ });
    return all;
  })();
  loads.set(file, l);
  const free = () => { loads.delete(file); }; l.bytes.then(free, free);
  return l;
}

/** The bytes of the files, in the same order. `on` gets the share downloaded, 0 to 1. */
export async function siraFiles(files: string[], on?: (part: number) => void): Promise<Uint8Array[]> {
  const ls = files.map(download), size = files.reduce((a, f) => a + SIZE[f]!, 0);
  const tell = () => on?.(ls.reduce((a, l) => a + l.got, 0) / size);
  ls.forEach((l) => l.ons.add(tell)); tell();
  try { return await Promise.all(ls.map((l) => l.bytes)); } finally { ls.forEach((l) => l.ons.delete(tell)); }
}
export const siraKept = async (file: string): Promise<boolean> => Boolean(await (await store())?.match(DATA + file).catch(() => undefined));

/** An address of the picture for <img> and for the frame of an episode. The caller frees it. */
export const picUrl = (b: Uint8Array) => URL.createObjectURL(new Blob([b as BlobPart], { type: 'image/webp' }));

/** What the map needs first: the heights and a small picture (the whole one at once if it is already here). */
export const mapFirst = async (): Promise<[string, string]> => [(await siraKept(TEX['big.jpg']!)) ? TEX['big.jpg']! : LIST.first, TEX['big_h.png']!];

let swept = false;
/** Files of older releases leave the device, also those the service worker kept before 28.12.2026. */
async function sweep(): Promise<void> {
  if (swept) return; swept = true;
  const mine = new Set(Object.keys(SIZE).map((f) => DATA + f)), voices = new Set(Object.keys(LIST).flatMap((k) => { const e = (LIST as unknown as Record<string, Partial<Ep>>)[k]!; return [e.voice, e.voiceEn].flatMap((v) => (v ? [DATA + v] : [])); }));
  const c = await store(); if (!c) return;
  const all = (await c.keys()).map((r) => new URL(r.url).pathname), v = all.filter((p) => voices.has(p));
  for (const p of [...all.filter((x) => !mine.has(x)), ...v.slice(0, Math.max(0, v.length - VOICES))]) await c.delete(p);
  for (const k of await caches.keys()) if (/^lm-v\d/.test(k)) { const o = await caches.open(k); for (const r of await o.keys()) if (new RegExp(`^${DATA}.*-[0-9a-f]{10}\\.`).test(new URL(r.url).pathname)) await o.delete(r); }
}

/** The next episode comes to the device before the tap, after the map; not when the person saves traffic. */
export async function warmEpisode(n: number): Promise<void> {
  await siraFiles(await mapFirst()); await siraFiles([TEX['big.jpg']!]); await sweep();
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const f = epFiles(n);
  await siraFiles([f.page, f.extra, ...landOf(n).map((t) => TEX[t]!)]); await siraFiles([voiceOf(n)]);
}
