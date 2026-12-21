import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import type { AppState, BookGenre, BookMeta, Mark } from '../types';
import { addDays, dayKey } from '../dates';
import { deleteFile } from '../idb';
import { isBookFile, readBook, type ReadStep } from '../bookFile';
import { SUMMARY_BOOKS, useSummaries } from '../summaries';
import { SummaryBook } from './Summaries';
import { AiBook, chapterGoal } from './BookAi';
import { Reader } from './Reader';
import { ProGate } from './Plan';
import { isOwner, limitOf } from '../plan';
import { booksLib, kbMine, kutubiLoad, type KbBook, kutubiOp, KB_TOPICS, KB_TOPIC, type KbAge, type LibBook } from '../kutubi';
import { AUD_CHIPS, bookKey, Cover, LibCard, LibRow, Shelf, TextSearch, ageOk, audOk, libHay, norm, type AudChip } from './BookShelves';
import { KB_AGES } from '../kutubi';
import { _t, _tj, isEn } from '../i18n';
import { ProgBar, ProgSteps, mb } from './Prog';
import { track } from '../usage';

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  /** On its own page (/books): no ✕. */
  page?: boolean;
  /** Inside the Books mini-app (13.12.2026): no header of its own, a card above the shelf, requests from the app. */
  embed?: boolean;
  above?: React.ReactNode;
  /** Open this book (a chapter of an AI book, or a page), or the file picker (add). k changes with every request. */
  openReq?: { k: number; id?: string; ch?: number; page?: number; add?: boolean };
  /** true while a book is open full-screen (the app hides its own bottom bar). */
  onDepth?: (deep: boolean) => void;
  onChapterDone?: (bookId: string, i: number) => void;
  /** false = the AI is locked (the app shows the pay sheet). */
  gateAi?: () => boolean;
  onSimpler?: (b: BookMeta, t: string, p: number) => void;
  onCard?: (b: BookMeta, t: string, p: number) => void;
  onAsk?: (b: BookMeta, t: string, p: number) => void;
}

type Filter = 'all' | 'reading' | 'want' | 'done';
/** Reading / want to read / finished, by progress. */
export function shelfOf(b: BookMeta): 'reading' | 'want' | 'done' {
  const ai = b.mode === 'ai';
  const n = b.chapters?.length ?? 0;
  if (b.doneAt || (ai ? n > 0 && (b.read?.length ?? 0) >= n : b.pages > 1 && b.page >= b.pages)) return 'done';
  return (ai ? (b.read?.length ?? 0) > 0 : b.page > 1) || Object.keys(b.ai ?? {}).length > 0 ? 'reading' : 'want';
}
const GENRES: { id: BookGenre; label: () => string }[] = [
  { id: 'self', label: () => _t("Саморазвитие") },
  { id: 'tech', label: () => _t("Техническая") },
  { id: 'biz', label: () => _t("Бизнес") },
  { id: 'islam', label: () => _t("Исламская") },
  { id: 'fiction', label: () => _t("Художественная") },
];

const LIB_TYPE: Record<string, string> = { pdf: 'application/pdf', epub: 'application/epub+zip', txt: 'text/plain' };

/** «Библиотека Living Muslim» (Кутуби's shelf «Для всех») and, for the owner, his shelf «Только мне». */
function useLibrary() {
  const [list, setList] = useState<LibBook[]>([]);
  const [mine, setMine] = useState<LibBook[]>([]);
  const [every, setEvery] = useState<LibBook[]>([]); // the owner: every book of Кутуби (both shelves), for the sync
  useEffect(() => {
    void booksLib().then((x) => setList(x ?? []));
    if (isOwner()) void kutubiLoad(365).then((s) => {
      const one = (b: KbBook): LibBook => ({ id: b.id, title: b.title, author: b.author, year: b.year, lang: b.lang, genre: b.genre, about: b.about, url: b.file.url || '', kind: b.file.kind || 'pdf', size: b.file.size || 0, aud: b.aud, topic: b.topic, age: b.age, orig: b.orig, name: b.file.name });
      setMine(kbMine(s).map(one));
      setEvery((s?.books ?? []).filter((b) => b.status === 'ok').map(one));
    }).catch(() => {});
  }, []);
  return { list, mine, every };
}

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

export function Books({ state, update, habitName, onExit, onFinish, page, embed, above, openReq, onDepth, onChapterDone, gateAi, onSimpler, onCard, onAsk }: Props) {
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
  // reading a new book: steps + «страница 148 из 320» (PDF can take a while on a phone)
  const [read, setRead] = useState<ReadStep | null>(null);
  const [readF, setReadF] = useState<{ name: string; size: number }>({ name: '', size: 0 });
  const [libKey, setLibKey] = useState('');
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<AudChip>('all');
  const [age, setAge] = useState<KbAge | ''>('');
  const [view, setView] = useState<'' | 'mine' | string>(''); // '' home, 'mine' my whole shelf, or a theme
  const [card, setCard] = useState<(LibBook & { own?: boolean }) | null>(null);
  const [kidsAsk, setKidsAsk] = useState('');
  const lib = useLibrary();
  // a shared link /books?b=<id> opens the card of that book
  const wantB = useRef(Number(new URLSearchParams(location.search).get('b')) || 0);
  const [libPct, setLibPct] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // The mini-app asks to open a book, a chapter, a page, or the file picker.
  useEffect(() => {
    if (!openReq) return;
    if (openReq.add) { input.current?.click(); return; }
    const b = openReq.id ? books.find((x) => x.id === openReq.id) : undefined;
    if (!b) return;
    if (openReq.page) { setAiOpen(null); setAiCh(null); setOpen({ id: b.id, page: openReq.page }); return; }
    if (b.mode === 'ai') { if (gateAi && !gateAi()) return; setOpen(null); setAiOpen(b.id); setAiCh(openReq.ch ?? null); } else setOpen({ id: b.id });
  }, [openReq?.k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onDepth?.(Boolean(open || aiOpen || sumBook)); }, [Boolean(open), Boolean(aiOpen), Boolean(sumBook)]); // eslint-disable-line react-hooks/exhaustive-deps
  // a shared link …/books?b=<id> opens the card of that book
  useEffect(() => {
    if (!wantB.current) return;
    const m = lib.mine.find((x) => x.id === wantB.current);
    const b = m ? { ...m, own: true } : lib.list.find((x) => x.id === wantB.current);
    if (b) { wantB.current = 0; setCard(b); track('books', 'lib_link'); }
  }, [lib.list, lib.mine]);


  // Кутуби's sorting and the owner's fixes reach the books already on this phone: a book from the library (by id,
  // or by its title before / after cleaning, or its file name) takes the clean title, author, «для кого» and theme (10.12).
  useEffect(() => {
    const src = [...lib.every, ...lib.list];
    if (!src.length || !books.length) return;
    const byId = new Map(src.map((b) => [b.id, b]));
    const byKey = new Map<string, LibBook>();
    for (const b of src) for (const k of [b.title, b.orig, b.name]) { const kk = bookKey(k); if (kk && !byKey.has(kk)) byKey.set(kk, b); }
    const same = (a?: readonly string[], b?: readonly string[]) => (a ?? []).join() === (b ?? []).join();
    const patches = new Map<string, Partial<BookMeta>>();
    for (const m of books) {
      const l = (m.libId && byId.get(m.libId)) || byKey.get(bookKey(m.title));
      if (!l) continue;
      const p: Partial<BookMeta> = {};
      if (m.libId !== l.id) p.libId = l.id;
      if (l.title && m.title !== l.title) p.title = l.title;
      if ((l.author || '') !== (m.author || '')) p.author = l.author || undefined;
      if ((l.topic || undefined) !== (m.topic || undefined)) p.topic = l.topic || undefined;
      if (!same(l.aud, m.aud)) p.aud = l.aud?.length ? l.aud : undefined;
      if (Object.keys(p).length) patches.set(m.id, p);
    }
    if (patches.size) update((s) => ({ ...s, books: (s.books ?? []).map((b) => (patches.has(b.id) ? { ...b, ...patches.get(b.id) } : b)) }));
  }, [lib.every, lib.list, books.length]);

  const patchBook = (id: string, patch: Partial<BookMeta>) =>
    update((s) => ({ ...s, books: (s.books ?? []).map((b) => (b.id === id ? { ...b, ...patch } : b)) }));

  const add = async (f: File) => {
    if (!isBookFile(f)) { setBusy(_t("Можно добавить PDF, EPUB или TXT.")); return; }
    setBusy(_t("Добавляю книгу и ищу главы…"));
    setReadF({ name: f.name.replace(/\.(pdf|txt|epub)$/i, ''), size: f.size }); setRead({ step: 0 });
    try {
      setAdding(await readBook(f, setRead));
      setBusy(''); setRead(null);
    } catch (e) {
      setRead(null);
      setBusy((e as Error).message === 'empty' ? _t("В этой книге нет текста.") : _t("Не получилось открыть файл. Возможно, он защищён паролем или повреждён."));
    }
  };
  // a book of «Библиотека Living Muslim»: download it, then the same sheet as a file from the phone
  const addLib = async (b: LibBook) => {
    if (books.length >= limitOf('books')) { setBusy(_t("На полке уже максимум книг.")); return; }
    setBusy(_tj("Скачиваю «{0}»…", b.title));
    try {
      setLibKey(b.title.trim().toLowerCase()); setLibPct(0);
      const r = await fetch(b.url);
      if (!r.ok) throw new Error(String(r.status));
      // read in parts to show the percent (big PDFs take a while on a phone)
      const total = Number(r.headers.get('content-length')) || b.size || 0;
      const parts: BlobPart[] = []; let got = 0;
      const rd = r.body?.getReader();
      if (rd) {
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          parts.push(value); got += value.length;
          if (total) setLibPct(Math.min(99, Math.round((got / total) * 100)));
        }
      } else parts.push(await r.blob());
      const blob = new Blob(parts);
      if (!blob.size) throw new Error('empty');
      setLibPct(100);
      const f = new File([blob], `${b.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80)}.${b.kind}`, { type: LIB_TYPE[b.kind] || blob.type });
      setBusy(_t("Добавляю книгу и ищу главы…"));
      setReadF({ name: b.title, size: blob.size }); setRead({ step: 0 });
      const meta = await readBook(f, setRead);
      setRead(null);
      setAdding({ ...meta, title: b.title, libId: b.id, ...(b.author ? { author: b.author } : {}), ...(b.topic ? { topic: b.topic } : {}), ...(b.aud?.length ? { aud: b.aud } : {}), ...(b.genre ? { genre: b.genre } : {}) });
      setCard(null);
      setBusy('');
      track('books', 'lib_add');
    } catch {
      setLibKey(''); setLibPct(null); setRead(null);
      setBusy(_t("Не получилось скачать книгу. Проверь интернет и попробуй ещё раз."));
    }
  };
  const confirmAdd = (meta: BookMeta, goal: boolean) => {
    const g = goal ? chapterGoal(meta, dayKey(new Date())) : null;
    const m = g ? { ...meta, goalId: g.id } : meta;
    update((s) => ({ ...s, books: [...(s.books ?? []), m], ...(g ? { goals: [...(s.goals ?? []), g] } : {}) }));
    track('books', meta.mode === 'ai' ? 'book_add_ai' : 'book_add');
    if (g) track('books', 'goal_add');
    setAdding(null);
    setLibKey(''); setLibPct(null);
    setBusy('');
    if (meta.mode === 'ai' && !(gateAi && !gateAi())) setAiOpen(meta.id);
  };
  const cancelAdd = () => { if (adding) void deleteFile(adding.id); setAdding(null); setLibKey(''); setLibPct(null); };

  const remove = async (b: BookMeta) => {
    await deleteFile(b.id);
    update((s) => ({ ...s, books: (s.books ?? []).filter((x) => x.id !== b.id) }));
  };
  const openBook = (b: BookMeta) => { if (b.mode === 'ai') { if (gateAi && !gateAi()) return; setAiOpen(b.id); } else setOpen({ id: b.id }); };

  if (sumBook)
    return (
      <SummaryBook book={sumBook} chapters={summaries.filter((s) => s.book === sumBook)} state={state} update={update}
        habitName={habitName} onClose={() => setSumBook(null)} onFinish={(m) => { onFinish(m); setSumBook(null); if (!embed) onExit(); }} />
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
        onMarks={(marks) => patchBook(open.id, { marks })}
        onClose={() => setOpen(null)}
        onFinish={(m) => { onFinish(m); setOpen(null); if (!embed) onExit(); }}
        onSimpler={onSimpler ? (t, p) => onSimpler(reading, t, p) : undefined}
        onCard={onCard ? (t, p) => onCard(reading, t, p) : undefined}
        onAsk={onAsk ? (t, p) => onAsk(reading, t, p) : undefined}
      />
    );

  const aiBook = aiOpen && books.find((b) => b.id === aiOpen);
  if (aiBook)
    return (
      <AiBook book={aiBook} state={state} update={update} habitName={habitName} open={aiCh} setOpen={setAiCh} onClose={() => { setAiOpen(null); setAiCh(null); }}
        onOriginal={(page) => setOpen({ id: aiBook.id, page, back: true })} onFinish={(m) => { onFinish(m); if (!embed) { setAiOpen(null); setAiCh(null); onExit(); } }}
        onChapterDone={onChapterDone ? (i) => onChapterDone(aiBook.id, i) : undefined} gateAi={gateAi} />
    );

  const shown = books.filter((b) => filter === 'all' || shelfOf(b) === filter);
  const cnt = (f: Filter) => books.filter((b) => shelfOf(b) === f).length;
  const have = new Set(books.map((b) => norm(b.title)));
  const onShelf = (b: { title: string }) => have.has(norm(b.title));
  // a book on the shelf is not repeated below (the one being added stays until it is on the shelf)
  const left = (b: LibBook) => !onShelf(b) || libKey === b.title.trim().toLowerCase();
  const libAll = [...lib.mine.map((b) => ({ ...b, own: true })), ...lib.list.filter((b) => !lib.mine.some((m) => m.id === b.id))];
  const libLeft = libAll.filter(left);
  const nq = norm(q);
  const words = nq.split(' ').filter((w) => w.length > 1);
  const match = (hay: string) => words.length > 0 && words.every((w) => hay.includes(w));
  const myHits = q ? books.filter((b) => match(libHay({ title: b.title, author: b.author, topic: b.topic, aud: b.aud }))) : [];
  const libHits: (LibBook & { own?: boolean })[] = q ? libLeft.filter((b) => match(libHay(b))) : [];
  const forChip: (LibBook & { own?: boolean })[] = chip === 'all' ? [] : libLeft.filter((b) => audOk(b.aud, chip) && (chip !== 'kids' || ageOk(b, age)));
  const myForChip = chip === 'all' ? [] : books.filter((b) => audOk(b.aud, chip));
  const topics = KB_TOPICS.map((t) => [t, libLeft.filter((b) => b.topic === t) as (LibBook & { own?: boolean })[]] as const).filter(([, l]) => l.length);
  const unsorted: (LibBook & { own?: boolean })[] = libLeft.filter((b) => !b.topic);
  // my books sit on the shelves of their themes (✓✓); «Мои книги» on top: what I am reading, then the books without a theme
  const myOf = (t: string) => books.filter((b) => b.topic === t);
  const started = (b: BookMeta) => b.page > 1 || (b.read?.length ?? 0) > 0;
  const myTop = (() => {
    const l = [...books].reverse().filter((b) => started(b) || !b.topic || !(KB_TOPICS as string[]).includes(b.topic));
    return l.length ? l : [...books].reverse();
  })();
  const openLib = (b: LibBook & { own?: boolean }) => setCard(b);
  const readLib = (b: LibBook) => { const m = books.find((x) => norm(x.title) === norm(b.title)); setCard(null); if (m) openBook(m); };
  const myCover = (b: BookMeta) => {
    const ai = b.mode === 'ai';
    const pct = ai ? Math.round(((b.read?.length ?? 0) / Math.max(1, b.chapters?.length ?? 1)) * 100) : Math.round(((b.page - 1) / Math.max(1, b.pages - 1)) * 100);
    return (
      <button type="button" className="bks-it" key={b.id} onClick={() => openBook(b)}>
        <Cover title={b.title} topic={b.topic} ok />
        <b>{b.title}</b>
        <small>{pct > 0 ? (ai ? _tj("глава {0} из {1}", Math.min(b.chapters?.length ?? 0, (b.read?.length ?? 0) + 1), b.chapters?.length ?? 0) : _tj("стр. {0} из {1}", b.page, b.pages)) : _t("не начата")}</small>
      </button>
    );
  };
  const libCover = (b: LibBook & { own?: boolean }) => (
    <button type="button" className="bks-it" key={`${b.own ? 'm' : 'a'}${b.id}`} onClick={() => openLib(b)}>
      <Cover title={b.title} topic={b.topic} />
      <b>{b.title}</b>
      {b.own && <small>{_t("🔒 только тебе")}</small>}
    </button>
  );
  const askKids = async () => {
    setKidsAsk(_t("Кутуби ищет…"));
    const r = await kutubiOp<{ books?: unknown[]; say?: string }>({ act: 'find', q: 'исламские книги для детей: истории пророков, сира для детей, азбука ислама', n: 5 });
    setKidsAsk(r.error ? _t("Не получилось, попробуй позже.") : r.books?.length ? _tj("Нашёл {0}. Открой Штаб → Кутуби, проверь и поставь на полку.", r.books.length) : (r.say || _t("Свободных пока не нашёл.")));
  };
  const back = (t: string) => <button type="button" className="link-btn bks-back" onClick={() => setView('')}>‹ {t}</button>;
  const anyLib = libAll.length > 0;

  return (
    <div className={`sess light-sess${embed ? ' bk-embed' : ''}`}>
      {!embed && (
        <div className="sess-top">
          {!page && <button type="button" className="icon-btn" onClick={onExit} aria-label={_t("Выйти")}><Ic e="✕" /></button>}
          <div><b>{_t("Мои книги")}</b><small>{habitName ?? _t("Читать самому или с пересказом ИИ")}</small></div>
        </div>
      )}
      <div className="q-list">
        {above}
        {(books.length > 0 || anyLib) && (
          <label className="bks-search">
            <span aria-hidden>🔍</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти книгу, автора или тему")} enterKeyHint="search" />
            {q && <button type="button" onClick={() => setQ('')} aria-label={_t("Очистить")}>✕</button>}
          </label>
        )}
        {anyLib && !q && (
          <div className="bks-chips">
            {AUD_CHIPS.map(([k, n]) => <button type="button" key={k} aria-pressed={chip === k} onClick={() => { setChip(k); setView(''); }}>{n()}</button>)}
          </div>
        )}
        {read ? <BookReading f={readF} r={read} /> : libKey && libPct != null && libPct < 100 && busy
          ? <div className="bk-prog"><b>{readF.name || busy}</b><ProgBar frac={libPct / 100} left={_t("скачиваю с полки")} /></div>
          : busy && <p className="q-msg">{busy}</p>}

        {q ? (
          <>
            {myHits.map((b) => (
              <button type="button" key={b.id} className="bks-row" onClick={() => openBook(b)}>
                <Cover title={b.title} topic={b.topic} small ok />
                <span className="bks-rt"><b>{b.title}</b><small>{[b.author, _t("на моей полке")].filter(Boolean).join(' · ')}</small></span>
              </button>
            ))}
            {libHits.map((b) => <LibRow key={`${b.own ? 'm' : 'a'}${b.id}`} b={b} own={b.own} onOpen={() => openLib(b)} />)}
            {!myHits.length && !libHits.length && <p className="q-msg">{_t("По названию, автору и теме ничего нет.")}</p>}
            <TextSearch q={q} books={books} onOpen={(b, p) => setOpen({ id: b.id, page: p })} />
          </>
        ) : chip !== 'all' ? (
          <>
            {chip === 'kids' && (
              <div className="bks-chips sm">
                {KB_AGES.map((a) => <button type="button" key={a} aria-pressed={age === a} onClick={() => setAge(age === a ? '' : a)}>{_tj("{0} лет", a.replace('-', '–'))}</button>)}
              </div>
            )}
            {myForChip.length > 0 && <Shelf title={_t("На моей полке")} n={myForChip.length}>{myForChip.map(myCover)}</Shelf>}
            {forChip.map((b) => <LibRow key={`${b.own ? 'm' : 'a'}${b.id}`} b={b} own={b.own} onOpen={() => openLib(b)} />)}
            {!forChip.length && !myForChip.length && (
              chip === 'kids' ? (
                <div className="bks-empty">
                  <span aria-hidden>🧒</span>
                  <b>{_t("Для детей пока нет книг")}</b>
                  {isOwner()
                    ? <>{kidsAsk ? <small>{kidsAsk}</small> : <button type="button" className="pri-btn" onClick={() => void askKids()}>{_t("Поручить Кутуби найти")}</button>}</>
                    : <small>{_t("Скоро здесь появятся книги для детей.")}</small>}
                </div>
              ) : <p className="q-msg">{_t("Здесь пока нет книг.")}</p>
            )}
          </>
        ) : view === 'mine' ? (
          <>
            {back(_t("Мои книги"))}
            <div className="bk-seg">
              <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{_t("Все")}</button>
              <button type="button" aria-pressed={filter === 'reading'} onClick={() => setFilter('reading')}>{_tj("Читаю · {0}", cnt('reading'))}</button>
              <button type="button" aria-pressed={filter === 'want'} onClick={() => setFilter('want')}>{_tj("Хочу · {0}", cnt('want'))}</button>
              <button type="button" aria-pressed={filter === 'done'} onClick={() => setFilter('done')}>{_tj("Прочитано · {0}", cnt('done'))}</button>
            </div>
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
                  <span className="bk-tags"><span className="bk-ok" title={_t("Книга загружена")}>✓✓</span><span className={`bk-tag${ai ? ' ai' : ''}`}>{ai ? _t("✨ С пересказом") : _t("📖 Обычная")}</span></span>
                  <span className={`bar${ai ? ' ai' : ''}`}><i style={{ width: `${pct}%` }} /></span>
                </span>
              </button>
              <button type="button" className="hg-act" onClick={() => setMenu(menu === b.id ? null : b.id)} aria-label={_t("Ещё")}>⋯</button>
              {menu === b.id && (
                <div className="bk-menu">
                  {ai
                    ? <button type="button" onClick={() => { patchBook(b.id, { mode: 'plain' }); setMenu(null); }}>{_t("📖 Читать без ИИ")}</button>
                    : <button type="button" onClick={() => { setMenu(null); if (gateAi && !gateAi()) return; patchBook(b.id, { mode: 'ai', genre: b.genre ?? 'self' }); setAiOpen(b.id); }}>{_t("✨ Сделать пересказ")}</button>}
                  {ai && <button type="button" onClick={() => { setMenu(null); setOpen({ id: b.id }); }}>{_t("Открыть оригинал")}</button>}
                  <button type="button" className="danger" onClick={() => { setMenu(null); void remove(b); }}>{_t("Убрать с полки")}</button>
                </div>
              )}
            </div>
          );
        })}
          </>
        ) : view ? (
          <>
            {back(view === 'other' ? _t("Разное") : _t(KB_TOPIC[view as keyof typeof KB_TOPIC] ?? ''))}
            {myOf(view).map((b) => (
              <button type="button" key={b.id} className="bks-row" onClick={() => openBook(b)}>
                <Cover title={b.title} topic={b.topic} small ok />
                <span className="bks-rt"><b>{b.title}</b><small>{[b.author, _t("на моей полке")].filter(Boolean).join(' · ')}</small></span>
              </button>
            ))}
            {(view === 'other' ? [...(topics.find(([t]) => t === 'other')?.[1] ?? []), ...unsorted] : topics.find(([t]) => t === view)?.[1] ?? []).map((b) => <LibRow key={`${b.own ? 'm' : 'a'}${b.id}`} b={b} own={b.own} onOpen={() => openLib(b)} />)}
          </>
        ) : (
          <>
            {books.length >= limitOf('books') ? <ProGate k="books" have={books.length} /> : (
              <button type="button" className="upload bks-up" onClick={() => input.current?.click()}>
                <b>{_t("+ Добавить книгу")}</b>
                <small>{_t("PDF, EPUB или TXT с телефона")}</small>
              </button>
            )}
            {books.length > 0 && <Shelf title={_t("Мои книги")} n={books.length} onAll={() => setView('mine')}>{myTop.map(myCover)}</Shelf>}
            {KB_TOPICS.filter((t) => t !== 'other').map((t) => {
              const l = topics.find(([x]) => x === t)?.[1] ?? [];
              const my = myOf(t);
              return my.length + l.length > 0 && <Shelf key={t} title={_t(KB_TOPIC[t])} n={my.length + l.length} onAll={() => setView(t)}>{my.map(myCover)}{l.map(libCover)}</Shelf>;
            })}
            {(unsorted.length > 0 || topics.some(([t]) => t === 'other') || myOf('other').length > 0) && (
              <Shelf title={_t("Разное")} n={unsorted.length + (topics.find(([t]) => t === 'other')?.[1].length ?? 0) + myOf('other').length} onAll={() => setView('other')}>
                {myOf('other').map(myCover)}{[...(topics.find(([t]) => t === 'other')?.[1] ?? []), ...unsorted].map(libCover)}
              </Shelf>
            )}
          </>
        )}
        <input ref={input} type="file" accept=".pdf,.txt,.epub,application/pdf,text/plain,application/epub+zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); e.target.value = ''; }} />
        {!q && chip === 'all' && !view && sumBooks.length > 0 && <p className="bk-h">{_t("Готовые пересказы")}</p>}
        {!q && chip === 'all' && !view && sumBooks.map((k) => {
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
      {card && !adding && (
        <LibCard b={card} all={libAll} onShelf={onShelf(card) && libKey !== card.title.trim().toLowerCase()} busy={Boolean(libKey)} pct={libKey === card.title.trim().toLowerCase() ? libPct : null}
          onPick={() => void addLib(card)} onRead={() => readLib(card)} onOther={(x) => setCard(x)} onClose={() => setCard(null)} />
      )}
      {adding && <AddSheet meta={adding} onAdd={confirmAdd} onCancel={cancelAdd} />}
    </div>
  );
}

/** A book being read: «Файл открыт → Ищу главы (страница N из M) → Ставлю на полку». */
function BookReading({ f, r }: { f: { name: string; size: number }; r: ReadStep }) {
  const pg = r.step === 1 && r.of ? r.n! / r.of : null;
  return (
    <div className="bk-prog" aria-live="polite">
      <b>{f.name}</b>
      {pg != null && <ProgBar frac={pg} left={_t("читаю страницу {0} из {1}", r.n, r.of)} />}
      <ProgSteps steps={[_t("Открываю файл"), _t("Ищу главы"), _t("Ставлю на полку")]} now={r.step}
        sub={{ 0: f.size ? mb(f.size) : '', ...(r.step === 1 && r.of ? { 1: _t("страница {0} из {1}", r.n, r.of) } : {}) }} />
    </div>
  );
}
