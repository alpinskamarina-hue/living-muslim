// «Книги» → a book «С пересказом ИИ»: its chapters, and one chapter retold (Пересказ · Главное · Оригинал).
// A chapter is retold only when the person opens it, so the daily AI questions are not spent on the whole book.
import { ShareBtn } from './SvcShare';
import { booksSpec } from './SvcSpecs';
import { useEffect, useRef, useState } from 'react';
import type { AppState, BookDiagram, BookMeta, ChapterAi, Goal, Mark } from '../types';
import { type DueCard, bookMap, cardCount, countRetell, dueCards, gradeCard, isErr, retellChapter, type RetellError, usedThisMonth } from '../bookAi';
import { limitOf, isOwner } from '../plan';
import { chaptersOf } from '../bookFile';
import { setAskDoc } from '../aiAttach';
import { askAssistant } from './Assistant';
import { Md } from './Summaries';
import { uid } from '../store';
import { addDays, dayKey } from '../dates';
import { _t, _tj, LOC } from '../i18n';
import { AiWork } from './Prog';
import { track } from '../usage';

type Update = (fn: (s: AppState) => AppState) => void;

/** A «Прочитать книгу» goal counted by the book's chapters, one a day. */
export function chapterGoal(b: BookMeta, today: string): Goal {
  const n = Math.max(1, b.chapters?.length || 12);
  const done = Math.min(n, b.read?.length ?? 0);
  return {
    id: uid(), title: _t("Прочитать «{0}»", b.title.slice(0, 90)), source: 'bookch', identity: _t("Я тот, кто читает каждый день"), niyya: '',
    target: n, unit: _t("глав"), start: 0, manual: done, due: addDays(today, n - done + 2), habitIds: [], status: 'active', createdAt: today,
  };
}

/** Marks a chapter read: the book's list and its goal (if any) move on. */
export function markChapter(s: AppState, bookId: string, i: number): AppState {
  const b = (s.books ?? []).find((x) => x.id === bookId);
  if (!b || b.read?.includes(i)) return s;
  const read = [...(b.read ?? []), i];
  const today = dayKey(new Date());
  return {
    ...s,
    books: (s.books ?? []).map((x) => (x.id === bookId ? { ...x, read } : x)),
    goals: (s.goals ?? []).map((g) => {
      if (g.id !== b.goalId || g.status === 'done') return g;
      const manual = Math.min(g.target, g.manual + 1);
      return manual >= g.target ? { ...g, manual, status: 'done' as const, doneAt: today } : { ...g, manual };
    }),
  };
}

const ERR: Record<RetellError, () => string> = {
  signin: () => _t("Пересказ делает ИИ-помощник: войди по почте, чтобы он заработал."),
  limit: () => _t("На сегодня вопросы к помощнику закончились. Завтра можно продолжить."),
  empty: () => _t("В этой главе нет текста: похоже, это скан или картинки. Пересказ сделать не получится."),
  nokey: () => _t("Помощник ещё не подключён на сервере."),
  busy: () => _t("Не получилось сделать пересказ. Попробуй через минуту."),
  net: () => _t("Нет связи. Проверь интернет и попробуй ещё раз."),
  refused: () => _t("ИИ не смог пересказать эту главу. Её можно прочитать в оригинале."),
  missing: () => _t("Файл не найден на этом устройстве. Добавь книгу заново."),
  month: () => _t("Пересказы на этот месяц закончились. Главу можно прочитать в оригинале, а новые пересказы откроются 1-го числа."),
};

/** How many retellings are left this month; null for the owner (no limit). */
export function retellsLeft(s: AppState): number | null {
  if (isOwner()) return null;
  return Math.max(0, limitOf('aiChapters') - usedThisMonth(s));
}

/** The chapter's diagram: levels of boxes with arrows down, or a comparison table. Plain HTML, so it follows the theme. */
export function Diagram({ d }: { d: BookDiagram }) {
  if (d.kind === 'compare' && d.cols && d.rows)
    return (
      <div className="bk-dg">
        {d.title && <b className="bk-dg-t">{d.title}</b>}
        <div className="bk-cmp-wrap">
          <table className="bk-cmp">
            <thead><tr><th />{d.cols.map((c, k) => <th key={k}>{c}</th>)}</tr></thead>
            <tbody>{d.rows.map((r, k) => <tr key={k}><th>{r.label}</th>{d.cols!.map((_, n) => <td key={n}>{r.cells[n] ?? ''}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  return (
    <div className="bk-dg">
      {d.title && <b className="bk-dg-t">{d.title}</b>}
      {(d.levels ?? []).map((l, k) => (
        <div key={k} className="bk-lv-wrap">
          {k > 0 && <span className="bk-arrow" aria-hidden="true">↓</span>}
          <div className={`bk-lv${k === 0 ? ' bk-lv-top' : ''}`}>
            {l.map((x, n) => <span key={n} className="bk-box"><b>{x.t}</b>{x.n && <small>{x.n}</small>}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Flashcards: the question, tap for the answer, «Не помню» brings it back tomorrow. */
export function Cards({ book, update, ch, titleOf }: { book: BookMeta; update: Update; ch?: number; titleOf: (i: number) => string }) {
  const today = dayKey(new Date());
  const [list] = useState<DueCard[]>(() => dueCards(book, today, ch));
  const [n, setN] = useState(0);
  const [show, setShow] = useState(false);
  const [ok, setOk] = useState(0);
  const total = ch != null ? (book.ai?.[ch]?.cards?.length ?? 0) : cardCount(book);
  if (!total) return <p className="q-msg">{_t("Карточек пока нет: они появляются вместе с пересказом главы.")}</p>;
  if (n >= list.length)
    return (
      <div className="bk-card-done">
        <b>{list.length ? _t("Готово на сегодня") : _t("Сегодня повторять нечего")}</b>
        <small>{list.length ? _tj("Помню: {0} из {1}. Трудные вернутся завтра.", ok, list.length) : _t("Карточки вернутся, когда придёт время их повторить.")}</small>
      </div>
    );
  const c = list[n];
  const grade = (good: boolean) => {
    track('books', good ? 'card_ok' : 'card_again');
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? gradeCard(x, c.key, good, today) : x)) }));
    if (good) setOk(ok + 1);
    setShow(false); setN(n + 1);
  };
  return (
    <div className="bk-cards">
      <button type="button" className={`bk-card${show ? ' open' : ''}`} onClick={() => setShow(true)}>
        <small>{_tj("{0} · карточка {1} из {2}", titleOf(c.ch), n + 1, list.length)}</small>
        <b>{c.q}</b>
        {show ? <span className="bk-ans">{c.a}</span> : <small>{_t("нажми, чтобы увидеть ответ")}</small>}
      </button>
      {show && (
        <div className="row2 light">
          <button type="button" onClick={() => grade(false)}>{_t("Не помню")}</button>
          <button type="button" className="pri-btn" onClick={() => grade(true)}>{_t("Помню")}</button>
        </div>
      )}
      <p className="bk-small">{_t("Трудные карточки вернутся завтра, лёгкие — через несколько дней.")}</p>
    </div>
  );
}

const minutes = (a: ChapterAi) => Math.max(1, Math.round((a.retell.split(/\s+/).length + a.points.join(' ').split(/\s+/).length) / 180));

export function AiBook({ book, state, update, habitName, open, setOpen, onClose, onOriginal, onFinish, onChapterDone, gateAi }: {
  book: BookMeta; state: AppState; update: Update; habitName?: string;
  /** The chapter on screen (kept by the shelf, so «Оригинал» comes back to it). */
  open: number | null; setOpen: (i: number | null) => void;
  onClose: () => void; onOriginal: (page: number) => void; onFinish: (m: Mark) => void;
  /** The Books mini-app: a chapter was just marked read (its 3 questions follow); false from gateAi = AI is locked (pay sheet shown). */
  onChapterDone?: (i: number) => void; gateAi?: () => boolean;
}) {
  const [finding, setFinding] = useState(false);
  const [mapBusy, setMapBusy] = useState(false);
  const [mapErr, setMapErr] = useState('');
  const [brief, setBrief] = useState(false);
  const makeMap = async () => {
    if (gateAi && !gateAi()) return;
    setMapBusy(true); setMapErr('');
    const r = await bookMap(book, state.settings.aiYou);
    setMapBusy(false);
    if (isErr(r)) { setMapErr(ERR[r.error]()); if (r.error === 'signin') window.dispatchEvent(new Event('lm:signin')); return; }
    track('books', 'map');
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, map: { brief: r.brief, diagram: r.diagram, at: dayKey(new Date()) } } : x)) }));
  };
  const [view, setView] = useState<'ch' | 'notes' | 'cards'>('ch');
  const ch = book.chapters ?? [];
  const due = dueCards(book, dayKey(new Date())).length;
  const left = retellsLeft(state);
  const titleOf = (i: number) => ch[i]?.t.slice(0, 40) ?? '';
  const chOfPage = (p: number) => { let k = 0; ch.forEach((c, n) => { if (c.p <= p) k = n; }); return k; };
  const read = new Set(book.read ?? []);
  const goal = (state.goals ?? []).find((g) => g.id === book.goalId);

  // A book added before chapters existed: find them once.
  useEffect(() => {
    if (book.chapters?.length) return;
    let alive = true;
    setFinding(true);
    chaptersOf(book).then((c) => { if (alive) update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, chapters: c } : x)) })); })
      .catch(() => {}).finally(() => alive && setFinding(false));
    return () => { alive = false; };
  }, [book.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (open != null && ch[open])
    return <AiChapter key={open} book={book} i={open} state={state} update={update} habitName={habitName} onBack={() => setOpen(null)} onNext={() => setOpen(open + 1 < ch.length ? open + 1 : null)}
      onOriginal={onOriginal} onFinish={onFinish} onChapterDone={onChapterDone} gateAi={gateAi} />;

  const next = ch.findIndex((_, i) => !read.has(i));
  const pct = ch.length ? Math.round((read.size / ch.length) * 100) : 0;
  const addGoal = () => {
    const g = chapterGoal(book, dayKey(new Date()));
    track('books', 'goal_add');
    update((s) => ({ ...s, goals: [...(s.goals ?? []), g], books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, goalId: g.id } : x)) }));
  };

  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={_t("К полке")}>‹</button>
        <div><b>{book.title}</b><small>{_t("✨ С пересказом ИИ")}{book.genre === 'tech' ? _t(" · техническая") : ''}</small></div>
      </div>
      <div className="q-list">
        <div className="bk-seg">
          <button type="button" aria-pressed={view === 'ch'} onClick={() => setView('ch')}>{_t("Главы")}</button>
          <button type="button" aria-pressed={view === 'notes'} onClick={() => setView('notes')}>{_t("Мои заметки")}</button>
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>{due ? _tj("Карточки · {0}", due) : _t("Карточки")}</button>
        </div>
        {view === 'notes' && (
          (book.notes ?? []).length ? [...(book.notes ?? [])].reverse().map((n, k) => (
            <button type="button" key={k} className="bk-nt" onClick={() => setOpen(chOfPage(n.page))}>
              {n.text}<small>{_tj("{0} · {1}", titleOf(chOfPage(n.page)), n.date.split('-').reverse().join('.'))}</small>
            </button>
          )) : <p className="q-msg">{_t("Заметок пока нет. Их можно добавить под пересказом любой главы.")}</p>
        )}
        {view === 'cards' && <Cards key={`cards:${due}`} book={book} update={update} titleOf={titleOf} />}
        {view === 'ch' && ch.length > 1 && (
          <div className="bk-map">
            <div className="bk-map-h"><b>{_t("Карта книги")}</b>{book.map && <button type="button" className="link-btn" onClick={() => setBrief(!brief)}>{brief ? _t("Скрыть") : _t("▶ Книга за 10 минут")}</button>}</div>
            {book.map?.diagram && !brief && <Diagram d={book.map.diagram} />}
            {book.map && brief && <div className="bk-brief"><Md text={book.map.brief} /></div>}
            {book.map && !book.map.diagram && !brief && <p className="bk-small">{_t("Схемы для этой книги ИИ не нарисовал, но короткий пересказ готов.")}</p>}
            {!book.map && !mapBusy && (
              <>
                <p className="bk-small">{_t("ИИ посмотрит оглавление и начала глав и нарисует всю книгу одной схемой, а рядом напишет её короткую версию на 10 минут чтения. Это один вопрос к помощнику.")}</p>
                <button type="button" className="ghost-btn" onClick={() => void makeMap()}>{_t("✨ Нарисовать карту и «Книгу за 10 минут»")}</button>
              </>
            )}
            {mapBusy && <AiWork cls="bk-aiw" steps={[_t("Собираю оглавление и начала глав"), _t("ИИ рисует карту и пишет короткую версию")]} now={1} typical={_t("обычно 30–60 с")} />}
            {mapErr && !mapBusy && <p className="q-msg">{mapErr}</p>}
          </div>
        )}
        {view === 'ch' && next >= 0 && (
          <button type="button" className="bk-hero" onClick={() => setOpen(next)}>
            <small>{read.size ? _t("Продолжить") : _t("Начать")}</small>
            <b>{ch[next].t}</b>
            <span className="bk-hb"><i style={{ width: `${pct}%` }} /></span>
            <small>{goal ? _tj("Цель: {0} из {1} глав{2}", goal.manual, goal.target, goal.due ? _t(" · до {0}", goal.due.split('-').reverse().slice(0, 2).join('.')) : '') : _tj("Прочитано {0} из {1} глав", read.size, ch.length)}</small>
          </button>
        )}
        {view === 'ch' && !goal && ch.length > 1 && <button type="button" className="link-btn left" onClick={addGoal}>{_tj("+ Сделать целью: {0} глав, по одной в день", ch.length)}</button>}
        {finding && <p className="q-msg">{_t("Ищу главы…")}</p>}
        {view === 'ch' && ch.map((c, i) => {
          const a = book.ai?.[i];
          return (
            <button type="button" key={i} className={`q-row ch-item${read.has(i) ? ' read' : ''}`} onClick={() => setOpen(i)}>
              <span className="q-n">{read.has(i) ? '✓' : i + 1}</span>
              <span className="q-t"><b>{c.t}</b><small>{a ? _tj("пересказ · {0} мин", minutes(a)) : _tj("стр. {0} · пересказа ещё нет", c.p)}</small></span>
              <span className={`bk-st${read.has(i) ? ' ok' : ''}`}>{read.has(i) ? _t("Прочитано") : a ? _t("Открыть ›") : _t("✨ Пересказать")}</span>
            </button>
          );
        })}
        {view === 'ch' && <p className="q-msg">{_t("Пересказ делается, когда открываешь главу (около 20–40 секунд).")}{left != null ? _tj(" В этом месяце осталось пересказов: {0} из {1}.", left, limitOf('aiChapters')) : ''}</p>}
      </div>
    </div>
  );
}

function AiChapter({ book, i, state, update, habitName, onBack, onNext, onOriginal, onFinish, onChapterDone, gateAi }: {
  book: BookMeta; i: number; state: AppState; update: Update; habitName?: string;
  onBack: () => void; onNext: () => void; onOriginal: (page: number) => void; onFinish: (m: Mark) => void;
  onChapterDone?: (i: number) => void; gateAi?: () => boolean;
}) {
  const c = book.chapters![i];
  const a = book.ai?.[i];
  const [tab, setTab] = useState<'retell' | 'main' | 'diagram' | 'cards'>('retell');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<{ n: number; w?: number }>({ n: 0 });
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [noting, setNoting] = useState(false);
  const isRead = book.read?.includes(i);
  const notes = (book.notes ?? []).filter((n) => n.page >= c.p && n.page < (book.chapters![i + 1]?.p ?? Infinity));

  const make = async () => {
    if (gateAi && !gateAi()) { onBack(); return; }
    if (retellsLeft(state) === 0) { setErr(ERR.month()); return; }
    setBusy(true); setErr(''); setStep({ n: 0 });
    const r = await retellChapter(book, i, state.settings.aiYou, (n, w) => setStep({ n, w }));
    setBusy(false);
    if (r.error || !r.ai) {
      setErr(ERR[r.error ?? 'busy']());
      // On its own page (/books) the page offers signing in right here.
      if (r.error === 'signin') window.dispatchEvent(new Event('lm:signin'));
      return;
    }
    track('books', 'retell');
    update((s) => countRetell({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, ai: { ...(x.ai ?? {}), [i]: r.ai! } } : x)) }));
  };
  // Retellings made before cards and diagrams existed can get them once more.
  const wantsDiagram = book.genre === 'tech' || book.genre === 'biz';
  const old = a && !a.cards?.length;
  // Opening a chapter without a retelling makes one at once.
  const started = useRef(-1);
  useEffect(() => { if (!a && started.current !== i) { started.current = i; void make(); } }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = () => {
    if (!a) return;
    const text = `${c.t}\n\n${a.retell}\n\n${a.points.map((p) => `- ${p}`).join('\n')}`;
    setAskDoc({ kind: 'doc', name: _t("{0} · {1}", book.title.slice(0, 40), c.t.slice(0, 40)), text });
    askAssistant();
  };
  const done = () => {
    track('books', 'chapter');
    update((s) => markChapter(s, book.id, i));
    if (habitName) onFinish('done');
    if (onChapterDone) onChapterDone(i); else if (!habitName) onNext();
  };
  const saveNote = () => {
    if (!note.trim()) return;
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, notes: [...(x.notes ?? []), { date: dayKey(new Date()), page: c.p, text: note.trim() }] } : x)) }));
    setNote(''); setNoting(false);
  };

  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={_t("К главам")}>‹</button>
        <div><b>{c.t}</b><small>{a ? _tj("Пересказ ИИ · {0} мин чтения", minutes(a)) : book.title}</small></div>
      </div>
      <div className="bk-tabs">
        <button type="button" aria-pressed={tab === 'retell'} onClick={() => setTab('retell')}>{_t("Пересказ")}</button>
        <button type="button" aria-pressed={tab === 'main'} onClick={() => setTab('main')}>{_t("Главное")}</button>
        {a?.diagram && <button type="button" aria-pressed={tab === 'diagram'} onClick={() => setTab('diagram')}>{_t("Схема")}</button>}
        {!!a?.cards?.length && <button type="button" aria-pressed={tab === 'cards'} onClick={() => setTab('cards')}>{_t("Карточки")}</button>}
        <button type="button" onClick={() => onOriginal(c.p)}>{_t("Оригинал ›")}</button>
      </div>
      <div className="b-read sum-read bk-read">
        {busy && <AiWork cls="bk-aiw" steps={[step.w ? _t("Достал текст главы ({0} слов)", step.w.toLocaleString(LOC)) : _t("Достаю текст главы"), _t("ИИ читает главу и пишет пересказ, главное и карточки")]} now={step.n} typical={_t("обычно 20–40 с")} />}
        {err && !busy && (
          <div className="bk-wait"><p className="q-msg">{err}</p>
            <div className="row2 light"><button type="button" onClick={() => void make()}>{_t("Попробовать ещё раз")}</button><button type="button" onClick={() => onOriginal(c.p)}>{_t("Читать оригинал")}</button></div>
          </div>
        )}
        {a && tab === 'retell' && (
          <>
            {a.main && <div className="bk-key"><b>{_t("Главная мысль")}</b>{a.main}</div>}
            <Md text={a.retell} />
            {a.quotes.map((q, k) => (
              <button type="button" key={k} className="bk-quote" onClick={() => q.p && onOriginal(q.p)}>
                «{q.t}»{q.p ? <small>{_tj("стр. {0} · открыть в книге", q.p)}</small> : null}
              </button>
            ))}
            {a.cut && <p className="bk-small">{_t("Глава очень длинная: ИИ пересказал её первую часть. Остальное можно дочитать в оригинале.")}</p>}
          </>
        )}
        {a && tab === 'diagram' && a.diagram && (
          <>
            <Diagram d={a.diagram} />
            <p className="bk-small">{_t("Схему нарисовал ИИ по тексту главы. Важное сверяй с оригиналом.")}</p>
          </>
        )}
        {a && tab === 'cards' && <Cards book={book} update={update} ch={i} titleOf={() => c.t.slice(0, 40)} />}
        {a && old && !busy && tab !== 'cards' && (
          <button type="button" className="link-btn left" onClick={() => void make()}>{wantsDiagram ? _t("✨ Пересказать заново со схемой и карточками") : _t("✨ Пересказать заново с карточками")}</button>
        )}
        {a && tab === 'main' && (
          <>
            {a.main && <div className="bk-key"><b>{_t("Главная мысль")}</b>{a.main}</div>}
            <ol className="bk-points">{a.points.map((p, k) => <li key={k}>{p}</li>)}</ol>
            {a.points.length > 0 && <ShareBtn ghost label={_t("Поделиться главным")} spec={booksSpec(book.title, c.t, a.points)} />}
          </>
        )}
        {a && tab !== 'cards' && (
          <>
            {notes.map((n, k) => <p key={k} className="sum-note">{_tj("✎ Моя заметка ({0}): {1}", n.date.split('-').reverse().join('.'), n.text)}</p>)}
            {noting ? (
              <div className="bk-note">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={_t("Мысль, которую хочу запомнить")} autoFocus />
                <div className="row2 light"><button type="button" onClick={() => setNoting(false)}>{_t("Отмена")}</button><button type="button" className="pri-btn" onClick={saveNote}>{_t("Сохранить")}</button></div>
              </div>
            ) : <button type="button" className="link-btn left" onClick={() => setNoting(true)}>{_t("✎ Добавить свою заметку")}</button>}
            <p className="bk-small">{_t("Пересказ сделал ИИ и может ошибаться. Важное сверяй с оригиналом.")}</p>
          </>
        )}
      </div>
      {a && (
        <div className="bk-foot">
          <button type="button" onClick={ask}>{_t("✨ Спросить о главе")}</button>
          <button type="button" className="pri-btn" onClick={isRead ? onNext : done}>{isRead ? _t("Следующая глава ›") : _t("✓ Прочитал главу")}</button>
        </div>
      )}
    </div>
  );
}
