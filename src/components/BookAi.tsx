// «Книги» → a book «С пересказом ИИ»: its chapters, and one chapter retold (Пересказ · Главное · Оригинал).
// A chapter is retold only when the person opens it, so the daily AI questions are not spent on the whole book.
import { useEffect, useRef, useState } from 'react';
import type { AppState, BookMeta, ChapterAi, Goal, Mark } from '../types';
import { retellChapter, type RetellError } from '../bookAi';
import { chaptersOf } from '../bookFile';
import { setAskDoc } from '../aiAttach';
import { askAssistant } from './Assistant';
import { Md } from './Summaries';
import { uid } from '../store';
import { addDays, dayKey } from '../dates';
import { _t, _tj } from '../i18n';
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
};

const minutes = (a: ChapterAi) => Math.max(1, Math.round((a.retell.split(/\s+/).length + a.points.join(' ').split(/\s+/).length) / 180));

export function AiBook({ book, state, update, habitName, open, setOpen, onClose, onOriginal, onFinish }: {
  book: BookMeta; state: AppState; update: Update; habitName?: string;
  /** The chapter on screen (kept by the shelf, so «Оригинал» comes back to it). */
  open: number | null; setOpen: (i: number | null) => void;
  onClose: () => void; onOriginal: (page: number) => void; onFinish: (m: Mark) => void;
}) {
  const [finding, setFinding] = useState(false);
  const ch = book.chapters ?? [];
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
      onOriginal={onOriginal} onFinish={onFinish} />;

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
        {next >= 0 && (
          <button type="button" className="bk-hero" onClick={() => setOpen(next)}>
            <small>{read.size ? _t("Продолжить") : _t("Начать")}</small>
            <b>{ch[next].t}</b>
            <span className="bk-hb"><i style={{ width: `${pct}%` }} /></span>
            <small>{goal ? _tj("Цель: {0} из {1} глав{2}", goal.manual, goal.target, goal.due ? _t(" · до {0}", goal.due.split('-').reverse().slice(0, 2).join('.')) : '') : _tj("Прочитано {0} из {1} глав", read.size, ch.length)}</small>
          </button>
        )}
        {!goal && ch.length > 1 && <button type="button" className="link-btn left" onClick={addGoal}>{_tj("+ Сделать целью: {0} глав, по одной в день", ch.length)}</button>}
        {finding && <p className="q-msg">{_t("Ищу главы…")}</p>}
        {ch.map((c, i) => {
          const a = book.ai?.[i];
          return (
            <button type="button" key={i} className={`q-row ch-item${read.has(i) ? ' read' : ''}`} onClick={() => setOpen(i)}>
              <span className="q-n">{read.has(i) ? '✓' : i + 1}</span>
              <span className="q-t"><b>{c.t}</b><small>{a ? _tj("пересказ · {0} мин", minutes(a)) : _tj("стр. {0} · пересказа ещё нет", c.p)}</small></span>
              <span className={`bk-st${read.has(i) ? ' ok' : ''}`}>{read.has(i) ? _t("Прочитано") : a ? _t("Открыть ›") : _t("✨ Пересказать")}</span>
            </button>
          );
        })}
        <p className="q-msg">{_t("Пересказ делается, когда открываешь главу (около 20–40 секунд). Каждая глава — один вопрос из дневного лимита помощника.")}</p>
      </div>
    </div>
  );
}

function AiChapter({ book, i, state, update, habitName, onBack, onNext, onOriginal, onFinish }: {
  book: BookMeta; i: number; state: AppState; update: Update; habitName?: string;
  onBack: () => void; onNext: () => void; onOriginal: (page: number) => void; onFinish: (m: Mark) => void;
}) {
  const c = book.chapters![i];
  const a = book.ai?.[i];
  const [tab, setTab] = useState<'retell' | 'main'>('retell');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [noting, setNoting] = useState(false);
  const isRead = book.read?.includes(i);
  const notes = (book.notes ?? []).filter((n) => n.page >= c.p && n.page < (book.chapters![i + 1]?.p ?? Infinity));

  const make = async () => {
    setBusy(true); setErr('');
    const r = await retellChapter(book, i, state.settings.aiYou);
    setBusy(false);
    if (r.error || !r.ai) { setErr(ERR[r.error ?? 'busy']()); return; }
    track('books', 'retell');
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === book.id ? { ...x, ai: { ...(x.ai ?? {}), [i]: r.ai! } } : x)) }));
  };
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
    if (habitName) onFinish('done'); else onNext();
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
        <button type="button" onClick={() => onOriginal(c.p)}>{_t("Оригинал ›")}</button>
      </div>
      <div className="b-read sum-read bk-read">
        {busy && <div className="bk-wait"><i className="bk-spin" /><b>{_t("ИИ читает главу…")}</b><small>{_t("Обычно 20–40 секунд. Можно не закрывать экран.")}</small></div>}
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
        {a && tab === 'main' && (
          <>
            {a.main && <div className="bk-key"><b>{_t("Главная мысль")}</b>{a.main}</div>}
            <ol className="bk-points">{a.points.map((p, k) => <li key={k}>{p}</li>)}</ol>
          </>
        )}
        {a && (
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
