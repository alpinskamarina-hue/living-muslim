// Plays a voice message on any phone. Android records WebM/Opus; Safari often refuses that file in an <audio> tag
// (WebKit bug 245428), though its decoder can read it, so there the sound is unpacked to WAV first.
// 24.12.2026: Karina (iPhone) could not hear messages recorded on Android.

/** Safari and every browser on iPhone / iPad: they all run WebKit. */
export function isWebKit(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android|Edg\//.test(ua);
}
const foreign = (mime: string) => /webm|ogg/i.test(mime);

/** 16-bit mono WAV. */
export function wavOf(pcm: Float32Array, rate: number): Blob {
  const dv = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([dv.buffer], { type: 'audio/wav' });
}

async function toWav(blob: Blob): Promise<Blob> {
  const W = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const Ctx = W.OfflineAudioContext ?? W.webkitOfflineAudioContext;
  if (!Ctx) throw new Error('no decoder');
  let ctx: OfflineAudioContext;
  // 20 minutes unpacked are a lot for a phone's memory: a long message is unpacked at a lower rate
  try { ctx = new Ctx(1, 1, blob.size > 500_000 ? 16000 : 24000); } catch { ctx = new Ctx(1, 1, 44100); } // older Safari takes only the usual rates
  const bytes = await blob.arrayBuffer();
  const buf = await new Promise<AudioBuffer>((res, rej) => {
    const p = ctx.decodeAudioData(bytes, res, rej); // old Safari has no promise form
    p?.catch?.(rej);
  });
  if (!buf.length) throw new Error('empty');
  if (buf.numberOfChannels === 1) return wavOf(buf.getChannelData(0), buf.sampleRate);
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels; }
  return wavOf(out, buf.sampleRate);
}

let SILENT = '';
/** Call right inside the tap: iPhone lets an element play later only if it was started by the finger. */
export function unlock(el: HTMLAudioElement) {
  SILENT ||= URL.createObjectURL(wavOf(new Float32Array(800), 8000));
  el.src = SILENT;
  el.play().catch(() => { /* the real sound replaces it */ });
}

/** True once the sound really moves; false when this phone can't play the file (an error, or nothing for 3 s). */
function tryPlay(el: HTMLAudioElement, url: string): Promise<boolean> {
  return new Promise((res) => {
    const done = (ok: boolean) => { clearTimeout(t); el.removeEventListener('timeupdate', move); el.removeEventListener('ended', end); el.removeEventListener('error', bad); el.removeEventListener('pause', stop); res(ok); };
    const move = () => { if (el.currentTime > 0) done(true); };
    const end = () => done(true);
    const bad = () => done(false);
    const stop = () => { if (!el.error) done(true); }; // paused by the person: not a failure
    const t = setTimeout(() => done(false), 3000);
    el.src = url;
    el.addEventListener('timeupdate', move); el.addEventListener('ended', end); el.addEventListener('error', bad);
    el.play().then(() => el.addEventListener('pause', stop), bad);
  });
}

/** Loads the message into `el` and plays it, trying the file itself and its unpacked copy. False: neither works here. */
export async function playVoice(el: HTMLAudioElement, blob: Blob, alive: () => boolean): Promise<boolean> {
  const raw = async () => blob;
  const ways = isWebKit() && foreign(blob.type) ? [() => toWav(blob), raw] : [raw, () => toWav(blob)];
  for (const way of ways) {
    let b: Blob;
    try { b = await way(); } catch { continue; }
    if (!alive()) return true;
    const url = URL.createObjectURL(b);
    if (await tryPlay(el, url)) return true;
    URL.revokeObjectURL(url);
    if (!alive()) return true;
  }
  return false;
}
