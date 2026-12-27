import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, BookMeta, BooksAppState, Mark } from '../types';
import { askedTab } from '../askedTab';
import { uid } from '../store';
import { addDays, plural } from '../dates';
import { _t, _tj, isEn } from '../i18n';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { access, eur, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { type AskMsg, type AskSource, bookAsk, bookCheck, bookQuiz, bookSimpler, cardCountAll, dueCardsAll, gradeCard, isErr, type RetellError } from '../bookAi';
import { listen, type Listening, sttAvailable } from '../speech';
import { dirOf } from '../mentor';
import { Books, shelfOf } from './Books';
import { markChapter } from './BookAi';
import { Md } from './Summaries';
import { PaySheet } from './Services';
import { FreeNow } from './FreeNow';
import { ShareBtn } from './SvcShare';
import { booksHomeSpec } from './SvcSpecs';
import { AiWork } from './Prog';
import { MINS } from './ArabicApp';

// «Книги с ИИ» as its own app inside the app (mockup approved by Ильгиз 13.12.2026, /mnt/project-files/books-app/mockup.png):
// like the Arabic and the English, it hides the main tabs and has four of its own: Сегодня · Полка · Память · Спросить.
// Everything that existed (the shelf with Кутуби's library, «Обычная» / «С пересказом ИИ», the reader, cards) stays
// and sits around one daily reading of 4 steps: вспомнить → читать → 3 вопроса → карточки. New: the start (what you read,
// minutes a day, a reminder after a prayer), the streak, «Карта книги» + «Книга за 10 минут» (in BookAi.tsx), «Проще» /
// «В карточки» / «Спросить» on a selected passage, the questions after a chapter with a spoken retelling and «Применить»,
// one «Память» for every book, «Спросить» over the whole shelf with sources, and the store's 3 free days → plan.

type Tab = 'today' | 'shelf' | 'memory' | 'ask';
const SVC = 'books';
const EMPTY: BooksAppState = { on: false, mins: 15, genres: [], days: [] };
const GENRES: { id: string; t: () => string }[] = [
  { id: 'islam', t: () => _t("Исламские книги") }, { id: 'self', t: () => _t("Саморазвитие") }, { id: 'biz', t: () => _t("Бизнес") }, { id: 'tech', t: () => _t("Техническое") }, { id: 'fiction', t: () => _t("Художественное") },
];
const REMIND: { k: 'fajr' | 'isha' | ''; t: () => string }[] = [{ k: 'fajr', t: () => _t("После Фаджра") }, { k: 'isha', t: () => _t("После Иши") }, { k: '', t: () => _t("Сам выберу") }];
const K_ASK = 'lm.books.ask';
const loadAsk = (): AskMsg[] => { try { return JSON.parse(localStorage.getItem(K_ASK) || '[]') as AskMsg[]; } catch { return []; } };
const saveAsk = (m: AskMsg[]) => { try { localStorage.setItem(K_ASK, JSON.stringify(m.slice(-60))); } catch { /* full */ } };
const ERR: Record<RetellError, () => string> = {
  signin: () => _t("Для этого нужен вход по почте или Google: Профиль → Аккаунт."),
  limit: () => _t("На сегодня вопросы к помощнику закончились. Завтра можно продолжить."),
  empty: () => _t("В этой главе почти нет текста, тут ИИ бессилен."),
  nokey: () => _t("Помощник ещё не подключён на сервере."),
  busy: () => _t("Не получилось. Попробуй через минуту."),
  net: () => _t("Нет связи. Проверь интернет и попробуй ещё раз."),
  refused: () => _t("ИИ не справился с этим отрывком. Попробуй другой."),
  missing: () => _t("Файл книги не найден на этом устройстве. Добавь книгу заново."),
  month: () => _t("Пересказы на этот месяц закончились."),
};
/** Days in a row with reading, ending today or yesterday. */
export function readStreak(days: string[], today: string): number {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
const isHl = (t: string) => /^«/.test(t);
const pctOf = (b: BookMeta) => (b.mode === 'ai' ? Math.round(((b.read?.length ?? 0) / Math.max(1, b.chapters?.length ?? 1)) * 100) : Math.round(((b.page - 1) / Math.max(1, b.pages - 1)) * 100));

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  onMentor?: () => void;
  /** Add a habit from «Применить» (the app does it itself when not given). */
  page?: boolean;
}

export function BooksApp({ state, update, today, habitName, onExit, onFinish, onMentor, page }: Props) {
  const app = state.booksApp ?? EMPTY;
  const books = state.books ?? [];
  // a shared book …/books/app?b=<id> opens on the shelf, where its card is
  const [tab, setTab] = useState<Tab>(() => askedTab<Tab>('books') ?? (Number(new URLSearchParams(location.search).get('b')) ? 'shelf' : 'today'));
  const [deep, setDeep] = useState(false);
  const [req, setReq] = useState<{ k: number; id?: string; ch?: number; page?: number; add?: boolean }>();
  const [pay, setPay] = useState(false);
  const [more, setMore] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const [simpler, setSimpler] = useState<{ b: BookMeta; t: string; p: number } | null>(null);
  const [quiz, setQuiz] = useState<{ id: string; i: number } | null>(null);
  const [askSeed, setAskSeed] = useState('');
  const dark = currentTheme() === 'dark';
  const locked = acc === 'locked';
  const setApp = (fn: (a: BooksAppState) => BooksAppState) => update((s) => ({ ...s, booksApp: fn(s.booksApp ?? EMPTY) }));

  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('books', 'app'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);
  // A finished book gets its day; the year goal counts it.
  useEffect(() => {
    const fin = books.filter((b) => !b.doneAt && shelfOf(b) === 'done');
    if (!fin.length) return;
    update((s) => {
      const bs = (s.books ?? []).map((b) => (fin.some((f) => f.id === b.id) ? { ...b, doneAt: today } : b));
      const n = bs.filter((b) => b.doneAt?.startsWith(today.slice(0, 4))).length;
      const gid = s.booksApp?.yearGoalId;
      return { ...s, books: bs, goals: gid ? (s.goals ?? []).map((g) => (g.id === gid && g.status !== 'done' ? (n >= g.target ? { ...g, manual: n, status: 'done' as const, doneAt: today } : { ...g, manual: n }) : g)) : s.goals };
    });
  }, [books.map((b) => `${b.id}:${shelfOf(b)}`).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  /** AI is allowed now, or the pay sheet opens. */
  const gateAi = () => { if (locked) { setPay(true); return false; } return true; };
  const markDay = () => setApp((a) => (a.days.includes(today) ? a : { ...a, days: [...a.days, today].slice(-400) }));
  const step = app.step?.d === today ? app.step.n : 0;
  const setStep = (n: number) => setApp((a) => ({ ...a, step: { d: today, n: Math.max(a.step?.d === today ? a.step.n : 0, n) } }));

  const openBook = (b: BookMeta, ch?: number) => { setApp((a) => ({ ...a, cur: b.id })); setTab('shelf'); setReq({ k: Date.now(), id: b.id, ch }); };
  const openPage = (id: string, p: number) => { setTab('shelf'); setReq({ k: Date.now(), id, page: p }); };
  const addCard = (b: BookMeta, q: string, a: string, p: number) => {
    track('books', 'card_my');
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === b.id ? { ...x, myCards: [...(x.myCards ?? []), { q, a, page: p }] } : x)) }));
  };
  const chapterDone = (id: string, i: number) => {
    markDay();
    setStep(2);
    const b = books.find((x) => x.id === id);
    if (b && !locked) setQuiz({ id, i });
  };
  const finish = (m: Mark) => { markDay(); if (m === 'done') setStep(Math.max(step, 2)); onFinish(m); };

  const begin = (genres: string[], mins: number, remind: '' | 'fajr' | 'isha') => {
    track('books', 'start');
    if (payMode() && acc === 'trial-new') { startTrial(SVC); setAcc(access(SVC)); }
    update((s) => {
      const name = _tj("Чтение {0} минут", mins);
      const has = s.habits.some((h) => h.status === 'active' && /чтени|книг|read/i.test(h.action));
      const habits = remind && !has && !page ? [...s.habits, { id: uid(), action: name, min: _t("1 страница"), anchor: remind, sphere: 'mind' as const, status: 'active' as const, createdAt: today }] : s.habits;
      return { ...s, habits, booksApp: { ...(s.booksApp ?? EMPTY), on: true, mins, genres } };
    });
  };

  const cls = `um-app la-app bk-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;
  const top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );
  if (!app.on) return <div className={cls}><Start page={page} top={top} onStart={begin} /></div>;

  const streak = readStreak(app.days, today);
  const left = trialLeft(SVC);
  const due = books.reduce((n, b) => n + dueCardsAll(b, today).length, 0);
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'shelf', l: _t("Полка") }, { k: 'memory', l: _t("Память") }, { k: 'ask', l: _t("Спросить") }];
  const quizBook = quiz && books.find((b) => b.id === quiz.id);

  return (
    <div className={cls}>
      {tab === 'today' && (
        <Today app={app} books={books} today={today} step={step} streak={streak} locked={locked} acc={acc} left={left} state={state} due={due} top={top}
          update={update} onPay={() => setPay(true)} onOpen={openBook} onStep={setStep} onCards={() => setTab('memory')} onAdd={() => { setTab('shelf'); setReq({ k: Date.now(), add: true }); }} onMentor={onMentor} onMore={() => setMore(true)} onAsk={(t) => { setAskSeed(t); setTab('ask'); }} />
      )}
      {tab === 'shelf' && (
        <>
          {!deep && top(_t("Полка"), books.length ? _tj("{0} {1}", books.length, plural(books.length, _t("книга"), _t("книги"), _t("книг"))) : _t("Пока пусто"), undefined,
            <button type="button" className="la-sk btn bk-addb" onClick={() => setReq({ k: Date.now(), add: true })}>{_t("+ Добавить")}</button>)}
          <Books embed page={page} state={state} update={update} habitName={habitName} onExit={onExit} onFinish={finish}
            openReq={req} onDepth={setDeep} onChapterDone={chapterDone} gateAi={gateAi}
            onSimpler={(b, t, p) => { if (gateAi()) setSimpler({ b, t, p }); }} onCard={(b, t, p) => addCard(b, _tj("О чём это: «{0}»", t.slice(0, 80)), t, p)} onAsk={(b, t) => { setAskSeed(_tj("Объясни из «{0}»: «{1}»", b.title.slice(0, 40), t.slice(0, 200))); setTab('ask'); }} />
        </>
      )}
      {tab === 'memory' && <Memory books={books} today={today} top={top} update={update} onOpen={openPage} onDone={() => { markDay(); setStep(4); }} />}
      {tab === 'ask' && <Ask books={books} state={state} top={top} seed={askSeed} onSeedUsed={() => setAskSeed('')} gateAi={gateAi} onOpen={openPage} />}

      {!deep && (
        <nav className="um-nav la-nav" aria-label={_t("Книги")}>
          {NAV.map((n) => (
            <button key={n.k} type="button" className={tab === n.k ? 'on' : ''} aria-current={tab === n.k ? 'page' : undefined} onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } setTab(n.k); }}>
              <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[n.k]}</svg>{n.k === 'memory' && due > 0 && <i className="nav-badge">{due > 9 ? '9+' : due}</i>}</span>
              <small>{n.l}</small>
            </button>
          ))}
        </nav>
      )}

      {simpler && <SimplerSheet b={simpler.b} t={simpler.t} p={simpler.p} you={state.settings.aiYou} onCard={(q, a) => addCard(simpler.b, q, a, simpler.p)} onClose={() => setSimpler(null)} />}
      {quiz && quizBook && (
        <QuizSheet key={`${quiz.id}:${quiz.i}`} b={quizBook} i={quiz.i} state={state} update={update} today={today} onClose={() => { setQuiz(null); setStep(3); }} />
      )}
      {more && (
        <>
          <div className="dim" onClick={() => setMore(false)} />
          <div className="sheet la-more" role="dialog" aria-label={_t("Ещё")}>
            <div className="grab" />
            <div className="lab">{_t("Сколько минут в день")}</div>
            <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={app.mins === m} onClick={() => setApp((a) => ({ ...a, mins: m }))}>{m}</button>)}</div>
            <p className="tiny">{_t("От минут зависит, сколько карточек повторяем и сколько глав предлагаем за день.")}</p>
            {onMentor && <button type="button" className="ghost-btn la-w" onClick={() => { setMore(false); onMentor(); }}>{state.mentor?.on ? _t("Открыть Наставника") : _t("Наставник: пусть ведёт моё чтение")}</button>}
            <ShareBtn ghost label={_t("Позвать читать вместе")} spec={booksHomeSpec()} />
            {payMode() && !locked && acc !== 'open' && <button type="button" className="link-btn la-w" onClick={() => { setMore(false); setPay(true); }}>{_t("Тарифы и оплата")}</button>}
            <p className="tiny">{_t("Пересказы, вопросы и ответы делает ИИ и может ошибаться. Важное сверяй с книгой.")}</p>
          </div>
        </>
      )}
      {pay && <PaySheet id={SVC} title={_t("Книги с ИИ")} onClose={() => setPay(false)} onTry={() => { startTrial(SVC); setAcc(access(SVC)); setPay(false); }} onPaid={() => { void storeSync().then(() => setAcc(access(SVC))); setPay(false); }} />}
    </div>
  );
}

/** First look: what you read, minutes a day, a reminder after a prayer. */
function Start({ page, top, onStart }: { page?: boolean; top: (t: string, s: string) => JSX.Element; onStart: (genres: string[], mins: number, remind: '' | 'fajr' | 'isha') => void }) {
  const [genres, setGenres] = useState<string[]>(['islam', 'self']);
  const [mins, setMins] = useState(15);
  const [rem, setRem] = useState<'' | 'fajr' | 'isha'>(page ? '' : 'fajr');
  const paid = payMode() && access(SVC) !== 'open';
  return (
    <>
      {top(_t("Книги с ИИ"), _t("Living Muslim · Сервисы"))}
      <div className="la-hero">
        <span className="la-logo bk-logo"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#e8c170" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" /><path d="M12 6.5v13" /><path d="M15 9.5l1 1.8 1.9.3-1.4 1.3.4 1.9-1.9-1-1.9 1 .4-1.9-1.4-1.3 1.9-.3z" fill="#e8c170" stroke="none" /></svg></span>
        <h2>{_t("Читать каждый день")}</h2>
        <p>{_t("ИИ перескажет главу, проверит тебя и напомнит главное через неделю.")}</p>
      </div>
      <div className="lab la-lab">{_t("Что ты читаешь")}</div>
      <div className="la-chips">{GENRES.map((g) => <button key={g.id} type="button" aria-pressed={genres.includes(g.id)} onClick={() => setGenres(genres.includes(g.id) ? genres.filter((x) => x !== g.id) : [...genres, g.id])}>{g.t()}</button>)}</div>
      <div className="lab la-lab">{_t("Сколько минут в день")}</div>
      <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={mins === m} onClick={() => setMins(m)}>{m}</button>)}</div>
      {!page && (
        <>
          <div className="lab la-lab">{_t("Когда напомнить")}</div>
          <div className="la-seg">{REMIND.map((r) => <button key={r.k} type="button" aria-pressed={rem === r.k} onClick={() => setRem(r.k)}>{r.t()}</button>)}</div>
        </>
      )}
      <button type="button" className="la-pri" onClick={() => onStart(genres, mins, rem)}>{paid ? _tj("Начать · {0} дня бесплатно", TRIAL_DAYS) : _t("Начать")}</button>
      {paid && <p className="tiny la-c">{_tj("Потом {0} в месяц или {1} в год. Читалка и полка остаются бесплатными.", eur(META[SVC].price?.m ?? 0), eur(META[SVC].price?.y ?? 0))}</p>}
      {!page && <p className="tiny la-c">{_t("Напоминание появится в «Сегодня» как привычка, намаз можно поменять.")}</p>}
    </>
  );
}

// ---- «Сегодня» ----
function Today({ app, books, today, step, streak, locked, acc, left, state, update, due, top, onPay, onOpen, onStep, onCards, onAdd, onMentor, onMore, onAsk }: {
  app: BooksAppState; books: BookMeta[]; today: string; step: number; streak: number; locked: boolean; acc: string; left?: number; state: AppState; update: Props['update']; due: number;
  top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element;
  onPay: () => void; onOpen: (b: BookMeta, ch?: number) => void; onStep: (n: number) => void; onCards: () => void; onAdd: () => void; onMentor?: () => void; onMore: () => void; onAsk: (t: string) => void;
}) {
  // The book of the day: the chosen one, else the last one with progress, else the newest.
  const cur = useMemo(() => {
    const reading = books.filter((b) => shelfOf(b) === 'reading');
    return books.find((b) => b.id === app.cur && shelfOf(b) !== 'done') ?? reading[reading.length - 1] ?? books.filter((b) => shelfOf(b) === 'want').slice(-1)[0];
  }, [books, app.cur]);
  const ai = cur?.mode === 'ai';
  const ch = cur?.chapters ?? [];
  const next = ai ? ch.findIndex((_, i) => !(cur?.read ?? []).includes(i)) : -1;
  const prev = ai ? Math.max(-1, ...(cur?.read ?? [])) : -1;
  const prevAi = prev >= 0 ? cur?.ai?.[prev] : undefined;
  // One thought of the day from the reader's highlights, the same all day.
  const thought = useMemo(() => {
    const all = books.flatMap((b) => (b.notes ?? []).filter((n) => isHl(n.text)).map((n) => ({ b, n })));
    if (!all.length) return null;
    const k = [...today].reduce((a, c) => a + c.charCodeAt(0), 0) % all.length;
    return all[k];
  }, [books, today]);
  const dateStr = new Date(`${today}T12:00:00`).toLocaleDateString(isEn ? 'en-GB' : 'ru-RU', { weekday: 'long' });
  const STEPS = [_t("Вспомнить"), _t("Читать"), _t("3 вопроса"), _t("Карточки")];
  const minsLeft = Math.max(3, Math.round(app.mins * 0.8));
  const primary = () => {
    if (!cur) { onAdd(); return; }
    if (step === 0 && (prevAi || (cur.notes?.length ?? 0) > 0)) { onStep(1); return; }
    if (step <= 1) { onStep(1); onOpen(cur, next >= 0 ? next : undefined); return; }
    if (step <= 3) { onCards(); return; }
    onOpen(cur, next >= 0 ? next : undefined);
  };
  const label = !cur ? _t("Добавить первую книгу") : step === 0 && (prevAi || (cur.notes?.length ?? 0) > 0) ? _t("Помню, дальше →") : step <= 1 ? (pctOf(cur) ? _t("Продолжить чтение") : _t("Начать читать")) : step <= 3 ? (due ? _tj("Повторить карточки · {0}", due) : _t("Карточек пока нет · ещё почитать")) : _t("Ещё почитать");
  return (
    <>
      {top(_t("Сегодня"), `${dateStr[0].toUpperCase()}${dateStr.slice(1)} · ${app.mins} ${_t("мин")}`, undefined,
        streak ? <span className="la-sk">🔥 {streak} {plural(streak, _t("день"), _t("дня"), _t("дней"))}</span> : <button type="button" className="la-sk btn" onClick={onMore}>☰</button>)}
      <FreeNow />
      {acc === 'trial' && left !== undefined && left <= 1 && (
        <div className="la-ban">{_tj("Бесплатные дни заканчиваются {0}. Книги и заметки останутся с тобой.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={onPay}>{_t("Тарифы")}</button></div>
      )}
      {acc === 'trial' && left !== undefined && left > 1 && <div className="la-ban soft">{_tj("Бесплатно ещё {0}", `${left} ${plural(left, _t("день"), _t("дня"), _t("дней"))}`)}</div>}
      {locked ? (
        <div className="la-card la-dark la-lock">
          <small>{_t("ПРОБНЫЕ ДНИ ПРОШЛИ")}</small>
          <h3>{_t("Продолжить «Книги с ИИ»")}</h3>
          <p>{_tj("Твои {0} и {1} карточек сохранены. Читалка, полка, закладки и заметки открыты и так.", `${books.length} ${plural(books.length, _t("книга"), _t("книги"), _t("книг"))}`, books.reduce((n, b) => n + cardCountAll(b), 0))}</p>
          <button type="button" className="la-gold" onClick={onPay}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 0))}</button>
          <span className="la-note">{_t("Без оплаты закрыты только пересказы, вопросы, карта книги и «Спросить».")}</span>
        </div>
      ) : (
        <div className="la-card la-dark">
          <small>{step >= 4 ? _t("СЕГОДНЯ ПРОЧИТАНО ✓") : _tj("ЧТЕНИЕ НА СЕГОДНЯ · {0} МИН", app.mins)}</small>
          {cur ? (
            <div className="bk-cur">
              <span className="bk-cov" aria-hidden="true">{cur.title.slice(0, 1).toUpperCase()}</span>
              <span>
                <h3>{ai && next >= 0 ? _tj("Глава {0}", next + 1) : ai ? _t("Все главы прочитаны") : _tj("Стр. {0} из {1}", cur.page, cur.pages)}</h3>
                <p className="la-steps">{ai && next >= 0 ? `${ch[next].t.slice(0, 60)} · ≈${minsLeft} ${_t("мин")}` : cur.title.slice(0, 60)}</p>
                <i className="bk-bar"><i style={{ width: `${pctOf(cur)}%` }} /></i>
              </span>
            </div>
          ) : <h3>{_t("Полка пуста")}</h3>}
          <div className="lh-path bk-steps" aria-hidden="true">{STEPS.map((_, i) => <i key={i} data-st={i < step ? 'd' : i === step ? 'c' : undefined} />)}</div>
          <div className="bk-srow">{STEPS.map((t, i) => <span key={t} className={i === step ? 'on' : i < step ? 'd' : ''}>{i < step ? '✓ ' : ''}{t}</span>)}</div>
          {step === 0 && cur && (prevAi || (cur.notes?.length ?? 0) > 0) && (
            <div className="bk-recall">
              <small>{_t("В ПРОШЛЫЙ РАЗ")}</small>
              {prevAi ? <p>{prevAi.main || prevAi.points[0]}</p> : <p>{[...(cur.notes ?? [])].slice(-1)[0].text.slice(0, 220)}</p>}
            </div>
          )}
          <button type="button" className="la-gold" onClick={primary}>{label}</button>
        </div>
      )}
      <div className="lab la-lab">{_t("Ещё сегодня")}</div>
      <button type="button" className="la-card la-row" onClick={onCards}>
        <span className="bk-ic">🗂</span>
        <span className="la-grow"><b>{_t("Карточки на повтор")}</b><small>{due ? _tj("{0} карточек из {1} книг · {2} мин", due, books.filter((b) => dueCardsAll(b, today).length).length, Math.max(1, Math.round(due / 4))) : _t("На сегодня всё повторено")}</small></span>
        <em>›</em>
      </button>
      <YearCard state={state} update={update} today={today} />
      {thought && (
        <div className="la-card">
          <small className="bk-kick">{_t("Мысль дня из твоих выделений")}</small>
          <blockquote className="bk-hl" onClick={() => onAsk(_tj("Объясни эту мысль из «{0}»: {1}", thought.b.title.slice(0, 40), thought.n.text.slice(0, 200)))}>{thought.n.text.slice(0, 260)}<small>{thought.b.title} · {_tj("стр. {0}", thought.n.page)} · {thought.n.date.split('-').reverse().slice(0, 2).join('.')}</small></blockquote>
        </div>
      )}
      <MentorLine state={state} today={today} onMentor={onMentor} streak={streak} cur={cur} />
      <div className="lab la-lab">{_t("Быстро")}</div>
      <div className="la-q4">
        <button type="button" onClick={onAdd}><b>＋</b>{_t("Книга")}</button>
        <button type="button" onClick={() => onAsk('')}><b>?</b>{_t("Спросить")}</button>
        <button type="button" onClick={onCards}><b>🗂</b>{_t("Память")}</button>
        <button type="button" onClick={onMore}><b>☰</b>{_t("Ещё")}</button>
      </div>
    </>
  );
}

/** What the mentor planned for reading today, when it is on with this direction. */
function MentorLine({ state, today, onMentor, streak, cur }: { state: AppState; today: string; onMentor?: () => void; streak: number; cur?: BookMeta }) {
  const m = state.mentor;
  if (!m?.on || m.paused || !m.dirs.includes('books')) return null;
  const items = (m.days.find((d) => d.d === today)?.items ?? []).filter((x) => x.dir === 'books');
  const name = dirOf('books')?.name() ?? '';
  const leftCh = cur?.mode === 'ai' ? (cur.chapters?.length ?? 0) - (cur.read?.length ?? 0) : 0;
  const text = items.length ? items.map((x) => x.t).join(' · ') : leftCh > 0 ? _tj("до конца книги {0} {1}, это около {2} дней", leftCh, plural(leftCh, _t("глава"), _t("главы"), _t("глав")), Math.ceil(leftCh * 1.3)) : streak ? _tj("уже {0} {1} подряд, так держать", streak, plural(streak, _t("день"), _t("дня"), _t("дней"))) : '';
  if (!text) return null;
  return (
    <button type="button" className="la-nud" onClick={onMentor}>
      <span className="la-av" aria-hidden="true" />
      <span><b>{_t("Наставник")}:</b> {text}{items.length && items.every((x) => x.done === 1) ? ' ✓' : ''}<small>{name} · {_t("открыть план")}</small></span>
    </button>
  );
}

/** «12 книг в год», in «Сегодня» (27.12.2026: moved from the shelf, books come first there). */
function YearCard({ state, update, today }: { state: AppState; update: Props['update']; today: string }) {
  const year = today.slice(0, 4);
  const books = state.books ?? [];
  const n = books.filter((b) => b.doneAt?.startsWith(year)).length;
  const gid = state.booksApp?.yearGoalId;
  const goal = gid ? (state.goals ?? []).find((g) => g.id === gid) : undefined;
  const target = goal?.target ?? 12;
  const month = Number(today.slice(5, 7));
  const addGoal = () => {
    const g = { id: uid(), title: _tj("{0} книг в {1}", 12, year), source: 'manual' as const, identity: _t("Я тот, кто читает каждый день"), niyya: '', target: 12, unit: _t("книг"), start: 0, manual: n, due: `${year}-12-31`, habitIds: [], status: 'active' as const, createdAt: today };
    track('books', 'goal_year');
    update((s) => ({ ...s, goals: [...(s.goals ?? []), g], booksApp: { ...(s.booksApp ?? EMPTY), yearGoalId: g.id } }));
  };
  const pct = Math.min(100, Math.round((n / target) * 100));
  return (
    <div className="la-card la-row bk-year">
      <span className="bk-ring" style={{ background: `conic-gradient(#b5832a 0 ${pct}%, var(--line) 0)` }}><i>{n}/{target}</i></span>
      <span className="la-grow">
        <b>{goal ? goal.title : _tj("Прочитано в {0}: {1}", year, n)}</b>
        <small>{goal ? (n >= Math.floor((month / 12) * target) ? _t("Идёшь по плану: 1 книга в месяц") : _tj("По плану к этому месяцу {0}, можно нагнать", Math.floor((month / 12) * target))) : _t("Цель в «Целях» считает прочитанные книги сама")}</small>
      </span>
      {!goal && <button type="button" className="la-sk btn" onClick={addGoal}>{_t("+ Цель 12")}</button>}
    </div>
  );
}

// ---- «Память»: every card, highlight and note of every book ----
function Memory({ books, today, top, update, onOpen, onDone }: { books: BookMeta[]; today: string; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; update: Props['update']; onOpen: (id: string, p: number) => void; onDone: () => void }) {
  const [seg, setSeg] = useState<'cards' | 'hl' | 'notes'>('cards');
  const [list] = useState(() => books.flatMap((b) => dueCardsAll(b, today).map((c) => ({ ...c, b }))));
  const [n, setN] = useState(0);
  const [show, setShow] = useState(false);
  const [ok, setOk] = useState(0);
  const total = books.reduce((k, b) => k + cardCountAll(b), 0);
  const hls = books.flatMap((b) => (b.notes ?? []).filter((x) => isHl(x.text)).map((x) => ({ b, x }))).reverse();
  const notes = books.flatMap((b) => (b.notes ?? []).filter((x) => !isHl(x.text)).map((x) => ({ b, x }))).reverse();
  const boxes = [0, 1, 2, 3, 4, 5].map((bx) => books.reduce((k, b) => k + Object.values(b.cardsDue ?? {}).filter((s) => s.box === bx).length, 0));
  boxes[0] += Math.max(0, total - boxes.reduce((a, c) => a + c, 0)); // new cards sit in the first box
  const max = Math.max(1, ...boxes);
  const grade = (good: boolean) => {
    const c = list[n];
    track('books', good ? 'card_ok' : 'card_again');
    update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === c.b.id ? gradeCard(x, c.key, good, today) : x)) }));
    if (good) setOk(ok + 1);
    setShow(false); setN(n + 1);
    if (n + 1 >= list.length) onDone();
  };
  const titleOf = (b: BookMeta, ch: number) => (ch >= 0 ? b.chapters?.[ch]?.t.slice(0, 36) ?? '' : _t("моя карточка"));
  return (
    <>
      {top(_t("Память"), _tj("{0} карточек · {1} выделений · {2} заметок", total, hls.length, notes.length))}
      <div className="la-seg bk-seg3"><button type="button" aria-pressed={seg === 'cards'} onClick={() => setSeg('cards')}>{_t("Карточки")}</button><button type="button" aria-pressed={seg === 'hl'} onClick={() => setSeg('hl')}>{_t("Выделения")}</button><button type="button" aria-pressed={seg === 'notes'} onClick={() => setSeg('notes')}>{_t("Заметки")}</button></div>
      {seg === 'cards' && (
        <>
          {!total ? <p className="q-msg">{_t("Карточек пока нет. Они появляются с пересказом главы, а ещё их можно делать из любого выделенного места в книге: «В карточки».")}</p>
            : n >= list.length ? (
              <div className="la-card bk-done"><b>{list.length ? _t("Готово на сегодня") : _t("Сегодня повторять нечего")}</b><small>{list.length ? _tj("Помню: {0} из {1}. Трудные вернутся завтра.", ok, list.length) : _t("Карточки вернутся, когда придёт их день.")}</small></div>
            ) : (
              <>
                <div className="bk-cnt"><span>{_t("Сегодня")}: <b>{n + 1} {_t("из")} {list.length}</b></span><span>{list[n].b.title.slice(0, 28)} · {titleOf(list[n].b, list[n].ch)}</span></div>
                <button type="button" className={`bk-fc${show ? ' open' : ''}`} onClick={() => setShow(true)}>
                  <small>{show ? _t("ОТВЕТ") : _t("ВОПРОС")}</small>
                  <b>{show ? list[n].a : list[n].q}</b>
                  {!show && <span>{_t("Нажми, чтобы увидеть ответ")}</span>}
                </button>
                {show && <div className="bk-rate"><button type="button" className="a" onClick={() => grade(false)}>{_t("Забыл")}</button><button type="button" className="c" onClick={() => grade(true)}>{_t("Помню")}</button></div>}
              </>
            )}
          <div className="lab la-lab" style={{ marginTop: 18 }}><span>{_t("Коробки")}</span><em>{_t("1 · 2 · 4 · 7 · 15 · 30 дней")}</em></div>
          <div className="la-card">
            <div className="la-boxes bk-boxes">{boxes.map((k, i) => <div key={i} className={i === 0 && k ? 'h' : ''} style={{ height: `${Math.max(8, Math.round((k / max) * 60))}px` }}><b>{k}</b></div>)}</div>
            <div className="la-bl bk-bl">{['1', '2', '4', '7', '15', '30'].map((d) => <span key={d}>{d} {_t("д")}</span>)}</div>
          </div>
        </>
      )}
      {seg === 'hl' && (hls.length ? hls.map(({ b, x }, k) => (
        <blockquote key={k} className="bk-hl" onClick={() => onOpen(b.id, x.page)}>{x.text.slice(0, 300)}<small>{b.title.slice(0, 40)} · {_tj("стр. {0}", x.page)} · {x.date.split('-').reverse().slice(0, 2).join('.')}</small></blockquote>
      )) : <p className="q-msg">{_t("Выдели текст пальцем в читалке и нажми «В заметки»: выделения соберутся здесь.")}</p>)}
      {seg === 'notes' && (notes.length ? notes.map(({ b, x }, k) => (
        <button type="button" key={k} className="la-card la-row bk-note" onClick={() => onOpen(b.id, x.page)}><span className="la-grow"><b>{x.text.slice(0, 200)}</b><small>{b.title.slice(0, 40)} · {_tj("стр. {0}", x.page)} · {x.date.split('-').reverse().slice(0, 2).join('.')}</small></span><em>›</em></button>
      )) : <p className="q-msg">{_t("Заметок пока нет. Их можно писать под пересказом главы и в конце чтения.")}</p>)}
    </>
  );
}

// ---- «Спросить»: a question over one book or the whole shelf, with sources ----
function Ask({ books, state, top, seed, onSeedUsed, gateAi, onOpen }: { books: BookMeta[]; state: AppState; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; seed: string; onSeedUsed: () => void; gateAi: () => boolean; onOpen: (id: string, p: number) => void }) {
  const [msgs, setMsgs] = useState<AskMsg[]>(loadAsk);
  const [text, setText] = useState('');
  const [scope, setScope] = useState<string>('all');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (seed) { setText(seed); onSeedUsed(); } }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, busy]);
  const push = (l: AskMsg[]) => { setMsgs(l); saveAsk(l); };
  const send = async () => {
    const q = text.trim();
    if (!q || busy || !gateAi()) return;
    if (!books.length) { setErr(_t("Сначала положи книгу на полку.")); return; }
    const mine: AskMsg = { role: 'user', text: q, at: Date.now() };
    const all = [...msgs, mine];
    push(all); setText(''); setBusy(true); setErr('');
    const pool = scope === 'all' ? books : books.filter((b) => b.id === scope);
    const r = await bookAsk(pool, q, all, state.settings.aiYou);
    setBusy(false);
    if (isErr(r)) { setErr(ERR[r.error]()); if (r.error === 'signin') window.dispatchEvent(new Event('lm:signin')); return; }
    track('books', 'ask');
    push([...all, { role: 'assistant', text: r.text, sources: r.sources, at: Date.now() }]);
  };
  const src = (s: AskSource) => {
    const b = books.find((x) => x.id === s.book);
    if (!b) return null;
    const p = s.p ?? (s.ch != null ? b.chapters?.[s.ch]?.p : undefined);
    const t = s.t || (s.ch != null ? b.chapters?.[s.ch]?.t : '') || '';
    return <button type="button" key={`${s.book}${s.ch}${s.p}`} className="bk-src" onClick={() => p && onOpen(b.id, p)}>{b.title.slice(0, 30)}{t ? ` · ${t.slice(0, 30)}` : ''}{p ? ` · ${_tj("стр. {0}", p)}` : ''}</button>;
  };
  const named = books.filter((b) => (b.chapters?.length ?? 0) > 0);
  return (
    <>
      {top(_t("Спросить"), scope === 'all' ? _t("По всей полке") : books.find((b) => b.id === scope)?.title.slice(0, 40) ?? '', undefined,
        named.length > 0 ? <select className="bk-scope" value={scope} onChange={(e) => setScope(e.target.value)} aria-label={_t("Где искать")}><option value="all">{_t("Вся полка")}</option>{named.map((b) => <option key={b.id} value={b.id}>{b.title.slice(0, 40)}</option>)}</select> : undefined)}
      <div className="bk-chat">
        {!msgs.length && <p className="q-msg">{_t("Спроси о любой книге с полки: «О чём третья глава?», «Что автор советует про утро?», «Как это связано с хадисом о намерении?». В ответе будут глава и страница, нажми и откроется книга.")}</p>}
        {msgs.map((m, k) => (
          <div key={k} className={`bk-msg${m.role === 'user' ? ' me' : ''}`}>
            {m.role === 'user' ? m.text : <Md text={m.text} />}
            {!!m.sources?.length && <div className="bk-srcs">{m.sources.map(src)}</div>}
          </div>
        ))}
        {busy && <AiWork cls="bk-aiw" steps={[_t("Собираю главы и заметки"), _t("ИИ ищет ответ в твоих книгах")]} now={1} typical={_t("обычно 10–20 с")} />}
        {err && !busy && <p className="q-msg">{err}</p>}
        <div ref={endRef} />
      </div>
      <div className="bk-inp">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={_t("Вопрос по книге…")} enterKeyHint="send" onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} />
        <button type="button" onClick={() => void send()} disabled={!text.trim() || busy} aria-label={_t("Отправить")}>↑</button>
      </div>
    </>
  );
}

// ---- A selected passage explained simpler ----
function SimplerSheet({ b, t, p, you, onCard, onClose }: { b: BookMeta; t: string; p: number; you?: string; onCard: (q: string, a: string) => void; onClose: () => void }) {
  const [r, setR] = useState<{ text: string; card?: { q: string; a: string } } | null>(null);
  const [err, setErr] = useState('');
  const [added, setAdded] = useState(false);
  useEffect(() => {
    let alive = true;
    void bookSimpler(b, t, undefined, you).then((x) => { if (!alive) return; if (isErr(x)) { setErr(ERR[x.error]()); if (x.error === 'signin') window.dispatchEvent(new Event('lm:signin')); } else { track('books', 'simpler'); setR(x); } });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="dim bk-over" onClick={onClose} />
      <div className="sheet bk-sheet" role="dialog" aria-label={_t("Проще")}>
        <div className="grab" />
        <blockquote className="bk-hl bk-q">{t.slice(0, 240)}<small>{b.title.slice(0, 40)} · {_tj("стр. {0}", p)}</small></blockquote>
        {!r && !err && <AiWork cls="bk-aiw" steps={[_t("ИИ читает отрывок"), _t("Объясняет проще")]} now={1} typical={_t("обычно 5–10 с")} />}
        {err && <p className="q-msg">{err}</p>}
        {r && (
          <>
            <div className="bk-simple"><b>💡 {_t("Проще")}:</b><Md text={r.text} /></div>
            {r.card && !added && <button type="button" className="ghost-btn la-w" onClick={() => { onCard(r.card!.q, r.card!.a); setAdded(true); }}>{_tj("🗂 В карточки: «{0}»", r.card.q.slice(0, 60))}</button>}
            {added && <p className="tiny la-c">{_t("Карточка добавлена, повторим завтра.")}</p>}
          </>
        )}
        <button type="button" className="la-pri" onClick={onClose}>{_t("Понятно")}</button>
      </div>
    </>
  );
}

// ---- After a chapter: 3 questions, a spoken retelling, «Применить» ----
function QuizSheet({ b, i, state, update, today, onClose }: { b: BookMeta; i: number; state: AppState; update: Props['update']; today: string; onClose: () => void }) {
  const have = b.quiz?.[i];
  const [qz, setQz] = useState(have ?? null);
  const [err, setErr] = useState('');
  const [n, setN] = useState(have?.done ? 3 : 0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(have?.score ?? 0);
  const [said, setSaid] = useState('');
  const [mic, setMic] = useState(false);
  const [check, setCheck] = useState<{ say: string; missed: string[]; score: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [applied, setApplied] = useState('');
  const lis = useRef<Listening | null>(null);
  const you = state.settings.aiYou;
  const ch = b.chapters?.[i];
  const patch = (p: Partial<BookMeta>) => update((s) => ({ ...s, books: (s.books ?? []).map((x) => (x.id === b.id ? { ...x, ...p } : x)) }));
  useEffect(() => {
    if (qz) return;
    let alive = true;
    void bookQuiz(b, i, you).then((r) => {
      if (!alive) return;
      if (isErr(r)) { setErr(ERR[r.error]()); if (r.error === 'signin') window.dispatchEvent(new Event('lm:signin')); return; }
      track('books', 'quiz');
      const q = { qs: r.qs, apply: r.apply || undefined };
      setQz(q); patch({ quiz: { ...(b.quiz ?? {}), [i]: q } });
    });
    return () => { alive = false; lis.current?.abort(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (k: number) => {
    if (pick !== null || !qz) return;
    setPick(k);
    const ok = k === qz.qs[n].ok;
    const sc = score + (ok ? 1 : 0);
    setScore(sc);
    setTimeout(() => {
      setPick(null);
      const nn = n + 1;
      setN(nn);
      if (nn >= qz.qs.length) patch({ quiz: { ...(b.quiz ?? {}), [i]: { ...qz, done: true, score: sc } } });
    }, 900);
  };
  const stt = sttAvailable();
  const lang = isEn ? 'en-US' : 'ru-RU';
  const startMic = () => {
    if (mic) { lis.current?.stop(); return; }
    const l = listen(lang, (t) => setSaid(t), (t, e) => { setMic(false); lis.current = null; if (!e && t) setSaid(t); });
    if (l) { lis.current = l; setMic(true); }
  };
  const doCheck = async () => {
    if (!said.trim() || checking) return;
    setChecking(true); setErr('');
    const r = await bookCheck(b, i, said.trim(), you);
    setChecking(false);
    if (isErr(r)) { setErr(ERR[r.error]()); return; }
    track('books', 'check');
    setCheck(r);
    if (r.missed.length) patch({ myCards: [...(b.myCards ?? []), ...r.missed.map((m) => ({ q: _tj("{0}: что ещё важно в главе «{1}»?", b.title.slice(0, 30), (ch?.t ?? '').slice(0, 40)), a: m, page: ch?.p ?? 1 }))] });
  };
  const apply = (where: 'habit' | 'goal') => {
    const t = qz?.apply ?? '';
    if (!t) return;
    track('books', `apply_${where}`);
    update((s) => where === 'habit'
      ? { ...s, habits: [...s.habits, { id: uid(), action: t.slice(0, 80), min: _t("1 раз"), anchor: 'isha' as const, sphere: 'mind' as const, status: 'active' as const, createdAt: today }] }
      : { ...s, goals: [...(s.goals ?? []), { id: uid(), title: t.slice(0, 90), source: 'steps' as const, identity: _tj("Я тот, кто применяет прочитанное"), niyya: '', target: 1, unit: _t("шаг"), start: 0, manual: 0, due: addDays(today, 7), habitIds: [], status: 'active' as const, createdAt: today, steps: [{ id: uid(), text: t.slice(0, 120) }] }] });
    setApplied(where);
  };
  const doneQ = qz && n >= qz.qs.length;
  return (
    <>
      <div className="dim bk-over" />
      <div className="sheet bk-sheet bk-quiz" role="dialog" aria-label={_t("Проверь себя")}>
        <div className="grab" />
        <div className="la-top"><div className="la-ttl"><b>{_tj("Глава {0} прочитана", i + 1)}</b><small>{(ch?.t ?? b.title).slice(0, 60)}</small></div>{qz && <span className="la-sk">{doneQ ? `${score} ${_t("из")} ${qz.qs.length}` : `${n + 1} / ${qz.qs.length}`}</span>}</div>
        {!qz && !err && <AiWork cls="bk-aiw" steps={[_t("ИИ читает главу"), _t("Готовит 3 вопроса")]} now={1} typical={_t("обычно 10–20 с")} />}
        {err && <p className="q-msg">{err}</p>}
        {qz && !doneQ && (
          <>
            <div className="lab la-lab">{_tj("Вопрос {0} из {1}", n + 1, qz.qs.length)}</div>
            <p className="bk-qq">{qz.qs[n].q}</p>
            {qz.qs[n].opts.map((o, k) => <button key={k} type="button" className={`bk-opt${pick !== null && k === qz.qs[n].ok ? ' ok' : pick === k ? ' no' : ''}`} disabled={pick !== null} onClick={() => answer(k)}>{pick !== null && k === qz.qs[n].ok ? '✓ ' : ''}{o}</button>)}
          </>
        )}
        {qz && doneQ && (
          <>
            <div className="lab la-lab">{_t("Расскажи своими словами")}</div>
            {!check ? (
              <div className="la-card bk-say">
                <div className="bk-sayrow">
                  {stt && <button type="button" className={`bk-mic${mic ? ' on' : ''}`} onClick={startMic} aria-label={_t("Говорить")}>🎙</button>}
                  <textarea value={said} onChange={(e) => setSaid(e.target.value)} rows={2} placeholder={stt ? _t("Нажми микрофон и расскажи, о чём была глава, или напиши") : _t("Напиши в двух-трёх фразах, о чём была глава")} />
                </div>
                <div className="row2 light"><button type="button" onClick={() => setCheck({ say: '', missed: [], score: 0 })}>{_t("Пропустить")}</button><button type="button" className="pri-btn" disabled={!said.trim() || checking} onClick={() => void doCheck()}>{checking ? _t("ИИ сверяет…") : _t("Проверить")}</button></div>
              </div>
            ) : check.say ? (
              <div className="la-card bk-fb"><b>{_t("ИИ")}:</b> {check.say}{check.missed.length > 0 && <><br /><small>{_t("Упущено")}: {check.missed.join('; ')}. {_t("Добавил в карточки.")}</small></>}</div>
            ) : null}
            {qz.apply && (
              <div className="la-card bk-apply">
                <small className="bk-kick">{_t("Применить")}</small>
                <p>{qz.apply}</p>
                {applied ? <p className="tiny">{applied === 'habit' ? _t("Привычка добавлена: появится в «Сегодня» после Иши, намаз можно поменять.") : _t("Цель с одним шагом добавлена в «Цели».")}</p>
                  : <div className="row2 light"><button type="button" className="pri-btn" onClick={() => apply('habit')}>{_t("В привычки")}</button><button type="button" onClick={() => apply('goal')}>{_t("В Цели")}</button></div>}
              </div>
            )}
          </>
        )}
        <button type="button" className={doneQ || err ? 'la-pri' : 'link-btn la-w'} onClick={onClose}>{doneQ ? _t("Готово") : _t("Позже")}</button>
      </div>
    </>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
  shelf: <><path d="M4 4h4v16H4zM10 4h4v16h-4zM15.5 5l3.9-1 4 15.5-3.9 1z" /></>,
  memory: <><rect x="3" y="6" width="13" height="14" rx="2.5" /><path d="M8 3h11a2 2 0 012 2v12" /><path d="M7 11h5M7 15h3" /></>,
  ask: <><path d="M4 5h16v11H9l-5 4z" /><path d="M10 9.5a2 2 0 113 1.7c-.7.4-1 .8-1 1.3" /><circle cx="12" cy="14" r=".6" fill="currentColor" /></>,
};
export { markChapter };
