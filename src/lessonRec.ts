// The recording of a lesson (02.01.2027, supabase/lessons.sql). The teacher decides and the teacher's own device writes it: the voice
// (of those who have the floor too, if the teacher said so), the shared screen if there was one, and the pages and the board as
// data. It goes up in parts while the lesson is on, so a dead battery costs the last 20 seconds and not the lesson.
// It lives 30 days and then goes by itself. A downloaded one opens without the internet until the same day.
import { useSyncExternalStore } from 'react';
import { cloudMe, meRpc } from './cloud';
import { deleteFile, getFile, putFile } from './idb';
import { lessonNow, onLeave, onMic, onSteps, streams } from './lesson';
import { mediaUrl, put } from './media';
import { EMPTY, steps, type Op, type Stage } from './lessonStage';

export interface RecState { /** the lesson it belongs to */ id: string; live: boolean; voices: boolean; /** bytes that wait to go up */ left: number; /** the storage refused */ bad: boolean; can: boolean }
let st: RecState = { id: '', live: false, voices: false, left: 0, bad: false, can: typeof MediaRecorder !== 'undefined' };
const subs = new Set<() => void>();
const set = (p: Partial<RecState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
export const useRec = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => st);

const PART = 20000, FILE = 5000000;
const kindOf = (l: string[]) => l.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } });
// mp4 first: an iPhone plays it for certain
const audioType = () => kindOf(['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']);
const videoType = () => kindOf(['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']);

// ---------- sending the parts ----------
interface Part { lesson: string; meta: Record<string, unknown>; blob: Blob }
const queue: Part[] = [];
let sending: Promise<void> | null = null;
const weigh = () => set({ left: queue.reduce((n, p) => n + p.blob.size, 0) });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
function send() {
  sending ??= (async () => {
    for (let tries = 0; queue.length;) {
      const p = queue[0];
      const r = await meRpc<{ r: string; path?: string }>('lm_less_part', { p_lesson: p.lesson, p: p.meta }).catch(() => ({ r: 'net', path: undefined }));
      const a = r.path ? await put(r.path, p.blob, String(p.meta.mime), () => {}, new AbortController().signal).catch(() => 'net' as const) : r.r;
      if (a === 'net') { tries++; await nap(Math.min(20000, 1500 * 2 ** Math.min(tries, 4))); continue; }
      tries = 0; if (a !== 'ok') set({ bad: true });
      queue.shift(); weigh();
    }
  })().finally(() => { sending = null; if (queue.length) void send(); });
  return sending;
}

// ---------- writing ----------
interface Tape { mr: MediaRecorder; seg: number; i: number; from: number; last: number }
let ctx: AudioContext | null = null, mix: MediaStreamAudioDestinationNode | null = null, tape: Tape | null = null, film: Tape | null = null;
const wires = new Map<string, MediaStreamAudioSourceNode>();
let tick = 0, log: [number, Op][] = [], logN = -1, logAt = 0;
const since = () => Math.max(0, Date.now() - (lessonNow()?.since ?? Date.now()));

/** The voices that belong into the recording are on the wire, the others are off it. */
function wire() {
  if (!ctx || !mix) return;
  const s = streams(), want = new Map<string, MediaStream>();
  for (const m of [s.mic, ...(st.voices ? s.they : [])]) { const t = m?.getAudioTracks()[0]; if (m && t?.readyState === 'live') want.set(t.id, m); }
  for (const [k, n] of wires) if (!want.has(k)) { n.disconnect(); wires.delete(k); }
  for (const [k, m] of want) if (!wires.has(k)) { const n = ctx.createMediaStreamSource(m); n.connect(mix); wires.set(k, n); }
}
function roll(kind: 'a' | 'v', stream: MediaStream): Tape | null {
  const type = kind === 'a' ? audioType() : videoType(); if (!type) return null;
  const id = st.id, from = since();
  let mr: MediaRecorder;
  try { mr = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 40000, ...(kind === 'v' ? { videoBitsPerSecond: 700000 } : {}) }); } catch { return null; }
  const t: Tape = { mr, seg: Math.floor(from / 1000) * 2 + (kind === 'v' ? 1 : 0), i: 0, from, last: from };
  mr.ondataavailable = (e) => {
    if (!e.data.size) return;
    const now = t.last + Math.max(0, Math.min(PART * 3, performance.now() - mark)); mark = performance.now();
    const ms = Math.round(now - t.last); t.last = now;
    for (let a = 0; a < e.data.size; a += FILE) { // the file goes in pieces and is one again when they are put together
      queue.push({ lesson: id, blob: e.data.slice(a, a + FILE, mr.mimeType.split(';')[0]), meta: { seg: t.seg, i: t.i++, kind, mime: mr.mimeType.split(';')[0], at: Math.round(from), ms: a ? 0 : ms, size: Math.min(FILE, e.data.size - a) } });
    }
    weigh(); void send();
  };
  let mark = performance.now();
  mr.start(PART);
  return t;
}
const halt = (t: Tape | null) => { try { if (t && t.mr.state !== 'inactive') t.mr.stop(); } catch { /* */ } };

function note(l: Op[]) { if (st.live) { const at = since(); l.forEach((o) => log.push([at, o])); } }
function sendLog(end = false) {
  if (!log.length || !st.id || (!end && Date.now() - logAt < 12000)) return;
  const ops = log, n = logN = Math.max(logN + 1, Math.floor(since() / 4000)), id = st.id; log = []; logAt = Date.now();
  const one = (k: number): Promise<unknown> => meRpc('lm_less_log', { p_lesson: id, p_n: n, p_ops: ops }).catch(() => (k < 8 ? nap(1500 * 2 ** k).then(() => one(k + 1)) : null));
  logs.push(one(0));
}
let logs: Promise<unknown>[] = [];

function beat() {
  if (!st.live) return;
  wire();
  const scr = streams().scr?.getVideoTracks()[0];
  if (scr && scr.readyState === 'live' && !film) film = roll('v', new MediaStream([scr, ...mix!.stream.getAudioTracks()]));
  if (!scr && film) { halt(film); film = null; }
  sendLog();
}
/** «Записывать с этого места». */
export async function startRec(voices = false): Promise<boolean> {
  const l = lessonNow(); if (!l?.teach || !l.id || st.live || !st.can) return false;
  if (!audioType()) { set({ can: false }); return false; }
  if (!(await meRpc<boolean>('lm_less_rec', { p_lesson: l.id, p_on: true, p_voices: voices }).catch(() => false))) return false;
  if (lessonNow()?.id !== l.id) return false;
  if (st.id !== l.id) { logs = []; logN = -1; }
  try { ctx = new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); mix = ctx.createMediaStreamDestination(); } catch { set({ can: false }); return false; }
  set({ id: l.id, live: true, voices, bad: false });
  log = [[since(), ['s', lessonNow()!.stage]]]; logAt = 0;
  wire(); tape = roll('a', mix.stream); beat();
  tick = window.setInterval(beat, 1000);
  return true;
}
function stop(tellServer: boolean) {
  if (!st.live) return;
  clearInterval(tick); halt(tape); halt(film); tape = film = null; sendLog(true);
  const c = ctx; ctx = null; mix = null; wires.clear(); setTimeout(() => void c?.close().catch(() => {}), 1500);
  set({ live: false });
  if (tellServer) void meRpc('lm_less_rec', { p_lesson: st.id, p_on: false }).catch(() => {});
}
export const stopRec = () => stop(true);
onSteps.add(note); onLeave.add((ended) => stop(!ended)); onMic.add(wire);
if (typeof window !== 'undefined') window.addEventListener('beforeunload', (e) => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });

/** Everything is in the storage. */
export async function recSent(): Promise<void> { await nap(300); await Promise.all(logs); while (queue.length) await (send() ?? nap(200)); }
export async function showRec(id: string, tellAbsent: boolean): Promise<boolean> {
  await recSent();
  const ok = await meRpc<boolean>('lm_less_rec_show', { p_lesson: id }).catch(() => false);
  const me = cloudMe();
  if (ok && tellAbsent && me) void fetch('/api/push-tick?call=lesson', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: me.uid, token: me.token, lesson: id, dev: 'recording', op: 'rec' }) }).catch(() => {});
  return ok;
}
export const dropRec = async (id: string) => { const ok = await meRpc<boolean>('lm_less_rec_drop', { p_lesson: id }).catch(() => false); if (ok) await forget(id); return ok; };

// ---------- the list, opening, and the copy on this phone ----------
export interface LessonRow { id: string; title: string; day: string; sec: number; name: string; mine: boolean; was: boolean; n: number; rec: { till: string; shown: boolean; ms: number; size: number; seen: boolean; seen_n: number } | null }
export const lessonList = (code: string) => meRpc<LessonRow[] | null>('lm_less_list', { p_code: code }).catch(() => null);
interface SrvPart { seg: number; kind: 'a' | 'v'; mime: string; at: number; ms: number; path: string; size: number }
interface SrvRec { id: string; code: string; title: string; day: string; till: string; shown: boolean; mine: boolean; name: string; parts: SrvPart[]; log: [number, Op][][] }
export interface Seg { seg: number; kind: 'a' | 'v'; mime: string; at: number; ms: number; size: number; paths: string[] }
export interface Rec { id: string; code: string; title: string; day: string; till: string; shown: boolean; mine: boolean; name: string; segs: Seg[]; log: [number, Op][]; saved: boolean }
const nice = (r: SrvRec): Rec => {
  const m = new Map<number, Seg>();
  for (const p of r.parts) { const s = m.get(p.seg); if (s) { s.paths.push(p.path); s.ms += p.ms; s.size += p.size; } else m.set(p.seg, { seg: p.seg, kind: p.kind, mime: p.mime, at: p.at, ms: p.ms, size: p.size, paths: [p.path] }); }
  return { ...r, segs: [...m.values()].sort((a, b) => a.at - b.at), log: r.log.flat().sort((a, b) => a[0] - b[0]), saved: false };
};
const KEY = 'lm.lessons';
interface Kept { id: string; till: string; files: string[] }
const kept = (): Kept[] => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const keep = (l: Kept[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode */ } };
export const isKept = (id: string) => kept().some((k) => k.id === id);
export async function forget(id: string) { const k = kept().find((x) => x.id === id); keep(kept().filter((x) => x.id !== id)); for (const f of k?.files ?? []) await deleteFile(f).catch(() => {}); }
/** After its day a recording goes from the phone too. */
export const tidyKept = () => { for (const k of kept()) if (Date.parse(k.till) < Date.now()) void forget(k.id); };

export async function openRec(id: string): Promise<Rec | null> {
  tidyKept();
  if (isKept(id)) { const b = await getFile(`lesson:${id}`).catch(() => undefined); if (b) { void seenRec(id); return { ...(JSON.parse(await b.text()) as Rec), saved: true }; } }
  const r = await meRpc<SrvRec | null>('lm_less_rec_get', { p_lesson: id }).catch(() => null);
  return r ? nice(r) : null;
}
export const seenRec = (id: string) => meRpc('lm_less_rec_seen', { p_lesson: id }).catch(() => {});
const blobs = new Map<string, Promise<Blob>>();
/** One whole piece of sound or screen, from this phone or put together from its parts. */
export function segBlob(r: Rec, s: Seg, up?: (bytes: number) => void): Promise<Blob> {
  const k = `lesson:${r.id}:${s.seg}`;
  let p = blobs.get(k);
  if (!p) {
    p = (async () => {
      if (isKept(r.id)) { const b = await getFile(k).catch(() => undefined); if (b) return b; }
      const out: Blob[] = new Array(s.paths.length); let next = 0;
      const one = async () => { while (next < s.paths.length) { const i = next++; for (let t = 0; ; t++) { try { const u = await mediaUrl(s.paths[i]); const f = u ? await fetch(u) : null; if (!f?.ok) throw new Error('part'); out[i] = await f.blob(); up?.(out[i].size); break; } catch (e) { if (t > 3) throw e; await nap(1000 * 2 ** t); } } } };
      await Promise.all([one(), one(), one(), one()]);
      return new Blob(out, { type: s.mime });
    })();
    blobs.set(k, p); p.catch(() => blobs.delete(k));
  }
  return p;
}
/** «Скачать»: opens without the internet. */
export async function saveRec(r: Rec, up: (f: number) => void): Promise<boolean> {
  const all = r.segs.reduce((n, s) => n + s.size, 0) || 1; let n = 0;
  try {
    const files = [`lesson:${r.id}`];
    for (const s of r.segs) { const b = await segBlob(r, s, (x) => { n += x; up(Math.min(1, n / all)); }); const f = `lesson:${r.id}:${s.seg}`; await putFile(f, b); files.push(f); }
    await putFile(files[0], new Blob([JSON.stringify({ ...r, saved: true })], { type: 'application/json' }));
    keep([...kept().filter((k) => k.id !== r.id), { id: r.id, till: r.till, files }]);
    void (navigator.storage?.persist?.());
    return true;
  } catch { return false; }
}
/** The teacher's own copy for good: files of sound and screen. */
export async function fileRec(r: Rec, up: (f: number) => void): Promise<boolean> {
  const all = r.segs.reduce((n, s) => n + s.size, 0) || 1; let n = 0;
  try {
    for (const [i, s] of r.segs.entries()) {
      const b = await segBlob(r, s, (x) => { n += x; up(Math.min(1, n / all)); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(b);
      a.download = `${(r.title || 'lesson').replace(/[\\/:*?"<>|]+/g, ' ').trim()} ${r.day.slice(0, 10)}${r.segs.length > 1 ? ` ${i + 1}` : ''}.${s.kind === 'a' && s.mime.includes('mp4') ? 'm4a' : s.mime.split('/')[1]}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); await nap(600);
    }
    return true;
  } catch { return false; }
}

// ---------- the time of the recording ----------
/** Pieces of sound one after another: a pause in the recording takes no time in the player. */
export function timeline(r: Rec) {
  let t = 0;
  const a = r.segs.filter((s) => s.kind === 'a').map((s) => { const x = { ...s, t0: t }; t += s.ms; return x; });
  const real = (ms: number) => { const s = [...a].reverse().find((x) => x.t0 <= ms) ?? a[0]; return s ? s.at + ms - s.t0 : ms; };
  const play = (at: number) => { const s = [...a].reverse().find((x) => x.at <= at) ?? a[0]; return s ? s.t0 + Math.min(s.ms, Math.max(0, at - s.at)) : 0; };
  return { a, all: t, real, play, v: r.segs.filter((s) => s.kind === 'v') };
}
/** What was on the page at this moment of the lesson. */
export function stageAt(r: Rec, at: number): Stage { const l: Op[] = []; for (const [t, o] of r.log) { if (t > at) break; l.push(o); } return steps(EMPTY, l); }
