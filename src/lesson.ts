// Online lessons in circles «Учёба», up to 50 people (02.01.2027, supabase/lessons.sql, api/_lesson.js, components/Lesson.tsx).
// Not a room (room.ts): there every phone talks to every other one, which ends at 6. Here a phone has one connection, to
// Cloudflare, sends its voice there once and takes from there the teacher and whoever has the floor. Nobody hears a student the
// teacher has not given the floor to, and the student switches the microphone on himself. There are no cameras.
// The page of the Quran and the board go as data over a live channel (lessonStage.ts), signed by the teacher's phone: everybody in the
// lesson knows the channel, and only the teacher may turn the page.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AvatarPick } from './avatar';
import { circleHit } from './circleHits';
import { cloudMe, isCloud, meBeacon, meRpc, serverHas } from './cloud';
import { callLive, callsSupported, closeCall, hangUp, listen, micAsk, roomTalk, watchMic, SB_KEY, SB_WS } from './calls';
import { _t } from './i18n';
import { nickGate } from './nickPick';
import { roomSound, soundHush, wakeSounds } from './sounds';
import { cleanStage, EMPTY, steps, type Op, type Stage } from './lessonStage';
import './room'; // it fills roomTalk first, and the lesson adds itself to it

export const LESSON_MAX = 50;
export interface Face { name: string; color: string; avatar?: AvatarPick; photo?: string }
interface SrvSeat { u: string; f?: boolean; h?: number; m?: number; q?: boolean; s?: number; d?: boolean }
export interface LQuiz { n: number; q: string; o: string[]; ok?: number | null; open: boolean; mine?: number | null; all?: number[] | null; who?: Record<string, number> | null }
interface SrvLesson { id: string; code: string; title: string; teacher: string; rev: number; chan: string; key: JsonWebKey | null; sec: number; quiz: LQuiz | null; qs: number; chat: boolean; rec: 0 | 1 | 2; all: number; seats: SrvSeat[] }
export interface LessonLook { may: 'lead' | 'ok' | 'closed'; lesson?: { id: string; title: string; teacher: string; at: string; sec: number; name: string; n: number } | null }
/** f: has the floor · h: when the hand went up · mic: heard now · muted · scr: shows the screen · draw: may draw */
export interface LSeat { uid: string; me: boolean; teacher: boolean; face?: Face; floor: boolean; hand: number; mic: boolean; muted: boolean; scr: boolean; draw: boolean; talk: boolean }
export interface LQ { id: number; uid: string | null; anon: boolean; mine: boolean; body: string; too: number; too_me: boolean; done: boolean; name: string | null }
export type LSay = '' | 'scrno' | 'many' | 'floor' | 'nomic' | 'sent' | 'slow' | 'qno';
export interface Lesson {
  phase: 'join' | 'in' | 'lost' | 'end'; id: string; code: string; title: string; topic: string; since: number; sec: number;
  /** I teach */ teach: boolean; seats: LSeat[]; /** people in the circle */ all: number;
  /** I may speak · my microphone is on the air · without sound · no permission */ floor: boolean; onAir: boolean; muted: boolean; noMic: boolean; busy: boolean;
  hand: boolean; draw: boolean; scr: boolean; chat: boolean; /** 1: the teacher's voice is recorded, 2: also those who have the floor */ rec: 0 | 1 | 2; quiz: LQuiz | null; qn: number; qs: LQ[];
  stage: Stage; min: boolean; why: string; say: LSay; /** the phone wants a tap before it plays */ tap: boolean; quiet?: number;
}

// ---------- the state the screens read ----------
let le: Lesson | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const put = (p: Partial<Lesson>) => { if (le) { le = { ...le, ...p }; tell(); } };
export function useLesson(): Lesson | null { return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => le); }
export const lessonNow = () => le;
const inside = () => le !== null && le.phase !== 'end';

let readyP: Promise<boolean> | null = null;
/** lessons.sql is there. Until then nothing about lessons is shown. */
export function lessonsReady(): Promise<boolean> {
  if (!isCloud || !callsSupported()) return Promise.resolve(false);
  readyP ??= serverHas('lm_less_look', { p_uid: null, p_token: '', p_code: null }).then((ok) => { if (!ok) readyP = null; return ok; });
  return readyP;
}
/** Is there a lesson in this circle now, and may I teach. */
export function useLessonLook(code: string | undefined, on: boolean): LessonLook | null {
  const [l, setL] = useState<{ code: string; r: LessonLook } | null>(null);
  useEffect(() => {
    if (!code || !on) return;
    let alive = true, t = 0, busy = false;
    const go = async () => {
      clearTimeout(t); if (busy) return;
      busy = true;
      const r = document.visibilityState === 'visible' ? await meRpc<LessonLook | null>('lm_less_look', { p_code: code }).catch(() => null) : null;
      busy = false; if (!alive) return;
      if (r) setL({ code, r });
      if (r?.may !== 'closed') t = window.setTimeout(go, r?.lesson ? 8000 : 15000);
    };
    const now = () => { void lessonsReady().then((ok) => { if (ok && alive) void go(); }); };
    now();
    const evs = ['lm-bell', 'lm-lesson']; evs.forEach((e) => window.addEventListener(e, now)); document.addEventListener('visibilitychange', now);
    return () => { alive = false; clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, now)); document.removeEventListener('visibilitychange', now); };
  }, [code, on]);
  return l && l.code === code ? l.r : null;
}

// ---------- our server ----------
class Gone extends Error {}
async function ask<T>(op: string, more: Record<string, unknown> = {}): Promise<T> {
  const me = cloudMe(); if (!me || !le?.id) throw new Error('no');
  const r = await fetch('/api/push-tick?call=lesson', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: me.uid, token: me.token, lesson: le.id, dev, op, ...more }), signal: AbortSignal.timeout(15000) });
  if (r.status === 410) throw new Gone();
  if (r.status !== 200) throw new Error(`${op} ${r.status}`);
  return (await r.json()) as T;
}

// ---------- the one connection ----------
type Kind = 'mic' | 'scr';
interface Got { u: string; k: Kind; n: number; mid: string; st: MediaStream | null; rx: RTCRtpReceiver | null; el: HTMLAudioElement | null; loud: number }
let pc: RTCPeerConnection | null = null, pcP: Promise<void> | null = null;
const got = new Map<string, Got>();
const sent: Partial<Record<Kind, { tr: RTCRtpTransceiver; n: number }>> = {};
let dev = '', turn = 0, num = 0, tries = 0, againT = 0;
let mic: MediaStream | null = null, scrS: MediaStream | null = null;
/** Changes of the connection go one after another: two at once would spoil each other. */
let line: Promise<unknown> = Promise.resolve();
const inLine = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f); line = p.catch(() => {}); return p; };
/** Players made by the tap that brought the person in: an iPhone lets only those sound. */
let pool: HTMLAudioElement[] = [];
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

function connect(): Promise<void> {
  if (pc) return Promise.resolve();
  pcP ??= (async () => {
    const my = turn;
    const { ice } = await ask<{ ice: RTCIceServer[] }>('new');
    if (my !== turn) return;
    const c = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' });
    pc = c;
    c.ontrack = (e) => {
      const g = [...got.values()].find((x) => x.mid === e.transceiver.mid); if (!g) return;
      g.st = new MediaStream([e.track]); g.rx = e.receiver;
      if (g.k === 'mic') { g.el = pool.pop() ?? player(); g.el.srcObject = g.st; void g.el.play().then(() => { if (le?.tap) put({ tap: false }); }, () => put({ tap: true })); }
      draw();
    };
    c.onconnectionstatechange = () => {
      if (pc !== c) return;
      const st = c.connectionState;
      if (st === 'connected') { tries = 0; clearTimeout(againT); if (le?.phase === 'lost') put({ phase: 'in' }); }
      if (st === 'failed') rebuild(0);
      if (st === 'disconnected') { clearTimeout(againT); againT = window.setTimeout(() => { if (pc === c && c.connectionState !== 'connected') rebuild(0); }, 5000); }
    };
  })().finally(() => { pcP = null; });
  return pcP;
}
function player() { const a = document.createElement('audio'); a.autoplay = true; a.setAttribute('playsinline', ''); a.className = 'vcall-snd'; document.body.appendChild(a); return a; }
function hush(g: Got) { if (g.el) { g.el.srcObject = null; pool.push(g.el); g.el = null; } got.delete(g.u + g.k); }
function cut() {
  clearTimeout(againT);
  if (pc) { pc.ontrack = pc.onconnectionstatechange = null; pc.close(); pc = null; }
  [...got.values()].forEach(hush); delete sent.mic; delete sent.scr;
}
/** The road broke: a new connection, by itself, less and less often. */
function rebuild(wait = Math.min(15000, 1000 * 2 ** tries)) {
  if (!inside()) return;
  tries++; cut(); clearTimeout(againT); put({ phase: 'lost' }); circleHit('broke');
  againT = window.setTimeout(() => { void (async () => {
    if (!inside()) return;
    try { if (track() && (le!.teach || le!.floor)) await push('mic'); if (scrS) await push('scr'); await take(); if (pc || !wants().length) { if (le?.phase === 'lost') put({ phase: 'in' }); } } catch { rebuild(); }
  })(); }, wait);
}
const track = () => mic?.getAudioTracks()[0] ?? null;

/** Sends my voice or my screen. A track silent for 30 seconds is forgotten by Cloudflare, so every new start is a new track. */
function push(k: Kind): Promise<void> {
  const my = turn;
  return inLine(async () => {
    const t = k === 'mic' ? track() : scrS?.getVideoTracks()[0] ?? null;
    if (!t || my !== turn) return;
    await connect(); const c = pc; if (!c || my !== turn) return;
    const old = sent[k];
    const tr = c.addTransceiver(t, { direction: 'sendonly' });
    await c.setLocalDescription(await c.createOffer());
    const n = (num = Math.max(num + 1, Math.floor((Date.now() - 1798761600000) / 1000)));
    let r: { sdp: string };
    try { r = await ask('push', { sdp: c.localDescription!.sdp, mid: tr.mid, kind: k, n }); } catch (e) { await c.setLocalDescription({ type: 'rollback' }).catch(() => {}); throw e; }
    if (pc !== c) return;
    await c.setRemoteDescription({ type: 'answer', sdp: r.sdp });
    sent[k] = { tr, n }; tune(tr.sender, k);
    if (old) { void old.tr.sender.replaceTrack(null).catch(() => {}); }
    if (!(await meRpc<boolean>('lm_less_pub', { p_lesson: le!.id, p_dev: dev, p_mic: k === 'mic' ? n : null, p_scr: k === 'scr' ? n : null }))) throw new Error('pub');
    if (old?.tr.mid) await ask('close', { mids: [old.tr.mid] }).catch(() => {});
  });
}
function tune(s: RTCRtpSender, k: Kind) {
  const q = s.getParameters(); if (!q.encodings?.length) return;
  if (k === 'mic') q.encodings[0].maxBitrate = 40000; else { q.encodings[0].maxBitrate = 1500000; q.encodings[0].maxFramerate = 12; }
  void s.setParameters(q).catch(() => {});
}
function unpush(k: Kind) {
  const s = sent[k]; if (!s) return; delete sent[k];
  void s.tr.sender.replaceTrack(null).catch(() => {});
  void meRpc('lm_less_pub', { p_lesson: le!.id, p_dev: dev, p_mic: k === 'mic' ? 0 : null, p_scr: k === 'scr' ? 0 : null }).catch(() => {});
  if (s.tr.mid) void ask('close', { mids: [s.tr.mid] }).catch(() => {});
}

/** Whom I have to hear and see by the last word of the server. */
function wants(): { u: string; k: Kind; n: number }[] {
  const me = cloudMe()?.uid;
  return (srv?.seats ?? []).flatMap((s) => (s.u === me ? [] : [
    ...(s.m && (s.f || s.u === srv!.teacher) ? [{ u: s.u, k: 'mic' as const, n: s.m }] : []), ...(s.s && s.u === srv!.teacher ? [{ u: s.u, k: 'scr' as const, n: s.s }] : [])]));
}
let taking = false, takeMore = false, takeT = 0;
async function take(): Promise<void> {
  if (taking) { takeMore = true; return; }
  taking = true;
  const my = turn;
  try {
    do {
      takeMore = false;
      const w = wants();
      const dead = [...got.values()].filter((g) => !w.some((x) => x.u === g.u && x.k === g.k && x.n === g.n));
      if (dead.length) { const mids = dead.map((g) => g.mid); dead.forEach(hush); draw(); void ask('close', { mids }).catch(() => {}); }
      const need = w.filter((x) => !got.has(x.u + x.k));
      if (!need.length) break;
      const missed = await inLine(async () => {
        if (my !== turn) return false;
        await connect(); const c = pc; if (!c || my !== turn) return false;
        const r = await ask<{ tracks: { u: string; k: Kind; n: number; mid: string | null }[]; sdp: string | null }>('pull', { want: need });
        if (pc !== c) return true;
        for (const t of r.tracks) if (t.mid !== null) got.set(t.u + t.k, { u: t.u, k: t.k, n: t.n, mid: t.mid, st: null, rx: null, el: null, loud: 0 });
        if (r.sdp) {
          await c.setRemoteDescription({ type: 'offer', sdp: r.sdp });
          await c.setLocalDescription(await c.createAnswer());
          await ask('answer', { sdp: c.localDescription!.sdp });
        }
        return r.tracks.length < need.length || r.tracks.some((t) => t.mid === null);
      });
      if (missed) { clearTimeout(takeT); takeT = window.setTimeout(() => void take().catch(() => {}), 2000); }
    } while (takeMore && my === turn);
  } catch (e) { if (my === turn) { if (e instanceof Gone || pc) rebuild(); else { clearTimeout(takeT); takeT = window.setTimeout(() => void take(), Math.min(15000, 1500 * 2 ** tries++)); } } } finally { taking = false; }
}
export const screenOf = (): MediaStream | null => (scrS ?? [...got.values()].find((g) => g.k === 'scr')?.st ?? null);

// ---------- who is inside ----------
let srv: SrvLesson | null = null;
const faces = new Map<string, Face>();
let facesBusy = false, pollT = 0, loudT = 0, sayT = 0, seenAt = 0, enteredAt = 0, meLoud = 0, known: Set<string> | null = null;
let awake: { release: () => Promise<void> } | null = null;

function draw() {
  if (!le || !srv) return;
  const me = cloudMe()?.uid, now = Date.now();
  const seats = srv.seats.map((s): LSeat => {
    const own = s.u === me, g = got.get(s.u + 'mic');
    const on = own ? Boolean(sent.mic) : Boolean(s.m && (s.f || s.u === srv!.teacher)), muted = own ? le!.muted : Boolean(s.q);
    return { uid: s.u, me: own, teacher: s.u === srv!.teacher, face: faces.get(s.u), floor: Boolean(s.f), hand: s.h ?? 0, mic: on, muted, scr: Boolean(s.s), draw: Boolean(s.d), talk: on && !muted && now - (own ? meLoud : g?.loud ?? 0) < 900 };
  });
  const mine = srv.seats.find((s) => s.u === me);
  le = { ...le, seats, all: srv.all, topic: srv.title, chat: srv.chat, rec: srv.rec, quiz: srv.quiz, qn: srv.qs, floor: Boolean(mine?.f), hand: Boolean(mine?.h), draw: Boolean(mine?.d), onAir: Boolean(sent.mic) };
  tell();
}
async function learn() {
  const need = srv?.seats.filter((s) => !faces.has(s.u)).map((s) => s.u) ?? [];
  if (!need.length || facesBusy || !le?.id) return;
  facesBusy = true;
  const r = await meRpc<(Face & { uid: string })[] | null>('lm_less_faces', { p_lesson: le.id, p_uids: need }).catch(() => null);
  facesBusy = false;
  r?.forEach((f) => faces.set(f.uid, f));
  if (r?.length) { draw(); void learn(); }
}
function took(s: SrvLesson) {
  const was = srv; srv = s;
  const me = cloudMe()?.uid, mine = s.seats.find((x) => x.u === me);
  // the floor was taken back, or the class was silenced: the microphone is really off, not only unheard
  if (!le!.teach && !mine?.f && (sent.mic || mic)) { unpush('mic'); dropMic(); }
  if (!was?.seats.find((x) => x.u === me)?.f && mine?.f && !le!.teach) { put({ min: false }); roomSound('in'); try { navigator.vibrate?.(200); } catch { /* */ } }
  if (le!.teach) { const now = new Set(s.seats.filter((x) => x.h).map((x) => x.u)); if (known && [...now].some((u) => !known!.has(u))) roomSound('in'); known = now; }
  if (JSON.stringify(was?.key) !== JSON.stringify(s.key)) { verify = null; }
  if (was?.chan !== s.chan) live(s.chan);
  draw(); void learn(); void take();
  if (le!.teach && mine) { if (mine.m === undefined && sent.mic && Date.now() - enteredAt > 5000 && !pcP) { enteredAt = Date.now(); void push('mic').catch(() => rebuild()); } }
  if (was?.qs !== s.qs || was?.rev !== s.rev) void loadQs();
}
let polling = false, more = false;
function pollSoon(ms?: number) { clearTimeout(pollT); if (inside() && le?.id) pollT = window.setTimeout(poll, ms ?? (chanUp ? 6000 : 3000) + Math.random() * 1000); }
async function poll() {
  if (polling) { more = true; return; }
  if (!inside() || !le?.id) return;
  const my = turn;
  polling = true;
  type R = { out?: string; rev?: number; lesson?: SrvLesson | null; stage_n?: number; stage?: unknown };
  const r = await Promise.race([meRpc<R | null>('lm_less_poll', { p_lesson: le.id, p_dev: dev, p_rev: srv?.rev ?? 0, p_stage: stageN }).catch(() => undefined), new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 8000))]);
  polling = false;
  if (my !== turn || !inside()) { more = false; return; }
  if (r?.out) {
    if (r.out === 'gone' && Date.now() - enteredAt > 20000) { void go(null); return; } // the phone was asleep: in again, by itself
    quit(r.out === 'gone' ? 'fail' : r.out, false); return;
  }
  if (r) {
    seenAt = Date.now(); if (le.phase === 'lost' && (pc?.connectionState === 'connected' || !wants().length)) put({ phase: 'in' });
    if (r.lesson) took(r.lesson);
    if (r.stage && !le.teach && (r.stage_n ?? 0) > stageN) fromServer(r.stage, r.stage_n!);
  } else if (Date.now() - seenAt > 15000 && le.phase === 'in') put({ phase: 'lost' });
  const again = more; more = false; pollSoon(again ? 0 : undefined);
}
async function loudness() {
  const my = turn, now = Date.now();
  for (const g of got.values()) if ((g.rx?.getSynchronizationSources?.()[0]?.audioLevel ?? 0) > 0.02) g.loud = now;
  if (sent.mic && !le?.muted) try { (await sent.mic.tr.sender.getStats()).forEach((r) => { if (r.type === 'media-source' && (r.audioLevel ?? 0) > 0.02) meLoud = now; }); } catch { /* */ }
  if (my !== turn || !inside()) return;
  const me = cloudMe()?.uid;
  if (le!.seats.some((s) => s.mic && s.talk !== (!s.muted && Date.now() - (s.uid === me ? meLoud : got.get(s.uid + 'mic')?.loud ?? 0) < 900))) draw();
  loudT = window.setTimeout(loudness, 350);
}

// ---------- the live channel: pages and lines at once, and «look now» ----------
let ws: WebSocket | null = null, chanUp = false, beatT = 0, retryT = 0, retry = 0, ref = 1, topic = '';
let signKey: CryptoKey | null = null, pubKey: JsonWebKey | null = null, verify: Promise<CryptoKey | null> | null = null;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
function unlive() { clearTimeout(retryT); clearInterval(beatT); if (ws) { ws.onclose = null; ws.close(); ws = null; } chanUp = false; }
function live(chan: string) {
  unlive(); topic = `realtime:lml-${chan}`;
  let s: WebSocket;
  try { s = new WebSocket(`${SB_WS}?apikey=${SB_KEY}&vsn=1.0.0`); } catch { return; }
  ws = s;
  s.onopen = () => {
    out('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false } });
    beatT = window.setInterval(() => { if (s.readyState === 1) s.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(ref++) })); }, 25000);
  };
  s.onmessage = (e) => {
    let m: { topic?: string; event?: string; payload?: { status?: string; event?: string; payload?: { r?: number; u?: string | null; b?: string; k?: string } } };
    try { m = JSON.parse(String(e.data)); } catch { return; }
    if (m.topic !== topic) return;
    if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !chanUp) { chanUp = true; retry = 0; pollSoon(0); }
    const p = m.payload?.payload;
    if (m.event === 'broadcast' && m.payload?.event === 'less' && p && (p.r ?? 0) !== srv?.rev) { if (!p.u || p.u === cloudMe()?.uid) pollSoon(le?.teach || p.u ? 0 : Math.random() * 700); }
    if (m.event === 'broadcast' && m.payload?.event === 'st' && p?.b && p.k && !le?.teach) heard(p.b, p.k);
    if (m.event === 'phx_error' || m.event === 'phx_close') s.close();
  };
  s.onclose = () => { if (ws !== s) return; ws = null; chanUp = false; clearInterval(beatT); retryT = window.setTimeout(() => { if (inside()) live(chan); }, Math.min(20000, 1500 * 2 ** Math.min(retry++, 4))); };
}
const out = (event: string, payload: unknown) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(ref++), join_ref: '1' })); };

// ---------- the page and the board ----------
let stageN = 0, reading: Promise<unknown> = Promise.resolve(), gapT = 0;
const early = new Map<number, Op[]>();
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const un64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function heard(b: string, k: string) {
  reading = reading.then(async () => {
    verify ??= srv?.key ? crypto.subtle.importKey('jwk', srv.key, ALG, false, ['verify']).catch(() => null) : null;
    const key = await verify; if (!key || !(await crypto.subtle.verify(SIG, key, un64(k), new TextEncoder().encode(b)))) return;
    const [id, n, ops] = JSON.parse(b) as [string, number, Op[]];
    if (id !== le?.id || n <= stageN) return;
    early.set(n, ops); follow();
  }).catch(() => {});
}
function follow() {
  let s = le!.stage, ch = false;
  while (early.has(stageN + 1)) { s = steps(s, early.get(stageN + 1)!); early.delete(++stageN); ch = true; }
  if (ch) put({ stage: s });
  clearTimeout(gapT);
  if (early.size) gapT = window.setTimeout(() => pollSoon(0), 1500); // something was lost on the way: the server has the whole page
}
function fromServer(st: unknown, n: number) { stageN = n; [...early.keys()].forEach((k) => { if (k <= n) early.delete(k); }); put({ stage: cleanStage(st) }); follow(); }

let outOps: Op[] = [], outT = 0, saveT = 0, savedN = 0;
/** For the recording: everything that changes on the page, with the moment it happened. */
export const onSteps = new Set<(l: Op[]) => void>();
/** The teacher changes what everybody sees. Here at once; to the others in a third of a second, several changes together. */
export function act(...l: Op[]) {
  if (!le?.teach || !inside()) return;
  put({ stage: steps(le.stage, l) }); onSteps.forEach((f) => f(l));
  for (const o of l) {
    const last = outOps[outOps.length - 1];
    if (o[0] === 'i' && last?.[0] === 'i' && last[1] === o[1]) last[4] = [...last[4], ...o[4]]; else outOps.push(o[0] === 'i' ? [...o] as Op : o);
  }
  outT ||= window.setTimeout(flush, 350);
}
function flush() {
  outT = 0; if (!outOps.length || !le || !signKey) return;
  const ops = outOps; outOps = [];
  const b = JSON.stringify([le.id, ++stageN, ops]), key = signKey;
  reading = reading.then(async () => { const k = b64(await crypto.subtle.sign(SIG, key, new TextEncoder().encode(b))); out('broadcast', { type: 'broadcast', event: 'st', payload: { b, k } }); }).catch(() => {});
  saveT ||= window.setTimeout(save, 2000);
}
function save() {
  saveT = 0; if (!le?.teach || !le.id || savedN === stageN) return;
  const n = stageN, one = () => meRpc<boolean>('lm_less_stage', { p_lesson: le!.id, p_n: n, p_stage: le!.stage });
  savedN = n; void one().catch(() => { savedN = 0; saveT ||= window.setTimeout(save, 3000); });
}
/** A student who was let to draw: one finished line goes to the teacher's phone, which puts it on the board for all. */
export const drawFor = (c: string, w: number, p: number[]) => meRpc<boolean>('lm_less_ink', { p_lesson: le?.id, p_dev: dev, p_ink: [c, w, p] }).catch(() => false);

// ---------- in and out ----------
const wake = () => {
  const w = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
  w?.request('screen').then((l) => { if (inside()) awake = l; else void l.release().catch(() => {}); }, () => {});
};
const note = (say: LSay) => { clearTimeout(sayT); put({ say }); if (say) sayT = window.setTimeout(() => put({ say: '' }), 6000); };
function dropMic() { mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); mic = null; put({ muted: false, onAir: false }); }
function dropScr() { scrS?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); scrS = null; put({ scr: false }); }
function off() {
  turn++;
  [pollT, loudT, sayT, gapT, outT, saveT, takeT].forEach((t) => clearTimeout(t)); pollT = loudT = sayT = gapT = outT = saveT = takeT = 0;
  cut(); unlive();
  mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); mic = null;
  scrS?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); scrS = null;
  pool.forEach((a) => { a.pause(); a.removeAttribute('src'); a.remove(); }); pool = [];
  void awake?.release().catch(() => {}); awake = null; soundHush('room', false);
  srv = null; faces.clear(); known = null; dev = ''; tries = 0; stageN = savedN = 0; early.clear(); outOps = []; signKey = null; pubKey = null; verify = null; line = reading = Promise.resolve(); more = takeMore = false;
}
/** Told before the lesson goes away, while it still knows everything: the recording finishes its last part. */
export const onLeave = new Set<(ended: boolean) => void>();
function quit(why: string, say = true) {
  if (!le) return;
  const id = le.id, d = dev, teach = le.teach, sec = le.since ? Math.round((Date.now() - le.since) / 1000) : 0;
  if (teach && saveT) save();
  onLeave.forEach((f) => f(why === 'over' || why === 'ended'));
  off();
  if (say && id) void meRpc('lm_less_leave', { p_lesson: id, p_dev: d }).catch(() => {}).then(() => window.dispatchEvent(new Event('lm-lesson'))); else window.dispatchEvent(new Event('lm-lesson'));
  if (!why) { le = null; tell(); return; }
  le = { ...le, phase: 'end', why, sec, min: false, scr: false, onAir: false, say: '', tap: false }; tell();
}
export interface NewLesson { topic: string; push: boolean; chat: boolean }
/** Comes in, from a tap. `fresh`: starts the lesson. A student is not asked for the microphone until he has the floor. */
/** What to do once the lesson has begun («Начать с записью»). */
let onIn: (() => void) | null = null;
export async function enterLesson(code: string, title: string, fresh?: NewLesson, teach = Boolean(fresh), then?: () => void) {
  if (inside() && le!.code === code) { put({ min: false }); return; }
  if (!nickGate('room', title, () => void enterLesson(code, title, fresh, teach, then))) return;
  if (callLive()) { if (!confirm(_t("Идёт звонок. Завершить его и войти в урок?"))) return; hangUp(); closeCall(); }
  roomTalk.leave();
  off();
  le = { phase: 'join', id: '', code, title, topic: fresh?.topic ?? '', since: 0, sec: 0, teach, seats: [], all: 0, floor: false, onAir: false, muted: false, noMic: false, busy: false, hand: false, draw: false, scr: false, chat: true, rec: 0,
    quiz: null, qn: 0, qs: [], stage: EMPTY, min: false, why: '', say: '', tap: false };
  tell();
  for (let i = 0; i < 6; i++) { const a = player(); a.src = HUSH; void a.play().catch(() => {}); pool.push(a); }
  wake(); wakeSounds(); soundHush('room', true); listen();
  onIn = then ?? null;
  const my = turn;
  if (teach) {
    const st = await micAsk().catch(() => null);
    if (my !== turn) { st?.getTracks().forEach((t) => t.stop()); return; }
    mic = st; if (st) mind(st); put({ noMic: !st });
  }
  await go(fresh ? { title: fresh.topic, push: fresh.push, chat: fresh.chat } : null);
}
async function go(fresh: Record<string, unknown> | null) {
  cut(); unlive(); srv = null;
  dev = 'L' + Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('');
  const my = turn, d = dev, code = le!.code; enteredAt = Date.now();
  if (le!.teach && !signKey) {
    const k = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify']);
    signKey = k.privateKey; const j = await crypto.subtle.exportKey('jwk', k.publicKey); pubKey = { kty: j.kty, crv: j.crv, x: j.x, y: j.y };
  }
  type R = { error?: string; started?: boolean; lesson?: SrvLesson; stage?: unknown; stage_n?: number };
  const one = () => meRpc<R>('lm_less_enter', { p_code: code, p_dev: d, p_new: le?.teach ? { ...(fresh ?? {}), key: pubKey } : null });
  const r = await one().catch(() => new Promise((ok) => setTimeout(ok, 1200)).then(one)).catch((): R => ({ error: 'offline' }));
  if (my !== turn || !le) return;
  if (r.error || !r.lesson) { quit(r.error === 'over' ? 'late' : r.error || 'offline', false); return; }
  const me = cloudMe()?.uid, teach = r.lesson.teacher === me;
  seenAt = Date.now(); circleHit('call');
  const again = le.id === r.lesson.id && teach; // my own board is fresher than the server's
  if (!again) { stageN = Number(r.stage_n) || 0; } else stageN = Math.max(stageN, Number(r.stage_n) || 0);
  put({ id: r.lesson.id, phase: 'in', teach, since: Date.now() - r.lesson.sec * 1000, stage: again ? le.stage : cleanStage(r.stage) });
  if (!teach && mic) dropMic();
  if (r.started) void ask('start').catch(() => {});
  window.dispatchEvent(new Event('lm-lesson'));
  took(r.lesson);
  clearTimeout(loudT); void loudness(); pollSoon();
  if (teach && track()) void push('mic').catch(() => rebuild());
  if (teach && scrS) void push('scr').catch(() => {});
  const f = onIn; onIn = null; f?.();
}
export const leaveLesson = () => quit('');
export const closeLesson = () => { if (inside()) quit(''); else { off(); le = null; tell(); } };
export const foldLesson = (min: boolean) => put({ min });
/** «Закончить», the teacher: for everybody. */
export async function endLesson() {
  if (!le?.teach || !inside()) return;
  if (saveT) { clearTimeout(saveT); save(); }
  const id = le.id;
  const ok = await meRpc<boolean>('lm_less_end', { p_lesson: id }).catch(() => false);
  if (le?.id === id) quit('ended', !ok);
}

// ---------- what the buttons do ----------
/** The teacher's microphone; a student's «Включить микрофон» after he was given the floor, then sound on and off. */
export async function micLesson() {
  if (!le || !inside() || le.busy || !(le.teach || le.floor)) return;
  if (track() && sent.mic) {
    const muted = !le.muted; track()!.enabled = !muted; put({ muted }); draw();
    void meRpc('lm_less_mute', { p_lesson: le.id, p_dev: dev, p_muted: muted }).catch(() => {});
    return;
  }
  const my = turn; put({ busy: true });
  try {
    if (!track()) {
      const st = await micAsk().catch(() => null);
      if (my !== turn || !(le!.teach || le!.floor)) { st?.getTracks().forEach((t) => t.stop()); return; }
      if (!st) { put({ noMic: true }); return; }
      mic = st; mind(st);
    }
    put({ noMic: false, muted: false });
    await push('mic'); draw();
  } catch { if (my === turn) rebuild(); } finally { if (my === turn) put({ busy: false }); }
}
/** «Пропустить» and «Закончить говорить»: gives the floor back. */
export function passLesson() { if (!le) return; unpush('mic'); dropMic(); void meRpc('lm_less_mute', { p_lesson: le.id, p_dev: dev, p_muted: false, p_floor: false }).catch(() => {}).then(() => pollSoon(0)); }
export async function handLesson() {
  if (!le || !inside()) return;
  const on = !le.hand; put({ hand: on });
  if (!(await meRpc<boolean>('lm_less_hand', { p_lesson: le.id, p_dev: dev, p_on: on }).catch(() => false)) && le) put({ hand: !on });
}
/** «Дать слово» / back; nobody named: «Выключить всех». */
export async function floorLesson(to: string | null, on: boolean) {
  const r = await meRpc<string>('lm_less_floor', { p_lesson: le?.id, p_to: to, p_on: on }).catch(() => '');
  if (r === 'many') note('many'); pollSoon(0);
}
export const penLesson = (to: string, on: boolean) => meRpc<boolean>('lm_less_draw', { p_lesson: le?.id, p_to: to, p_on: on }).catch(() => false).then(() => { if (on) act(['v', 'board']); pollSoon(0); });
/** «Экран», straight from a tap: the browser asks what to show. */
export async function scrLesson() {
  if (!le?.teach || !inside()) return;
  if (scrS) { unpush('scr'); dropScr(); return; }
  const my = turn;
  let st: MediaStream | null = null, err: Error | null = null;
  try { st = await navigator.mediaDevices.getDisplayMedia({ video: { width: { max: 1920 }, height: { max: 1200 }, frameRate: { ideal: 12, max: 15 } }, audio: false }); } catch (e) { err = e as Error; }
  if (my !== turn) { st?.getTracks().forEach((t) => t.stop()); return; }
  if (!st) { if (err?.name !== 'NotAllowedError' || /system/i.test(err.message)) note('scrno'); return; }
  scrS = st; const t = st.getVideoTracks()[0]; t.contentHint = 'detail'; t.onended = () => { if (scrS === st) { unpush('scr'); dropScr(); } };
  put({ scr: true });
  await push('scr').catch(() => { if (my === turn) { dropScr(); note('scrno'); } });
}
/** For the recording: my voice, my screen and the voices of those who speak now. */
export const streams = () => ({ mic, scr: scrS, they: [...got.values()].filter((g) => g.k === 'mic' && g.st).map((g) => g.st!) });
export async function loadQs() { const id = le?.id; if (!id) return; const r = await meRpc<LQ[] | null>('lm_less_qs', { p_lesson: id }).catch(() => null); if (r && le?.id === id) put({ qs: r }); }
export async function askLesson(body: string, anon: boolean): Promise<boolean> {
  const r = await meRpc<string>('lm_less_ask', { p_lesson: le?.id, p_dev: dev, p_body: body, p_anon: anon }).catch(() => 'no');
  note(r === 'ok' ? 'sent' : r === 'slow' ? 'slow' : 'qno'); void loadQs(); return r === 'ok';
}
export const qLesson = (id: number, what: 'too' | 'done') => { put({ qs: (le?.qs ?? []).map((q) => (q.id !== id ? q : what === 'done' ? { ...q, done: true } : { ...q, too_me: !q.too_me, too: q.too + (q.too_me ? -1 : 1) })) }); return meRpc<boolean>('lm_less_q', { p_lesson: le?.id, p_id: id, p_act: what }).catch(() => false).then(() => loadQs()); };
export const quizLesson = (p: { q: string; o: string[]; ok: number | null } | { open: false } | null) => meRpc<boolean>('lm_less_quiz', { p_lesson: le?.id, p }).catch(() => false).then((ok) => { pollSoon(0); return ok; });
export const voteLesson = (a: number) => { const z = le?.quiz; if (!z) return; put({ quiz: { ...z, mine: a } }); void meRpc<boolean>('lm_less_vote', { p_lesson: le!.id, p_dev: dev, p_n: z.n, p_a: a }).catch(() => false).then(() => pollSoon(0)); };
export const soundLesson = () => { void Promise.all([...got.values()].map((g) => g.el?.play())).then(() => put({ tap: false }), () => {}); };

let quietT = 0;
function mind(st: MediaStream) {
  watchMic(st, () => mic === st, (sec) => { put({ quiet: sec }); clearTimeout(quietT); quietT = window.setTimeout(() => put({ quiet: 0 }), 9000); });
  st.getAudioTracks().forEach((t) => { t.onended = () => { if (document.visibilityState === 'visible') void remic(); }; });
}
export const onMic = new Set<() => void>();
async function remic() {
  if (!inside() || track()?.readyState !== 'ended') return;
  const my = turn, st = await micAsk().catch(() => null); if (!st) return;
  if (my !== turn) { st.getTracks().forEach((t) => t.stop()); return; }
  mic = st; mind(st); track()!.enabled = !le?.muted;
  await sent.mic?.tr.sender.replaceTrack(track()).catch(() => {}); onMic.forEach((f) => f());
}

// a lesson is a talk too: a private call is «занято», a new release waits, leaving the page asks first
const was = { ...roomTalk };
roomTalk.live = () => was.live() || inside();
roomTalk.leave = () => { was.leave(); closeLesson(); };
if (typeof window !== 'undefined') {
  window.addEventListener('lm-less-ink', (e) => {
    const p = (e as CustomEvent<{ l: string; u: string; i: [string, number, number[]] }>).detail;
    if (!le?.teach || p?.l !== le.id || !le.seats.some((s) => s.uid === p.u && s.draw) || !Array.isArray(p.i?.[2])) return;
    act(['i', 's' + Date.now().toString(36), p.i[0] === 'r' || p.i[0] === 'g' ? p.i[0] : 'k', Math.min(40, Math.max(2, Number(p.i[1]) || 6)), p.i[2].filter((x) => Number.isFinite(x)).slice(0, 4000)]);
  });
  window.addEventListener('pagehide', () => { if (inside() && le?.id) meBeacon('lm_less_leave', { p_lesson: le.id, p_dev: dev }); });
  window.addEventListener('pointerdown', () => { if (inside() && le?.tap) soundLesson(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && inside()) { wake(); void remic(); got.forEach((g) => { if (g.el?.paused) void g.el.play().catch(() => {}); }); pollSoon(0); } });
}
