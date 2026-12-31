// The small window of a call over other apps, for a driver with Google Maps (30.12.2026, Ильгиз).
// Android: the browser keeps the microphone on in the background and can float one <video>. There is no picture in a voice
// call, so we draw one: the faces, the name and the minutes on a canvas. «Микрофон» and «Завершить» on the window are the
// browser's own buttons (Media Session). The browser opens it only from a tap, so there is a button.
// iPhone: an app from the Home Screen loses the microphone when another app is in front, and no window helps: there the
// button gives advice instead (components/OnRoad.tsx).
import { useSyncExternalStore } from 'react';
import { avatarUrl, type AvatarPick } from './avatar';
import { callLive, callNow, hangUp, muteCall, onCall } from './calls';
import { leaveRoom, muteRoom, onRoom, roomLive, roomNow } from './room';
import { _t } from './i18n';
import { isStandalone } from './push';

/** open: over the screen · no: the phone did not open it. */
export type PipState = '' | 'open' | 'no';
let state: PipState = '';
const subs = new Set<() => void>();
const put = (s: PipState) => { state = s; subs.forEach((f) => f()); };
export const usePip = (): PipState => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);

const ua = () => navigator.userAgent;
/** What the button on the call screen does on this device: the window, the advice, or there is no button. */
export function roadKind(): 'pip' | 'tip' | '' {
  if (/iphone|ipod/i.test(ua())) return isStandalone() ? 'tip' : '';
  return /android/i.test(ua()) && document.pictureInPictureEnabled && 'requestPictureInPicture' in HTMLVideoElement.prototype ? 'pip' : '';
}

interface Face { name: string; color: string; url: string; talk: boolean }
interface View { title: string; line: string; muted: boolean; faces: Face[] }
const face = (p: { name: string; color: string; avatar?: AvatarPick; photo?: string }, talk = false): Face => ({ name: p.name, color: p.color || '#2f7f7a', url: avatarUrl(p.avatar, p.color || '#2f7f7a', p.photo), talk });
const clock = (since: number) => { const s = Math.max(0, Math.floor((Date.now() - since) / 1000)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0'); return `${h ? `${h}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
/** The talk of this moment; null: there is none any more. */
function view(): View | null {
  const c = callNow();
  if (c && callLive()) return { title: c.name, muted: c.muted, faces: [face(c)], line: c.phase === 'talk' ? clock(c.since) : c.phase === 'lost' ? _t("Восстанавливаем связь…") : c.phase === 'out' ? _t("Звоним…") : _t("Соединяем…") };
  const r = roomNow();
  if (r && roomLive()) return { title: r.title, muted: r.muted, faces: r.seats.filter((s) => !s.me).slice(0, 5).map((s) => face(s, s.talk)), line: r.phase === 'in' ? clock(r.since) : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("Соединяем…") };
  return null;
}

const W = 640, H = 480;
let el: HTMLVideoElement | null = null, cv: HTMLCanvasElement | null = null, timer = 0, away = false, off: (() => void)[] = [];
const pics = new Map<string, HTMLImageElement | null>();
/** A photo from elsewhere without permission would forbid the whole picture, then the letter stays. */
function pic(url: string): HTMLImageElement | null {
  if (!url) return null;
  if (!pics.has(url)) {
    pics.set(url, null);
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => { pics.set(url, i); draw(); }; i.src = url;
  }
  return pics.get(url) ?? null;
}
function draw() {
  const g = cv?.getContext('2d'), v = view();
  if (!g || !v) return;
  const bg = g.createRadialGradient(W / 2, H * 0.35, 20, W / 2, H * 0.35, W * 0.7);
  bg.addColorStop(0, '#1c6a49'); bg.addColorStop(1, '#0b2419');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = v.faces.length, R = n <= 1 ? 92 : n === 2 ? 80 : n === 3 ? 72 : 52, step = R * 2 + 18;
  v.faces.forEach((f, i) => {
    const x = W / 2 + (i - (n - 1) / 2) * step, y = 150, p = pic(f.url);
    g.save(); g.beginPath(); g.arc(x, y, R, 0, 7); g.clip();
    g.fillStyle = f.color; g.fillRect(x - R, y - R, R * 2, R * 2);
    if (p) { const k = Math.max((R * 2) / (p.width || 100), (R * 2) / (p.height || 100)), w = (p.width || 100) * k, h = (p.height || 100) * k; g.drawImage(p, x - w / 2, y - h / 2, w, h); } else { g.fillStyle = '#fff'; g.font = `700 ${R}px sans-serif`; g.fillText((Array.from(f.name.trim())[0] ?? '?').toUpperCase(), x, y + 4); }
    g.restore();
    g.beginPath(); g.arc(x, y, R, 0, 7); g.lineWidth = f.talk ? 10 : 5; g.strokeStyle = f.talk ? '#ffd98a' : '#e0b45c'; g.stroke();
  });
  g.fillStyle = '#fbf4e6'; g.font = '700 56px sans-serif'; g.fillText(v.title, W / 2, 310, W - 50);
  g.fillStyle = '#cfe0d4'; g.font = '600 46px sans-serif'; g.fillText(v.muted ? `${v.line} · ${_t("без звука")}` : v.line, W / 2, 380, W - 50);
}

const act = (a: string, f: (() => void) | null) => { try { navigator.mediaSession?.setActionHandler(a as MediaSessionAction, f); } catch { /* this browser has no such button */ } };
const micShown = (on: boolean) => { try { void (navigator.mediaSession as unknown as { setMicrophoneActive?: (on: boolean) => unknown })?.setMicrophoneActive?.(on); } catch { /* */ } };
function follow() {
  const v = view();
  if (!v) { pipClose(); return; }
  micShown(!v.muted); draw();
}

/** Puts the window away; the talk goes on. */
export function pipClose() {
  const v = el; if (!v) return;
  el = null; clearInterval(timer); off.forEach((f) => f()); off = [];
  act('togglemicrophone', null); act('hangup', null);
  if (document.pictureInPictureElement === v) void document.exitPictureInPicture().catch(() => {});
  (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  v.srcObject = null; v.remove(); cv = null;
  if (state === 'open') put('');
}
/** «Окошко», straight from the tap. A second tap closes it. */
export async function pipOpen() {
  if (el) { pipClose(); return; }
  if (!view()) return;
  put('');
  cv = document.createElement('canvas'); cv.width = W; cv.height = H; draw();
  const v = document.createElement('video');
  el = v; away = false;
  v.muted = true; v.playsInline = true; v.className = 'vcall-pip'; v.srcObject = cv.captureStream();
  document.body.appendChild(v);
  timer = window.setInterval(follow, 1000);
  const vis = () => { if (document.visibilityState === 'hidden') away = true; else if (away) pipClose(); };
  document.addEventListener('visibilitychange', vis);
  off = [onCall(follow), onRoom(follow), () => document.removeEventListener('visibilitychange', vis)];
  v.addEventListener('leavepictureinpicture', () => { if (el === v) pipClose(); });
  try {
    const ready = v.readyState >= 1 ? null : new Promise<void>((ok) => { v.onloadedmetadata = () => ok(); });
    void v.play().catch(() => {});
    draw();
    await Promise.race([ready, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))].filter(Boolean));
    if (el !== v) return;
    await v.requestPictureInPicture();
    if (el !== v) { void document.exitPictureInPicture().catch(() => {}); return; }
    act('togglemicrophone', () => { if (callLive()) muteCall(); else if (roomLive()) void muteRoom(); });
    act('hangup', () => { if (callLive()) hangUp(); else if (roomLive()) leaveRoom(); });
    follow(); put('open');
  } catch { if (el === v) { pipClose(); put('no'); } }
}
