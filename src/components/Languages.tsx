import { TgStart } from './Together';
import { ResultShare } from './ResultShare';
import { langResSpec } from './SvcSpecs';
import { isCloud } from '../cloud';
import { useEffect, useMemo, useState } from 'react';
import type { AppState, Card, LangState, Mark } from '../types';
import { uid } from '../store';
import { addDays, dayKey, plural } from '../dates';
import { _t, _tj, isEn } from '../i18n';
import { hasVoice, speak, speechLang } from '../speech';
import { lookupIpa, needsLookup, pronOf } from '../pron';
import { sayAr } from '../course/arAudio';
import { sayEn } from '../course/enAudio';
import { track } from '../usage';
import { A1 } from '../course/a1';
import { AR1, LETTERS } from '../course/ar1';
import { COURSE_DAYS, EMPTY_LANGS, LEVELS, courseOf, langStreak, type CourseLang } from '../langs';
import { Course, EN_FREE_DAYS, RecList } from './Course';
import { AR_FREE_DAYS, ArCourse, LetterCard, QuranWord } from './ArCourse';
import { PIcon } from './PIcon';

// «Языки» as one place (05.12.2026, mockup approved): language chips on top; for Arabic and English one
// «Занятие на сегодня» (review of due words → new lesson → dialog → speak), the A1 path and «Моё»:
// words, letters, words of the Quran, recordings, videos. Other languages (Turkish, your own) are word cards only.

export interface Lang { id: string; label: string; rtl?: boolean; starter: [string, string][] }

export const LANGS: Lang[] = [
  {
    id: 'en', label: _t("Английский"),
    starter: [
      ['habit', _t("привычка")], ['goal', _t("цель")], ['patience', _t("терпение")], ['gratitude', _t("благодарность")],
      ['knowledge', _t("знание")], ['consistency', _t("постоянство")], ['effort', _t("усилие")], ['to improve', _t("улучшать")],
      ['mercy', _t("милость")], ['family', _t("семья")], ['health', _t("здоровье")], ['to remember', _t("помнить")],
      ['success', _t("успех")], ['honest', _t("честный")], ['time', _t("время")], ['morning', _t("утро")],
      ['evening', _t("вечер")], ['to read', _t("читать")], ['to grow', _t("расти")], ['step', _t("шаг")],
    ],
  },
  {
    id: 'ar', label: _t("Арабский"), rtl: true,
    starter: [
      ['اللَّه', _t("Аллах")], ['رَبّ', _t("Господь")], ['قَالَ', _t("сказал")], ['كِتَاب', _t("книга, Писание")],
      ['يَوْم', _t("день")], ['أَرْض', _t("земля")], ['سَمَاء', _t("небо")], ['قَلْب', _t("сердце")],
      ['نَار', _t("огонь")], ['جَنَّة', _t("сад, Рай")], ['عِلْم', _t("знание")], ['عَمَل', _t("дело, деяние")],
      ['صَلَاة', _t("молитва, намаз")], ['رَحْمَة', _t("милость")], ['نَاس', _t("люди")], ['حَقّ', _t("истина")],
      ['خَيْر', _t("благо")], ['نَفْس', _t("душа")], ['دِين', _t("религия")], ['صَبْر', _t("терпение")],
    ],
  },
  {
    id: 'tr', label: _t("Турецкий"),
    starter: [
      ['alışkanlık', _t("привычка")], ['merhaba', _t("привет")], ['teşekkür ederim', _t("спасибо")], ['evet', _t("да")],
      ['hayır', _t("нет")], ['su', _t("вода")], ['ekmek', _t("хлеб")], ['ev', _t("дом")],
      ['aile', _t("семья")], ['kitap', _t("книга")], ['okumak', _t("читать")], ['sabah', _t("утро")],
      ['akşam', _t("вечер")], ['bugün', _t("сегодня")], ['yarın', _t("завтра")], ['güzel', _t("красивый, хороший")],
      ['zaman', _t("время")], ['sağlık', _t("здоровье")], ['çalışmak', _t("работать")], ['sabır', _t("терпение")],
    ],
  },
];

// Leitner: days until the next review for each box.
export const INTERVAL = [0, 1, 2, 4, 7, 14, 30];
export const SESSION_MAX = 20;
/** Review step of the daily lesson: a few words, so the lesson stays about 12 minutes. */
export const LESSON_REVIEW = 10;

export const langOf = (id: string): Lang =>
  LANGS.find((l) => l.id === id) ?? { id, label: id.replace(/^custom:/, ''), starter: [] };
const isCourse = (id: string): id is CourseLang => id === 'ar' || (id === 'en' && !isEn);

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  /** The whole course with all days (browse mode). */
  onCourse?: () => void;
  onCourseAr?: () => void;
  onVideos?: () => void;
  /** Open on this language (Services → «Арабский» / «Английский», /arabic, /english). */
  initial?: CourseLang;
  /** On its own page: one language, no chips; from day 4 on `gate` asks to sign in. */
  page?: boolean;
  gate?: () => boolean;
  /** 13.12.2026: Arabic is its own app; the chip and the default open it there. */
  onArabic?: () => void;
  /** «Английский» opens as its own app (EnglishApp) when given. */
  onEnglish?: () => void;
}

type View = 'home' | 'review' | 'words' | 'lesson' | 'letters' | 'quran' | 'recs' | 'add';

export function Languages({ state, update, habitName, onExit, onFinish, onCourse, onCourseAr, onVideos, initial, page, gate, onArabic, onEnglish }: Props) {
  const today = dayKey(new Date());
  const ls: LangState = state.langs ?? EMPTY_LANGS;
  const [sel, setSel] = useState<string>(() => initial ?? (ls.current && (ls.current !== 'en' || !isEn) ? ls.current : state.course && !state.courseAr && !isEn ? 'en' : 'ar'));
  const [view, setView] = useState<View>('home');
  const [inLesson, setInLesson] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [custom, setCustom] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');

  const setLs = (fn: (l: LangState) => LangState) => update((s) => ({ ...s, langs: fn(s.langs ?? EMPTY_LANGS) }));
  const ensure = (l: LangState, id: string): LangState => {
    const decks = { ...l.decks };
    if (!decks[id]) decks[id] = langOf(id).starter.map(([f, b]) => ({ id: uid(), front: f, back: b, box: 0, due: today }));
    return { ...l, current: id, decks };
  };
  const choose = (id: string) => { if (id === 'ar' && onArabic) { onArabic(); return; } if (id === 'en' && onEnglish) { onEnglish(); return; } setSel(id); setView('home'); setLs((l) => ensure(l, id)); };
  useEffect(() => { if (sel === 'ar' && onArabic) onArabic(); if (sel === 'en' && onEnglish) onEnglish(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The deck of the language on screen exists from the first look (the starter words).
  useEffect(() => { if (!ls.decks[sel] && !(isCourse(sel) && needsStart)) setLs((l) => ensure(l, sel)); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const lang = langOf(sel);
  const deck = ls.decks[sel] ?? [];
  const due = deck.filter((c) => c.due <= today);
  const learned = deck.filter((c) => c.box >= 4).length;
  const cl = isCourse(sel) ? sel : null;
  const course = cl ? courseOf(state, cl) : undefined;
  const needsStart = !!cl && ls.lvl?.[cl] === undefined && !course;

  const grade = (cardId: string, ok: boolean) =>
    (track('langs', 'card'), setLs((l) => ({
      ...l,
      decks: {
        ...l.decks,
        [sel]: (l.decks[sel] ?? []).map((c) => {
          if (c.id !== cardId) return c;
          const box = ok ? Math.min(INTERVAL.length - 1, c.box + 1) : 0;
          return { ...c, box, due: addDays(today, INTERVAL[box]) };
        }),
      },
    })));

  const setTr = (cardId: string, tr: string) =>
    setLs((l) => ({ ...l, decks: Object.fromEntries(Object.entries(l.decks).map(([k, d]) => [k, d.map((c) => (c.id === cardId ? { ...c, tr } : c))])) }));

  const addCard = () => {
    if (!front.trim() || !back.trim()) return;
    const id = uid();
    const w = front.trim();
    setLs((l) => ({ ...l, decks: { ...l.decks, [sel]: [{ id, front: w, back: back.trim(), box: 0, due: today }, ...(l.decks[sel] ?? [])] } }));
    if (needsLookup(sel, w)) lookupIpa(w).then((ipa) => { if (ipa) setTr(id, ipa); });
    setFront('');
    setBack('');
  };
  const removeCard = (id: string) => setLs((l) => ({ ...l, decks: { ...l.decks, [sel]: (l.decks[sel] ?? []).filter((c) => c.id !== id) } }));

  // The daily lesson: due words first (a few), then the course day as one stream.
  const freeDays = cl === 'ar' ? AR_FREE_DAYS : EN_FREE_DAYS;
  const startLesson = () => {
    if (!cl) return;
    if (gate && (course?.day ?? 0) - (course?.from ?? 0) >= freeDays && !gate()) return;
    track('langs', 'lesson_start');
    setReviewed(0);
    setInLesson(true);
    setView(due.length ? 'review' : 'lesson');
  };

  const begin = (day: number, remind: boolean) => {
    if (!cl) return;
    track('langs', `start_${cl}_${day}`);
    update((s) => {
      const l = ensure(s.langs ?? EMPTY_LANGS, cl);
      const c = { learned: [], done: [], day, from: day };
      const name = cl === 'ar' ? _t("Арабский 10 минут") : _t("Английский 10 минут");
      const has = s.habits.some((h) => h.status === 'active' && h.action === name);
      const habits = remind && !has ? [...s.habits, { id: uid(), action: name, min: _t("1 фраза вслух"), anchor: 'asr' as const, sphere: 'mind' as const, status: 'active' as const, createdAt: today }] : s.habits;
      return { ...s, habits, langs: { ...l, lvl: { ...(l.lvl ?? {}), [cl]: day } }, ...(cl === 'ar' ? { courseAr: c } : { course: c }) };
    });
    setReviewed(0);
    setInLesson(true);
    setView('lesson');
  };

  if (view === 'review')
    return (
      <Review lang={lang} cards={(inLesson ? due.slice(0, LESSON_REVIEW) : due.slice(0, SESSION_MAX))} habitName={inLesson ? undefined : habitName} onGrade={grade} onTr={setTr}
        onBack={() => { setInLesson(false); setView('home'); }}
        onFinish={(m) => { onFinish(m); setView('home'); }}
        next={inLesson ? (n) => { setReviewed(n); setView('lesson'); } : undefined} />
    );

  if (view === 'lesson' && cl) {
    const back2 = () => { setInLesson(false); setView('home'); };
    const fin = (m: Mark) => { onFinish(m); back2(); };
    return cl === 'ar'
      ? <ArCourse flow reviewed={reviewed} page={page} gate={gate} state={state} update={update} habitName={habitName} onExit={back2} onFinish={fin} />
      : <Course flow reviewed={reviewed} page={page} gate={gate} state={state} update={update} habitName={habitName} onExit={back2} onFinish={fin} />;
  }

  const top = (title: string, sub: string, backTo?: () => void) => (
    <div className="sess-top">
      {(backTo || !page) && (
        <button type="button" className="icon-btn" onClick={backTo ?? onExit} aria-label={backTo ? _t("Назад") : _t("Выйти")}>{backTo ? '‹' : '✕'}</button>
      )}
      <div><b>{title}</b><small>{sub}</small></div>
    </div>
  );
  const home = () => setView('home');

  if (view === 'letters')
    return (
      <div className="sess light-sess">
        {top(_t("Буквы"), _t("28 букв: формы и слово-пример"), home)}
        <div className="q-list course">
          <p className="tiny">{_t("Нажми на букву, послушай название, потом слово-пример. В уроках дней 1–7 буквы идут по 4 в день.")}</p>
          {LETTERS.flat().map((x, n) => <LetterCard key={x[0]} x={x} n={n} slow={false} />)}
        </div>
      </div>
    );

  if (view === 'quran')
    return (
      <div className="sess light-sess">
        {top(_t("Слова из Корана"), _t("По одному слову в каждом уроке"), home)}
        <div className="q-list course">
          <p className="tiny">{_t("Частые слова Корана с аятом, где они встречаются. Помогают понимать намаз и короткие суры.")}</p>
          {AR1.map((l, i) => (
            <div key={i} className="lh-qw" data-open={dayDone(course, i) || undefined}>
              <small className="lh-day">{_tj("День {0}", i + 1)}</small>
              <QuranWord q={l.q} />
            </div>
          ))}
        </div>
      </div>
    );

  if (view === 'recs' && cl) {
    const rec = course?.rec ?? {};
    const days = Object.keys(rec).map(Number).sort((a, b) => a - b);
    const fmt = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}`; };
    return (
      <div className="sess light-sess">
        {top(_t("Мои записи"), _t("Шаг «Говори» каждого урока"), home)}
        <div className="q-list course">
          {days.length ? <RecList days={days} rec={rec} fmt={fmt} prefix={cl === 'ar' ? 'speak-ar:' : 'speak:'} />
            : <p className="q-msg">{_t("Записей пока нет. В конце каждого урока есть шаг «Говори»: запиши себя, а через неделю послушай и услышь разницу.")}</p>}
          <p className="tiny">{_t("Записи хранятся только на этом телефоне.")}</p>
        </div>
      </div>
    );
  }

  if (view === 'words')
    return (
      <div className="sess light-sess">
        {top(_tj("Мои слова: {0}", lang.label), _tj("{0} в наборе · выучено {1}", deck.length, learned), home)}
        <div className="q-list">
          <button type="button" className="pri-btn big-btn" disabled={!due.length} onClick={() => { setInLesson(false); setView('review'); }}>
            {due.length ? _t("Повторить {0}", Math.min(due.length, SESSION_MAX)) : _t("На сегодня всё повторено")}
          </button>
          <div className="lab">{_t("Новое слово")}</div>
          <div className="add-card">
            <input value={front} onChange={(e) => setFront(e.target.value)} placeholder={lang.rtl ? 'كَلِمَة' : _t("слово")} dir={lang.rtl ? 'rtl' : undefined} />
            <input value={back} onChange={(e) => setBack(e.target.value)} placeholder={_t("перевод")} />
            <button type="button" className="pri-btn" disabled={!front.trim() || !back.trim()} onClick={addCard}>+</button>
          </div>
          <p className="tiny">{_t("Каждое слово возвращается через 1, 2, 4, 7, 14 и 30 дней, если ты его помнишь. Если забыл, начинается сначала.")}</p>
          {deck.map((c) => (
            <div className="word" key={c.id}>
              <span className="w-fp">
                <span className={lang.rtl ? 'w-f ar' : 'w-f'} dir={lang.rtl ? 'rtl' : undefined}>{c.front}</span>
                {pronOf(lang.id, c.front, c.tr).map((x) => <small key={x} className="w-tr">{x}</small>)}
              </span>
              <span className="w-b">{c.back}{c.day !== undefined && <small className="w-day">{_tj("день {0}", c.day + 1)}</small>}</span>
              <SayBtn lang={lang.id} text={c.front} small />
              <span className="w-box" title={_t("Уровень")}>{c.box}</span>
              <button type="button" className="hg-act" onClick={() => removeCard(c.id)}>{_t("Убрать")}</button>
            </div>
          ))}
        </div>
      </div>
    );

  if (view === 'add')
    return (
      <div className="sess light-sess">
        {top(_t("Другой язык"), _t("Карточки слов с повторением"), home)}
        <div className="q-list">
          <p className="tiny">{_t("Для арабского и английского есть курс по дням. Для других языков пока карточки слов.")}</p>
          <div className="langs">
            {LANGS.filter((l) => !isCourse(l.id) && l.id !== 'en' && l.id !== 'ar').map((l) => (
              <button key={l.id} type="button" onClick={() => choose(l.id)}>{l.label}</button>
            ))}
            {isEn && <button type="button" onClick={() => choose('en')}>{langOf('en').label}</button>}
          </div>
          <div className="custom-lang">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={_t("Другой язык, например немецкий")} />
            <button type="button" disabled={!custom.trim()} onClick={() => { choose(`custom:${custom.trim()}`); setCustom(''); }}>{_t("Добавить")}</button>
          </div>
        </div>
      </div>
    );

  // ---- home ----
  const chips: string[] = [...(isEn ? ['ar'] : ['ar', 'en']), ...Object.keys(ls.decks).filter((id) => !isCourse(id))];
  const chipRow = !page && (
    <div className="lh-chips" role="tablist">
      {chips.map((id) => (
        <button key={id} type="button" role="tab" aria-selected={sel === id} onClick={() => choose(id)}>{langOf(id).label}</button>
      ))}
      <button type="button" className="add" onClick={() => setView('add')}>{_t("＋ язык")}</button>
    </div>
  );
  const title = page ? (cl === 'ar' ? _t("Арабский по дням") : _t("Английский по дням")) : _t("Языки");
  const sub = cl ? _t("10–15 минут в день, по шагам") : _t("Карточки слов с повторением");

  // First look at a course language: one question, then straight into day N.
  if (cl && needsStart) return <Start lang={cl} page={page} title={title} top={top} chipRow={chipRow} onStart={begin} />;

  return (
    <div className="sess light-sess">
      {top(title, habitName ?? sub)}
      <div className="q-list">
        {chipRow}
        {cl ? (
          <>
            <TodayCard lang={cl} state={state} today={today} due={Math.min(due.length, LESSON_REVIEW)} onStart={startLesson} onReview={() => { setInLesson(false); setView('review'); }} />
            <div className="lab">{_t("Моё")}</div>
            <div className="pgrp lh-my">
              <button type="button" className="prow" onClick={() => setView('words')}>
                <PIcon k="books" badge={due.length || undefined} /><span><b>{_t("Мои слова")}</b><small>{_tj("{0} · выучено {1}", `${deck.length} ${plural(deck.length, _t("слово"), _t("слова"), _t("слов"))}`, learned)}</small></span><em>›</em>
              </button>
              {cl === 'ar' && (
                <button type="button" className="prow" onClick={() => setView('letters')}>
                  <PIcon k="lang" /><span><b>{_t("Буквы")}</b><small>{_t("28 букв, формы, огласовки")}</small></span><em>›</em>
                </button>
              )}
              {cl === 'ar' && (
                <button type="button" className="prow" onClick={() => setView('quran')}>
                  <PIcon k="book" /><span><b>{_t("Слова из Корана")}</b><small>{_t("Частые слова: понимать намаз и суры")}</small></span><em>›</em>
                </button>
              )}
              <button type="button" className="prow" onClick={() => setView('recs')}>
                <PIcon k="mic" /><span><b>{_t("Мои записи")}</b><small>{(() => { const n = Object.keys(course?.rec ?? {}).length; return n ? _tj("Записей «Говори»: {0}", n) : _t("Твой голос по дням"); })()}</small></span><em>›</em>
              </button>
              {onVideos && (
                <button type="button" className="prow" onClick={onVideos}>
                  <PIcon k="play" /><span><b>{_t("Видео")}</b><small>{_t("Плейлисты для изучения языков")}</small></span><em>›</em>
                </button>
              )}
            </div>
            {(cl === 'ar' ? onCourseAr : onCourse) && (
              <button type="button" className="link-btn lh-all" onClick={cl === 'ar' ? onCourseAr : onCourse}>{_tj("Все {0} уроков курса", COURSE_DAYS)}</button>
            )}
          </>
        ) : (
          <>
            <div className="stat-card" style={{ marginTop: 6 }}>
              <div className="big">{due.length}</div>
              <div>
                <b>{due.length ? _t("{0} к повторению", plural(due.length, _t("слово"), _t("слова"), _t("слов"))) : _t("На сегодня всё повторено")}</b>
                <small>{_tj("{0} в наборе · выучено {1}", deck.length, learned)}</small>
              </div>
            </div>
            <button type="button" className="pri-btn big-btn" disabled={!due.length} onClick={() => { setInLesson(false); setView('review'); }}>
              {due.length ? _t("Повторить {0}", Math.min(due.length, SESSION_MAX)) : _t("Приходи завтра")}
            </button>
            <button type="button" className="ghost-btn" style={{ width: '100%', marginTop: 8 }} onClick={() => setView('words')}>{_tj("Все слова и новое слово ({0})", deck.length)}</button>
            <p className="tiny">{_t("Для этого языка пока только карточки слов. Курс по дням есть для арабского и английского.")}</p>
          </>
        )}
      </div>
    </div>
  );
}

const dayDone = (c: { done: number[] } | undefined, i: number) => !!c?.done.includes(i);

/** «Занятие на сегодня»: the day, its steps, the A1 path and the streak. */
function TodayCard({ lang, state, today, due, onStart, onReview }: { lang: CourseLang; state: AppState; today: string; due: number; onStart: () => void; onReview: () => void }) {
  const c = courseOf(state, lang) ?? { learned: [], done: [], day: 0 };
  const titles = lang === 'ar' ? AR1.map((l) => (isEn ? l.t[1] : l.t[0])) : A1.map((l) => l.t);
  const doneToday = !!state.langs?.days?.[lang]?.includes(today);
  const streak = langStreak(state.langs ?? EMPTY_LANGS, lang, today);
  const finished = c.done.length >= titles.length;
  const steps = [due ? _tj("Повтор {0}", `${due} ${plural(due, _t("слова"), _t("слов"), _t("слов"))}`) : '', lang === 'ar' && c.day < LETTERS.length ? _t("буквы") : '', _t("новый урок"), _t("Говори")].filter(Boolean);
  return (
    <div className="lh-today">
      <small>{doneToday ? _t("СЕГОДНЯ УРОК ПРОЙДЕН ✓") : _t("ЗАНЯТИЕ НА СЕГОДНЯ · ≈ 12 МИН")}</small>
      <b>{finished ? _t("Курс A1 пройден, машаАллах!") : _tj("День {0} · «{1}»", c.day + 1, titles[c.day])}</b>
      {!finished && <span className="lh-steps">{steps.join(' → ')}</span>}
      <div className="lh-path" aria-hidden="true">
        {titles.map((_, i) => <i key={i} data-st={c.done.includes(i) ? 'd' : i === c.day ? 'c' : undefined} />)}
      </div>
      <span className="lh-meta">{_tj("A1 · пройдено {0} из {1}", c.done.length, titles.length)}{streak ? _tj(" · серия {0}", `${streak} ${plural(streak, _t("день"), _t("дня"), _t("дней"))}`) : ''}</span>
      {doneToday ? (
        <div className="lh-btns">
          {due > 0 && <button type="button" className="lh-btn" onClick={onReview}>{_tj("Повторить слова · {0}", due)}</button>}
          {!finished && <button type="button" className={due > 0 ? 'lh-btn ghost' : 'lh-btn'} onClick={onStart}>{_t("Ещё урок")}</button>}
        </div>
      ) : (
        <button type="button" className="lh-btn" onClick={finished ? onReview : onStart}>{finished ? _t("Повторить слова") : c.done.length || c.day > (c.from ?? 0) ? _t("Продолжить") : _t("Начать занятие")}</button>
      )}
      {doneToday && [3, 7, 30].includes(streak) && <div className="lh-tg"><ResultShare id={`lang-${lang}-${streak}`} tag="res" title={_t("Поделиться серией")} sub={_t("Друг увидит твою серию и первый урок без входа")}
        card={{ kick: lang === 'ar' ? _t("Арабский") : _t("Английский"), h: lang === 'ar' ? _tj("{0} арабского подряд", `${streak} ${plural(streak, _t("день"), _t("дня"), _t("дней"))}`) : _tj("{0} английского подряд", `${streak} ${plural(streak, _t("день"), _t("дня"), _t("дней"))}`), p: lang === 'ar' ? _t("Урок 10 минут · начни с букв") : _t("Урок 10 минут · фразы со звуком") }}
        adv={lang === 'ar' ? _t("арабский по 10 минут") : _t("английский по 10 минут")} spec={langResSpec(lang === 'ar' ? 'ar' : 'en', streak)} /></div>}
      {doneToday && isCloud && <div className="lh-tg"><TgStart k={lang === 'ar' ? 'arabic' : 'english'} state={state} today={today} /></div>}
    </div>
  );
}

/** First look at Arabic or English: what you already know → the start day; a daily reminder after Asr. */
function Start({ lang, page, title, top, chipRow, onStart }: {
  lang: CourseLang; page?: boolean; title: string; top: (t: string, s: string) => JSX.Element; chipRow: false | JSX.Element | undefined; onStart: (day: number, remind: boolean) => void;
}) {
  const [pick, setPick] = useState(0);
  const [remind, setRemind] = useState(!page);
  const opts = LEVELS[lang];
  return (
    <div className="sess light-sess">
      {top(page ? title : lang === 'ar' ? _t("Учим арабский") : _t("Учим английский"), _t("Ответь на один вопрос"))}
      <div className="q-list">
        {chipRow}
        <div className="lab">{_t("Что ты уже умеешь?")}</div>
        {opts.map((o, i) => (
          <button key={o.day} type="button" className="lh-opt" aria-pressed={pick === i} onClick={() => setPick(i)}>
            <b>{o.t()}</b><small>{o.s()}</small>
          </button>
        ))}
        {!page && (
          <label className="lh-rem">
            <span><b>{_t("Напоминание после Асра")}</b><small>{_t("Появится в «Сегодня» как привычка, намаз можно поменять")}</small></span>
            <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
          </label>
        )}
        <button type="button" className="pri-btn big-btn" onClick={() => onStart(opts[pick].day, remind)}>{_t("Начать")}</button>
        <p className="tiny">{lang === 'ar' ? _t("30 уроков по 10–15 минут: буквы, фразы с озвучкой, диалоги, слово из Корана.") : _t("30 уроков по 10–15 минут: фразы с озвучкой, диалоги, разговор вслух.")}</p>
      </div>
    </div>
  );
}

/** Listen button: the phone's own voice for this language. */
export function SayBtn({ lang, text, small, slow }: { lang: string; text: string; small?: boolean; slow?: boolean }) {
  const code = speechLang(lang);
  const [none, setNone] = useState(false);
  if (!code) return null;
  const say = () => {
    // Arabic: the recorded course clip when there is one, else the phone voice.
    if (lang === 'ar') { void sayAr(text, slow).then((ok) => setNone(!ok)); return; }
    if (lang === 'en') { void sayEn(text, slow).then((ok) => setNone(!ok)); return; }
    if (hasVoice(code) === false) { setNone(true); return; }
    void speak(text, slow, code);
  };
  return (
    <button type="button" className={small ? 'say-btn sm' : 'say-btn'} onClick={(e) => { e.stopPropagation(); say(); }} aria-label={slow ? _t("Послушать медленно") : _t("Послушать произношение")} title={none ? _t("На этом телефоне нет голоса для этого языка") : undefined}>
      {none ? '🔇' : slow ? '🐢' : '🔊'}
    </button>
  );
}

export function Review({ lang, cards, habitName, onGrade, onTr, onBack, onFinish, next }: {
  lang: Lang; cards: Card[]; habitName?: string; onGrade: (id: string, ok: boolean) => void; onTr: (id: string, tr: string) => void; onBack: () => void; onFinish: (m: Mark) => void;
  /** Step 1 of the daily lesson: at the end go on to the new lesson. */
  next?: (n: number) => void;
}) {
  const [queue] = useState(() => [...cards].sort(() => Math.random() - 0.5));
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [ok, setOk] = useState(0);
  const card = queue[i];
  const done = i >= queue.length;
  const pct = useMemo(() => (queue.length ? (i / queue.length) * 100 : 100), [i, queue.length]);
  const [found, setFound] = useState<Record<string, string>>({});
  const code = speechLang(lang.id);

  // English words added before IPA lookup existed: find it once, keep it on the card.
  useEffect(() => {
    let off = false;
    (async () => {
      for (const c of queue) {
        if (off) return;
        if (!needsLookup(lang.id, c.front, c.tr)) continue;
        const ipa = await lookupIpa(c.front);
        if (ipa && !off) { setFound((f) => ({ ...f, [c.id]: ipa })); onTr(c.id, ipa); }
      }
    })();
    return () => { off = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Say the word when a new card comes up.
  useEffect(() => {
    if (!card || !code) return;
    if (lang.id === 'ar') { const t = setTimeout(() => void sayAr(card.front), 250); return () => clearTimeout(t); }
    if (lang.id === 'en') { const t = setTimeout(() => void sayEn(card.front), 250); return () => clearTimeout(t); }
    if (hasVoice(code) === false) return;
    const t = setTimeout(() => void speak(card.front, false, code), 250);
    return () => clearTimeout(t);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (good: boolean) => {
    onGrade(card.id, good);
    if (good) setOk((n) => n + 1);
    setShown(false);
    setI((n) => n + 1);
  };

  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={_t("Назад")}>‹</button>
        <div><b>{next ? _t("Шаг 1 · повтор слов") : lang.label}</b><small>{done ? _t("Готово") : _t("{0} из {1}", i + 1, queue.length)}</small></div>
      </div>
      <div className="rev-bar"><i style={{ width: `${pct}%` }} /></div>
      {!done ? (
        <div className="rev">
          <div className="flash-wrap">
            <button type="button" className="flash" onClick={() => setShown(true)} aria-label={_t("Показать перевод")}>
              <span className={lang.rtl ? 'flash-f ar' : 'flash-f'} dir={lang.rtl ? 'rtl' : undefined}>{card.front}</span>
              {pronOf(lang.id, card.front, card.tr ?? found[card.id]).map((x, k) => <span key={x} className={k ? 'flash-tr2' : 'flash-tr'}>{x}</span>)}
              {shown ? <span className="flash-b">{card.back}</span> : <span className="flash-hint">{_t("Вспомни перевод и нажми")}</span>}
            </button>
            <div className="flash-say">
              <SayBtn lang={lang.id} text={card.front} />
              <SayBtn lang={lang.id} text={card.front} slow />
            </div>
          </div>
          {shown ? (
            <div className="row2 light rev-btns">
              <button type="button" onClick={() => answer(false)}>{_t("Не помню")}</button>
              <button type="button" className="pri-btn" onClick={() => answer(true)}>{_t("Помню")}</button>
            </div>
          ) : (
            <button type="button" className="pri-btn big-btn" onClick={() => setShown(true)}>{_t("Показать")}</button>
          )}
        </div>
      ) : (
        <div className="rev">
          <div className="finish light">
            <b>{_tj("Повторено {0}", queue.length)}</b>
            <p>{_tj("Помнишь {0} из {1}. {2}", ok, queue.length, ok === queue.length ? _t("МашаАллах!") : _t("Забытые слова останутся в повторении на сегодня."))}</p>
          </div>
          <div className="row2 light rev-btns">
            {next ? (
              <button type="button" className="pri-btn" onClick={() => next(queue.length)}>{_t("Дальше: новый урок")}</button>
            ) : habitName ? (
              <>
                <button type="button" onClick={() => onFinish('min')}>{_t("Минимум")}</button>
                <button type="button" className="pri-btn" onClick={() => onFinish('done')}>{_t("Отметить привычку")}</button>
              </>
            ) : (
              <button type="button" className="pri-btn" onClick={onBack}>{_t("Готово")}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
