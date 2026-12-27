import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Card, LangState, Mark, TalkState } from '../types';
import { askedTab } from '../askedTab';
import { uid } from '../store';
import { addDays, plural } from '../dates';
import { _t, _tj } from '../i18n';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { A1 } from '../course/a1';
import { TR } from '../course/tr';
import { COURSE_DAYS, EMPTY_LANGS, dayOpen, langStreak } from '../langs';
import { EN_LEVELS, EXAM_SEC, GOALS, SITS, TALKS_DAY, WEEKS, keyWords, match, talksOn, weekOf, type Sit } from '../course/enTalk';
import { sayEn, stopClip } from '../course/enAudio';
import { hush, listen, speak, sttAvailable, type Listening } from '../speech';
import { talkTurn, type TMsg, type TalkAnswer } from '../talk';
import { access, eur, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { Course, RecList } from './Course';
import { INTERVAL, LESSON_REVIEW, Review, SESSION_MAX, langOf } from './Languages';
import { PaySheet } from './Services';
import { FreeNow } from './FreeNow';
import { ShareBtn } from './SvcShare';
import { englishSpec } from './SvcSpecs';
import { dirOf } from '../mentor';
import { MINS } from './ArabicApp';

// «Английский» as its own app inside the app (mockup approved by Ильгиз 13.12.2026): the frame of «Арабский»
// (Сегодня · Путь · Слова), and instead of the Quran tab «Разговор»: 30 everyday situations to talk through with
// an AI partner (Adam or Sara) who understands broken English and corrects gently, «Скажи это по-английски»
// (a Russian phrase → you say it → the phone hears it → the speaker's version), «Повтор за диктором», and the
// weekly situation: 2 minutes without hints, then what went well and 3 phrases to repeat. One promise: in 30 days
// you can talk in 30 situations. The lesson itself is the existing A1 course (phrases → dialog → «Говори»).

type Tab = 'today' | 'path' | 'words' | 'talk';
type View = 'home' | 'review' | 'lesson' | 'talk' | 'say' | 'recs';
type C = NonNullable<AppState['course']>;
const EMPTY: C = { learned: [], done: [], day: 0 };
const EMPTY_T: TalkState = { log: [] };
const SVC = 'english';
const REVIEW_BY_MIN: Record<number, number> = { 5: 4, 10: 8, 15: 12, 30: 16, 45: 20 };
const SAY_BY_MIN: Record<number, number> = { 5: 6, 10: 10, 15: 12, 30: 16, 45: 20 };
const REMIND: { k: 'fajr' | 'maghrib' | 'isha' | ''; t: () => string }[] = [
  { k: 'fajr', t: () => _t("Фаджра") }, { k: 'maghrib', t: () => _t("Магриба") }, { k: 'isha', t: () => _t("Иши") }, { k: '', t: () => _t("Нет") },
];
type Who = 'adam' | 'sara';
const WHO: Record<Who, () => string> = { adam: () => _t("Адам"), sara: () => _t("Сара") };

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  habitName?: string;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  onMentor?: () => void;
  /** On /english: no ✕, the bar sits under the content, lessons after the free days ask to sign in. */
  page?: boolean;
  gate?: () => boolean;
}

export function EnglishApp({ state, update, today, habitName, onExit, onFinish, onMentor, page, gate }: Props) {
  const ls: LangState = state.langs ?? EMPTY_LANGS;
  const c = state.course;
  const t = state.talkEn ?? EMPTY_T;
  const lang = langOf('en');
  const deck = ls.decks.en ?? [];
  const due = deck.filter((x) => x.due <= today);
  const mins = ls.mins?.en ?? 10;
  const needsStart = ls.lvl?.en === undefined && !c;
  const [tab, setTab] = useState<Tab>(() => askedTab<Tab>('english') ?? 'today');
  const [view, setView] = useState<View>('home');
  const [reviewed, setReviewed] = useState(0);
  const [revDone, setRevDone] = useState(false);
  const [sit, setSit] = useState<{ s: Sit; exam?: number } | null>(null);
  const [sayMode, setSayMode] = useState<'say' | 'shadow'>('say');
  const [pay, setPay] = useState(false);
  const [more, setMore] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const dark = currentTheme() === 'dark';
  const locked = acc === 'locked';
  const who: Who = t.who ?? 'adam';

  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('english'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view]);

  const setLs = (fn: (l: LangState) => LangState) => update((s) => ({ ...s, langs: fn(s.langs ?? EMPTY_LANGS) }));
  const setT = (fn: (x: TalkState) => TalkState) => update((s) => ({ ...s, talkEn: fn(s.talkEn ?? EMPTY_T) }));
  const ensure = (l: LangState): LangState => {
    if (l.decks.en) return { ...l, current: 'en' };
    return { ...l, current: 'en', decks: { ...l.decks, en: lang.starter.map(([f, b]) => ({ id: uid(), front: f, back: b, box: 0, due: today })) } };
  };
  useEffect(() => { if (!ls.decks.en && !needsStart) setLs(ensure); }, [needsStart]); // eslint-disable-line react-hooks/exhaustive-deps

  const grade = (cardId: string, ok: boolean) =>
    (track('langs', 'card'), setLs((l) => ({
      ...l, decks: { ...l.decks, en: (l.decks.en ?? []).map((x) => (x.id !== cardId ? x : { ...x, box: ok ? Math.min(INTERVAL.length - 1, x.box + 1) : 0, due: addDays(today, INTERVAL[ok ? Math.min(INTERVAL.length - 1, x.box + 1) : 0]) })) },
    })));
  const setTr = (cardId: string, tr: string) => setLs((l) => ({ ...l, decks: { ...l.decks, en: (l.decks.en ?? []).map((x) => (x.id === cardId ? { ...x, tr } : x)) } }));
  const addCard = (front: string, back: string, src?: Card['src']) => {
    const w = front.trim();
    if (!w || !back.trim()) return;
    setLs((l) => { const d = l.decks.en ?? []; if (d.some((x) => x.front.toLowerCase() === w.toLowerCase())) return l; return { ...l, decks: { ...l.decks, en: [{ id: uid(), front: w, back: back.trim(), box: 0, due: today, src }, ...d] } }; });
  };
  const removeCard = (id: string) => setLs((l) => ({ ...l, decks: { ...l.decks, en: (l.decks.en ?? []).filter((x) => x.id !== id) } }));

  const course = c ?? EMPTY;
  const day = Math.min(course.day, A1.length - 1);
  const freeDays = 3;
  const canLesson = (d: number) => {
    if (locked) { setPay(true); return false; }
    if (gate && d - (course.from ?? 0) >= freeDays && !gate()) return false;
    return true;
  };
  const talksToday = talksOn(t.log, today);
  const canTalk = () => {
    if (locked && talksToday >= 1) { setPay(true); return false; }
    if (gate && !gate()) return false;
    return true;
  };
  const startReview = (inLesson: boolean) => { setReviewed(0); setView('review'); setRevDone(!inLesson); };
  const startLesson = () => { if (!canLesson(day)) return; track('langs', 'lesson_start'); setView('lesson'); };
  const openDay = (i: number) => {
    if (!dayOpen(course, i) || !canLesson(i)) return;
    update((s) => ({ ...s, course: { ...(s.course ?? EMPTY), day: i } }));
    setView('lesson');
  };
  const openTalk = (s: Sit, exam?: number) => { if (!canTalk()) return; track('langs', exam !== undefined ? 'talk_exam' : 'talk'); setSit({ s, exam }); setView('talk'); };
  const openSay = (m: 'say' | 'shadow') => { if (gate && !gate()) return; setSayMode(m); setView('say'); };

  const begin = (d: number, remind: '' | 'fajr' | 'maghrib' | 'isha', m: number, goals: string[]) => {
    track('langs', `start_en_${d}`);
    if (payMode() && acc === 'trial-new') { startTrial(SVC); setAcc(access(SVC)); }
    update((s) => {
      const l = ensure(s.langs ?? EMPTY_LANGS);
      const name = _tj("Английский {0} минут", m);
      const has = s.habits.some((h) => h.status === 'active' && /англ|english/i.test(h.action));
      const habits = remind && !has && !page ? [...s.habits, { id: uid(), action: name, min: _t("1 фраза вслух"), anchor: remind, sphere: 'mind' as const, status: 'active' as const, createdAt: today }] : s.habits;
      return { ...s, habits, langs: { ...l, lvl: { ...(l.lvl ?? {}), en: d }, mins: { ...(l.mins ?? {}), en: m } }, course: { learned: [], done: [], day: d, from: d }, talkEn: { ...(s.talkEn ?? EMPTY_T), goals } };
    });
    setView('lesson');
  };
  const setMins = (m: number) => setLs((l) => ({ ...l, mins: { ...(l.mins ?? {}), en: m } }));

  const home = () => { setView('home'); setSit(null); hush(); stopClip(); };
  const cls = `um-app la-app le-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;

  // The four steps of today, in order; «Продолжить» opens the first one not done.
  const lessonDoneToday = !!ls.days?.en?.includes(today);
  const talkDoneToday = talksToday > 0;
  const sayDoneToday = (t.say?.[today] ?? 0) > 0;
  const nDue = Math.min(due.length, REVIEW_BY_MIN[mins] ?? LESSON_REVIEW);
  const steps: { k: string; t: string; done: boolean; go: () => void }[] = [
    ...(nDue ? [{ k: 'review', t: _tj("Повтор {0}", `${nDue} ${plural(nDue, _t("слова"), _t("слов"), _t("слов"))}`), done: revDone, go: () => startReview(true) }] : []),
    { k: 'lesson', t: _t("Урок"), done: lessonDoneToday, go: startLesson },
    { k: 'talk', t: _t("Разговор"), done: talkDoneToday, go: () => openTalk(SITS[day]) },
    { k: 'say', t: _t("Скажи сам"), done: sayDoneToday, go: () => openSay('say') },
  ];
  const next = steps.find((s) => !s.done);

  if (view === 'review') {
    const n = revDone ? SESSION_MAX : Math.min(REVIEW_BY_MIN[mins] ?? LESSON_REVIEW, due.length);
    return <Review lang={lang} cards={due.slice(0, n)} habitName={revDone ? undefined : habitName} onGrade={grade} onTr={setTr} onBack={home}
      onFinish={(m) => { onFinish(m); home(); }} next={revDone ? undefined : (k) => { setReviewed(k); setRevDone(true); if (canLesson(day)) setView('lesson'); else home(); }} />;
  }
  if (view === 'lesson') return <Course flow reviewed={reviewed} page={page} gate={gate} state={state} update={update} habitName={habitName} onExit={home} onFinish={(m) => { onFinish(m); home(); }} />;

  const top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );

  if (needsStart) return <div className={cls}><Start page={page} top={top} onStart={begin} /></div>;

  if (view === 'talk' && sit) {
    return (
      <div className={cls}>
        <Talk sit={sit.s} exam={sit.exam} who={who} goals={t.goals} top={top} onBack={home}
          onDone={(n, ok, summary) => {
            setT((x) => {
              const log = [...x.log, { d: today, sit: sit.s.i, n, ok, exam: sit.exam }];
              const exam = sit.exam !== undefined && summary ? { ...(x.exam ?? {}), [sit.exam]: { d: today, did: summary.did, tips: summary.tips.map((p) => p.en) } } : x.exam;
              return { ...x, log, exam };
            });
            summary?.tips.forEach((p) => addCard(p.en, p.note, 't'));
          }} />
      </div>
    );
  }
  if (view === 'say') {
    const L = A1[day];
    const n = SAY_BY_MIN[mins] ?? 10;
    const items: [string, string][] = [...L.p, ...due.filter((x) => !L.p.some(([en]) => en === x.front)).map((x) => [x.front, x.back] as [string, string])].slice(0, n);
    return (
      <div className={cls}>
        <Say mode={sayMode} items={items} day={day} top={top} onBack={home} onDone={(ok) => { setT((x) => ({ ...x, say: { ...(x.say ?? {}), [today]: Math.max(x.say?.[today] ?? 0, ok) } })); }} />
      </div>
    );
  }
  if (view === 'recs') {
    const rec = course.rec ?? {};
    const days = Object.keys(rec).map(Number).sort((a, b) => a - b);
    const fmt = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}`; };
    return (
      <div className={cls}>
        {top(_t("Мои записи"), _t("Шаг «Говори» каждого урока"), home)}
        <div className="la-recs">
          {days.length ? <RecList days={days} rec={rec} fmt={fmt} prefix="speak:" />
            : <p className="q-msg">{_t("Записей пока нет. В конце каждого урока есть шаг «Говори»: запиши себя, а через неделю послушай и услышь разницу.")}</p>}
          <p className="tiny">{_t("Записи хранятся только на этом телефоне.")}</p>
        </div>
      </div>
    );
  }

  const streak = langStreak(ls, 'en', today);
  const finished = course.done.length >= A1.length;
  const learned = deck.filter((x) => x.box >= 3).length;
  const left = trialLeft(SVC);
  const weekDone = (w: number) => A1.slice(WEEKS[w].from, WEEKS[w].to + 1).every((_, k) => course.done.includes(WEEKS[w].from + k));
  // The «Разговор» tab shows the first finished week whose situation is still ahead, else the current week.
  const pending = WEEKS.findIndex((_, w) => weekDone(w) && !t.exam?.[w]);
  const wk = pending >= 0 ? pending : weekOf(day);
  const W = WEEKS[wk];
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'path', l: _t("Путь") }, { k: 'words', l: _t("Слова") }, { k: 'talk', l: _t("Разговор") }];
  const phrase = A1[day].p[0];

  return (
    <div className={cls}>
      {tab === 'today' && (
        <>
          {top(_t("Английский"), finished ? _t("A1 пройден · говорим дальше") : _tj("День {0} из {1} · A1", day + 1, COURSE_DAYS), undefined,
            streak ? <span className="la-sk">🔥 {streak} {plural(streak, _t("день"), _t("дня"), _t("дней"))}</span> : undefined)}
          <FreeNow />
          {acc === 'trial' && left !== undefined && left <= 1 && (
            <div className="la-ban">{_tj("Бесплатные дни заканчиваются {0}. Твои слова и разговоры останутся с тобой.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={() => setPay(true)}>{_t("Тарифы")}</button></div>
          )}
          {acc === 'trial' && left !== undefined && left > 1 && <div className="la-ban soft">{_tj("Бесплатно ещё {0}", `${left} ${plural(left, _t("день"), _t("дня"), _t("дней"))}`)}</div>}
          {locked ? (
            <div className="la-card la-dark la-lock">
              <small>{_t("ПРОБНЫЕ ДНИ ПРОШЛИ")}</small>
              <h3>{_t("Продолжить английский")}</h3>
              <p>{_tj("Твои {0}, {1} слов и {2} разговоров сохранены. Уроки ждут на дне {3}.", `${course.done.length} ${plural(course.done.length, _t("день"), _t("дня"), _t("дней"))}`, deck.length, t.log.length, day + 1)}</p>
              <button type="button" className="la-gold" onClick={() => setPay(true)}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 0))}</button>
              <span className="la-note">{_t("Без оплаты открыты: повторение слов, записи и 1 разговор в день.")}</span>
            </div>
          ) : (
            <div className="la-card la-dark">
              <small>{!next ? _t("СЕГОДНЯ ПРОЙДЕНО ✓") : _tj("ЗАНЯТИЕ НА СЕГОДНЯ · {0} МИН", mins)}</small>
              <h3>{finished ? _t("Курс A1 пройден, машаАллах!") : _tj("Урок {0} · {1}", day + 1, A1[day].t)}</h3>
              <div className="le-steps" aria-hidden="true">{steps.map((s) => <i key={s.k} data-st={s.done ? 'd' : s === next ? 'c' : undefined} />)}</div>
              <p className="la-steps">{steps.map((s) => `${s.t}${s.done ? ' ✓' : ''}`).join(' → ')}</p>
              <div className="lh-path" aria-hidden="true">{A1.map((_, i) => <i key={i} data-st={course.done.includes(i) ? 'd' : i === day ? 'c' : undefined} />)}</div>
              {next ? (
                <button type="button" className="la-gold" onClick={next.go}>{next.k === 'lesson' && !course.done.length && day === (course.from ?? 0) ? _t("Начать занятие") : _tj("Продолжить · {0}", next.t)}</button>
              ) : (
                <div className="la-btns">
                  <button type="button" className="la-gold" onClick={() => openTalk(SITS[day])}>{_t("Ещё разговор")}</button>
                  {mins >= 30 && !finished && <button type="button" className="la-gold ghost" onClick={startLesson}>{_t("Второе занятие")}</button>}
                  {!finished && mins < 30 && <button type="button" className="la-gold ghost" onClick={startLesson}>{_t("Ещё урок")}</button>}
                </div>
              )}
            </div>
          )}
          <div className="lab la-lab"><span>{_t("Фраза дня")}</span><em>{_t("скажи её кому-нибудь сегодня")}</em></div>
          <div className="la-card le-pd">
            <b>{phrase[0]}</b>
            <small>{TR[phrase[0]] ? `${TR[phrase[0]]} · ` : ''}{phrase[1]}</small>
            <div className="le-snd">
              <button type="button" className="g" onClick={() => void sayEn(phrase[0])} aria-label={_t("Послушать")}>🔊</button>
              <button type="button" onClick={() => void sayEn(phrase[0], true)} aria-label={_t("Медленно")}>🐢</button>
              <button type="button" className="w" onClick={() => openSay('say')}>🎙 {_t("Сказать самому")}</button>
            </div>
          </div>
          <MentorLine state={state} today={today} onMentor={onMentor} />
          <div className="lab la-lab">{_t("Быстро")}</div>
          <div className="la-q4">
            <button type="button" onClick={() => setTab('talk')}><b>💬</b>{_t("Разговор")}</button>
            <button type="button" onClick={() => openSay('say')}><b>🎙</b>{_t("Скажи сам")}</button>
            <button type="button" onClick={() => setView('recs')}><b>♪</b>{_tj("Записи {0}", Object.keys(course.rec ?? {}).length || '')}</button>
            <button type="button" onClick={() => setMore(true)}><b>☰</b>{_t("Ещё")}</button>
          </div>
        </>
      )}

      {tab === 'path' && (
        <>
          {top(_t("Путь"), _tj("A1 · {0} из {1} дней · {2}", course.done.length, COURSE_DAYS, `${t.log.length} ${plural(t.log.length, _t("разговор"), _t("разговора"), _t("разговоров"))}`))}
          <div className="la-lev"><span className="on">{_t("A1 · Начинаю говорить")}</span><span className="lock">{_t("A2 · Говорю свободнее")}</span></div>
          <div className="la-path">
            {WEEKS.map((w, wi) => {
              const days = A1.slice(w.from, w.to + 1);
              const allDone = weekDone(wi);
              const cur = day >= w.from && day <= w.to;
              const ex = t.exam?.[wi];
              return (
                <div key={wi} className={`la-wk${allDone && ex ? ' d' : cur || (allDone && !ex) ? ' c' : ''}`}>
                  <b>{_tj("Неделя {0} · {1}", wi + 1, w.t())}</b>
                  <small>{days.map((l) => l.t).join(', ')} · ★ «{w.star()}»</small>
                  <div className="la-days">
                    {days.map((_, k) => { const i = w.from + k; const st = course.done.includes(i) ? 'd' : i === day ? 'c' : dayOpen(course, i) ? 'o' : ''; return <button key={i} type="button" className={st} disabled={!dayOpen(course, i)} onClick={() => openDay(i)} title={A1[i].t}>{i + 1}</button>; })}
                    <button type="button" className={`star${ex ? ' d' : allDone ? ' o' : ''}`} disabled={!allDone} onClick={() => openTalk(SITS[w.exam], wi)} title={w.star()}>★</button>
                  </div>
                </div>
              );
            })}
            <div className="la-wk lock"><b>{_t("A2 · Говорю свободнее")}</b><small>{_t("Откроется после 30-го дня · истории, мнение, работа")}</small></div>
          </div>
          <button type="button" className="la-card la-row" onClick={() => setTab('talk')}>
            <span className="le-ic">💬</span>
            <span className="la-grow"><b>{_t("Свободный разговор")}</b><small>{_tj("Любая ситуация, любой день · {0} разговоров в день", TALKS_DAY)}</small></span>
            <em>›</em>
          </button>
        </>
      )}

      {tab === 'words' && <Words deck={deck} due={due} learned={learned} top={top} onReview={() => startReview(false)} onAdd={addCard} onRemove={removeCard} />}

      {tab === 'talk' && (
        <>
          {top(_t("Разговор"), (() => { const wkLog = t.log.filter((x) => x.d > addDays(today, -7)); return _tj("{0} на этой неделе", `${wkLog.length} ${plural(wkLog.length, _t("разговор"), _t("разговора"), _t("разговоров"))}`); })(), undefined,
            <button type="button" className="la-sk btn" onClick={() => setT((x) => ({ ...x, who: who === 'adam' ? 'sara' : 'adam' }))} aria-label={_t("Собеседник")}>{WHO[who]()} ▾</button>)}
          {(() => {
            const allDone = weekDone(wk);
            const ex = t.exam?.[wk];
            const doneN = A1.slice(W.from, W.to + 1).filter((_, k) => course.done.includes(W.from + k)).length;
            return (
              <div className="la-card la-dark">
                <small>{ex ? _t("СИТУАЦИЯ НЕДЕЛИ ПРОЙДЕНА ✓") : allDone ? _t("СИТУАЦИЯ НЕДЕЛИ · ОТКРЫТА") : _tj("СИТУАЦИЯ НЕДЕЛИ · ОТКРОЕТСЯ В ДЕНЬ {0}", W.to + 1)}</small>
                <h3>{W.star()}</h3>
                <p className="la-steps">{ex ? ex.did : _t("2 минуты без подсказок. Потом что получилось и 3 фразы на повтор.")}</p>
                <div className="lh-path" aria-hidden="true">{A1.slice(W.from, W.to + 1).map((_, k) => <i key={k} data-st={course.done.includes(W.from + k) ? 'd' : W.from + k === day ? 'c' : undefined} />)}</div>
                {allDone ? <button type="button" className="la-gold" onClick={() => openTalk(SITS[W.exam], wk)}>{ex ? _t("Пройти ещё раз") : _t("Начать · 2 минуты")}</button>
                  : <p className="la-steps">{_tj("{0} из 6 уроков недели · осталось {1}", doneN, 6 - doneN)}</p>}
              </div>
            );
          })()}
          <div className="lab la-lab"><span>{_t("Поговорить сейчас")}</span><em>{_t("с подсказками")}</em></div>
          <div className="la-wl">
            {SITS.filter((s) => s.i <= Math.max(day, ...course.done) + 1 && s.i < A1.length).map((s) => {
              const open = dayOpen(course, s.i) || course.done.includes(s.i);
              const mine = t.log.filter((x) => x.sit === s.i && x.exam === undefined);
              const okAll = mine.reduce((a, x) => a + (x.ok ?? 0), 0), nAll = mine.reduce((a, x) => a + x.n, 0);
              return (
                <button key={s.i} type="button" className={`la-w le-sit${open ? '' : ' lock'}`} disabled={!open} onClick={() => openTalk(s)}>
                  <span className="le-ic">{s.ic}</span>
                  <span className="la-wm"><b>{s.t}</b><small>{!open ? _tj("откроется в день {0}", s.i + 1) : mine.length ? _tj("урок {0} · говорил {1}{2}", s.i + 1, `${mine.length} ${plural(mine.length, _t("раз"), _t("раза"), _t("раз"))}`, nAll ? ` · ${Math.round((okAll / nAll) * 100)}% ${_t("понятно")}` : '') : s.i === day ? _tj("урок {0} · сегодня", s.i + 1) : _tj("урок {0} · ещё не говорил", s.i + 1)}</small></span>
                  <span className={`la-tag${s.i === day && !mine.length ? ' salah' : ' quran'}`}>{!open ? '🔒' : s.i === day && !mine.length ? _t("новое") : '▶'}</span>
                </button>
              );
            })}
          </div>
          <div className="lab la-lab">{_t("Тренировки")}</div>
          <div className="la-q4 le-q2">
            <button type="button" onClick={() => openSay('say')}><b>🎙</b>{_t("Скажи это по-английски")}<small>{_tj("{0} фраз на сегодня", SAY_BY_MIN[mins] ?? 10)}</small></button>
            <button type="button" onClick={() => openSay('shadow')}><b>🔁</b>{_t("Повтор за диктором")}<small>{_tj("урок {0}", day + 1)}</small></button>
          </div>
          <p className="tiny la-c">{_tj("Сегодня {0} из {1} разговоров. Собеседник говорит голосом телефона.", talksToday, TALKS_DAY)}</p>
        </>
      )}

      <nav className="um-nav la-nav" aria-label={_t("Английский")}>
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
            <p className="tiny">{_t("От минут зависит, сколько слов повторяем и сколько фраз в «Скажи это по-английски».")}</p>
            <div className="lab">{_t("Собеседник")}</div>
            <div className="la-seg">{(['adam', 'sara'] as Who[]).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => setT((x) => ({ ...x, who: w }))}>{WHO[w]()}</button>)}</div>
            {onMentor && <button type="button" className="ghost-btn la-w" onClick={() => { setMore(false); onMentor(); }}>{state.mentor?.on ? _t("Открыть Наставника") : _t("Наставник: пусть ведёт мой английский")}</button>}
            <ShareBtn ghost label={_t("Позвать учить вместе")} spec={englishSpec()} />
            {payMode() && !locked && acc !== 'open' && <button type="button" className="link-btn la-w" onClick={() => { setMore(false); setPay(true); }}>{_t("Тарифы и оплата")}</button>}
            <p className="tiny">{_t("Фразы уроков озвучены диктором, собеседник и новые фразы — голосом телефона. Распознавание речи работает в Chrome и Safari.")}</p>
          </div>
        </>
      )}
      {pay && <PaySheet id={SVC} title={_t("Английский")} onClose={() => setPay(false)} onTry={() => { startTrial(SVC); setAcc(access(SVC)); setPay(false); }} onPaid={() => { void storeSync().then(() => setAcc(access(SVC))); setPay(false); }} />}
    </div>
  );
}

/** What the mentor planned for English today. */
function MentorLine({ state, today, onMentor }: { state: AppState; today: string; onMentor?: () => void }) {
  const m = state.mentor;
  if (!m?.on || m.paused || !m.dirs.includes('english')) return null;
  const items = (m.days.find((d) => d.d === today)?.items ?? []).filter((x) => x.dir === 'english');
  if (!items.length) return null;
  const name = dirOf('english')?.name() ?? '';
  return (
    <button type="button" className="la-nud" onClick={onMentor}>
      <span className="la-av" aria-hidden="true" />
      <span><b>{_t("Наставник")}:</b> {items.map((x) => x.t).join(' · ')}{items.every((x) => x.done === 1) ? ' ✓' : ''}<small>{name} · {_t("открыть план")}</small></span>
    </button>
  );
}

/** First look: what you can do, what for, minutes a day, a reminder after a prayer. */
function Start({ page, top, onStart }: { page?: boolean; top: (t: string, s: string) => JSX.Element; onStart: (day: number, remind: '' | 'fajr' | 'maghrib' | 'isha', mins: number, goals: string[]) => void }) {
  const [pick, setPick] = useState(0);
  const [goals, setGoals] = useState<string[]>(['work']);
  const [mins, setMinsL] = useState(10);
  const [rem, setRem] = useState<'' | 'fajr' | 'maghrib' | 'isha'>(page ? '' : 'maghrib');
  const paid = payMode() && access(SVC) !== 'open';
  return (
    <>
      {top(_t("Английский"), _t("Living Muslim · Сервисы"))}
      <div className="la-hero">
        <span className="la-logo le-logo">Aa</span>
        <h2>{_t("Заговорить за 30 дней")}</h2>
        <p>{_t("30 ситуаций из жизни: кафе, дорога, работа, врач, мечеть. Говоришь вслух с первого дня, собеседник с ИИ подскажет и поправит.")}</p>
      </div>
      <div className="lab la-lab">{_t("Что ты уже умеешь")}</div>
      {EN_LEVELS.map((o, i) => (
        <button key={o.day} type="button" className="la-opt" aria-pressed={pick === i} onClick={() => setPick(i)}><span><b>{o.t()}</b><small>{o.s()}</small></span>{pick === i && <em>✓</em>}</button>
      ))}
      <div className="lab la-lab">{_t("Для чего тебе английский")}</div>
      <div className="la-chips">{GOALS.map((g) => <button key={g.id} type="button" aria-pressed={goals.includes(g.id)} onClick={() => setGoals(goals.includes(g.id) ? goals.filter((x) => x !== g.id) : [...goals, g.id])}>{g.t()}</button>)}</div>
      <div className="lab la-lab">{_t("Сколько минут в день")}</div>
      <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={mins === m} onClick={() => setMinsL(m)}>{m}</button>)}</div>
      {!page && (
        <>
          <div className="lab la-lab">{_t("Напоминать после")}</div>
          <div className="la-seg">{REMIND.map((r) => <button key={r.k} type="button" aria-pressed={rem === r.k} onClick={() => setRem(r.k)}>{r.t()}</button>)}</div>
        </>
      )}
      <button type="button" className="la-pri" onClick={() => onStart(EN_LEVELS[pick].day, rem, mins, goals)}>{paid ? _tj("Начать · {0} дня бесплатно", TRIAL_DAYS) : _t("Начать")}</button>
      {paid && <p className="tiny la-c">{_tj("Потом {0} в месяц или «Всё включено». Ничего не спишется само.", eur(META[SVC].price?.m ?? 0))}</p>}
      {!page && <p className="tiny la-c">{_t("Напоминание появится в «Сегодня» как привычка, намаз можно поменять.")}</p>}
    </>
  );
}

// ---- «Разговор» with the AI partner ----
function Talk({ sit, exam, who, goals, top, onBack, onDone }: {
  sit: Sit; exam?: number; who: Who; goals?: string[]; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; onBack: () => void;
  onDone: (n: number, ok: number, summary?: TalkAnswer['summary']) => void;
}) {
  const isExam = exam !== undefined;
  const [msgs, setMsgs] = useState<TMsg[]>([]);
  const [hints, setHints] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [end, setEnd] = useState<TalkAnswer['summary'] | null | false>(false);
  const [text, setText] = useState('');
  const [mic, setMic] = useState(false);
  const [typing, setTyping] = useState(!sttAvailable());
  const [left, setLeft] = useState(EXAM_SEC);
  const [started, setStarted] = useState<number | null>(null);
  const lis = useRef<Listening | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const stt = sttAvailable();

  const ask = async (all: TMsg[], closing = false) => {
    setBusy(true); setErr(null);
    const r = await talkTurn(sit, who, closing ? [...all, { role: 'user', text: '(The time is up: say goodbye in one line and finish.)' }] : all, isExam, goals);
    setBusy(false);
    if ('error' in r) { setErr(r.error); return; }
    const m: TMsg = { role: 'assistant', text: r.text, ru: r.ru, fix: r.fix };
    const nextAll = [...all, m];
    setMsgs(nextAll);
    setHints(r.hints ?? []);
    void speak(r.text, false, 'en-US', who === 'sara');
    if (r.end || closing) {
      const mine = nextAll.filter((x) => x.role === 'user');
      const okN = isExam && r.summary ? r.summary.ok : mine.length - nextAll.filter((x) => x.fix).length;
      setEnd(isExam ? (r.summary ?? { did: '', ok: Math.max(0, okN), total: mine.length, tips: [] }) : null);
      if (!done.current) { done.current = true; onDone(mine.length, Math.max(0, Math.min(mine.length, okN)), isExam ? r.summary : undefined); }
    }
  };
  useEffect(() => { void ask([]); return () => { lis.current?.abort(); hush(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);
  // The weekly situation: 2 minutes from the first answer.
  useEffect(() => {
    if (!isExam || started === null || end !== false) return;
    if (left <= 0) { lis.current?.stop(); void ask(msgs, true); return; }
    const h = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(h);
  }, [left, started, isExam, end]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (s: string, heard = false) => {
    const v = s.trim();
    if (!v || busy || end !== false) return;
    hush();
    if (started === null) setStarted(Date.now());
    const all = [...msgs, { role: 'user' as const, text: v, heard }];
    setMsgs(all); setText(''); setHints([]);
    void ask(all);
  };
  const toggleMic = () => {
    if (mic) { lis.current?.stop(); return; }
    hush();
    setText('');
    const l = listen('en-US', (tx) => setText(tx), (tx, e) => { setMic(false); lis.current = null; if (e) { setTyping(true); setErr('mic'); return; } if (tx) send(tx, true); });
    if (!l) { setTyping(true); return; }
    lis.current = l; setMic(true);
  };
  const title = isExam ? _t("Ситуация недели") : sit.t;
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const mine = msgs.filter((x) => x.role === 'user').length;

  if (end !== false) {
    const s = end;
    return (
      <>
        {top(isExam ? _t("Ситуация недели") : _t("Разговор"), `${sit.t} · ${_t("итог")}`, onBack)}
        <div className="la-card la-dark le-res">
          <small>{_t("РАЗГОВОР ЗАСЧИТАН")}</small>
          <h3>{s?.did || _tj("Ты поговорил: {0}", sit.t.toLowerCase())}</h3>
          <p className="la-steps">{_tj("{0} реплик", mine)}{s ? ` · ${_tj("{0} понятны сразу", s.ok)}` : msgs.some((x) => x.fix) ? ` · ${_tj("{0} с поправкой", msgs.filter((x) => x.fix).length)}` : ''}</p>
        </div>
        {s && s.tips.length > 0 && (
          <>
            <div className="lab la-lab">{_t("Повтори на этой неделе")}</div>
            <div className="la-wl">{s.tips.map((p) => <div key={p.en} className="la-w"><span className="la-wm"><b>{p.en}</b><small>{p.note}</small></span><span className="la-tag salah">{_t("в Слова")}</span></div>)}</div>
          </>
        )}
        {!s && msgs.filter((x) => x.fix).length > 0 && (
          <>
            <div className="lab la-lab">{_t("Поправки собеседника")}</div>
            <div className="la-wl">{msgs.filter((x) => x.fix).map((x, i) => <div key={i} className="la-w"><span className="la-wm"><b>{x.fix!.right}</b><small>{x.fix!.wrong ? `${_t("вместо")} «${x.fix!.wrong}»` : ''}{x.fix!.why ? ` · ${x.fix!.why}` : ''}</small></span></div>)}</div>
          </>
        )}
        <div className="le-two">
          <button type="button" className="ghost-btn" onClick={() => { setMsgs([]); setEnd(false); setLeft(EXAM_SEC); setStarted(null); done.current = false; void ask([]); }}>{_t("Ещё раз")}</button>
          <button type="button" className="la-pri" onClick={onBack}>{_t("Готово")}</button>
        </div>
      </>
    );
  }

  return (
    <div className="le-talk">
      {top(title, `${WHO[who]()} · ${isExam ? sit.t : sit.role.split(' ').slice(0, 5).join(' ')}`, onBack,
        isExam ? <span className={`la-sk${left <= 15 ? ' le-hot' : ''}`}>{started === null ? '2:00' : mm}</span> : undefined)}
      {isExam && started === null && <div className="la-ban soft">{_t("Без подсказок. 2 минуты пойдут с твоей первой реплики. Говори, как сможешь.")}</div>}
      <div className="le-chat" ref={box}>
        {msgs.map((m, i) => (
          <div key={i} className={`le-msg${m.role === 'user' ? ' me' : ''}`}>
            <button type="button" className="le-bub" onClick={() => (m.role === 'assistant' ? void speak(m.text, false, 'en-US', who === 'sara') : undefined)}>
              <b>{m.text}</b>
              {m.role === 'assistant' && m.ru && <small>{m.ru} · 🔊</small>}
              {m.role === 'user' && <small>{m.heard ? _t("🎙 распознано") : _t("✎ написано")}</small>}
            </button>
            {m.fix && <div className="le-fix">✎ {m.fix.wrong ? <><s>{m.fix.wrong}</s> → </> : null}<b>{m.fix.right}</b>{m.fix.why ? <span> · {m.fix.why}</span> : null}</div>}
          </div>
        ))}
        {busy && <div className="le-msg"><span className="le-bub le-dots"><i /><i /><i /></span></div>}
        {err && <p className="tiny le-err">{err === 'signin' ? _t("Войди в приложение, чтобы говорить с собеседником.") : err === 'limit' ? _t("На сегодня разговоры закончились. Завтра снова.") : err === 'mic' ? _t("Микрофон не отвечает. Напиши текстом или нажми микрофон на клавиатуре.") : _t("Собеседник не ответил. Попробуй ещё раз.")} {err !== 'signin' && err !== 'limit' && err !== 'mic' && <button type="button" className="link-btn" onClick={() => void ask(msgs)}>{_t("Повторить")}</button>}</p>}
      </div>
      {!isExam && hints.length > 0 && !busy && (
        <>
          <div className="lab la-lab"><span>{_t("Что можно сказать")}</span><em>{_t("скажи вслух или нажми")}</em></div>
          <div className="la-chips le-hints">{hints.map((h) => <button key={h} type="button" onClick={() => send(h)}>{h}</button>)}</div>
        </>
      )}
      {typing || !stt ? (
        <form className="le-in" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={_t("Напиши по-английски…")} lang="en" autoCapitalize="sentences" />
          <button type="submit" className="la-pri sm" disabled={!text.trim() || busy}>{_t("Сказать")}</button>
          {stt && <button type="button" className="link-btn" onClick={() => setTyping(false)}>🎙</button>}
        </form>
      ) : (
        <div className="le-micw">
          {mic && <p className="le-heard">{text || _t("Слушаю…")}</p>}
          <button type="button" className={`le-mic${mic ? ' on' : ''}`} onClick={toggleMic} disabled={busy} aria-label={mic ? _t("Готово, отправить") : _t("Говорить")}>🎙</button>
          <p className="tiny la-c">{mic ? _t("говори · нажми ещё раз, когда закончишь") : <>{_t("нажми и говори")} · <button type="button" className="link-btn" onClick={() => setTyping(true)}>{_t("или напиши текстом")}</button></>}</p>
        </div>
      )}
      {mine > 0 && !busy && !isExam && <button type="button" className="link-btn la-w" onClick={() => void ask(msgs, true)}>{_t("Закончить разговор")}</button>}
    </div>
  );
}

// ---- «Скажи это по-английски» / «Повтор за диктором» ----
function Say({ mode, items, day, top, onBack, onDone }: {
  mode: 'say' | 'shadow'; items: [string, string][]; day: number; top: (t: string, s: string, b?: () => void) => JSX.Element; onBack: () => void; onDone: (ok: number) => void;
}) {
  const [i, setI] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const [mic, setMic] = useState(false);
  const [typing, setTyping] = useState(!sttAvailable());
  const [okN, setOkN] = useState(0);
  const [finished, setFinished] = useState(false);
  const lis = useRef<Listening | null>(null);
  const stt = sttAvailable();
  useEffect(() => () => { lis.current?.abort(); hush(); stopClip(); }, []);
  const cur = items[i];
  useEffect(() => { if (mode === 'shadow' && cur && !finished) void sayEn(cur[0]); }, [i, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur || finished) {
    return (
      <>
        {top(mode === 'say' ? _t("Скажи это по-английски") : _t("Повтор за диктором"), _tj("урок {0}", day + 1), onBack)}
        <div className="la-card la-dark le-res">
          <small>{_t("ГОТОВО ✓")}</small>
          <h3>{_tj("{0} из {1} фраз понятно", okN, items.length)}</h3>
          <p className="la-steps">{okN === items.length ? _t("Отлично, тебя поймут.") : _t("Непонятые фразы вернутся завтра в повторении.")}</p>
        </div>
        <div className="le-two">
          <button type="button" className="ghost-btn" onClick={() => { setI(0); setOkN(0); setHeard(null); setFinished(false); }}>{_t("Ещё раз")}</button>
          <button type="button" className="la-pri" onClick={onBack}>{_t("Готово")}</button>
        </div>
      </>
    );
  }
  const [en, ru] = cur;
  const res = heard !== null ? match(heard, en) : null;
  const good = res ? res.score >= 0.75 : false;
  const nextOne = (ok: boolean) => {
    const n = okN + (ok ? 1 : 0);
    setOkN(n); setHeard(null); setLive('');
    if (i + 1 >= items.length) { onDone(n); setFinished(true); } else setI(i + 1);
  };
  const toggleMic = () => {
    if (mic) { lis.current?.stop(); return; }
    hush(); stopClip(); setLive(''); setHeard(null);
    const l = listen('en-US', (tx) => setLive(tx), (tx, e) => { setMic(false); lis.current = null; if (e) { setTyping(true); return; } setHeard(tx); });
    if (!l) { setTyping(true); return; }
    lis.current = l; setMic(true);
  };
  const miss = new Set(res?.missing ?? []);
  return (
    <>
      {top(mode === 'say' ? _t("Скажи это по-английски") : _t("Повтор за диктором"), _tj("Фраза {0} из {1} · урок {2}", i + 1, items.length, day + 1), onBack)}
      <div className="le-steps big" aria-hidden="true">{items.map((_, k) => <i key={k} data-st={k < i ? 'd' : k === i ? 'c' : undefined} />)}</div>
      <div className="la-card le-say">
        {mode === 'say' ? (
          <>
            <small>{_t("Скажи по-английски")}</small>
            <b>{ru}</b>
            <span className="tiny">{_t("подсказка:")} {keyWords(en).join(' · ')}</span>
          </>
        ) : (
          <>
            <small>{_t("Послушай и повтори")}</small>
            <b>{en}</b>
            <span className="tiny">{TR[en] ? `${TR[en]} · ` : ''}{ru}</span>
            <div className="le-snd c"><button type="button" className="g" onClick={() => void sayEn(en)}>🔊</button><button type="button" onClick={() => void sayEn(en, true)}>🐢</button></div>
          </>
        )}
      </div>
      {res ? (
        <div className={`la-card le-said${good ? ' ok' : ''}`}>
          <div className="lab la-lab" style={{ margin: '0 0 4px' }}><span>{_t("Ты сказал")}</span><em>{good ? _t("понятно ✓") : _t("не совсем")}</em></div>
          <p className="le-heardt">{res.said.length ? res.said.map((w, k) => <span key={k}>{w} </span>) : <em>{_t("ничего не расслышал")}</em>}</p>
          <p className="tiny">{_t("Диктор:")} <b>{words(en).map((w, k) => <mark key={k} className={miss.has(w) ? 'bad' : ''}>{w} </mark>)}</b></p>
          <div className="le-snd"><button type="button" className="g" onClick={() => void sayEn(en)}>🔊</button><button type="button" onClick={() => void sayEn(en, true)}>🐢</button><button type="button" className="w" onClick={toggleMic}>🎙 {_t("ещё раз")}</button></div>
          <div className="le-two">
            {!good && <button type="button" className="ghost-btn" onClick={() => nextOne(false)}>{_t("Пропустить")}</button>}
            <button type="button" className="la-pri" onClick={() => nextOne(good)}>{_t("Дальше")}</button>
          </div>
        </div>
      ) : typing || !stt ? (
        <form className="le-in" onSubmit={(e) => { e.preventDefault(); if (live.trim()) setHeard(live); }}>
          <input value={live} onChange={(e) => setLive(e.target.value)} placeholder={_t("Напиши, как сказал бы…")} lang="en" />
          <button type="submit" className="la-pri sm" disabled={!live.trim()}>{_t("Проверить")}</button>
          {stt && <button type="button" className="link-btn" onClick={() => setTyping(false)}>🎙</button>}
        </form>
      ) : (
        <div className="le-micw">
          {mic && <p className="le-heard">{live || _t("Слушаю…")}</p>}
          <button type="button" className={`le-mic${mic ? ' on' : ''}`} onClick={toggleMic} aria-label={_t("Говорить")}>🎙</button>
          <p className="tiny la-c">{mic ? _t("говори · нажми ещё раз, когда закончишь") : <>{_t("нажми и скажи вслух")} · <button type="button" className="link-btn" onClick={() => setTyping(true)}>{_t("или напиши")}</button></>}</p>
          <button type="button" className="link-btn" onClick={() => nextOne(false)}>{_t("Пропустить")}</button>
        </div>
      )}
    </>
  );
}
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);

// ---- «Слова» ----
const BOXES: { boxes: number[]; t: () => string }[] = [
  { boxes: [0], t: () => _t("сегодня") }, { boxes: [1], t: () => _t("завтра") }, { boxes: [2], t: () => _t("2 дня") }, { boxes: [3, 4], t: () => _t("4–7 дней") }, { boxes: [5, 6], t: () => _t("знаю") },
];
type Filter = 'all' | 'lesson' | 'talk' | 'mine';
function Words({ deck, due, learned, top, onReview, onAdd, onRemove }: {
  deck: Card[]; due: Card[]; learned: number; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; onReview: () => void; onAdd: (f: string, b: string) => void; onRemove: (id: string) => void;
}) {
  const [f, setF] = useState<Filter>('all');
  const [add, setAdd] = useState(false);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const counts = BOXES.map((b) => deck.filter((x) => b.boxes.includes(x.box)).length);
  const max = Math.max(1, ...counts);
  const starter = useMemo(() => new Set(langOf('en').starter.map(([x]) => x)), []);
  const kind = (x: Card): Filter => (x.src === 't' ? 'talk' : x.day !== undefined || starter.has(x.front) ? 'lesson' : 'mine');
  const list = deck.filter((x) => f === 'all' || kind(x) === f);
  const FL: { k: Filter; t: () => string }[] = [{ k: 'all', t: () => _t("Все") }, { k: 'lesson', t: () => _t("Из уроков") }, { k: 'talk', t: () => _t("Из разговоров") }, { k: 'mine', t: () => _t("Мои ситуации") }];
  const tag = (k: Filter) => (k === 'talk' ? _t("Разговор") : k === 'lesson' ? _t("Урок") : _t("Моё"));
  return (
    <>
      {top(_t("Слова"), _tj("{0} всего · {1} выучено", deck.length, learned), undefined, <button type="button" className="la-sk btn" onClick={() => setAdd(!add)}>{add ? _t("Готово") : _t("+ фраза")}</button>)}
      {add && (
        <div className="la-card la-add">
          <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="Where is the nearest mosque?" lang="en" />
          <input value={back} onChange={(e) => setBack(e.target.value)} placeholder={_t("перевод")} />
          <button type="button" className="la-pri sm" disabled={!front.trim() || !back.trim()} onClick={() => { onAdd(front, back); setFront(''); setBack(''); }}>{_t("Добавить")}</button>
          <p className="tiny">{_t("Свои ситуации: фразы под твою жизнь, работу, детей, мечеть. Они тоже будут в повторении и в «Скажи это по-английски».")}</p>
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
            <button type="button" className="le-wsay" onClick={() => void sayEn(x.front)} aria-label={_t("Послушать")}>🔊</button>
            <span className="la-wm"><b>{x.front}</b>{x.back}<small>{x.day !== undefined ? _tj("урок {0} · ", x.day + 1) : ''}{x.box >= 5 ? _t("знаю") : x.box === 0 ? _t("повтор сегодня") : _tj("коробка {0}", x.box)}</small></span>
            <span className={`la-tag ${kind(x) === 'talk' ? 'salah' : kind(x) === 'lesson' ? 'lesson' : 'mine'}`}>{tag(kind(x))}</span>
            <button type="button" className="la-rm" onClick={() => onRemove(x.id)} aria-label={_t("Убрать")}>×</button>
          </div>
        ))}
        {!list.length && <p className="tiny la-c">{f === 'talk' ? _t("Поправки собеседника и фразы ситуаций недели появятся здесь.") : _t("Пока пусто.")}</p>}
      </div>
    </>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
  path: <><path d="M5 20c3-3 2-7 7-8s6-5 6-8" /><circle cx="5" cy="20" r="1.5" /><circle cx="18" cy="4" r="1.5" /></>,
  words: <><rect x="3" y="6" width="13" height="14" rx="2.5" /><path d="M8 3h11a2 2 0 012 2v12" /><path d="M7 11h5M7 15h3" /></>,
  talk: <><path d="M4 5h16v10H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
};
