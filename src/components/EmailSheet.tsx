// «Почта в нужный момент» (макет 02.12): one sheet for every moment. Email (+ optional newsletter tick) → code → done,
// without leaving the app. The payment moment only asks where to send the receipt (Stripe sends it).
import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types';
import { _t } from '../i18n';
import { LANG } from '../i18n';
import { accessToken, authMe, mailConsentByEmail, mailSet, sendCode, signInWithGoogle, verifyCode } from '../auth';
import { claimByEmail, signupName } from '../cloud';
import { activeDays } from '../cweek';
import { askEmail, isOffer, registerEmailSheet, type AskResult, type Why } from '../emailAsk';
import { needConsent } from '../consent';
import { SaveOffer, savingPath } from './SavePath';
import { humanToken, warmHuman } from '../human';
import { mailAsk, mailEv, mailLost, mailTypo, mailWatch, type MailSt } from '../mailHelp';
import { MailLostBox, MailResend, MailStatus, MailTypo } from './MailHelp';
import { prevIn, welcomeHere } from '../regStatus';
import { inTg, tgFree, tgIos, tgOut } from '../inTg';

const okMail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

interface Open { why: Why; done: (r: AskResult | null) => void }

export function EmailHost({ state, today }: { state: AppState; today: string }) {
  const [open, setOpen] = useState<Open | null>(null);
  useEffect(() => {
    registerEmailSheet((why) => new Promise((done) => setOpen({ why, done })));
    return () => registerEmailSheet(null);
  }, []);
  // Moment «3 дня подряд»: something marked today and the two days before.
  const streak3 = activeDays(state, today, 3).length === 3;
  useEffect(() => {
    if (!streak3) return;
    const t = setTimeout(() => { void askEmail('streak'); }, 1500);
    return () => clearTimeout(t);
  }, [streak3]);
  if (!open) return null;
  const close = (r: AskResult | null) => { open.done(r); setOpen(null); };
  return <EmailSheet key={open.why} why={open.why} state={state} today={today} name={state.settings.name?.trim() || signupName() || authMe()?.name || ''} onClose={close} />;
}

export function EmailSheet({ why, name, onClose, state, today = '', head: head0, text: text0 }: { why: Why; name: string; state?: AppState; today?: string; onClose: (r: AskResult | null) => void; head?: string; text?: string }) {
  const [email, setEmail] = useState('');
  const [news, setNews] = useState(false);
  const offer = isOffer(why) && Boolean(state);
  const [step, setStep] = useState<'offer' | 'wait' | 'mail' | 'code' | 'lost' | 'done'>(offer ? 'offer' : 'mail');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const codeIn = useRef<HTMLInputElement>(null);
  const pay = why === 'pay';
  const prev = why === 'prev'; // «Уже заходил сюда раньше?»: out of the account just made, into the older one
  const back = why === 'back';  // «Уже есть аккаунт? Войти» (28.12.2026): an old link opened in another browser
  const old = prev || back;
  const [none, setNone] = useState(false); // no account with this email: a new one only by a tap
  const tg = inTg() && !pay;
  /** GDPR: the consent once, after the tap and before anything goes to the server. */
  const agreed = async (go: () => void) => { setStep('wait'); if (await needConsent('signin')) { savingPath(); go(); } else setStep('offer'); };
  const [hint, setHint] = useState(''); // «Похоже на опечатку»: the address they probably meant
  const mine = useRef('');              // «Оставить мой»: this one is not asked about again
  const [key, setKey] = useState('');   // the ticket of the last letter
  const [st, setSt] = useState<MailSt | ''>('');
  const [sentTo, setSentTo] = useState('');
  const [sentAt, setSentAt] = useState(0);
  const typing = useRef('');
  typing.current = code;
  useEffect(() => mailWatch(key, (x) => {
    setSt(x);
    if (mailLost(x) && !typing.current) { setErr(''); setStep((v) => (v === 'code' ? 'lost' : v)); }
  }), [key]);

  const head = head0 ? head0 : prev ? _t("Войти в прежний аккаунт") : back ? _t("Войти в свой аккаунт") : pay ? _t("Куда прислать чек?")
    : why === 'streak' ? _t("Сохрани свой путь")
    : why === 'circle' ? _t("Круг с тобой на любом телефоне")
    : why === 'install' ? _t("Сохрани свой путь")
    : why === 'halal' ? _t("Проверяй дальше бесплатно")
    : why === 'backup' ? _t("Копия в облаке")
    : why === 'remind' ? _t("На какую почту писать?")
    : why === 'peek' || why === 'onboard' ? _t("Сохрани аккаунт")
    : _t("Вход по почте");
  const text = text0 ? text0 : old ? _t("Напиши почту, с которой ты уже входишь в Living Muslim. Пришлём код.") : pay ? _t("Почта нужна для чека и чтобы поддержка была твоей на любом телефоне.")
    : why === 'streak' ? _t("Без пароля: пришлём код на почту. Отметки, круги и переписки вернутся на любом телефоне.")
    : why === 'install' ? _t("Без пароля: пришлём код на почту. Отметки, круги и переписки вернутся на любом телефоне.")
    : why === 'halal' ? _t("Войди одним нажатием, и сканер запомнит историю проверок и твои отметки «вижу знак халяль» на любом телефоне. Это бесплатно.")
    : why === 'remind' ? _t("Письмо по пятницам и если тебя давно нет. Без пароля: пришлём код, и твой путь тоже сохранится. Отписаться можно в каждом письме.")
    : why === 'peek' || why === 'onboard' ? _t("Без пароля: пришлём код на почту. После этого ты зарегистрирован, и твой путь не потеряется на другом телефоне.")
    : why === 'backup' ? _t("Войди один раз, и привычки, отметки и заметки будут сами сохраняться в облако. На новом телефоне просто войди снова, и всё вернётся.")
    : why === 'circle' ? '' : _t("Без пароля: пришлём код на почту. Так твои данные сохранятся на любом телефоне.");

  const send = async (make = false, to = email) => {
    const e = to.trim().toLowerCase();
    const t = e === mine.current ? '' : mailTypo(e);
    if (t && step !== 'code') { setErr(''); setHint(t); return; }
    setHint('');
    if (!okMail(e)) { setErr(_t("Похоже, в почте опечатка.")); return; }
    if (prev && e === authMe()?.email?.toLowerCase()) { setErr(_t("Это почта нового аккаунта, ты уже в нём. Напиши прежнюю.")); return; }
    setErr(''); setNone(false);
    if (pay) { if (news) void mailConsentByEmail(e, 'pay'); onClose({ email: e, signedIn: false }); return; }
    setBusy(true);
    const ts = await humanToken(box.current);
    const k = await mailAsk(e);
    const r = await sendCode(e, name, LANG, ts, old && !make);
    setBusy(false);
    if (r === 'fail') mailEv(k, 'err');
    // «wait»: no new letter, the earlier one is still followed
    if (r === 'ok') { setKey(k); setSt(''); setSentAt(Date.now()); }
    if (r === 'wait' && !sentAt) setSentAt(Date.now());
    if (r === 'ok' || r === 'wait') setSentTo(e);
    if (r === 'none' && back) setNone(true);
    if (r === 'ok' || r === 'wait') { setStep('code'); if (r === 'wait') setErr(_t("Письмо уже в пути. Новое можно запросить через минуту.")); setTimeout(() => codeIn.current?.focus(), 50); return; }
    setErr(r === 'none' ? _t("С этой почтой аккаунта нет. Проверь, нет ли опечатки, или попробуй другую.") : r === 'email' ? _t("Похоже, в почте опечатка.") : r === 'net' ? _t("Нет связи. Проверь интернет.") : _t("Не получилось отправить письмо. Попробуй ещё раз чуть позже."));
  };

  const verify = async () => {
    const c = code.replace(/\D/g, '');
    if (c.length < 6) { setErr(_t("Код не подошёл или устарел. Проверь письмо или запроси новый.")); return; }
    setBusy(true); setErr('');
    const s = await verifyCode(sentTo, c);
    if (!s) { mailEv(key, 'bad'); setBusy(false); setErr(_t("Код не подошёл или устарел. Проверь письмо или запроси новый.")); return; }
    if (prev) prevIn(s.user.id); else await mailSet({ news, why });
    // The app shows «Ты зарегистрирован» itself (RegStatus.tsx), so the sheet just closes there.
    if (welcomeHere) onClose({ email: sentTo, signedIn: true }); else setStep('done');
    setBusy(false);
    const t = await accessToken();
    if (t) await claimByEmail(t, s.user.id, name || s.user.name || ''); // reloads if this email already had a profile
  };

  if (step === 'wait') return null; // the consent sheet takes this place
  return (
    <>
      <div className="dim" onClick={() => step !== 'code' && step !== 'lost' && onClose(null)} />
      <div className={`sheet em-sheet${prev ? ' em-prev' : ''}`} role="dialog" aria-modal="true" aria-label={head}>
        <span className="em-grab" aria-hidden="true" />
        {step === 'offer' && state && <SaveOffer why={why} state={state} today={today}
          onGoogle={() => { if (tg) { if (tgFree()) tgOut(); else void agreed(() => setStep('mail')); } else void agreed(() => signInWithGoogle(why, false, LANG)); }}
          onMail={() => void agreed(() => setStep('mail'))} onLater={() => onClose(null)} />}
        {step === 'mail' && (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <h3 className="em-h">{head}</h3>
            {why === 'circle'
              ? <ul className="em-why"><li>{_t("Откроешь круг на новом телефоне или планшете")}</li><li>{_t("Не потеряешь чат и общие цели")}</li><li>{_t("Близкие смогут найти тебя")}</li></ul>
              : <p className="em-p">{text}</p>}
            <input className="em-in" type="email" inputMode="email" autoComplete="email" maxLength={120} placeholder={prev ? _t("Прежняя почта") : _t("Твоя почта")} aria-label={prev ? _t("Прежняя почта") : _t("Твоя почта")}
              value={email} onChange={(e) => { setEmail(e.target.value); setNone(false); setHint(''); }} onFocus={() => { if (!pay) warmHuman(box.current); }} />
            {hint && <MailTypo to={hint} yes={() => { setEmail(hint); void send(false, hint); }} no={() => { mine.current = email.trim().toLowerCase(); void send(); }} />}
            {why !== 'remind' && !old && <label className="em-chk"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /><span>{_t("Присылать полезное раз в месяц: новые курсы, Рамадан, обновления (необязательно)")}</span></label>}
            {back && !none && <p className="em-tip">{_t("Не помнишь, какая почта? Поищи в своих ящиках письмо от hello@living-muslim.app.")}</p>}
            <div ref={box} className="em-ts" />
            {err && <p className="em-err" role="alert">{err}</p>}
            {none && <button type="button" className="link-btn em-make" disabled={busy} onClick={() => void send(true)}>{_t("Создать новый аккаунт с этой почтой")}</button>}
            <button type="submit" className={`pri-btn big-btn${pay ? ' em-gold' : ''}`} disabled={busy}>{busy ? _t("Отправляю код…") : pay ? _t("Перейти к оплате") : _t("Получить код")}</button>
            {tg && <>
              {tgFree() && <><div className="em-or"><span>{_t("или")}</span></div>
              <button type="button" className="g-btn" onClick={tgOut}><GoogleG />{tgIos() ? _t("Google: открыть в Safari") : _t("Google: открыть в браузере")}</button></>}
              <p className="em-note">{_t("Внутри Telegram вход через Google часто не срабатывает.")}</p>
            </>}
            {!pay && !tg && !offer && <>
              <div className="em-or"><span>{_t("или")}</span></div>
              <button type="button" className="g-btn" disabled={busy} onClick={() => signInWithGoogle(why, news, LANG, old)}><GoogleG />{prev ? _t("Другой аккаунт Google") : _t("Продолжить с Google")}</button>
            </>}
            {/* The password is asked by the sheet of the landing: its pause after five mistakes and «Забыл пароль?» are there. */}
            {(back || why === 'other' || why === 'profile') && <button type="button" className="link-btn em-pw" disabled={busy} onClick={() => { location.href = '/?home&login'; }}>{_t("Войти по паролю")}</button>}
            <button type="button" className="link-btn em-later" onClick={() => (offer ? setStep('offer') : onClose(null))}>{offer ? _t("Назад") : pay ? _t("Отмена") : prev ? _t("Остаться в новом") : why === 'circle' ? _t("Пропустить") : _t("Позже")}</button>
            {pay && <p className="em-note">{_t("Оплата через Stripe. Данные карты мы не видим.")}</p>}
          </form>
        )}
        {step === 'code' && (
          <form onSubmit={(e) => { e.preventDefault(); void verify(); }}>
            <h3 className="em-h">{_t("Код в письме")}</h3>
            <p className="em-to"><b>{sentTo}</b><button type="button" className="link-btn" onClick={() => { setStep('mail'); setCode(''); setErr(''); }}>{_t("Изменить")}</button></p>
            <MailStatus st={st} />
            <input ref={codeIn} className="em-in em-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder={_t("Код из письма")} aria-label={_t("Код из письма")}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <div ref={box} className="em-ts" />
            {err && <p className="em-err" role="alert">{err}</p>}
            <button type="submit" className="pri-btn big-btn" disabled={busy}>{busy ? _t("Проверяю…") : _t("Готово")}</button>
            <MailResend key={sentAt} from={sentAt} busy={busy} go={() => { setCode(''); setEmail(sentTo); void send(false, sentTo); }} />
            {!prev && <p className="em-note">{_t("После входа всё, что есть на телефоне, сохраняется в профиле.")}</p>}
          </form>
        )}
        {step === 'lost' && (
          <form onSubmit={(e) => { e.preventDefault(); if (st === 'noaddr' && email.trim().toLowerCase() === sentTo) { setErr(_t("Это тот же адрес. Исправь его или возьми другую почту.")); return; } void send(); }}>
            <h3 className="em-h">{_t("Письмо не дошло")}</h3>
            <MailLostBox st={st} />
            <input className="em-in em-bad" type="email" inputMode="email" autoComplete="email" maxLength={120} aria-label={_t("Твоя почта")} value={email} onChange={(e) => { setEmail(e.target.value); setNone(false); setHint(''); }} />
            {hint && <MailTypo to={hint} yes={() => { setEmail(hint); void send(false, hint); }} no={() => { mine.current = email.trim().toLowerCase(); void send(); }} />}
            <div ref={box} className="em-ts" />
            {err && <p className="em-err" role="alert">{err}</p>}
            {none && <button type="button" className="link-btn em-make" disabled={busy} onClick={() => void send(true)}>{_t("Создать новый аккаунт с этой почтой")}</button>}
            <button type="submit" className="pri-btn big-btn" disabled={busy}>{busy ? _t("Отправляю код…") : st !== 'noaddr' && email.trim().toLowerCase() === sentTo ? _t("Отправить ещё раз") : _t("Отправить на исправленный адрес")}</button>
            {!tg && <button type="button" className="g-btn em-g2" disabled={busy} onClick={() => signInWithGoogle(why, news, LANG, old)}><GoogleG />{prev ? _t("Другой аккаунт Google") : _t("Продолжить с Google")}</button>}
            <button type="button" className="link-btn em-later" onClick={() => { setErr(''); setStep('code'); }}>{_t("Письмо всё же пришло, ввести код")}</button>
          </form>
        )}
        {step === 'done' && (
          <div className="em-done">
            <h3 className="em-h">{_t("Готово, данные сохранены")}</h3>
            <p className="em-p">{_t("Теперь можно войти по этой почте на любом телефоне.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={() => onClose({ email: sentTo, signedIn: true })}>{_t("Хорошо")}</button>
          </div>
        )}
      </div>
    </>
  );
}

/** Google's own «G» (brand colours, as Google's sign-in guidelines ask). */
export function GoogleG() {
  return (
    <svg className="g-logo" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
    </svg>
  );
}
