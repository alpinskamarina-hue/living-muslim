// A tiny zip reader for .docx and .epub (both are zip files). Uses the browser's DecompressionStream.

export interface ZipFile { names: string[]; read: (name: string) => Promise<Uint8Array | null>; text: (name: string) => Promise<string | null> }

export function openZip(buf: Uint8Array): ZipFile {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // End of central directory → central directory → entries.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const map = new Map<string, { method: number; size: number; local: number }>();
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    map.set(dec.decode(buf.subarray(p + 46, p + 46 + nameLen)), { method, size, local });
    p += 46 + nameLen + extra + comment;
  }
  const read = async (name: string) => {
    const e = map.get(name) ?? map.get(decodeURIComponent(name));
    if (!e) return null;
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const raw = buf.subarray(start, start + e.size);
    if (e.method === 0) return raw;
    if (e.method === 8 && typeof DecompressionStream !== 'undefined') {
      const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(s).arrayBuffer());
    }
    throw new Error('zip');
  };
  return { names: [...map.keys()], read, text: async (n) => { const b = await read(n); return b ? dec.decode(b) : null; } };
}
