// Photos leave the phone as WebP where the browser can write it (Chrome, Android, Firefox): the same picture weighs
// less than a JPEG. Safari (iPhone) cannot: canvas quietly returns a PNG there, so it gets a JPEG as before.
// Every phone can show both. Where only JPEG is allowed (nikah, food photo AI), do not use this file.

/** The mime type a data URL really has ('' when it is not one). */
export const mimeOf = (dataUrl: string) => /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? '';

/** Canvas → WebP file, or JPEG when this browser cannot write WebP. */
export async function picBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  const make = (type: string) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  const w = await make('image/webp');
  if (w?.type === 'image/webp') return w;
  const j = await make('image/jpeg');
  if (!j) throw new Error('picture');
  return j;
}

/** The same for a data URL. */
export function picUrl(c: HTMLCanvasElement, q: number): string {
  const w = c.toDataURL('image/webp', q);
  return mimeOf(w) === 'image/webp' ? w : c.toDataURL('image/jpeg', q);
}
