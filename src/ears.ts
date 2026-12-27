// «Отзывается на имя» (27.12.2026, Ильгиз): she keeps silent until the person calls her by name, then the talk by voice begins (src/live.ts).
// While the app is open the phone itself looks for short pieces of speech; only such a piece, three seconds at most, goes to the
// server, which answers «the name was there» or «it was not» and keeps nothing (api/_meet.js, act 'name').
// The microphone is let go whenever the app plays or records anything else, is hidden, or is in a talk.
import { type Tap, tapMic, wakeSound } from './live';
import { sayName } from './meet';

const ON = 'lm.ears';
export type EarsOn = '' | '1' | '0';
export const earsOn = (): EarsOn => { try { const v = localStorage.getItem(ON); return v === '1' || v === '0' ? v : ''; } catch { return '0'; } };
export const setEars = (on: boolean) => { try { localStorage.setItem(ON, on ? '1' : '0'); } catch { /* full */ } dispatchEvent(new Event('lm:ears')); };

/** She was called: the open microphone and everything said since the beginning of the phrase go over to the talk. */
export interface Called { stream: MediaStream; take: () => ArrayBuffer[]; drop: () => void }

const FRAME = 50, PRE = 6, QUIET = 8, MIN = 5, MAX = 3000 / FRAME, KEEP = 300, A_MINUTE = 12;

/** Finds pieces of speech in frames of 50 ms: a piece begins with a voice over the noise of the room and ends with a pause or
 *  after three seconds; a longer speech is cut into pieces that overlap, so that a name on the edge is not lost. */
export function pieces(found: (from: number, to: number) => void) {
  let n = 0, floor = 0.004, a = false, b = false, from = -1, loud = 0, quiet = 0;
  return (rms: number) => {
    n++;
    floor = rms < floor ? floor + (rms - floor) * 0.3 : floor + (Math.min(rms, floor * 8) - floor) * 0.004;
    const v = rms > Math.max(0.007, floor * 2.5);
    if (from < 0) { if (v && (a || b)) { from = Math.max(0, n - 2 - PRE); loud = 2; quiet = 0; } }
    else {
      if (v) { loud++; quiet = 0; } else quiet++;
      const end = quiet >= QUIET;
      if (end || n - from >= MAX) {
        if (loud >= MIN) found(from, n);
        if (end) from = -1; else { from = n - 12; loud = 0; }
      }
    }
    a = b; b = v;
  };
}

/** Bare PCM16 → a WAV file as base64. */
export function wav64(list: ArrayBuffer[], rate: number): string {
  const len = list.reduce((s, x) => s + x.byteLength, 0), out = new Uint8Array(44 + len), d = new DataView(out.buffer);
  const word = (at: number, t: string) => { for (let i = 0; i < t.length; i++) out[at + i] = t.charCodeAt(i); };
  word(0, 'RIFF'); d.setUint32(4, 36 + len, true); word(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); word(36, 'data'); d.setUint32(40, len, true);
  let at = 44; for (const x of list) { out.set(new Uint8Array(x), at); at += x.byteLength; }
  let s = ''; for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.subarray(i, i + 8192));
  return btoa(s);
}

export interface EarsHost { hit: (c: Called) => void; /** the microphone is really listening for the name */ on: (v: boolean) => void }

/** The phone has already given the microphone since the app was opened / has refused it. */
let had = false, no = false;

/** Listens for the name until the returned function is called. `touch`: called inside a tap. */
export function ears(h: EarsHost, touch0 = false): () => void {
  let gone = false, given = false, opening = false, tired = false, stream: MediaStream | null = null, tap: Tap | null = null;
  let frames: ArrayBuffer[] = [], first = 0, asking = 0, asked: number[] = [];
  const busy = new Set<() => boolean>(); // what holds the microphone or the loudspeaker now
  const free = () => { busy.forEach((f) => { if (!f()) busy.delete(f); }); return !busy.size; };

  const close = () => { tap?.off(); tap = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; frames = []; first = 0; h.on(false); };
  const ask = async (from: number, to: number) => {
    const now = Date.now(), mine = tap;
    asked = asked.filter((t) => now - t < 60_000);
    if (asking > 1 || asked.length >= A_MINUTE) return;
    asked.push(now); asking++;
    const r = await sayName(wav64(frames.slice(from - first, to - first), 24000));
    asking--;
    if (r === 'limit') { tired = true; if (!given) close(); return; }
    if (r !== true || gone || given || !stream || tap !== mine) return;
    given = true;
    const s = stream;
    h.hit({
      stream: s,
      take: () => { const out = frames.slice(Math.max(0, from - first)); tap?.off(); tap = null; stream = null; frames = []; return out; },
      drop: () => { tap?.off(); tap = null; stream = null; s.getTracks().forEach((t) => t.stop()); },
    });
  };
  const open = async () => {
    if (opening) return;
    opening = true;
    const ctx = wakeSound();
    try {
      const s = await mic!({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (gone || document.hidden || !free() || !ctx) { s.getTracks().forEach((t) => t.stop()); return; }
      had = true; stream = s; frames = []; first = 0;
      const hear = pieces((a, b) => { void ask(a, b); });
      tap = await tapMic(ctx, s, (f, rms) => {
        frames.push(f);
        if (!given && !asking && frames.length > KEEP) { frames.shift(); first++; }
        // her own reading aloud is not the person
        if (!given) hear(window.speechSynthesis?.speaking ? 0 : rms);
      });
      if (stream !== s) { tap.off(); tap = null; return; }
      s.getAudioTracks()[0]?.addEventListener('ended', () => { if (stream === s && !given) close(); });
      h.on(true);
    } catch (e) { if ((e as Error)?.name === 'NotAllowedError') no = true; if (!given) close(); } finally { opening = false; }
  };
  /** `touch`: inside a tap, where the phone may ask for the microphone. */
  const look = async (touch = false) => {
    if (gone || given) return;
    const should = !tired && !document.hidden && free();
    if (!should) { if (stream) close(); return; }
    if (stream) { if (touch) wakeSound(); return; }
    let ok = had || (touch && !no);
    if (!ok) { try { ok = (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state === 'granted'; } catch { /* asks at the first touch */ } }
    if (ok && !gone && !given && !stream && !document.hidden && free()) void open();
  };

  // Everything else in the app that sounds or records goes first.
  const md = navigator.mediaDevices as MediaDevices | undefined, mic = md?.getUserMedia.bind(md), play = HTMLMediaElement.prototype.play;
  if (!md || !mic) return () => { /* no microphone here */ };
  const hold = (f: () => boolean) => { busy.add(f); if (!given && stream) close(); };
  const mineGum = (c?: MediaStreamConstraints) => {
    if (!c?.audio) return mic(c);
    let wait = true; hold(() => wait);
    return mic(c).then((s) => { hold(() => s.getAudioTracks().some((t) => t.readyState === 'live')); return s; }).finally(() => { wait = false; });
  };
  const minePlay = function (this: HTMLMediaElement) { if (!this.muted) hold(() => !this.paused && !this.ended); return play.call(this); };
  md.getUserMedia = mineGum; HTMLMediaElement.prototype.play = minePlay;

  const touch = () => { void look(true); };
  const seen = () => { void look(); };
  // `mic-use` comes from the speech recognition of the browser (src/speech.ts)
  const spoken = (e: Event) => { hold((e as CustomEvent<() => boolean>).detail); };
  const t = window.setInterval(seen, 1000);
  document.addEventListener('pointerup', touch); document.addEventListener('visibilitychange', seen); addEventListener('lm:mic-use', spoken);
  void look(touch0);
  return () => {
    gone = true; clearInterval(t);
    document.removeEventListener('pointerup', touch); document.removeEventListener('visibilitychange', seen); removeEventListener('lm:mic-use', spoken);
    if (md.getUserMedia === mineGum) md.getUserMedia = mic;
    if (HTMLMediaElement.prototype.play === minePlay) HTMLMediaElement.prototype.play = play;
    if (!given) close(); else h.on(false);
  };
}
