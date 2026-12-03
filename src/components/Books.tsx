import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import type * as PdfJs from 'pdfjs-dist';
import type { AppState, BookGenre, BookMeta, Mark } from '../types';
import { addDays, dayKey } from '../dates';
import { deleteFile, getFile } from '../idb';
import { PAGE_CHARS, isBookFile, loadPdf, readBook } from '../bookFile';
import { SUMMARY_BOOKS, useSummaries } from '../summaries';
import { SummaryBook } from './Summaries';
import { AiBook, chapterGoal } from './BookAi';
import { ProGate } from './Plan';
import { limitOf } from '../plan';
import { _t, _tj, isEn } from '../i18n';
import { track } from '../usage';

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
}

type Filter = 'all' | 'plain' | 'ai';
const GENRES: { id: BookGenre; label: () => string }[] = [
  { id: 'self', label: () => _t("Саморазвитие") },
  { id: 'tech', label: () => _t("Техническая") },
  { id: 'biz', label: () => _t("Бизнес") },
  { id: 'islam', label: () => _t("Исламская") },
  { id: 'fiction', label: () => _t("Художественная") },
];

/** After a file is picked: «Обычная книга» or «С пересказом ИИ», what kind of book, and a goal. */
function AddSheet({ meta, onAdd, onCancel }: { meta: BookMeta; onAdd: (m: BookMeta, goal: boolean) => void; onCancel: () => void }) {
  const [mode, setMode] = useState<'plain' | 'ai'>('plain');
  const [genre, setGenre] = useState<BookGenre>('self');
  const [goal, setGoal] = useState(false);
  const n = meta.chapters?.length ?? 0;
  const due = addDays(dayKey(new Date()), n + 2).split('-').reverse().slice(0, 2).join('.');
  return (
    <>
      <div className="dim" onClick={onCancel} />
      <div className="sheet bk-add" role="dialog" aria-label={_t("Добавление книги")}>
        <div className="grab" />
        <div className="bk-file"><span>📄</span><div><b>{meta.title}</b><small>{_tj("{0} · стр.: {1}{2}", meta.kind.toUpperCase(), meta.pages, n > 1 ? _t(" · нашёл глав: {0}", n) : '')}</small></div></div>
        <p className="bk-h">{_t("Как читать эту книгу?")}</p>
        <button type="button" className={`bk-mode${mode === 'plain' ? ' on' : ''}`} aria-pressed={mode === 'plain'} onClick={() => setMode('plain')}>
          <span className="bk-ic">📖</span><span><b>{_t("Обычная книга")}</b><small>{_t("Просто читать как есть. Для исламских книг, хадисов, тафсира: текст без изменений.")}</small></span><i />
        </button>
        <button type="button" className={`bk-mode ai${mode === 'ai' ? ' on' : ''}`} aria-pressed={mode === 'ai'} onClick={() => setMode('ai')}>
          <span className="bk-ic">✨</span><span><b>{_t("С пересказом ИИ")}</b><small>{_t("По главам: пересказ своими словами, главная мысль, ключевые пункты и цитаты. Оригинал всегда под рукой.")}</small></span><i />
        </button>
        {mode === 'ai' && (
          <>
            <p className="bk-h">{_t("Что это за книга?")}</p>
            <div className="bk-chips">{GENRES.map((g) => <button type="button" key={g.id} aria-pressed={genre === g.id} onClick={() => setGenre(g.id)}>{g.label()}</button>)}</div>
            {genre === 'islam' && <p className="bk-small">{_t("ИИ может неточно передать религиозный смысл. Для исламских книг советуем «Обычную книгу» или сверять пересказ с оригиналом.")}</p>}
          </>
        )}
        {n > 1 && (
          <label className="bk-goal">
            <span><b>{_t("Сделать целью «Прочитать книгу»")}</b><small>{_tj("Глав: {0} · по одной в день → до {1}", n, due)}</small></span>
            <span className="switch"><input type="checkbox" checked={goal} onChange={(e) => setGoal(e.target.checked)} /><span /></span>
          </label>
        )}
        <button type="button" className="pri-btn bk-go" onClick={() => onAdd({ ...meta, mode, ...(mode === 'ai' ? { genre } : {}) }, goal)}>{_t("Положить на полку")}</button>
      </div>
    </>
  );
}

export function Books({ state, update, habitName, onExit, onFinish }: Props) {
  const books = state.books ?? [];
  const [open, setOpen] = useState<{ id: string; page?: number; back?: boolean } | null>(null);
  const [aiOpen, setAiOpen] = useState<string | null>(null);
  const [aiCh, setAiCh] = useState<number | null>(null);
  const [sumBook, setSumBook] = useState<string | null>(null);
  const [adding, setAdding] = useState<BookMeta | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const summaries = useSummaries();
  const sumBooks = isEn ? [] : Object.keys(SUMMARY_BOOKS).filter((k) => summaries.some((s) => s.book === k));
  const [busy, setBusy] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const patchBook = (id: string, patch: Partial<BookMeta>) =>
    update((s) => ({ ...s, books: (s.books ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)) }));

  const add = async (f: File) => {
    if (!isBookFile(f)) { setBusy(_t("Можно добавить PDF, EPUB или TXT.")); return; }
    setBusy(_t("Добавляю книгу и ищу главы…"));
    try {
      setAdding(await readBook(f));
      setBusy('');
    } catch (e) {
      setBusy((e as Error).message === 'empty' ? _t("В этой книге нет текста.") : _t("Не получилось открыть файл. Возможно, он защищён паролем или повреждён."));
    }
  };
  const confirmAdd = (meta: BookMeta, goal: boolean) => {
    const g = goal ? chapterGoal(meta, dayKey(new Date())) : null;
    const m = g ? { ...meta, goalId: g.id } : meta;
    update((s) => ({ ...s, books: [...(s.books ?? []), m], ...(g ? { goals: [...(s.goals ?? []), g] } : {}) }));
    track('books', meta.mode === 'ai' ? 'book_add_ai' : 'book_add');
    if (g) track('books', 'goal_add');
    setAdding(null);
    if (meta.mode === 'ai') setAiOpen(meta.id);
  };
  const cancelAdd = () => { if (adding) void deleteFile(adding.id); setAdding(null); };

  const remove = async (b: BookMeta) => {
    await deleteFile(b.id);
    update((s) => ({ ...s, books: (s.books ?? []).filter((x) => x.id !== b.id) }));
  };
  const openBook = (b: BookMeta) => (b.mode === 'ai' ? setAiOpen(b.id) : setOpen({ id: b.id }));

  if (sumBook)
    return (
      <SummaryBook book={sumBook} chapters={summaries.filter((s) => s.book === sumBook)} state={state} update={update}
        habitName={habitName} onClose={() => setSumBook(null)} onFinish={(m) => { onFinish(m); setSumBook(null); onExit(); }} />
    );

  const reading = open && books.find((b) => b.id === open.id);
  if (open && reading)
    return (
      <Reader
        key={`${open.id}:${open.page ?? ''}`}
        book={open.page ? { ...reading, page: open.page } : reading}
        habitName={open.back ? undefined : habitName}
        onPage={(p) => { if (!open.back) patchBook(open.id, { page: p }); }}
        onNote={(text, page) => {
          const b = books.find((x) => x.id === open.id);
          patchBook(open.id, { notes: [...(b?.notes ?? []), { date: dayKey(new Date()), page, text }] });
        }}
        onClose={() => setOpen(null)}
        onFinish={(m) => { onFinish(m); setOpen(null); onExit(); }}
      />
    );

  const aiBook = aiOpen && books.find((b) => b.id === aiOpen);
  if (aiBook)
    return (
      <AiBook book={aiBook} state={state} update={update} habitName={habitName} open={aiCh} setOpen={setAiCh} onClose={() => { setAiOpen(null); setAiCh(null); }}
        onOriginal={(page) => setOpen({ id: aiBook.id, page, back: true })} onFinish={(m) => { onFinish(m); setAiOpen(null); setAiCh(null); onExit(); }} />
    );

  const shown = books.filter((b) => filter === 'all' || (filter === 'ai' ? b.mode === 'ai' : b.mode !== 'ai'));
  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onExit} aria-label={_t("Выйти")}><Ic e="✕" /></button>
        <div><b>{_t("Мои книги")}</b><small>{habitName ?? _t("Читать самому или с пересказом ИИ")}</small></div>
      </div>
      <div className="q-list">
        {books.length > 0 && (
          <div className="bk-seg">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{_t("Все")}</button>
            <button type="button" aria-pressed={filter === 'plain'} onClick={() => setFilter('plain')}>{_t("Обычные")}</button>
            <button type="button" aria-pressed={filter === 'ai'} onClick={() => setFilter('ai')}>{_t("С пересказом")}</button>
          </div>
        )}
        {books.length >= limitOf('books') ? <ProGate k="books" have={books.length} /> : (
          <button type="button" className="upload" onClick={() => input.current?.click()}>
            <b>{_t("+ Добавить книгу")}</b>
            <small>{_t("PDF, EPUB или TXT с телефона")}</small>
          </button>
        )}
        <input ref={input} type="file" accept=".pdf,.txt,.epub,application/pdf,text/plain,application/epub+zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); e.target.value = ''; }} />
        {busy && <p className="q-msg">{busy}</p>}
        {books.length === 0 && !busy && <p className="q-msg">{_t("Свои книги в PDF, EPUB или TXT хранятся только на этом устройстве. Обычную книгу ИИ не видит.")}</p>}
        {shown.map((b) => {
          const ai = b.mode === 'ai';
          const nCh = b.chapters?.length ?? 0;
          const done = b.read?.length ?? 0;
          const made = Object.keys(b.ai ?? {}).length;
          const pct = ai ? Math.round((done / Math.max(1, nCh)) * 100) : Math.round(((b.page - 1) / Math.max(1, b.pages - 1)) * 100);
          return (
            <div className="book" key={b.id}>
              <button type="button" className="book-main" onClick={() => openBook(b)}>
                <span className={`cover${ai ? ' ai-cover' : ''}`}>{b.title.slice(0, 1).toUpperCase()}</span>
                <span className="q-t">
                  <b>{b.title}</b>
                  <small>{ai ? _tj("глава {0} из {1} · пересказов: {2}", Math.min(nCh, done + 1), nCh, made) : _tj("стр. {0} из {1} · {2}", b.page, b.pages, b.kind.toUpperCase())}</small>
                  <span className={`bk-tag${ai ? ' ai' : ''}`}>{ai ? _t("✨ С пересказом") : _t("📖 Обычная")}</span>
                  <span className={`bar${ai ? ' ai' : ''}`}><i style={{ width: `${pct}%` }} /></span>
                </span>
              </button>
              <button type="button" className="hg-act" onClick={() => setMenu(menu === b.id ? null : b.id)} aria-label={_t("Ещё")}>⋯</button>
              {menu === b.id && (
                <div className="bk-menu">
                  {ai
                    ? <button type="button" onClick={() => { patchBook(b.id, { mode: 'plain' }); setMenu(null); }}>{_t("📖 Читать без ИИ")}</button>
                    : <button type="button" onClick={() => { patchBook(b.id, { mode: 'ai', genre: b.genre ?? 'self' }); setMenu(null); setAiOpen(b.id); }}>{_t("✨ Сделать пересказ")}</button>}
                  {ai && <button type="button" onClick={() => { setMenu(null); setOpen({ id: b.id }); }}>{_t("Открыть оригинал")}</button>}
                  <button type="button" className="danger" onClick={() => { setMenu(null); void remove(b); }}>{_t("Убрать с полки")}</button>
                </div>
              )}
            </div>
          );
        })}
        {sumBooks.length > 0 && <p className="bk-h">{_t("Готовые пересказы")}</p>}
        {sumBooks.map((k) => {
          const ch = summaries.filter((s) => s.book === k);
          const done = ch.filter((s) => state.summaryRead?.includes(`${s.book}:${s.n}`)).length;
          return (
            <div className="book" key={k}>
              <button type="button" className="book-main" onClick={() => setSumBook(k)}>
                <span className="cover sum-cover">{_t("А")}</span>
                <span className="q-t">
                  <b>{SUMMARY_BOOKS[k].title}</b>
                  <small>{_tj("{0} · глав: {1}", SUMMARY_BOOKS[k].author, ch.length)}</small>
                  <span className="bar"><i style={{ width: `${(done / Math.max(1, ch.length)) * 100}%` }} /></span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {adding && <AddSheet meta={adding} onAdd={confirmAdd} onCancel={cancelAdd} />}
    </div>
  );
}

function Reader({ book, habitName, onPage, onNote, onClose, onFinish }: {
  book: BookMeta; habitName?: string; onPage: (p: number) => void; onNote: (t: string, p: number) => void;
  onClose: () => void; onFinish: (m: Mark) => void;
}) {
  const [page, setPage] = useState(book.page);
  const [startPage] = useState(book.page);
  const [doc, setDoc] = useState<PdfJs.PDFDocumentProxy | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [finish, setFinish] = useState(false);
  const [note, setNote] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    let d: PdfJs.PDFDocumentProxy | null = null;
    (async () => {
      try {
        const blob = await getFile(book.id);
        if (!blob) throw new Error('missing');
        if (book.kind === 'pdf') {
          const pdfjs = await loadPdf();
          d = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
          if (alive) setDoc(d);
        } else if (alive) setText(await blob.text());
      } catch {
        if (alive) setErr(_t("Файл не найден на этом устройстве. Добавь книгу заново."));
      }
    })();
    return () => { alive = false; d?.destroy(); };
  }, [book.id, book.kind]);

  useEffect(() => {
    if (!doc || !canvas.current || !wrap.current) return;
    let cancelled = false;
    let task: ReturnType<PdfJs.PDFPageProxy['render']> | null = null;
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const scale = (wrap.current!.clientWidth - 8) / base.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = p.getViewport({ scale: scale * dpr });
      const c = canvas.current!;
      c.width = vp.width;
      c.height = vp.height;
      c.style.width = `${vp.width / dpr}px`;
      c.style.height = `${vp.height / dpr}px`;
      task = p.render({ canvasContext: c.getContext('2d')!, viewport: vp });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page]);

  const go = (p: number) => {
    const n = Math.min(book.pages, Math.max(1, p));
    setPage(n);
    onPage(n);
    wrap.current?.scrollTo({ top: 0 });
  };

  const chunk = text ? text.slice((page - 1) * PAGE_CHARS, page * PAGE_CHARS) : '';
  const read = Math.max(0, page - startPage);

  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={_t("К полке")}>‹</button>
        <div><b>{book.title}</b><small>{_tj("стр. {0} из {1}", page, book.pages)}</small></div>
        <button type="button" className="done-btn" onClick={() => setFinish(true)}>{_t("Закончить")}</button>
      </div>
      <div className="b-read" ref={wrap}>
        {err && <p className="q-msg">{err}</p>}
        {book.kind === 'pdf' ? <canvas ref={canvas} /> : <div className="txt-page">{chunk}</div>}
      </div>
      <div className="b-nav">
        <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} aria-label={_t("Назад")}>‹</button>
        <input type="range" min={1} max={book.pages} value={page} onChange={(e) => go(Number(e.target.value))} aria-label={_t("Страница")} />
        <button type="button" onClick={() => go(page + 1)} disabled={page >= book.pages} aria-label={_t("Вперёд")}>›</button>
      </div>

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
