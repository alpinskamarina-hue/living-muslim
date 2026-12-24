// Helper (not an API function): the text of a Word .docx, a zip with word/document.xml inside.
import { inflateRawSync } from 'node:zlib';

/** Plain text, or '' when the file cannot be read. */
export function docxText(buf, max = 8_000_000) {
  try {
    let e = -1;
    for (let i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) return '';
    let p = buf.readUInt32LE(e + 16);
    for (let k = buf.readUInt16LE(e + 10); k > 0 && buf.readUInt32LE(p) === 0x02014b50; k--) {
      const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
      if (buf.toString('utf8', p + 46, p + 46 + nl) === 'word/document.xml') {
        const from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(from, from + size);
        const xml = (how === 0 ? raw : inflateRawSync(raw, { maxOutputLength: max })).toString('utf8');
        return xml.replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>|<w:br[^>]*>/g, '\n').replace(/<[^>]+>/g, '')
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
      }
      p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    }
  } catch { /* broken file */ }
  return '';
}
