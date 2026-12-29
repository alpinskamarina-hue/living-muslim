// «Куда тебе напомнить?» (25.12.2026, mockup /mnt/project-files/comeback, approved): the assistant asks once, right after
// the first marked prayer (29.12.2026, before: the second) or the first done habit, whether to remind on this phone. The
// app opened from its icon does not wait for that: a full screen asks on the first opening (FirstRun, mockup
// /mnt/project-files/first-run-push, approved 29.12.2026) and turns on a ready set. Telegram stands
// beside the phone (src/tgRemind.ts), then email (src/mailRemind.ts). Rules of asking: src/tips.ts (mayAskRemind).
import { useEffect, useRef, useState } from 'react';
import { ANCHORS, ANCHOR_LABEL, type Anchor, type AppState, type Settings } from '../types';
import { _t } from '../i18n';
import { baseSet, DEFAULT_PREFS, enablePush, isIOS, isStandalone, iosSteps, pushSupported, welcomePush } from '../push';
import { linkPush } from '../chat';
import { sisNow } from '../sisters';
import { aiName } from '../assistant';
import { windowState, type DayTimes } from '../prayer';
import { hhmm, dayKey } from '../dates';
import { tgCheck, tgLink, tgOffered, tgOn, tgPrepare } from '../tgRemind';
import { mailAsk, mailOffered } from '../mailRemind';
import { askEmail, mayAsk } from '../emailAsk';
import { mayAskRemind, marksOf, remindAsked } from '../tips';
import { quietSec } from '../steps';
import { AiFace } from '../aiLook';
import { track } from '../usage';
import { isCloud } from '../cloud';

export type Freq = 'all' | 'day' | 'fri';
/** «Каждый намаз · Раз в день · По пятницам», the same in the sheet and in Профиль → Напоминания. */
export function FreqPick({ v, onPick }: { v: Freq; onPick: (f: Freq) => void }) {
  const list: [Freq, string, string][] = [
    ['all', _t("Каждый намаз"), _t("Время намаза, привычки после него и одно сообщение помощника в день.")],
    ['day', _t("Раз в день"), _t("Одно сообщение помощника, без времени намаза.")],
    ['fri', _t("По пятницам"), _t("Только польза в пятницу утром.")],
  ];
  return (
    <>
      <div className="rmd-freq" role="radiogroup" aria-label={_t("Как часто")}>
        {list.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={v === k} onClick={() => onPick(k)}>{l}</button>)}
      </div>
      <p className="rmd-hint">{list.find(([k]) => k === v)?.[2]}</p>
    </>
  );
}

const ASK: Record<Anchor, () => string> = {
  fajr: () => _t("Напомнить тебе о Фаджре?"), dhuhr: () => _t("Напомнить тебе о Зухре?"), asr: () => _t("Напомнить тебе об Асре?"),
  maghrib: () => _t("Напомнить тебе о Магрибе?"), isha: () => _t("Напомнить тебе об Ише?"),
};
const OF: Record<Anchor, () => string> = { fajr: () => _t("Фаджра"), dhuhr: () => _t("Зухра"), asr: () => _t("Асра"), maghrib: () => _t("Магриба"), isha: () => _t("Иши") };

type SetFn = (p: Partial<Settings>) => void;
type Step = 'ask' | 'ios' | 'tg' | 'freq' | 'sign' | 'mail' | 'done' | 'denied';

const FIRST = 'lm.firstrun';
// Opened by a link or a notification: the person came for something, the question waits for the next opening.
const plainOpen = !/[?&](go|chat|post|install|join|circle|path|from)=/.test(location.search);
/** The app on the home screen that has never asked, or where the notifications were allowed but never turned on. */
function firstRunDue(s: Settings): boolean {
  if (!isCloud || !plainOpen || !isStandalone() || !pushSupported() || tgOn()) return false;
  try { if (localStorage.getItem(FIRST)) return false; } catch { return false; }
  const p = Notification.permission, r = s.reminders;
  return p === 'default' || (p === 'granted' && !r?.on && !r?.since);
}

/** «Включить»: the system question, the ready set, this phone tied to the account, the first notification. */
async function switchOn(s: Settings, times: DayTimes, now: Date, away: boolean, set: SetFn): Promise<'' | 'denied' | 'closed' | 'unsupported' | 'fail'> {
  const r = baseSet(s.reminders);
  try {
    const e = await enablePush(s, r);
    if (e) return e !== 'denied' ? 'unsupported' : Notification.permission === 'denied' ? 'denied' : 'closed';
  } catch { return 'fail'; }
  set({ reminders: r });
  void linkPush(true);
  const next = windowState(times, now).next ?? 'fajr';
  const says = !s.quiet && !away && (r.freq ?? 'all') === 'all' && !r.before && r.prayers.includes(next);
  void welcomePush(s.quiet ? 'Living Muslim' : s.name ? _t("Ас-саляму алейкум, {0}!", s.name) : _t("Ас-саляму алейкум!"),
    says ? _t("Всё работает. Следующее напоминание: {0}, {1}.", ANCHOR_LABEL[next].ru, hhmm(times[next])) : _t("Всё работает."));
  return '';
}
const failText = (e: string) => (e === 'fail' ? _t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.") : e === 'unsupported' ? _t("Этот браузер не умеет присылать уведомления.") : '');
export function RemindHost({ state, times, now, ready, set }: { state: AppState; times: DayTimes; now: Date; ready: boolean; set: SetFn }) {
  const [open, setOpen] = useState<false | 'first' | Step>(false);
  const st = useRef(state.settings); st.current = state.settings;
  const shown = useRef(false); shown.current = Boolean(open);
  useEffect(() => {
    if (!ready || !firstRunDue(st.current)) return;
    // Another sheet can be open (consent, a visitor's welcome): wait for it to close, a minute at most.
    let n = 0;
    const t = setInterval(() => {
      if (++n > 60 || shown.current || !firstRunDue(st.current)) { clearInterval(t); return; }
      if (document.visibilityState !== 'visible' || document.querySelector('[aria-modal="true"], .dim')) return;
      clearInterval(t);
      try { localStorage.setItem(FIRST, String(Date.now())); } catch { /* */ }
      remindAsked(); track('push', 'first');
      setOpen('first');
    }, 1000);
    return () => clearInterval(t);
  }, [ready]);
  // «Сохрани свой путь»: a guest in the app from the icon, right after the question about notifications.
  useEffect(() => {
    if (!ready || !isCloud || !plainOpen || !isStandalone() || !mayAsk('install')) return;
    let n = 0;
    const t = setInterval(() => {
      if (++n > 600 || !mayAsk('install')) { clearInterval(t); return; }
      if (firstRunDue(st.current) || shown.current || document.visibilityState !== 'visible' || document.querySelector('[aria-modal="true"], .dim')) return;
      clearInterval(t);
      void askEmail('install');
    }, 1000);
    return () => clearInterval(t);
  }, [ready]);
  const m = marksOf(state);
  const seen = useRef(m);
  const live = useRef({ ready, r: state.settings.reminders });
  live.current = { ready, r: state.settings.reminders };
  useEffect(() => {
    const was = seen.current;
    seen.current = m;
    const grew = (m.prayers > was.prayers && m.prayers >= 1) || m.habits > was.habits;
    // A copy from the cloud brings many marks at once: that is not the person marking something now.
    if (!grew || m.prayers + m.habits - was.prayers - was.habits > 5) return;
    const t = setTimeout(() => {
      const ios = isIOS() && !isStandalone();
      const can = tgOffered() || (pushSupported() ? Notification.permission !== 'denied' : ios);
      if (!isCloud || !can || !live.current.ready || !mayAskRemind(live.current.r)) return;
      if (quietSec('today') || document.querySelector('[aria-modal="true"]')) return;
      remindAsked(); track('push', 'ask');
      setOpen('ask');
    }, 1200);
    return () => clearTimeout(t);
  }, [m.prayers, m.habits]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const away = sisNow(state);
  if (open === 'first') return <FirstRun s={state.settings} times={times} now={now} away={away} set={set} onNext={setOpen} />;
  return <RemindSheet s={state.settings} times={times} now={now} away={away} set={set} start={open} onClose={() => setOpen(false)} />;
}

/** The first opening from the icon: what will come, one button. */
function FirstRun({ s, times, now, away, set, onNext }: { s: Settings; times: DayTimes; now: Date; away: boolean; set: SetFn; onNext: (x: false | Step) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const next = windowState(times, now).next ?? 'fajr';
  const on = async () => {
    setBusy(true); setErr('');
    const e = await switchOn(s, times, now, away, set);
    setBusy(false);
    if (!e) { track('push', 'first_yes'); onNext('done'); return; }
    if (e === 'denied') { track('push', 'first_denied'); onNext('denied'); return; }
    setErr(failText(e));
  };
  const t = hhmm(times[next]);
  const city = s.placeBy && s.place !== _t("Моё место") ? s.place : ''; // the same words the server writes
  const like: [string, string, string][] = [
    ...(away ? [] : [[_t("Время {0}", OF[next]()), t, city ? _t("{0}, {1}. Отметь, когда прочитаешь.", city, t) : _t("Отметь, когда прочитаешь.")] as [string, string, string]]),
    [_t("Вечерние азкары"), hhmm(new Date(times.asr.getTime() + 25 * 60000)), _t("Пара минут после Асра.")],
    [_t("Круг «Семья»"), '18:12', s.me === 'f' ? _t("Амина: Ас-саляму алейкум! Как день?") : _t("Карим: Ас-саляму алейкум! Как день?")],
  ];
  return (
    <div className="fr" role="dialog" aria-modal="true" aria-labelledby="fr-h">
      <div className="fr-in">
        <AiFace s={s} size={84} className="fr-face" />
        <h2 id="fr-h">{_t("Можно, я буду напоминать?")}</h2>
        <p>{_t("Например, вот так:")}</p>
        <ul>{like.map(([a, b, c]) => <li key={a}><img src="/icon-192.png" alt="" width={38} height={38} /><span><b>{a}<time>{b}</time></b><small>{c}</small></span></li>)}</ul>
        <div className="fr-foot">
          {err && <p className="em-err" role="alert">{err}</p>}
          <button type="button" className="pri-btn big-btn" disabled={busy} onClick={() => void on()}>{busy ? _t("Включаю…") : _t("Включить уведомления")}</button>
          <button type="button" className="link-btn em-later" onClick={() => { track('push', 'first_later'); onNext(false); }}>{_t("Не сейчас")}</button>
        </div>
      </div>
    </div>
  );
}

/** «Готово! Буду напоминать»: the ready set, everything can be switched off right here. */
function BaseSet({ s, set }: { s: Settings; set: SetFn }) {
  const r = { ...DEFAULT_PREFS, ...s.reminders }, f = r.freq ?? 'all', every = f === 'all';
  const put = (p: Partial<typeof r>) => set({ reminders: { ...r, ...p } });
  const row = (title: string, sub: string, on: boolean, change: (v: boolean) => void) => (
    <label className="rmd-row">
      <span><b>{title}</b><small>{sub}</small></span>
      <span className="switch"><input type="checkbox" role="switch" checked={on} onChange={(e) => change(e.target.checked)} /><span /></span>
    </label>
  );
  return (
    <div className="rmd-set">
      {row(_t("Время намаза"), _t("все 5 намазов"), every && r.prayers.length > 0, (v) => put(v ? { prayers: [...ANCHORS], freq: 'all' } : { prayers: [] }))}
      {row(_t("Азкары"), _t("утром и вечером"), every && r.azkar === true, (v) => put(v ? { azkar: true, freq: 'all', ...(every ? {} : { prayers: [] }) } : { azkar: false }))}
      {row(_t("Сообщения из круга"), _t("и личные сообщения"), r.chat !== false, (v) => put({ chat: v }))}
      {row(aiName(s), _t("одно сообщение в день"), f !== 'fri' && r.tips !== false, (v) => put({ tips: v, ...(v && f === 'fri' ? { freq: 'day' as const } : {}) }))}
    </div>
  );
}

function RemindSheet({ s, times, now, away, set, start, onClose }: { s: Settings; times: DayTimes; now: Date; away: boolean; set: SetFn; start: Step; onClose: () => void }) {
  const next = windowState(times, now).next ?? 'fajr';
  const [step, setStep] = useState<Step>(start);
  const [back, setBack] = useState<Step>('ask');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [freq, setFreq] = useState<Freq>(s.reminders?.freq ?? 'all');
  const phone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);

  const turnOn = async () => {
    if (isIOS() && !isStandalone()) { track('push', 'ask_ios'); setStep('ios'); return; }
    setBusy(true); setErr('');
    const e = Notification.permission === 'denied' ? 'denied' : await switchOn(s, times, now, away, set);
    setBusy(false);
    if (!e) { track('push', 'ask_yes'); setStep('done'); } else if (e === 'denied') setStep('denied'); else setErr(failText(e));
  };
  const pick = (f: Freq) => { setFreq(f); track('push', `freq_${f}`); set({ reminders: { ...DEFAULT_PREFS, ...s.reminders, freq: f } }); };
  const tgDone = () => { track('push', 'tg_yes'); setStep('freq'); };
  const iosFirst = isIOS() && !isStandalone();
  const inTelegram = (title = _t("В Telegram"), sub = _t("номер телефона не нужен")) => tgOffered() && !tgOn() && <TgOpen key="tg" s={s} className="rmd-opt" onOpen={() => { track('push', 'tg_open'); setBack(step); setStep('tg'); }}>
    <i aria-hidden="true" className="tg"><TgIcon /></i>
    <span><b>{title}</b><small>{sub}</small></span>
    <em aria-hidden="true">›</em>
  </TgOpen>;
  // The sign-in sheet takes the place of this one while it is open.
  const byMail = async () => {
    setErr(''); setStep('sign');
    const r = await mailAsk(s, dayKey(now), 'sheet');
    setStep(r === 'ok' ? 'mail' : 'ask');
    if (r === 'fail') setErr(_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз."));
  };
  const later = () => { track('push', 'ask_later'); onClose(); };

  if (step === 'sign') return null;
  return (
    <>
      <div className="dim" onClick={step === 'ask' ? later : onClose} />
      <div className="sheet em-sheet rmd-sheet" role="dialog" aria-modal="true" aria-label={_t("Напоминания")}>
        <span className="em-grab" aria-hidden="true" />
        <div className="rmd-head"><AiFace s={s} size={52} /><h3>{step === 'done' ? _t("Готово! Буду напоминать") : step === 'denied' ? _t("Телефон не разрешил уведомления") : step === 'ios' ? _t("Сначала поставь меня на экран") : step === 'mail' ? _t("Готово!") : step === 'freq' ? _t("Готово! Как часто писать?") : ASK[next]()}</h3></div>
        {step === 'ask' && (
          <>
            <p className="em-p">{_t("Напомню о намазе, привычках и о том, что ты здесь начнёшь: Коран, цели, книги, уроки.")}</p>
            {iosFirst && inTelegram()}
            <button type="button" className="rmd-opt" disabled={busy} onClick={turnOn}>
              <i aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg></i>
              <span><b>{busy ? _t("Включаю…") : phone ? _t("На этот телефон") : _t("На этот компьютер")}</b><small>{_t("уведомление, без регистрации")}</small></span>
              <em aria-hidden="true">›</em>
            </button>
            {!iosFirst && inTelegram()}
            {mailOffered() && <button type="button" className="rmd-opt" disabled={busy} onClick={() => void byMail()}>
              <i aria-hidden="true" className="ml"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4.5 7 7.5 6 7.5-6" /></svg></i>
              <span><b>{_t("На почту")}</b><small>{_t("польза по пятницам, и твой путь сохранится")}</small></span>
              <em aria-hidden="true">›</em>
            </button>}
            {err && <p className="em-err" role="alert">{err}</p>}
            <button type="button" className="link-btn em-later" onClick={later}>{_t("Не сейчас")}</button>
          </>
        )}
        {step === 'tg' && <TgWait s={s} onDone={tgDone} onBack={() => setStep(back)} />}
        {step === 'ios' && (
          <>
            <p className="em-p">{_t("iPhone присылает уведомления только приложениям с иконкой.")}</p>
            <ol className="rt-steps">
              {iosSteps().map((x) => <li key={x}>{x}</li>)}
              <li>{_t("Открой с иконки, и я сразу спрошу")}</li>
            </ol>
            {inTelegram(_t("Или в Telegram"), _t("иконка не нужна"))}
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Понятно")}</button>
          </>
        )}
        {step === 'denied' && (
          <>
            <p className="em-p">{_t("Если передумаешь, это три касания:")}</p>
            <ol className="rt-steps">{(isIOS() ? [_t("Открой «Настройки» телефона"), _t("«Уведомления» → Living Muslim"), _t("Включи «Допуск уведомлений»")]
              : isStandalone() && phone ? [_t("Зажми иконку Living Muslim → «О приложении»"), _t("Нажми «Уведомления»"), _t("Включи их")]
              : [_t("Нажми на значок слева от адреса сайта"), _t("Открой «Разрешения» → «Уведомления»"), _t("Выбери «Разрешить»")]).map((x) => <li key={x}>{x}</li>)}</ol>
            {inTelegram(_t("Лучше в Telegram"), _t("работает без разрешения телефона"))}
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Понятно")}</button>
          </>
        )}
        {step === 'done' && (
          <>
            <BaseSet s={s} set={set} />
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
            <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Уведомления.")}</p>
          </>
        )}
        {step === 'mail' && (
          <>
            <p className="em-p">{_t("Письмо придёт в пятницу утром. Если тебя давно нет, напишем на 2-й и 7-й день, потом тишина.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
            <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Уведомления.")}</p>
          </>
        )}
        {step === 'freq' && (
          <>
            <FreqPick v={freq} onPick={pick} />
            <p className="rmd-next">{freq === 'all' ? _t("Первое напоминание: время {0}, {1}.", OF[next](), hhmm(times[next])) : freq === 'day' ? _t("Напишу вечером, около 19:00.") : _t("Напишу в пятницу в 9:00.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
            <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Уведомления.")}</p>
          </>
        )}
      </div>
    </>
  );
}

export const TgIcon = () => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20.5 4 3.5 11l5.5 2 2 6 3-4 4.5 3.5z" /><path d="m9 13 7-5.5" /></svg>;

/** A link to the bot, ready before the tap; the server gets the city and the assistant's name at the same moment. */
export function TgOpen({ s, className, children, onOpen }: { s: Settings; className: string; children: React.ReactNode; onOpen: () => void }) {
  const [href, setHref] = useState('');
  useEffect(() => { let live = true; tgLink().then((x) => { if (live) setHref(x); }).catch(() => {}); return () => { live = false; }; }, []);
  return <a className={className} href={href || undefined} target="_blank" rel="noopener" onClick={(e) => { if (!href) { e.preventDefault(); return; } void tgPrepare(s, s.reminders); onOpen(); }}>{children}</a>;
}

/** «Нажми Старт и вернись»: looks every few seconds and when the person comes back, for 10 minutes. */
export function TgWait({ s, onDone, onBack }: { s: Settings; onDone: () => void; onBack: () => void }) {
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    let live = true, n = 0;
    const look = async () => { if (live && document.visibilityState === 'visible' && (await tgCheck()) && live) { live = false; done.current(); } };
    const t = setInterval(() => { if (++n > 200) clearInterval(t); else void look(); }, 3000);
    const back = () => void look();
    document.addEventListener('visibilitychange', back);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, []);
  return (
    <div className="rmd-wait">
      <p className="em-p" role="status">{_t("Нажми «Старт» в Telegram и вернись сюда. Здесь всё включится само.")}</p>
      <TgOpen s={s} className="pri-btn big-btn" onOpen={() => {}}>{_t("Открыть Telegram ещё раз")}</TgOpen>
      <button type="button" className="link-btn em-later" onClick={onBack}>{_t("Назад")}</button>
    </div>
  );
}
