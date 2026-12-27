// Recording a voice message: the chats of circles, study, posts and «Штаб» share it (moved out of CircleChat.tsx 26.12.2026).
import { useEffect, useRef, useState } from 'react';
import { _t } from '../i18n';
import { logError } from '../errlog';

/** m:ss */
export const clockOf = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** The microphone came later than this: the phone was asking for permission. */
const ASKED_MS = 1200;

/** Hold the mic to record, release to send, slide left to cancel. A short tap records hands-free with buttons. */
export function useRecorder(onDone: (blob: Blob, sec: number, bars: number[]) => void, max = 60) {
  const relRef = useRef<(lost: boolean) => void>(() => {});
  const [rec, setRec] = useState<null | { start: number; locked: boolean }>(null);
  const [sec, setSec] = useState(0);
  const [msg, setMsg] = useState('');
  const r = useRef<{ mr?: MediaRecorder; stream?: MediaStream; gone?: boolean; levels: number[]; cancel: boolean; ctx?: AudioContext; timer?: number; down: number; up: boolean; busy?: boolean; /** when the sound began */ t0: number; /** somebody pressed «stop», or the time ran out */ asked?: boolean; awake?: { release: () => Promise<void> } | null }>({ levels: [], cancel: false, down: 0, up: false, t0: 0 });
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

  const cleanup = () => {
    const x = r.current;
    clearInterval(x.timer);
    x.stream?.getTracks().forEach((t) => t.stop());
    x.ctx?.close().catch(() => {});
    x.awake?.release().catch(() => {});
    x.mr = undefined; x.stream = undefined; x.ctx = undefined; x.awake = null; x.busy = false;
    setRec(null); setSec(0);
  };

  // leaving the chat turns the microphone off
  useEffect(() => { r.current.gone = false; return () => { const x = r.current; x.gone = true; x.cancel = true; if (x.mr && x.mr.state !== 'inactive') x.mr.stop(); }; }, []);

  const start = async (clientX = 0) => {
    const x = r.current;
    if (x.busy) return;
    x.busy = true;
    x.down = Date.now(); x.up = false; x.cancel = false; x.asked = false; x.levels = [];
    // its own list: two recorders once wrote into a shared one, and such a file has no beginning and plays nowhere
    const chunks: Blob[] = [];
    const off = () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', lost); window.removeEventListener('pointerdown', lost, true); window.removeEventListener('pointermove', move); window.removeEventListener('contextmenu', noMenu, true); };
    const up = () => { off(); relRef.current(false); };
    // the phone took the finger away (its own menu, a permission question): that is not «send», keep recording with buttons
    const lost = () => { off(); relRef.current(true); };
    const move = (e: PointerEvent) => { if (clientX && e.clientX - clientX < -120 && x.mr && !x.up) { x.cancel = true; up(); } };
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', lost); window.addEventListener('pointermove', move); window.addEventListener('contextmenu', noMenu, true);
    setMsg('');
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { off(); x.busy = false; setMsg(_t("Нет доступа к микрофону. Разреши его в настройках браузера")); return; }
    if (x.gone) { off(); x.busy = false; stream.getTracks().forEach((t) => t.stop()); return; } // the chat was left meanwhile
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    // An iPhone asks «Allow the microphone?» again after a minute without recording. Its window takes the finger, and the
    // page is often not told: the recording then waited for a finger that was gone, and the next touch cut it short.
    // So after a wait that long, or when a new touch begins, the recording goes on hands-free with buttons.
    if (Date.now() - x.down > ASKED_MS) { off(); x.up = true; } else if (!x.up) window.addEventListener('pointerdown', lost, true);
    const mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
    x.mr = mr; x.stream = stream;
    // a long message must not end because the screen went dark
    (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((w) => { if (x.mr === mr) x.awake = w; else void w.release().catch(() => {}); }, () => {});
    const t0 = x.t0 = Date.now();
    let an: AnalyserNode | null = null;
    try {
      const ctx = new AudioContext();
      an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      x.ctx = ctx;
    } catch { /* no levels: a plain wave is drawn */ }
    const buf = new Uint8Array(256);
    x.timer = window.setInterval(() => {
      if (an) {
        an.getByteTimeDomainData(buf);
        let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2;
        x.levels.push(Math.sqrt(s / buf.length));
      }
      const t = (Date.now() - t0) / 1000;
      setSec(Math.floor(t));
      if (t >= max) stop(false);
    }, 100);
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      const dur = (Date.now() - t0) / 1000;
      const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' });
      const lv = x.levels;
      const top = lv.reduce((a, v) => Math.max(a, v), 0.02);
      const bars = Array.from({ length: 28 }, (_, i) => {
        const part = lv.slice(Math.floor((i * lv.length) / 28), Math.floor(((i + 1) * lv.length) / 28));
        return Math.round(Math.min(1, part.reduce((a, v) => Math.max(a, v), 0) / top) * 9);
      });
      const cancel = x.cancel, cut = !x.asked && !cancel;
      cleanup();
      if (cut) logError(`voice: recording cut by the phone after ${Math.round(dur)} s`, 'recorder');
      if (!cancel && dur >= 1 && blob.size > 200) onDone(blob, Math.min(max, dur), bars);
      else if (cut) setMsg(_t("Телефон прервал запись. Нажми на микрофон ещё раз"));
      else if (!cancel) setMsg(_t("Слишком коротко. Удерживай кнопку и говори"));
    };
    mr.start(250);
    // released before the microphone was ready: a tap, so keep recording hands-free
    setRec({ start: x.down, locked: x.up });
  };

  const stop = (cancel: boolean) => {
    const x = r.current;
    x.cancel = cancel; x.asked = true;
    if (x.mr && x.mr.state !== 'inactive') x.mr.stop(); else cleanup();
  };

  /** Finger up on the mic: a short press (or less than a second of sound: the microphone
   *  of an iPhone wakes slowly) keeps recording with buttons, a long one sends. `lost`: the phone cut the touch. */
  const release = (lost = false) => {
    const x = r.current;
    x.up = true;
    if (!x.mr) return;
    if (x.cancel) stop(true);
    else if (lost || Date.now() - x.down < 350 || Date.now() - x.t0 < 1000) setRec((v) => (v ? { ...v, locked: true } : v));
    else if (!rec?.locked) stop(false);
  };
  relRef.current = release;

  return { supported, rec, sec, msg, setMsg, start, stop, release };
}
