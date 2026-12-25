// The heavy half of src/chatVideo.ts: loaded only when somebody sends a video.
import { BlobSource, BufferTarget, CanvasSink, Conversion, Input, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, WEBM, canEncodeAudio, canEncodeVideo, type InputVideoTrack } from 'mediabunny';
import { CHAT_VIDEO_SEC, type ChatVideo } from './chatVideo';
import { picUrl } from './pic';

const AUDIO = 64_000; // bits per second

/** The video ready to send in at most `max` bytes, or why not: 'long', 'novideo' (this phone cannot read or shrink it), 'cancel'. */
export async function shrink(f: File, max: number, onProg?: (x: number) => void, signal?: AbortSignal, secs = CHAT_VIDEO_SEC): Promise<ChatVideo | 'long' | 'novideo' | 'cancel'> {
  const input = new Input({ source: new BlobSource(f), formats: [MP4, QTFF, WEBM, MATROSKA] });
  const off = () => !!signal?.aborted;
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v) return 'novideo';
    const sound = await input.getPrimaryAudioTrack();
    const sec = await input.computeDuration();
    if (sec > secs + 1) return 'long';
    const w0 = await v.getDisplayWidth(), h0 = await v.getDisplayHeight();
    const codec = (await v.getCodec());
    const thumb = await preview(v).catch(() => '');
    // H.264 plays on every phone; the others only where it cannot be made
    const to = (await canEncodeVideo('avc')) ? 'avc' as const : (await canEncodeVideo('vp9')) ? 'vp9' as const : 'vp8' as const;
    const aac = await canEncodeAudio('aac');
    let room = max * 0.92;
    for (let pass = 0; pass < 3; pass++) {
      if (off()) return 'cancel';
      const copy = pass === 0 && f.size <= max * 0.98 && codec === 'avc';
      const vbps = Math.min(1_800_000, Math.floor((room * 8) / Math.max(1, sec)) - (sound ? AUDIO * 1.1 : 0));
      const side = vbps > 1_000_000 ? 1280 : vbps > 350_000 ? 854 : 640;
      const k = Math.min(1, side / Math.max(w0, h0));
      const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
      const w = copy ? w0 : even(w0), h = copy ? h0 : even(h0);
      const target = new BufferTarget();
      const conv = await Conversion.init({
        input, tracks: 'primary', tags: {}, showWarnings: false,
        output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }),
        video: copy ? {} : { codec: to, width: w, height: h, fit: 'fill', bitrate: Math.max(150_000, Math.round(vbps)) },
        audio: copy || !aac ? {} : { codec: 'aac', bitrate: AUDIO },
      });
      // never send a video that silently lost its picture or its sound
      const kept = conv.utilizedTracks.map((t) => t.type);
      if (!conv.isValid || !kept.includes('video') || (sound && !kept.includes('audio'))) return 'novideo';
      const stop = () => { void conv.cancel().catch(() => {}); };
      signal?.addEventListener('abort', stop, { once: true });
      conv.onProgress = (x) => onProg?.(x);
      try { await conv.execute(); } catch (e) {
        if (off()) return 'cancel';
        if (copy) continue; // could not repack it as it is: make it anew
        throw e;
      } finally { signal?.removeEventListener('abort', stop); }
      if (off()) return 'cancel';
      const buf = target.buffer;
      if (buf && buf.byteLength <= max) return { blob: new Blob([buf], { type: 'video/mp4' }), name: `${f.name.replace(/\.[^.]+$/, '') || 'video'}.mp4`, thumb, w, h, sec };
      if (buf && !copy) room *= (max / buf.byteLength) * 0.9; // the encoder went over: ask for less
    }
    return 'novideo';
  } catch { return off() ? 'cancel' : 'novideo'; } finally { input.dispose(); }
}

/** One early frame, tiny: every message list carries it. */
async function preview(v: InputVideoTrack): Promise<string> {
  const w = await v.getDisplayWidth(), h = await v.getDisplayHeight(), k = 160 / Math.max(w, h);
  const sink = new CanvasSink(v, { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), fit: 'fill' });
  const at = await v.getFirstTimestamp();
  const r = (await sink.getCanvas(at + 0.3)) ?? (await sink.getCanvas(at));
  if (!r) return '';
  const c = document.createElement('canvas');
  c.width = r.canvas.width; c.height = r.canvas.height;
  c.getContext('2d')!.drawImage(r.canvas, 0, 0);
  return picUrl(c, 0.5);
}
