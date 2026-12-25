// «Куда тебе напомнить?» (25.12.2026, mockup /mnt/project-files/comeback, approved): the assistant asks once, right after
// the second marked prayer or the first done habit, whether to remind on this phone, then how often. Telegram stands
// beside the phone (src/tgRemind.ts), then email (src/mailRemind.ts). Rules of asking: src/tips.ts (mayAskRemind).
import { useEffect, useRef, useState } from 'react';
import { type Anchor, type AppState, type Settings } from '../types';
import { _t } from '../i18n';
import { DEFAULT_PREFS, enablePush, isIOS, isStandalone, pushSupported } from '../push';
import { windowState, type DayTimes } from '../prayer';
import { hhmm, dayKey } from '../dates';
import { tgCheck, tgLink, tgOffered, tgPrepare } from '../tgRemind';
import { mailAsk, mailOffered } from '../mailRemind';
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
export function RemindHost({ state, times, now, ready, set }: { state: AppState; times: DayTimes; now: Date; ready: boolean; set: SetFn }) {
  const [open, setOpen] = useState(false);
  const m = marksOf(state);
  const seen = useRef(m);
  const live = useRef({ ready, r: state.settings.reminders });
  live.current = { ready, r: state.settings.reminders };
  useEffect(() => {
    const was = seen.current;
    seen.current = m;
    const grew = (m.prayers > was.prayers && m.prayers >= 2) || m.habits > was.habits;
    // A copy from the cloud brings many marks at once: that is not the person marking something now.
    if (!grew || m.prayers + m.habits - was.prayers - was.habits > 5) return;
    const t = setTimeout(() => {
      const ios = isIOS() && !isStandalone();
      const can = tgOffered() || (pushSupported() ? Notification.permission !== 'denied' : ios);
      if (!isCloud || !can || !live.current.ready || !mayAskRemind(live.current.r)) return;
      if (quietSec('today') || document.querySelector('[aria-modal="true"]')) return;
      remindAsked(); track('push', 'ask');
      setOpen(true);
    }, 1200);
    return () => clearTimeout(t);
  }, [m.prayers, m.habits]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return <RemindSheet s={state.settings} times={times} now={now} set={set} onClose={() => setOpen(false)} />;
}

function RemindSheet({ s, times, now, set, onClose }: { s: Settings; times: DayTimes; now: Date; set: SetFn; onClose: () => void }) {
  const next = windowState(times, now).next ?? 'fajr';
  const [step, setStep] = useState<'ask' | 'ios' | 'tg' | 'freq' | 'sign' | 'mail'>('ask');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [freq, setFreq] = useState<Freq>(s.reminders?.freq ?? 'all');
  const phone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);

  const turnOn = async () => {
    if (isIOS() && !isStandalone()) { track('push', 'ask_ios'); setStep('ios'); return; }
    setBusy(true); setErr('');
    const r = { ...DEFAULT_PREFS, ...s.reminders, on: true, since: new Date().toISOString() };
    try {
      const e = await enablePush(s, r);
      if (!e) { track('push', 'ask_yes'); set({ reminders: r }); setStep('freq'); }
      else setErr(e === 'denied' ? _t("Телефон не разрешил уведомления. Их можно включить позже: Профиль → Настройки → Напоминания.") : _t("Этот браузер не умеет присылать уведомления."));
    } catch { setErr(_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")); }
    setBusy(false);
  };
  const pick = (f: Freq) => { setFreq(f); track('push', `freq_${f}`); set({ reminders: { ...DEFAULT_PREFS, ...s.reminders, freq: f } }); };
  const tgDone = () => { track('push', 'tg_yes'); setStep('freq'); };
  const iosFirst = isIOS() && !isStandalone();
  const inTelegram = tgOffered() && <TgOpen key="tg" s={s} className="rmd-opt" onOpen={() => { track('push', 'tg_open'); setStep('tg'); }}>
    <i aria-hidden="true" className="tg"><TgIcon /></i>
    <span><b>{_t("В Telegram")}</b><small>{_t("номер телефона не нужен")}</small></span>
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
        <div className="rmd-head"><AiFace s={s} size={52} /><h3>{step === 'mail' ? _t("Готово!") : step === 'freq' ? _t("Готово! Как часто писать?") : ASK[next]()}</h3></div>
        {step === 'ask' && (
          <>
            <p className="em-p">{_t("Напомню о намазе, привычках и о том, что ты здесь начнёшь: Коран, цели, книги, уроки.")}</p>
            {iosFirst && inTelegram}
            <button type="button" className="rmd-opt" disabled={busy} onClick={turnOn}>
              <i aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg></i>
              <span><b>{busy ? _t("Включаю…") : phone ? _t("На этот телефон") : _t("На этот компьютер")}</b><small>{_t("уведомление, без регистрации")}</small></span>
              <em aria-hidden="true">›</em>
            </button>
            {!iosFirst && inTelegram}
            {mailOffered() && <button type="button" className="rmd-opt" disabled={busy} onClick={() => void byMail()}>
              <i aria-hidden="true" className="ml"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4.5 7 7.5 6 7.5-6" /></svg></i>
              <span><b>{_t("На почту")}</b><small>{_t("польза по пятницам, и твой путь сохранится")}</small></span>
              <em aria-hidden="true">›</em>
            </button>}
            {err && <p className="em-err" role="alert">{err}</p>}
            <button type="button" className="link-btn em-later" onClick={later}>{_t("Не сейчас")}</button>
          </>
        )}
        {step === 'tg' && <TgWait s={s} onDone={tgDone} onBack={() => setStep('ask')} />}
        {step === 'ios' && (
          <>
            <p className="em-p">{_t("iPhone присылает напоминания, только если приложение стоит на экране «Домой». Это два касания:")}</p>
            <ol className="rt-steps">
              <li>{_t("Внизу Safari нажми «Поделиться» ⬆︎")}</li>
              <li>{_t("Пролистай и выбери «На экран \"Домой\"»")}</li>
              <li>{_t("Открой Living Muslim с иконки: Профиль → Настройки → Напоминания.")}</li>
            </ol>
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Понятно")}</button>
          </>
        )}
        {step === 'mail' && (
          <>
            <p className="em-p">{_t("Письмо придёт в пятницу утром. Если тебя давно нет, напишем на 2-й и 7-й день, потом тишина.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
            <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Напоминания.")}</p>
          </>
        )}
        {step === 'freq' && (
          <>
            <FreqPick v={freq} onPick={pick} />
            <p className="rmd-next">{freq === 'all' ? _t("Первое напоминание: время {0}, {1}.", OF[next](), hhmm(times[next])) : freq === 'day' ? _t("Напишу вечером, около 19:00.") : _t("Напишу в пятницу в 9:00.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
            <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Напоминания.")}</p>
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
