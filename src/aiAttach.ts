// 📎 in the assistant's chat: a photo (gallery or camera) or a document the assistant looks at with the question.
// Photos are shrunk on the phone (JPEG, longest side 1280 px). Documents are turned into text on the phone
// (PDF, Word .docx, TXT and other plain text), so only text goes to the server. Nothing is stored there.
import { loadPdf } from './bookFile';

export interface AiAttach {
  kind: 'img' | 'doc';
  name: string;
  /** img: base64 JPEG for the model (kept only while the app is open, not in the saved chat). */
  data?: string;
  /** img: a small preview (data URL) that stays in the saved chat. */
  thumb?: string;
  /** doc: the text for the model (kept only while the app is open). */
  text?: string;
  /** doc: pages (PDF) and whether the text was cut to fit. */
  pages?: number; cut?: boolean;
}

export const ATTACH_ACCEPT = 'image/*,.pdf,.txt,.md,.csv,.json,.docx,.rtf,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** How much document text goes with one question (about 10–12 pages of a book). */
const DOC_CHARS = 30000;

export const isImage = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name);
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const isDocx = (f: File) => /\.docx$/i.test(f.name) || f.type.includes('wordprocessingml');
const isText = (f: File) => f.type.startsWith('text/') || /\.(txt|md|csv|json|rtf)$/i.test(f.name);
export const isBookLike = (f: File) => isPdf(f) || /\.txt$/i.test(f.name);

async function toJpeg(src: Blob, max: number, q: number): Promise<string> {
  const url = URL.createObjectURL(src);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // transparent PNGs get a white page, not black
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(url); }
}

async function pdfText(f: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await loadPdf();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
  let text = '';
  try {
    for (let p = 1; p <= doc.numPages && text.length < DOC_CHARS + 2000; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      text += `\n[стр. ${p}]\n` + tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('');
    }
    return { text, pages: doc.numPages };
  } finally { await doc.destroy(); }
}

/** The text of a Word .docx: it is a zip, the text is in word/document.xml. */
async function docxText(f: File): Promise<string> {
  const buf = new Uint8Array(await f.arrayBuffer());
  const dv = new DataView(buf.buffer);
  // End of central directory → central directory → the entry word/document.xml.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), comment = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    if (name === 'word/document.xml') {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const raw = buf.subarray(start, start + size);
      let xml: string;
      if (method === 0) xml = dec.decode(raw);
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        xml = await new Response(s).text();
      } else throw new Error('zip');
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    }
    p += 46 + nameLen + extra + comment;
  }
  throw new Error('zip');
}

/** Reads what the person picked. Throws 'type', 'read', 'empty' (a scanned PDF without text) or 'big'. */
export async function readAttachment(f: File): Promise<AiAttach> {
  const name = f.name || 'file';
  if (isImage(f)) {
    if (f.size > 30e6) throw new Error('big');
    try {
      const full = await toJpeg(f, 1280, 0.8);
      const thumb = await toJpeg(f, 240, 0.7);
      return { kind: 'img', name, data: full.split(',')[1], thumb };
    } catch { throw new Error('read'); }
  }
  if (f.size > 25e6) throw new Error('big');
  let text = '', pages: number | undefined;
  try {
    if (isPdf(f)) ({ text, pages } = await pdfText(f));
    else if (isDocx(f)) text = await docxText(f);
    else if (isText(f)) text = await f.text();
    else throw new Error('type');
  } catch (e) { throw new Error((e as Error).message === 'type' ? 'type' : 'read'); }
  text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.replace(/\[стр\. \d+\]/g, '').trim().length < 20) throw new Error('empty');
  const cut = text.length > DOC_CHARS;
  return { kind: 'doc', name, text: cut ? text.slice(0, DOC_CHARS) : text, pages, cut };
}

/** At most this many photos and files go with one question. */
export const MAX_ATTACH = 5;
/** All documents of one question together get about this much text. */
const DOCS_TOTAL = 60000;

/** The API content of a question with attachments. Without its data (an old chat after a reload) only a note. */
export function attachBlocks(list: AiAttach[], question: string): unknown[] {
  const q = question.trim();
  const out: unknown[] = [];
  const notes: string[] = [];
  const docs = list.filter((a) => a.kind === 'doc' && a.text).length;
  const per = docs > 1 ? Math.floor(DOCS_TOTAL / docs) : DOC_CHARS;
  for (const a of list) {
    if (a.kind === 'img') {
      if (a.data) out.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: a.data } });
      else notes.push(`a photo (${a.name})`);
      continue;
    }
    if (!a.text) { notes.push(`a document (${a.name})`); continue; }
    const cut = a.cut || a.text.length > per;
    const head = `<document name="${a.name.replace(/"/g, "'")}"${a.pages ? ` pages="${a.pages}"` : ''}${cut ? ' cut="only the beginning is here"' : ''}>`;
    out.push({ type: 'text', text: `${head}\n${a.text.slice(0, per)}\n</document>` });
  }
  const note = notes.length ? `[Earlier the person sent here: ${notes.join(', ')}; you no longer see ${notes.length > 1 ? 'them' : 'it'}.]\n` : '';
  const empty = list.length > 1
    ? '[The person sent these without a question: say briefly what you see and how you can help with it in the app.]'
    : list[0]?.kind === 'img'
      ? '[The person sent this photo without a question: say briefly what you see and how you can help with it in the app.]'
      : '[The person attached this document without a question: say in two or three sentences what it is and how you can help.]';
  out.push({ type: 'text', text: `${note}${q || (out.length ? empty : '')}`.trim() || '…' });
  return out;
}
