import { Hint } from './Guide';
import { SunnahPage, sunnahSub } from './Sunnah';
import { Ic, IcT } from './LIcon';
import { MamaNap } from './Sisters';
import { mamaOf } from '../sisters';
import { PIcon } from './PIcon';
import { history as halalHistory, mineHalal } from '../halal';
import { say, type Trigger } from '../words';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Mentor } from './Mentor';
import { Services, PrayerTimes, buildTiles, ik, noteUse, type SvcMode } from './Services';
import { SvcIcon } from './SvcIcon';
import { META, access, startTrial } from '../svcStore';
import { noteDid } from '../svcReviews';
import type { DayTimes } from '../prayer';
import type { AppState, Habit, Mark } from '../types';
import { setMark } from '../store';
import { Quran } from './Quran';
import { umrahReady } from '../umrah/path';
import type { UmrahApi } from '../umrahCircle';
import type { CircleApi } from '../circle';
import type { HubTab } from './UmrahHub';
import { foodOf } from './Food';
import { FoodApp } from './FoodApp';
import { WorkoutApp } from './WorkoutApp';
import { basketOf, money, tripSums } from '../basket';
import { Sadaqa, sadaqaOf, sadaqaStreak } from './Sadaqa';
import { health } from '../health';
import { debt, ramadanDay, ramadanMonth, ramadanOf } from '../ramadan';
import { lazyNamed } from '../lazy';
const Basket = lazyNamed(() => import('./Basket').then((m) => m.Basket));
const BooksApp = lazyNamed(() => import('./BooksApp').then((m) => m.BooksApp));
const Languages = lazyNamed(() => import('./Languages').then((m) => m.Languages));
const ArabicApp = lazyNamed(() => import('./ArabicApp').then((m) => m.ArabicApp));
const EnglishApp = lazyNamed(() => import('./EnglishApp').then((m) => m.EnglishApp));
const Course = lazyNamed(() => import('./Course').then((m) => m.Course));
const ArCourse = lazyNamed(() => import('./ArCourse').then((m) => m.ArCourse));
const Health = lazyNamed(() => import('./Health').then((m) => m.Health));
const UmrahHub = lazyNamed(() => import('./UmrahHub').then((m) => m.UmrahHub));
const Videos = lazyNamed(() => import('./Videos').then((m) => m.Videos));
const SelfTest = lazyNamed(() => import('./SelfTest').then((m) => m.SelfTest));
const UmrahTest = lazyNamed(() => import('./UmrahTest').then((m) => m.UmrahTest));
const SalahTest = lazyNamed(() => import('./SalahTest').then((m) => m.SalahTest));
const KidsGames = lazyNamed(() => import('./KidsGames').then((m) => m.KidsGames));
const DuaApp = lazyNamed(() => import('./DuaPage').then((m) => m.DuaApp));
const JobsApp = lazyNamed(() => import('./JobsPage').then((m) => m.JobsApp));
const TibbApp = lazyNamed(() => import('./TibbPage').then((m) => m.TibbApp));
const NikahApp = lazyNamed(() => import('./NikahApp').then((m) => m.NikahApp));
const BusinessApp = lazyNamed(() => import('./BusinessPage').then((m) => m.BusinessApp));
import { lastRun, repeatIn } from '../selftest';
import { UMRAH_TEST, uTotal } from '../umrahTest';
import { RUNGS, SALAH_REPEAT, SALAH_TEST, rungOf } from '../salahTest';
import { daysBetween } from '../dates';
import { isCloud } from '../cloud';
import { catalog as catalogItems } from '../videos';
import { _t, _tj, isEn } from '../i18n';
import { MEANING } from '../meaning';
import { Meaning } from './Meaning';
import { dayPlan, markStarted, modeOfHabit, type PlanItem } from '../dayplan';
import { Azkar } from './Azkar';
import { activeQuits, cleanDays } from '../quit';
import { azkarNow, streak as azkarStreak } from '../azkar';
import { openSec, track } from '../usage';

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  suggestedId?: string;
  onSafar: () => void;
  onKhutba?: () => void;
  onHalal?: () => void;
  onRamadan: () => void;
  /** Opened from a goal: which practice, and for videos which course. */
  start?: { mode: string; ref?: string };
  umrah: UmrahApi;
  circle?: CircleApi;
  joined?: boolean;
  umrahStart?: HubTab;
  onQuit?: () => void;
  /** «Сервисы» (04.12.2026): the same screens, its own home with tiles. Without it this is «Развитие». */
  view?: 'services';
  /** The profile circle at the top right of the home screen. */
  avatar?: ReactNode;
  times?: DayTimes;
  onQibla?: (t?: 'qibla' | 'mosques') => void;
  onAsk?: (q?: string) => void;
  onDays?: () => void;
  umPinned?: boolean;
  umBadge?: number;
  onUmrah?: () => void;
  /** Switch between «Развитие» and «Сервисы». */
  onTab?: (t: 'practice' | 'services') => void;
}

type Mode = 'home' | 'games' | 'focus' | 'tasbih' | 'azkar' | 'quran' | 'books' | 'langs' | 'course' | 'course-ar' | 'health' | 'workout' | 'umrah' | 'food' | 'sadaqa' | 'videos' | 'body' | 'tests' | 'test-umrah' | 'test-salah' | 'nap' | 'sunnah' | 'basket' | 'meaning' | 'prayer' | 'svc' | 'mentor' | 'dua' | 'tibb' | 'jobs' | 'business' | 'nikah';

/** Memorising (hifz) habits: «Учить/выучить/заучивать суру», «повторять заученное», «хифз», memorise. */
const MEMO = /уч[иу]|выуч|заучи|наизусть|повтор|хифз|hifz|memori[sz]|learn|revis/;

export function Practice({ state, update, today, suggestedId, onSafar, onHalal, onKhutba, onRamadan, start, umrah, onQuit, circle, joined, umrahStart, view, avatar, times, onQibla, onAsk, umPinned, umBadge, onUmrah, onTab, onDays }: Props) {
  const [mode, setMode] = useState<Mode>((start?.mode as Mode) ?? 'home');
  const [sref, setSref] = useState<string | undefined>(start?.ref);
  // The service was opened from any place of the app: then its page takes a review (src/svcReviews.ts).
  useEffect(() => { const id = mode === 'langs' ? (sref === 'ar' ? 'arabic' : sref === 'en' ? 'english' : '') : mode === 'course-ar' ? 'arabic' : mode === 'course' ? 'english' : META[mode] ? mode : ''; if (id) { noteDid(id); track('services', `in_${id}`); } }, [mode, sref]);
  const backT = view === 'services' ? _t("← Сервисы") : _t("← Развитие");
  const active = state.habits.filter((h) => h.status === 'active');
  const [habitId, setHabitId] = useState<string>(suggestedId ?? active[0]?.id ?? '');
  /** The habit the person started on purpose (a «На сегодня» item), not just the suggestion of the day. */
  const [chosen, setChosen] = useState('');
  // The habit a practice offers to tick must belong to that practice (05.12.2026: the Quran offered «Английский 20 минут»).
  // The picked/suggested habit is kept only if it fits; otherwise the first fitting habit not yet done today; otherwise none.
  // The timer (focus) works for any habit, so it keeps the picked one.
  const habit = (() => {
    const picked = active.find((h) => h.id === habitId);
    if (mode === 'focus') return picked;
    const fam = (m: string | null) => (m === 'course' || m === 'course-ar' ? 'langs' : m);
    const want = fam(mode);
    // 06.12.2026: reading the Quran is not memorising it. «Учить суру…» is offered only when it was the item started
    // from «На сегодня»; a plain read never ticks a memorising habit on its own.
    // 10.12.2026: the same for «Смысл одного аята…» (studying a meaning is not reading through a surah).
    const fits = (h: Habit) => fam(modeOfHabit(h, state)) === want && (want !== 'quran' || h.id === chosen || !(MEMO.test(h.action.toLowerCase()) || MEANING.test(h.action.toLowerCase())));
    if (picked && fits(picked)) return picked;
    const all = active.filter(fits);
    return all.find((h) => state.log[today]?.[h.id] !== 'done') ?? all[0];
  })();
  const markHabit = (m: Mark) => { track(mode === 'home' ? 'practice' : mode, 'finish'); if (habit) update((s) => setMark(s, today, habit.id, m)); };
  const [editFav, setEditFav] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [uStart, setUStart] = useState<HubTab | undefined>();
  const [vref, setVref] = useState<string | undefined>(start?.mode === 'videos' ? start.ref : undefined);
  const [vcat, setVcat] = useState<'lang' | undefined>();

  // Opening a section greets once a day with one fitting ayah or hadith (the sections are full-screen sheets).
  const OPEN: Partial<Record<Mode, Trigger>> = { quran: 'quran_open', langs: 'langs_open', books: 'books_open', health: 'health_open', sadaqa: 'sadaqa_open', umrah: 'umrah_open' };
  useEffect(() => { openSec(mode === 'home' ? 'practice' : mode); const t = OPEN[mode]; if (t) say(t); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once: «Сунна-намазы» joins a custom «Мои практики» list if there is room.
  useEffect(() => {
    if (state.sunnahFav) return;
    update((s) => {
      const f = s.practiceFav;
      return { ...s, sunnahFav: true, ...(f && !f.includes('sunnah') && f.length < FAV_MAX ? { practiceFav: ['sunnah', ...f] } : {}) };
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Once (13.12.2026): «Развитие» keeps 4 practices; the old pinned ones that became store services move to «Мои сервисы».
  useEffect(() => {
    if (state.devSvcMig) return;
    update((s) => {
      const MAP: Record<string, string> = { azkar: 'azkar', tasbih: 'tasbih', focus: 'focus', quit: 'quit', sadaqa: 'sadaqa', basket: 'basket', halal: 'halal', safar: 'safar', umrah: 'umrah', khutba: 'khutba', body: 'workout', tests: 'tests', langs: s.course && !s.courseAr ? 'english' : 'arabic' };
      const moved = (s.practiceFav ?? []).map((id) => MAP[id]).filter(Boolean);
      return { ...s, devSvcMig: true, devSvc: [...new Set([...(s.devSvc ?? []), ...moved])] };
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [svcOpen, setSvcOpen] = useState<string | undefined>();
  /** The surah the Arabic app asked to open («Открыть суру в Коране»). */
  const [qSurah, setQSurah] = useState<number | undefined>();
  const svcMode = (m: SvcMode, r?: string) => { setSref(r); setUStart(undefined); if (m === 'videos') { setVref(r); setVcat(undefined); } setMode(m as Mode); };
  if (mode === 'prayer' && times) return <PrayerTimes state={state} times={times} back={backT} onBack={() => setMode('home')} />;
  if (mode === 'svc') return <Services state={state} update={update} today={today} times={times} avatar={avatar} umPinned={umPinned} umBadge={umBadge} onUmrah={onUmrah} openId={svcOpen}
    onMode={svcMode} onSafar={onSafar} onHalal={onHalal} onKhutba={onKhutba} onRamadan={onRamadan} onQibla={onQibla} onAsk={onAsk} onQuit={onQuit} onDays={onDays} onGrowth={() => setMode('home')} />;
  if (mode === 'mentor') return <Mentor state={state} update={update} today={today} times={(times ?? null) as unknown as Record<string, Date> | null} back={backT} onExit={() => setMode('home')} />;
  if (mode === 'focus') return <Focus habitName={habit?.action} onExit={() => setMode('home')} onFinish={markHabit} />;
  if (mode === 'meaning') return <Meaning state={state} update={update} habit={habit} onAsk={onAsk} onExit={() => setMode('home')} onFinish={markHabit} />;
  if (mode === 'quran') return <Quran state={state} update={update} habitName={habit?.action} startSurah={qSurah ?? (start?.mode === 'quran' && start.ref ? Number(start.ref) : undefined)} onExit={() => setMode('home')} onFinish={markHabit} />;
  // The whole course with all days, opened from «Языки» → «Все 30 уроков»: back goes to «Языки».
  if (mode === 'course') return <Course state={state} update={update} habitName={habit?.action} onExit={() => { setSref('en'); setMode('langs'); }} onFinish={(m) => { markHabit(m); setSref('en'); setMode('langs'); }} />;
  if (mode === 'course-ar') return <ArCourse state={state} update={update} habitName={habit?.action} onExit={() => { setSref('ar'); setMode('langs'); }} onFinish={(m) => { markHabit(m); setSref('ar'); setMode('langs'); }} />;
  // 13.12.2026: Arabic is its own app (Сегодня · Путь · Слова · Коран); «Языки» keeps English and the word-card languages.
  if (mode === 'langs' && sref === 'ar') return <ArabicApp state={state} update={update} today={today} habitName={habit?.action} onExit={() => { setSref(undefined); setMode('home'); }} onFinish={markHabit} onQuran={(n) => { setQSurah(n); setMode('quran'); }} onMentor={() => setMode('mentor')} />;
  if (mode === 'langs' && sref === 'en') return <EnglishApp state={state} update={update} today={today} habitName={habit?.action} onExit={() => { setSref(undefined); setMode('home'); }} onFinish={markHabit} onMentor={() => setMode('mentor')} />;
  if (mode === 'langs') return <Languages state={state} update={update} habitName={habit?.action} initial={sref === 'ar' || sref === 'en' ? sref : undefined} onArabic={() => setSref('ar')} onEnglish={() => setSref('en')} onExit={() => { setSref(undefined); setMode('home'); }} onFinish={markHabit} onCourse={() => setMode('course')} onCourseAr={() => setMode('course-ar')} onVideos={() => { setVref(undefined); setVcat('lang'); setMode('videos'); }} />;
  // 13.12.2026: «Книги с ИИ» is its own app (Сегодня · Полка · Память · Спросить).
  if (mode === 'books') return <BooksApp state={state} update={update} today={today} habitName={habit?.action} onExit={() => setMode('home')} onFinish={markHabit} onMentor={() => setMode('mentor')} />;
  if (mode === 'health') return <Health state={state} update={update} today={today} habitName={habit?.action} onExit={() => setMode('home')} onFinish={markHabit} />;
  if (mode === 'sadaqa') return <Sadaqa state={state} update={update} today={today} startSub={sref === 'gift' || sref === 'zakat' ? sref : undefined} onExit={() => setMode('home')} />;
  if (mode === 'basket') return <Basket state={state} update={update} today={today} onExit={() => setMode('home')} joinCode={start?.mode === 'basket' ? start.ref : undefined} />;
  if (mode === 'workout') return <WorkoutApp state={state} update={update} today={today} habitName={habit?.action} onExit={() => setMode('home')} onMentor={() => setMode('mentor')} onFinish={markHabit} />;
  if (mode === 'food') return <FoodApp state={state} update={update} today={today} onExit={() => setMode('home')} onMentor={() => setMode('mentor')} onBasket={() => setMode('basket')} />;
  if (mode === 'umrah') return <UmrahHub state={state} update={update} today={today} api={umrah} nameOf={(id) => umrah.names[id] || _t("Участник")} circle={circle} joined={joined} start={uStart ?? umrahStart} backLabel={view === 'services' ? _t("Сервисы") : _t("Развитие")} onExit={() => setMode('home')} />;
  if (mode === 'videos') return <Videos state={state} update={update} habitName={habit?.action} open={vref} cat={vcat} onExit={() => { if (vcat === 'lang') { setVcat(undefined); setMode('langs'); } else setMode('home'); }} onFinish={markHabit} />;
  if (mode === 'body') return (
    <div className="page">
      <button type="button" className="link-btn pro-back" onClick={() => setMode('home')}><IcT t={backT} /></button>
      <h1 className="page-h">{_t("Тело")}</h1>
      <p className="page-sub">{_t("Тело — аманат. Немного каждый день.")}</p>
      <div className="pgrp">
        <button type="button" className="prow" onClick={() => setMode('health')}><PIcon k="leaf" /><span><b>{_t("Здоровье")}</b><small>{_t("Вода {0}/{1} · сон, тренировки, посты", health(state).water[today] ?? 0, health(state).waterGoal)}</small></span><em>›</em></button>
        <button type="button" className="prow" onClick={() => setMode('food')}><PIcon k="apple" /><span><b>{_t("Питание")}</b><small>{(() => { const n = Object.keys(foodOf(state).meals[today] ?? {}).length; return n ? _t("Сегодня отмечено {0} из 3", n) : _t("Правило трети, сунна, чистые дни"); })()}</small></span><em>›</em></button>
      </div>
    </div>
  );
  if (mode === 'test-umrah') return <UmrahTest state={state} update={update} today={today} onExit={() => setMode('home')} onUmrah={() => { setUStart('heart'); setMode('umrah'); }} />;
  if (mode === 'test-salah') return <SalahTest state={state} update={update} today={today} onExit={() => setMode('home')} onOpen={(m) => setMode(m)} />;
  if (mode === 'tests') return <SelfTest state={state} update={update} today={today} onExit={() => setMode('home')} />;
  if (mode === 'azkar') return <Azkar state={state} update={update} today={today} onExit={() => setMode('home')} />;
  if (mode === 'dua') return <DuaApp back={backT} onExit={() => setMode('home')} onAzkar={() => setMode('azkar')} />;
  if (mode === 'jobs') return <JobsApp back={backT} onExit={() => setMode('home')} state={state} update={update} />;
  if (mode === 'tibb') return <TibbApp back={backT} onExit={() => setMode('home')} state={state} update={update} onAsk={onAsk} />;
  if (mode === 'business') return <BusinessApp back={backT} onExit={() => setMode('home')} state={state} update={update} onAsk={onAsk} onMentor={() => setMode('mentor')} k={start?.mode === 'business' ? start.ref : undefined} />;
  if (mode === 'nikah') return <NikahApp onExit={() => setMode('home')} state={state} />; // on a computer: the menu and the prayers stay beside it
  if (mode === 'games') return <KidsGames auto={sref === 'play'} back={backT} onExit={() => setMode('home')} />;
  if (mode === 'nap') return <MamaNap state={state} update={update} today={today} onExit={() => setMode('home')} onOpen={(m) => setMode(m)} />;
  if (mode === 'sunnah') return <SunnahPage state={state} update={update} today={today} onExit={() => setMode('home')} />;
  if (mode === 'tasbih') return <Tasbih onExit={() => setMode('home')} onFinish={() => markHabit('done')} habitName={habit?.action} />;

  if (view === 'services') return (
    <Services state={state} update={update} today={today} times={times} avatar={avatar} umPinned={umPinned} umBadge={umBadge} onUmrah={onUmrah}
      onMode={svcMode} onSafar={onSafar} onHalal={onHalal} onKhutba={onKhutba} onRamadan={onRamadan} onQibla={onQibla} onAsk={onAsk} onQuit={onQuit} onDays={onDays} onGrowth={onTab ? () => onTab('practice') : undefined} />
  );

  // ---- home: «Сейчас», favourites, groups ----
  const due = state.langs?.current ? (state.langs.decks[state.langs.current] ?? []).filter((c) => c.due <= today).length : 0;
  const vs = state.videos;
  const vidDone = vs ? Object.values(vs.pos).filter((p) => p.done).length : 0;
  const rDay = ramadanDay(today);
  const rm = ramadanMonth(today);
  const rLeft = debt(ramadanOf(state)).left;
  const sq = sadaqaOf(state); const sqN = sadaqaStreak(sq, today); const sqToday = sq.days[today];

  const az = azkarNow(state, today);
  const azN = azkarStreak(state, today, az.part);
  const P: Record<string, Item> = {
    quran: { ic: 'book', title: _t("Коран"), sub: state.quran ? _t("Сура {0}, аят {1}", state.quran.surah, state.quran.ayah) : _t("Текст и перевод смыслов, закладка"), pct: state.quran ? state.quran.surah / 114 : undefined, open: () => setMode('quran') },
    azkar: { ic: az.part === 'm' ? 'sun' : 'moon', title: _t("Азкары"), sub: az.done ? (az.part === 'm' ? _t("Утренние прочитаны ✓") : _t("Вечерние прочитаны ✓")) + (azN > 1 ? _t(" · серия {0}", azN) : '') : az.line, open: () => setMode('azkar') },
    sunnah: { ic: 'arch', title: _t("Сунна-намазы"), sub: sunnahSub(state, today), open: () => setMode('sunnah') },
    tasbih: { ic: 'beads', title: _t("Тасбих"), sub: _t("33 · 33 · 34 после намаза"), open: () => setMode('tasbih') },
    sadaqa: { ic: 'heart', title: _t("Садака"), sub: sqToday?.money || sqToday?.deed ? _t("Сегодня есть ✓ · серия {0}", sqN) : sqN ? _t("Серия {0} · доброе дело дня ждёт", sqN) : _t("Каждый день понемногу, в тайне"), open: () => setMode('sadaqa') },
    ...(isCloud ? { videos: { ic: 'play', title: _t("Курсы"), sub: vidDone ? _t("Пройдено уроков: {0}", vidDone) : _t("Уроки, практика, тесты и сертификат"), open: () => setMode('videos') } } : {}),
    books: { ic: 'books', title: _t("Книги"), sub: state.books?.length ? _t("На полке: {0}", state.books.length) : _t("Свои книги и пересказы ИИ"), open: () => setMode('books') },
    langs: (() => {
      const l = state.langs?.current === 'en' && state.course ? 'en' : state.langs?.current === 'ar' && state.courseAr ? 'ar' : state.courseAr ? 'ar' : state.course ? 'en' : null;
      const c = l === 'ar' ? state.courseAr : l === 'en' ? state.course : undefined;
      const rep = due ? _t(" · {0} к повторению", due) : '';
      const sub = c ? (l === 'ar' ? _t("Арабский: день {0}{1}", c.day + 1, rep) : _t("Английский: день {0}{1}", c.day + 1, rep)) : due ? _t("{0} карточек к повторению", due) : isEn ? _t("Арабский по дням, карточки слов") : _t("Арабский и английский по дням, карточки слов");
      return { ic: 'lang', badge: due, title: _t("Языки"), sub, pct: c ? c.done.length / 30 : undefined, open: () => setMode('langs') };
    })(),
    body: { ic: 'leaf', title: _t("Здоровье и питание"), sub: _t("Вода {0}/{1} · еда {2} из 3 · сон, посты", health(state).water[today] ?? 0, health(state).waterGoal, Object.keys(foodOf(state).meals[today] ?? {}).length), open: () => setMode('food') },
    ...(mamaOf(state) ? { nap: { ic: 'moon', title: _t("Пока малыш спит"), sub: (() => { const n = state.sis?.nap?.[today]?.length ?? 0; return n ? _tj("Сегодня сделано: {0}", n) : _t("Дуа, аят, тасбих: по 1–3 минуты"); })(), open: () => setMode('nap') } } : {}),
    basket: { ic: 'cart', title: _t("Корзина"), sub: (() => { const b = basketOf(state); if (b.trip) return _tj("Идёт поход: {0} из {1}", money(tripSums(b.trip.items).total, b.cur), money(b.trip.budget, b.cur)); const n = b.list.filter((x) => !x.got).length; return n ? _tj("В списке {0} · покупки с бюджетом", n) : _t("Покупки с бюджетом: сколько выйдет на кассе"); })(), open: () => setMode('basket') },
    focus: { ic: 'timer', title: _t("Фокус-таймер"), sub: _t("Засечь время на любое дело"), open: () => setMode('focus') },
    umrah: { ic: 'kaaba', title: _t("Умра"), sub: state.umrah?.prep?.length || state.umrah?.ready ? _t("Готовность {0}%", umrahReady(state)) : _t("Обряды со счётчиком, подготовка, дуа"), open: () => setMode('umrah') },
    quit: { ic: 'shield', title: _t("Хочу оставить"), sub: (() => { const a = activeQuits(state); return a.length ? a.map((q) => _t("{0}: {1} дн.", q.what, cleanDays(q, today))).join(' · ') : _t("Оставить вредную привычку, тайно"); })(), open: () => onQuit?.() },
    tests: { ic: 'test', title: _t("Тест: что мне даётся труднее"), sub: (() => { const r = lastRun(state); if (!r) return _t("3 минуты · сильная сторона и план на месяц"); const l = repeatIn(r, today); return l <= 0 ? _t("Прошло 30 дней: пора пройти снова") : _t("Пройден {0} · повтор через {1} дн.", r.day.slice(8, 10) + '.' + r.day.slice(5, 7), l); })(), open: () => setMode('tests') },
    testUmrah: { ic: 'test', title: _t("Тест: готовность к умре"), sub: (() => { const r = lastRun(state, UMRAH_TEST); if (!r) return _t("3 минуты · что осталось сделать до поездки"); const l = repeatIn(r, today); return l <= 0 ? _tj("{0} из 24 · пора пройти снова", uTotal(r.a)) : _tj("{0} из 24 · повтор через {1} дн.", uTotal(r.a), l); })(), open: () => setMode('test-umrah') },
    testSalah: { ic: 'test', title: _t("Тест: намаз и Коран"), sub: (() => { const r = lastRun(state, SALAH_TEST); if (!r) return _t("2 минуты · твоя ступенька и следующий шаг"); const st = RUNGS[rungOf(r.a) - 1].title; const l = SALAH_REPEAT - daysBetween(r.day, today); return l <= 0 ? _tj("Ступень «{0}» · пора пройти снова", st) : _tj("Ступень «{0}» · повтор через {1} дн.", st, l); })(), open: () => setMode('test-salah') },
    khutba: { ic: 'lang', title: _t("Перевод хутбы"), sub: _t("Хутба и уроки на арабском или турецком, текстом"), open: () => onKhutba?.() },
    halal: { ic: 'scan', title: _t("Халяль-сканер"), sub: (() => { const h = halalHistory(); const m = h.filter((x) => x.v === 'green' && mineHalal(x.code)).length; return h.length ? (m ? _tj("Проверено {0} · {1} отмечено тобой", h.length, m) : _tj("Проверено товаров: {0}", h.length)) : _t("Штрихкод в магазине: есть ли запрещённое"); })(), open: () => onHalal?.() },
    safar: { ic: 'compass', title: _t("Сафар"), sub: state.trip ? _t("Поездка: {0}", state.trip.place) : _t("Поездка, кибла, дуа путника"), open: onSafar },
  };

  // «Сейчас»: what fits this time of day.
  const h = new Date().getHours();
  const part = h >= 4 && h < 11 ? _t("утро") : h < 17 && h >= 11 ? _t("день") : h >= 17 ? _t("вечер") : _t("ночь");
  type Now = { title: string; sub: string; btn: string; go: () => void; short: string };
  const cand: Record<string, Now | null> = {
    ramadan: rDay ? { title: _t("Рамадан, день {0}", rDay), sub: _t("Пост, хатм, ночи"), btn: _t("Открыть"), go: onRamadan, short: _t("Рамадан") } : null,
    video: vs?.last ? { title: _t("Продолжить курс"), sub: (() => { const it = [...vs.mine, ...catalogItems()].find((x) => x.id === vs.last!.item); return it ? it.title : _t("С того места, где остановился"); })(), btn: _t("▶ Продолжить"), go: () => setMode('videos'), short: _t("Курс") } : null,
    quran: { title: state.quran ? _t("Коран: сура {0}, аят {1}", state.quran.surah, state.quran.ayah) : _t("Коран: несколько аятов"), sub: state.quran ? _t("С закладки, с переводом смыслов") : _t("Начни с суры Аль-Фатиха"), btn: _t("Читать"), go: () => setMode('quran'), short: _t("Коран") },
    azkar: az.live && !az.done ? { title: az.part === 'm' ? _t("Утренние азкары") : _t("Вечерние азкары"), sub: az.line, btn: _t("Начать"), go: () => setMode('azkar'), short: _t("Азкары") } : null,
    tasbih: { title: _t("Тасбих после намаза"), sub: _t("СубханаЛлах 33 · Альхамдулиллях 33 · Аллаху акбар 34"), btn: _t("Начать"), go: () => setMode('tasbih'), short: _t("Тасбих 33·33·34") },
    // One «Занятие на сегодня» for languages (05.12.2026): review + lesson in one stream, not three separate hints.
    langs: (() => {
      const l = state.langs?.current === 'en' && state.course ? 'en' : state.courseAr ? 'ar' : state.course ? 'en' : null;
      const c = l === 'ar' ? state.courseAr : l === 'en' ? state.course : undefined;
      if (l && c && !state.langs?.days?.[l]?.includes(today) && c.done.length < 30)
        return { title: _t("Занятие на сегодня: {0}", l === 'ar' ? _t("арабский") : _t("английский")), sub: _tj("День {0}{1} · ≈ 12 минут", c.day + 1, due ? _t(", повтор {0} слов", Math.min(due, 10)) : ''), btn: _t("Начать"), go: () => { setSref(l); setMode('langs'); }, short: l === 'ar' ? _t("Арабский") : _t("Английский") };
      return due ? { title: _t("Повтори слова: {0}", due), sub: _t("Пара минут на карточки"), btn: _t("Повторить"), go: () => setMode('langs'), short: _t("Слова") } : null;
    })(),
  };
  const order = part === _t("утро") ? ['ramadan', 'azkar', 'quran', 'tasbih', 'langs'] : part === _t("день") ? ['ramadan', 'azkar', 'langs', 'video', 'quran'] : part === _t("вечер") ? ['ramadan', 'azkar', 'video', 'quran', 'tasbih'] : ['ramadan', 'azkar', 'tasbih', 'quran'];
  const picks = order.map((k) => cand[k]).filter(Boolean) as Now[];
  const now = picks[0];

  // «На сегодня»: start opens the practice (and remembers it was started); «2 минуты» also ticks the habit's minimum.
  const plan = dayPlan(state, today);
  const go = (it: PlanItem, min?: boolean) => {
    update((s) => { const x = markStarted(s, today, it.key); return min && it.habitId ? setMark(x, today, it.habitId, 'min') : x; });
    if (it.habitId) { setHabitId(it.habitId); setChosen(it.habitId); }
    setVref(it.ref);
    setMode(it.mode === 'focus' ? 'focus' : it.mode);
  };

  const season = rDay || (rm.state === 'next' && rm.daysTo <= 30);

  // «Сейчас»: the first thing planned for today that is not started yet; with nothing planned, what fits this time of day.
  const all = dayPlan(state, today, true);
  const hero = plan[0];
  const rest = all.filter((x) => x.key !== hero?.key);
  const restOpen = rest.filter((x) => !x.done);

  const nowTitle = hero ? hero.title : now?.title;
  const nowSub = hero ? hero.sub : now?.sub;

  // «Мои сервисы» (13.12.2026): what the person added from the store, opened as the store allows.
  const tiles = buildTiles({ state, today, times, umPinned, umBadge, onMode: svcMode, onPrayer: () => setMode('prayer'), onSafar, onHalal, onKhutba, onRamadan, onQibla, onUmrah, onQuit });
  const myIds = (state.devSvc ?? []).filter((id) => tiles[id]);
  const openSvc = (id: string) => {
    const a = access(id);
    if (a === 'locked') { setSvcOpen(id); setMode('svc'); return; }
    if (a === 'trial-new') startTrial(id);
    track('practice', `svc_${id}`); noteUse(id); window.scrollTo(0, 0); tiles[id].open();
  };

  return (
    <div className="page">
      <div className="svt-hrow"><h1 className="page-h">{_t("Развитие")}</h1>{avatar}</div>
      <Hint id="growth" />

      {(hero || now) && (
        <div className="pnow slim">
          <div className="pnow-line">
            <span className="pnow-tx">
              <small>{_tj("Сейчас · {0}", part)}</small>
              <b>{nowTitle}</b>
              {nowSub && <span>{nowSub}</span>}
            </span>
            <button type="button" className="pnow-go" onClick={() => (hero ? go(hero) : now!.go())}>{hero ? _t("Начать") : now!.btn}</button>
          </div>
          {restOpen.length > 0 && (
            <button type="button" className="pnow-toggle" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
              {moreOpen ? _t("Свернуть ˄") : _tj("Ещё на сегодня: {0} ˅", restOpen.length)}
            </button>
          )}
          {moreOpen && restOpen.length > 0 && (
            <div className="pnow-more">
              {restOpen.map((it) => (
                <button key={it.key} type="button" className="pnow-it" onClick={() => go(it)}>
                  <PIcon k={MODE_IC[it.mode] ?? 'book'} /><span>{it.title}{it.min ? <small>{_tj(" · минимум: {0}", it.min)}</small> : null}</span><em>›</em>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {season && (
        <button type="button" className="pseason" onClick={onRamadan}>
          <PIcon k="moon" />
          <span><b>{rDay ? _t("Рамадан, день {0} из {1}", rDay, rm.days.length) : _t("Рамадан через {0} {1}", rm.daysTo, rm.daysTo === 1 ? _t("день") : rm.daysTo < 5 ? _t("дня") : _t("дней"))}</b>
          <small>{rDay ? (ramadanOf(state).fasts[today] === 'fast' ? _t("Пост сегодня отмечен ✓ · хатм, ночи") : _t("Пост, хатм, последние ночи")) : _t("Подготовка: {0}план хатма, привычки на месяц", rLeft ? _t("долг {0} дн., ", rLeft) : '')}</small></span><em>›</em>
        </button>
      )}

      <div className="pgl dv-lbl"><span>{_t("Мои практики")}</span></div>
      <div className="dv-grid">{DEV_IDS.filter((id) => P[id]).map((id) => { const it = P[id]; return (
        <button key={id} type="button" className="dv-card" onClick={it.open}>
          <SvcIcon k={DEV_IC[id] ?? id} size={40} />
          <b>{it.title}</b>
          <small>{it.sub}</small>
          {it.pct !== undefined && <i className="pmy-bar"><i style={{ width: `${Math.max(3, Math.min(100, Math.round(it.pct * 100)))}%` }} /></i>}
        </button>
      ); })}</div>

      <div className="pgl dv-lbl"><span>{_t("Мои сервисы")}</span>{myIds.length > 0 && <button type="button" className="link-btn" onClick={() => setEditFav(!editFav)}>{editFav ? _t("Готово") : _t("Изменить")}</button>}</div>
      {myIds.length > 0
        ? <div className="dv-list">{myIds.map((id) => { const t = tiles[id]; return (
          <div key={id} className="svs-row" role="button" tabIndex={0} onClick={() => (editFav ? undefined : openSvc(id))} onKeyDown={(e) => { if (e.key === 'Enter' && !editFav) openSvc(id); }}>
            <SvcIcon k={ik(id)} size={44} />
            <span className="svs-rt"><b>{t.title}</b><small>{t.live || t.sub}</small></span>
            {editFav
              ? <button type="button" className="dv-x" aria-label={_t("Убрать")} onClick={(e) => { e.stopPropagation(); update((s) => ({ ...s, devSvc: (s.devSvc ?? []).filter((x) => x !== id) })); }}>✕</button>
              : <button type="button" className="svs-open" onClick={(e) => { e.stopPropagation(); openSvc(id); }}>{VERB[id === 'arabic' || id === 'english' ? 'langs' : id]?.() ?? _t("Открыть")}</button>}
          </div>
        ); })}</div>
        : <p className="tiny">{_t("Добавь сюда сервисы, которыми пользуешься каждый день: азкары, арабский, тренировки. Они встанут рядом с практиками.")}</p>}
      <button type="button" className="dv-addm" onClick={() => onTab?.('services')}>{_t("＋ Добавить из «Сервисов»")}</button>
    </div>
  );
}

/** «Развитие» since 13.12.2026: these 4 practices; everything else lives in «Сервисы». */
// «Пока малыш спит» (sisters with a baby) stays as a 5th card when it is on.
const DEV_IDS = ['quran', 'sunnah', 'books', 'videos', 'nap'];
const DEV_IC: Record<string, string> = { videos: 'courses', nap: 'ramadan' };

const FAV_MAX = 6;
/** The button on a «Мои практики» row. */
const VERB: Record<string, () => string> = {
  sunnah: () => _t("Отметить"), quran: () => _t("Читать"), azkar: () => _t("Читать"), tasbih: () => _t("Счёт"), sadaqa: () => _t("Открыть"), videos: () => _t("Дальше"), books: () => _t("Читать"),
  langs: () => _t("Учить"), khutba: () => _t("Слушать"), body: () => _t("Открыть"), basket: () => _t("Открыть"), halal: () => _t("Сканировать"), focus: () => _t("Старт"), quit: () => _t("Открыть"),
  tests: () => _t("Пройти"), testUmrah: () => _t("Пройти"), testSalah: () => _t("Пройти"), umrah: () => _t("Открыть"), safar: () => _t("Открыть"),
};

const MODE_IC: Record<string, string> = { tests: 'test', azkar: 'sun', quran: 'book', videos: 'play', course: 'lang', 'course-ar': 'lang', langs: 'lang', books: 'books', tasbih: 'beads', health: 'leaf', umrah: 'kaaba', focus: 'timer', meaning: 'book' };

type Item = { ic: string; title: string; sub: string; pct?: number; badge?: number; open: () => void };

const PRESETS = [10, 15, 25, 45, 60];

function Focus({ habitName, onExit, onFinish }: { habitName?: string; onExit: () => void; onFinish: (m: Mark) => void }) {
  const [total, setTotal] = useState(() => { try { const v = Number(localStorage.getItem('qadam.focusMin')); return v >= 1 && v <= 240 ? v * 60 : 25 * 60; } catch { return 25 * 60; } });
  const [custom, setCustom] = useState(() => !PRESETS.includes(total / 60));
  const setMin = (m: number) => {
    const v = Math.min(240, Math.max(1, Math.round(m) || 1));
    setTotal(v * 60);
    try { localStorage.setItem('qadam.focusMin', String(v)); } catch { /* ignore */ }
  };
  const [left, setLeft] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState<null | 'full' | 'early'>(null);
  const endAt = useRef(0);

  useEffect(() => {
    if (left === null || paused || done) return;
    const t = setInterval(() => {
      const l = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setDone('full');
        try { navigator.vibrate?.([200, 100, 200]); } catch { /* ignore */ }
      }
    }, 250);
    return () => clearInterval(t);
  }, [left === null, paused, done]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { endAt.current = Date.now() + total * 1000; setLeft(total); };
  const togglePause = () => {
    if (left === null) return;
    if (paused) endAt.current = Date.now() + left * 1000;
    setPaused(!paused);
  };
  const mm = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const C = 2 * Math.PI * 110;
  const shown = left ?? total;

  return (
    <div className="sess">
      <div className="sess-top">
        <button type="button" className="icon-btn light" onClick={onExit} aria-label={_t("Выйти")}><Ic e="✕" /></button>
        <div><b>{habitName ?? _t("Фокус")}</b><small>{_t("Телефон в сторону. Только это дело.")}</small></div>
      </div>
      <div className="dial">
        <svg viewBox="0 0 240 240">
          <circle cx="120" cy="120" r="110" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
          <circle cx="120" cy="120" r="110" fill="none" stroke="var(--gold)" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - shown / total)} transform="rotate(-90 120 120)" />
        </svg>
        <span>{mm(shown)}</span>
      </div>
      {left === null ? (
        <>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p} type="button" aria-pressed={!custom && total === p * 60} onClick={() => { setCustom(false); setMin(p); }}>{_tj("{0} мин", p)}</button>
            ))}
            <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>{_t("Своё")}</button>
          </div>
          {custom && (
            <div className="custom-min">
              <button type="button" onClick={() => setMin(total / 60 - 5)} aria-label={_t("Меньше на 5 минут")}>−5</button>
              <button type="button" onClick={() => setMin(total / 60 - 1)} aria-label={_t("Меньше на минуту")}>−1</button>
              <label><input type="number" inputMode="numeric" min={1} max={240} value={total / 60} onChange={(e) => setMin(Number(e.target.value))} aria-label={_t("Минуты")} />{_t(" мин")}</label>
              <button type="button" onClick={() => setMin(total / 60 + 1)} aria-label={_t("Больше на минуту")}>+1</button>
              <button type="button" onClick={() => setMin(total / 60 + 5)} aria-label={_t("Больше на 5 минут")}>+5</button>
            </div>
          )}
          <button type="button" className="gold-btn" onClick={start}>{_t("Начать")}</button>
        </>
      ) : done ? (
        <div className="finish">
          <b>{done === 'full' ? _t("Готово, машаАллах") : _t("Остановлено раньше")}</b>
          <p>{habitName ? _t("Как отметить привычку?") : _t("Сессия завершена.")}</p>
          {habitName ? (
            <div className="row2">
              <button type="button" onClick={() => { onFinish('min'); onExit(); }}>{_t("Минимум")}</button>
              <button type="button" className="gold-btn" onClick={() => { onFinish('done'); onExit(); }}>{_t("Сделано")}</button>
            </div>
          ) : (
            <button type="button" className="gold-btn" onClick={onExit}>{_t("Закрыть")}</button>
          )}
        </div>
      ) : (
        <div className="row2">
          <button type="button" onClick={togglePause}>{paused ? _t("Продолжить") : _t("Пауза")}</button>
          <button type="button" className="gold-btn" onClick={() => setDone('early')}>{_t("Закончить")}</button>
        </div>
      )}
    </div>
  );
}

const DHIKR = [
  { ar: 'سُبْحَانَ ٱللَّٰهِ', ru: _t("СубханАллах"), n: 33 },
  { ar: 'ٱلْحَمْدُ لِلَّٰهِ', ru: _t("Альхамдулиллях"), n: 33 },
  { ar: 'ٱللَّٰهُ أَكْبَرُ', ru: _t("Аллаху акбар"), n: 34 },
];

function Tasbih({ onExit, onFinish, habitName }: { onExit: () => void; onFinish: () => void; habitName?: string }) {
  const [count, setCount] = useState(0);
  let rest = count;
  let step = 0;
  while (step < DHIKR.length - 1 && rest >= DHIKR[step].n) { rest -= DHIKR[step].n; step++; }
  const all = count >= 100;
  const cur = DHIKR[step];

  const tap = () => {
    if (all) return;
    const next = count + 1;
    setCount(next);
    track('tasbih', 'count');
    try { navigator.vibrate?.(next === 33 || next === 66 || next === 100 ? 120 : 15); } catch { /* ignore */ }
  };

  return (
    <div className="sess">
      <div className="sess-top">
        <button type="button" className="icon-btn light" onClick={onExit} aria-label={_t("Выйти")}><Ic e="✕" /></button>
        <div><b>{_t("Тасбих")}</b><small>{_t("Нажимай в любом месте круга")}</small></div>
      </div>
      <button type="button" className="tasbih" onClick={tap} aria-label={_t("Плюс один")}>
        <span className="ar-big">{all ? 'لَا إِلَٰهَ إِلَّا ٱللَّٰهُ' : cur.ar}</span>
        <span className="tr">{all ? _t("Ля иляха илляЛлах") : cur.ru}</span>
        <span className="cnt">{all ? '100' : `${Math.min(rest, cur.n)} / ${cur.n}`}</span>
      </button>
      <div className="dots3">
        {DHIKR.map((d, i) => (
          <i key={d.ru} data-on={i < step || all ? 'done' : i === step ? 'now' : ''} />
        ))}
      </div>
      {all ? (
        <div className="row2">
          <button type="button" onClick={() => setCount(0)}>{_t("Заново")}</button>
          <button type="button" className="gold-btn" onClick={() => { say('tasbih_done'); if (habitName) onFinish(); onExit(); }}>
            {habitName ? _t("Отметить привычку") : _t("Готово")}
          </button>
        </div>
      ) : (
        <div className="row2">
          <button type="button" onClick={() => setCount(0)}>{_t("Сбросить")}</button>
          <button type="button" onClick={() => setCount(Math.max(0, count - 1))}>−1</button>
        </div>
      )}
    </div>
  );
}
