// The CV as a PDF made on the phone (02.01.2027): the sites of employers ask for a file. Nothing goes to a server; the library and the
// letters (Noto Sans cut to Latin and Cyrillic, public/cv-font) are loaded at the tap.
export interface CvHead { name: string; line: string }
const bytes = (f: string) => fetch(`/cv-font/${f}.ttf`).then((r) => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); });

export async function cvPdf(text: string, head: CvHead): Promise<Uint8Array> {
  const [{ PDFDocument, rgb }, kit, a, b] = await Promise.all([import('pdf-lib'), import('@pdf-lib/fontkit'), bytes('400Regular'), bytes('600SemiBold')]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(kit.default);
  const reg = await doc.embedFont(a), bold = await doc.embedFont(b), has = new Set(reg.getCharacterSet());
  const W = 595, H = 842, M = 54, ink = rgb(0.13, 0.13, 0.13), grey = rgb(0.38, 0.38, 0.38);
  let page = doc.addPage([W, H]), y = H - M;
  // a letter the font does not have (an emoji, Arabic) would come out as an empty box
  const clean = (s: string) => [...s.normalize('NFC').replace(/[\t\u00a0]/g, ' ')].filter((c) => has.has(c.codePointAt(0)!)).join('');
  const put = (s: string, size: number, font = reg, color = ink, pad = 0) => {
    const row = (t: string) => { if (y - size < M) { page = doc.addPage([W, H]); y = H - M; } y -= size; page.drawText(t, { x: M + pad, y, size, font, color }); y -= size * 0.45; };
    let line = '';
    for (let w of clean(s).split(' ').filter(Boolean)) {
      const wide = (t: string) => font.widthOfTextAtSize(t, size) > W - 2 * M - pad;
      if (line && wide(`${line} ${w}`)) { row(line); line = ''; }
      while (wide(w)) { let n = w.length - 1; while (n > 1 && wide(w.slice(0, n))) n--; row(w.slice(0, n)); w = w.slice(n); } // a long link
      line = line ? `${line} ${w}` : w;
    }
    if (line) row(line);
  };
  if (head.name) put(head.name, 20, bold);
  if (head.line) put(head.line, 10, reg, grey);
  if (head.name || head.line) y -= 8;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const s = raw.trim();
    if (!s) { y -= 6; continue; }
    const title = s.length < 50 && /\p{L}/u.test(s) && (s === s.toUpperCase() || /^[^.:]+:$/.test(s)), li = /^[-•*–]\s+/.test(s);
    if (title) { y -= 5; put(s.replace(/:$/, ''), 12, bold); } else put(li ? `• ${s.replace(/^[-•*–]\s+/, '')}` : s, 10.5, reg, ink, li ? 8 : 0);
  }
  doc.setTitle(head.name ? `CV ${head.name}` : 'CV'); doc.setProducer('Living Muslim');
  return doc.save();
}

/** «CV_Timur_Karimov.pdf» */
export const cvName = (name: string) => `CV${name ? `_${name.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '')}` : ''}.pdf`;
/** To the files of the phone: an iPhone keeps a file only through its own sheet, the others download it. */
export async function giveFile(data: Uint8Array, name: string, ios: boolean): Promise<void> {
  const f = new File([data as BlobPart], name, { type: 'application/pdf' });
  if (ios && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  const u = URL.createObjectURL(f), a = document.createElement('a');
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
