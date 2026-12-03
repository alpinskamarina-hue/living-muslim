// Практика → Книги: the reader. «Режим чтения» shows the page as real text (the PDF page is rebuilt into paragraphs),
// with the size, background, font and spacing the person chose; «Крупный режим» is for older readers.
// «Как в книге» shows the PDF page itself, without its empty margins, with zoom.
import { useEffect, useRef, useState } from 'react';
import type * as PdfJs from 'pdfjs-dist';
import type { BookMeta, Mark } from '../types';
import { getFile } from '../idb';
import { PAGE_CHARS, loadPdf, pdfPageFlow, textPageFlow, type FlowBlock } from '../bookFile';
import { _t, _tj } from '../i18n';

type Theme = 'white' | 'sepia' | 'night' | 'contrast';
type Font = 'serif' | 'sans' | 'big';
type Space = 'tight' | 'normal' | 'wide';
interface Prefs { size: number; theme: Theme; font: Font; space: Space; big: boolean; view: 'flow' | 'page'; crop: boolean }
const DEF: Prefs = { size: 20, theme: 'sepia', font: 'serif', space: 'normal', big: false, view: 'flow', crop: true };
const KEY = 'lm.reader';
const MIN = 14, MAX = 36;

function loadPrefs(): Prefs {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEF; }
}
function savePrefs(p: Prefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ } }

const THEMES: { id: Theme; label: () => string }[] = [
  { id: 'white', label: () => _t("Белый") },
  { id: 'sepia', label: () => _t("Сепия") },
  { id: 'night', label: () => _t("Ночь") },
  { id: 'contrast', label: () => _t("Контраст") },
];
const FONTS: { id: Font; label: () => string }[] = [
  { id: 'serif', label: () => _t("С засечками") },
  { id: 'sans', label: () => _t("Без засечек") },
  { id: 'big', label: () => _t("Для слабого зрения") },
];
const SPACES: { id: Space; label: () => string; lh: number }[] = [
  { id: 'tight', label: () => _t("Плотно"), lh: 1.35 },
  { id: 'normal', label: () => _t("Обычно"), lh: 1.6 },
  { id: 'wide', label: () => _t("Просторно"), lh: 1.9 },
];

/** Keeps the screen on while the book is open. */
function useWakeLock() {
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } };
    let lock: Lock | null = null, off = false;
    const get = () => { if (document.visibilityState === 'visible') nav.wakeLock?.request('screen').then((l) => { if (off) void l.release(); else lock = l; }).catch(() => {}); };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { off = true; document.removeEventListener('visibilitychange', get); void lock?.release().catch(() => {}); };
  }, []);
}

const Switch = ({ on, set, label, sub }: { on: boolean; set: (v: boolean) => void; label: string; sub?: string }) => (
  <label className="rd-sw">
    <span><b>{label}</b>{sub && <small>{sub}</small>}</span>
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
  </label>
);

export function Reader({ book, habitName, onPage, onNote, onClose, onFinish }: {
  book: BookMeta; habitName?: string; onPage: (p: number) => void; onNote: (t: string, p: number) => void;
  onClose: () => void; onFinish: (m: Mark) => void;
}) {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [page, setPage] = useState(Math.min(Math.max(1, book.page || 1), book.pages));
  const [startPage] = useState(page);
  const [doc, setDoc] = useState<PdfJs.PDFDocumentProxy | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [flow, setFlow] = useState<{ page: number; blocks: FlowBlock[]; box: [number, number, number, number] | null } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [finish, setFinish] = useState(false);
  const [note, setNote] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useWakeLock();

  const set = (p: Partial<Prefs>) => setPrefs((o) => { const n = { ...o, ...p }; savePrefs(n); return n; });
  const isPdf = book.kind === 'pdf';
  const view = isPdf ? prefs.view : 'flow';

  // The file: a PDF document, or the text of a TXT/EPUB.
  useEffect(() => {
    let alive = true;
    let d: PdfJs.PDFDocumentProxy | null = null;
    (async () => {
      try {
        const blob = await getFile(book.id);
        if (!blob) throw new Error('missing');
        if (isPdf) {
          const pdfjs = await loadPdf();
          d = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
          if (alive) setDoc(d);
        } else if (alive) setText(await blob.text());
      } catch {
        if (alive) setErr(_t("Файл не найден на этом устройстве. Добавь книгу заново."));
      }
    })();
    return () => { alive = false; void d?.destroy(); };
  }, [book.id, isPdf]);

  // The page as text (also gives the area with text, to cut the margins in «Как в книге»).
  useEffect(() => {
    let alive = true;
    if (text != null) setFlow({ page, blocks: textPageFlow(text, page), box: null });
    else if (doc) doc.getPage(page).then(pdfPageFlow).then((f) => { if (alive) setFlow({ page, ...f }); }).catch(() => { if (alive) setFlow({ page, blocks: [], box: null }); });
    return () => { alive = false; };
  }, [doc, text, page]);

  // «Как в книге»: the PDF page drawn to the screen's width, margins cut off.
  const box = flow?.page === page ? flow.box : null;
  useEffect(() => {
    if (view !== 'page' || !doc || !canvas.current || !wrap.current) return;
    let cancelled = false;
    let task: ReturnType<PdfJs.PDFPageProxy['render']> | null = null;
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const [cx0, cy0, cx1, cy1] = prefs.crop && box ? box : [0, 0, base.width, base.height];
      const scale = ((wrap.current!.clientWidth - 12) * zoom) / (cx1 - cx0);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const s = scale * dpr;
      const vp = p.getViewport({ scale: s, offsetX: -cx0 * s, offsetY: -cy0 * s });
      const c = canvas.current!;
      c.width = Math.ceil((cx1 - cx0) * s);
      c.height = Math.ceil((cy1 - cy0) * s);
      c.style.width = `${c.width / dpr}px`;
      c.style.height = `${c.height / dpr}px`;
      c.style.transform = '';
      task = p.render({ canvasContext: c.getContext('2d')!, viewport: vp });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page, view, zoom, box, prefs.crop]);

  const go = (p: number) => {
    const n = Math.min(book.pages, Math.max(1, p));
    if (n === page) return;
    setPage(n);
    onPage(n);
    wrap.current?.scrollTo({ top: 0, left: 0 });
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (sheet || finish || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') go(page + 1);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(page - 1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // Gestures: a swipe or a tap at the edge turns the page; two fingers zoom «Как в книге».
  const pts = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; t: number }>());
  const pinch = useRef<{ d: number; s: number } | null>(null);
  const dist = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const down = (e: React.PointerEvent) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: Date.now() });
    if (pts.current.size === 2 && view === 'page') pinch.current = { d: dist(), s: 1 };
  };
  const move = (e: React.PointerEvent) => {
    const p = pts.current.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pinch.current && pts.current.size === 2 && canvas.current) {
      pinch.current.s = Math.min(4 / zoom, Math.max(1 / zoom, dist() / pinch.current.d));
      canvas.current.style.transform = `scale(${pinch.current.s})`;
    }
  };
  const up = (e: React.PointerEvent) => {
    const p = pts.current.get(e.pointerId);
    pts.current.delete(e.pointerId);
    if (pinch.current) {
      if (!pts.current.size) { const z = Math.min(4, Math.max(1, zoom * pinch.current.s)); pinch.current = null; if (Math.abs(z - zoom) > 0.05) setZoom(z); else if (canvas.current) canvas.current.style.transform = ''; }
      return;
    }
    if (!p || e.pointerType === 'mouse' && e.button !== 0) return;
    const dx = p.x - p.x0, dy = p.y - p.y0;
    const zoomed = view === 'page' && zoom > 1.02;
    if (!zoomed && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(page + (dx < 0 ? 1 : -1)); return; }
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - p.t < 400 && !window.getSelection()?.toString()) {
      const w = (e.currentTarget as HTMLElement).clientWidth;
      const x = e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left;
      if (x > w * 0.78) go(page + 1);
      else if (x < w * 0.22) go(page - 1);
    }
  };

  // Where we are: the chapter and about how long until its end.
  const chs = book.chapters ?? [];
  let ci = -1;
  chs.forEach((c, i) => { if (c.p <= page) ci = i; });
  const chapter = ci >= 0 ? chs[ci] : null;
  const chEnd = chs[ci + 1]?.p ?? book.pages + 1;
  const perPage = flow?.page === page && flow.blocks.length ? flow.blocks.reduce((n, b) => n + b.t.length, 0) : PAGE_CHARS;
  const mins = chapter && chs.length > 1 ? Math.max(1, Math.round(((chEnd - page) * perPage) / 1200)) : 0;
  const read = Math.max(0, page - startPage);
  const lh = SPACES.find((s) => s.id === prefs.space)?.lh ?? 1.6;
  const blocks = flow?.page === page ? flow.blocks : null;

  return (
    <div className={`sess light-sess rd rd-${prefs.theme}${prefs.big ? ' rd-bigmode' : ''}`}>
      <div className="sess-top rd-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={_t("К полке")}>‹</button>
        <div><b>{book.title}</b><small>{chapter ? chapter.t : _tj("стр. {0} из {1}", page, book.pages)}</small></div>
        <button type="button" className="rd-aa" onClick={() => setSheet(true)} aria-label={_t("Вид текста")}>Aa</button>
        <button type="button" className="done-btn" onClick={() => setFinish(true)}>{_t("Закончить")}</button>
      </div>

      <div className={`rd-body ${view === 'page' ? 'rd-pageview' : ''}`} ref={wrap}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { pts.current.delete(e.pointerId); pinch.current = null; }}>
        {err && <p className="q-msg">{err}</p>}
        {!err && view === 'flow' && (
          blocks == null ? <div className="rd-wait">{_t("Открываю страницу…")}</div>
            : blocks.length ? (
              <article className={`rd-flow rd-f-${prefs.font}`} style={{ fontSize: prefs.size, lineHeight: lh }}>
                {blocks.map((b, i) => (b.h ? <h3 key={i} dir="auto">{b.t}</h3> : <p key={i} dir="auto">{b.t}</p>))}
              </article>
            ) : (
              <div className="rd-scan">
                <b>{_t("На этой странице нет текста")}</b>
                <p>{isPdf ? _t("Похоже, это картинка или скан. Её можно посмотреть «Как в книге» и увеличить пальцами.") : _t("Пустая страница.")}</p>
                {isPdf && <button type="button" className="pri-btn" onClick={() => set({ view: 'page' })}>{_t("Показать как в книге")}</button>}
              </div>
            )
        )}
        {!err && view === 'page' && <canvas ref={canvas} />}
      </div>

      {view === 'page' && (
        <div className="rd-zoom">
          <button type="button" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))} disabled={zoom <= 1} aria-label={_t("Меньше")}>－</button>
          <button type="button" onClick={() => setZoom(1)} aria-label={_t("По ширине")}>↔</button>
          <button type="button" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} disabled={zoom >= 4} aria-label={_t("Больше")}>＋</button>
        </div>
      )}

      {prefs.big ? (
        <div className="rd-nav rd-nav-big">
          <button type="button" onClick={() => go(page - 1)} disabled={page <= 1}>‹ {_t("Назад")}</button>
          <span>{_tj("стр. {0} из {1}", page, book.pages)}</span>
          <button type="button" className="pri" onClick={() => go(page + 1)} disabled={page >= book.pages}>{_t("Дальше")} ›</button>
        </div>
      ) : (
        <div className="rd-nav">
          <div className="rd-nav-row">
            <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} aria-label={_t("Назад")}>‹</button>
            <input type="range" min={1} max={book.pages} value={page} onChange={(e) => go(Number(e.target.value))} aria-label={_t("Страница")} />
            <button type="button" onClick={() => go(page + 1)} disabled={page >= book.pages} aria-label={_t("Вперёд")}>›</button>
          </div>
          <small>{_tj("стр. {0} из {1}", page, book.pages)}{mins ? ` · ${_tj("≈ {0} мин до конца главы", mins)}` : ''}</small>
        </div>
      )}

      {sheet && (
        <div className="dim rd-dim" onClick={() => setSheet(false)}>
          <div className="rd-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="rd-size">
              <button type="button" onClick={() => set({ size: Math.max(MIN, prefs.size - 2) })} disabled={prefs.size <= MIN} aria-label={_t("Меньше")}>A−</button>
              <div><b style={{ fontSize: Math.min(prefs.size, 30) }}>Aa</b><small>{prefs.size}</small></div>
              <button type="button" onClick={() => set({ size: Math.min(MAX, prefs.size + 2) })} disabled={prefs.size >= MAX} aria-label={_t("Больше")}>A+</button>
            </div>
            <p className="rd-lbl">{_t("Фон")}</p>
            <div className="rd-themes">
              {THEMES.map((t) => (
                <button key={t.id} type="button" className={`rd-th rd-${t.id}${prefs.theme === t.id ? ' on' : ''}`} onClick={() => set({ theme: t.id })}>
                  <i>Aa</i><span>{t.label()}</span>
                </button>
              ))}
            </div>
            <p className="rd-lbl">{_t("Шрифт")}</p>
            <div className="rd-chips">
              {FONTS.map((f) => <button key={f.id} type="button" className={`rd-f-${f.id}${prefs.font === f.id ? ' on' : ''}`} onClick={() => set({ font: f.id })}>{f.label()}</button>)}
            </div>
            <p className="rd-lbl">{_t("Между строк")}</p>
            <div className="rd-chips">
              {SPACES.map((s) => <button key={s.id} type="button" className={prefs.space === s.id ? 'on' : ''} onClick={() => set({ space: s.id })}>{s.label()}</button>)}
            </div>
            <Switch on={prefs.big} label={_t("Крупный режим")} sub={_t("Большой чёткий текст и большие кнопки «Назад» и «Дальше»")}
              set={(v) => set(v ? { big: true, size: Math.max(prefs.size, 28), font: 'big', theme: prefs.theme === 'night' ? 'night' : 'contrast', space: 'wide' } : { big: false })} />
            {isPdf && <Switch on={view === 'page'} label={_t("Как в книге")} sub={_t("Страница PDF как есть: с картинками и таблицами")} set={(v) => { set({ view: v ? 'page' : 'flow' }); setZoom(1); }} />}
            {isPdf && view === 'page' && <Switch on={prefs.crop} label={_t("Убрать пустые поля")} sub={_t("Текст станет крупнее")} set={(v) => set({ crop: v })} />}
            <button type="button" className="pri-btn" onClick={() => setSheet(false)}>{_t("Готово")}</button>
          </div>
        </div>
      )}

      {finish && (
        <div className="finish-sheet">
          <b>{_tj("Прочитано страниц: {0}", read)}</b>
          <p>{_t("Одна мысль, которую стоит запомнить:")}</p>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={_t("Например: начинать с того, каким человеком я хочу стать")} />
          <div className="row2 light">
            {habitName ? (
              <>
                <button type="button" onClick={() => { if (note.trim()) onNote(note.trim(), page); onFinish('min'); }}>{_t("Минимум")}</button>
                <button type="button" className="pri-btn" onClick={() => { if (note.trim()) onNote(note.trim(), page); onFinish('done'); }}>{_t("Сделано")}</button>
              </>
            ) : (
              <button type="button" className="pri-btn" onClick={() => { if (note.trim()) onNote(note.trim(), page); onClose(); }}>{_t("Сохранить")}</button>
            )}
          </div>
          <button type="button" className="link-btn" onClick={() => setFinish(false)}>{_t("Читать дальше")}</button>
        </div>
      )}
    </div>
  );
}
