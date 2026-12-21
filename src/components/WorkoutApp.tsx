import { useEffect, useState, type ReactNode } from 'react';
import type { AppState, CoachDay, CoachGoal, CoachPlace, CoachReview, CoachState, CoachWeek, CoachWhen, HealthState, Mark } from '../types';
import { addDays, fromKey, hhmm } from '../dates';
import { _t, _tj, isEn, LOC } from '../i18n';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { prayerTimes } from '../prayer';
import { here } from '../safar';
import { WORKOUTS, entryKcal, health, parseW, patchHealth, wEntries, wStreak, weekMin, weekStart, workoutKcal, workoutMin, type Workout } from '../health';
import { lastWeight } from '../foodcalc';
import { isSister } from '../sisters';
import { access, eur, FREE_NOW, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { dirOf } from '../mentor';
import { picG } from '../wkpics';
import {
  GOALS, LIMITS, PLACES, REC, SVC, WHENS, best, call, catalog, coachOf, datesCtx, dayOf, doneOn, failText, firstRec, isFail,
  localWeek, ownDone, patchCoach, personCtx, rate, reviewCtx, reviewDue, roundsFor, runnable, wById, weekLive, afterName,
} from '../coach';
import { OwnSheet, Runner, Sleep, WSettings } from './Health';
import { PaySheet } from './Services';
import { ShareBtn } from './SvcShare';
import { workoutSpec } from './SvcSpecs';
import { SvcAbout } from './SvcAbout';

// «Тренировки» as its own app inside the app (variant В «Личный тренер», mockup approved by Ильгиз 13.12.2026:
// /mnt/project-files/workout-app/mockup.png). Like «Питание» it hides the main tabs and has four of its own:
// Сегодня · План · Прогресс · Отдых. The main screen is the one workout of today after the prayer the person chose;
// the week is planned for the goal, the place, the minutes and the days (src/coach.ts, with the tariff by AI:
// api/_coach.js); «Как прошло?» after each workout moves the load; on Friday the coach looks at the week and gives
// one fix. Free always: the timer workouts, the sport diary, the sleep from Fajr. Water and sunnah fasts stay in
// «Питание»; the kcal of a workout go into its daily norm in the «Спорт» mode.

type Tab = 'today' | 'plan' | 'progress' | 'rest';
type View = 'home' | 'settings' | 'sound' | 'review' | 'about' | 'log';
type Upd = (fn: (s: AppState) => AppState) => void;
type Run = { w: Workout; day?: CoachDay };
const WD = () => [_t("вс"), _t("пн"), _t("вт"), _t("ср"), _t("чт"), _t("пт"), _t("сб")];
const dl = (d: string) => fromKey(d).toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
const kg1 = (n: number) => n.toFixed(1).replace('.', isEn ? '.' : ',');
const MINS = [10, 20, 30, 45];

interface Props {
  state: AppState;
  update: Upd;
  today: string;
  onExit: () => void;
  onMentor?: () => void;
  /** The habit «тренировка» marked done from the finish screen. */
  onFinish?: (m: Mark) => void;
  habitName?: string;
  /** On /workout/app: no main tabs to hide. */
  page?: boolean;
}

export function WorkoutApp({ state, update, today, onExit, onMentor, onFinish, habitName, page }: Props) {
  const h = health(state);
  const c = coachOf(h);
  const [tab, setTab] = useState<Tab>('today');
  const [view, setView] = useState<View>('home');
  const [run, setRun] = useState<Run | null>(null);
  const [own, setOwn] = useState(false);
  const [pay, setPay] = useState(false);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const [toast, setToast] = useState('');
  const dark = currentTheme() === 'dark';
  const plus = acc === 'open' || acc === 'trial' || acc === 'free';
  const locked = acc === 'locked';
  const from = weekStart(today);

  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('workout', 'app'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 2800); return () => window.clearTimeout(t); }, [toast]);
  // A new week: the plan is made again here, the same goal and days (the AI plan is one tap on «План»).
  useEffect(() => { if (c.started && !weekLive(c, today)) update((s) => patchCoach(s, () => ({ week: localWeek(s, from), tired: undefined }))); }, [c.started, c.week?.from, from]); // eslint-disable-line react-hooks/exhaustive-deps

  const setH = (fn: (x: HealthState) => Partial<HealthState>) => update((s) => patchHealth(s, fn));
  const addEntry = (day: string, e: string) => { track('workout', 'entry'); setH((x) => ({ workouts: { ...x.workouts, [day]: [...(x.workouts[day] ?? []), e] } })); };
  const delEntry = (day: string, i: number) => setH((x) => ({ workouts: { ...x.workouts, [day]: (x.workouts[day] ?? []).filter((_, j) => j !== i) } }));
  const openPay = () => setPay(true);

  /** The AI week: the local one stays until the answer comes and when it fails. */
  const aiWeek = async (ask?: string) => {
    if (!plus) { openPay(); return; }
    setBusy(true);
    track('workout', 'ai_plan');
    const r = await call<{ goal: string; days: CoachDay[] }>({ kind: 'plan', person: personCtx(state), catalog: catalog(state), dates: datesCtx(state, from, today), ask });
    setBusy(false);
    if (isFail(r)) { setToast(failText(r)); return; }
    update((s) => patchCoach(s, () => ({ week: { from, goal: r.goal || localWeek(s, from).goal, days: r.days.map((d, i) => fitDay({ ...d, d: addDays(from, i) })), at: Date.now(), ai: true } })));
    setToast(_t("Тренер собрал неделю"));
  };

  const begin = (p: Pick<CoachState, 'goal' | 'place' | 'min' | 'days' | 'when' | 'limits'>, rebuild: boolean) => {
    track('workout', c.started ? 'settings' : 'start');
    if (payMode() && acc === 'trial-new') { startTrial(SVC); setAcc(access(SVC)); }
    update((s) => {
      const s1 = patchHealth(patchCoach(s, (x) => ({ ...p, started: x.started ?? today })), () => ({ wgoal: p.days }));
      return rebuild ? patchCoach(s1, () => ({ week: localWeek(s1, from) })) : s1;
    });
    setView('home');
    setTab(c.started ? 'plan' : 'today');
  };

  const top = (title: string, sub: string, back?: () => void, right?: ReactNode) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );
  const cls = `um-app la-app wo-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;
  const home = () => setView('home');
  const kgNow = state.food ? lastWeight({ ...state.food, weight: state.food.weight ?? {} }) : undefined;
  const sport = state.food?.mode === 'sport';

  if (run) {
    const next = c.week?.days.find((d) => d.d > today && d.kind !== 'rest');
    const k = Math.round(entryKcal(parseW(`${run.w.id}|${workoutMin(run.w)}`), kgNow) / 10) * 10;
    return <Runner state={state} w={run.w} h={h} g0={picG(state)} today={today} habitName={habitName} onClose={() => setRun(null)}
      onSound={(v) => setH(() => ({ wsound: v }))}
      onSave={(min) => addEntry(today, `${run.w.id}|${min}`)}
      onRate={(r) => { track('workout', `rate_${r}`); update((s) => patchCoach(s, (x) => rate(x, today, r, run.w.id))); }}
      after={<div className="wo-after">
        <p><b>{_t("Что дальше")}</b>{next ? _tj("Следующая: {0}, {1}, {2}.", WD()[fromKey(next.d).getDay()], `«${next.title}»`, afterName(next.when)) : _t("На этой неделе всё. В пятницу тренер посмотрит неделю.")}</p>
        <p><b>{sport ? _t("Записано в Питание") : _t("Ккал тренировки")}</b>{sport ? _tj("+{0} ккал к норме сегодня", k) : _tj("≈{0} ккал. В Питании их добавит к норме режим «Спорт».", k)}</p>
      </div>}
      onDone={(m) => { if (m && onFinish) onFinish(m); setRun(null); setTab('today'); }} />;
  }

  if (!c.started) return <div className={cls}><Setup state={state} c={c} top={top} first onSave={(p) => begin(p, true)} /></div>;
  if (view === 'settings') return <div className={cls}><Setup state={state} c={c} top={(t, s) => top(t, s, home)} onSave={(p) => begin(p, true)} /></div>;
  if (view === 'sound') return <div className={cls}>{top(_t("Звук и голос"), _t("Голос в таймере, цель недели"), home)}<WSettings state={state} h={h} setH={setH} /></div>;
  if (view === 'about') return <div className={cls}>{top(_t("О приложении"), _t("Тренировки в Living Muslim"), home)}<About /></div>;
  if (view === 'log') return <div className={cls}>{top(_t("Все записи"), _t("Тренировки дома, зал, бег, футбол — по дням"), home)}<LogView h={h} today={today} onDel={delEntry} /></div>;
  if (view === 'review') return <div className={cls}>{top(_t("Итог недели"), _tj("Пятница · {0}–{1}", dl(from), dl(addDays(from, 6))), home)}<Review state={state} update={update} c={c} today={today} plus={plus} onPay={openPay} onMentor={onMentor} onPlan={() => { home(); setTab('plan'); }} /></div>;

  const goalL = GOALS().find((g) => g.id === c.goal)?.l ?? '';
  const placeL = PLACES().find((p) => p.id === c.place)?.l.toLowerCase() ?? '';
  const weekN = Math.floor((fromKey(from).getTime() - fromKey(weekStart(c.started)).getTime()) / (7 * 864e5)) + 1;
  const left = trialLeft(SVC);
  const due = reviewDue(c, today);
  const startW = (w: Workout, day?: CoachDay) => { track('workout', `run_${w.id}`); setRun({ w, day }); };
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'plan', l: _t("План") }, { k: 'progress', l: _t("Прогресс") }, { k: 'rest', l: _t("Отдых") }];

  return (
    <div className={cls}>
      {tab === 'today' && (
        <>
          {top(_t("Тренировки"), `${goalL} · ${placeL} · ${_tj("неделя {0}", weekN)}`, undefined, <button type="button" className="la-sk btn" onClick={() => setMore(true)} aria-label={_t("Ещё")}>☰</button>)}
          {!payMode() && <div className="la-ban soft wo-free">{_t("Время первых: сейчас всё бесплатно")}</div>}
          {acc === 'trial' && left !== undefined && left <= 1 && <div className="la-ban">{_tj("Бесплатные дни заканчиваются {0}. Тренировки с таймером останутся.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={openPay}>{_t("Тарифы")}</button></div>}
          {locked
            ? <LockCard onPay={openPay} />
            : <TodayCard state={state} c={c} h={h} today={today} kg={kgNow} onRun={startW} onOwnDone={(d) => { addEntry(today, ownDone(d)); setToast(_t("Записано. Альхамдулиллях!")); }} />}
          {locked && <FreeList state={state} onRun={startW} />}
          <button type="button" className="link-btn la-w wo-other" onClick={() => setOwn(true)}>{_t("Сегодня сделал другое: бег, зал, футбол")}</button>
          <Stats state={state} h={h} c={c} today={today} kg={kgNow} sport={sport} />
          <SleepLine state={state} h={h} today={today} onOpen={() => setTab('rest')} />
          {plus && (due || c.review?.week === from) && (
            <button type="button" className="la-card fa-rev" onClick={() => setView('review')}>
              <span className="fa-revic" aria-hidden="true">✦</span>
              <span><b>{c.review?.week === from ? c.review.title || _t("Итог недели готов") : _t("Пятница: разбор недели")}</b><small>{c.review?.week === from ? (c.review.ok ? _t("Правка принята · открыть") : _t("Одна правка плана ждёт твоего «да»")) : _t("Тренер посмотрит неделю и даст одну правку")}</small></span>
              <i>›</i>
            </button>
          )}
          <MentorLine state={state} today={today} onMentor={onMentor} />
          <p className="tiny la-c fa-foot">{_t("Ккал примерные. При боли, давлении, беременности сначала спроси врача.")}</p>
        </>
      )}

      {tab === 'plan' && <PlanTab state={state} update={update} c={c} h={h} today={today} plus={plus} locked={locked} busy={busy} top={top} onPay={openPay} onAi={aiWeek} onRun={startW} onSettings={() => setView('settings')} onToast={setToast} />}
      {tab === 'progress' && <ProgressTab state={state} update={update} c={c} h={h} today={today} top={top} onLog={() => setView('log')} />}
      {tab === 'rest' && <RestTab state={state} update={update} c={c} h={h} today={today} top={top} onRun={startW} />}

      <nav className="um-nav la-nav" aria-label={_t("Тренировки")}>
        {NAV.map((n) => (
          <button key={n.k} type="button" className={tab === n.k ? 'on' : ''} aria-current={tab === n.k ? 'page' : undefined} onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } setTab(n.k); }}>
            <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[n.k]}</svg>{n.k === 'today' && due && plus && <i className="nav-badge">1</i>}</span>
            <small>{n.l}</small>
          </button>
        ))}
      </nav>

      {own && <OwnSheet h={h} today={today} sport={sport ? { kg: kgNow } : null} onClose={() => setOwn(false)} onSave={(day, e) => { addEntry(day, e); setOwn(false); setToast(_t("Записано. Альхамдулиллях!")); }} />}
      {toast && <div className="fa-toast wo-toast" role="status">{toast}</div>}
      {more && (
        <>
          <div className="dim" onClick={() => setMore(false)} />
          <div className="sheet la-more" role="dialog" aria-label={_t("Ещё")}>
            <div className="grab" />
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView('settings'); }}><b>{_t("Мой план")}</b><small>{_tj("{0} · {1} · {2} мин · {3} в неделю", goalL, placeL, c.min ?? 20, c.days ?? 3)}</small><i>›</i></button>
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView('sound'); }}><b>{_t("Звук и голос")}</b><small>{_t("Голос в таймере, сигнал или тишина")}</small><i>›</i></button>
            {onMentor && <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); onMentor(); }}><b>{_t("Наставник")}</b><small>{state.mentor?.on ? _t("Открыть план Наставника") : _t("Пусть ведёт мои тренировки сам")}</small><i>›</i></button>}
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView('log'); }}><b>{_t("Все записи")}</b><small>{_t("Дневник спорта по дням")}</small><i>›</i></button>
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView('about'); }}><b>{_t("О приложении")}</b><small>{_t("Как это устроено, приватность, язык")}</small><i>›</i></button>
            <ShareBtn ghost label={_t("«Тренируйся со мной» другу")} spec={workoutSpec()} />
            {payMode() && acc !== 'open' && <button type="button" className="link-btn la-w" onClick={() => { setMore(false); openPay(); }}>{_t("Тарифы и оплата")}</button>}
            <p className="tiny">{_t("План хранится на этом телефоне. ИИ видит только цель, дни и как прошли тренировки, без имени.")}</p>
          </div>
        </>
      )}
      {pay && <PaySheet id={SVC} title={_t("Тренировки")} onClose={() => setPay(false)} onTry={() => { startTrial(SVC); setAcc(access(SVC)); setPay(false); }} onPaid={() => { void storeSync().then(() => setAcc(access(SVC))); setPay(false); }} />}
    </div>
  );
}

/** An AI day: the rounds follow the minutes it named, so «20 мин» is about 20 minutes on the timer. */
function fitDay(d: CoachDay): CoachDay {
  const w = d.kind === 'w' ? wById(d.wid) : undefined;
  if (!w) return d;
  const r = roundsFor(w, d.min || 20);
  return { ...d, rounds: r, min: Math.max(5, workoutMin({ ...w, rounds: r })) };
}

// ───── Начало / Мой план ─────
type SetupP = Pick<CoachState, 'goal' | 'place' | 'min' | 'days' | 'when' | 'limits'>;
function Setup({ state, c, top, first, onSave }: { state: AppState; c: CoachState; top: (t: string, s: string) => ReactNode; first?: boolean; onSave: (p: SetupP) => void }) {
  const sister = isSister(state);
  const [goal, setGoal] = useState<CoachGoal>(c.goal ?? 'strength');
  const [place, setPlace] = useState<CoachPlace>(c.place ?? 'home');
  const [min, setMin] = useState(c.min ?? 20);
  const [days, setDays] = useState(c.days ?? 3);
  const [when, setWhen] = useState<CoachWhen>(c.when ?? 'fajr');
  const [lim, setLim] = useState<string[]>(c.limits ?? []);
  const paid = payMode() && access(SVC) !== 'open';
  const tog = (id: string) => setLim((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l.filter((x) => !(id === 'preg' && x === 'post') && !(id === 'post' && x === 'preg')), id]));
  return (
    <>
      {top(first ? _t("Тренировки") : _t("Мой план"), first ? _t("Личный тренер · 2 минуты на настройку") : _t("Поменяй, и неделя соберётся заново"))}
      {first && (
        <div className="la-hero wo-hero">
          <span className="la-logo wo-logo" aria-hidden="true">🏋️</span>
          <h2>{_t("Личный тренер под твой день")}</h2>
          <p>{_t("План недели под цель и место, одна тренировка после твоего намаза, таймер с голосом, и план подстраивается после каждой тренировки.")}</p>
        </div>
      )}
      <div className="lab la-lab">{_t("Цель")}</div>
      {GOALS().map((g) => (
        <button key={g.id} type="button" className="la-opt" aria-pressed={goal === g.id} onClick={() => setGoal(g.id)}><span><b>{g.l}</b><small>{g.d}</small></span>{goal === g.id && <em>✓</em>}</button>
      ))}
      <div className="lab la-lab">{_t("Где")}</div>
      <div className="la-seg">{PLACES().map((p) => <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}>{p.l}</button>)}</div>
      <div className="lab la-lab">{_t("Минут за раз")}</div>
      <div className="la-seg">{MINS.map((m) => <button key={m} type="button" aria-pressed={min === m} onClick={() => setMin(m)}>{m}</button>)}</div>
      <div className="lab la-lab">{_t("Дней в неделю")}</div>
      <div className="la-seg">{[2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n}</button>)}</div>
      <div className="lab la-lab">{_t("Когда удобно")}</div>
      <div className="la-chips">{WHENS().map((w) => <button key={w.id} type="button" aria-pressed={when === w.id} onClick={() => setWhen(w.id)}>{w.a}</button>)}</div>
      <div className="lab la-lab">{_t("Что болит или нельзя")}<em>{_t("по желанию")}</em></div>
      <div className="la-chips">{LIMITS(sister).map((l) => <button key={l.id} type="button" aria-pressed={lim.includes(l.id)} onClick={() => tog(l.id)}>{l.l}</button>)}</div>
      <button type="button" className="la-pri" onClick={() => onSave({ goal, place, min, days, when, limits: lim })}>{first ? (paid ? _tj("Собрать план · {0} дня бесплатно", TRIAL_DAYS) : _t("Собрать план")) : _t("Сохранить и собрать неделю")}</button>
      {first && !payMode() && <p className="tiny la-c wo-firsts">{_t("Время первых: сейчас бесплатно")}</p>}
      {paid && <p className="tiny la-c">{_tj("Потом {0} в месяц или «Всё включено». Тренировки с таймером и дневник бесплатны всегда.", eur(META[SVC].price?.m ?? 0))}</p>}
      <p className="tiny la-c">{_t("Это ориентир, а не медицинский совет. При беременности, после родов, при давлении сначала спроси врача.")}</p>
    </>
  );
}

// ───── Сегодня ─────
function TodayCard({ state, c, h, today, kg, onRun, onOwnDone }: { state: AppState; c: CoachState; h: HealthState; today: string; kg?: number; onRun: (w: Workout, d?: CoachDay) => void; onOwnDone: (d: CoachDay) => void }) {
  const day = dayOf(c, today);
  const times = prayerTimes(here(state, today), fromKey(today));
  const at = (w?: CoachWhen) => hhmm(times[w ?? c.when ?? 'fajr']);
  if (!day) return null;
  const done = doneOn(h, day);
  const head = (w?: CoachWhen) => `${_t("СЕГОДНЯ")} · ${afterName(w).toUpperCase()} ${at(w)}`;
  if (day.kind === 'rest') {
    const next = c.week?.days.find((d) => d.d > today && d.kind !== 'rest');
    const st = wById('stretch')!;
    return (
      <div className="la-card la-dark wo-main">
        <small>{_t("СЕГОДНЯ · ОТДЫХ")}</small>
        <h3>{_t("День восстановления")}</h3>
        <p className="wo-sub">{day.note ?? _t("Тело растёт, пока отдыхает")}{next ? ` · ${_tj("следующая: {0}", WD()[fromKey(next.d).getDay()])}` : ''}</p>
        <button type="button" className="la-gold ghost" onClick={() => onRun({ ...st, rounds: 1 })}>{_t("Растяжка 5 минут")}</button>
      </div>
    );
  }
  if (day.kind === 'own') {
    return (
      <div className="la-card la-dark wo-main">
        <small>{head(day.when)}</small>
        <h3>{day.title}</h3>
        <ul className="wo-todo">{(day.todo ?? []).map((t) => <li key={t}>{t}</li>)}</ul>
        {done ? <p className="wo-done">✓ {_t("Сделано. Альхамдулиллях!")}</p> : <button type="button" className="la-gold" onClick={() => onOwnDone(day)}>{_tj("Сделал ✓ · {0} мин", day.min)}</button>}
      </div>
    );
  }
  const w = runnable(c, day);
  if (!w) return null;
  const min = workoutMin(w);
  const k = Math.round(entryKcal(parseW(`${w.id}|${min}`), kg) / 10) * 10;
  return (
    <div className="la-card la-dark wo-main">
      <small>{head(day.when)}</small>
      <h3>{day.title}</h3>
      <p className="wo-sub">{_tj("{0} мин · {1} упражнений · {2} · ~{3} ккал", min, w.ex.length, w.rounds === 1 ? _t("1 круг") : _tj("{0} круга", w.rounds), k)}</p>
      {(day.note || c.tired || (c.load ?? 0) !== 0) && <p className="wo-why">{c.tired ? _t("Ты отметил, что тело устало: сегодня мягче.") : day.note ?? ((c.load ?? 0) > 0 ? _tj("Нагрузка +{0}: упражнения чуть дольше", c.load ?? 0) : _t("Чуть легче после тяжёлой тренировки"))}</p>}
      {done
        ? <><p className="wo-done">✓ {_t("Сделано сегодня. Альхамдулиллях!")}</p><button type="button" className="la-gold ghost" onClick={() => onRun(w, day)}>{_t("Ещё раз")}</button></>
        : <button type="button" className="la-gold" onClick={() => onRun(w, day)}>▶ {_t("Начать")}</button>}
    </div>
  );
}

function LockCard({ onPay }: { onPay: () => void }) {
  return (
    <div className="la-card la-dark la-lock">
      <small>{_t("ПРОБНЫЕ ДНИ ПРОШЛИ")}</small>
      <h3>{_t("Продолжить с личным тренером")}</h3>
      <p>{_t("План недели, подстройка после «как прошло» и разбор в пятницу открываются тарифом. Все записи сохранены.")}</p>
      <button type="button" className="la-gold" onClick={onPay}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 0))}</button>
      <span className="la-note">{_t("Без оплаты остаются: тренировки с таймером, дневник спорта, сон от Фаджра.")}</span>
    </div>
  );
}

function FreeList({ state, onRun }: { state: AppState; onRun: (w: Workout) => void }) {
  const sister = isSister(state);
  return (
    <div className="la-card">
      {WORKOUTS.filter((w) => sister || !w.sis).map((w) => (
        <button key={w.id} type="button" className="wo-row" onClick={() => onRun(w)}><span><b>{w.title}</b><small>{w.sub} · {_tj("{0} мин", workoutMin(w))}</small></span><i>▶</i></button>
      ))}
    </div>
  );
}

function Stats({ state, h, c, today, kg, sport }: { state: AppState; h: HealthState; c: CoachState; today: string; kg?: number; sport: boolean }) {
  const plan = (c.week?.days ?? []).filter((d) => d.kind !== 'rest');
  const done = plan.filter((d) => doneOn(h, d)).length;
  const streak = wStreak(h, today);
  const k = workoutKcal(h, today, kg);
  void state;
  return (
    <div className="wo-stats">
      <div className="la-card"><small>{_t("Неделя")}</small><b>{_tj("{0} из {1}", done, plan.length || c.days || 3)}</b><span>{_tj("{0} мин", weekMin(h, today))}</span></div>
      <div className="la-card"><small>{_t("Серия")}</small><b>{streak} 🔥</b><span>{_t("недель в ритме")}</span></div>
      <div className="la-card wo-kc"><small>{_t("Ккал тренировки → Питание")}</small><b>{k ? `+${k}` : '0'}</b><span>{sport ? _t("Питание само добавит к дневной норме") : _t("К норме добавит режим «Спорт» в Питании")}</span></div>
    </div>
  );
}

function bedOf(state: AppState, h: HealthState, today: string) {
  const fajr = prayerTimes(here(state, addDays(today, 1)), fromKey(addDays(today, 1))).fajr;
  const wakeAt = new Date(fajr.getTime() - h.wakeBefore * 60000);
  const bedAt = new Date(wakeAt.getTime() - h.sleepHours * 3600000);
  return { fajr, wakeAt, bedAt };
}

function SleepLine({ state, h, today, onOpen }: { state: AppState; h: HealthState; today: string; onOpen: () => void }) {
  const { fajr, bedAt } = bedOf(state, h, today);
  return (
    <button type="button" className="la-card wo-sleep" onClick={onOpen}>
      <span aria-hidden="true">🌙</span>
      <span><b>{_tj("Сон: лечь до {0}", hhmm(bedAt))}</b><small>{_tj("Фаджр {0} · {1} ч сна", hhmm(fajr), h.sleepHours)}</small></span>
      <i>›</i>
    </button>
  );
}

function MentorLine({ state, today, onMentor }: { state: AppState; today: string; onMentor?: () => void }) {
  const m = state.mentor;
  if (!m?.on || m.paused || !m.dirs.includes('workout')) return null;
  const items = (m.days.find((d) => d.d === today)?.items ?? []).filter((x) => x.dir === 'workout');
  if (!items.length) return null;
  return (
    <button type="button" className="la-nud" onClick={onMentor}>
      <span className="la-av" aria-hidden="true" />
      <span><b>{_t("Наставник")}:</b> {items.map((x) => x.t).join(' · ')}{items.every((x) => x.done === 1) ? ' ✓' : ''}<small>{dirOf('workout')?.name()} · {_t("открыть план")}</small></span>
    </button>
  );
}

// ───── План ─────
function PlanTab({ state, update, c, h, today, plus, locked, busy, top, onPay, onAi, onRun, onSettings, onToast }: {
  state: AppState; update: Upd; c: CoachState; h: HealthState; today: string; plus: boolean; locked: boolean; busy: boolean;
  top: (t: string, s: string, b?: () => void, r?: ReactNode) => ReactNode; onPay: () => void; onAi: (ask?: string) => void; onRun: (w: Workout, d?: CoachDay) => void; onSettings: () => void; onToast: (s: string) => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const wk = c.week;
  const days = wk?.days ?? [];
  const tr = days.filter((d) => d.kind !== 'rest');
  const sister = isSister(state);
  const setDays = (fn: (d: CoachDay[]) => CoachDay[]) => update((s) => patchCoach(s, (x) => (x.week ? { week: { ...x.week, days: fn(x.week.days) } as CoachWeek } : {})));
  const replace = (d: string, wid: string | 'rest') => {
    setDays((all) => all.map((x) => {
      if (x.d !== d) return x;
      if (wid === 'rest') return { d, kind: 'rest', title: _t("Отдых"), min: 0, note: _t("Отдых по твоему выбору") };
      const w = wById(wid)!;
      const r = roundsFor(w, c.min ?? 20);
      return { d, kind: 'w', wid, rounds: r, title: w.title, min: workoutMin({ ...w, rounds: r }), when: x.when ?? c.when };
    }));
    setPick(null);
    onToast(_t("День заменён"));
  };
  /** «Сегодня я в зале»: today becomes the gym; if today was a rest day, the next training day rests instead. */
  const gymToday = () => {
    setDays((all) => {
      const t = all.find((x) => x.d === today);
      const nextTr = all.find((x) => x.d > today && x.kind !== 'rest');
      return all.map((x) => {
        if (x.d === today) return { d: today, kind: 'own', type: 'gym', title: _t("Зал"), todo: [_t("Разминка 5–10 мин"), _t("Основная часть по своему плану"), _t("Растяжка 5 мин")], min: Math.max(c.min ?? 30, 40), when: x.when ?? c.when, note: _t("Перестроено: сегодня зал") };
        if (t?.kind === 'rest' && nextTr && x.d === nextTr.d) return { d: x.d, kind: 'rest', title: _t("Отдых"), min: 0, note: _t("Отдых после зала") };
        return x;
      });
    });
    track('workout', 'gym_today');
    onToast(_t("Неделя перестроена: сегодня зал"));
  };
  if (locked) return <>{top(_t("План недели"), _t("Личный тренер"))}<LockCard onPay={onPay} /></>;
  const sum = tr.reduce((a, d) => a + d.min, 0);
  return (
    <>
      {top(_t("План недели"), wk ? `${_tj("{0} тренировки · {1} мин", tr.length, sum)}${wk.ai ? ` · ${_t("собрал тренер")}` : ''}` : '')}
      {wk?.goal && <p className="wo-goal">{wk.goal}</p>}
      <div className="la-card wo-week">
        {days.map((d) => {
          const isT = d.d === today, past = d.d < today, ok = doneOn(h, d);
          const sub = d.kind === 'rest' ? d.note ?? '' : `${afterName(d.when)} · ${_tj("{0} мин", d.min)}${d.kind === 'own' ? ` · ${_t("своё")}` : ''}`;
          return (
            <button key={d.d} type="button" className={`wo-day${isT ? ' t' : ''}${d.kind === 'rest' ? ' r' : ''}${past && !ok && d.kind !== 'rest' ? ' miss' : ''}`} onClick={() => setPick(d.d)}>
              <i className="wo-wd">{WD()[fromKey(d.d).getDay()]}</i>
              <span><b>{d.kind === 'rest' && fromKey(d.d).getDay() === 5 ? _t("Джума · отдых") : d.title}</b><small>{sub}</small></span>
              {ok ? <em className="ok">✓</em> : isT ? <em className="now">{_t("сегодня")}</em> : d.light ? <em className="lt">{_t("лёгкая")}</em> : null}
            </button>
          );
        })}
      </div>
      {days.some((d) => d.d === today && d.kind !== 'own') && <button type="button" className="la-pri sm wo-gym" onClick={gymToday}>{_t("Сегодня я в зале — перестроить")}</button>}
      <button type="button" className="ghost-btn la-w wo-ai" disabled={busy} onClick={() => (plus ? onAi() : onPay())}>{busy ? _t("Тренер собирает неделю…") : wk?.ai ? _t("Собрать заново с тренером (ИИ)") : _t("Собрать неделю с тренером (ИИ)")}</button>
      <button type="button" className="link-btn la-w" onClick={onSettings}>{_t("Поменять цель, дни, место")}</button>
      <p className="tiny la-c">{_t("План меняется после каждой «как прошло» и в пятницу. Нажми на день, чтобы заменить тренировку.")}</p>
      {pick && (() => {
        const d = days.find((x) => x.d === pick)!;
        const w = d.kind === 'w' ? runnable(c, d) : null;
        return (
          <>
            <div className="dim" onClick={() => setPick(null)} />
            <div className="sheet la-more" role="dialog" aria-label={_t("День")}>
              <div className="grab" />
              <b className="wo-sh">{fromKey(d.d).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
              {w && d.d === today && <button type="button" className="la-pri sm" onClick={() => { setPick(null); onRun(w, d); }}>▶ {_tj("Начать «{0}»", d.title)}</button>}
              {d.kind === 'own' && <ul className="wo-todo dk">{(d.todo ?? []).map((t) => <li key={t}>{t}</li>)}</ul>}
              <div className="lab la-lab">{_t("Заменить тренировку")}</div>
              <div className="wo-rep">
                {WORKOUTS.filter((x) => (sister || !x.sis) && x.id !== d.wid).map((x) => <button key={x.id} type="button" onClick={() => replace(d.d, x.id)}><b>{x.title}</b><small>{x.sub}</small></button>)}
                {d.kind !== 'rest' && <button type="button" onClick={() => replace(d.d, 'rest')}><b>{_t("Сделать днём отдыха")}</b><small>{_t("Без тренировки")}</small></button>}
              </div>
            </div>
          </>
        );
      })()}
    </>
  );
}

// ───── Прогресс ─────
function ProgressTab({ state, update, c, h, today, top, onLog }: { state: AppState; update: Upd; c: CoachState; h: HealthState; today: string; top: (t: string, s: string) => ReactNode; onLog: () => void }) {
  const [edit, setEdit] = useState<string | null>(null);
  const [val, setVal] = useState('');
  const weeks = Array.from({ length: 5 }, (_, i) => addDays(weekStart(today), -7 * (4 - i)));
  const mins = weeks.map((w) => weekMin(h, w));
  const goal = (c.min ?? 20) * (c.days ?? 3);
  const max = Math.max(goal, ...mins, 1);
  const month = Array.from({ length: 30 }, (_, i) => addDays(today, -i));
  const count = month.filter((d) => (h.workouts[d] ?? []).length).length;
  const f = state.food;
  const kgNow = f ? lastWeight({ ...f, weight: f.weight ?? {} }) : undefined;
  const wts = f ? Object.entries(f.weight ?? {}).filter(([d]) => d >= addDays(today, -30)).sort((a, b) => (a[0] < b[0] ? -1 : 1)) : [];
  const dw = wts.length > 1 ? wts[wts.length - 1][1] - wts[0][1] : null;
  const kc = month.reduce((a, d) => a + workoutKcal(h, d, kgNow), 0);
  const save = (id: string) => {
    const n = Math.round(Number(val.replace(',', '.')));
    if (n > 0 && n < 10000) { update((s) => patchCoach(s, (x) => ({ recs: { ...(x.recs ?? {}), [id]: { ...(x.recs?.[id] ?? {}), [today]: n } } }))); track('workout', `rec_${id}`); }
    setEdit(null); setVal('');
  };
  const fmt = (id: string, n: number) => (id === 'plank' ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : String(n));
  return (
    <>
      {top(_t("Прогресс"), _tj("Месяц · {0} тренировок", count))}
      <div className="la-card">
        <div className="lab wo-lab0">{_t("Минуты по неделям")}<em>{_tj("цель {0}", goal)}</em></div>
        <div className="wo-bars" role="img" aria-label={mins.join(', ')}>
          <i className="wo-goal-l" style={{ bottom: `${(goal / max) * 100}%` }} />
          {mins.map((m, i) => <span key={weeks[i]} className={i === 4 ? 'cur' : ''}><b style={{ height: `${Math.max(3, (m / max) * 100)}%` }} /><small>{i === 4 ? _t("эта") : _tj("н{0}", i + 1)}</small><em>{m}</em></span>)}
        </div>
      </div>
      <div className="lab la-lab">{_t("Рекорды")}<em>{_t("нажми, чтобы записать")}</em></div>
      <div className="la-card wo-recs">
        {REC().map((r) => {
          const b = best(c, r.id), f0 = firstRec(c, r.id);
          return (
            <div key={r.id} className="wo-rec">
              <button type="button" onClick={() => { setEdit(r.id); setVal(''); }}>
                <span><b>{r.l}</b><small>{b ? _tj("лучший {0}", dl(b[0])) : _t("ещё не записано")}</small></span>
                <em>{b ? (f0 && f0[1] !== b[1] ? `${fmt(r.id, f0[1])} → ${fmt(r.id, b[1])}` : fmt(r.id, b[1])) : '+'}</em>
              </button>
              {edit === r.id && <div className="wo-recin"><input autoFocus inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value)} placeholder={r.id === 'plank' ? _t("секунд") : r.u} onKeyDown={(e) => { if (e.key === 'Enter') save(r.id); }} /><button type="button" className="la-pri sm" onClick={() => save(r.id)}>{_t("Записать")}</button></div>}
            </div>
          );
        })}
      </div>
      <div className="wo-stats two">
        <div className="la-card"><small>{_t("Вес")}</small><b>{dw === null ? '—' : `${dw > 0 ? '+' : dw < 0 ? '−' : ''}${kg1(Math.abs(dw))}`}</b><span>{dw === null ? _t("взвешивания в Питании") : _t("кг за месяц")}</span></div>
        <div className="la-card"><small>{_t("Ккал")}</small><b>{kc.toLocaleString(LOC)}</b><span>{_t("сожжено за 30 дней")}</span></div>
      </div>
      <button type="button" className="la-card fa-mrow" onClick={onLog}><b>{_t("Все записи")}</b><small>{_t("зал, бег, футбол, тренировки дома — по дням")}</small><i>›</i></button>
    </>
  );
}

function LogView({ h, today, onDel }: { h: HealthState; today: string; onDel: (d: string, i: number) => void }) {
  const days = Array.from({ length: 60 }, (_, i) => addDays(today, -i)).filter((d) => (h.workouts[d] ?? []).length);
  if (!days.length) return <p className="fa-empty">{_t("Пока пусто. Первая тренировка появится здесь.")}</p>;
  return (
    <div className="la-card wo-log">
      {days.map((d) => (
        <div key={d} className="wo-logd">
          <small>{fromKey(d).toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'long' })}</small>
          {wEntries(h, d).map((e, i) => (
            <div key={`${d}${i}`} className="wo-loge"><span aria-hidden="true">{e.ic}</span><b>{e.name}</b><em>{e.min ? _tj("{0} мин", e.min) : ''}</em><button type="button" aria-label={_t("Удалить")} onClick={() => onDel(d, i)}>×</button></div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ───── Отдых ─────
const TIRED = () => [_t("ноги"), _t("спина"), _t("плечи"), _t("всё тело")];
function RestTab({ state, update, c, h, today, top, onRun }: { state: AppState; update: Upd; c: CoachState; h: HealthState; today: string; top: (t: string, s: string) => ReactNode; onRun: (w: Workout) => void }) {
  const { fajr, wakeAt, bedAt } = bedOf(state, h, today);
  const st = wById('stretch')!;
  return (
    <>
      {top(_t("Отдых"), _t("Восстановление · сон от Фаджра"))}
      <div className="la-card wo-stretch">
        <span><b>{_t("Растяжка перед сном")}</b><small>{_tj("{0} мин · {1} упражнений лёжа, спокойно, с дыханием", workoutMin({ ...st, rounds: 1 }), st.ex.length)}</small></span>
        <button type="button" className="la-pri sm" onClick={() => onRun({ ...st, rounds: 1 })}>▶ {_t("Начать")}</button>
      </div>
      <div className="la-card">
        <div className="lab wo-lab0">{_t("Тело устало?")}<em>{c.tired ? _tj("отмечено: {0}", c.tired) : ''}</em></div>
        <p className="tiny wo-p0">{_t("Отметь, что болит, и следующая тренировка будет мягче.")}</p>
        <div className="la-chips">
          {TIRED().map((t) => <button key={t} type="button" aria-pressed={c.tired === t} onClick={() => { track('workout', 'tired'); update((s) => patchCoach(s, (x) => ({ tired: x.tired === t ? undefined : t }))); }}>{t}</button>)}
        </div>
      </div>
      <Sleep state={state} update={update} today={today} bedAt={bedAt} wakeAt={wakeAt} fajr={fajr} />
    </>
  );
}

// ───── Пятница ─────
function Review({ state, update, c, today, plus, onPay, onMentor, onPlan }: { state: AppState; update: Upd; c: CoachState; today: string; plus: boolean; onPay: () => void; onMentor?: () => void; onPlan: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const from = weekStart(today);
  const ctx = reviewCtx(state, from);
  const r = c.review?.week === from ? c.review : null;
  const plan = ctx.week.filter((d) => d.plan).length, done = ctx.week.filter((d) => d.plan && d.done).length;
  const ask = async () => {
    if (!plus) { onPay(); return; }
    setBusy(true); setErr('');
    track('workout', 'review');
    const x = await call<{ title: string; text: string; fix: string }>({ kind: 'review', person: personCtx(state), ...ctx });
    setBusy(false);
    if (isFail(x)) { setErr(failText(x)); return; }
    const rv: CoachReview = { week: from, title: x.title, text: x.text, fix: x.fix, at: Date.now() };
    update((s) => patchCoach(s, () => ({ review: rv })));
  };
  const accept = () => {
    if (!r) return;
    track('workout', 'fix_ok');
    update((s) => patchCoach(s, (x) => ({ review: { ...r, ok: true }, fixes: [...(x.fixes ?? []), r.fix].slice(-6) })));
    onPlan();
  };
  return (
    <>
      <div className="wo-stats two">
        <div className="la-card"><small>{_t("Тренировки")}</small><b>{_tj("{0} из {1}", done, plan)}</b><span>{_tj("{0} мин за неделю", ctx.week.reduce((a, d) => a + d.min, 0))}</span></div>
        <div className="la-card"><small>{_t("Как прошло")}</small><b>{ctx.week.filter((d) => d.rate === 3 || d.rate === 4).length ? '😮‍💨' : '💪'}</b><span>{_tj("тяжело {0} раз", ctx.week.filter((d) => d.rate === 3 || d.rate === 4).length)}</span></div>
      </div>
      {r ? (
        <div className="la-card la-dark wo-rv">
          <small>✦ {_t("РАЗБОР ТРЕНЕРА")}</small>
          <h3>{r.title}</h3>
          <p>{r.text}</p>
          <p className="wo-fix"><b>{_t("Одна правка")}:</b> {r.fix}</p>
          {r.ok ? <p className="wo-done">✓ {_t("Правка принята, новая неделя её учтёт")}</p> : (
            <div className="la-btns"><button type="button" className="la-gold" onClick={accept}>{_t("Принять правку")}</button><button type="button" className="la-gold ghost" onClick={() => update((s) => patchCoach(s, () => ({ review: { ...r, ok: false } })))}>{_t("Оставить как есть")}</button></div>
          )}
        </div>
      ) : (
        <div className="la-card">
          <p>{_t("Тренер посмотрит, что было сделано, как прошло и как ты спал, и даст одну правку на следующую неделю.")}</p>
          <button type="button" className="la-pri" disabled={busy} onClick={ask}>{busy ? _t("Тренер смотрит неделю…") : _t("Разобрать неделю")}</button>
          {err && <p className="tiny wo-err">{err}</p>}
        </div>
      )}
      {onMentor && <button type="button" className="link-btn la-w" onClick={onMentor}>{_t("Обсудить с Наставником")}</button>}
      <div className="la-card wo-tarif">
        <small>{_t("ТАРИФ «ТРЕНИРОВКИ»")}</small>
        <b>{_tj("{0} / мес", eur(META[SVC].price?.m ?? 0))}{!payMode() && <em> · {FREE_NOW()}</em>}</b>
        <span>{payMode() ? _tj("{0} дня бесплатно, потом тариф или «Всё включено».", TRIAL_DAYS) : _t("Время первых: всё открыто. Позже 3 дня бесплатно, потом тариф или «Всё включено».")}</span>
        <span className="wo-free2"><b>{_t("Бесплатно всегда")}:</b> {_t("готовые тренировки с таймером, дневник спорта, сон от Фаджра")}</span>
      </div>
    </>
  );
}

function About() {
  return (
    <>
      <div className="la-card">
        <p>{_t("«Тренировки» — личный тренер внутри Living Muslim. Ты говоришь цель, место, сколько минут и дней, и после какого намаза удобно. Приложение собирает неделю и каждый день показывает одну тренировку.")}</p>
        <p>{_t("После тренировки одно касание «как прошло», и следующая станет чуть легче или чуть дольше. В пятницу тренер смотрит неделю и даёт одну правку.")}</p>
        <p>{_t("В пост тренировка лёгкая и после ифтара, в пятницу джума и отдых. Ккал тренировок идут в норму Питания в режиме «Спорт». Вода и посты сунны — в Питании.")}</p>
        <p className="tiny">{_t("Всё хранится на этом телефоне и в твоём аккаунте. ИИ получает только цель, дни и отметки тренировок, без имени.")}</p>
      </div>
      <SvcAbout s="workout" />
    </>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  plan: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6" /></>,
  progress: <><path d="M3 20h18" /><path d="M6 16l4-5 3 3 5-7" /><path d="M15 7h3v3" /></>,
  rest: <><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></>,
};
