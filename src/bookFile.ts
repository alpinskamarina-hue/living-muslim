// Adding a book file (PDF, EPUB or TXT) to the shelf in Практика → Книги. Used by the Books screen and the assistant's 📎.
// The file itself stays on this phone (IndexedDB); only its title, page count and chapter list go into the state.
// An EPUB is kept as its plain text and read like a TXT.
import type * as PdfJs from 'pdfjs-dist';
import type { BookChapter, BookMeta } from './types';
import { uid } from './store';
import { dayKey } from './dates';
import { getFile, putFile } from './idb';
import { openZip } from './zip';
import { _t } from './i18n';

// The PDF reader is heavy: it is downloaded only when a PDF is added or opened.
let pdfLib: Promise<typeof PdfJs> | null = null;
export function loadPdf() {
  pdfLib ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.js?worker&inline')]).then(([lib, W]) => {
    lib.GlobalWorkerOptions.workerPort = new W.default();
    return lib;
  });
  return pdfLib;
}

/** A text book's «page» in the reader. */
export const PAGE_CHARS = 1800;

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const isEpub = (f: File) => f.type === 'application/epub+zip' || /\.epub$/i.test(f.name);
export const isBookFile = (f: File) => isPdf(f) || isEpub(f) || f.type.startsWith('text/') || /\.txt$/i.test(f.name);

// ───── Chapters ─────

const HEAD = /^\s*((глава|chapter|часть|part|раздел|книга|book|урок|lesson)\s+([0-9ivxlcdm]+|[а-яёa-z-]+)\b.{0,90}|(пролог|эпилог|введение|предисловие|заключение|prologue|epilogue|introduction|preface|conclusion|foreword|afterword))\s*$/i;

/** Fixed parts when a book has no table of contents and no «Глава …» headings. */
function parts(pages: number, per: number): BookChapter[] {
  const out: BookChapter[] = [];
  for (let p = 1, n = 1; p <= pages; p += per, n++) out.push({ t: _t("Часть {0} (стр. {1}–{2})", n, p, Math.min(pages, p + per - 1)), p });
  return out;
}

/** Keeps the list sane: sorted, one chapter per start, at least 2 and at most 150. */
function tidy(list: BookChapter[]): BookChapter[] {
  const seen = new Set<number>();
  const out = list.filter((c) => c.t.trim()).sort((a, b) => (a.s ?? a.p) - (b.s ?? b.p))
    .filter((c) => { const k = c.s ?? c.p; if (seen.has(k)) return false; seen.add(k); return true; })
    .map((c) => ({ ...c, t: c.t.replace(/\s+/g, ' ').trim().slice(0, 120) }));
  return out.length >= 2 ? out.slice(0, 150) : [];
}

/** Where reading a book is now: step 0 open, 1 chapters (page n of `of`), 2 save on the phone. */
export interface ReadStep { step: number; n?: number; of?: number }

async function pdfChapters(doc: PdfJs.PDFDocumentProxy, on?: (s: ReadStep) => void): Promise<BookChapter[]> {
  // 1) The PDF's own table of contents.
  try {
    const outline = await doc.getOutline();
    if (outline?.length) {
      let items = outline;
      if (items.length < 3 && items.some((i) => (i.items?.length ?? 0) >= 3)) items = items.flatMap((i) => (i.items?.length ? i.items : [i]));
      const out: BookChapter[] = [];
      for (const it of items.slice(0, 200)) {
        try {
          const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
          if (!dest?.length) continue;
          const ref = dest[0];
          const idx = typeof ref === 'number' ? ref : await doc.getPageIndex(ref);
          out.push({ t: it.title, p: idx + 1 });
        } catch { /* a broken link: skip */ }
      }
      const t = tidy(out);
      if (t.length >= 2) return t;
    }
  } catch { /* no outline */ }
  // 2) Pages that start with «Глава 3», «Chapter IV», «Введение»…
  const found: BookChapter[] = [];
  const max = Math.min(doc.numPages, 1500);
  for (let p = 1; p <= max; p++) {
    try {
      const tc = await (await doc.getPage(p)).getTextContent();
      const lines = tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 4);
      const h = lines.find((l) => HEAD.test(l));
      if (h) found.push({ t: h, p });
    } catch { /* */ }
    if (on && (p % 4 === 0 || p === max)) on({ step: 1, n: p, of: max });
  }
  const t = tidy(found);
  if (t.length >= 2) return t;
  // 3) Parts of 20 pages.
  return doc.numPages > 25 ? parts(doc.numPages, 20) : [{ t: _t("Вся книга"), p: 1 }];
}

function textChapters(text: string): BookChapter[] {
  const found: BookChapter[] = [];
  const re = /^.*$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const line = m[0].replace(/^#+\s*/, '');
    if (line.length < 100 && (HEAD.test(line) || /^#{1,2}\s+\S/.test(m[0]))) found.push({ t: line.trim(), p: Math.floor(m.index / PAGE_CHARS) + 1, s: m.index });
    if (m[0] === '') re.lastIndex++;
  }
  const t = tidy(found);
  if (t.length >= 2) return t;
  const per = 25000, out: BookChapter[] = [];
  if (text.length <= per * 1.4) return [{ t: _t("Весь текст"), p: 1, s: 0 }];
  for (let s = 0, n = 1; s < text.length; s += per, n++) out.push({ t: _t("Часть {0}", n), p: Math.floor(s / PAGE_CHARS) + 1, s });
  return out;
}

// ───── EPUB ─────

const xmlDoc = (s: string, type: DOMParserSupportedType = 'application/xml') => new DOMParser().parseFromString(s, type);
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
function join(base: string, href: string) {
  const parts = (base + href.split('#')[0]).split('/');
  const out: string[] = [];
  for (const x of parts) { if (x === '..') out.pop(); else if (x !== '.') out.push(x); }
  return out.join('/');
}
const BLOCK = /^(p|div|h[1-6]|li|blockquote|section|article|tr|br|pre|dd|dt|figcaption)$/i;
function htmlText(node: Node): string {
  let out = '';
  node.childNodes.forEach((n) => {
    if (n.nodeType === 3) out += (n.textContent ?? '').replace(/\s+/g, ' ');
    else if (n.nodeType === 1) {
      const tag = (n as Element).tagName;
      if (/^(script|style|head)$/i.test(tag)) return;
      const inner = htmlText(n);
      out += BLOCK.test(tag) ? `\n${inner.trim()}\n` : inner;
    }
  });
  return out;
}

/** An EPUB as plain text with its chapters (from its table of contents, else one per file of the book). */
async function readEpub(f: File): Promise<{ title: string; text: string; chapters: BookChapter[] }> {
  const zip = openZip(new Uint8Array(await f.arrayBuffer()));
  const container = await zip.text('META-INF/container.xml');
  const opfPath = container ? xmlDoc(container).querySelector('rootfile')?.getAttribute('full-path') : zip.names.find((n) => n.endsWith('.opf'));
  const opfXml = opfPath ? await zip.text(opfPath) : null;
  if (!opfPath || !opfXml) throw new Error('read');
  const opf = xmlDoc(opfXml);
  const base = dirOf(opfPath);
  const title = opf.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim() || '';
  const manifest = new Map<string, { href: string; type: string; props: string }>();
  for (const it of Array.from(opf.getElementsByTagNameNS('*', 'item'))) manifest.set(it.getAttribute('id') ?? '', { href: join(base, it.getAttribute('href') ?? ''), type: it.getAttribute('media-type') ?? '', props: it.getAttribute('properties') ?? '' });
  const spine = Array.from(opf.getElementsByTagNameNS('*', 'itemref')).map((r) => manifest.get(r.getAttribute('idref') ?? '')?.href).filter((x): x is string => Boolean(x));

  // Table of contents: EPUB 3 nav, else EPUB 2 toc.ncx. file → first label in it.
  const labels = new Map<string, string>();
  try {
    const nav = [...manifest.values()].find((m) => m.props.includes('nav'));
    const ncx = [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
    if (nav) {
      const d = xmlDoc((await zip.text(nav.href)) ?? '', 'text/html');
      const toc = d.querySelector('nav[epub\\:type="toc"], nav') ?? d;
      toc.querySelectorAll('a[href]').forEach((a) => { const h = join(dirOf(nav.href), a.getAttribute('href')!); if (!labels.has(h)) labels.set(h, a.textContent?.trim() ?? ''); });
    } else if (ncx) {
      const d = xmlDoc((await zip.text(ncx.href)) ?? '');
      Array.from(d.getElementsByTagNameNS('*', 'navPoint')).forEach((np) => {
        const src = np.getElementsByTagNameNS('*', 'content')[0]?.getAttribute('src');
        const label = np.getElementsByTagNameNS('*', 'text')[0]?.textContent?.trim();
        if (src && label) { const h = join(dirOf(ncx.href), src); if (!labels.has(h)) labels.set(h, label); }
      });
    }
  } catch { /* no toc */ }

  let text = '';
  const chapters: BookChapter[] = [];
  let n = 0;
  for (const href of spine) {
    const html = await zip.text(href);
    if (!html) continue;
    const d = xmlDoc(html, 'text/html');
    const body = htmlText(d.body ?? d.documentElement).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
    if (!body) continue;
    const label = labels.get(href);
    const head = d.querySelector('h1, h2, h3')?.textContent?.trim();
    // A real chapter: in the table of contents, or a long file. Covers, copyright pages and the like join the text only.
    if ((label && body.length > 400) || body.length > 3000) {
      n++;
      chapters.push({ t: label || head || _t("Часть {0}", n), p: Math.floor(text.length / PAGE_CHARS) + 1, s: text.length });
    }
    text += body + '\n\n';
  }
  if (text.trim().length < 20) throw new Error('empty');
  return { title, text, chapters: tidy(chapters).length >= 2 ? tidy(chapters) : textChapters(text) };
}

/** Reads the file, keeps it on the phone and returns its shelf entry. Throws 'type', 'read' or 'empty'. */
export async function readBook(f: File, on?: (s: ReadStep) => void): Promise<BookMeta> {
  if (!isBookFile(f)) throw new Error('type');
  const id = uid();
  const kind: BookMeta['kind'] = isPdf(f) ? 'pdf' : isEpub(f) ? 'epub' : 'txt';
  let pages = 1, title = '', chapters: BookChapter[] = [];
  try {
    if (kind === 'pdf') {
      on?.({ step: 0 });
      const pdfjs = await loadPdf();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      pages = doc.numPages;
      on?.({ step: 1, n: 0, of: pages });
      chapters = await pdfChapters(doc, on);
      await doc.destroy();
      on?.({ step: 2 });
      await putFile(id, f);
    } else if (kind === 'epub') {
      on?.({ step: 0 });
      const e = await readEpub(f);
      title = e.title; chapters = e.chapters;
      pages = Math.max(1, Math.ceil(e.text.length / PAGE_CHARS));
      on?.({ step: 2 });
      await putFile(id, new Blob([e.text], { type: 'text/plain' }));
    } else {
      const text = await f.text();
      pages = Math.max(1, Math.ceil(text.length / PAGE_CHARS));
      chapters = textChapters(text);
      await putFile(id, f);
    }
  } catch (e) { throw new Error((e as Error).message === 'empty' ? 'empty' : 'read'); }
  return { id, title: title || f.name.replace(/\.(pdf|txt|epub)$/i, '') || _t("Книга"), kind, pages, page: 1, addedAt: dayKey(new Date()), chapters };
}

/** Finds chapters for a book added before chapters existed. */
export async function chaptersOf(b: BookMeta): Promise<BookChapter[]> {
  const blob = await getFile(b.id);
  if (!blob) throw new Error('missing');
  if (b.kind === 'pdf') {
    const pdfjs = await loadPdf();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    try { return await pdfChapters(doc); } finally { await doc.destroy(); }
  }
  return textChapters(await blob.text());
}

/** The text of one chapter for the retelling, with «[стр. N]» marks so quotes can point to a page. */
export async function chapterText(b: BookMeta, i: number, max = 82000): Promise<{ text: string; cut: boolean }> {
  const ch = b.chapters ?? [];
  const c = ch[i];
  if (!c) throw new Error('missing');
  const blob = await getFile(b.id);
  if (!blob) throw new Error('missing');
  let text = '';
  if (b.kind === 'pdf') {
    const pdfjs = await loadPdf();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    try {
      const end = Math.min(doc.numPages, (ch[i + 1]?.p ?? doc.numPages + 1) - 1, c.p + 80);
      for (let p = c.p; p <= Math.max(c.p, end) && text.length < max + 2000; p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        text += `\n[стр. ${p}]\n` + tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('');
      }
    } finally { await doc.destroy(); }
  } else {
    const all = await blob.text();
    const s = c.s ?? (c.p - 1) * PAGE_CHARS;
    const e = ch[i + 1] ? (ch[i + 1].s ?? (ch[i + 1].p - 1) * PAGE_CHARS) : all.length;
    let k = s;
    while (k < e && text.length < max + 2000) {
      const page = Math.floor(k / PAGE_CHARS) + 1;
      const to = Math.min(e, page * PAGE_CHARS);
      text += `\n[стр. ${page}]\n` + all.slice(k, to);
      k = to;
    }
  }
  text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return { text: text.slice(0, max), cut: text.length > max };
}

// ───── Reading mode: a PDF page as paragraphs and headings ─────
export interface FlowBlock { t: string; h?: boolean }
interface Line { t: string; x: number; y: number; end: number; size: number }
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const PAGE_NUM = /^\s*[-–—]?\s*(\d{1,4}|[ivxlc]{1,6})\s*[-–—]?\s*$/i;

/** Rebuilds the text of a PDF page into paragraphs: lines are grouped by height, a paragraph starts after a gap,
 *  an indent or a short line that ends a sentence; bigger lines become headings; words cut with «-» are joined. */
export async function pdfPageFlow(page: PdfJs.PDFPageProxy): Promise<{ blocks: FlowBlock[]; box: [number, number, number, number] | null }> {
  const tc = await page.getTextContent();
  const vp = page.getViewport({ scale: 1 });
  const lines: Line[] = [];
  let cur: Line | null = null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    const [, , c, d, e, f] = it.transform as number[];
    const size = Math.hypot(c, d) || it.height || 10;
    if (it.str.trim()) {
      const [ax, ay] = vp.convertToViewportPoint(e, f);
      const [bx, by] = vp.convertToViewportPoint(e + it.width, f + size);
      x0 = Math.min(x0, ax, bx); x1 = Math.max(x1, ax, bx); y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
    }
    if (!it.str) { if (it.hasEOL && cur) cur = null; continue; }
    if (cur && Math.abs(f - cur.y) < size * 0.5) {
      const gap = e - cur.end;
      if (gap > size * 0.15 && !cur.t.endsWith(' ') && !it.str.startsWith(' ')) cur.t += ' ';
      cur.t += it.str;
      cur.end = Math.max(cur.end, e + it.width);
      cur.size = Math.max(cur.size, size);
    } else {
      cur = { t: it.str, x: e, y: f, end: e + it.width, size };
      lines.push(cur);
    }
    if (it.hasEOL) cur = null;
  }
  const clean = lines.map((l) => ({ ...l, t: l.t.replace(/\s+/g, ' ').trim() })).filter((l) => l.t && !PAGE_NUM.test(l.t));
  if (!clean.length) return { blocks: [], box: null };
  const body = median(clean.map((l) => l.size));
  const gaps = clean.slice(1).map((l, i) => clean[i].y - l.y).filter((g) => g > 0 && g < body * 3);
  const lead = median(gaps) || body * 1.3;
  const left = median(clean.filter((l) => l.size <= body * 1.1).map((l) => l.x));
  const right = Math.max(...clean.map((l) => l.end));
  const blocks: FlowBlock[] = [];
  let prev: Line | null = null;
  for (const l of clean) {
    const head = l.size >= body * 1.18 && l.t.length < 140;
    const last = blocks[blocks.length - 1];
    let fresh = !prev || !last || head !== !!last.h;
    if (!fresh && prev) {
      const gap = prev.y - l.y;
      fresh = gap > lead * 1.45 || gap < -body // a new column or a jump back up
        || (!head && l.x > left + body * 0.9 && l.x < left + body * 6) // first-line indent
        || (!head && prev.end < right - body * 4 && /[.!?:;…»"”)]$/.test(prev.t)); // short last line of a paragraph
    }
    if (fresh) blocks.push({ t: l.t, ...(head ? { h: true } : {}) });
    else if (/[a-zа-яё][-\u2010\u00ad]$/i.test(last.t) && /^[a-zа-яё]/.test(l.t)) last.t = last.t.slice(0, -1) + l.t;
    else last.t += ' ' + l.t;
    prev = l;
  }
  const pad = 10;
  const box: [number, number, number, number] | null = x1 > x0
    ? [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(vp.width, x1 + pad), Math.min(vp.height, y1 + pad)] : null;
  return { blocks, box };
}

/** Reading mode for a text book: the page's slice, cut at whole words, in paragraphs. */
export function textPageFlow(all: string, page: number): FlowBlock[] {
  const cutAt = (k: number) => { if (k <= 0) return 0; if (k >= all.length) return all.length; const m = /\s/.exec(all.slice(k, k + 60)); return m ? k + m.index : k; };
  const s = cutAt((page - 1) * PAGE_CHARS), e = cutAt(page * PAGE_CHARS);
  const part = all.slice(s, e);
  // Hard-wrapped text (paragraphs between empty lines): join the lines; otherwise every line is a paragraph.
  const wrapped = (part.match(/\n[ \t]*\n/g)?.length ?? 0) * 4 < (part.match(/\n/g)?.length ?? 0) && /\n[ \t]*\n/.test(part);
  return part.split(wrapped ? /\n[ \t]*\n/ : /\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
    .map((t) => (t.length < 100 && (HEAD.test(t) || /^#{1,3}\s+\S/.test(t)) ? { t: t.replace(/^#+\s*/, ''), h: true } : { t }));
}

// ───── Search in the reader ─────
export interface Hit { page: number; before: string; match: string; after: string }
const findIn = (text: string, q: string, page: number, out: Hit[], max: number) => {
  const low = text.toLowerCase(), ql = q.toLowerCase();
  for (let k = low.indexOf(ql); k >= 0 && out.length < max; k = low.indexOf(ql, k + ql.length)) {
    out.push({ page, before: k > 50 ? text.slice(k - 50, k).replace(/^\S*\s/, '…') : text.slice(0, k), match: text.slice(k, k + q.length), after: text.slice(k + q.length, k + q.length + 60).replace(/\s\S*$/, '…') });
  }
};
/** Finds a word or phrase in the whole book; onProgress gets the hits so far and how far the search got (0…1). */
export async function searchBook(src: { doc?: PdfJs.PDFDocumentProxy | null; text?: string | null }, q: string,
  onProgress: (hits: Hit[], done: number) => void, stop: () => boolean, max = 100): Promise<Hit[]> {
  const out: Hit[] = [];
  q = q.trim();
  if (q.length < 2) return out;
  if (src.text != null) {
    const t = src.text;
    const low = t.toLowerCase(), ql = q.toLowerCase();
    for (let k = low.indexOf(ql); k >= 0 && out.length < max; k = low.indexOf(ql, k + ql.length)) {
      const s = Math.max(0, k - 50);
      out.push({ page: Math.floor(k / PAGE_CHARS) + 1, before: s > 0 ? t.slice(s, k).replace(/\s+/g, ' ').replace(/^\S*\s/, '…') : t.slice(0, k).replace(/\s+/g, ' '), match: t.slice(k, k + q.length), after: t.slice(k + q.length, k + q.length + 60).replace(/\s+/g, ' ').replace(/\s\S*$/, '…') });
    }
    onProgress(out, 1);
    return out;
  }
  const doc = src.doc;
  if (!doc) return out;
  for (let p = 1; p <= doc.numPages && out.length < max; p++) {
    if (stop()) return out;
    const tc = await (await doc.getPage(p)).getTextContent();
    const text = tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? ' ' : '') : '')).join('').replace(/\s+/g, ' ').replace(/([a-zа-яё])[-‐­] (?=[a-zа-яё])/gi, '$1');
    findIn(text, q, p, out, max);
    if (p % 8 === 0 || p === doc.numPages) onProgress([...out], p / doc.numPages);
  }
  return out;
}
