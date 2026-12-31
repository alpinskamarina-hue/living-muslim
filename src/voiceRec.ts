// Recording the owner's voice for a server that turns it into text: the helpers (also components/AuthorVoice.tsx) and a hook.
import { useEffect, useRef, useState } from 'react';

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function pickMime() {
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return opts.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) || '';
}
export const toB64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });

/** One recording: start → stop (done gets the sound) or drop (thrown away). It stops by itself after max seconds. */
export function useRec(max: number, done: (b64: string, mime: string) => void) {
  const [on, setOn] = useState(false);
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef(0);
  const use = useRef(false); // false: thrown away, or the screen is closed
  const live = useRef(true);
  const busy = useRef(false);
  const cb = useRef(done);
  cb.current = done;
  const end = (keep: boolean) => { use.current = keep; if (rec.current?.state === 'recording') rec.current.stop(); };
  useEffect(() => { live.current = true; return () => { live.current = false; end(false); }; }, []);
  const start = async () => {
    if (busy.current || rec.current?.state === 'recording') return;
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErr('Здесь запись не работает. Нажми «Написать текстом».'); return; }
    busy.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!live.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const mime = pickMime(), chunks: Blob[] = [], t0 = Date.now();
      const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = async () => {
        clearInterval(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (!live.current) return;
        setOn(false);
        if (!use.current) return;
        const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' });
        if (Date.now() - t0 < 3000 || !blob.size) { setErr('Слишком коротко. Нажми и скажи хотя бы пару предложений.'); return; }
        cb.current(await toB64(blob), blob.type);
      };
      rec.current = r; use.current = true;
      r.start(1000); setSec(0); setOn(true);
      timer.current = window.setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); setSec(s); if (s >= max) end(true); }, 500);
    } catch { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); } finally { busy.current = false; }
  };
  return { on, sec, err, start, stop: () => end(true), drop: () => end(false) };
}
