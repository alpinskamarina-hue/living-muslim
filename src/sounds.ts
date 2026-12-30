// The app's own sounds (30.12.2026, Ильгиз: «восточные звуки»): the ringing of a call, a new message while the app is open,
// somebody comes into a talk of the circle or leaves it. Made by scripts/sounds.py, no samples of others.
// Web Audio on purpose: it does not stop the Quran or another app's sound, and an iPhone in silent mode keeps them silent.
// A closed app cannot play them: there the phone gives its own signal with the notification (public/sw.js).
import { _t } from './i18n';

type Snd = 'ring' | 'msg' | 'in' | 'out';
/** What a person chooses: the ringing, a message, coming in and going out (one choice for both). */
export type SndKind = 'ring' | 'msg' | 'room';
const VOL: Record<Snd, number> = { ring: 0.9, msg: 0.5, in: 0.3, out: 0.3 };
const KEY = 'lm.sounds';
/** The switch of this phone: messages and talks. A call always rings (it has its own settings). */
export const soundsOn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setSoundsOn = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '0'); } catch { /* */ } };

/** All the sounds to choose from, the first one is there until the person chooses («пускай люди в настройках выберут»). */
export const SOUNDS = (): Record<SndKind, { id: string; name: string; sub: string }[]> => ({
  ring: [
    { id: 'duff', name: _t("Дафф"), sub: _t("ритм бубна, без струн и духовых") },
    { id: 'oud', name: _t("Уд"), sub: _t("восточная лютня") },
    { id: 'yard', name: _t("Двор мечети"), sub: _t("медные фонари и капли фонтана") },
    { id: 'ney', name: _t("Най"), sub: _t("тростниковая флейта") },
  ],
  msg: [
    { id: 'drop', name: _t("Капля"), sub: _t("две капли в фонтане") },
    { id: 'lamp', name: _t("Фонарь"), sub: _t("звон медного фонаря") },
    { id: 'oud', name: _t("Уд"), sub: _t("две струны") },
    { id: 'ney', name: _t("Най"), sub: _t("короткий вздох флейты") },
  ],
  room: [
    { id: 'drop', name: _t("Капля"), sub: _t("вошёл: вверх, вышел: вниз") },
    { id: 'oud', name: _t("Уд"), sub: _t("вошёл: вверх, вышел: вниз") },
  ],
});
const IDS: Record<SndKind, string[]> = { ring: ['duff', 'oud', 'yard', 'ney'], msg: ['drop', 'lamp', 'oud', 'ney'], room: ['drop', 'oud'] };
const pickKey = (k: SndKind) => `${KEY}.${k}`;
/** The chosen sound of this phone. */
export function soundPick(k: SndKind): string {
  let v: string | null = null;
  try { v = localStorage.getItem(pickKey(k)); } catch { /* */ }
  return v && IDS[k].includes(v) ? v : IDS[k][0];
}
export function setSoundPick(k: SndKind, id: string) { try { localStorage.setItem(pickKey(k), id); } catch { /* */ } }
const fileOf = (s: Snd) => `${s}-${soundPick(s === 'in' || s === 'out' ? 'room' : s)}`;

let ctx: AudioContext | null = null, idleT = 0;
const bufs: Record<string, Promise<AudioBuffer | null> | undefined> = {};
const playing = new Set<AudioBufferSourceNode>();

/** Inside a tap: after it the browser lets the app sound by itself. */
export function wakeSounds() {
  try {
    if (!ctx || ctx.state === 'closed') ctx = new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    rest();
  } catch { ctx = null; }
}
/** Nothing sounds: the audio of the phone is given back. */
function rest() { clearTimeout(idleT); idleT = window.setTimeout(() => { if (!playing.size) void ctx?.suspend().catch(() => {}); }, 1500); }
function load(s: Snd) {
  const k = fileOf(s);
  return bufs[k] ??= fetch(`/app/snd/${k}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
    .then((b) => ctx!.decodeAudioData(b)).catch(() => { bufs[k] = undefined; return null; });
}
/** false: could not sound (no tap yet, no file). `still`: asked again right before the sound. */
async function play(k: Snd, still: () => boolean = () => true): Promise<boolean> {
  if (!ctx) return false;
  const b = await load(k), c = ctx;
  if (!b || !still()) return false;
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 700))]);
  if ((c.state as string) !== 'running' || !still()) return false;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; g.gain.value = VOL[k];
  s.connect(g).connect(c.destination);
  playing.add(s);
  s.onended = () => { playing.delete(s); s.disconnect(); g.disconnect(); rest(); };
  s.start();
  return true;
}

// ---------- the ringing ----------
let ringId = 0, ringT = 0;
/** Rings until ringStop(); `plain`: the simple tones, when the melody cannot sound. */
export function ringStart(plain: () => void) {
  ringStop();
  const my = ringId;
  const one = async () => {
    if (my !== ringId) return;
    const ok = await play('ring', () => my === ringId);
    if (my !== ringId) return;
    if (!ok) plain();
    ringT = window.setTimeout(one, ok ? 4400 : 3000);
  };
  void one();
}
export function ringStop() {
  ringId++; clearTimeout(ringT);
  hushAll();
}
function hushAll() {
  playing.forEach((s) => { try { s.stop(); } catch { /* */ } });
}

// ---------- when to keep silent ----------
const hush = new Set<string>();
/** The Quran, the adhan, a recording or a talk is on: a message does not break in. */
export const soundHush = (why: string, on: boolean) => { if (on) hush.add(why); else hush.delete(why); };
let quiet: () => boolean = () => false;
/** The 20 minutes after an adhan (calls.ts knows them). */
export const setSoundQuiet = (f: () => boolean) => { quiet = f; };

let shownAt = Date.now(), lastMsg = 0;
/** A new message while the app is on the screen. What came while it was closed has already sounded as a notification. */
export function msgSound() {
  const now = Date.now();
  if (!soundsOn() || document.visibilityState !== 'visible' || now - shownAt < 4000 || now - lastMsg < 4000 || hush.size || quiet()) return;
  lastMsg = now;
  void play('msg');
}
/** Somebody came into the talk I am in, or left it. */
export const roomSound = (k: 'in' | 'out') => { if (soundsOn()) void play(k); };
/** To hear the chosen one in the settings, from a tap: once, whatever the switch says. */
let tryT = 0, tryN = 0;
export function trySound(k: SndKind) {
  const my = ++tryN;
  clearTimeout(tryT); hushAll(); wakeSounds();
  const still = () => my === tryN;
  void play(k === 'room' ? 'in' : k, still);
  if (k === 'room') tryT = window.setTimeout(() => void play('out', still), 1100);
}
export function tryStop() { tryN++; clearTimeout(tryT); hushAll(); }

/** Counts of unread messages by chat: did any grow, apart from the silenced ones? */
export const grew = (was: Record<string, number>, is: Record<string, number>, mute: (code: string) => boolean = () => false) =>
  Object.keys(is).some((c) => is[c] > (was[c] ?? 0) && !mute(c));

if (typeof window !== 'undefined') {
  const tap = () => { if (!ctx || (ctx.state as string) === 'interrupted' || ctx.state === 'closed') { wakeSounds(); (['msg', 'ring'] as const).forEach((k) => void load(k)); } };
  window.addEventListener('pointerup', tap, { passive: true });
  window.addEventListener('keydown', tap);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') shownAt = Date.now(); });
  // The notification about a message asks the open app: do you sound yourself? Then it comes silently, not twice (sw.js).
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data?.type !== 'lm-chat-ask') return;
    e.ports[0]?.postMessage(document.visibilityState === 'visible' && (!soundsOn() || Boolean(ctx)));
    window.dispatchEvent(new Event('lm-chat-look'));
  });
}
