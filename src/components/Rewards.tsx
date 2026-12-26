// «1 действие = 3 часа» on the screen (src/rewards.ts; mockup /mnt/project-files/reward-days): the first hours explained by
// Юсуф / Марьям, a short line for the later ones, «Мои часы» in Профиль, the strip in «Сервисы», «Открыть за свои часы» in the
// plans of a service, the badge «Первая тысяча».
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AppState } from '../types';
import type { GoTo } from '../guide';
import { AiFace } from '../aiLook';
import { currentSec } from '../aiNudge';
import { aiName } from '../assistant';
import { cloudMe } from '../cloud';
import { plural } from '../dates';
import { askEmail } from '../emailAsk';
import { _t, LOC } from '../i18n';
import { localNick, myNameNow, openNick } from '../nickPick';
import { openPerson } from '../person';
import { claims, myDays, DAY_SVCS, HOURS_MAX, daysMet, daysNews, daysTold, doneSteps, gotTitle, gotWhy, nextStep, REWARD_STEPS, setClaims, spendHours, STEP_H, syncDays, useDays, useFirst, type Got, type RewardStep } from '../rewards';
import { quietSec } from '../steps';
import { paidUntil, payMode } from '../svcStore';
import { track } from '../usage';
import { useMe } from '../regStatus';
import { InstallSheet } from './InstallBanner';
import { SvcShare } from './SvcShare';
import { inviteSpec } from './SvcSpecs';

const hWord = (n: number) => plural(n, _t("час"), _t("часа"), _t("часов"));
/** «3 часа», «1 день 3 часа» */
export const hoursN = (h: number) => {
  const d = Math.floor(h / 24), r = h % 24;
  return [d ? `${d} ${plural(d, _t("день"), _t("дня"), _t("дней"))}` : '', r || !d ? `${r} ${hWord(r)}` : ''].filter(Boolean).join(' ');
};
const sumH = (g: Got[]) => g.reduce((a, x) => a + x.h, 0);
const stepsN = (n: number) => `${n} ${plural(n, _t("шаг"), _t("шага"), _t("шагов"))}`;
const dateOf = (iso: string) => new Date(iso).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
const timeOf = (iso: string) => new Date(iso).toLocaleString(LOC, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const PIC: Record<string, ReactNode> = {
  at: <><circle cx="12" cy="12" r="4" /><path d="M16 8v5.5a2.500 2.500 0 0 0 5 0V12a9 9 0 1 0-3.500 7.100" /></>,
  circle: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-4 3-6 6-6s6 2 6 6" /><circle cx="17" cy="9" r="2.300" /><path d="M17 14c2.500 0 4 2 4 5" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  book: <><path d="M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6z" /><path d="M12 6v13.500" /></>,
  share: <><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="18" cy="18" r="2.500" /><path d="M8.200 10.800l7.600-3.600M8.200 13.200l7.600 3.600" /></>,
  leaf: <><path d="M12 21v-8" /><path d="M12 13c0-4 3-7 8-7 0 5-3 8-8 7zM12 16c0-3-2.500-5.500-7-5.500 0 4 2.500 6.500 7 5.500z" /></>,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  bell: <><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" /><path d="M10 20h4" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2.500" /><path d="M11 18h2" /></>,
  plus: <><circle cx="10" cy="8" r="3.500" /><path d="M3 20c.5-4 3.500-6 7-6s6.500 2 7 6M19 8v6M16 11h6" /></>,
  week: <><rect x="4" y="5" width="16" height="15" rx="2.500" /><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" /></>,
};
const Pic = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" aria-hidden="true">{PIC[k] ?? PIC.plus}</svg>;
const picOf = (k: Got['k']) => (k === 'week' ? 'week' : k === 'ref' ? 'share' : REWARD_STEPS.find((s) => s.k === k)?.ic ?? 'plus');

/** The brass coin «+3 часа» / «27 часов». */
function Coin({ n, plus, size = '' }: { n: number; plus?: boolean; size?: '' | 's' | 'xs' }) {
  return <span className={`rwd-coin ${size}`} aria-hidden="true"><b>{plus ? `+${n}` : n}</b><i>{hWord(n)}</i></span>;
}

function StepRow({ s, onGo }: { s: RewardStep; onGo: () => void }) {
  return <button type="button" className="rwd-st" onClick={onGo}><i><Pic k={s.ic} /></i><span><b>{s.t}</b><small>{s.sub}</small></span><em>+{_t("{0} ч", STEP_H)}</em></button>;
}

/** Where each step is done. Some open a sheet over the screen: that part is drawn here. */
function useStepGo(onGo: (t: GoTo) => void): [(s: RewardStep) => void, ReactNode] {
  const [over, setOver] = useState<'' | 'invite' | 'install'>('');
  const go = (s: RewardStep) => {
    track('days', `go_${s.k}`);
    if (s.go === 'nick') openNick('line');
    else if (s.go === 'acct') void askEmail('other');
    else if (s.go === 'invite' || s.go === 'install') setOver(s.go);
    else onGo(s.go);
  };
  const el = over === 'invite' ? createPortal(<SvcShare spec={inviteSpec()} onClose={() => setOver('')} />, document.body)
    : over === 'install' ? createPortal(<InstallSheet onClose={() => setOver('')} />, document.body) : null;
  return [go, el];
}

// ───── The host: once in App ─────

/** Reports the steps of this phone, asks the server what is due and tells about new days: the first time a sheet that explains
 *  what they are for, later one line that goes away by itself. A friend who came gets a sheet, because there is something to answer. */
export function RewardHost({ state, ready, onGo }: { state: AppState; ready: boolean; onGo: (t: GoTo) => void }) {
  const { on, days, news } = useDays();
  const [show, setShow] = useState<Got[] | null>(null);
  const [go, over] = useStepGo(onGo);
  const c = claims(state).join();
  setClaims(c ? c.split(',') : []);
  // on opening, and when a step is done on this phone
  useEffect(() => { const t = setTimeout(() => { void syncDays(); }, 1200); return () => clearTimeout(t); }, [c]);
  useEffect(() => {
    let last = Date.now();
    const now = () => { last = Date.now(); void syncDays(); };
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last > 5 * 60000) now(); };
    // a circle or a message: only while one of them is still to be counted
    const did = () => { const g = new Set(myDays()?.got.map((x) => x.k)); if (!g.has('circle') || !g.has('msg')) now(); };
    const evs = ['lm:nick', 'lm:auth'];
    evs.forEach((e) => window.addEventListener(e, now));
    window.addEventListener('lm:did', did);
    document.addEventListener('visibilitychange', back);
    return () => { evs.forEach((e) => window.removeEventListener(e, now)); window.removeEventListener('lm:did', did); document.removeEventListener('visibilitychange', back); };
  }, []);
  const friend = news.find((g) => g.k === 'friend' && g.uid && g.who);
  const met = daysMet();
  const big = !met || Boolean(friend);
  // Not over another sheet; a sheet does not come during worship, reading or a chat, one line may (except worship).
  useEffect(() => {
    if (!on || !news.length || show || !ready) return;
    const look = () => {
      if (document.querySelector('[aria-modal="true"]')) return;
      const chat = Boolean(document.querySelector('.cc-compose, .up-new'));
      if (big ? chat || (quietSec(currentSec()) && currentSec() !== 'circle') : quietSec(currentSec()) && !['circle', 'chat', 'dm'].includes(currentSec())) return;
      setShow(daysNews());
    };
    const t = setTimeout(look, 250), i = setInterval(look, 1500);
    return () => { clearTimeout(t); clearInterval(i); };
  }, [on, news, show, ready, big]);
  const close = () => { setShow(null); daysTold(); };
  if (!days) return over as JSX.Element | null;
  return (
    <>
      {show && (big
        ? friend && met ? <FriendSheet g={friend} n={sumH(show)} onClose={close} onInvite={() => { close(); go(REWARD_STEPS.find((s) => s.k === 'friend')!); }} />
          : <FirstDay state={state} got={show} left={days.hours} onClose={close} onStep={(s) => { close(); go(s); }} />
        : <DayToast state={state} got={show} left={days.hours} onClose={close} onOpen={() => { close(); onGo({ profile: 'days' }); }} />)}
      {over}
    </>
  );
}

function RwSheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <>
      <div className="dim nkt-dim" onClick={onClose} />
      <div className="sheet nkt-sheet rwd-sheet" role="dialog" aria-modal="true" aria-label={label}><span className="em-grab" aria-hidden="true" />{children}</div>
    </>, document.body);
}

/** The first time: what the days are and what they are for. */
function FirstDay({ state, got, left, onClose, onStep }: { state: AppState; got: Got[]; left: number; onClose: () => void; onStep: (s: RewardStep) => void }) {
  const s = state.settings, she = s.me === 'f', nick = localNick(), name = myNameNow(state).split(' ')[0];
  const inv = got.find((g) => g.k === 'invited');
  const next = nextStep();
  const n = sumH(got);
  const text = inv?.who ? _t("{0} зовёт тебя сюда, и за это вы оба получили по {1}. Всего у тебя {2} любого платного сервиса.", inv.who, hoursN(inv.h), hoursN(left))
    : got.length === 1 && got[0].k === 'nick' ? (s.me ? _t(she ? "Ты взяла ник @{0} и получила {1} любого платного сервиса." : "Ты взял ник @{0} и получил {1} любого платного сервиса.", nick, hoursN(n)) : _t("За ник @{0} у тебя {1} любого платного сервиса.", nick, hoursN(n)))
      : _t("У тебя {0} любого платного сервиса: {1}.", hoursN(left), got.map((g) => gotWhy(g.k)).join(', '));
  return (
    <RwSheet label={_t("Твои часы")} onClose={onClose}>
      <div className="nkt-who"><AiFace s={s} size={40} /><span><b>{aiName(s)}</b><small>{she ? _t("твоя помощница") : _t("твой помощник")}</small></span></div>
      <div className="rwd-ctr"><Coin n={n} plus /><h3>{name ? _t("Часы твои, {0}", name) : _t("Часы твои")}</h3><p>{text}</p></div>
      <div className="rwd-box"><b>{payMode() ? _t("Зачем они?") : _t("Зачем они, если сейчас всё бесплатно?")}</b><p>{payMode() ? _t("За свои часы можно открыть любой платный сервис без оплаты. Часы не сгорают.") : _t("Позже часть сервисов станет платной. Тогда откроешь любой за свои часы, без оплаты. Часы не сгорают.")}</p></div>
      {next && <><div className="rwd-lbl"><span>{_t("Следующие часы")}</span></div><StepRow s={next} onGo={() => onStep(next)} />
        <button type="button" className="pri-btn big-btn" onClick={() => onStep(next)}>{next.k === 'circle' ? _t("Выбрать круг") : next.t}</button></>}
      <button type="button" className="link-btn nkt-later" onClick={onClose}>{next ? _t("Позже") : _t("Хорошо")}</button>
    </RwSheet>
  );
}

function FriendSheet({ g, n, onClose, onInvite }: { g: Got; n: number; onClose: () => void; onInvite: () => void }) {
  return (
    <RwSheet label={_t("{0} уже здесь", g.who)} onClose={onClose}>
      <div className="rwd-ctr"><Coin n={n} plus /><h3>{_t("{0} уже здесь", g.who)}</h3><p>{_t("Твоё приглашение сработало: вы оба получили по {0}.", hoursN(g.h))}</p></div>
      <button type="button" className="pri-btn big-btn" onClick={() => { onClose(); openPerson(g.uid!); }}>{_t("Написать: {0}", g.who)}</button>
      <button type="button" className="ghost-btn" onClick={onInvite}>{_t("Позвать ещё")}</button>
      <button type="button" className="link-btn nkt-later" onClick={onClose}>{_t("Закрыть")}</button>
    </RwSheet>
  );
}

/** «+3 часа за круг · в запасе 9 часов»: goes away by itself. Above the field in a chat. */
function DayToast({ state, got, left, onClose, onOpen }: { state: AppState; got: Got[]; left: number; onClose: () => void; onOpen: () => void }) {
  const [up] = useState(() => Boolean(document.querySelector('.cc-compose')));
  useEffect(() => { const t = setTimeout(onClose, 7000); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className={`rwd-toast${up ? ' up' : ''}`} role="status">
      <AiFace s={state.settings} size={38} />
      <span className="rwd-tx"><b>{got.length === 1 ? _t("+{0} {1}", hoursN(got[0].h), gotWhy(got[0].k)) : _t("+{0} в запас", hoursN(sumH(got)))}</b><small>{_t("В запасе {0} любого сервиса", hoursN(left))}</small></span>
      <button type="button" onClick={onOpen}>{_t("Мои часы")}</button>
    </div>, document.body);
}

// ───── Профиль → «Мои часы» ─────

export function DaysPage({ onGo }: { onGo: (t: GoTo) => void }) {
  const { days } = useDays();
  const me = useMe();
  const [go, over] = useStepGo(onGo);
  const [all, setAll] = useState(false);
  const [allGot, setAllGot] = useState(false);
  useEffect(() => { track('days', 'open'); void syncDays(); }, []);
  const done = doneSteps();
  const todo = REWARD_STEPS.filter((s) => !done.has(s.k));
  const doneN = REWARD_STEPS.length - todo.length;
  const left = days?.hours ?? 0;
  const got = days?.got ?? [];
  const guest = !cloudMe();
  const wk = Math.min(5, days?.week ?? 0);
  return (
    <div className="rwd">
      <div className="rwd-hero">
        <span><small>{_t("В запасе")}</small><strong>{hoursN(left)}</strong><small>{_t("любого платного сервиса")}</small></span>
        <Coin n={left} size="s" />
        <div className="rwd-dots" role="img" aria-label={_t("Сделано {0} из {1}", doneN, REWARD_STEPS.length)}>{REWARD_STEPS.map((s, i) => <u key={s.k} className={i < doneN ? 'f' : ''} />)}</div>
      </div>
      {guest ? <button type="button" className="rwd-warn" onClick={() => go(REWARD_STEPS[0])}><Pic k="at" /><span>{doneN > 0 ? _t("Возьми ник, и за сделанное тоже засчитаются часы.") : _t("Возьми ник, и часы начнут копиться.")}</span></button>
        : !me && <button type="button" className="rwd-warn" onClick={() => go(REWARD_STEPS.find((s) => s.k === 'acct')!)}><Pic k="lock" /><span>{_t("Часы пока только на этом телефоне. Сохрани аккаунт, чтобы не потерять.")}</span></button>}
      {days?.inv != null && <p className="rwd-warn" role="note"><Pic k="plus" /><span>{days.inv ? _t("{0} зовёт тебя сюда.", days.inv) : _t("Тебя позвал друг.")} {me ? _t("Начни пользоваться: вступи в круг, пройди урок или зайди завтра. Часы получите оба.") : _t("Сохрани аккаунт и начни пользоваться, тогда часы получите оба.")}</span></p>}
      {left >= HOURS_MAX && <p className="rwd-note">{_t("Запас полный: больше {0} не копится. Открой за них сервис, и часы пойдут снова.", hoursN(HOURS_MAX))}</p>}

      <div className="rwd-lbl"><span>{_t("Получи ещё")}</span><em>{_t("1 шаг = {0}", hoursN(STEP_H))}</em></div>
      {(all ? todo : todo.slice(0, 3)).map((s) => <StepRow key={s.k} s={s} onGo={() => go(s)} />)}
      {todo.length > 3 && !all && <button type="button" className="link-btn rwd-more" onClick={() => setAll(true)}>{_t("Ещё {0}", stepsN(todo.length - 3))}</button>}
      <div className="rwd-st off"><i><Pic k="week" /></i><span><b>{_t("Неделя с Living Muslim")}</b><small>{_t("Заходи 5 дней из 7. Сейчас {0} из 5", wk)}</small></span><em>+{_t("{0} ч", STEP_H)}</em></div>
      {done.has('friend') && <StepRow s={{ ...REWARD_STEPS.find((s) => s.k === 'friend')!, t: _t("Посоветовать ещё другу") }} onGo={() => go(REWARD_STEPS.find((s) => s.k === 'friend')!)} />}

      {got.length > 0 && <>
        <div className="rwd-lbl"><span>{_t("Уже получено")}</span></div>
        {(allGot ? got : got.slice(0, 3)).map((g, i) => <div key={i} className="rwd-st dn"><i><Pic k={picOf(g.k)} /></i><span><b>{gotTitle(g)}</b><small>{dateOf(g.at)}</small></span><em>+{hoursN(g.h)}</em></div>)}
        {got.length > 3 && !allGot && <button type="button" className="link-btn rwd-more" onClick={() => setAllGot(true)}>{_t("Все {0}", got.length)}</button>}
      </>}
      {(days?.spent.length ?? 0) > 0 && <>
        <div className="rwd-lbl"><span>{_t("Открыто за часы")}</span></div>
        {days!.spent.slice(0, 10).map((x, i) => <div key={i} className="rwd-st dn"><i><Pic k="book" /></i><span><b>{svcName(x.svc)}</b><small>{dateOf(x.at)}</small></span><em>−{hoursN(x.h)}</em></div>)}
      </>}
      <div className="rwd-box"><b>{_t("Как это работает")}</b>
        <p>{payMode() ? _t("За свои часы открываешь любой платный сервис: арабский, английский, питание, тренировки или книги с ИИ.") : _t("Сейчас всё бесплатно, часы не тратятся. Когда часть сервисов станет платной, откроешь за них арабский, английский, питание, тренировки или книги с ИИ.")}</p>
        <p>{_t("Каждый шаг считается один раз, часы не сгорают. За намаз, Коран, пост и садаку часов нет: это между тобой и Аллахом.")}</p></div>
      <div className="rwd-box rwd-rule"><b>{_t("Когда часы засчитываются")}</b>
        <p>{_t("Когда шаг сделан на самом деле. Просто нажать кнопку мало.")}</p>
        <p><b>{_t("За друга:")}</b> {_t("друг пришёл по твоей ссылке, сохранил аккаунт (почта или Google) и начал пользоваться: вступил в круг, написал, прошёл урок, ведёт привычку или зашёл на другой день. Если друг только открыл ссылку, часов пока нет.")}</p>
        <p><b>{_t("За привычку:")}</b> {_t("она выполнена в 3 разных дня.")}</p>
        <p><b>{_t("За урок:")}</b> {_t("он пройден до конца, не меньше 3 минут.")}</p>
        <p><b>{_t("За напоминания:")}</b> {_t("они подключены и могут до тебя дойти.")}</p></div>
      {over}
    </div>
  );
}
const svcName = (id: string) => ({ arabic: _t("Арабский"), english: _t("Английский"), food: _t("Питание"), workout: _t("Тренировки"), books: _t("Книги с ИИ"), nikah: _t("Никах") } as Record<string, string>)[id] ?? id;

/** The row in Профиль, near the top. */
export function DaysRow({ onOpen }: { onOpen: () => void }) {
  const { on, days } = useDays();
  useMe();
  if (!on) return null;
  const left = days?.hours ?? 0, more = REWARD_STEPS.filter((s) => !doneSteps().has(s.k)).length;
  return (
    <button type="button" className="rwd-strip rwd-row" onClick={onOpen}>
      <Coin n={left} size="xs" />
      <span><b>{_t("Мои часы")}</b><small>{left ? (more ? _t("{0} в запасе, ещё {1}", hoursN(left), stepsN(more)) : _t("{0} в запасе", hoursN(left))) : _t("1 шаг = {0} любого платного сервиса", hoursN(STEP_H))}</small></span>
      <i aria-hidden="true">›</i>
    </button>
  );
}

/** «Сервисы» → «Премиум». */
export function DaysStrip({ onOpen }: { onOpen?: () => void }) {
  const { on, days } = useDays();
  if (!on || !onOpen) return null;
  const left = days?.hours ?? 0;
  return (
    <button type="button" className="rwd-strip" onClick={onOpen}>
      <Coin n={left} size="xs" />
      <span><b>{left ? _t("У тебя {0} в запасе", hoursN(left)) : _t("Копи часы сервисов")}</b><small>{!left ? _t("1 шаг = {0} любого платного сервиса", hoursN(STEP_H)) : payMode() ? _t("Открой за них любой сервис") : _t("Сейчас всё бесплатно, часы не тратятся")}</small></span>
      <i aria-hidden="true">›</i>
    </button>
  );
}

/** In the plans of a service (PaySheet): open it for my own hours. Nothing while there are none. */
export function SpendDays({ id, onPaid, onOpened }: { id: string; onPaid: () => void; /** the rest of the plans is not needed any more */ onOpened: () => void }) {
  const { on, days } = useDays();
  const left = days?.hours ?? 0;
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [until, setUntil] = useState('');
  if (!on || !DAY_SVCS.includes(id)) return null;
  if (until) return <p className="rwd-ok" role="status">✓ {_t("Открыто до {0}", timeOf(until))}</p>;
  if (left < STEP_H) return null;
  const v = Math.min(left, n || Math.min(24, left));
  const end = new Date(Math.max(Date.now(), paidUntil(id) ?? 0) + v * 36e5).toISOString();
  const open = async () => {
    setBusy(true); setMsg('');
    const u = await spendHours(id, v);
    setBusy(false);
    if (!u) { setMsg(_t("Не получилось. Проверь интернет и попробуй ещё раз.")); return; }
    setUntil(u); onOpened(); onPaid();
  };
  return (
    <div className="rwd-spend">
      <b>{_t("Открыть за свои часы")}</b><small>{_t("В запасе {0}. Карта не нужна.", hoursN(left))}</small>
      <div className="rwd-num">
        <button type="button" aria-label={_t("Меньше")} disabled={busy || v <= STEP_H} onClick={() => setN(v - STEP_H)}>−</button>
        <span aria-live="polite"><strong>{hoursN(v)}</strong><small>{_t("Открыт до {0}", timeOf(end))}</small></span>
        <button type="button" aria-label={_t("Больше")} disabled={busy || v >= left} onClick={() => setN(v + STEP_H)}>+</button>
      </div>
      <p className="rwd-sum"><span>{_t("Останется")}</span><b>{hoursN(left - v)}</b></p>
      <button type="button" className="svs-b1 w" disabled={busy} onClick={open}>{busy ? _t("Открываю…") : _t("Открыть на {0}", hoursN(v))}</button>
      {msg && <p className="nkt-msg" role="alert">{msg}</p>}
      <p className="tiny svs-c">{_t("Потом сервис просто закроется, списаний не будет.")}</p>
      <div className="rwd-or">{_t("или оплатить")}</div>
    </div>
  );
}

// ───── «Первая тысяча» ─────

const Star = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.300 3.900 4.400-1.100-1.100 4.400 3.900 2.300-3.900 2.300 1.100 4.400-4.400-1.100-2.300 3.900-2.300-3.900-4.400 1.100 1.100-4.400L2.500 12l3.900-2.300-1.100-4.400 4.400 1.100z" /></svg>;
/** Next to a name in a circle. */
export function FirstMark({ uid }: { uid: string }) {
  return useFirst(uid) ? <span className="rwd-mini" title={_t("Первая тысяча")}><Star />1000</span> : null;
}
/** On the profile: with the number. */
export function FirstBadge({ uid }: { uid: string }) {
  const n = useFirst(uid);
  return n ? <span className="rwd-first"><Star /><span><b>{_t("Первая тысяча")}</b><small>{_t("№ {0} из 1000", n)}</small></span></span> : null;
}
