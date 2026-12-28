import { useEffect, useRef, useState } from 'react';
import type { AppState, FoodAppState, FoodItem, FoodMode, FoodState, Meal, PlanDay, PlanMeal, PlanSlot } from '../types';
import { askedTab } from '../askedTab';
import { addDays, fromKey, hhmm } from '../dates';
import { _t, _tj, isEn, LANG, LOC } from '../i18n';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { prayerTimes } from '../prayer';
import { here } from '../safar';
import { health, hijri, patchHealth, weekCount, weekDays, wEntries } from '../health';
import { MODES, modesFor, target, parseQuery, search, itemFrom, sum, cleanSaid } from '../foodcalc';
import { guessText, photosLeft, shrink, PHOTO_LIMIT } from '../foodphoto';
import { patchBasket } from '../basket';
import { isSister } from '../sisters';
import { listen, sttAvailable } from '../speech';
import { access, eur, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { uid } from '../store';
import { dirOf } from '../mentor';
import { ADAB_IDS, FREE_PHOTOS, HIJRI_MONTHS, SLOT_ICON, SLOT_NAMES, SVC, appOf, call, eatenKcal, fastOn, firstWeightOf, forecast, isFail, itemOfMeal, lastWeightOf, nextWhiteDays, personCtx, planDates, planDay, planDaysCtx, planLive, plannedKcal, reviewCtx, reviewDue, trend, weekFrom, type Fail } from '../foodApp';
import { DUAS, RULES, SUNNA, THIRD, fastingInfo, foodOf, ruleLabel, ruleStreak } from './Food';
import { ModeSetup } from './FoodPlan';
import { PhotoEntry } from './FoodPhoto';
import { PaySheet } from './Services';
import { FreeNow } from './FreeNow';
import { ShareBtn, svcUrl } from './SvcShare';
import { foodSpec } from './SvcSpecs';
import { SvcAbout } from './SvcAbout';
import { AiWork } from './Prog';

// «Питание» as its own app inside the app (variant В «Личный план питания», mockup approved by Ильгиз 13.12.2026:
// /mnt/project-files/food-app/mockup.png). Like Arabic and Nikah it hides the main tabs and has four of its own:
// Сегодня · План · Тело · Сунна. The main screen says what to eat now (by the prayer times), not five tabs. The week
// plan is made by AI from halal dishes under the mode and the budget (api/_foodplan.js), the shopping list goes to
// «Корзина», the sunnah and the fasts live inside. Free: «Мера», sunnah, duas, 3 photos a day. The plan: 3 days free,
// then €2.99 a month (PaySheet). Everything the old «Питание» kept (meals, rules, sunnah foods, weight, the log) is
// the same state, so nothing is lost.

type Tab = 'today' | 'plan' | 'body' | 'sunna';
type View = { k: 'home' } | { k: 'mode' } | { k: 'settings' } | { k: 'recipe'; id: string; d: string } | { k: 'fridge' } | { k: 'review' } | { k: 'about' } | { k: 'measure' } | { k: 'log' };
type Upd = (fn: (s: AppState) => AppState) => void;
const patch = (s: AppState, fn: (f: FoodState) => Partial<FoodState>): AppState => { const f = foodOf(s); return { ...s, food: { ...f, ...fn(f) } }; };
const patchApp = (s: AppState, fn: (a: FoodAppState) => Partial<FoodAppState>): AppState => patch(s, (f) => ({ app: { ...appOf(f), ...fn(appOf(f)) } }));
const WD = () => [_t("вс"), _t("пн"), _t("вт"), _t("ср"), _t("чт"), _t("пт"), _t("сб")];
const kg = (n: number) => n.toFixed(1).replace('.', isEn ? '.' : ',');
const dl = (d: string) => fromKey(d).toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
const dlong = (d: string) => fromKey(d).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
const BUDGETS = [30, 45, 60, 80, 120];
const num = (x: string) => Number(x.replace(',', '.'));

interface Props {
  state: AppState;
  update: Upd;
  today: string;
  onExit: () => void;
  /** Open «Наставник». */
  onMentor?: () => void;
  /** Open «Корзина» (after the shopping list went there). */
  onBasket?: () => void;
  /** On /food: no main tabs to hide. */
  page?: boolean;
}

export function FoodApp({ state, update, today, onExit, onMentor, onBasket, page }: Props) {
  const f = foodOf(state);
  const a = appOf(f);
  const mode: FoodMode = f.mode ?? 'mera';
  const [tab, setTab] = useState<Tab>(() => askedTab<Tab>('food') ?? 'today');
  const [view, setView] = useState<View>({ k: 'home' });
  const [pay, setPay] = useState(false);
  const [more, setMore] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const [toast, setToast] = useState('');
  const dark = currentTheme() === 'dark';
  const locked = acc === 'locked';
  /** The plan, the recipes, the trend and unlimited photos: trial, paid, or no paid flow at all. */
  const plus = acc === 'open' || acc === 'trial' || acc === 'free';
  const needsStart = !a.started;

  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('food', 'app'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view.k]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(t); }, [toast]);

  const t = target(state, f, today);
  const fi = fastingInfo(state, today);
  const times = prayerTimes(here(state, today), fromKey(today));
  const fasting = fi.ramadan || Boolean(health(state).fasts[today]);
  const now = new Date();
  const cur: Meal = fasting ? (now < times.fajr ? 'b' : 'd') : now < times.dhuhr ? 'b' : now < times.maghrib ? 'l' : 'd';
  const slotName = SLOT_NAMES();
  const addItems = (items: FoodItem[]) => update((s) => patch(s, (x) => ({ log: { ...(x.log ?? {}), [today]: [...(x.log?.[today] ?? []), ...items] } })));
  const delItem = (id: string) => update((s) => patch(s, (x) => ({ log: { ...(x.log ?? {}), [today]: (x.log?.[today] ?? []).filter((i) => i.id !== id) } })));
  const openPay = () => setPay(true);
  /** Photos of the plate: 3 a day without the plan, the server's limit with it. */
  const photoGate = () => {
    if (plus) return true;
    const left = photosLeft(today);
    const used = left === null ? 0 : PHOTO_LIMIT - left;
    if (used < FREE_PHOTOS) return true;
    openPay();
    return false;
  };

  const begin = (m: FoodMode, budget: number | undefined, avoid: string, water: boolean) => {
    track('food', `start_${m}`);
    if (payMode() && acc === 'trial-new' && m !== 'mera') { startTrial(SVC); setAcc(access(SVC)); }
    update((s) => patch(s, (x) => ({ mode: m, app: { ...appOf(x), started: today, budget, avoid: avoid.trim() || undefined, water } })));
    setView(m === 'mera' ? { k: 'home' } : { k: 'mode' });
  };

  const top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );
  const home = () => setView({ k: 'home' });
  const cls = `um-app la-app fa-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;

  if (needsStart) return <div className={cls}><Start state={state} top={top} onStart={begin} /></div>;

  if (view.k === 'mode') return (
    <div className={cls}>
      {top(_t("Мой режим"), _t("Рост, вес, цель и норма"), home)}
      <div className="fa-setup"><ModeSetup state={state} update={update} today={today} onDone={home} /></div>
    </div>
  );
  if (view.k === 'settings') return <div className={cls}>{top(_t("Мой режим"), _t("Режим, бюджет, что не ешь"), home)}<Settings state={state} update={update} today={today} onMode={() => setView({ k: 'mode' })} onPay={payMode() && acc !== 'open' ? openPay : undefined} /></div>;
  if (view.k === 'log') return <div className={cls}>{top(_t("Что я ел"), _t("Записи по дням и приёмам"), home)}<LogView f={f} today={today} slotName={slotName} onDel={delItem} /></div>;
  if (view.k === 'about') return <div className={cls}>{top(_t("О приложении"), _t("Питание в Living Muslim"), home)}<About /></div>;
  if (view.k === 'measure') return <div className={cls}>{top(_t("Вес и объёмы"), _t("Раз в неделю, утром, до еды"), home)}<Measure state={state} update={update} today={today} onDone={home} /></div>;
  if (view.k === 'review') return <div className={cls}>{top(_t("Итог недели"), _tj("Пятница · {0}", `${dl(a.review?.week ?? weekFrom(today))}–${dl(addDays(a.review?.week ?? weekFrom(today), 6))}`), home)}<Review state={state} update={update} today={today} plus={plus} onPay={openPay} onMentor={onMentor} onPlan={() => { home(); setTab('plan'); }} /></div>;
  if (view.k === 'recipe') {
    const day = planDay(a, view.d);
    const meal = day?.meals.find((m) => m.id === view.id);
    if (!meal) { home(); return null; }
    return <div className={cls}>{top(meal.n, `${slotName[meal.s]} · ${_tj("{0} ккал", meal.k)} · ${_tj("белок {0} г", meal.p)}${meal.min ? ` · ${_tj("{0} мин", meal.min)}` : ''}`, home)}<Recipe state={state} update={update} today={today} day={day!} meal={meal} cur={cur} onAte={(it) => { addItems([it]); setToast(_tj("Записано: {0} ккал", it.k)); home(); setTab('today'); }} onBasket={onBasket} /></div>;
  }
  if (view.k === 'fridge') return <div className={cls}>{top(_t("Из того, что есть"), _t("Три варианта под твой режим"), home)}<Fridge state={state} update={update} today={today} cur={cur} onAte={(it) => { addItems([it]); setToast(_tj("Записано: {0} ккал", it.k)); home(); setTab('today'); }} onPlanned={() => { home(); setTab('plan'); }} /></div>;

  const streakSweet = f.rules.length ? Math.max(...f.rules.map((id) => ruleStreak(f, id, today))) : 0;
  const w0 = firstWeightOf(f), w1 = lastWeightOf(f);
  const dayN = a.started ? Math.round((fromKey(today).getTime() - fromKey(a.started).getTime()) / 86400000) + 1 : 1;
  const left = trialLeft(SVC);
  const modeL = MODES.find((m) => m.id === mode)?.l ?? '';
  const due = reviewDue(f, today);
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'plan', l: _t("План") }, { k: 'body', l: _t("Тело") }, { k: 'sunna', l: _t("Сунна") }];

  return (
    <div className={cls}>
      {tab === 'today' && (
        <>
          {top(_t("Питание"), `${_tj("Режим «{0}»", modeL)} · ${_tj("день {0}", dayN)}${w0 && w1 && w0[1] !== w1 ? ` · ${w1 - w0[1] > 0 ? '+' : '−'}${kg(Math.abs(w1 - w0[1]))} ${_t("кг")}` : ''}`, undefined,
            <button type="button" className="la-sk btn" onClick={() => setMore(true)} aria-label={_t("Ещё")}>☰</button>)}
          <FreeNow />
          {acc === 'trial' && left !== undefined && left <= 1 && <div className="la-ban">{_tj("Бесплатные дни заканчиваются {0}. Записи и вес останутся с тобой.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={openPay}>{_t("Тарифы")}</button></div>}
          {acc === 'trial' && left !== undefined && left > 1 && <div className="la-ban soft">{_tj("План и фото без лимита бесплатно ещё {0} дня", left)}</div>}
          {locked && mode !== 'mera' && (
            <div className="la-card la-dark la-lock">
              <small>{_t("ПРОБНЫЕ ДНИ ПРОШЛИ")}</small>
              <h3>{_t("Продолжить план питания")}</h3>
              <p>{_t("Режимы с цифрами, план недели, рецепты и тренд веса открываются тарифом. Записи сохранены.")}</p>
              <button type="button" className="la-gold" onClick={openPay}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 0))}</button>
              <span className="la-note">{_tj("Без оплаты остаются: режим «Мера», сунна и дуа, {0} фото в день.", FREE_PHOTOS)}</span>
            </div>
          )}
          <NowCard state={state} f={f} a={a} today={today} cur={cur} fasting={fasting} times={times} t={t} plus={plus} gate={photoGate} onAdd={addItems} onToast={setToast} onPlan={() => setTab('plan')} onOpenMeal={(id) => setView({ k: 'recipe', id, d: today })} />
          <DayStats state={state} update={update} f={f} today={today} t={t} plus={plus} fasting={fasting} />
          {(due || (a.review && a.review.week === weekFrom(today))) && (
            <button type="button" className="la-card fa-rev" onClick={() => setView({ k: 'review' })}>
              <span className="fa-revic" aria-hidden="true">✦</span>
              <span><b>{a.review && a.review.week === weekFrom(today) ? a.review.title || _t("Итог недели готов") : _t("Пятница: разбор недели")}</b><small>{a.review && a.review.week === weekFrom(today) ? (a.review.ok ? _t("Правка принята · открыть") : _t("Одна правка плана ждёт твоего «да»")) : _t("Наставник посмотрит неделю и даст одну правку")}</small></span>
              <i>›</i>
            </button>
          )}
          <Eaten f={f} today={today} slotName={slotName} onDel={delItem} onAll={() => setView({ k: 'log' })} />
          <AdabLine f={f} today={today} update={update} onDua={() => setTab('sunna')} />
          <MentorLine state={state} today={today} onMentor={onMentor} />
          <p className="tiny la-c fa-foot">{_t("Цифры примерные, ±20%. Это ориентир, а не медицинский совет.")}</p>
        </>
      )}

      {tab === 'plan' && <PlanTab state={state} update={update} f={f} a={a} today={today} t={t} plus={plus} locked={locked} top={top} onPay={openPay} onOpen={(d, id) => setView({ k: 'recipe', id, d })} onFridge={() => setView({ k: 'fridge' })} onBasket={onBasket} onToast={setToast} onSettings={() => setView({ k: 'settings' })} />}

      {tab === 'body' && <BodyTab state={state} f={f} a={a} today={today} t={t} plus={plus} top={top} onPay={openPay} onMeasure={() => setView({ k: 'measure' })} onMode={() => setView({ k: 'mode' })} />}

      {tab === 'sunna' && <SunnaTab state={state} update={update} f={f} a={a} today={today} times={times} fasting={fasting} top={top} streak={streakSweet} />}

      <nav className="um-nav la-nav" aria-label={_t("Питание")}>
        {NAV.map((n) => (
          <button key={n.k} type="button" className={tab === n.k ? 'on' : ''} aria-current={tab === n.k ? 'page' : undefined} onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } setTab(n.k); }}>
            <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[n.k]}</svg>{n.k === 'today' && due && !a.review && <i className="nav-badge">1</i>}</span>
            <small>{n.l}</small>
          </button>
        ))}
      </nav>

      {toast && <div className="fa-toast" role="status">{toast}</div>}
      {more && (
        <>
          <div className="dim" onClick={() => setMore(false)} />
          <div className="sheet la-more" role="dialog" aria-label={_t("Ещё")}>
            <div className="grab" />
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView({ k: 'settings' }); }}><b>{_t("Мой режим")}</b><small>{_tj("{0} · бюджет {1} в неделю", modeL, a.budget ? eur(a.budget) : _t("не задан"))}</small><i>›</i></button>
            {onMentor && <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); onMentor(); }}><b>{_t("Наставник")}</b><small>{state.mentor?.on ? _t("Открыть план Наставника") : _t("Пусть ведёт моё питание сам")}</small><i>›</i></button>}
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView({ k: 'log' }); }}><b>{_t("Что я ел")}</b><small>{_t("Все записи по дням: фото, голос, текст")}</small><i>›</i></button>
            <button type="button" className="la-card fa-mrow" onClick={() => { setMore(false); setView({ k: 'about' }); }}><b>{_t("О приложении")}</b><small>{_t("Как это устроено, приватность, язык")}</small><i>›</i></button>
            <ShareBtn ghost label={_t("Позвать есть по мере вместе")} spec={foodSpec()} />
            {payMode() && acc !== 'open' && <button type="button" className="link-btn la-w" onClick={() => { setMore(false); openPay(); }}>{_t("Тарифы и оплата")}</button>}
            <p className="tiny">{_t("План и рецепты составляет ИИ из халяль-продуктов. Фото уходит только на распознавание и не хранится.")}</p>
          </div>
        </>
      )}
      {pay && <PaySheet id={SVC} title={_t("Питание")} onClose={() => setPay(false)} onTry={() => { startTrial(SVC); setAcc(access(SVC)); setPay(false); }} onPaid={() => { void storeSync().then(() => setAcc(access(SVC))); setPay(false); }} />}
    </div>
  );
}

// ───── Start ─────
function Start({ state, top, onStart }: { state: AppState; top: (t: string, s: string) => JSX.Element; onStart: (m: FoodMode, budget: number | undefined, avoid: string, water: boolean) => void }) {
  const f = foodOf(state);
  const [mode, setMode] = useState<FoodMode>(f.mode ?? 'mera');
  const [budget, setBudget] = useState<number | undefined>(appOf(f).budget ?? 45);
  const [own, setOwn] = useState('');
  const [avoid, setAvoid] = useState(appOf(f).avoid ?? '');
  const [water, setWater] = useState(true);
  const paid = payMode() && access(SVC) !== 'open';
  const young = (f.body?.age ?? 99) < 18;
  return (
    <>
      {top(_t("Питание"), _t("Living Muslim · Сервисы"))}
      <div className="la-hero fa-hero">
        <span className="la-logo fa-logo" aria-hidden="true">🥗</span>
        <h2>{_t("Личный план питания под твой режим")}</h2>
        <p>{_t("Что есть сейчас по времени намаза, план недели из халяль-блюд под бюджет, фото тарелки, сунна и посты внутри.")}</p>
      </div>
      <div className="lab la-lab">{_t("Режим")}</div>
      {modesFor(isSister(state), f.mode).map((m) => (
        <button key={m.id} type="button" className="la-opt" aria-pressed={mode === m.id} disabled={m.id === 'lose' && young} onClick={() => setMode(m.id)}><span><b>{m.l}{m.id === 'mera' ? <em className="fa-free">{_t("бесплатно")}</em> : null}</b><small>{m.d}</small></span>{mode === m.id && <em>✓</em>}</button>
      ))}
      <div className="lab la-lab">{_t("Бюджет на еду в неделю")}</div>
      <div className="la-seg fa-bud">{BUDGETS.map((b) => <button key={b} type="button" aria-pressed={budget === b} onClick={() => { setBudget(b); setOwn(''); }}>€{b}</button>)}
        <input inputMode="numeric" value={own} placeholder={_t("своя")} onChange={(e) => { setOwn(e.target.value); const n = num(e.target.value); setBudget(n >= 5 && n <= 1000 ? Math.round(n) : undefined); }} aria-label={_t("Свой бюджет, €")} /></div>
      <div className="lab la-lab">{_t("Не ем (по желанию)")}</div>
      <input className="fa-inp" value={avoid} maxLength={120} onChange={(e) => setAvoid(e.target.value)} placeholder={_t("говядина, орехи, молоко…")} />
      <label className="la-sw"><span>{_t("Напоминать о воде в «Сегодня»")}</span><input type="checkbox" checked={water} onChange={(e) => setWater(e.target.checked)} /></label>
      <button type="button" className="la-pri" onClick={() => onStart(mode, budget, avoid, water)}>{paid && mode !== 'mera' ? _tj("Начать · {0} дня бесплатно", TRIAL_DAYS) : _t("Начать")}</button>
      {paid && <p className="tiny la-c">{mode === 'mera' ? _t("«Мера» без цифр бесплатна всегда. План недели и фото без лимита — в тарифе.") : _tj("Потом {0} в месяц или «Всё включено». Ничего не спишется само.", eur(META[SVC].price?.m ?? 0))}</p>}
      <p className="tiny la-c">{_t("Это ориентир, а не медицинский совет. При диабете, беременности или до 18 лет режим «Похудеть» не включаем.")}</p>
    </>
  );
}

// ───── Сегодня ─────
type Times = ReturnType<typeof prayerTimes>;
function NowCard({ state, f, a, today, cur, fasting, times, t, plus, gate, onAdd, onToast, onPlan, onOpenMeal }: {
  state: AppState; f: FoodState; a: FoodAppState; today: string; cur: Meal; fasting: boolean; times: Times; t: ReturnType<typeof target>; plus: boolean;
  gate: () => boolean; onAdd: (items: FoodItem[]) => void; onToast: (s: string) => void; onPlan: () => void; onOpenMeal: (id: string) => void;
}) {
  const day = planDay(a, today);
  const meal = planMealFor(day, cur);
  const slot = SLOT_NAMES();
  const label = fasting ? (cur === 'b' ? _t("Сухур") : _t("Ифтар")) : slot[cur];
  const when = fasting ? (cur === 'b' ? _tj("до {0}", hhmm(times.fajr)) : _tj("на Магрибе · {0}", hhmm(times.maghrib))) : cur === 'b' ? _t("после Фаджра") : cur === 'l' ? _t("после Зухра") : _t("после Магриба · до Иши");
  const win = fasting ? '' : cur === 'b' ? `${hhmm(times.fajr)}–${hhmm(times.dhuhr)}` : cur === 'l' ? `${hhmm(times.dhuhr)}–${hhmm(times.maghrib)}` : `${hhmm(times.maghrib)}–${hhmm(times.isha)}`;
  const share = t ? Math.round((t.k * (cur === 'b' ? 0.28 : cur === 'l' ? 0.37 : 0.35)) / 50) * 50 : 0;
  const kcal = meal?.k ?? share;
  const [text, setText] = useState('');
  const [st, setSt] = useState<'idle' | 'listen' | 'think'>('idle');
  const stop = useRef<(() => void) | null>(null);
  const field = useRef<HTMLInputElement>(null);
  /** Writes one phrase («плов, 300 г») into this meal: our table first, the AI when the dish is unknown. */
  const save = async (raw: string) => {
    const txt = raw.trim();
    if (!txt || st === 'think') return;
    setSt('think');
    const p = parseQuery(txt);
    const hit = search(cleanSaid(p.text))[0];
    if (hit) {
      const g = p.grams ?? (p.count ? p.count * hit.g : hit.g);
      const it = itemFrom(hit, g, cur);
      onAdd([it]); onToast(_tj("Записано в «{0}»: {1}, {2} ккал", label, it.n, it.k)); setText(''); setSt('idle'); return;
    }
    const r = await guessText(txt);
    if (typeof r === 'string') { onToast(r === 'signin' ? _t("Для подсчёта нужен вход") : r === 'notfood' ? _t("Не понял, что это за блюдо. Напиши иначе: «гречка с курицей, 300 г»") : _t("Не получилось посчитать, попробуй ещё раз")); setSt('idle'); return; }
    onAdd([{ id: `fv-${Date.now().toString(36)}`, n: r.name, g: r.grams, k: r.k, p: r.p, f: r.f, c: r.c, m: cur }]);
    onToast(_tj("Записано в «{0}»: {1}, {2} ккал", label, r.name, r.k)); setText(''); setSt('idle');
  };
  const say = () => {
    if (st === 'listen') { stop.current?.(); return; }
    if (st === 'think') return;
    const l = listen(isEn ? 'en-GB' : 'ru-RU', (txt) => setText(txt), (txt) => {
      stop.current = null; setSt('idle');
      if (!txt.trim()) { onToast(_t("Не расслышал. Скажи ещё раз или напиши")); return; }
      setText(txt);
      void save(txt);
    }, { once: true });
    if (!l) { onToast(_t("Голос не поддерживается в этом браузере, напиши текстом")); field.current?.focus(); return; }
    stop.current = l.stop; setText(''); setSt('listen');
  };
  const left = photosLeft(today);
  const used = left === null ? 0 : PHOTO_LIMIT - left;
  const ate = (f.log?.[today] ?? []).some((x) => x.m === cur) || Boolean(f.meals[today]?.[cur]);
  return (
    <div className="la-card la-dark fa-now">
      <small>{_tj("СЕЙЧАС · {0}", when.toUpperCase())}</small>
      <h3>{label}{kcal ? <span className="fa-kc">{_tj("~{0} ккал", kcal)}</span> : null}{win && <span className="fa-win">{win}</span>}</h3>
      {meal ? (
        <button type="button" className="fa-planned" onClick={() => onOpenMeal(meal.id)}><span>{_t("По плану:")} <b>{meal.n}</b></span><i>›</i></button>
      ) : (
        <p className="la-steps">{ate ? _t("Этот приём записан. Можно добавить ещё или перейти к следующему.") : a.week && !planLive(a, today) ? _t("План недели закончился. Составь новый во вкладке «План».") : plus ? _t("Плана на сегодня нет. Составь во вкладке «План» или сфотографируй, что ешь.") : mode0(f) === 'mera' ? _t("Три приёма, правило трети. Сфотографируй или скажи, что ешь.") : _t("Сфотографируй, что ешь, или скажи голосом.")}</p>
      )}
      <div className="fa-acts">
        <PhotoEntry today={today} meal={cur} mealLabel={label} onAdd={onAdd} gate={gate} />
      </div>
      <form className={`fa-say${st === 'listen' ? ' on' : ''}`} onSubmit={(e) => { e.preventDefault(); void save(text); }}>
        {sttAvailable() && <button type="button" className={`fa-mic${st === 'listen' ? ' on' : ''}`} aria-label={st === 'listen' ? _t("Стоп") : _t("Сказать голосом")} onClick={say}>{st === 'listen' ? '■' : '🎙'}</button>}
        <input ref={field} value={text} onChange={(e) => setText(e.target.value)} placeholder={st === 'listen' ? _t("Слушаю… «плов, 300 г»") : _t("Напиши или скажи: «плов, 300 г»")} inputMode="text" enterKeyHint="done" autoComplete="off" disabled={st === 'think'} />
        <button type="submit" className="fa-ok" disabled={!text.trim() || st !== 'idle'}>{st === 'think' ? '…' : _t("Записать")}</button>
      </form>
      {!meal && !plus && <button type="button" className="link-btn fa-link" onClick={onPlan}>{_t("Хочу план недели ›")}</button>}
      <span className="la-note">{plus ? _tj("Фото, штрихкод, голос или текст — всё ложится в «{0}». Список ниже, в «Съедено»", label) : _tj("Фото: {0} из {1} бесплатно сегодня · штрихкод без лимита", Math.max(0, FREE_PHOTOS - used), FREE_PHOTOS)}</span>
      {state.settings.me === 'f' && fasting ? null : null}
    </div>
  );
}
const mode0 = (f: FoodState) => f.mode ?? 'mera';
/** The planned meal for the moment: the slot's meal, or the snack between lunch and dinner when lunch is logged. */
function planMealFor(day: PlanDay | undefined, cur: Meal): PlanMeal | undefined {
  if (!day) return undefined;
  return day.meals.find((m) => m.s === cur) ?? (cur === 'l' ? day.meals.find((m) => m.s === 's') : undefined);
}

function DayStats({ state, update, f, today, t, plus, fasting }: { state: AppState; update: Upd; f: FoodState; today: string; t: ReturnType<typeof target>; plus: boolean; fasting: boolean }) {
  const h = health(state);
  const items = f.log?.[today] ?? [];
  const tot = sum(items);
  const water = h.water[today] ?? 0;
  const goal = h.waterGoal;
  const trained = wEntries(h, today);
  const n = new Set(items.map((i) => i.m)).size + Object.keys(f.meals[today] ?? {}).filter((m) => !items.some((i) => i.m === m)).length;
  const addWater = (d: 1 | -1) => update((s) => patchHealth(s, (x) => ({ water: { ...x.water, [today]: Math.max(0, (x.water[today] ?? 0) + d) } })));
  const pct = t ? Math.min(1, tot.k / t.k) : 0;
  const R = 30, C = 2 * Math.PI * R;
  return (
    <div className="fa-stats">
      <div className="la-card fa-st fa-ring">
        {t && plus ? (
          <>
            <svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r={R} className="bg" />{pct > 0 && <circle cx="36" cy="36" r={R} className={`fg${tot.k > t.k * 1.05 ? ' over' : ''}`} strokeDasharray={`${pct * C} ${C}`} transform="rotate(-90 36 36)" />}</svg>
            <b>{Math.round(tot.k)}</b><small>{_tj("из {0}", t.k)}</small><em>{_t("ккал")}</em>
          </>
        ) : (
          <><b>{n}</b><small>{_tj("из {0}", fasting ? 2 : 3)}</small><em>{_t("приёмов")}</em></>
        )}
      </div>
      <div className="la-card fa-st">
        {t && plus ? <><em>{_t("Белок")}</em><b>{Math.round(tot.p)}<small> / {t.p} {_t("г")}</small></b></> : <><em>{_t("Съедено")}</em><b>{tot.k ? Math.round(tot.k) : '—'}<small> {tot.k ? _t("ккал") : ''}</small></b></>}
        <em>{_t("Вода")}</em>
        <div className="fa-water"><button type="button" aria-label={_t("Меньше воды")} onClick={() => addWater(-1)}>−</button><b>{water}<small> {_tj("из {0}", goal)} 💧</small></b><button type="button" aria-label={_t("Ещё стакан")} onClick={() => addWater(1)}>+</button></div>
      </div>
      <div className="la-card fa-st fa-wide">
        <em>{_t("Тренировка")}</em>
        <b className="fa-sm">{trained.length ? (t?.extra ? _tj("есть · +{0} ккал к норме", t.extra) : _t("есть ✓")) : _t("нет сегодня")}</b>
      </div>
    </div>
  );
}

function Eaten({ f, today, slotName, onDel, onAll }: { f: FoodState; today: string; slotName: Record<PlanSlot, string>; onDel: (id: string) => void; onAll: () => void }) {
  const items = f.log?.[today] ?? [];
  const slots = (['b', 'l', 'd'] as Meal[]).filter((m) => items.some((i) => i.m === m));
  return (
    <div className="la-card fa-eaten">
      <div className="lab la-lab"><span>{_t("Съедено сегодня")}</span><em>{items.length ? _tj("{0} ккал", Math.round(sum(items).k)) : ''}</em></div>
      {!items.length && <p className="tiny fa-empty">{_t("Пока пусто. Сфотографируй, скажи или напиши, что ел, и записи появятся здесь.")}</p>}
      {slots.map((m) => <MealRows key={m} items={items.filter((i) => i.m === m)} title={slotName[m]} icon={SLOT_ICON[m]} onDel={onDel} />)}
      <button type="button" className="link-btn fa-link" onClick={onAll}>{_t("Все записи по дням ›")}</button>
    </div>
  );
}
/** One meal: its name, kcal, and every item on its own line with × to remove it. */
function MealRows({ items, title, icon, onDel }: { items: FoodItem[]; title: string; icon: string; onDel: (id: string) => void }) {
  return (
    <div className="fa-mealblk">
      <div className="fa-meal fa-mealhd"><i aria-hidden="true">{icon}</i><span><b>{title}</b></span><em>{Math.round(sum(items).k)}</em></div>
      {items.map((x) => (
        <div key={x.id} className="fa-item">
          <span><b>{x.n}</b><small>{x.g ? _tj("{0} г", x.g) : ''}{x.p ? ` · ${_tj("белок {0} г", Math.round(x.p))}` : ''}</small></span>
          <em>{Math.round(x.k)}</em>
          <button type="button" className="fa-rm" aria-label={_tj("Убрать {0}", x.n)} onClick={() => onDel(x.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
/** All records: today first, then the last days that have anything. */
function LogView({ f, today, slotName, onDel }: { f: FoodState; today: string; slotName: Record<PlanSlot, string>; onDel: (id: string) => void }) {
  const days = Object.keys(f.log ?? {}).filter((d) => (f.log?.[d] ?? []).length && d <= today).sort().reverse().slice(0, 30);
  if (!days.length) return <div className="la-card"><p className="tiny fa-empty">{_t("Записей пока нет. Всё, что ты сфотографируешь, скажешь или напишешь на «Сегодня», будет здесь.")}</p></div>;
  return (
    <>
      {days.map((d) => {
        const items = f.log?.[d] ?? [];
        const slots = (['b', 'l', 'd'] as Meal[]).filter((m) => items.some((i) => i.m === m));
        return (
          <div key={d} className="la-card fa-eaten">
            <div className="lab la-lab"><span>{d === today ? _t("Сегодня") : fromKey(d).toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' })}</span><em>{_tj("{0} ккал", Math.round(sum(items).k))}</em></div>
            {slots.map((m) => <MealRows key={m} items={items.filter((i) => i.m === m)} title={slotName[m]} icon={SLOT_ICON[m]} onDel={d === today ? onDel : () => undefined} />)}
          </div>
        );
      })}
      <p className="tiny la-c fa-foot">{_t("Убрать запись можно только за сегодня. Цифры примерные, ±20%.")}</p>
    </>
  );
}

function AdabLine({ f, today, update, onDua }: { f: FoodState; today: string; update: Upd; onDua: () => void }) {
  const on = (id: string) => Boolean(f.sunna[today]?.includes(id));
  const toggle = (id: string) => update((s) => patch(s, (x) => { const l = x.sunna[today] ?? []; return { sunna: { ...x.sunna, [today]: l.includes(id) ? l.filter((y) => y !== id) : [...l, id] } }; }));
  const C: { id: string; l: string }[] = [{ id: ADAB_IDS.bism, l: _t("Бисмиллях перед едой") }, { id: ADAB_IDS.right, l: _t("правой рукой") }, { id: ADAB_IDS.third, l: _t("треть желудка") }];
  return (
    <div className="la-card fa-adab">
      <div className="lab la-lab"><span>{_t("Сунна сегодня")}</span><button type="button" className="link-btn" onClick={onDua}>{_t("Дуа после еды ›")}</button></div>
      <div className="la-chips fa-chips">{C.map((c) => <button key={c.id} type="button" aria-pressed={on(c.id)} onClick={() => toggle(c.id)}>{on(c.id) ? '✓ ' : ''}{c.l}</button>)}</div>
      <small className="fa-muted">{_t("Остановись, пока хочется ещё: треть еды, треть воды, треть воздуха.")}</small>
    </div>
  );
}

function MentorLine({ state, today, onMentor }: { state: AppState; today: string; onMentor?: () => void }) {
  const m = state.mentor;
  if (!m?.on || m.paused || !m.dirs.includes('food')) return null;
  const items = (m.days.find((d) => d.d === today)?.items ?? []).filter((x) => x.dir === 'food');
  if (!items.length) return null;
  return (
    <button type="button" className="la-nud" onClick={onMentor}>
      <span className="la-av" aria-hidden="true" />
      <span><b>{_t("Наставник")}:</b> {items.map((x) => x.t).join(' · ')}{items.every((x) => x.done === 1) ? ' ✓' : ''}<small>{dirOf('food')?.name()} · {_t("открыть план")}</small></span>
    </button>
  );
}

// ───── План ─────
function PlanTab({ state, update, f, a, today, t, plus, locked, top, onPay, onOpen, onFridge, onBasket, onToast, onSettings }: {
  state: AppState; update: Upd; f: FoodState; a: FoodAppState; today: string; t: ReturnType<typeof target>; plus: boolean; locked: boolean;
  top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; onPay: () => void; onOpen: (d: string, id: string) => void; onFridge: () => void; onBasket?: () => void; onToast: (s: string) => void; onSettings: () => void;
}) {
  const week = a.week;
  const live = planLive(a, today);
  const [sel, setSel] = useState(() => (week && live ? (week.days.some((d) => d.d === today) ? today : week.days[0].d) : today));
  const [busy, setBusy] = useState<'plan' | 'swap' | ''>('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const modeL = MODES.find((m) => m.id === (f.mode ?? 'mera'))?.l ?? '';
  const build = async () => {
    if (!plus) { onPay(); return; }
    setBusy('plan'); setErr('');
    const dates = planDates(today);
    const r = await call<{ goal: string; days: PlanDay[]; shop: string[]; cost: number }>({ kind: 'plan', ...personCtx(state, f, today), dates, days: planDaysCtx(state, f, today, dates), note: note.trim() || undefined });
    setBusy('');
    if (isFail(r)) { setErr(failText(r)); return; }
    track('food', 'plan');
    update((s) => patchApp(s, () => ({ week: { from: dates[0], days: r.days, goal: r.goal, shop: r.shop, cost: r.cost, at: Date.now() } })));
    setSel(today); setNote('');
  };
  const swap = async (d: PlanDay, m: PlanMeal) => {
    if (!plus) { onPay(); return; }
    setBusy('swap'); setErr('');
    const r = await call<PlanMeal>({ kind: 'swap', ...personCtx(state, f, today), meal: { s: m.s, n: m.n, k: m.k, p: m.p }, others: d.meals.filter((x) => x.id !== m.id).map((x) => x.n) });
    setBusy('');
    if (isFail(r)) { setErr(failText(r)); return; }
    update((s) => patchApp(s, (x) => ({ week: x.week ? { ...x.week, days: x.week.days.map((dd) => (dd.d !== d.d ? dd : { ...dd, meals: dd.meals.map((mm) => (mm.id !== m.id ? mm : { ...mm, n: r.n, k: r.k, p: r.p, ing: r.ing, steps: undefined, min: undefined })) })) } : x.week })));
    onToast(_tj("Заменено: {0}", r.n));
  };
  const toBasket = () => {
    if (!week) return;
    const names = week.shop.map((x) => x.trim()).filter(Boolean);
    update((s) => patchBasket(s, (b) => {
      const have = new Set(b.list.map((x) => x.name.toLowerCase()));
      const add = names.filter((n) => !have.has(n.toLowerCase())).map((n) => ({ id: uid(), name: n, qty: 1 }));
      return { list: [...b.list, ...add], useList: true };
    }));
    track('food', 'shop_basket');
    onToast(_tj("{0} продуктов в Корзине", names.length));
    onBasket?.();
  };

  if (busy === 'plan') return <>{top(_t("План"), _t("Составляю меню на 7 дней"))}<div className="la-card fa-wait"><AiWork cls="fa-aiw" steps={[_t("Режим, норма и бюджет"), _t("Подбираю халяль-блюда на неделю"), _t("Считаю список покупок")]} now={1} typical={_t("обычно 20–40 с")} /><p className="tiny la-c">{_t("Пока ждёшь: план можно будет поменять одним нажатием, любое блюдо заменить.")}</p></div></>;

  if (!week || !live) {
    return (
      <>
        {top(_t("План"), _t("Неделя под твой режим и бюджет"))}
        <div className="la-card la-dark">
          <small>{week ? _t("ПЛАН ЗАКОНЧИЛСЯ") : _t("ПЛАН НЕДЕЛИ")}</small>
          <h3>{_t("Меню на 7 дней из халяль-блюд")}</h3>
          <p>{_tj("{0}{1} · бюджет {2} в неделю. День тренировки = больше еды, пост по сунне = сухур и ифтар.", modeL, t ? ` · ~${t.k} ${_t("ккал")}` : '', a.budget ? eur(a.budget) : _t("не задан"))}</p>
          <input className="fa-inp dark" value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} placeholder={_t("Пожелание: больше рыбы, без лука, ужины быстрые…")} />
          <button type="button" className="la-gold" onClick={build}>{plus ? _t("Составить план на неделю") : locked ? _tj("Открыть план · от {0} в месяц", eur(META[SVC].price?.m ?? 0)) : _tj("Составить · {0} дня бесплатно", TRIAL_DAYS)}</button>
          {err && <span className="la-note fa-err">{err}</span>}
          <span className="la-note">{_t("Рецепты только из халяль-продуктов. Желатин, E120, алкоголь в соусах план не предложит.")}</span>
        </div>
        <button type="button" className="la-card la-row" onClick={onSettings}><span className="la-grow"><b>{_t("Режим, бюджет, что не ешь")}</b><small>{_t("План считает под них")}</small></span><em>›</em></button>
        <button type="button" className="la-card la-row" onClick={plus ? onFridge : onPay}><span className="la-grow"><b>{_t("Из того, что есть 📷")}</b><small>{_t("Фото холодильника или список → три варианта ужина")}</small></span><em>›</em></button>
      </>
    );
  }

  const day = week.days.find((d) => d.d === sel) ?? week.days[0];
  const slot = SLOT_NAMES();
  const dayK = day.meals.reduce((s, m) => s + m.k, 0);
  const past = day.d < today;
  return (
    <>
      {top(_t("План"), `${dl(week.from)}–${dl(week.days[6].d)} · ${modeL}${t ? ` · ~${t.k} ${_t("ккал")}` : ''}${week.cost ? ` · ≈ ${eur(week.cost)}` : ''}`, undefined,
        <button type="button" className="la-sk btn" onClick={build} aria-label={_t("Новый план")}>↻</button>)}
      <div className="fa-days">
        {week.days.map((d) => <button key={d.d} type="button" className={`${d.d === sel ? 'on' : ''}${d.d === today ? ' today' : ''}${d.d < today ? ' past' : ''}`} onClick={() => setSel(d.d)}><small>{WD()[fromKey(d.d).getDay()]}</small><b>{fromKey(d.d).getDate()}</b>{d.fast && <i title={_t("пост")}>☾</i>}{d.train && <i title={_t("тренировка")}>⚡</i>}</button>)}
      </div>
      {week.goal && <p className="fa-goal">{week.goal}</p>}
      {(day.fast || day.train || day.note) && <div className="la-ban soft">{[day.fast ? _t("Пост по сунне: сухур и ифтар вместо трёх приёмов") : '', day.train ? _t("Тренировка: еды чуть больше") : '', day.note].filter(Boolean).join(' · ')}</div>}
      <div className="la-card fa-plan">
        <div className="lab la-lab"><span>{dlong(day.d)}{day.d === today ? ` · ${_t("сегодня")}` : ''}</span><em>{_tj("{0} ккал", dayK)}</em></div>
        {day.meals.map((m) => (
          <div key={m.id} className="fa-meal fa-pm">
            <i aria-hidden="true">{SLOT_ICON[m.s]}</i>
            <button type="button" className="fa-pmb" onClick={() => onOpen(day.d, m.id)}><b>{m.s === 'd' && !day.fast ? _t("Ужин до Иши") : day.fast && m.s === 'b' ? _t("Сухур") : day.fast && m.s === 'd' ? _t("Ифтар") : slot[m.s]}</b><small>{m.n}</small></button>
            <em>{m.k}</em>
            {!past && <button type="button" className="fa-swap" disabled={busy === 'swap'} aria-label={_tj("Заменить {0}", m.n)} onClick={() => swap(day, m)}>{busy === 'swap' ? '…' : '⇄'}</button>}
          </div>
        ))}
        {err && <p className="fa-err tiny">{err}</p>}
        <div className="la-btns fa-plbtns">
          <button type="button" className="ghost-btn" onClick={onFridge}>{_t("Из того, что есть 📷")}</button>
        </div>
      </div>
      <button type="button" className="la-card la-row" onClick={toBasket}><span className="la-grow"><b>{_t("Список покупок → в Корзину")}</b><small>{_tj("{0} продуктов", week.shop.length)}{week.cost ? ` · ≈ ${eur(week.cost)}` : ''}</small></span><em>›</em></button>
      <details className="fa-shop"><summary>{_t("Показать список")}</summary><ul>{week.shop.map((x, i) => <li key={i}>{x}</li>)}</ul></details>
      <p className="tiny la-c fa-foot">{_t("Рецепты только из халяль-продуктов. Желатин, E120, алкоголь в соусах план не предложит. ккал примерные.")}</p>
    </>
  );
}

const failText = (r: Fail) => (r === 'signin' ? _t("Нужно войти в приложение (Профиль)") : r === 'limit' ? _t("Лимит на сегодня исчерпан, завтра снова") : r === 'refused' ? _t("Не получилось составить, попробуй ещё раз или измени пожелание") : _t("Нет связи. Проверь интернет и попробуй ещё раз"));

// ───── Рецепт ─────
function Recipe({ state, update, today, day, meal, cur, onAte, onBasket }: { state: AppState; update: Upd; today: string; day: PlanDay; meal: PlanMeal; cur: Meal; onAte: (it: FoodItem) => void; onBasket?: () => void }) {
  const f = foodOf(state);
  const [busy, setBusy] = useState(!meal.steps);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (meal.steps) { setBusy(false); return; }
    let dead = false;
    setBusy(true);
    void call<{ min: number; portion: string; ing: string[]; steps: string[]; k: number; p: number }>({ kind: 'recipe', ...personCtx(state, f, today), meal: { n: meal.n, k: meal.k, p: meal.p, ing: meal.ing }, portions: 2 }).then((r) => {
      if (dead) return;
      setBusy(false);
      if (isFail(r)) { setErr(failText(r)); return; }
      update((s) => patchApp(s, (x) => ({ week: x.week ? { ...x.week, days: x.week.days.map((dd) => (dd.d !== day.d ? dd : { ...dd, meals: dd.meals.map((mm) => (mm.id !== meal.id ? mm : { ...mm, steps: r.steps, min: r.min, portion: r.portion, ing: r.ing.length ? r.ing : mm.ing })) })) } : x.week })));
    });
    return () => { dead = true; };
  }, [meal.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toBasket = () => {
    const names = meal.ing.filter((_, i) => pick.has(i)).map((x) => x.replace(/\s*\d[\d,.]*\s*(г|кг|мл|л|шт|банк\w*|ложк\w*|g|kg|ml|pcs?)?\.?$/i, '').trim()).filter(Boolean);
    if (!names.length) return;
    update((s) => patchBasket(s, (b) => { const have = new Set(b.list.map((x) => x.name.toLowerCase())); return { list: [...b.list, ...names.filter((n) => !have.has(n.toLowerCase())).map((n) => ({ id: uid(), name: n, qty: 1 }))], useList: true }; }));
    setPick(new Set());
    onBasket?.();
  };
  const slot: Meal = meal.s === 's' ? cur : meal.s;
  return (
    <div className="fa-recipe">
      <div className="la-card">
        <div className="lab la-lab"><span>{_t("Продукты")}</span><em>{meal.portion || _t("на 2 порции")}</em></div>
        <ul className="fa-ing">{meal.ing.map((x, i) => <li key={i}><label><input type="checkbox" checked={pick.has(i)} onChange={() => setPick((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n; })} /><span>{x}</span></label></li>)}</ul>
        <button type="button" className="link-btn fa-link" disabled={!pick.size} onClick={toBasket}>{pick.size ? _tj("Чего нет → в Корзину ({0})", pick.size) : _t("Отметь, чего нет → в Корзину")}</button>
      </div>
      <div className="la-card">
        <div className="lab la-lab"><span>{_t("Шаги")}</span><em>{meal.min ? _tj("{0} мин", meal.min) : ''}</em></div>
        {busy && <AiWork cls="fa-aiw" steps={[_t("Пишу рецепт под твою порцию")]} now={0} typical={_t("обычно 5–10 с")} />}
        {err && <p className="fa-err tiny">{err}</p>}
        {meal.steps && <ol className="fa-steps">{meal.steps.map((s, i) => <li key={i}><i>{i + 1}</i><span>{s}{i === 0 ? <small>{_t("Бисмиллях перед началом")}</small> : null}</span></li>)}</ol>}
      </div>
      <button type="button" className="la-pri" onClick={() => onAte(itemOfMeal(meal, slot))}>{_tj("Съел это · записать {0} ккал", meal.k)}</button>
      <p className="tiny la-c">{_t("ккал и граммы примерные, под одну порцию. Своё изменение рецепта на цифры не влияет.")}</p>
    </div>
  );
}

// ───── Из того, что есть ─────
type Opt = PlanMeal & { missing?: string[] };
function Fridge({ state, update, today, cur, onAte, onPlanned }: { state: AppState; update: Upd; today: string; cur: Meal; onAte: (it: FoodItem) => void; onPlanned: () => void }) {
  const f = foodOf(state);
  const [text, setText] = useState('');
  const [img, setImg] = useState<{ data: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<{ seen: string; options: Opt[] } | null>(null);
  const slot: PlanSlot = cur;
  const file = useRef<HTMLInputElement>(null);
  const ask = async () => {
    if (!text.trim() && !img) return;
    setBusy(true); setErr(''); setRes(null);
    const r = await call<{ seen: string; options: Opt[] }>({ kind: 'fridge', ...personCtx(state, f, today), text: text.trim() || undefined, image: img?.data, type: 'image/jpeg', slot });
    setBusy(false);
    if (isFail(r)) { setErr(failText(r)); return; }
    track('food', 'fridge');
    setRes(r);
  };
  const toPlan = (o: Opt) => {
    update((s) => patchApp(s, (x) => {
      const w = x.week;
      const m: PlanMeal = { id: o.id, s: slot, n: o.n, k: o.k, p: o.p, ing: o.ing, min: o.min };
      if (w && w.days.some((d) => d.d === today)) return { week: { ...w, days: w.days.map((d) => (d.d !== today ? d : { ...d, meals: d.meals.some((mm) => mm.s === slot) ? d.meals.map((mm) => (mm.s === slot ? m : mm)) : [...d.meals, m] })) } };
      // No plan: a one-day plan of today, so «Сейчас» shows it.
      return { week: { from: today, days: planDates(today).map((d) => ({ d, meals: d === today ? [m] : [] })), goal: _t("Из того, что есть"), shop: o.missing ?? [], at: Date.now() } };
    }));
    onPlanned();
  };
  return (
    <div className="fa-fridge">
      <div className="la-card">
        <textarea className="fa-ta" value={text} rows={2} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={_t("Напиши, что есть: «курица, рис, помидоры, яйца»")} />
        <div className="la-btns">
          <button type="button" className="ghost-btn" onClick={() => file.current?.click()}>{img ? _t("Другое фото") : _t("📷 Фото холодильника")}</button>
          <button type="button" className="la-pri sm" disabled={busy || (!text.trim() && !img)} onClick={ask}>{busy ? '…' : _tj("Предложить {0}", slot === 'b' ? _t("завтрак") : slot === 'l' ? _t("обед") : _t("ужин"))}</button>
        </div>
        <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const fl = e.target.files?.[0]; e.target.value = ''; if (!fl) return; try { setImg(await shrink(fl)); } catch { setErr(_t("Не удалось прочитать фото")); } }} />
        {img && <img className="fa-fimg" src={img.url} alt="" />}
        <p className="tiny">{_t("Соль, масло, лук и специи считаем, что есть. Фото уходит только на распознавание и не хранится.")}</p>
      </div>
      {busy && <div className="la-card"><AiWork cls="fa-aiw" steps={[img ? _t("Смотрю, что есть") : _t("Читаю список"), _t("Подбираю три варианта под режим")]} now={img ? 0 : 1} typical={_t("обычно 5–15 с")} /></div>}
      {err && <p className="fa-err tiny la-c">{err}</p>}
      {res && (
        <>
          {res.seen && <p className="fa-goal">{_t("Вижу:")} {res.seen}</p>}
          {res.options.map((o) => (
            <div key={o.id} className="la-card fa-opt">
              <b>{o.n}</b>
              <small>{_tj("{0} ккал · белок {1} г · {2} мин", o.k, o.p, o.min ?? 20)}</small>
              <small className="fa-muted">{o.ing.join(', ')}</small>
              {o.missing && o.missing.length > 0 && <small className="fa-miss">{_t("Докупить:")} {o.missing.join(', ')}</small>}
              <div className="la-btns">
                <button type="button" className="la-gold ghost" onClick={() => toPlan(o)}>{_t("В план на сегодня")}</button>
                <button type="button" className="la-gold" onClick={() => onAte(itemOfMeal(o, cur))}>{_t("Съел это")}</button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ───── Тело ─────
function BodyTab({ state, f, a, today, t, plus, top, onPay, onMeasure, onMode }: { state: AppState; f: FoodState; a: FoodAppState; today: string; t: ReturnType<typeof target>; plus: boolean; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; onPay: () => void; onMeasure: () => void; onMode: () => void }) {
  const entries = Object.entries(f.weight).sort(([x], [y]) => (x < y ? -1 : 1));
  const last = entries[entries.length - 1];
  const first = entries[0];
  const tr = trend(f, today);
  const fc = forecast(f, today);
  const h = health(state);
  const meas = Object.entries(a.meas ?? {}).sort(([x], [y]) => (x < y ? -1 : 1));
  const waist = [...meas].reverse().find(([, m]) => m.waist)?.[1].waist;
  const days = weekDays(today);
  const kc = days.map((d) => ({ d, eaten: eatenKcal(f, d), plan: plannedKcal(a, d) || t?.k || 0 }));
  const maxK = Math.max(1, ...kc.map((x) => Math.max(x.eaten, x.plan)));
  const over = kc.filter((x) => x.d <= today && x.plan && x.eaten > x.plan * 1.1).sort((x, y) => y.eaten / y.plan - x.eaten / x.plan)[0];
  const since = first && last ? Math.max(1, Math.round((fromKey(last[0]).getTime() - fromKey(first[0]).getTime()) / 86400000)) : 0;
  const recent = entries.filter(([d]) => d >= addDays(today, -28));
  const vals = [...recent.map(([, x]) => x), ...(f.goal ? [f.goal] : [])];
  const mn = Math.min(...vals), mx = Math.max(...vals);
  const W = 320, H = 110, pad = 14, bottom = 18;
  const y = (x: number) => H - bottom - ((x - mn) / Math.max(0.5, mx - mn)) * (H - bottom - pad);
  const x = (d: string) => pad + ((fromKey(d).getTime() - fromKey(addDays(today, -28)).getTime()) / (28 * 86400000)) * (W - 2 * pad);
  const pts = recent.map(([d, w]) => [x(d), y(w)]);
  const lose = (f.mode ?? 'mera') === 'lose';
  return (
    <>
      {top(_t("Тело"), last ? `${kg(last[1])} ${_t("кг")}${f.goal ? ` · ${_tj("цель {0}", kg(f.goal))}` : ''}${first && last && first !== last ? ` · ${last[1] - first[1] > 0 ? '+' : '−'}${kg(Math.abs(last[1] - first[1]))} ${_t("кг")} ${_tj("за {0} дн.", since)}` : ''}` : _t("Вес раз в неделю, тренд вместо шума"))}
      <div className="la-card fa-body">
        <div className="lab la-lab"><span>{_t("Вес")}</span><em>{_t("4 недели")}</em></div>
        {pts.length > 1 ? (
          <svg className="fa-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={_t("Вес по дням")}>
            <line x1={pad} x2={W - pad} y1={H - bottom} y2={H - bottom} className="ax" />
            {f.goal ? <><line x1={pad} x2={W - pad} y1={y(f.goal)} y2={y(f.goal)} className="goal" strokeDasharray="4 4" /><text x={W - pad} y={y(f.goal) - 4} fontSize="10" textAnchor="end" className="goal-t">{_tj("цель {0}", kg(f.goal))}</text></> : null}
            <polyline fill="none" className="ln" points={pts.map((p) => p.join(',')).join(' ')} />
            {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 4.5 : 3} className={i === pts.length - 1 ? 'last' : ''} />)}
            <text x={pts[0][0]} y={pts[0][1] - 7} fontSize="10" className="lb">{kg(recent[0][1])}</text>
            <text x={Math.min(pts[pts.length - 1][0], W - pad - 20)} y={pts[pts.length - 1][1] - 8} fontSize="10" textAnchor="end" className="lb b">{kg(recent[recent.length - 1][1])}</text>
          </svg>
        ) : <p className="fa-muted tiny">{last ? _t("Запиши вес ещё раз через неделю, и появится линия.") : _t("Ещё нет записей. Первый вес задаёт точку отсчёта.")}</p>}
        {plus ? (
          <p className="fa-trend">
            {tr !== null ? <>{_tj("Тренд {0} кг в неделю.", (tr > 0 ? '+' : '−') + kg(Math.abs(tr)))} {fc ? <>{_tj("При таком темпе {0} кг к", kg(f.goal!))} <b>{dlong(fc)}</b>.</> : f.goal && last ? (Math.abs(last[1] - f.goal) < 0.3 ? _t("Цель рядом, МашаАллах.") : _t("Пока тренд не ведёт к цели: посмотрим неделю.")) : ''}</> : _t("Две взвешивания в разные дни, и покажу тренд и прогноз.")}
            {lose && t?.floor ? ` ${_tj("Быстрее не советую: ниже {0} ккал не пойдём.", t.k)}` : lose ? ` ${_t("Быстрее не советую: ниже безопасного минимума не пойдём.")}` : ''}
          </p>
        ) : <button type="button" className="link-btn fa-link" onClick={onPay}>{_t("Тренд и прогноз «цель к…» открываются тарифом ›")}</button>}
      </div>
      <div className="fa-stats">
        <div className="la-card fa-st"><b>{waist ?? '—'}</b><em>{_t("талия, см")}</em></div>
        <div className="la-card fa-st"><b>{first && last && first !== last ? `${last[1] - first[1] > 0 ? '+' : '−'}${kg(Math.abs(last[1] - first[1]))}` : '—'}</b><em>{since ? _tj("кг за {0} дн.", since) : _t("кг с начала")}</em></div>
        <div className="la-card fa-st"><b>{weekCount(h, today)}</b><em>{_t("тренировки за неделю")}</em></div>
      </div>
      <div className="la-card fa-kcal">
        <div className="lab la-lab"><span>{_t("Неделя")}</span><em>{_t("ккал по дням")}</em></div>
        {t && plus ? (
          <>
            <div className="fa-bars">{kc.map((d) => <div key={d.d} className={`${d.d === today ? 'today' : ''}${d.d > today ? ' fut' : ''}${d.plan && d.eaten > d.plan * 1.1 ? ' over' : ''}`}><span className="bar" style={{ height: `${Math.round((d.eaten / maxK) * 64)}px` }} />{d.plan ? <span className="pl" style={{ bottom: `${Math.round((d.plan / maxK) * 64)}px` }} /> : null}<small>{WD()[fromKey(d.d).getDay()]}</small></div>)}</div>
            <p className="tiny fa-muted">{over ? _tj("{0} вышла выше плана на {1} ккал. Один день ничего не ломает.", dlong(over.d), Math.round(over.eaten - over.plan)) : _t("Полоска: съедено, черта: план дня.")}</p>
          </>
        ) : <p className="tiny fa-muted">{(f.mode ?? 'mera') === 'mera' ? _t("В режиме «Мера» цифр нет: три приёма и правило трети. Режим с нормой можно включить в «Мой режим».") : _t("ккал по дням открываются тарифом.")}</p>}
      </div>
      <button type="button" className="la-pri" onClick={onMeasure}>{_t("Записать вес и объёмы")}</button>
      <button type="button" className="link-btn fa-link la-c" onClick={onMode}>{_t("Рост, возраст, цель, норма ›")}</button>
      <p className="tiny la-c fa-foot">{_t("Не замена врачу. При диабете, беременности или до 18 лет режим «Похудеть» не включаем.")}</p>
    </>
  );
}

function Measure({ state, update, today, onDone }: { state: AppState; update: Upd; today: string; onDone: () => void }) {
  const f = foodOf(state);
  const a = appOf(f);
  const lw = lastWeightOf(f);
  const [w, setW] = useState(f.weight[today] ? String(f.weight[today]).replace('.', ',') : '');
  const [waist, setWaist] = useState(a.meas?.[today]?.waist ? String(a.meas[today].waist) : '');
  const [hips, setHips] = useState(a.meas?.[today]?.hips ? String(a.meas[today].hips) : '');
  const [goal, setGoal] = useState(f.goal ? String(f.goal).replace('.', ',') : '');
  const okW = num(w) > 25 && num(w) < 300;
  const save = () => {
    update((s) => patch(s, (x) => ({
      weight: okW ? { ...x.weight, [today]: Math.round(num(w) * 10) / 10 } : x.weight,
      goal: num(goal) > 25 && num(goal) < 300 ? Math.round(num(goal) * 10) / 10 : goal.trim() ? x.goal : undefined,
      app: { ...appOf(x), meas: { ...(appOf(x).meas ?? {}), [today]: { ...(appOf(x).meas?.[today] ?? {}), ...(num(waist) > 40 && num(waist) < 200 ? { waist: Math.round(num(waist)) } : {}), ...(num(hips) > 40 && num(hips) < 200 ? { hips: Math.round(num(hips)) } : {}) } } },
    })));
    onDone();
  };
  return (
    <div className="la-card fa-measure">
      <p className="tiny">{_t("Раз в неделю, утром после туалета, до еды. Ежедневные колебания только сбивают.")}{lw ? ` ${_tj("Последний: {0} кг.", kg(lw))}` : ''}</p>
      <label><small>{_t("Вес, кг")}</small><input inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} placeholder={lw ? kg(lw) : '70'} /></label>
      <div className="fa-two">
        <label><small>{_t("Талия, см")}</small><input inputMode="numeric" value={waist} onChange={(e) => setWaist(e.target.value)} placeholder={_t("по желанию")} /></label>
        <label><small>{_t("Бёдра, см")}</small><input inputMode="numeric" value={hips} onChange={(e) => setHips(e.target.value)} placeholder={_t("по желанию")} /></label>
      </div>
      <label><small>{_t("Цель по весу, кг (по желанию)")}</small><input inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="—" /></label>
      <button type="button" className="la-pri" disabled={!okW && !(num(waist) > 40) && !(num(hips) > 40) && !(num(goal) > 25)} onClick={save}>{_t("Записать")}</button>
      <p className="tiny la-c">{_t("Видно только тебе. Объёмы на экранах «Сегодня» не показываем.")}</p>
    </div>
  );
}

// ───── Сунна ─────
function SunnaTab({ state, update, f, a, today, times, fasting, top, streak }: { state: AppState; update: Upd; f: FoodState; a: FoodAppState; today: string; times: Times; fasting: boolean; top: (t: string, s: string, b?: () => void, r?: JSX.Element) => JSX.Element; streak: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [own, setOwn] = useState<string | null>(null);
  const days = weekDays(today);
  const pref = a.fastPref ?? 'mt';
  const setPref = (p: FoodAppState['fastPref']) => update((s) => patchApp(s, () => ({ fastPref: p })));
  const white = nextWhiteDays(today);
  const hToday = hijri(fromKey(today));
  const fi = fastingInfo(state, today);
  const setFast = (on: boolean) => update((s) => patchHealth(s, (h) => { const x = { ...h.fasts }; if (on) x[today] = true; else delete x[today]; return { fasts: x }; }));
  const toggleClean = (id: string) => update((s) => patch(s, (x) => { const l = x.clean[today] ?? []; return { clean: { ...x.clean, [today]: l.includes(id) ? l.filter((y) => y !== id) : [...l, id] } }; }));
  const toggleRule = (id: string) => update((s) => patch(s, (x) => ({ rules: x.rules.includes(id) ? x.rules.filter((y) => y !== id) : [...x.rules, id] })));
  const toggleSunna = (id: string) => update((s) => patch(s, (x) => { const l = x.sunna[today] ?? []; return { sunna: { ...x.sunna, [today]: l.includes(id) ? l.filter((y) => y !== id) : [...l, id] } }; }));
  const addOwn = () => { const l = (own ?? '').trim(); if (!l) { setOwn(null); return; } const id = `own-${Date.now().toString(36)}`; update((s) => patch(s, (x) => ({ own: [...(x.own ?? []), { id, l }], rules: [...x.rules, id] }))); setOwn(null); };
  const nextFast = days.find((d) => d > today && fastOn(d, pref));
  const allRules = [...RULES, ...(f.own ?? [])];
  const missed = (id: string) => !f.clean[addDays(today, -1)]?.includes(id) && ruleStreak(f, id, addDays(today, -2)) > 0;
  return (
    <>
      {top(_t("Сунна в еде"), `${streak ? _tj("Серия {0} дней", streak) : _t("Правило трети, посты, адаб")}${nextFast ? ` · ${_tj("пост в {0}", WD()[fromKey(nextFast).getDay()])}` : ''}`)}
      <div className="la-card fa-fasts">
        <div className="lab la-lab"><span>{_t("Посты по сунне")}</span><em>{hToday ? `${hToday.day} ${HIJRI_MONTHS()[hToday.month - 1]}` : ''}</em></div>
        <div className="fa-days fa-fd">
          {days.map((d) => { const why = fastOn(d, pref); const did = Boolean(health(state).fasts[d]) || (hijri(fromKey(d))?.month === 9); return <div key={d} className={`${d === today ? 'on' : ''}${why || did ? ' fast' : ''}${d < today ? ' past' : ''}`} title={why ?? ''}><small>{WD()[fromKey(d).getDay()]}</small><b>{fromKey(d).getDate()}</b>{(why || did) && <i>{did ? '✓' : '☾'}</i>}</div>; })}
        </div>
        {white && <p className="fa-goal">{_tj("Белые дни (13–15 {0}): {1}–{2}", HIJRI_MONTHS()[white.month - 1], dl(white.from), dl(white.to))}{pref !== 'white' ? ` ${_t("В план попадут, если выбрать «белые дни».")}` : ''}</p>}
        <div className="la-seg">
          <button type="button" aria-pressed={pref === 'mt'} onClick={() => setPref('mt')}>{_t("пн и чт")}</button>
          <button type="button" aria-pressed={pref === 'white'} onClick={() => setPref('white')}>{_t("белые дни")}</button>
          <button type="button" aria-pressed={pref === 'ram'} onClick={() => setPref('ram')}>{_t("только Рамадан")}</button>
        </div>
        {fi.ramadan ? <p className="tiny fa-muted">{_tj("Рамадан: сухур до {0} · ифтар в {1}", hhmm(times.fajr), hhmm(times.maghrib))}</p> : (
          <label className="la-sw fa-sw">
            <span>{fi.why && !fasting ? _tj("Желательный пост: {0}", String(fi.why).toLowerCase()) : _t("Я сегодня пощусь")}<small>{fasting ? _tj("Сухур до {0} · ифтар в {1}", hhmm(times.fajr), hhmm(times.maghrib)) : _t("Включи, и план дня станет сухур и ифтар")}</small></span>
            <input type="checkbox" checked={fasting} onChange={(e) => setFast(e.target.checked)} />
          </label>
        )}
        {fasting && <p className="fa-dua"><span lang="ar" dir="rtl">ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ</span><small>{_t("Дуа ифтара: «Ушла жажда, увлажнились жилы, и награда утвердилась, если пожелает Аллах». Абу Дауд, 2357")}</small></p>}
      </div>

      <div className="la-card fa-rules">
        <div className="lab la-lab"><span>{_t("Отказ")}</span><em>{_t("серии")}</em></div>
        {f.rules.map((id) => { const l = ruleLabel(f, id); if (!l) return null; const n = ruleStreak(f, id, today); const kept = f.clean[today]?.includes(id); return (
          <div key={id} className="fa-rule">
            <span><b>{l}</b><small>{n ? `${_tj("{0} дней", n)}${n >= 7 ? ' 🔥' : ''}` : missed(id) ? _t("сорвалось вчера · начни снова") : _t("начни серию сегодня")}</small></span>
            <button type="button" className={`fa-chk${kept ? ' on' : ''}`} aria-pressed={kept} onClick={() => toggleClean(id)}>{kept ? _t("✓ Чисто") : _t("Чисто")}</button>
          </div>
        ); })}
        <div className="la-chips fa-chips">
          {allRules.filter((r) => !f.rules.includes(r.id)).map((r) => <button key={r.id} type="button" onClick={() => toggleRule(r.id)}>+ {r.l}</button>)}
          {own === null ? <button type="button" onClick={() => setOwn('')}>{_t("＋ своё")}</button> : null}
        </div>
        {own !== null && <div className="fa-addrow"><input autoFocus value={own} maxLength={40} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addOwn(); }} placeholder={_t("Например: без хлеба на ночь")} /><button type="button" className="la-pri sm" onClick={addOwn}>{_t("Добавить")}</button></div>}
        {f.rules.length > 0 && <small className="fa-muted">{_t("Один пропуск не обнуляет серию, два подряд обнуляют.")} {f.rules.some((id) => id.startsWith('own-')) && <button type="button" className="link-btn" onClick={() => update((s) => patch(s, (x) => ({ rules: x.rules.filter((r) => !r.startsWith('own-')) })))}>{_t("убрать свои")}</button>}</small>}
      </div>

      <div className="la-card">
        <div className="lab la-lab"><span>{_t("Еда Пророка ﷺ сегодня")}</span></div>
        <div className="la-chips fa-chips">{SUNNA.map((x) => { const on = f.sunna[today]?.includes(x.id); return <button key={x.id} type="button" aria-pressed={on} onClick={() => toggleSunna(x.id)}>{on ? '✓ ' : ''}{x.l}</button>; })}</div>
        {SUNNA.map((x) => (
          <div key={x.id} className="fa-sn">
            <button type="button" className="fa-snt" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}><b>{x.l} <span className="ar-s" lang="ar">{x.ar}</span></b><em>{open === x.id ? '▾' : '›'}</em></button>
            {open === x.id && <p className="fa-why">{x.why} <small>{x.src}</small></p>}
          </div>
        ))}
        <small className="fa-muted">{_t("Если есть болезни или аллергия, посоветуйся с врачом: мёд и чёрный тмин подходят не всем.")}</small>
      </div>

      <div className="la-card fa-adabc">
        <div className="lab la-lab"><span>{_t("Адаб и дуа")}</span></div>
        <p className="fa-dua"><span lang="ar" dir="rtl">{THIRD.ar}</span><small>{THIRD.ru} ({THIRD.src})</small></p>
        {DUAS.map((d) => (
          <div key={d.t} className="fa-sn">
            <button type="button" className="fa-snt" aria-expanded={open === d.t} onClick={() => setOpen(open === d.t ? null : d.t)}><b>{d.t}</b><em>{open === d.t ? '▾' : '›'}</em></button>
            {open === d.t && <p className="fa-dua"><span lang="ar" dir="rtl">{d.ar}</span><i>{d.tr}</i><small>{d.ru} ({d.src})</small></p>}
          </div>
        ))}
        <ul className="fa-adabl"><li>{_t("Ешь правой рукой и сидя.")}</li><li>{_t("Бери с того, что ближе к тебе.")}</li><li>{_t("Не порицай еду: нравится, ешь, не нравится, оставь.")}</li><li>{_t("Ешь вместе с семьёй: в совместной еде баракат.")}</li></ul>
      </div>
      <p className="tiny la-c fa-foot">{_t("Эта вкладка бесплатна всегда. Хадисы приведены с источниками; это не фетва.")}</p>
    </>
  );
}

// ───── Итог недели ─────
function Review({ state, update, today, plus, onPay, onMentor, onPlan }: { state: AppState; update: Upd; today: string; plus: boolean; onPay: () => void; onMentor?: () => void; onPlan: () => void }) {
  const f = foodOf(state);
  const a = appOf(f);
  const from = a.review?.week === weekFrom(today) ? a.review.week : weekFrom(today);
  const to = addDays(from, 6);
  const rv = a.review?.week === from ? a.review : undefined;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ctx = reviewCtx(state, f, from, today < to ? today : to);
  const byPlan = ctx.week.filter((d) => d.plan && d.eaten && d.eaten <= d.plan * 1.1).length;
  const logged = ctx.week.filter((d) => d.eaten).length;
  const bism = ctx.week.filter((d) => d.bism).length;
  const ws = Object.entries(f.weight).filter(([d]) => d >= addDays(from, -7) && d <= to).sort(([x], [y]) => (x < y ? -1 : 1));
  const dw = ws.length >= 2 ? ws[ws.length - 1][1] - ws[0][1] : null;
  const run = async () => {
    if (!plus) { onPay(); return; }
    setBusy(true); setErr('');
    const r = await call<{ title: string; text: string; fix: string }>({ kind: 'review', ...personCtx(state, f, today), ...ctx });
    setBusy(false);
    if (isFail(r)) { setErr(failText(r)); return; }
    track('food', 'review');
    update((s) => patchApp(s, () => ({ review: { week: from, text: r.text, fix: r.fix, title: r.title, at: Date.now() } as FoodAppState['review'] })));
  };
  useEffect(() => { if (!rv && plus && !busy && !err) void run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const accept = () => update((s) => patchApp(s, (x) => ({ review: x.review ? { ...x.review, ok: true } : x.review, fixes: [...(x.fixes ?? []).slice(-4), x.review?.fix ?? ''].filter(Boolean) })));
  const share = () => {
    const txt = `${_t("Неделя по плану")}: ${byPlan}/${logged || 7}${dw !== null && f.goal ? `, ${dw > 0 ? '+' : '−'}${kg(Math.abs(dw))} ${_t("кг")}` : ''}, ${_tj("{0} из 7 с бисмиллях", bism)} · Living Muslim`;
    const url = svcUrl('food'); // the friend lands on /food first (the landing), then opens the app
    try { if (navigator.share) void navigator.share({ text: txt, url }); else void navigator.clipboard?.writeText(`${txt} ${url}`); } catch { /* */ }
  };
  return (
    <div className="fa-review">
      <div className="fa-stats">
        <div className="la-card fa-st"><b>{byPlan || logged}</b><em>{byPlan ? _t("дн. по плану") : _t("дн. с записями")}</em></div>
        <div className="la-card fa-st"><b>{dw !== null ? `${dw > 0 ? '+' : '−'}${kg(Math.abs(dw))}` : '—'}</b><em>{_t("кг")}</em></div>
        <div className="la-card fa-st"><b>{bism}/7</b><em>{_t("бисмиллях ✓")}</em></div>
      </div>
      <div className="la-card fa-rvcard">
        <div className="fa-rvh"><span className="la-av" aria-hidden="true" /><b>{_t("Наставник")}</b></div>
        {busy && <AiWork cls="fa-aiw" steps={[_t("Смотрю неделю"), _t("Ищу одно слабое место")]} now={1} typical={_t("обычно 5–10 с")} />}
        {err && <p className="fa-err tiny">{err}</p>}
        {!plus && <p>{_t("Разбор недели с одной правкой плана открывается тарифом.")} <button type="button" className="link-btn" onClick={onPay}>{_t("Тарифы")}</button></p>}
        {rv && (
          <>
            <p>{rv.text}</p>
            <div className="fa-fix"><small>{_t("ПРАВКА НА СЛЕДУЮЩУЮ НЕДЕЛЮ")}</small><b>{rv.fix}</b></div>
            {rv.ok ? <p className="tiny fa-muted">{_t("✓ Принято: следующий план учтёт это.")} <button type="button" className="link-btn" onClick={onPlan}>{_t("Составить план ›")}</button></p> : (
              <div className="la-btns">
                <button type="button" className="la-gold" onClick={accept}>{_t("Принять правку")}</button>
                {onMentor && <button type="button" className="la-gold ghost" onClick={onMentor}>{_t("Обсудить")}</button>}
              </div>
            )}
          </>
        )}
        {!rv && !busy && plus && !err && <button type="button" className="la-pri sm" onClick={run}>{_t("Разобрать неделю")}</button>}
        {err && <button type="button" className="la-pri sm" onClick={run}>{_t("Ещё раз")}</button>}
      </div>
      <button type="button" className="ghost-btn la-w" onClick={share}>{_t("Поделиться итогом")}</button>
      <p className="tiny la-c">{_t("Карточка без цифр веса, если не хочешь: вес в ней только когда задана цель.")}</p>
    </div>
  );
}

// ───── Мой режим ─────
function Settings({ state, update, today, onMode, onPay }: { state: AppState; update: Upd; today: string; onMode: () => void; onPay?: () => void }) {
  const f = foodOf(state);
  const a = appOf(f);
  const t = target(state, f, today);
  const m = MODES.find((x) => x.id === (f.mode ?? 'mera'))!;
  const [avoid, setAvoid] = useState(a.avoid ?? '');
  const [bud, setBud] = useState(a.budget ? String(a.budget) : '');
  const set = (p: Partial<FoodAppState>) => update((s) => patchApp(s, () => p));
  return (
    <div className="fa-settings">
      <button type="button" className="la-card la-row" onClick={onMode}><span className="la-grow"><b>{_tj("Режим: {0}", m.l)}</b><small>{t ? _tj("{0} ккал · белок {1} г", t.k, t.p) : f.mode && f.mode !== 'mera' ? _t("Заполни рост и вес, чтобы посчитать норму") : _t("Без цифр · бесплатно")}{f.body ? ` · ${f.body.h} ${_t("см")}${f.goal ? ` · ${_tj("цель {0}", kg(f.goal))}` : ''}` : ''}</small></span><em>{_t("Сменить ›")}</em></button>
      <div className="la-card">
        <div className="lab la-lab"><span>{_t("Бюджет на еду в неделю")}</span></div>
        <div className="la-seg fa-bud">{BUDGETS.map((b) => <button key={b} type="button" aria-pressed={a.budget === b} onClick={() => { setBud(String(b)); set({ budget: b }); }}>€{b}</button>)}
          <input inputMode="numeric" value={bud} onChange={(e) => { setBud(e.target.value); const n = num(e.target.value); if (n >= 5 && n <= 1000) set({ budget: Math.round(n) }); }} aria-label={_t("Свой бюджет, €")} placeholder="€" /></div>
        <div className="lab la-lab"><span>{_t("Не ем")}</span></div>
        <input className="fa-inp" value={avoid} maxLength={120} onChange={(e) => setAvoid(e.target.value)} onBlur={() => set({ avoid: avoid.trim() || undefined })} placeholder={_t("говядина, орехи, молоко…")} />
        <label className="la-sw"><span>{_t("Напоминать о воде")}</span><input type="checkbox" checked={a.water !== false} onChange={(e) => set({ water: e.target.checked })} /></label>
        <p className="tiny">{_t("Новый план учтёт изменения; текущий остаётся, пока не нажмёшь ↻ во вкладке «План».")}</p>
      </div>
      {a.fixes && a.fixes.length > 0 && <div className="la-card"><div className="lab la-lab"><span>{_t("Принятые правки")}</span></div><ul className="fa-fixes">{a.fixes.map((x, i) => <li key={i}>{x} <button type="button" className="fa-rm" aria-label={_t("Убрать")} onClick={() => set({ fixes: a.fixes!.filter((_, k) => k !== i) })}>×</button></li>)}</ul></div>}
      {onPay && <button type="button" className="ghost-btn la-w" onClick={onPay}>{_t("Тариф «Питание»")}</button>}
    </div>
  );
}

function About() {
  const onSvc = /\/food(\/|$)/.test(location.pathname);
  const lang = (l: 'ru' | 'en') => { if (l === LANG) return; try { localStorage.setItem('lm.halal.lang', l); } catch { /* */ } location.href = l === 'en' ? '/en/food/app' : '/food/app'; };
  return (
    <div className="nk-abt fa-abt">
      <SvcAbout s="food" />
      <div className="la-card nk-aboutlinks">
        {onSvc && <div className="nk-langrow"><b>{_t("Язык")}</b><div className="la-seg" role="group"><button type="button" aria-pressed={LANG === 'ru'} onClick={() => lang('ru')}>RU</button><button type="button" aria-pressed={LANG === 'en'} onClick={() => lang('en')}>EN</button></div></div>}
        <a href="/privacy">{_t("Приватность")}<i>›</i></a>
        <a href="/terms">{_t("Условия")}<i>›</i></a>
        <a href="/contacts">{_t("Написать нам")}<i>›</i></a>
      </div>
      {onSvc && <button type="button" className="la-card nk-row" onClick={() => { location.href = '/app/'; }}><b>{_t("Это часть Living Muslim")}</b><small>{_t("Намаз, привычки, Коран и круги в одном приложении")}</small><i>›</i></button>}
      <p className="tiny la-c">{_t("План и рецепты составляет ИИ; цифры примерные. Это не медицинский совет и не фетва.")}</p>
    </div>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  plan: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  body: <><path d="M4 19c2-6 6-9 8-9s6 3 8 9" /><circle cx="12" cy="6" r="3" /></>,
  sunna: <><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" /><path d="M17 5l.5 1.5L19 7l-1.5.5L17 9l-.5-1.5L15 7l1.5-.5z" /></>,
};
