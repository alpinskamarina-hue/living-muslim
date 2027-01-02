// 28.12.2026 (mockup services-reviews/people): «Чаще всего открывают», how many people use a service (SvcPeople.tsx, src/svcPeople.ts).
// 28.12.2026 (mockup services-reviews approved by Ильгиз): five shelves instead of one long list, ratings and reviews on
// the page of a service (SvcReviews.tsx, src/svcReviews.ts).
// 13.12.2026 (mockup approved by Ильгиз): the tab is a store of mini-apps: search, a page per service with «Добавить в Развитие», premium services 3 days free then a plan (svcStore.ts).
// The «Сервисы» tab (mockup approved 04.12.2026): every everyday tool as a tile, by group, each with ↗ to send it
// to a friend (the friend opens it at living-muslim.app/… without signing in). «Развитие» keeps what makes you grow.
// The screens themselves are the same ones as before: Practice opens them (sadaqa, basket, food, workouts, umrah),
// App opens the full-screen ones (qibla, safar, halal, khutba, Ramadan, assistant).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { askAbout, askedNo, noteDid, useSvcStats } from '../svcReviews';
import { useSvcPeople } from '../svcPeople';
import { PickStars, SvcReviewsBox } from './SvcReviews';
import { SvcFacts, SvcLine, Why } from './SvcPeople';
import { gameTag, GameTop } from './GameShop';
import { SvcCovers, SvcTop } from './SvcShop';
import { SHOP, takeSvc } from '../svcShop';
import { CryptoPay, NoPay } from './CryptoPay';
import { useCryptoOk } from '../region';
import { DaysStrip, SpendDays } from './Rewards';
import type { CryptoOrder } from '../cryptoPay';
import type { AppState } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import { DAY_TIMES, type DayTimes } from '../prayer';
import { hhmm } from '../dates';
import { LANG, _t, _tj, durL, isEn, nw } from '../i18n';
import { PIcon } from './PIcon';
import { SvcIcon } from './SvcIcon';
import { Hint } from './Guide';
import { Ic, IcT } from './LIcon';
import { ShareBtn, SvcShare, Niyyah, ShareIc, type ShareSpec } from './SvcShare';
import { arabicSpec, duaSpec, englishSpec, foodSpec, gamesSpec, halalSpec, jobsSpec, khutbaSpec, mosquesSpec, newPathSpec, prayerSpec, qiblaSpec, quranHomeSpec, ramadanSpec, servicesSpec, nikahSpec, shopSpec, tibbSpec, businessSpec, umrahSpec, withPic, workoutSpec, zakatSpec } from './SvcSpecs';
import { ramadanDay, ramadanMonth } from '../ramadan';
import { umrahReady } from '../umrah/path';
import { openPath } from './NewPath';
import { pathNow } from '../newpath';
import { history as halalHistory } from '../halal';
import { basketOf } from '../basket';
import { sadaqaOf, sadaqaStreak } from './Sadaqa';
import { track } from '../usage';
import { azkarNow } from '../azkar';
import { catalog as videoCatalog } from '../videos';
import { cloudMe, isCloud } from '../cloud';
import { wideNow } from '../wide';
import { gamesPay } from '../kidsGames';
import { META, CATS, catOf, pickOfWeek, ALL_IN, FAMILY, FAMILY_N, MENTOR_ALL, storeSync, access, payMode, priceLabel, startTrial, trialLeft, owned, eur, TRIAL_DAYS, FREE_NOW, PAID_LATER, LATER_PAID } from '../svcStore';


export type SvcMode = 'mentor' | 'sadaqa' | 'basket' | 'food' | 'workout' | 'health' | 'umrah' | 'langs' | 'azkar' | 'tasbih' | 'quran' | 'tests' | 'books' | 'focus' | 'videos' | 'dua' | 'tibb' | 'jobs' | 'business' | 'games' | 'nikah';

export type Tile = { id: string; ic: string; title: string; sub: string; open: () => void; spec: () => ShareSpec; badge?: number; live?: string };

export interface TileCtx {
  state: AppState;
  today: string;
  times?: DayTimes;
  umPinned?: boolean;
  umBadge?: number;
  onMode: (m: SvcMode, ref?: string) => void;
  onPrayer: () => void;
  onSafar: () => void;
  onHalal?: () => void;
  onKhutba?: () => void;
  onRamadan: () => void;
  onQibla?: (t?: 'qibla' | 'mosques') => void;
  onUmrah?: () => void;
  onQuit?: () => void;
}

/** Every service of the store, with a live line where there is one. Used by «Сервисы» and by «Мои сервисы» in «Развитие». */
export function buildTiles(c: TileCtx): Record<string, Tile> {
  const { state, today, times, umPinned, umBadge, onMode } = c;
  const s = state.settings;
  const rm = ramadanMonth(today);
  const rDay = ramadanDay(today);
  const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
  const rSpec = () => ramadanSpec(s, { state: rm.state, daysTo: rm.daysTo, day: rDay, suhoor: times?.fajr ?? new Date(), iftar: times?.maghrib ?? new Date() });
  const nextPrayer = () => {
    if (!times) return '';
    const now = Date.now();
    const a = ANCHORS.find((x) => times[x].getTime() > now);
    return a ? _tj("{0} через {1}", _t(ANCHOR_LABEL[a].ru), durL(LANG, times[a].getTime() - now)) : _tj("Фаджр в {0}", hhmm(times.fajr));
  };
  const sq = sadaqaOf(state); const sqN = sadaqaStreak(sq, today);
  const b = basketOf(state); const bN = b.list.filter((x) => !x.got).length;
  const hN = halalHistory().length;
  const langSub = (l: 'ar' | 'en') => {
    const co = l === 'ar' ? state.courseAr : state.course;
    const n = (state.langs?.decks[l] ?? []).filter((x) => x.due <= today).length;
    return co ? (n ? _tj("День {0} из 30 · {1} к повтору", co.day + 1, n) : _tj("День {0} из 30", co.day + 1)) : _t("С нуля, 10 минут в день");
  };
  const az = azkarNow(state, today);
  const all: Record<string, Tile> = {};
  // «Поделиться» stands at every service (30.12.2026): its own words, or the ones made of its name and line in the store.
  const add = (t: Omit<Tile, 'spec'> & { spec?: () => ShareSpec }) => { all[t.id] = { ...t, spec: () => withPic(t.id, t.spec?.() ?? shopSpec(t.id, t.title)) }; };
  if (times) add({ id: 'prayer', ic: 'clock', title: _t("Время намаза"), sub: _t("На сегодня, для твоего города"), live: nextPrayer(), open: c.onPrayer, spec: () => prayerSpec(s, times) });
  if (c.onQibla) {
    const q = c.onQibla;
    add({ id: 'qibla', ic: 'compass', title: _t("Кибла"), sub: _t("Направление на Каабу"), open: () => q('qibla'), spec: qiblaSpec });
    add({ id: 'mosques', ic: 'mosque', title: _t("Мечети рядом"), sub: _t("Карта, рейтинг, часы"), open: () => q('mosques'), spec: mosquesSpec });
  }
  // «Сира»: open to everybody from 29.12.2026, its own page.
  add({ id: 'sira', ic: 'book', title: _t("Сира"), sub: _t("Путь Пророка ﷺ на живой карте"), open: () => { location.href = `${LANG === 'en' ? '/en' : ''}/sira`; } });
  // «Детские игры» (27.12.2026): for everybody since 29.12.2026 (src/kidsGames.ts).
  add({ id: 'games', ic: 'book', title: _t("Детские игры"), sub: _t("«Город света», 6–9 лет"), open: () => onMode('games', 'play'), spec: gamesSpec });
  add({ id: 'azkar', ic: 'sun', title: _t("Азкары"), sub: az.done ? (az.part === 'm' ? _t("Утренние прочитаны ✓") : _t("Вечерние прочитаны ✓")) : az.line, open: () => onMode('azkar') });
  add({ id: 'dua', ic: 'hands', title: _t("Дуа"), sub: _t("90 дуа на каждый случай"), open: () => onMode('dua'), spec: duaSpec });
  add({ id: 'jobs', ic: 'jobs', title: _t("Работа"), sub: _t("Вакансии и фриланс без обмана"), open: () => onMode('jobs'), spec: jobsSpec });
  add({ id: 'tibb', ic: 'tibb', title: _t("Медицина Пророка ﷺ"), sub: _t("Если дома кто-то заболел"), open: () => onMode('tibb'), spec: tibbSpec });
  add({ id: 'business', ic: 'business', title: _t("Исламский бизнес"), sub: _t("Если сделка вызывает вопрос"), open: () => onMode('business'), spec: businessSpec });
  add({ id: 'quran', ic: 'book', title: _t("Коран"), sub: state.quran ? _t("Сура {0}, аят {1}", state.quran.surah, state.quran.ayah) : _t("Читать и слушать, 240 чтецов"), open: () => onMode('quran'), spec: quranHomeSpec });
  add({ id: 'tasbih', ic: 'beads', title: _t("Тасбих"), sub: _t("33 · 33 · 34 после намаза"), open: () => onMode('tasbih') });
  add({ id: 'umrah', ic: 'kaaba', title: _t("Умра"), sub: state.umrah?.prep?.length || state.umrah?.ready ? _t("Готовность {0}%", umrahReady(state)) : _t("Полная, с группой и счётчиком"), open: () => (umPinned && c.onUmrah ? c.onUmrah() : onMode('umrah')), spec: umrahSpec, badge: umBadge || undefined });
  add({ id: 'safar', ic: 'compass', title: _t("Сафар"), sub: state.trip ? _tj("Поездка: {0}", state.trip.place) : _t("Поездка, сокращённые намазы"), open: c.onSafar });
  // «Арабский» и «Английский» (05.12.2026): the same «Языки» screen, opened on that language.
  add({ id: 'arabic', ic: 'lang', title: _t("Арабский"), sub: langSub('ar'), open: () => onMode('langs', 'ar'), spec: arabicSpec });
  if (!isEn) add({ id: 'english', ic: 'lang', title: _t("Английский"), sub: langSub('en'), open: () => onMode('langs', 'en'), spec: englishSpec });
  if (c.onKhutba) add({ id: 'khutba', ic: 'mic', title: _t("Перевод хутбы"), sub: _t("Живой текст в мечети"), open: c.onKhutba, spec: khutbaSpec });
  add({ id: 'new', ic: 'sunrise', title: _t("Новый путь"), sub: state.newpath?.on ? _tj("День {0} из 40", pathNow(state, today).day) : _t("Для новых мусульман"), open: () => openPath({ v: 'list' }), spec: newPathSpec });
  add({ id: 'tests', ic: 'test', title: _t("Тесты"), sub: _t("Что труднее, умра, намаз"), open: () => onMode('tests') });
  add({ id: 'mentor', ic: 'mentor', title: _t("Наставник"), sub: state.mentor?.on ? (state.mentor.goal || _t("Ведёт твой план")) : _t("Личный помощник ведёт твой план"), open: () => onMode('mentor') });
  add({ id: 'videos', ic: 'courses', title: _t("Курсы"), sub: _t("Короткие видеоуроки, вера бесплатно"), open: () => onMode('videos') });
  add({ id: 'books', ic: 'books', title: _t("Книги с ИИ"), sub: state.books?.length ? _tj("На полке: {0}", state.books.length) : _t("Свои книги и пересказ глав"), open: () => onMode('books') });
  if (c.onHalal) add({ id: 'halal', ic: 'scan', title: _t("Халяль-сканер"), sub: hN ? _tj("Проверено: {0}", hN) : _t("Штрихкод в магазине"), open: c.onHalal, spec: halalSpec });
  add({ id: 'basket', ic: 'cart', title: _t("Корзина"), sub: b.trip ? _t("Идёт поход в магазин") : bN ? _tj("В списке {0}", bN) : _t("Покупки с бюджетом"), open: () => onMode('basket') });
  add({ id: 'food', ic: 'apple', title: _t("Питание"), sub: _t("Личный план питания"), open: () => onMode('food'), spec: foodSpec });
  add({ id: 'workout', ic: 'dumbbell', title: _t("Тренировки"), sub: _t("Личный тренер: план недели после намаза"), open: () => onMode('workout'), spec: workoutSpec });
  add({ id: 'sadaqa', ic: 'heart', title: _t("Садака"), sub: sqN ? _tj("Серия {0}", days(sqN)) : _t("Каждый день понемногу"), open: () => onMode('sadaqa') });
  add({ id: 'zakat', ic: 'scale', title: _t("Закят"), sub: _t("Посчитать за минуту"), open: () => onMode('sadaqa', 'zakat'), spec: zakatSpec });
  add({ id: 'ramadan', ic: 'moon', title: _t("Рамадан"), sub: rDay ? _tj("День {0}", rDay) : rm.state === 'next' ? _tj("Через {0}", days(rm.daysTo)) : _t("Пост, хатм, ночи"), open: c.onRamadan, spec: rSpec });
  add({ id: 'nikah', ic: 'rings', title: _t("Никах"), sub: _t("Через вали и своих людей"), open: () => { if (wideNow() !== 'phone' && cloudMe()) onMode('nikah'); else location.href = `${LANG === 'en' ? '/en' : ''}/nikah`; }, spec: nikahSpec });
  if (c.onQuit) add({ id: 'quit', ic: 'shield', title: _t("Хочу оставить"), sub: _t("Вредная привычка, тайно"), open: c.onQuit });
  add({ id: 'focus', ic: 'timer', title: _t("Фокус-таймер"), sub: _t("Засечь время на любое дело"), open: () => onMode('focus') });
  return all;
}

/** Brand icon key of a service. */
export const ik = (id: string) => (id === 'workout' ? 'health' : id === 'new' ? 'newpath' : id === 'videos' ? 'courses' : id);

/** «Время намаза» for today (a screen of its own, from «Сервисы» or «Развитие»). */
export function PrayerTimes({ state, times, back, onBack }: { state: AppState; times: DayTimes; back: string; onBack: () => void }) {
  const s = state.settings;
  return (
    <div className="page">
      <button type="button" className="link-btn pro-back" onClick={onBack}><IcT t={back} /></button>
      <div className="svt-hrow"><h1 className="page-h">{_t("Время намаза")}</h1><ShareBtn spec={prayerSpec(s, times)} label={_t("Поделиться")} cls="svt-chip" /></div>
      <p className="page-sub">{String(s.place || '').split(',')[0]}</p>
      <div className="svt-times">
        {DAY_TIMES.map((a) => <div key={a} className={a === 'sunrise' ? 'sunrise' : undefined}><span>{a === 'sunrise' ? <><Ic e="sunrise" cls="lead" />{_t("Восход (шурук)")}</> : ANCHOR_LABEL[a].ru}</span><b>{hhmm(times[a])}</b></div>)}
      </div>
      <p className="tiny">{_t("Способ расчёта, мазхаб и поправку минут под свою мечеть можно поменять в Профиле → Намазы. Там же азан.")}</p>
    </div>
  );
}

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  times?: DayTimes;
  avatar?: ReactNode;
  /** Umrah ahead: its tile goes first (it used to be a tab of its own). */
  umPinned?: boolean;
  umBadge?: number;
  onMode: (m: SvcMode, ref?: string) => void;
  onSafar: () => void;
  onHalal?: () => void;
  onKhutba?: () => void;
  onRamadan: () => void;
  onQibla?: (t?: 'qibla' | 'mosques') => void;
  onAsk?: () => void;
  /** Umrah when it lives in its own full screen (a trip ahead). */
  onUmrah?: () => void;
  onQuit?: () => void;
  /** Go to «Развитие» (after «Добавить в Развитие»). */
  onGrowth?: () => void;
  /** «Мои часы» in the profile. */
  onDays?: () => void;
  /** Open this service's page right away (from «Развитие» when its free days are over). */
  openId?: string;
}

// «Частые» (06.12.2026, вариант Б): the 4 services opened most in the last 30 days (own pins first), by device.
const USE = 'lm.svc.use';
const PIN = 'lm.svc.pin';
/** «Чаще всего открывают», opened whole. */
const TOP = 'top';
const START = ['prayer', 'qibla', 'mosques', 'halal'];
const rd = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
export function noteUse(id: string) {
  const u = rd<Record<string, number[]>>(USE, {});
  const now = Date.now();
  u[id] = [...(u[id] ?? []).filter((t) => now - t < 30 * 864e5), now].slice(-40);
  wr(USE, u); noteDid(id);
}
function useScore(): Record<string, number> {
  const u = rd<Record<string, number[]>>(USE, {});
  const now = Date.now();
  return Object.fromEntries(Object.entries(u).map(([k, v]) => [k, (Array.isArray(v) ? v : []).filter((t) => now - t < 30 * 864e5).length]));
}

/** «Мои сервисы» in «Развитие»: add or take away. */
export const inGrowth = (state: AppState, id: string) => (state.devSvc ?? []).includes(id);
export const toggleGrowth = (s: AppState, id: string): AppState => {
  const cur = s.devSvc ?? [];
  return { ...s, devSvc: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
};

export function Services({ state, update, today, times, avatar, umPinned, umBadge, onMode, onSafar, onHalal, onKhutba, onRamadan, onQibla, onUmrah, onQuit, onGrowth, onDays, openId }: Props) {
  const [q, setQ] = useState('');
  const [prayer, setPrayer] = useState(false);
  const [pins, setPins] = useState<string[]>(() => rd<string[]>(PIN, []).filter((x) => typeof x === 'string'));
  const [menu, setMenu] = useState<Tile | null>(null);
  const [share, setShare] = useState<false | 'ny' | true>(false);
  const [edit, setEdit] = useState(false);
  const [page, setPage] = useState<string | null>(() => openId ?? takeSvc() ?? null);
  useEffect(() => { const f = () => { const id = takeSvc(); if (id) { setPage(id); window.scrollTo(0, 0); } }; window.addEventListener('lm-svc-page', f); return () => window.removeEventListener('lm-svc-page', f); }, []);
  const [cat, setCat] = useState<string | null>(null);
  const stats = useSvcStats();
  const ppl = useSvcPeople();
  const [ask, setAsk] = useState<string | null>(() => askAbout((id) => Boolean(META[id])));
  const [askStars, setAskStars] = useState(0);
  const [pay, setPay] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [why, setWhy] = useState(false);
  const [, setTick] = useState(0);
  // What I paid for (server, supabase/store-pay.sql): once when «Сервисы» opens.
  useEffect(() => { if (payMode()) storeSync().then(() => setTick((n) => n + 1)); }, []);
  const held = useRef(false);
  const press = useRef<{ t?: number; x: number; y: number }>({ x: 0, y: 0 });
  const rm = ramadanMonth(today);
  const rDay = ramadanDay(today);
  const pm = payMode();
  const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
  const savePins = (p: string[]) => { setPins(p); wr(PIN, p); };
  const togglePin = (id: string) => savePins(pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id].slice(-4));

  const all = buildTiles({ state, today, times, umPinned, umBadge, onMode, onPrayer: () => setPrayer(true), onSafar, onHalal, onKhutba, onRamadan, onQibla, onUmrah, onQuit });
  /** Open the service itself, as the store allows: free and open go in, the first time of a premium one shows its page, after the free days the plans. */
  const openPage = (id: string) => { setAskStars(0); setPage(id); window.scrollTo(0, 0); };
  const launch = (id: string) => {
    if (held.current) { held.current = false; return; }
    const t = all[id];
    if (!t) return;
    const a = access(id);
    if (a === 'trial-new') { setPage(id); window.scrollTo(0, 0); return; }
    if (a === 'locked') { track('store', `locked_${id}`); setPay(id); return; }
    track('services', `open_${id}`); noteUse(id); window.scrollTo(0, 0); t.open();
  };
  const tryIt = (id: string) => { startTrial(id); track('store', `trial_${id}`); setPay(null); setTick((n) => n + 1); launch(id); };
  const addGrowth = (id: string) => {
    const on = inGrowth(state, id);
    update((s) => toggleGrowth(s, id));
    track('store', on ? `dev_off_${id}` : `dev_on_${id}`);
    setToast(on ? _t("Убрано из «Развития»") : _t("Добавлено в «Развитие»"));
    window.setTimeout(() => setToast(''), 3200);
  };

  if (prayer && times) return <PrayerTimes state={state} times={times} back={_t("← Сервисы")} onBack={() => setPrayer(false)} />;

  // ---- the right part of a row: «Открыть», the price, or «Пока бесплатно» ----
  const btn = (id: string) => {
    const m = META[id];
    const a = access(id);
    if (m?.kind === 'premium' && pm && !owned(id) && (a === 'trial-new' || a === 'locked' || m.own)) {
      const p = m.price;
      return <button type="button" className="svs-buy" onClick={(e) => { e.stopPropagation(); if (m.own) launch(id); else if (a === 'locked') setPay(id); else setPage(id); }}>{p?.once ? eur(p.once) : eur(p?.m ?? 0)}<i>{p?.once ? _t("разово") : _t("/мес")}</i></button>;
    }
    return <button type="button" className="svs-open" onClick={(e) => { e.stopPropagation(); launch(id); }}>{_t("Открыть")}</button>;
  };
  const note = (id: string) => {
    const m = META[id];
    if (m?.later) return <em className="svs-tr later">{_t("Платный · пока бесплатно")}</em>;
    if (m?.kind !== 'premium') return null;
    if (m.paid) return <em className="svs-tr later">{gamesPay() ? _t("По подписке") : _t("Пока бесплатно")}</em>;
    if (!pm) return null; // everything is free now: the page of the service says it, the line keeps its one label
    if (m.own) return <em className="svs-tr">{_t("Umrah Pass, как и раньше")}</em>;
    if (owned(id)) return <em className="svs-tr">{_t("Куплено")}</em>;
    const l = trialLeft(id);
    return <em className="svs-tr">{l === undefined ? _tj("{0} дня бесплатно", TRIAL_DAYS) : l > 0 ? _tj("Пробный: осталось {0}", days(l)) : _t("Пробные дни закончились")}</em>;
  };
  /** «Чаще всего открывают»: the order of the server, only what this person has. */
  const ranked = ppl.top.filter((id) => all[id]);
  const row = (id: string, place?: number) => {
    const t = all[id];
    if (!t) return null;
    return (
      <div key={id} data-svc={id} className="svs-row" role="button" tabIndex={0} onClick={() => openPage(id)} onKeyDown={(e) => { if (e.key === 'Enter') openPage(id); }}>
        {place ? <b className="sp-no">{place}</b> : null}
        <SvcIcon k={ik(id)} size={46} />
        <span className="svs-rt"><b>{t.title}</b><small>{t.live || t.sub}</small><SvcLine id={id} s={stats[id]} p={ppl} />{note(id)}</span>
        {btn(id)}
      </div>
    );
  };

  const hold = (t: Tile) => ({
    onPointerDown: (e: React.PointerEvent) => { held.current = false; press.current = { x: e.clientX, y: e.clientY, t: window.setTimeout(() => { held.current = true; try { navigator.vibrate?.(12); } catch { /* */ } track('services', 'hold'); setMenu(t); }, 450) }; },
    onPointerMove: (e: React.PointerEvent) => { if (Math.abs(e.clientX - press.current.x) + Math.abs(e.clientY - press.current.y) > 12) clearTimeout(press.current.t); },
    onPointerUp: () => clearTimeout(press.current.t),
    onPointerCancel: () => clearTimeout(press.current.t),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); clearTimeout(press.current.t); held.current = false; setMenu(t); },
  });
  const mine = (t: Tile) => (
    <button key={t.id} type="button" className="svt-sm" onClick={() => launch(t.id)} {...hold(t)} title={t.sub}>
      <span className="svt-ic"><SvcIcon k={ik(t.id)} size={52} />{t.badge ? <u>{t.badge}</u> : null}</span>
      <span>{t.title}</span>
    </button>
  );

  /** An icon that leads to the page of the service. */
  const toPage = (id: string) => (
    <button key={id} type="button" className="svt-sm" title={all[id].sub} {...hold(all[id])} onClick={() => { if (held.current) { held.current = false; return; } openPage(id); }}>
      <span className="svt-ic"><SvcIcon k={ik(id)} size={52} /></span><span>{all[id].title}</span>
    </button>
  );
  const topTitle = rDay ? _t("Чаще всего в Рамадан") : _t("Чаще всего открывают");
  // ---- a service's page ----
  const toastEl = toast && (
    <div className="svs-toast" role="status">{toast}{onGrowth && toast === _t("Добавлено в «Развитие»") && <button type="button" onClick={onGrowth}>{_t("Открыть")}</button>}</div>
  );
  const sheets = (
    <>
      {pay && <PaySheet id={pay} title={all[pay]?.title ?? ''} onTry={() => tryIt(pay)} onClose={() => setPay(null)} onPaid={() => storeSync().then(() => setTick((n) => n + 1))} />}
      {menu && !share && <>
        <div className="dim" onClick={() => setMenu(null)} />
        <div className="sheet svt-menu" role="dialog" aria-label={menu.title}>
          <div className="grab" />
          <div className="svt-mh"><SvcIcon k={ik(menu.id)} size={44} /><span><b>{menu.title}</b><small>{menu.sub}</small></span></div>
          {<button type="button" className="svt-row" onClick={() => { const sp = menu.spec(); track(sp.sec, 'share_open'); setShare(sp.niyyah ? 'ny' : true); }}><ShareIc />{_t("Отправить другу")}</button>}
          <button type="button" className="svt-row" onClick={() => { togglePin(menu.id); setMenu(null); }}>{pins.includes(menu.id) ? _t("Убрать из «Моих сервисов»") : _t("Закрепить в «Моих сервисах»")}</button>
          <button type="button" className="svt-row" onClick={() => { addGrowth(menu.id); setMenu(null); }}>{inGrowth(state, menu.id) ? _t("Убрать из «Развития»") : _t("Добавить в «Развитие»")}</button>
          <button type="button" className="svt-row" onClick={() => { const t = menu; setMenu(null); held.current = false; launch(t.id); }}>{_t("Открыть")}</button>
          <p className="tiny">{_t("Друг откроет сервис без входа.")}</p>
        </div>
      </>}
      {menu && menu.spec && share === 'ny' && <Niyyah sec={menu.spec().sec} onGo={() => setShare(true)} onStop={() => { setShare(false); setMenu(null); }} />}
      {menu && menu.spec && share === true && <SvcShare spec={menu.spec()} onClose={() => { setShare(false); setMenu(null); }} />}
      {toastEl}
    </>
  );

  if (page && all[page]) {
    const id = page;
    const t = all[id];
    const m = META[id];
    const a = access(id);
    const prem = m?.kind === 'premium';
    const l = trialLeft(id);
    const status = m?.later ? LATER_PAID() : id === 'jobs' ? _t("Поиск бесплатный всегда") : !prem ? _t("Бесплатно навсегда")
      : m.paid ? !gamesPay() ? _t("Пока бесплатно для всех") : _tj("Мечеть бесплатно, все игры {0}", priceLabel(m.price))
      : !pm ? `${FREE_NOW()}. ${PAID_LATER()}`
      : m.own ? _tj("Umrah Pass {0} разово, как и раньше", eur(m.price?.once ?? 10))
      : owned(id) ? _t("Куплено")
      : l === undefined ? _tj("{0} дня бесплатно, потом {1}", TRIAL_DAYS, priceLabel(m.price))
      : l > 0 ? _tj("Пробный период: осталось {0}", days(l)) : _t("Пробные дни закончились");
    const shelf = catOf(id);
    const backTo = cat === TOP ? `← ${topTitle}` : cat && shelf?.id === cat ? `← ${shelf.title()}` : _t("← Сервисы");
    const goBack = () => { setPage(null); window.scrollTo(0, 0); };
    const more = (shelf?.ids ?? []).filter((x) => x !== id && all[x]).slice(0, 4);
    return (
      <div className="page svs-page">
        {id === 'games' ? <GameTop back={backTo} onBack={goBack} pitch={m?.pitch() ?? t.sub} status={status} s={stats[id]} p={ppl} onPlay={() => launch(id)} onWhy={() => setWhy(true)} onRate={() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' })} />
          : SHOP[id] ? <SvcTop id={id} ic={ik(id)} title={t.title} back={backTo} onBack={goBack} pitch={m?.pitch() ?? t.sub} status={prem && !pm ? FREE_NOW() : status} s={stats[id]} p={ppl} onGo={() => launch(id)} spec={t.spec()}
            cta={a === 'trial-new' ? <button type="button" className="svs-b1" onClick={() => tryIt(id)}>{_tj("Попробовать {0}", days(TRIAL_DAYS))}</button> : a === 'locked' ? <button type="button" className="svs-b1" onClick={() => setPay(id)}>{_t("Выбрать тариф")}</button> : undefined} /> : <>
        <button type="button" className="link-btn pro-back" onClick={goBack}><IcT t={backTo} /></button>
        <div className="svs-top">
          <SvcIcon k={ik(id)} size={84} />
          <div><h1>{t.title}</h1><p>{m?.pitch() ?? t.sub}</p><small className={prem || m?.later ? 'p' : 'f'}>{status}</small></div>
        </div>
        <div className="svs-cta">
          {a === 'trial-new'
            ? <button type="button" className="svs-b1" onClick={() => tryIt(id)}>{_tj("Попробовать {0}", days(TRIAL_DAYS))}</button>
            : a === 'locked'
              ? <button type="button" className="svs-b1" onClick={() => setPay(id)}>{_t("Выбрать тариф")}</button>
              : <button type="button" className="svs-b1" onClick={() => launch(id)}>{_t("Открыть")}</button>}
          {prem && pm && !m.own && !owned(id)
            ? <button type="button" className="svs-b2" onClick={() => setPay(id)}>{priceLabel(m.price)}</button>
            : <ShareBtn spec={t.spec()} label={_t("Поделиться")} cls="svs-b3" />}
        </div>
        </>}
        <button type="button" className={`svs-add${inGrowth(state, id) ? ' on' : ''}`} onClick={() => addGrowth(id)}>
          {inGrowth(state, id) ? _t("✓ В «Развитии» · убрать") : _t("＋ Добавить в «Развитие»")}
        </button>
        {!inGrowth(state, id) && <p className="tiny">{_t("Сервис встанет в «Развитие» в «Мои сервисы», рядом с Кораном и курсами, чтобы открывать его каждый день в одно касание.")}</p>}
        {!SHOP[id] && <SvcFacts id={id} ic={ik(id)} s={stats[id]} p={ppl} place={ranked.indexOf(id) + 1} of={Object.keys(all).length} />}
        {SHOP[id] && prem && !pm && !m?.paid && !m?.later && <p className="tiny">{PAID_LATER()}</p>}
        {why && <Why ic={ik(id)} onClose={() => setWhy(false)} />}
        {m && <>
          <div className="pgl">{_t("Что внутри")}</div>
          <ul className="svs-ul">{m.inside().map((x) => <li key={x}>{x}</li>)}</ul>
        </>}
        <SvcReviewsBox key={id} id={id} title={t.title} ic={ik(id)} state={state} onOpenSvc={() => launch(id)} start={askStars} />
        {more.length > 0 && shelf && <>
          <div className="pgl">{_t("Ещё в «{0}»", shelf.title())}</div>
          <div className="svt-icons">{more.map((x) => (
            <button key={x} type="button" className="svt-sm" onClick={() => openPage(x)}>
              <span className="svt-ic"><SvcIcon k={ik(x)} size={52} /></span><span>{all[x].title}</span>
            </button>
          ))}</div>
        </>}
        {sheets}
      </div>
    );
  }

  // ---- a category ----
  const on = (c: (typeof CATS)[number]) => c.ids.filter((id) => all[id]);
  const svcN = (n: number) => nw(LANG, n, ['сервис', 'сервиса', 'сервисов'], ['service', 'services']);
  const cl = cat ? CATS.find((c) => c.id === cat) : undefined;
  if (cl) return (
    <div className="page svs-page">
      <button type="button" className="link-btn pro-back" onClick={() => { setCat(null); window.scrollTo(0, 0); }}><IcT t={_t("← Сервисы")} /></button>
      <div className={`svs-coll big ${cl.tone}`}><small>{_t("Категория")}</small><b>{cl.title()}</b><span>{cl.free ? _t("{0}, бесплатно навсегда", svcN(on(cl).length)) : svcN(on(cl).length)}</span></div>
      <div className="svs-list">{on(cl).map((x) => row(x))}</div>
      {sheets}
    </div>
  );

  if (cat === TOP && ranked.length) return (
    <div className="page svs-page">
      <button type="button" className="link-btn pro-back" onClick={() => { setCat(null); window.scrollTo(0, 0); }}><IcT t={_t("← Сервисы")} /></button>
      <div className="svs-coll big em"><small>{_t("За 30 дней")}</small><b>{topTitle}</b><span>{_t("Считаем только настоящих людей")}</span></div>
      <div className="svs-list">{ranked.map((x, i) => row(x, i + 1))}</div>
      {sheets}
    </div>
  );

  // ---- home ----
  const score = useScore();
  const used = Object.keys(all).filter((id) => (score[id] ?? 0) > 0).sort((x, y) => (score[y] ?? 0) - (score[x] ?? 0));
  const fresh = !pins.some((id) => all[id]) && !used.length && !umPinned;
  const top = [...new Set([...(umPinned ? ['umrah'] : []), ...pins, ...used, ...START, ...Object.keys(all)])].filter((id) => all[id]).slice(0, 4);
  const needle = q.trim().toLowerCase();
  const ids = Object.keys(all);
  const pick = pickOfWeek((id) => Boolean(all[id]));
  const fit = (id: string) => `${all[id].title} ${all[id].sub} ${META[id]?.tags ?? ''}`.toLowerCase().includes(needle);
  const found = needle ? ids.filter(fit) : [];
  const courses = needle && isCloud ? videoCatalog().filter((v) => v.title.toLowerCase().includes(needle)).slice(0, 4) : [];
  // For Хаким's robot (scripts/app-watch.mjs): what is here now, so that a new service is checked from its first day.
  const forRobot = navigator.webdriver === true ? JSON.stringify(CATS.map((c) => ({ id: c.id, t: c.title(), l: on(c).map((id) => [id, all[id].title]) }))) : undefined;
  return (
    <div className="page svt-page" data-svcs={forRobot}>
      <div className="svt-hrow"><h1 className="page-h">{_t("Сервисы")}</h1>{avatar}</div>
      <Hint id="services" />
      <input className="svt-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти сервис: арабский, кибла, никах…")} aria-label={_t("Найти сервис")} />

      {needle ? (
        <>
          <div className="pgl">{_tj("Сервисы · {0}", found.length)}</div>
          {found.length ? <div className="svs-list">{found.map((x) => row(x))}</div> : <p className="tiny">{_t("Ничего не нашлось. Попробуй другое слово.")}</p>}
          {courses.length > 0 && <>
            <div className="pgl">{_tj("Курсы · {0}", courses.length)}</div>
            <div className="svs-list">{courses.map((v) => (
              <button key={v.id} type="button" className="svs-course" onClick={() => { track('services', 'open_course'); onMode('videos', v.id); }}>
                <SvcIcon k="courses" size={36} /><span><b>{v.title}</b><small>{_t("в «Курсах»")}</small></span><em>›</em>
              </button>
            ))}</div>
          </>}
        </>
      ) : (
        <>
          {(rDay || rm.state === 'next') && (
            <button type="button" className="svt-strip" onClick={() => launch('ramadan')}>
              <PIcon k="moon" />
              <span>{rDay ? _tj("Рамадан · день {0} из {1}", rDay, rm.days.length) : _tj("До Рамадана {0}", <b key="d">{days(rm.daysTo)}</b>)}</span><em>›</em>
            </button>
          )}
          {state.trip && (
            <button type="button" className="pseason" onClick={() => launch('safar')}>
              <PIcon k="compass" />
              <span><b>{_tj("Ты в поездке: {0}", state.trip.place)}</b><small>{_t("Сокращённые намазы, кибла, дуа путника")}</small></span><em>›</em>
            </button>
          )}
          <div className="pgl svt-lbl"><span>{fresh ? _t("Начни с этого") : _t("Мои сервисы")}</span><button type="button" className="link-btn" onClick={() => setEdit(true)}>{_t("Изменить")}</button></div>
          <div className="svt-icons">{top.map((id) => mine(all[id]))}</div>
          {ask && all[ask] && (
            <div className="rv-ask">
              <SvcIcon k={ik(ask)} size={40} /><div><b>{_t("Как тебе «{0}»?", all[ask].title)}</b><PickStars v={0} onPick={(n) => { const id = ask; track('store', `ask_yes_${id}`); askedNo(id); setAsk(null); setPage(id); setAskStars(n); window.scrollTo(0, 0); }} /></div>
              <button type="button" className="rv-x" aria-label={_t("Не сейчас")} onClick={() => { track('store', `ask_no_${ask}`); askedNo(ask); setAsk(null); }}>×</button>
            </div>
          )}
          {ranked.length >= 4 && (
            <section data-top>
              <div className="pgl svt-lbl"><span>{topTitle}</span><button type="button" className="link-btn" onClick={() => { track('store', 'cat_top'); setCat(TOP); window.scrollTo(0, 0); }}>{_t("Все ›")}</button></div>
              <div className="svt-icons">{ranked.slice(0, 4).map(toPage)}</div>
            </section>
          )}
          {CATS.map((c) => {
            const l = on(c);
            const first = [...new Set([...c.top, ...c.ids])].filter((id) => all[id]).slice(0, 4);
            return l.length ? (
              <section key={c.id} data-cat={c.id}>
                <div className="pgl svt-lbl"><span>{c.title()}</span>{l.length > 4 && <button type="button" className="link-btn" onClick={() => { track('store', `cat_${c.id}`); setCat(c.id); window.scrollTo(0, 0); }}>{_t("Все {0} ›", l.length)}</button>}</div>
                <SvcCovers items={l.filter((id) => SHOP[id]).map((id) => ({ id, title: id === 'games' ? _t("Город света") : all[id].title, pitch: META[id].pitch(), tag: id === 'games' ? gameTag(ppl) : undefined }))} onOpen={openPage} onGo={launch} />
                <div className="svt-icons">{first.map(toPage)}</div>
              </section>
            ) : null;
          })}
          {pick && <>
            <div className="pgl">{_t("Выбор Living Muslim")}</div>
            <button type="button" className={`svs-coll big ${catOf(pick.id)?.tone ?? 'em'}`} onClick={() => { track('store', `pick_${pick.id}`); openPage(pick.id); }}><small>{_t("На этой неделе")}</small><b>{pick.title()}</b><span>{pick.sub()}</span></button>
          </>}
          {pm && <>
            <DaysStrip onOpen={onDays} />
            <button type="button" className="svs-all" onClick={() => setPay('all')}><span><b>{_t("Всё включено")}</b><small>{_tj("Все премиум-сервисы сразу · Family на {0} человек {1}", FAMILY_N, eur(FAMILY.m ?? 0))}</small></span><em>{eur(ALL_IN.m ?? 0)}<i>{_t("/мес")}</i></em></button>
          </>}
          <div className="svt-allshare"><ShareBtn spec={servicesSpec()} label={_t("Отправить все сервисы другу")} cls="link-btn svt-alll" /></div>
        </>
      )}

      {edit && <>
        <div className="dim" onClick={() => setEdit(false)} />
        <div className="sheet svt-menu" role="dialog" aria-label={_t("Мои сервисы")}>
          <div className="grab" />
          <div className="sheet-head"><h3>{_t("Мои сервисы")}</h3><button type="button" className="link-btn" onClick={() => setEdit(false)}>{_t("Готово")}</button></div>
          <p className="tiny">{_t("Отметь до 4 сервисов, они будут сверху. Остальные места займут те, что ты открываешь чаще.")}</p>
          <div className="svt-icons">
            {Object.values(all).map((t) => (
              <button key={t.id} type="button" className={`svt-sm${pins.includes(t.id) ? ' on' : ''}`} aria-pressed={pins.includes(t.id)} onClick={() => togglePin(t.id)}>
                <span className="svt-ic"><SvcIcon k={ik(t.id)} size={52} />{pins.includes(t.id) ? <i className="svt-ok">✓</i> : null}</span>
                <span>{t.title}</span>
              </button>
            ))}
          </div>
          {pins.length > 0 && <button type="button" className="link-btn" onClick={() => savePins([])}>{_t("Сбросить, пусть подбираются сами")}</button>}
        </div>
      </>}
      {sheets}
    </div>
  );
}

/** Plans after the free days (prices are placeholders until Ильгиз decides; no real charge yet). */
export function PaySheet({ id, title, onTry, onClose, onPaid }: { id: string; title: string; onTry: () => void; onClose: () => void; onPaid: () => void }) {
  const isAll = id === 'all';
  const m = META[id];
  const p = isAll ? {} : m?.price ?? {};
  type Pick = 'm' | 'y' | 'q' | 'all' | 'ally' | 'fam' | 'allm';
  const isMentor = id === 'mentor';
  const [pick, setPick] = useState<Pick>(isAll ? 'all' : 'm');
  const [crypto, setCrypto] = useState<CryptoOrder | null>(null);
  const cryptoOk = useCryptoOk();
  const [soon, setSoon] = useState(false);
  const [byDays, setByDays] = useState(false);
  const fresh = !isAll && trialLeft(id) === undefined;
  const opt = (k: Pick, name: string, price: number, note?: string, gold = false) => (
    <button type="button" className={`svs-opt${gold ? ' gold' : ''}${pick === k ? ' on' : ''}`} onClick={() => setPick(k)}><b>{name}</b>{note ? <small>{note}</small> : null}<em>{eur(price)}</em></button>
  );
  const order = (): CryptoOrder => {
    const svc = pick === 'all' || pick === 'ally' ? 'all' : pick === 'fam' ? 'family' : pick === 'allm' ? 'allm' : id;
    const plan = pick === 'ally' || pick === 'y' ? 'y' : pick === 'q' ? 'q' : 'm';
    const price = pick === 'all' ? ALL_IN.m : pick === 'ally' ? ALL_IN.y : pick === 'fam' ? FAMILY.m : pick === 'allm' ? MENTOR_ALL.m : p[plan];
    const name = svc === 'allm' ? _t("Всё включено + Наставник") : svc === 'all' ? _t("Всё включено") : svc === 'family' ? _t("Family · Всё включено") : title;
    const term = plan === 'y' ? _t("год") : plan === 'q' ? _t("3 месяца") : _t("месяц");
    return { kind: 'svc', svc, plan, eur: price ?? 0, title: `${name} · ${term}` };
  };
  const buy = () => { track('store', `pay_${id}_${pick}`); setCrypto(order()); };
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet svt-menu svs-pay" role="dialog" aria-label={_t("Тариф")}>
        <div className="grab" />
        <div className="svt-mh">{isAll ? <SvcIcon k="courses" size={40} /> : <SvcIcon k={ik(id)} size={40} />}<span><b>{isAll ? _t("Всё включено") : title}</b><small>{byDays ? _t("За свои часы") : fresh ? _tj("Первые {0} дня бесплатно, потом по выбору", TRIAL_DAYS) : isAll ? _t("Все премиум-сервисы сразу") : (trialLeft(id) ?? 0) > 0 ? _tj("Бесплатно ещё {0} дн., потом по выбору", trialLeft(id)) : _t("Пробные дни закончились. Выбери тариф")}</small></span></div>
        {!isAll && <SpendDays id={id} onPaid={onPaid} onOpened={() => setByDays(true)} />}
        {byDays ? <button type="button" className="svs-b1 w" onClick={onClose}>{_t("Готово")}</button> : <>
        {!isAll && p.m ? opt('m', isMentor ? _t("Наставник") : _t("Месяц"), p.m, isMentor ? _t("в месяц, к любым сервисам") : undefined) : null}
        {!isAll && p.q ? opt('q', _t("3 месяца"), p.q, _tj("Выгоднее: {0} в месяц", eur(Math.round((p.q / 3) * 100) / 100))) : null}
        {!isAll && p.y ? opt('y', _t("Год"), p.y, _t("Выгоднее на треть")) : null}
        {isMentor && opt('allm', _t("Всё включено + Наставник"), MENTOR_ALL.m ?? 0, _t("все премиум-сервисы и Наставник, в месяц"), true)}
        {!isMentor && opt('all', isAll ? _t("Месяц") : _t("Всё включено"), ALL_IN.m ?? 0, isAll ? _t("Все премиум-сервисы") : _tj("{0} + все премиум-сервисы, в месяц", title), true)}
        {isAll && ALL_IN.y ? opt('ally', _t("Год"), ALL_IN.y, _tj("{0} в месяц", eur(Math.round((ALL_IN.y / 12) * 100) / 100)), true) : null}
        {!isMentor && opt('fam', _t("Family"), FAMILY.m ?? 0, _tj("Всё включено на {0} человек, в месяц", FAMILY_N), true)}
        {!cryptoOk ? <>{cryptoOk === false && <NoPay />}{fresh && <button type="button" className="svs-b1 w" onClick={onTry}>{_tj("Начать {0} дня бесплатно", TRIAL_DAYS)}</button>}</> : <>
        <div className="svs-ways"><span className="on">{_t("Крипто")}</span><span className="off" onClick={() => setSoon(true)}>{_t("Карта · скоро")}</span><span className="off" onClick={() => setSoon(true)}>{_t("Apple / Google Pay · скоро")}</span></div>
        {soon && <p className="tiny svs-c">{_t("Карта и Apple / Google Pay появятся совсем скоро. Сейчас можно оплатить криптой.")}</p>}
        {fresh
          ? <><button type="button" className="svs-b1 w" onClick={onTry}>{_tj("Начать {0} дня бесплатно", TRIAL_DAYS)}</button>
            <button type="button" className="svs-b2 w" onClick={buy}>{_t("Оплатить сразу криптой")}</button></>
          : <button type="button" className="svs-b1 w" onClick={buy}>{_t("Оплатить криптой")}</button>}
        </>}
        <p className="tiny svs-c">{_t("Ничего не продлится само: оплачиваешь срок и решаешь дальше сам.")}</p></>}
      </div>
      {crypto && <CryptoPay order={crypto} onClose={() => setCrypto(null)} onPaid={onPaid} />}
    </>
  );
}
