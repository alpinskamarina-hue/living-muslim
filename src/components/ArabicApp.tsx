import { useEffect, useMemo, useState } from 'react';
import type { AppState, Card, LangState, Mark } from '../types';
import { askedTab } from '../askedTab';
import { uid } from '../store';
import { addDays, plural } from '../dates';
import { _t, _tj, isEn } from '../i18n';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { AR1, LETTERS } from '../course/ar1';
import { COURSE_DAYS, EMPTY_LANGS, LEVELS, dayOpen, langStreak } from '../langs';
import { SALAH, SURAS, bare, isKnown, knownCount, knownStems, type QW } from '../course/arQuran';
import { sayAr } from '../course/arAudio';
import { access, eur, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { ArCourse, LetterCard, QuranWord } from './ArCourse';
import { RecList } from './Course';
import { INTERVAL, LESSON_REVIEW, Review, SESSION_MAX, langOf } from './Languages';
import { PaySheet } from './Services';
import { FreeNow } from './FreeNow';
import { ShareBtn } from './SvcShare';
import { arabicSpec } from './SvcSpecs';
import { dirOf } from '../mentor';

// «Арабский» as its own app inside the app (mockup approved by Ильгиз 13.12.2026): like the umrah, it hides the main
// tabs and has four of its own: Сегодня · Путь · Слова · Коран. Everything that existed before (the A1 course with its
// recorded audio, the letters, the Leitner cards, «Говори», the words of the Quran) lives here around one daily lesson.
// New: minutes a day (5 · 10 · 15 · 30 · 45), the path by weeks, the «Коран» tab that lights up the words the learner
// already knows, the mentor's line for today, and the store's 3 free days → plan.

type Tab = 'today' | 'path' | 'words' | 'quran';
type View = 'home' | 'review' | 'lesson' | 'letters' | 'recs';
type C = NonNullable<AppState['courseAr']>;
const EMPTY: C = { learned: [], done: [], day: 0 };
const SVC = 'arabic';
export const MINS = [5, 10, 15, 30, 45];
/** Words to repeat before the lesson, by the minutes a day. */
const REVIEW_BY_MIN: Record<number, number> = { 5: 4, 10: 8, 15: 12, 30: 16, 45: 20 };
/** The A1 path by weeks: 7 lessons each, the last one short. */
const WEEKS: { t: () => string; from: number; to: number }[] = [
  { t: () => _t("Я и мои"), from: 0, to: 6 },
  { t: () => _t("Мой день"), from: 7, to: 13 },
  { t: () => _t("В городе и в дороге"), from: 14, to: 20 },
  { t: () => _t("Умра и жизнь"), from: 21, to: 27 },
  { t: () => _t("Итог"), from: 28, to: 29 },
];
const REMIND: { k: 'fajr' | 'maghrib' | 'isha' | ''; t: () => string }[] = [
  { k: 'fajr', t: () => _t("Фаджра") }, { k: 'maghrib', t: () => _t("Магриба") }, { k: 'isha', t: () => _t("Иши") }, { k: '', t: () => _t("Нет") },
];
const L2 = (x: [string, string]) => (isEn ? x[1] : x[0]);

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  /** Open this surah in the Quran of the app (the «Коран» tab's button). */
  onQuran?: (surah: number) => void;
  /** Open «Наставник». */
  onMentor?: () => void;
  /** On /arabic: no ✕, the bar sits under the content, lessons after the free days ask to sign in. */
  page?: boolean;
  gate?: () => boolean;
}

export function ArabicApp({ state, update, today, habitName, onExit, onFinish, onQuran, onMentor, page, gate }: Props) {
  const ls: LangState = state.langs ?? EMPTY_LANGS;
  const c = state.courseAr;
  const lang = langOf('ar');
  const deck = ls.decks.ar ?? [];
  const due = deck.filter((x) => x.due <= today);
  const mins = ls.mins?.ar ?? 10;
  const needsStart = ls.lvl?.ar === undefined && !c;
  const [tab, setTab] = useState<Tab>(() => askedTab<Tab>('arabic') ?? 'today');
  const [view, setView] = useState<View>('home');
  const [inLesson, setInLesson] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [speak, setSpeak] = useState(false);
  const [pay, setPay] = useState(false);
  const [more, setMore] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const dark = currentTheme() === 'dark';
  const locked = acc === 'locked';

  // Its own app: the main tabs hide while it is open (not on /arabic, where there are none).
  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('arabic'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view]);

  const setLs = (fn: (l: LangState) => LangState) => update((s) => ({ ...s, langs: fn(s.langs ?? EMPTY_LANGS) }));
  const ensure = (l: LangState): LangState => {
    if (l.decks.ar) return { ...l, current: 'ar' };
    return { ...l, current: 'ar', decks: { ...l.decks, ar: lang.starter.map(([f, b]) => ({ id: uid(), front: f, back: b, box: 0, due: today })) } };
  };
  useEffect(() => { if (!ls.decks.ar && !needsStart) setLs(ensure); }, [needsStart]); // eslint-disable-line react-hooks/exhaustive-deps

  const grade = (cardId: string, ok: boolean) =>
    (track('langs', 'card'), setLs((l) => ({
      ...l, decks: { ...l.decks, ar: (l.decks.ar ?? []).map((x) => (x.id !== cardId ? x : { ...x, box: ok ? Math.min(INTERVAL.length - 1, x.box + 1) : 0, due: addDays(today, INTERVAL[ok ? Math.min(INTERVAL.length - 1, x.box + 1) : 0]) })) },
    })));
  const setTr = (cardId: string, tr: string) => setLs((l) => ({ ...l, decks: { ...l.decks, ar: (l.decks.ar ?? []).map((x) => (x.id === cardId ? { ...x, tr } : x)) } }));
  const addCard = (front: string, back: string, src?: Card['src']) => {
    const w = front.trim();
    if (!w || !back.trim()) return;
    setLs((l) => { const d = l.decks.ar ?? []; if (d.some((x) => bare(x.front) === bare(w))) return l; return { ...l, decks: { ...l.decks, ar: [{ id: uid(), front: w, back: back.trim(), box: 0, due: today, src }, ...d] } }; });
  };
  const removeCard = (id: string) => setLs((l) => ({ ...l, decks: { ...l.decks, ar: (l.decks.ar ?? []).filter((x) => x.id !== id) } }));

  // The lesson: due words first (as many as the minutes allow), then the course day as one stream.
  const freeDays = 3;
  const canLesson = (day: number) => {
    if (locked) { setPay(true); return false; }
    if (gate && day - (c?.from ?? 0) >= freeDays && !gate()) return false;
    return true;
  };
  const startLesson = (toSpeak = false) => {
    if (!canLesson(c?.day ?? 0)) return;
    track('langs', 'lesson_start');
    setReviewed(0); setInLesson(true); setSpeak(toSpeak);
    setView(!toSpeak && due.length ? 'review' : 'lesson');
  };
  const openDay = (i: number) => {
    if (!dayOpen(c, i) || !canLesson(i)) return;
    update((s) => ({ ...s, courseAr: { ...(s.courseAr ?? EMPTY), day: i } }));
    setReviewed(0); setInLesson(true); setSpeak(false); setView('lesson');
  };

  const begin = (day: number, remind: '' | 'fajr' | 'maghrib' | 'isha', m: number) => {
    track('langs', `start_ar_${day}`);
    if (payMode() && acc === 'trial-new') { startTrial(SVC); setAcc(access(SVC)); }
    update((s) => {
      const l = ensure(s.langs ?? EMPTY_LANGS);
      const name = _tj("Арабский {0} минут", m);
      const has = s.habits.some((h) => h.status === 'active' && /арабск|arabic/i.test(h.action));
      const habits = remind && !has && !page ? [...s.habits, { id: uid(), action: name, min: _t("1 фраза вслух"), anchor: remind, sphere: 'mind' as const, status: 'active' as const, createdAt: today }] : s.habits;
      return { ...s, habits, langs: { ...l, lvl: { ...(l.lvl ?? {}), ar: day }, mins: { ...(l.mins ?? {}), ar: m } }, courseAr: { learned: [], done: [], day, from: day } };
    });
    setReviewed(0); setInLesson(true); setView('lesson');
  };
  const setMins = (m: number) => setLs((l) => ({ ...l, mins: { ...(l.mins ?? {}), ar: m } }));

  const home = () => { setInLesson(false); setSpeak(false); setView('home'); };
  const cls = `um-app la-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;

  if (view === 'review') {
    const n = inLesson ? Math.min(REVIEW_BY_MIN[mins] ?? LESSON_REVIEW, due.length) : SESSION_MAX;
    return <Review lang={lang} cards={due.slice(0, n)} habitName={inLesson ? undefined : habitName} onGrade={grade} onTr={setTr} onBack={home}
      onFinish={(m) => { onFinish(m); home(); }} next={inLesson ? (k) => { setReviewed(k); setView('lesson'); } : undefined} />;
  }
  if (view === 'lesson') return <ArCourse flow reviewed={reviewed} page={page} gate={gate} startTab={speak ? 'speak' : undefined} state={state} update={update} habitName={habitName} onExit={home} onFinish={(m) => { onFinish(m); home(); }} />;

  const top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );

  if (needsStart) return <div className={cls}><Start page={page} top={top} onStart={begin} /></div>;

  if (view === 'letters') {
    const n = Math.min(LETTERS.length, Math.max(0, ...(c?.done ?? []).filter((i) => i < LETTERS.length).map((i) => i + 1), c && c.day < LETTERS.length ? c.day : LETTERS.length));
    return (
      <div className={cls}>
        {top(_t("Буквы"), _tj("{0} из 28 пройдено", Math.min(28, n * 4)), home)}
        <p className="tiny">{_t("Нажми на букву, послушай название, потом слово-пример. В уроках дней 1–7 буквы идут по 4 в день.")}</p>
        <div className="la-letters">{LETTERS.flat().map((x, k) => <LetterCard key={x[0]} x={x} n={k} slow={false} />)}</div>
      </div>
    );
  }
  if (view === 'recs') {
    const rec = c?.rec ?? {};
    const days = Object.keys(rec).map(Number).sort((a, b) => a - b);
    const fmt = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}`; };
    return (
      <div className={cls}>
        {top(_t("Мои записи"), _t("Шаг «Говори» каждого урока"), home)}
        <div className="la-recs">
          {days.length ? <RecList days={days} rec={rec} fmt={fmt} prefix="speak-ar:" />
            : <p className="q-msg">{_t("Записей пока нет. В конце каждого урока есть шаг «Говори»: запиши себя, а через неделю послушай и услышь разницу.")}</p>}
          <p className="tiny">{_t("Записи хранятся только на этом телефоне.")}</p>
        </div>
      </div>
    );
  }

  const course = c ?? EMPTY;
  const streak = langStreak(ls, 'ar', today);
  const doneToday = !!ls.days?.ar?.includes(today);
  const finished = course.done.length >= AR1.length;
  const learned = deck.filter((x) => x.box >= 3).length;
  const known = knownStems(deck.filter((x) => x.box >= 3).map((x) => x.front));
  const left = trialLeft(SVC);
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'path', l: _t("Путь") }, { k: 'words', l: _t("Слова") }, { k: 'quran', l: _t("Коран") }];

  return (
    <div className={cls}>
      {tab === 'today' && (
        <>
          {top(_t("Арабский"), finished ? _t("A1 пройден · повторяем") : _tj("День {0} из {1} · A1", course.day + 1, COURSE_DAYS), undefined,
            streak ? <span className="la-sk">🔥 {streak} {plural(streak, _t("день"), _t("дня"), _t("дней"))}</span> : undefined)}
          <FreeNow />
          {acc === 'trial' && left !== undefined && left <= 1 && (
            <div className="la-ban">{_tj("Бесплатные дни заканчиваются {0}. Твои слова и дни останутся с тобой.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={() => setPay(true)}>{_t("Тарифы")}</button></div>
          )}
          {acc === 'trial' && left !== undefined && left > 1 && <div className="la-ban soft">{_tj("Бесплатно ещё {0}", `${left} ${plural(left, _t("день"), _t("дня"), _t("дней"))}`)}</div>}
          {locked ? (
            <div className="la-card la-dark la-lock">
              <small>{_t("ПРОБНЫЕ ДНИ ПРОШЛИ")}</small>
              <h3>{_t("Продолжить арабский")}</h3>
              <p>{_tj("Твои {0} и {1} слов сохранены. Уроки ждут на дне {2}.", `${course.done.length} ${plural(course.done.length, _t("день"), _t("дня"), _t("дней"))}`, deck.length, course.day + 1)}</p>
              <button type="button" className="la-gold" onClick={() => setPay(true)}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 0))}</button>
              <span className="la-note">{_t("Без оплаты открыты: вкладка «Коран», повторение слов и записи.")}</span>
            </div>
          ) : (
            <LessonCard course={course} today={today} doneToday={doneToday} finished={finished} due={Math.min(due.length, REVIEW_BY_MIN[mins] ?? LESSON_REVIEW)} mins={mins}
              onStart={() => startLesson()} onReview={() => { setInLesson(false); setView('review'); }} onLetters={() => setView('letters')} />
          )}
          {!finished && (
            <>
              <div className="lab la-lab"><span>{_t("Слово дня из Корана")}</span><em>{AR1[course.day].q.ref}</em></div>
              <div className="la-qd"><QuranWord q={AR1[course.day].q} /></div>
            </>
          )}
          <MentorLine state={state} today={today} onMentor={onMentor} />
          <div className="lab la-lab">{_t("Быстро")}</div>
          <div className="la-q4">
            <button type="button" onClick={() => setView('letters')}><b className="ar-txt" dir="rtl">ا ب</b>{_t("Буквы")}</button>
            <button type="button" onClick={() => startLesson(true)}><b>🎙</b>{_t("Говори")}</button>
            <button type="button" onClick={() => setView('recs')}><b>♪</b>{_tj("Записи {0}", Object.keys(course.rec ?? {}).length || '')}</button>
            <button type="button" onClick={() => setMore(true)}><b>☰</b>{_t("Ещё")}</button>
          </div>
        </>
      )}

      {tab === 'path' && (
        <>
          {top(_t("Путь"), _tj("A1 · {0} из {1} дней · {2} слов", course.done.length, COURSE_DAYS, deck.length))}
          <div className="la-lev"><span className="on">{_t("A1 · Говорю")}</span><span className="lock">{_t("A2 · Понимаю")}</span><button type="button" onClick={() => setTab('quran')}>{_t("Коран")}</button></div>
          <div className="la-path">
            {WEEKS.map((w, wi) => {
              const days = AR1.slice(w.from, w.to + 1);
              const allDone = days.every((_, k) => course.done.includes(w.from + k));
              const cur = course.day >= w.from && course.day <= w.to;
              return (
                <div key={wi} className={`la-wk${allDone ? ' d' : cur ? ' c' : ''}`}>
                  <b>{_tj("Неделя {0} · {1}", wi + 1, w.t())}</b>
                  <small>{days.map((l) => L2(l.t)).join(', ')}{w.from < LETTERS.length ? ` · ${_t("буквы")}` : ''}</small>
                  <div className="la-days">
                    {days.map((_, k) => { const i = w.from + k; const st = course.done.includes(i) ? 'd' : i === course.day ? 'c' : dayOpen(course, i) ? 'o' : ''; return <button key={i} type="button" className={st} disabled={!dayOpen(course, i)} onClick={() => openDay(i)} title={L2(AR1[i].t)}>{i + 1}</button>; })}
                    {wi === WEEKS.length - 1 && <span className="star">★</span>}
                  </div>
                </div>
              );
            })}
            <div className="la-wk lock"><b>{_t("A2 · Понимаю хутбу и новости")}</b><small>{_t("Откроется после 30-го дня · уроки готовятся")}</small></div>
          </div>
          <button type="button" className="la-card la-row" onClick={() => setView('letters')}>
            <span className="ar-txt la-abc" dir="rtl">ا ب ت</span>
            <span className="la-grow"><b>{_tj("Буквы · {0} из 28", Math.min(28, Math.max(course.day, ...course.done.filter((i) => i < 7).map((i) => i + 1), 0) * 4))}</b><small>{_t("Формы, огласовки, примеры со звуком")}</small></span>
            <em>›</em>
          </button>
        </>
      )}

      {tab === 'words' && <Words deck={deck} due={due} learned={learned} today={today} top={top} onReview={() => { setInLesson(false); setView('review'); }} onAdd={addCard} onRemove={removeCard} />}

      {tab === 'quran' && <QuranTab known={known} deck={deck} top={top} onAdd={addCard} onQuran={onQuran} />}

      <nav className="um-nav la-nav" aria-label={_t("Арабский")}>
        {NAV.map((n) => (
          <button key={n.k} type="button" className={tab === n.k ? 'on' : ''} aria-current={tab === n.k ? 'page' : undefined} onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } setTab(n.k); }}>
            <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[n.k]}</svg>{n.k === 'words' && due.length > 0 && <i className="nav-badge">{due.length > 9 ? '9+' : due.length}</i>}</span>
            <small>{n.l}</small>
          </button>
        ))}
      </nav>

      {more && (
        <>
          <div className="dim" onClick={() => setMore(false)} />
          <div className="sheet la-more" role="dialog" aria-label={_t("Ещё")}>
            <div className="grab" />
            <div className="lab">{_t("Сколько минут в день")}</div>
            <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={mins === m} onClick={() => setMins(m)}>{m}</button>)}</div>
            <p className="tiny">{_t("От минут зависит, сколько слов повторяем перед уроком и предлагаем ли второе занятие.")}</p>
            <label className="la-sw"><span>{isEn ? _t("Чтение латиницей") : _t("Чтение русскими буквами")}</span><input type="checkbox" checked={course.tr ?? course.day < 10} onChange={(e) => update((s) => ({ ...s, courseAr: { ...(s.courseAr ?? EMPTY), tr: e.target.checked } }))} /></label>
            {onMentor && <button type="button" className="ghost-btn la-w" onClick={() => { setMore(false); onMentor(); }}>{state.mentor?.on ? _t("Открыть Наставника") : _t("Наставник: пусть ведёт мой арабский")}</button>}
            <ShareBtn ghost label={_t("Позвать учить вместе")} spec={arabicSpec()} />
            {payMode() && !locked && acc !== 'open' && <button type="button" className="link-btn la-w" onClick={() => { setMore(false); setPay(true); }}>{_t("Тарифы и оплата")}</button>}
            <p className="tiny">{_t("Озвучка записана синтезом речи. Тексты курса до выхода проверит преподаватель арабского.")}</p>
          </div>
        </>
      )}
      {pay && <PaySheet id={SVC} title={_t("Арабский")} onClose={() => setPay(false)} onTry={() => { startTrial(SVC); setAcc(access(SVC)); setPay(false); }} onPaid={() => { void storeSync().then(() => setAcc(access(SVC))); setPay(false); }} />}
    </div>
  );
}

/** The dark card of today's lesson: its steps, the streak, one button. */
function LessonCard({ course, today, doneToday, finished, due, mins, onStart, onReview, onLetters }: {
  course: C; today: string; doneToday: boolean; finished: boolean; due: number; mins: number; onStart: () => void; onReview: () => void; onLetters: () => void;
}) {
  void today;
  const L = AR1[Math.min(course.day, AR1.length - 1)];
  const steps = [due ? _tj("Повтор {0}", `${due} ${plural(due, _t("слова"), _t("слов"), _t("слов"))}`) : '', course.day < LETTERS.length ? _t("буквы") : '', _t("урок"), _t("диалог"), _t("говори")].filter(Boolean);
  const second = mins >= 30;
  return (
    <div className="la-card la-dark">
      <small>{doneToday ? _t("СЕГОДНЯ ПРОЙДЕНО ✓") : _tj("ЗАНЯТИЕ НА СЕГОДНЯ · {0} МИН", mins)}</small>
      <h3>{finished ? _t("Курс A1 пройден, машаАллах!") : _tj("Урок {0} · {1}", course.day + 1, L2(L.t))}</h3>
      {!finished && <p className="la-steps">{steps.join(' → ')}</p>}
      <div className="lh-path" aria-hidden="true">{AR1.map((_, i) => <i key={i} data-st={course.done.includes(i) ? 'd' : i === course.day ? 'c' : undefined} />)}</div>
      {doneToday && !finished ? (
        <>
          {second && <p className="la-steps">{_t("Второе занятие на сегодня:")}</p>}
          <div className="la-btns">
            {due > 0 && <button type="button" className="la-gold" onClick={onReview}>{_tj("Повторить слова · {0}", due)}</button>}
            <button type="button" className={due > 0 ? 'la-gold ghost' : 'la-gold'} onClick={onStart}>{_t("Ещё урок")}</button>
            {second && course.day < LETTERS.length + 1 && <button type="button" className="la-gold ghost" onClick={onLetters}>{_t("Буквы")}</button>}
          </div>
        </>
      ) : (
        <button type="button" className="la-gold" onClick={finished ? onReview : onStart}>{finished ? _t("Повторить слова") : course.done.length || course.day > (course.from ?? 0) ? _t("Продолжить") : _t("Начать занятие")}</button>
      )}
    </div>
  );
}

/** What the mentor planned for Arabic today, when the person has the mentor on with this direction. */
function MentorLine({ state, today, onMentor }: { state: AppState; today: string; onMentor?: () => void }) {
  const m = state.mentor;
  if (!m?.on || m.paused || !m.dirs.includes('arabic')) return null;
  const items = (m.days.find((d) => d.d === today)?.items ?? []).filter((x) => x.dir === 'arabic');
  if (!items.length) return null;
  const name = dirOf('arabic')?.name() ?? '';
  return (
    <button type="button" className="la-nud" onClick={onMentor}>
      <span className="la-av" aria-hidden="true" />
      <span><b>{_t("Наставник")}:</b> {items.map((x) => x.t).join(' · ')}{items.every((x) => x.done === 1) ? ' ✓' : ''}<small>{name} · {_t("открыть план")}</small></span>
    </button>
  );
}

/** First look: what you know, minutes a day, a reminder after a prayer. */
function Start({ page, top, onStart }: { page?: boolean; top: (t: string, s: string) => JSX.Element; onStart: (day: number, remind: '' | 'fajr' | 'maghrib' | 'isha', mins: number) => void }) {
  const [pick, setPick] = useState(0);
  const [mins, setMinsL] = useState(10);
  const [rem, setRem] = useState<'' | 'fajr' | 'maghrib' | 'isha'>(page ? '' : 'fajr');
  const opts = LEVELS.ar;
  const paid = payMode() && access(SVC) !== 'open';
  return (
    <>
      {top(_t("Арабский"), _t("Living Muslim · Сервисы"))}
      <div className="la-hero">
        <span className="la-logo ar-txt" dir="rtl">ع</span>
        <h2>{_t("Читать Коран и понимать намаз")}</h2>
        <p>{_t("Фусха с повседневными темами. Со звуком диктора и транскрипцией, по шагам каждый день.")}</p>
      </div>
      <div className="lab la-lab">{_t("Что ты уже знаешь")}</div>
      {opts.map((o, i) => (
        <button key={o.day} type="button" className="la-opt" aria-pressed={pick === i} onClick={() => setPick(i)}><span><b>{o.t()}</b><small>{o.s()}</small></span>{pick === i && <em>✓</em>}</button>
      ))}
      <div className="lab la-lab">{_t("Сколько минут в день")}</div>
      <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={mins === m} onClick={() => setMinsL(m)}>{m}</button>)}</div>
      {!page && (
        <>
          <div className="lab la-lab">{_t("Напоминать после")}</div>
          <div className="la-seg">{REMIND.map((r) => <button key={r.k} type="button" aria-pressed={rem === r.k} onClick={() => setRem(r.k)}>{r.t()}</button>)}</div>
        </>
      )}
      <button type="button" className="la-pri" onClick={() => onStart(opts[pick].day, rem, mins)}>{paid ? _tj("Начать · {0} дня бесплатно", TRIAL_DAYS) : _t("Начать")}</button>
      {paid && <p className="tiny la-c">{_tj("Потом {0} в месяц или «Всё включено». Ничего не спишется само.", eur(META[SVC].price?.m ?? 0))}</p>}
      {!page && <p className="tiny la-c">{_t("Напоминание появится в «Сегодня» как привычка, намаз можно поменять.")}</p>}
    </>
  );
}

// ---- «Слова» ----
const BOXES: { boxes: number[]; t: () => string }[] = [
  { boxes: [0], t: () => _t("сегодня") }, { boxes: [1], t: () => _t("завтра") }, { boxes: [2], t: () => _t("2 дня") }, { boxes: [3, 4], t: () => _t("4–7 дней") }, { boxes: [5, 6], t: () => _t("знаю") },
];
type Filter = 'all' | 'lesson' | 'quran' | 'salah' | 'mine';
function Words({ deck, due, learned, top, onReview, onAdd, onRemove }: {
  deck: Card[]; due: Card[]; learned: number; today: string; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; onReview: () => void; onAdd: (f: string, b: string) => void; onRemove: (id: string) => void;
}) {
  const [f, setF] = useState<Filter>('all');
  const [add, setAdd] = useState(false);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const counts = BOXES.map((b) => deck.filter((x) => b.boxes.includes(x.box)).length);
  const max = Math.max(1, ...counts);
  // The 20 starter words are frequent words of the Quran.
  const starter = useMemo(() => new Set(langOf('ar').starter.map(([f]) => f)), []);
  const kind = (x: Card): Filter => (x.src === 'q' || (!x.src && x.day === undefined && starter.has(x.front)) ? 'quran' : x.src === 's' ? 'salah' : x.day !== undefined ? 'lesson' : 'mine');
  const list = deck.filter((x) => f === 'all' || kind(x) === f);
  const FL: { k: Filter; t: () => string }[] = [{ k: 'all', t: () => _t("Все") }, { k: 'lesson', t: () => _t("Из уроков") }, { k: 'quran', t: () => _t("Из Корана") }, { k: 'salah', t: () => _t("Из намаза") }, { k: 'mine', t: () => _t("Мои") }];
  const tag = (k: Filter) => (k === 'quran' ? _t("Коран") : k === 'salah' ? _t("Намаз") : k === 'lesson' ? _t("Урок") : _t("Моё"));
  return (
    <>
      {top(_t("Слова"), _tj("{0} всего · {1} выучено", deck.length, learned), undefined, <button type="button" className="la-sk btn" onClick={() => setAdd(!add)}>{add ? _t("Готово") : _t("+ слово")}</button>)}
      {add && (
        <div className="la-card la-add">
          <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="كَلِمَة" dir="rtl" lang="ar" />
          <input value={back} onChange={(e) => setBack(e.target.value)} placeholder={_t("перевод")} />
          <button type="button" className="la-pri sm" disabled={!front.trim() || !back.trim()} onClick={() => { onAdd(front, back); setFront(''); setBack(''); }}>{_t("Добавить")}</button>
        </div>
      )}
      <div className="la-card">
        <div className="lab la-lab" style={{ margin: '0 0 22px' }}><span>{_t("Коробки повторения")}</span><em>{due.length ? _tj("на сегодня {0}", due.length) : _t("на сегодня всё")}</em></div>
        <div className="la-boxes">{counts.map((n, i) => <div key={i} className={i === 0 && n ? 'h' : ''} style={{ height: `${Math.max(8, Math.round((n / max) * 64))}px` }}><b>{n}</b></div>)}</div>
        <div className="la-bl">{BOXES.map((b) => <span key={b.t()}>{b.t()}</span>)}</div>
        <button type="button" className="la-pri" disabled={!due.length} onClick={onReview}>{due.length ? _tj("Повторить {0} · {1} мин", Math.min(due.length, SESSION_MAX), Math.max(1, Math.round(Math.min(due.length, SESSION_MAX) / 4))) : _t("На сегодня всё повторено")}</button>
        <p className="tiny la-c">{_t("Слово возвращается через 1, 2, 4, 7, 14 и 30 дней, если ты его помнишь. Забыл — начинается сначала.")}</p>
      </div>
      <div className="la-chips">{FL.map((x) => <button key={x.k} type="button" aria-pressed={f === x.k} onClick={() => setF(x.k)}>{x.t()}</button>)}</div>
      <div className="la-wl">
        {list.map((x) => (
          <div key={x.id} className="la-w">
            <button type="button" className="ar-txt la-wa" dir="rtl" lang="ar" onClick={() => void sayAr(x.front)}>{x.front}</button>
            <span className="la-wm">{x.back}<small>{x.day !== undefined ? _tj("урок {0} · ", x.day + 1) : ''}{x.box >= 5 ? _t("знаю") : x.due <= '' ? '' : x.box === 0 ? _t("повтор сегодня") : _tj("коробка {0}", x.box)}</small></span>
            <span className={`la-tag ${kind(x)}`}>{tag(kind(x))}</span>
            <button type="button" className="la-rm" onClick={() => onRemove(x.id)} aria-label={_t("Убрать")}>×</button>
          </div>
        ))}
        {!list.length && <p className="tiny la-c">{f === 'quran' ? _t("Нажимай на слова во вкладке «Коран», они появятся здесь.") : f === 'salah' ? _t("Слова намаза добавляются из вкладки «Коран» → «Слова намаза».") : _t("Пока пусто.")}</p>}
      </div>
    </>
  );
}

// ---- «Коран» ----
function QuranTab({ known, deck, top, onAdd, onQuran }: { known: Set<string>; deck: Card[]; top: (t: string, s: string) => JSX.Element; onAdd: (f: string, b: string, src: Card['src']) => void; onQuran?: (n: number) => void }) {
  const [sura, setSura] = useState(0);
  const [part, setPart] = useState<string | null>(null);
  const [sel, setSel] = useState<{ w: QW; src: Card['src'] } | null>(null);
  const S = SURAS[sura];
  const all = useMemo(() => SURAS.flatMap((s) => s.ayat.flat()).concat(SALAH.flatMap((p) => p.words)), []);
  const total = knownCount(known, all);
  const inDeck = (w: string) => deck.some((x) => bare(x.front) === bare(w));
  const kc = knownCount(known, S.ayat.flat());
  const salahAll = knownCount(known, SALAH.flatMap((p) => p.words));
  const word = (w: QW, src: Card['src']) => {
    const on = isKnown(known, w[0]);
    const picked = sel?.w === w;
    return <button key={`${w[0]}-${Math.random()}`} type="button" className={`la-aw${on ? ' on' : ''}${picked ? ' pk' : ''}`} dir="rtl" lang="ar" onClick={() => { setSel(picked ? null : { w, src }); void sayAr(w[0]); }}>{w[0]}</button>;
  };
  const selBar = (src: Card['src']) => sel && sel.src === src && (
    <div className="la-selw">
      <span className="ar-txt" dir="rtl" lang="ar">{sel.w[0]}</span>
      <span className="la-grow"><b>{isEn ? sel.w[2] : sel.w[1]}</b><small>{isKnown(known, sel.w[0]) ? _t("Ты это слово уже знаешь") : inDeck(sel.w[0]) ? _t("Уже в «Словах», повторяется") : _t("Добавить в «Слова» на повторение")}</small></span>
      {!inDeck(sel.w[0]) && !isKnown(known, sel.w[0]) && <button type="button" className="la-sk btn" onClick={() => { onAdd(sel.w[0], isEn ? sel.w[2] : sel.w[1], src); setSel(null); }}>{_t("+ в слова")}</button>}
    </div>
  );
  return (
    <>
      {top(_t("Коран"), _tj("Понимаю {0} из {1} слов коротких сур и намаза", total.know, total.total))}
      <div className="la-chips">{SURAS.map((s, i) => <button key={s.n} type="button" aria-pressed={sura === i} onClick={() => { setSura(i); setSel(null); }}>{isEn ? s.en : s.ru}</button>)}</div>
      <div className="la-card">
        <div className="lab la-lab" style={{ margin: '0 0 6px' }}><span>{isEn ? S.en : S.ru} · {S.n}</span><em>{_tj("знаю {0} из {1}", kc.know, kc.total)}</em></div>
        <div className="la-ayat" dir="rtl">
          {S.ayat.map((a, i) => <span key={i} className="la-ay">{a.map((w) => word(w, 'q'))}<i>{i + 1}</i></span>)}
        </div>
        {selBar('q')}
        <p className="tiny la-c">{_t("Золотым подсвечено то, что ты уже знаешь. Нажми на слово: услышишь его и сможешь добавить в повторение.")}</p>
        {onQuran && <button type="button" className="ghost-btn la-w" onClick={() => onQuran(S.n)}>{_t("Открыть суру в Коране →")}</button>}
      </div>
      <div className="lab la-lab"><span>{_t("Слова намаза")}</span><em>{_tj("понимаю {0}%", Math.round((salahAll.know / Math.max(1, salahAll.total)) * 100))}</em></div>
      <div className="la-card la-salah">
        {SALAH.map((p) => {
          const k = knownCount(known, p.words);
          const open = part === p.id;
          return (
            <div key={p.id} className="la-sp">
              <button type="button" className="la-sph" onClick={() => { setPart(open ? null : p.id); setSel(null); }}>
                <span className="la-grow"><b>{isEn ? p.en : p.ru}</b><small>{isEn ? p.when[1] : p.when[0]}</small></span>
                <span className={`la-tag${k.know === k.total ? ' quran' : ''}`}>{k.know}/{k.total}</span>
              </button>
              {open && <><div className="la-ayat" dir="rtl">{p.words.map((w) => word(w, 's'))}</div>{selBar('s')}</>}
            </div>
          );
        })}
      </div>
    </>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
  path: <><path d="M5 20c3-3 2-7 7-8s6-5 6-8" /><circle cx="5" cy="20" r="1.5" /><circle cx="18" cy="4" r="1.5" /></>,
  words: <><rect x="3" y="6" width="13" height="14" rx="2.5" /><path d="M8 3h11a2 2 0 012 2v12" /><path d="M7 11h5M7 15h3" /></>,
  quran: <><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 5.5V19" /></>,
};
