// A video from the gallery for a chat (24.12.2026). Phones film 60–200 MB a minute and a message holds 5 MB, so the
// phone itself makes the video smaller before sending (WebCodecs through mediabunny, loaded only when a video is sent).
// A small video is only repacked, without losing quality; either way the place where it was filmed is not sent along.

/** Longest video in a chat, seconds: longer ones would be too blurry in 5 MB. */
export const CHAT_VIDEO_SEC = 60;

export const isVideo = (f: { type?: string; mime?: string; name: string }) => /^video\//i.test(f.type || f.mime || '') || /\.(mp4|m4v|mov|webm|3gp|mkv)$/i.test(f.name);

export interface ChatVideo { blob: Blob; name: string; thumb: string; w: number; h: number; sec: number }

/** The video ready to send in at most `max` bytes, or why not: 'long' (over `secs`), 'novideo' (this phone cannot read or shrink it), 'cancel'. */
export async function shrinkVideo(f: File, max: number, onProg?: (x: number) => void, signal?: AbortSignal, secs = CHAT_VIDEO_SEC): Promise<ChatVideo | 'long' | 'novideo' | 'cancel'> {
  const m = await import('./chatVideoShrink').catch(() => null);
  return m ? m.shrink(f, max, onProg, signal, secs) : 'novideo';
}
