// Voice conversations in closed circles, up to 6 people (24.12.2026, supabase/circle-calls.sql, api/_call.js,
// components/Room.tsx). A room, not a call: whoever wants comes in. Every phone talks to every other one directly
// (WebRTC, one connection per person); the server only keeps who is inside and passes the connection details.
import { useEffect, useSyncExternalStore, useState } from 'react';
import { cloudMe, isCloud, meBeacon, meRpc, serverHas } from './cloud';
import type { AvatarPick } from './avatar';
import { bellWorks, callLive, callServer, callsSupported, closeCall, getIce, hangUp, listen, micAsk, roomTalk } from './calls';
import { _t } from './i18n';
import { nickGate } from './nickPick';

export const ROOM_MAX = 6;
export type RoomWho = 'all' | 'owner' | 'none';
interface SrvSeat { uid: string; dev: string; ord: number; muted: boolean; name: string; color: string; avatar?: AvatarPick; photo?: string }
export interface SrvRoom { id: string; code: string; starter: string; over: boolean; at: string; sec: number; seats: SrvSeat[] }
export interface RoomLook { may: 'ok' | 'owner' | 'none' | 'open' | 'closed'; who?: RoomWho; boss?: boolean; room?: SrvRoom | null }
/** me: this phone · join: connecting · on: heard · lost: reconnecting */
export interface Seat extends SrvSeat { me: boolean; st: 'on' | 'join' | 'lost'; talk: boolean }
/** look: who is inside, before coming in · join: coming in · in · lost: nobody can be reached · end: the last screen */
export interface Room {
  phase: 'look' | 'join' | 'in' | 'lost' | 'end'; id: string; code: string; title: string;
  /** when the conversation began, by this phone's clock */ since: number;
  seats: Seat[]; muted: boolean; /** no microphone: only listens */ noMic: boolean; min: boolean; why: string;
}
interface Sig { o?: string; a?: string; c?: RTCIceCandidateInit[]; r?: 1 }

const JOIN_MS = 25000, LOST_MS = 20000, LOUD = 0.02;

// ---------- the state the screens read ----------
let room: Room | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const put = (p: Partial<Room>) => { if (room) { room = { ...room, ...p }; tell(); } };
export function useRoom(): Room | null { return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => room); }
const inside = () => room !== null && (room.phase === 'join' || room.phase === 'in' || room.phase === 'lost');

let readyP: Promise<boolean> | null = null;
/** The database part (circle-calls.sql) is there. Until then nothing about conversations is shown. */
export function roomsReady(): Promise<boolean> {
  if (!isCloud || !callsSupported()) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.roomsOn') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_room_look', { p_uid: null, p_token: '', p_code: null }).then((ok) => { if (ok) try { sessionStorage.setItem('lm.roomsOn', '1'); } catch { /* */ } return ok; });
  return readyP;
}
const ask = (code: string) => meRpc<RoomLook | null>('lm_room_look', { p_code: code }).catch(() => null);
export const roomSet = (code: string, who: RoomWho) => meRpc<boolean>('lm_room_set', { p_code: code, p_who: who }).then((ok) => { window.dispatchEvent(new Event('lm-room')); return ok; }).catch(() => false);

/** What is going on in this circle, while its screen is open. */
export function useRoomLook(code: string | undefined): RoomLook | null {
  const [l, setL] = useState<{ code: string; r: RoomLook } | null>(null);
  useEffect(() => {
    if (!code) return;
    let alive = true, t = 0, busy = false;
    const go = async () => {
      clearTimeout(t);
      if (busy) return;
      busy = true;
      const r = document.visibilityState === 'visible' ? await ask(code) : null;
      busy = false;
      if (!alive) return;
      if (r) setL({ code, r });
      if (r?.may !== 'closed') t = window.setTimeout(go, r?.room ? 5000 : 8000);
    };
    void roomsReady().then((ok) => { if (ok && alive) void go(); });
    const now = () => { void roomsReady().then((ok) => { if (ok && alive) void go(); }); };
    const evs = ['lm-bell', 'lm-room'];
    evs.forEach((e) => window.addEventListener(e, now)); document.addEventListener('visibilitychange', now);
    return () => { alive = false; clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, now)); document.removeEventListener('visibilitychange', now); };
  }, [code]);
  return l && l.code === code ? l.r : null;
}

// ---------- the connections ----------
interface Peer {
  uid: string; dev: string; /** I introduce myself: I came later */ mine: boolean;
  pc: RTCPeerConnection; snd: HTMLAudioElement; early: RTCIceCandidateInit[]; outbox: RTCIceCandidateInit[];
  flushT: number; againT: number; read: Promise<unknown>; st: Seat['st']; since: number; loud: number;
}
const peers = new Map<string, Peer>();
const later = new Map<string, Sig[]>(); // details of somebody not on my list yet
let dev = '', after = 0, turn = 0, stream: MediaStream | null = null;
let ice: { at: number; p: Promise<RTCIceServer[]> } | null = null;
let sending: Promise<unknown> = Promise.resolve();
let pollT = 0, joinT = 0, lostT = 0, lookT = 0, loudT = 0, meLoud = 0, seenAt = 0, enteredAt = 0;
let awake: { release: () => Promise<void> } | null = null;

const servers = () => {
  // the relay's passes live for 4 hours
  if (!ice || Date.now() - ice.at > 3 * 3600000) ice = { at: Date.now(), p: getIce(room!.id, 'room') };
  return ice.p;
};
const wake = () => {
  const w = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
  w?.request('screen').then((l) => { if (inside()) awake = l; else void l.release().catch(() => {}); }, () => {});
};
const track = () => stream?.getAudioTracks()[0] ?? null;

function send(p: Peer, d: Sig) {
  const id = room?.id, my = turn, me = dev; if (!id) return;
  const once = () => (my === turn ? meRpc<boolean>('lm_room_signal', { p_room: id, p_dev: me, p_to: p.uid, p_to_dev: p.dev, p_data: d }) : Promise.resolve(false));
  sending = sending.then(() => once().catch(() => new Promise((r) => setTimeout(r, 1200)).then(once))).catch(() => {});
}
function drop(p: Peer) {
  clearTimeout(p.flushT); clearTimeout(p.againT);
  p.pc.onicecandidate = p.pc.onconnectionstatechange = p.pc.ontrack = null; p.pc.close();
  p.snd.srcObject = null; p.snd.remove();
  if (peers.get(p.uid) === p) peers.delete(p.uid);
}

async function meet(s: SrvSeat, mine: boolean) {
  const my = turn, me = dev;
  const list = await servers();
  if (my !== turn || me !== dev || peers.has(s.uid) || !room?.seats.some((x) => x.uid === s.uid && x.dev === s.dev)) return;
  const pc = new RTCPeerConnection({ iceServers: list, bundlePolicy: 'max-bundle' });
  const snd = document.createElement('audio');
  snd.autoplay = true; snd.setAttribute('playsinline', ''); snd.className = 'vcall-snd'; document.body.appendChild(snd);
  const p: Peer = { uid: s.uid, dev: s.dev, mine, pc, snd, early: [], outbox: [], flushT: 0, againT: 0, read: Promise.resolve(), st: 'join', since: Date.now(), loud: 0 };
  peers.set(s.uid, p);
  pc.ontrack = (e) => { snd.srcObject = new MediaStream([e.track]); void snd.play().catch(() => {}); };
  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    p.outbox.push(e.candidate.toJSON());
    if (!p.flushT) p.flushT = window.setTimeout(() => { p.flushT = 0; const c = p.outbox; p.outbox = []; if (c.length && peers.get(p.uid) === p) send(p, { c }); }, 120);
  };
  pc.onconnectionstatechange = () => {
    if (peers.get(p.uid) !== p) return;
    const st = pc.connectionState;
    if (st === 'connected') { clearTimeout(p.againT); p.againT = 0; p.st = 'on'; draw(); } else if (st === 'failed' || st === 'disconnected') {
      if (p.st === 'on') p.st = 'lost';
      draw();
      if (!p.againT || st === 'failed') { clearTimeout(p.againT); const step = () => { restart(p); p.againT = window.setTimeout(step, 6000); }; p.againT = window.setTimeout(step, st === 'failed' ? 0 : 1500); }
    }
  };
  if (mine) {
    // always both ways, also without a microphone: it can be switched on later without asking the other phone again
    const tr = pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (track()) await tr.sender.replaceTrack(track()).catch(() => {});
    await offer(p, false).catch(() => {});
  }
  const l = later.get(s.uid + s.dev); later.delete(s.uid + s.dev);
  l?.forEach((d) => read(p, d));
}
async function offer(p: Peer, again: boolean) {
  const pc = p.pc;
  if (again && pc.signalingState === 'have-local-offer') await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
  await pc.setLocalDescription(await pc.createOffer({ iceRestart: again }));
  if (peers.get(p.uid) === p) send(p, { o: pc.localDescription!.sdp });
}
/** New ways to that phone. Only the one who introduced himself offers, so two offers never meet. */
function restart(p: Peer) { if (peers.get(p.uid) !== p) return; if (p.mine) void offer(p, true).catch(() => {}); else send(p, { r: 1 }); }
function read(p: Peer, d: Sig) { p.read = p.read.then(() => (peers.get(p.uid) === p ? take(p, d) : undefined)).catch(() => {}); }
async function take(p: Peer, d: Sig) {
  const pc = p.pc;
  const flush = async () => { const l = p.early; p.early = []; for (const c of l) await pc.addIceCandidate(c).catch(() => {}); };
  if (d.o) {
    await pc.setRemoteDescription({ type: 'offer', sdp: d.o });
    const tr = pc.getTransceivers()[0];
    if (tr) { tr.direction = 'sendrecv'; if (track() && tr.sender.track !== track()) await tr.sender.replaceTrack(track()).catch(() => {}); }
    await flush();
    await pc.setLocalDescription(await pc.createAnswer());
    send(p, { a: pc.localDescription!.sdp });
  } else if (d.a) { if (pc.signalingState === 'have-local-offer') { await pc.setRemoteDescription({ type: 'answer', sdp: d.a }); await flush(); } } else if (d.r) restart(p);
  for (const c of d.c ?? []) { if (pc.remoteDescription) await pc.addIceCandidate(c).catch(() => {}); else p.early.push(c); }
}

// ---------- who is inside ----------
function draw(list?: SrvSeat[]) {
  if (!room) return;
  const me = cloudMe()?.uid, now = Date.now();
  const seats = (list ?? room.seats).map((s): Seat => {
    const p = peers.get(s.uid), own = s.uid === me;
    return { uid: s.uid, dev: s.dev, ord: s.ord, muted: own && inside() ? room!.muted : s.muted, name: s.name, color: s.color, avatar: s.avatar, photo: s.photo,
      me: own, st: own || !inside() ? 'on' : p?.st ?? 'join', talk: inside() && (own ? !room!.muted && now - meLoud < 900 : Boolean(p && p.st === 'on' && !s.muted && now - p.loud < 900)) };
  });
  room = { ...room, seats };
  if (inside()) {
    const others = seats.filter((s) => !s.me);
    if (room.phase === 'join' && room.id && (!others.length || others.some((s) => s.st === 'on'))) { clearTimeout(joinT); joinT = 0; room.phase = 'in'; }
  }
  tell();
}
/** The server does not answer, so the trouble is here and not with somebody else: 20 seconds to come back, then «Войти снова». */
function lose() {
  if (!room || lostT) return;
  put({ phase: 'lost' });
  lostT = window.setTimeout(() => quit('fail'), LOST_MS);
}
function seat(r: SrvRoom) {
  const me = cloudMe()?.uid, mine = r.seats.find((s) => s.uid === me);
  // whoever left or came in anew: the old connection goes
  for (const p of [...peers.values()]) if (!r.seats.some((s) => s.uid === p.uid && s.dev === p.dev)) drop(p);
  draw(r.seats);
  if (mine) for (const s of r.seats) if (s.uid !== me && !peers.has(s.uid)) void meet(s, mine.ord > s.ord);
}

let polling = false, more = false;
function pollSoon(ms?: number) {
  clearTimeout(pollT);
  if (!inside() || !room?.id) return;
  const calm = room.seats.every((s) => s.st === 'on');
  pollT = window.setTimeout(poll, ms ?? (calm ? (bellWorks() ? 5000 : 2500) : 1000));
}
async function poll() {
  if (polling) { more = true; return; }
  if (!inside() || !room?.id) return;
  const my = turn, id = room.id, want = after;
  polling = true;
  const ask1 = meRpc<{ out?: string; room?: SrvRoom; sigs?: { id: number; u: string; v: string; d: Sig }[] } | null>('lm_room_poll', { p_room: id, p_dev: dev, p_after: want, p_muted: room.muted }).catch(() => undefined);
  const r = await Promise.race([ask1, new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 8000))]);
  polling = false;
  if (my !== turn || !inside()) { more = false; pollSoon(0); return; }
  if (r?.out) {
    // the phone was asleep and lost its place: come in again by itself, but not in a loop
    if (r.out === 'gone' && Date.now() - enteredAt > 20000) { void go(false, false); return; }
    quit(r.out === 'gone' ? 'fail' : r.out, false); return;
  }
  if (r?.room) {
    seenAt = Date.now();
    if (room?.phase === 'lost') { clearTimeout(lostT); lostT = 0; put({ phase: 'in' }); }
    seat(r.room);
    for (const s of r.sigs ?? []) if (s.id > after) {
      after = s.id;
      const p = peers.get(s.u);
      if (p && p.dev === s.v) read(p, s.d); else { const k = s.u + s.v; later.set(k, [...(later.get(k) ?? []), s.d]); }
    }
  }
  const again = more; more = false;
  pollSoon(again ? 0 : undefined);
}

/** The gold ring: whose voice is heard right now. */
async function loudness() {
  const my = turn;
  for (const p of peers.values()) {
    const src = p.pc.getReceivers()[0]?.getSynchronizationSources?.()[0];
    if ((src?.audioLevel ?? 0) > LOUD) p.loud = Date.now();
  }
  const any = [...peers.values()].find((p) => p.st === 'on');
  if (any && track() && !room?.muted) {
    try { (await any.pc.getStats()).forEach((r) => { if (r.type === 'media-source' && (r.audioLevel ?? 0) > LOUD) meLoud = Date.now(); }); } catch { /* */ }
  }
  if (my !== turn || !inside()) return;
  const now = Date.now();
  if (now - seenAt > 12000 && room!.phase === 'in' && !room!.seats.some((s) => !s.me && s.st === 'on')) lose();
  if (room!.seats.some((s) => s.talk !== (s.me ? !room!.muted && now - meLoud < 900 : Boolean(peers.get(s.uid)?.st === 'on' && !s.muted && now - (peers.get(s.uid)?.loud ?? 0) < 900)))) draw();
  loudT = window.setTimeout(loudness, 300);
}

/** Puts the microphone, the connections and the timers away. */
function off() {
  turn++;
  [pollT, joinT, lostT, lookT, loudT].forEach((t) => clearTimeout(t)); pollT = joinT = lostT = lookT = loudT = 0;
  [...peers.values()].forEach(drop); later.clear();
  stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream = null;
  void awake?.release().catch(() => {}); awake = null;
  dev = ''; after = 0; ice = null; more = false; meLoud = 0;
  sending = Promise.resolve();
}
function bye(id: string, d: string) {
  if (!id || !d) return;
  const one = () => meRpc('lm_room_leave', { p_room: id, p_dev: d });
  void one().catch(() => new Promise((r) => setTimeout(r, 1500)).then(one)).catch(() => {}).then(() => window.dispatchEvent(new Event('lm-room')));
}
/** It is over here. `why` empty: nothing to explain, the screen just goes. */
function quit(why: string, say = true) {
  if (!room) return;
  const id = room.id, d = dev;
  off();
  if (say) bye(id, d); else window.dispatchEvent(new Event('lm-room'));
  if (!why || why === 'over') { room = null; tell(); return; }
  room = { ...room, phase: 'end', why, min: false };
  draw();
  if (why === 'full') watch();
}
/** The room is full, or we only look at it: keep the faces fresh and notice a free seat. */
function watch() {
  clearTimeout(lookT);
  const r0 = room; if (!r0 || inside()) return;
  const my = turn;
  lookT = window.setTimeout(async () => {
    const r = await ask(r0.code);
    if (my !== turn || !room || inside()) return;
    if (r && !r.room) { room = null; tell(); return; }
    if (r?.room) { if (room.why === 'full' && r.room.seats.length < ROOM_MAX) put({ why: 'free' }); draw(r.room.seats); }
    watch();
  }, r0.seats.length ? 4000 : 0);
}

// ---------- what the buttons do ----------
const blank = (code: string, title: string): Room => ({ phase: 'join', id: '', code, title, since: 0, seats: [], muted: false, noMic: false, min: false, why: '' });

/** Before coming in: who is there. */
export function lookRoom(title: string, r: SrvRoom) {
  if (inside()) { put({ min: false }); return; }
  off();
  room = { ...blank(r.code, title), phase: 'look', id: r.id, since: Date.now() - r.sec * 1000 };
  draw(r.seats); watch();
}
/** Comes in, from a tap; `fresh`: starts the conversation if there is none, `call`: with a notification to the circle. */
export async function enterRoom(code: string, title: string, fresh = false, call = false) {
  if (inside() && room!.code === code) { put({ min: false }); return; }
  if (!nickGate('room', title, () => void enterRoom(code, title, fresh, call))) return;
  if (inside()) leaveRoom();
  if (callLive()) { if (!confirm(_t("Идёт звонок. Завершить его и войти в разговор?"))) return; hangUp(); closeCall(); }
  off();
  room = { ...blank(code, title), seats: room?.code === code ? room.seats : [], since: room?.code === code ? room.since : 0, id: '' };
  tell();
  const my = turn;
  let st: MediaStream | null = null;
  try { st = await micAsk(); } catch { /* comes in and only listens */ }
  if (my !== turn) { st?.getTracks().forEach((t) => t.stop()); return; }
  stream = st; if (st) mind(st);
  put({ noMic: !st, muted: !st });
  listen(); wake();
  await go(fresh, call);
}
async function go(fresh: boolean, call: boolean) {
  [...peers.values()].forEach(drop); later.clear(); after = 0;
  dev = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('');
  const my = turn, d = dev, code = room!.code;
  enteredAt = Date.now();
  type R = { error?: string; started?: boolean; room?: SrvRoom };
  const one = (): Promise<R> => meRpc<R>('lm_room_enter', { p_code: code, p_dev: d, p_new: fresh, p_push: call, p_muted: room?.muted ?? false });
  const r = await one().catch(() => new Promise((ok) => setTimeout(ok, 1200)).then(one)).catch((): R => ({ error: 'offline' }));
  if (my !== turn || !room) { if (r.room && !r.error) bye(r.room.id, d); return; }
  if (r.error || !r.room) {
    if (r.room) room = { ...room, seats: r.room.seats.map((s) => ({ ...s, me: false, st: 'on', talk: false })) };
    quit(r.error === 'over' ? 'late' : r.error || 'offline', false); return;
  }
  seenAt = Date.now();
  put({ id: r.room.id, since: Date.now() - r.room.sec * 1000 });
  void servers();
  if (r.started && call) void callServer('room', r.room.id, 'room');
  window.dispatchEvent(new Event('lm-room'));
  joinT = window.setTimeout(() => { if (room?.phase === 'join') quit('net'); }, JOIN_MS);
  seat(r.room);
  clearTimeout(loudT); void loudness();
  pollSoon();
}
/** The red button. */
export function leaveRoom() { if (room) quit(''); }
export function closeRoom() { off(); room = null; tell(); }
export const foldRoom = (min: boolean) => put({ min });
export async function muteRoom() {
  if (!room) return;
  if (!track()) {
    // was refused: the tap asks for the microphone again
    const my = turn;
    const st = await micAsk().catch(() => null);
    if (!st) { put({ noMic: true }); return; }
    if (my !== turn) { st.getTracks().forEach((t) => t.stop()); return; }
    stream = st; mind(st); await give();
    put({ noMic: false, muted: false });
  } else {
    const muted = !room.muted;
    track()!.enabled = !muted;
    put({ muted });
  }
  draw(); pollSoon(0);
}
/** This microphone to everybody. */
async function give() { const t = track(); await Promise.all([...peers.values()].map((p) => p.pc.getTransceivers()[0]?.sender.replaceTrack(t).catch(() => {}))); }

/** The phone took the microphone away (another app, a phone call): take it back when the app is in front again. */
function mind(st: MediaStream) { st.getAudioTracks().forEach((t) => { t.onended = () => { if (document.visibilityState === 'visible') void remic(); }; }); }
async function remic() {
  if (!inside() || track()?.readyState !== 'ended') return;
  const my = turn;
  const st = await micAsk().catch(() => null);
  if (!st) return;
  if (my !== turn) { st.getTracks().forEach((t) => t.stop()); return; }
  stream = st; mind(st);
  track()!.enabled = !room?.muted;
  await give();
}
const play = () => peers.forEach((p) => { if (p.snd.paused && p.snd.srcObject) void p.snd.play().catch(() => {}); });

roomTalk.live = inside;
roomTalk.leave = () => { if (inside()) leaveRoom(); else if (room) closeRoom(); };
if (typeof window !== 'undefined') {
  window.addEventListener('lm-bell', () => { if (inside()) { clearTimeout(pollT); void poll(); } });
  window.addEventListener('pagehide', () => { if (inside() && room?.id) meBeacon('lm_room_leave', { p_room: room.id, p_dev: dev }); });
  // some phones let the sound start only from a tap
  window.addEventListener('pointerdown', () => { if (inside()) play(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && inside()) { wake(); void remic(); play(); clearTimeout(pollT); void poll(); } });
}
