// Voice calls one to one in chats of two (24.12.2026, supabase/dm-calls.sql, api/_call.js, components/Calls.tsx).
// The voice goes phone to phone (WebRTC). The server only says who may call, rings the other person and passes the
// connection details; it is always asked through the usual signed-in RPC. The live channel is a doorbell: «look now».
import { circleHit } from './circleHits';
import { useSyncExternalStore } from 'react';
import { callGuard, cloudMe, isCloud, meBeacon, meRpc, serverHas } from './cloud';
import { dmOf, dmsCached, type Dm } from './dm';
import type { AvatarPick } from './avatar';
import { _t } from './i18n';
import { nickGate } from './nickPick';
import { ringStart, ringStop, setSoundQuiet, soundHush, wakeSounds } from './sounds';

/** in: rings here · out: we ring · join: answered, connecting · talk · lost: reconnecting · end: the last screen. */
export type CallPhase = 'in' | 'out' | 'join' | 'talk' | 'lost' | 'end';
export interface Call {
  phase: CallPhase; id: string; code: string; out: boolean;
  uid: string; name: string; color: string; avatar?: AvatarPick; photo?: string;
  /** folded into the strip */ min: boolean; muted: boolean;
  /** when the voices met (ms), the length at the end (sec) */ since: number; sec: number;
  /** 3 good, 2 weak, 1 bad, 0 not known yet */ net: number;
  /** why it ended or could not start */ why: string;
  /** phones the notification went to; null: not known */ sent: number | null;
  /** the browser refused the microphone while the call still rings */ noMic: boolean;
  /** the phone kept the microphone off for so many seconds while another app was in front; shown for a while */ quiet?: number;
}
export interface CallSettings { who: 'chats' | 'pinned' | 'none'; bro: boolean; quiet: boolean; gender: string }

interface SrvCall { id: string; code: string; out: boolean; status: 'ring' | 'talk' | 'end'; result: string; dev: string; at: number; sec: number; uid: string; name: string; color: string; avatar?: AvatarPick; photo?: string }
interface Sig { o?: string; a?: string; c?: RTCIceCandidateInit[]; r?: 1 }

const RING_MS = 45000, JOIN_MS = 25000, LOST_MS = 20000;
const SB_WS = 'wss://pbpllsoiesquknuibyyj.supabase.co/realtime/v1/websocket';
const SB_KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
/** This page: another tab or phone of the same person must not take over the call. */
const DEV = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('');

// ---------- the state the screens read ----------
let call: Call | null = null;
const subs = new Set<() => void>();
const tell = () => { soundHush('call', call !== null && call.phase !== 'end'); subs.forEach((f) => f()); };
const put = (p: Partial<Call>) => { if (call) { call = { ...call, ...p }; tell(); } };
export function useCall(): Call | null { return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => call); }
const live = () => call !== null && call.phase !== 'end' && call.phase !== 'in';
/** The other kind of talk, a conversation in a circle (room.ts sets it): one microphone, one talk at a time. */
export const roomTalk: { live: () => boolean; leave: () => void } = { live: () => false, leave: () => {} };
export const callLive = live;
/** For the small window over other apps (callPip.ts). */
export const callNow = () => call;
export const onCall = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const callsSupported = () => typeof RTCPeerConnection !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

let readyP: Promise<boolean> | null = null;
/** The database part (dm-calls.sql) is there. Until then nothing about calls is shown. */
export function callsReady(): Promise<boolean> {
  if (!isCloud || !callsSupported()) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.callsOn') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_call_can', { p_uid: null, p_token: '', p_code: null }).then((ok) => { if (ok) try { sessionStorage.setItem('lm.callsOn', '1'); } catch { /* */ } return ok; });
  return readyP;
}
/** 'ok', or why there is no call button in this chat. */
export async function callCan(code: string): Promise<string> {
  if (!(await callsReady())) return 'off';
  return (await meRpc<{ r: string } | null>('lm_call_can', { p_code: code }).catch(() => null))?.r ?? 'off';
}
export const callSettings = () => meRpc<CallSettings | null>('lm_call_settings').catch(() => null);
export const callSettingsSet = (p: Partial<CallSettings>) => meRpc<boolean>('lm_call_settings_set', { p }).then((ok) => { void idle(); return ok; }).catch(() => false);

/** Is it the 20 minutes after an adhan? Set by the app, which knows the prayer times. */
let prayerNow: () => boolean = () => false;
export const setCallPrayer = (f: () => boolean) => { prayerNow = f; setSoundQuiet(f); };

// ---------- our server: ICE servers and pushes ----------
export async function callServer<T>(op: 'ice' | 'ring' | 'end' | 'room', id: string, what: 'call' | 'room' = 'call'): Promise<T | null> {
  const me = cloudMe();
  if (!me) return null;
  try {
    const r = await fetch(`/api/push-tick?call=${op}`, { method: 'POST', keepalive: op === 'end', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: me.uid, token: me.token, [what]: id }) });
    return r.status === 200 ? ((await r.json()) as T) : null;
  } catch { return null; }
}
export function getIce(id: string, what: 'call' | 'room' = 'call'): Promise<RTCIceServer[]> {
  const ours = callServer<{ ice: RTCIceServer[] }>('ice', id, what).then((r) => (r?.ice?.length ? r.ice : STUN));
  return Promise.race([ours, new Promise<RTCIceServer[]>((ok) => setTimeout(() => ok(STUN), 4000))]);
}

// ---------- sounds: the melody is in sounds.ts; here the beeps of the caller and simple tones for when the melody cannot sound ----------
let ctx: AudioContext | null = null;
let toneTimer = 0;
function tone(f: number, at: number, len: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.frequency.value = f; o.type = 'sine';
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol, t + len - 0.06); g.gain.linearRampToValueAtTime(0, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
function wakeAudio() { try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); } catch { ctx = null; } }
function ringOn(kind: 'in' | 'out') {
  clearInterval(toneTimer); wakeAudio();
  const one = () => {
    if (kind === 'out') { tone(425, 0, 1, 0.06); return; }
    try { navigator.vibrate?.([400, 250, 400]); } catch { /* */ }
  };
  if (kind === 'in') ringStart(() => {
    [0, 0.9].forEach((d) => { tone(587, d, 0.24, 0.16); tone(784, d + 0.26, 0.24, 0.16); tone(988, d + 0.52, 0.3, 0.14); });
  });
  one();
  toneTimer = window.setInterval(one, kind === 'out' ? 4000 : 3000);
}
function ringOff() {
  ringStop();
  if (toneTimer) { clearInterval(toneTimer); toneTimer = 0; try { navigator.vibrate?.(0); } catch { /* */ } }
  // a running audio context can hold the phone's sound in «music» mode during a talk
  const c = ctx; ctx = null; void c?.close().catch(() => {});
}

// ---------- the connection ----------
let pc: RTCPeerConnection | null = null;
let stream: MediaStream | null = null;
let speaker: HTMLAudioElement | null = null;
let after = 0;                       // the last connection detail read
let early: RTCIceCandidateInit[] = []; // details that came before the other side's description
let outbox: RTCIceCandidateInit[] = [];
let flushT = 0, ringT = 0, joinT = 0, lostT = 0, againT = 0, statT = 0, pollT = 0, closeT = 0;
let sending: Promise<unknown> = Promise.resolve();
let reading: Promise<unknown> = Promise.resolve();
let iceP: Promise<RTCIceServer[]> | null = null;
let awake: { release: () => Promise<void> } | null = null;
let turn = 0; // grows with every call, so late answers of an old one are dropped

export const micAsk = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
const send = (d: Sig) => {
  const id = call?.id; if (!id) return;
  const once = () => meRpc<boolean>('lm_call_signal', { p_call: id, p_dev: DEV, p_data: d });
  sending = sending.then(() => once().catch(() => new Promise((r) => setTimeout(r, 1200)).then(once))).catch(() => {});
};
const wake = () => {
  const w = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
  w?.request('screen').then((l) => { if (live()) awake = l; else void l.release().catch(() => {}); }, () => {});
};

/** Puts the microphone, the connection and the timers away. */
function off() {
  turn++;
  [ringT, joinT, lostT, againT, statT, pollT, flushT, closeT].forEach((t) => clearTimeout(t));
  ringT = joinT = lostT = againT = statT = pollT = flushT = closeT = 0;
  ringOff();
  if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.ontrack = null; pc.close(); pc = null; }
  stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream = null;
  if (speaker) { speaker.srcObject = null; speaker.remove(); speaker = null; }
  void awake?.release().catch(() => {}); awake = null;
  after = 0; early = []; outbox = []; iceP = null;
  sending = reading = Promise.resolve();
}
export function closeCall() { off(); call = null; tell(); again(); }

/** The call is over here; `why` empty: nothing to explain, the screen just goes. */
function finish(why: string) {
  if (!call) return;
  if (call.out && call.id && (why === 'fail' || why === 'net')) circleHit('broke'); // the caller counts for both
  const talked = call.since > 0;
  const sec = talked ? Math.round((Date.now() - call.since) / 1000) : 0;
  off();
  if (!why || (call.min && why === 'done')) { closeCall(); return; }
  call = { ...call, phase: 'end', why, sec, min: false, noMic: false };
  tell();
  if (why === 'done') { const c = call; closeT = window.setTimeout(() => { if (call === c) closeCall(); }, 2200); }
  again();
}
/** The «звонит» notification is not needed once the person has seen the call here. */
function unpush(code: string) {
  void navigator.serviceWorker?.getRegistration('/').then((r) => r?.getNotifications({ tag: `chat-${code}` })).then((l) => l?.forEach((n) => n.close())).catch(() => {});
}
/** Tells the server; tries twice, because a missed «end» would leave the other phone waiting. */
function endOnServer(id: string, why: string) {
  if (!id) return;
  const one = () => meRpc('lm_call_end', { p_call: id, p_why: why });
  void one().catch(() => new Promise((r) => setTimeout(r, 1500)).then(one)).catch(() => {}).then(() => callServer('end', id));
}

function peer(servers: RTCIceServer[]) {
  const my = turn;
  const p = new RTCPeerConnection({ iceServers: servers, bundlePolicy: 'max-bundle' });
  pc = p;
  stream!.getTracks().forEach((t) => p.addTrack(t, stream!));
  p.ontrack = (e) => {
    if (!speaker) { speaker = document.createElement('audio'); speaker.autoplay = true; speaker.setAttribute('playsinline', ''); speaker.className = 'vcall-snd'; document.body.appendChild(speaker); }
    speaker.srcObject = e.streams[0] ?? new MediaStream([e.track]);
    void speaker.play().catch(() => {});
  };
  p.onicecandidate = (e) => {
    if (!e.candidate) return;
    outbox.push(e.candidate.toJSON());
    if (!flushT) flushT = window.setTimeout(() => { flushT = 0; const c = outbox; outbox = []; if (my === turn && c.length) send({ c }); }, 120);
  };
  p.onconnectionstatechange = () => {
    if (my !== turn || !call) return;
    const s = p.connectionState;
    if (s === 'connected') {
      clearTimeout(joinT); clearTimeout(lostT); clearTimeout(againT); joinT = lostT = againT = 0;
      ringOff();
      if (call.phase !== 'talk') put({ phase: 'talk', since: call.since || Date.now() });
      if (!statT) stats();
    } else if ((s === 'disconnected' || s === 'failed') && call.since) lost(s === 'failed');
    else if (s === 'failed') restart(); // not met yet: another try until JOIN_MS runs out
  };
}
/** The voice stopped: 20 seconds to find another way, then the end. */
function lost(now: boolean) {
  if (!lostT) {
    put({ phase: 'lost' });
    lostT = window.setTimeout(() => { const id = call?.id ?? ''; finish('fail'); endOnServer(id, 'fail'); }, LOST_MS);
    pollSoon(0);
  }
  if (!againT || now) { clearTimeout(againT); const step = () => { restart(); againT = window.setTimeout(step, 6000); }; againT = window.setTimeout(step, now ? 0 : 1500); }
}
/** New ways between the phones. Only the caller offers, so the two never offer at the same moment. */
function restart() {
  if (!pc || !call) return;
  if (!call.out) { send({ r: 1 }); return; }
  void offer(true).catch(() => {});
}
async function offer(ice: boolean) {
  const p = pc; if (!p) return;
  if (ice && p.signalingState === 'have-local-offer') await p.setLocalDescription({ type: 'rollback' }).catch(() => {});
  const o = await p.createOffer({ iceRestart: ice });
  if (p !== pc) return;
  await p.setLocalDescription(o);
  send({ o: p.localDescription!.sdp });
}
async function take(d: Sig) {
  const p = pc; if (!p) return;
  const flush = async () => { const l = early; early = []; for (const c of l) await p.addIceCandidate(c).catch(() => {}); };
  if (d.o) {
    await p.setRemoteDescription({ type: 'offer', sdp: d.o }); await flush();
    await p.setLocalDescription(await p.createAnswer());
    send({ a: p.localDescription!.sdp });
  } else if (d.a) { if (p.signalingState === 'have-local-offer') { await p.setRemoteDescription({ type: 'answer', sdp: d.a }); await flush(); } } else if (d.r) restart();
  for (const c of d.c ?? []) { if (p.remoteDescription) await p.addIceCandidate(c).catch(() => {}); else early.push(c); }
}
let lostWas = 0, gotWas = 0;
function stats() {
  const my = turn;
  lostWas = gotWas = 0;
  const one = async () => {
    if (my !== turn || !pc) return;
    let rtt = 0, l = 0, g = 0;
    try {
      (await pc.getStats()).forEach((r) => {
        if (r.type === 'inbound-rtp') { l = r.packetsLost ?? 0; g = r.packetsReceived ?? 0; }
        if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime) rtt = r.currentRoundTripTime;
      });
      const dl = Math.max(0, l - lostWas), dg = Math.max(0, g - gotWas), part = dl + dg ? dl / (dl + dg) : 0;
      lostWas = l; gotWas = g;
      const net = part > 0.12 || rtt > 0.8 ? 1 : part > 0.04 || rtt > 0.4 ? 2 : 3;
      if (my === turn && call && call.net !== net) put({ net });
    } catch { /* */ }
    if (my === turn) statT = window.setTimeout(one, 3000);
  };
  statT = window.setTimeout(one, 1000);
}

// ---------- asking the server about the current call ----------
let polling = false, more = false;
function pollSoon(ms?: number) {
  clearTimeout(pollT);
  if (!call?.id || call.phase === 'end') return;
  const p = call.phase;
  pollT = window.setTimeout(poll, ms ?? (p === 'talk' ? 8000 : p === 'join' || p === 'lost' ? 1000 : 1800));
}
async function poll() {
  if (polling) { more = true; return; }
  const c0 = call; if (!c0?.id || c0.phase === 'end') return;
  const my = turn;
  polling = true;
  // while it only rings, nothing is read: the details wait on the server until the answer
  const want = c0.phase === 'in' || c0.phase === 'out' ? -1 : after;
  const r = await meRpc<{ call: SrvCall; sigs: { id: number; d: Sig }[]; last: number } | null>('lm_call_poll', { p_call: c0.id, p_dev: c0.phase === 'in' ? '' : DEV, p_after: want }).catch(() => null);
  polling = false;
  if (my !== turn || !call || call.id !== c0.id) { more = false; pollSoon(0); return; } // a newer call was waiting for this answer
  if (r) {
    if (r.call.status === 'end') { over(r.call); return; }
    if (call.phase === 'in' && r.call.status === 'talk') { closeCall(); return; } // answered on another phone
    if (call.phase === 'out' && r.call.status === 'talk') { answered(); more = true; }
    if (want >= 0) {
      for (const s of r.sigs) if (s.id > after) { after = s.id; reading = reading.then(() => (my === turn ? take(s.d) : undefined)).catch(() => {}); }
    }
  }
  const go = more; more = false;
  pollSoon(go ? 0 : undefined);
}
function answered() {
  clearTimeout(ringT); ringT = 0; ringOff();
  put({ phase: 'join' });
  joinLimit();
}
function joinLimit() { joinT = window.setTimeout(() => { const id = call?.id ?? ''; finish('net'); endOnServer(id, 'fail'); }, JOIN_MS); }
/** The server says it is over: what to show depends on who I was in it. */
function over(s: SrvCall) {
  if (!call) return;
  if (call.phase === 'in') { finish(''); return; }
  if (call.since) { finish(s.result === 'fail' ? 'fail' : 'done'); return; }
  finish(s.result === 'cancelled' || (!call.out && s.result === 'missed') ? '' : s.result === 'done' || s.result === 'fail' ? 'net' : s.result);
}

// ---------- what the buttons do ----------
const micWhy = (e: unknown) => (/NotFound|NotReadable|Abort/i.test(String((e as Error)?.name)) ? 'micbusy' : 'mic');

export async function startCall(d: Pick<Dm, 'code' | 'uid' | 'name' | 'color' | 'avatar' | 'photo'>) {
  if (call?.phase === 'in' && call.code === d.code) { void answerCall(); return; }
  if (call && call.phase !== 'end') { put({ min: false }); return; }
  if (!nickGate('call', d.name, () => void startCall(d), wakeAudio)) return;
  if (roomTalk.live()) { if (!confirm(_t("Ты сейчас в разговоре круга. Выйти из него и позвонить?"))) return; roomTalk.leave(); }
  off();
  const my = turn;
  call = { phase: 'out', id: '', code: d.code, out: true, uid: d.uid, name: d.name, color: d.color, avatar: d.avatar, photo: d.photo, min: false, muted: false, since: 0, sec: 0, net: 0, why: '', sent: null, noMic: false };
  tell();
  wakeAudio(); wakeSounds();
  let st: MediaStream;
  try { st = await micAsk(); } catch (e) { if (my === turn) finish(micWhy(e)); return; }
  if (my !== turn) { st.getTracks().forEach((t) => t.stop()); return; }
  stream = st; mind(st);
  type R = { error?: string; join?: boolean; call?: SrvCall };
  const r = await meRpc<R>('lm_call_start', { p_code: d.code, p_dev: DEV }).catch((): R => ({ error: 'offline' }));
  if (my !== turn) { if (r.call && !r.join) endOnServer(r.call.id, ''); return; }
  if (!r.call) { finish(r.error || 'offline'); return; }
  put({ id: r.call.id });
  circleHit('call');
  wake();
  if (r.join) { await enter(my); return; } // they were calling us at that very moment
  const id = r.call.id;
  ringOn('out');
  ringT = window.setTimeout(() => { finish('missed'); endOnServer(id, 'timeout'); }, RING_MS);
  pollSoon();
  void callServer<{ n: number }>('ring', id).then((x) => { if (call?.id === id) put({ sent: x ? x.n : null }); });
  const ice = await getIce(id);
  if (my !== turn) return;
  peer(ice);
  await offer(false).catch(() => {});
}

/** Answers: the microphone first (in the tap itself), then the server, then the connection. */
export async function answerCall() {
  const c = call; if (!c || c.phase !== 'in') return;
  roomTalk.leave();
  const my = turn;
  ringOff();
  let st: MediaStream;
  try { st = await micAsk(); } catch { if (my === turn) put({ noMic: true }); return; }
  if (my !== turn || call?.phase !== 'in') { st.getTracks().forEach((t) => t.stop()); return; }
  stream = st; mind(st);
  wake();
  await enter(my);
}
async function enter(my: number) {
  const id = call!.id;
  clearTimeout(pollT);
  put({ phase: 'join', out: false, noMic: false });
  unpush(call!.code);
  iceP ??= getIce(id);
  const ans = () => meRpc<SrvCall | null>('lm_call_answer', { p_call: id, p_dev: DEV });
  const s = await ans().catch(() => new Promise((r) => setTimeout(r, 1000)).then(ans)).catch(() => undefined);
  if (my !== turn) return;
  if (s === undefined) { finish('offline'); return; }
  if (!s || s.status !== 'talk' || s.dev !== DEV) { finish(''); return; }
  joinLimit();
  const ice = await iceP;
  if (my !== turn) return;
  peer(ice);
  after = 0;
  pollSoon(0);
}
/** The red button. */
export function hangUp() {
  const c = call; if (!c || c.phase === 'end') return;
  if (c.phase === 'in') unpush(c.code);
  if (c.phase === 'talk' || c.phase === 'lost') finish('done'); else finish('');
  endOnServer(c.id, '');
}
/** «Перезвоню позже», «Я на намазе»: declines and leaves the words in the chat. */
export function declineWith(text: string) {
  const c = call; if (!c || c.phase !== 'in') return;
  unpush(c.code);
  finish('');
  void meRpc('lm_call_end', { p_call: c.id, p_why: '' }).catch(() => {}).then(() => meRpc('lm_chat_send', { p_code: c.code, p_body: text, p_ref: null })).catch(() => {});
}
export function muteCall() {
  if (!call) return;
  const muted = !call.muted;
  stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
  put({ muted });
}
export const foldCall = (min: boolean) => put({ min });

/** An iPhone silences the microphone while another app is in front, and nobody notices. Watches this microphone and says for how
 *  many seconds the others heard nothing, once it works again. `alive`: it is still the microphone of this talk. */
export function watchMic(st: MediaStream, alive: () => boolean, back: (sec: number) => void) {
  const t = st.getAudioTracks()[0]; if (!t) return;
  let left = 0, cut = false, wait = 0;
  const done = () => {
    if (!cut || !left || t.muted || t.readyState !== 'live' || document.visibilityState !== 'visible') return;
    const sec = Math.round((Date.now() - left) / 1000);
    left = 0; cut = false;
    if (sec >= 2 && t.enabled) back(sec);
  };
  const vis = () => {
    if (!alive()) { document.removeEventListener('visibilitychange', vis); clearTimeout(wait); return; }
    clearTimeout(wait);
    if (document.visibilityState === 'hidden') { left = Date.now(); cut = t.muted; return; }
    // the phone may tell about the silence only now, all at once; what is muted later has nothing to do with it
    done(); wait = window.setTimeout(() => { left = 0; cut = false; }, 4000);
  };
  t.addEventListener('mute', () => { if (left) cut = true; });
  t.addEventListener('unmute', done);
  document.addEventListener('visibilitychange', vis);
}
let quietT = 0;
/** The phone took the microphone away (another app, a phone call): take it back when the app is in front again. */
function mind(st: MediaStream) {
  watchMic(st, () => stream === st, (sec) => { put({ quiet: sec }); clearTimeout(quietT); quietT = window.setTimeout(() => put({ quiet: 0 }), 9000); });
  st.getAudioTracks().forEach((t) => { t.onended = () => { if (document.visibilityState === 'visible') void remic(); }; });
}
async function remic() {
  const t0 = stream?.getAudioTracks()[0];
  if (!live() || !t0 || t0.readyState !== 'ended') return;
  const my = turn;
  const st = await micAsk().catch(() => null);
  if (!st) return;
  if (my !== turn) { st.getTracks().forEach((t) => t.stop()); return; }
  stream = st; mind(st);
  const t = st.getAudioTracks()[0];
  t.enabled = !call?.muted;
  await pc?.getSenders().find((s) => !s.track || s.track.kind === 'audio')?.replaceTrack(t).catch(() => {});
}

// ---------- waiting for calls ----------
let on = false, idleT = 0, asking = false, quiet = true;
let ws: WebSocket | null = null, wsUp = false, beat = 0, retry = 0, retryT = 0, bell = '';
/** The doorbell was heard in this session, so asking often is not needed. */
let heard = false;

function again() {
  clearTimeout(idleT);
  if (on) idleT = window.setTimeout(idle, heard && wsUp ? 45000 : 8000);
}
/** Is anybody calling me? */
async function idle(ping = false) {
  clearTimeout(idleT);
  if (!on || asking) return;
  if (document.visibilityState !== 'visible' || (call && call.phase !== 'end')) { again(); return; }
  asking = true;
  const r = await meRpc<{ bell: string; quiet: boolean; call: SrvCall | null } | null>('lm_call_poll', { p_call: null, p_dev: ping ? 'ping' : '', p_after: 0 }).catch(() => null);
  asking = false;
  if (r) {
    quiet = r.quiet;
    if (r.bell !== bell || !ws) { bell = r.bell; connect(); }
    if (r.call && !roomTalk.live() && (!call || call.phase === 'end')) incoming(r.call);
  }
  again();
}
function incoming(s: SrvCall) {
  off();
  call = { phase: 'in', id: s.id, code: s.code, out: false, uid: s.uid, name: s.name, color: s.color, avatar: s.avatar, photo: s.photo, min: false, muted: false, since: 0, sec: 0, net: 0, why: '', sent: null, noMic: false };
  tell();
  iceP = getIce(s.id);
  if (!(dmOf(s.code)?.muted) && !(quiet && prayerNow())) ringOn('in');
  // if the caller's phone dies, the server closes the call within a minute; this is only a safety net
  ringT = window.setTimeout(() => { if (call?.phase === 'in' && call.id === s.id) finish(''); }, 65000);
  pollSoon();
}

/** «печатает…» comes through the same live channel (typing.ts). */
export interface TypingSig { c?: string; u?: string; n?: string; k?: string; tr?: string | null }
let typing: (p: TypingSig) => void = () => {};
export const onTyping = (f: (p: TypingSig) => void) => { typing = f; };

/** Supabase Realtime, only its simplest part: one public channel with a secret name, nothing but «look now» and «печатает…». */
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  wsUp = false; clearInterval(beat);
  if (!bell || typeof WebSocket === 'undefined') return;
  const topic = `realtime:lmc-${bell}`;
  let n = 1;
  let s: WebSocket;
  try { s = new WebSocket(`${SB_WS}?apikey=${SB_KEY}&vsn=1.0.0`); } catch { return; }
  ws = s;
  const out = (t: string, event: string, payload: unknown) => { if (s.readyState === 1) s.send(JSON.stringify({ topic: t, event, payload, ref: String(n++), join_ref: t === topic ? '1' : null })); };
  s.onopen = () => {
    out(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false } });
    beat = window.setInterval(() => out('phoenix', 'heartbeat', {}), 25000);
  };
  s.onmessage = (e) => {
    let m: { topic?: string; event?: string; payload?: { status?: string; event?: string; payload?: TypingSig } };
    try { m = JSON.parse(String(e.data)); } catch { return; }
    if (m.topic !== topic) return;
    if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !wsUp) { wsUp = true; retry = 0; void idle(!heard); }
    if (m.event === 'broadcast' && m.payload?.event === 'call') { heard = true; look(); }
    if (m.event === 'broadcast' && m.payload?.event === 'typing' && m.payload.payload) typing(m.payload.payload);
    if (m.event === 'phx_error' || m.event === 'phx_close') s.close();
  };
  s.onclose = () => {
    if (ws !== s) return;
    ws = null; wsUp = false; clearInterval(beat);
    const wait = Math.min(60000, 2000 * 2 ** Math.min(retry++, 5));
    retryT = window.setTimeout(() => { if (document.visibilityState === 'visible' || live() || roomTalk.live()) connect(); }, wait);
  };
}
/** Something happened with a call: look at once. */
function look() { window.dispatchEvent(new Event('lm-bell')); if (roomTalk.live()) return; if (call?.id && call.phase !== 'end') { clearTimeout(pollT); void poll(); } else void idle(); }

/** The doorbell is needed for a conversation in a circle too, also by somebody without private chats. */
export function listen() { if (!on) void callsReady().then((ok) => { if (ok && !on) { on = true; void idle(true); } }); }
/** The doorbell works in this session, so asking often is not needed. */
export const bellWorks = () => heard && wsUp;

/** From the app's start: listens for calls when this person has chats of two. */
export function initCalls() {
  if (on || !isCloud || !cloudMe()) return;
  const begin = () => {
    if (on || !dmsCached().length) return;
    void callsReady().then((ok) => { if (ok && !on) { on = true; void idle(true); } });
  };
  begin();
  window.addEventListener('lm-dms-changed', begin);
  setInterval(begin, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (live()) { wake(); void remic(); void speaker?.play().catch(() => {}); look(); return; }
    if (on) { if (!ws && bell) { retry = 0; connect(); } void idle(); }
  });
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'lm-call' && on) look(); });
  // the page goes away in the middle of a talk: say goodbye, or the other person waits for 20 seconds
  window.addEventListener('pagehide', () => { if (live() && call?.id) meBeacon('lm_call_end', { p_call: call.id, p_why: '' }); });
  window.addEventListener('beforeunload', (e) => { if ((live() || roomTalk.live()) && !leaving) { e.preventDefault(); e.returnValue = ''; } });
}
let leaving = false;
/** Another chat or circle opens with a reload, which would cut the talk: ask first. */
(window as any).__lmCallLive = () => live() || roomTalk.live(); // read by stale.ts: a new release waits for the end of the talk
callGuard.live = () => live() || roomTalk.live();
callGuard.ask = () => {
  if (!live() && !roomTalk.live()) return true;
  if (!confirm(live() ? _t("Идёт звонок. Если открыть другой чат, он прервётся. Открыть?") : _t("Ты в разговоре круга. Если открыть другой чат, ты выйдешь из него. Открыть?"))) return false;
  leaving = true;
  return true;
};
