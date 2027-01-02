// «Ты зарегистрирован» (макет 06.12, вариант Б). The ✓ / «!» on the profile photo, what a tap on the photo shows,
// the one-time welcome screen after signing in, and the status line at the top of Profile.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppState, Settings } from '../types';
import { _t, LANG } from '../i18n';
import { signInWithGoogle } from '../auth';
import { askEmail } from '../emailAsk';
import { cloudAt } from '../dataSafe';
import { linkPush } from '../chat';
import { CLAIMED, myCircles } from '../cloud';
import { baseSet, enablePush, pushState } from '../push';
import { useInvites } from './Nick';
import { cameBack, setWelcomeHere, dayMonth, profileFilled, regAt, regDateOnce, signOutAsk, useMe, viaGoogle, welcomeCall, welcomeDue, welcomeSeen, type WelcomeInfo } from '../regStatus';
import { GoogleG } from './EmailSheet';
import { PathNums, pathSaved } from './SavePath';
import { AiFace } from '../aiLook';
import { dayKey } from '../dates';
import { easySoon } from '../easyIn';
import { mailAskDue, mailAsked, mailOn, mailRemind } from '../mailRemind';
import { track } from '../usage';

const onClaude = () => typeof location !== 'undefined' && /claude|anthropic/.test(location.hostname);

/** The small mark on the photo: green ✓ = account, amber «!» = guest. */
export function RegDot() {
  const me = useMe();
  if (onClaude()) return null;
  return me
    ? <span className="rg-dot ok" aria-hidden="true"><svg viewBox="0 0 12 12" width="9" height="9"><path d="M2.5 6.3 5 8.6 9.6 3.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
    : <span className="rg-dot gu" aria-hidden="true">!</span>;
}

/** Status words for screen readers on the photo button. */
export const regLabel = (signed: boolean) => (signed ? _t("Профиль, зарегистрирован") : _t("Профиль, гость"));

function Tick({ on }: { on: boolean }) {
  return <i className={`rg-t${on ? '' : ' no'}`} aria-hidden="true">{on ? '✓' : ''}</i>;
}

function whenText(t: number): string {
  if (!t) return '';
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? _t("сегодня {0}", hm) : `${dayMonth(t, LANG)} ${hm}`;
}

/** A tap on the photo. Guest: a sheet «Ты пока гость» with the two ways to save. Signed in: a small card with the account. */
export function MePeek({ state, name, onProfile, onClose }: { state: AppState; name: string; onProfile: () => void; onClose: () => void }) {
  const me = useMe();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  const filled = profileFilled(state);
  const s = state.settings;
  const f = s.me === 'f';
  const who = [s.me === 'f' ? _t("сестра") : s.me === 'm' ? _t("брат") : '', s.place || '', state.habits.length ? _t("привычек: {0}", state.habits.length) : ''].filter(Boolean).join(', ');
  if (me) {
    const at = regAt(), c = cloudAt();
    return createPortal(
      <>
        <div className="rg-scrim" onClick={onClose} />
        <div className="rg-pop" role="dialog" aria-label={_t("Мой аккаунт")}>
          <span className="rg-badge ok">✓ {f ? _t("Зарегистрирована") : _t("Зарегистрирован")}{at ? ` ${_t("с {0}", dayMonth(at, LANG))}` : ''}</span>
          <b className="rg-mail">{me.email}</b>
          <small>{[viaGoogle() ? _t("Вход через Google") : _t("Вход по почте"), c ? _t("копия в облаке {0}", whenText(c)) : _t("всё сохраняется в облаке")].join(' · ')}</small>
          <button type="button" className="rg-row" onClick={() => { onClose(); onProfile(); }}>{_t("Мой профиль")}<i aria-hidden="true">›</i></button>
          <button type="button" className="rg-row rg-out" onClick={() => { onClose(); void signOutAsk(); }}>{_t("Выйти")}</button>
        </div>
      </>, document.body);
  }
  return createPortal(
    <>
      <div className="dim rg-dim" onClick={onClose} />
      <div className="sheet rg-sheet" role="dialog" aria-modal="true" aria-label={_t("Ты пока гость")}>
        <span className="em-grab" aria-hidden="true" />
        <div className="rg-who"><span className="me-av" aria-hidden="true">{(name || '?').slice(0, 1).toUpperCase()}</span>
          <span><b>{name || _t("Гость")}</b><span className="rg-badge gu">● {_t("Гость: аккаунта ещё нет")}</span></span></div>
        <p className="rg-p">{_t("Всё, что ты отмечаешь, хранится только на этом телефоне. Сменишь телефон или почистишь браузер, и путь начнётся заново.")}</p>
        <div className="rg-list">
          <div><Tick on={filled} /><span>{filled ? (who ? _t("Профиль заполнен: {0}", who) : _t("Профиль заполнен")) : _t("Профиль: брат или сестра, город, первая привычка")}</span></div>
          <div><Tick on={false} /><span>{_t("Аккаунт: копия в облаке, вход с любого телефона")}</span></div>
        </div>
        <button type="button" className="g-btn" onClick={() => signInWithGoogle('peek', false, LANG)}><GoogleG />{_t("Сохранить через Google")}</button>
        <button type="button" className="ghost-btn rg-mailbtn" onClick={() => { onClose(); void askEmail('peek'); }}>{_t("Сохранить по почте")}</button>
        <div className="rg-links">
          <button type="button" className="link-btn" onClick={() => { onClose(); onProfile(); }}>{_t("Открыть профиль")}</button>
          <button type="button" className="link-btn" onClick={onClose}>{_t("Позже")}</button>
        </div>
      </div>
    </>, document.body);
}

/** Once after a new sign-in on this phone: «Ты зарегистрирован». Also learns the registration date of older accounts quietly. */
export function WelcomeHost({ name, she, s, state, set }: { name: string; she: boolean; s: Settings; state: AppState; set: (p: Partial<Settings>) => void }) {
  const me = useMe();
  const [due, setDue] = useState(false);
  const [info, setInfo] = useState<WelcomeInfo | null>(null);
  const [ask, setAsk] = useState<'' | 'due' | 'open'>(''); // «Писать тебе по пятницам?» after this screen
  const [path] = useState(pathSaved); // came from «Сохрани свой путь» through Google (a new page)
  useEffect(() => { setWelcomeHere(!onClaude()); return () => setWelcomeHere(false); }, []);
  useEffect(() => {
    if (onClaude()) return;
    setInfo(null); setAsk('');
    if (welcomeDue()) {
      setDue(true);
      let live = true;
      // the letter is sent first, the tick «раз в месяц» of the sign-in is saved by then
      void welcomeCall(LANG, she).then((x) => { if (live) setInfo(x); return mailAskDue(); }).then((x) => { if (live && x) setAsk((a) => a || 'due'); });
      return () => { live = false; };
    } else regDateOnce(LANG);
  }, [me?.id]);
  if (!me) return null;
  if (ask === 'open') return <MailAsk s={s} email={me.email} onClose={() => setAsk('')} />;
  if (!due) return null;
  const close = () => { pathSaved(true); welcomeSeen(); setDue(false); if (ask === 'due' && !mailOn() && !easySoon()) { mailAsked(); track('push', 'mail_ask'); setAsk('open'); } else setAsk(''); };
  const n = (name || me.name || '').trim().split(/\s+/)[0];
  const back = cameBack();
  const returning = back || Boolean(info && !info.fresh);
  if ((path || pathSaved()) && !returning) return createPortal(
    <>
      <div className="dim" />
      <div className="sheet em-sheet sp-done" role="dialog" aria-modal="true" aria-label={_t("Твой путь сохранён")}>
        <span className="em-grab" aria-hidden="true" />
        <div className="rg-big" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
        <h3 className="em-h">{_t("Твой путь сохранён")}</h3>
        <p className="em-p">{_t("Намазы, привычки, цели, заметки и круги теперь есть и в твоём аккаунте {0}. Копия обновляется сама.", me.email)}</p>
        {she && <p className="em-p">{_t("«Мой цикл» остаётся только на этом телефоне: если его почистить, эти записи не вернутся.")}</p>}
        <button type="button" className="pri-btn big-btn" onClick={close} autoFocus>{_t("Хорошо")}</button>
        <p className="em-note">{_t("Выключить копию: Профиль → Аккаунт и вход → Мои данные.")}</p>
        {info?.fresh && <button type="button" className="link-btn em-later" onClick={() => void askEmail('prev')}>{_t("Войти в прежний аккаунт")}</button>}
      </div>
    </>, document.body);
  return createPortal(
    <div className="rg-welcome" role="dialog" aria-modal="true" aria-label={_t("Ты зарегистрирован")}>
      <div className="rg-wbox">
        <div className="rg-big" aria-hidden="true"><svg viewBox="0 0 24 24" width="36" height="36"><path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
        <h2 className="rg-h">{returning ? (n ? _t("С возвращением, {0}", n) : _t("С возвращением")) : she ? (n ? _t("Ты зарегистрирована, {0}", n) : _t("Ты зарегистрирована")) : (n ? _t("Ты зарегистрирован, {0}", n) : _t("Ты зарегистрирован"))}</h2>
        <p className="rg-sub">
          {returning ? _t("Твой аккаунт {0} снова на этом телефоне.", me.email) : _t("Аккаунт {0} создан.", me.email)}
          {info?.sent ? ` ${_t("Минут через 15 придёт письмо о том, с чего начать.")}` : ''}
        </p>
        {returning ? <><PathNums state={state} /><BackList /></> : <div className="rg-list card-like">
          <div><Tick on /><span>{_t("Привычки и намазы сохраняются в облаке")}</span></div>
          <div><Tick on /><span>{viaGoogle() ? _t("Войдёшь с любого телефона через Google") : _t("Войдёшь с любого телефона по этой почте")}</span></div>
          <div><Tick on /><span>{_t("Круги, никах и оплата привязаны к тебе")}</span></div>
        </div>}
        {!info?.fresh && !back && <p className="rg-note">{_t("Значок ✓ у твоей фотографии наверху значит: аккаунт есть, всё сохраняется.")}</p>}
        <button type="button" className="pri-btn big-btn" onClick={close} autoFocus>{_t("Отлично")}</button>
        {returning ? <PushHere key={me.id} s={s} set={set} />
          // One person, one account (28.12.2026): Google with another email quietly makes a second, empty one.
          : info?.fresh && <div className="rg-prev">
            <b>{she ? _t("Уже заходила сюда раньше?") : _t("Уже заходил сюда раньше?")}</b>
            <span>{_t("Тогда твои круги, ник и приглашения в прежнем аккаунте. Этот аккаунт новый.")}</span>
            <button type="button" className="ghost-btn" onClick={() => void askEmail('prev')}>{_t("Войти в прежний аккаунт")}</button>
          </div>}
      </div>
    </div>, document.body);
}

/** One question, once: letters on Fridays and when the person is away. */
function MailAsk({ s, email, onClose }: { s: Settings; email: string; onClose: () => void }) {
  const [st, setSt] = useState<'' | 'busy' | 'fail' | 'on'>('');
  const yes = async () => { setSt('busy'); setSt((await mailRemind(true, s, dayKey(new Date()), 'signin')) ? 'on' : 'fail'); };
  const no = () => { track('push', 'mail_no'); onClose(); };
  return createPortal(
    <>
      <div className="dim" />
      <div className="sheet em-sheet rmd-sheet ma-sheet" role="dialog" aria-modal="true" aria-labelledby="ma-h">
        <span className="em-grab" aria-hidden="true" />
        <div className="rmd-head"><AiFace s={s} size={52} /><h3 id="ma-h">{st === 'on' ? _t("Готово!") : _t("Писать тебе по пятницам?")}</h3></div>
        {st === 'on' ? <>
          <p className="em-p" role="status">{_t("Письмо придёт в пятницу утром. Если тебя давно нет, напишем на 2-й и 7-й день, потом тишина.")}</p>
          <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Хорошо")}</button>
          <p className="em-note">{_t("Изменить или выключить: Профиль → Настройки → Уведомления.")}</p>
        </> : <>
          <p className="em-p">{_t("Утром в пятницу: аят и одно дело на день. Если пропадёшь, напомним на 2-й и 7-й день, потом тишина.")}</p>
          {st === 'fail' && <p className="em-err" role="alert">{_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")}</p>}
          <button type="button" className="pri-btn big-btn" disabled={st === 'busy'} onClick={() => void yes()}>{st === 'busy' ? _t("Включаю…") : _t("Да, пишите мне")}</button>
          <button type="button" className="link-btn em-later" onClick={no}>{_t("Нет, спасибо")}</button>
          <p className="em-note">{_t("На {0}. Отписаться можно в любом письме.", email)}</p>
        </>}
      </div>
    </>, document.body);
}

/** Back in an account: what is waiting there. */
function BackList() {
  const inv = useInvites();
  return (
    <div className="rg-list card-like">
      <div><Tick on /><span>{myCircles().length ? _t("Твои круги и ник на месте") : _t("Круги, никах и оплата привязаны к тебе")}</span></div>
      <div><Tick on /><span>{inv.length ? _t("Приглашения ждут во вкладке «Круг»") : _t("Привычки и намазы сохраняются в облаке")}</span></div>
    </div>
  );
}

/** Notifications of this phone go to the account it is in now; not allowed yet: «Включить уведомления». */
function PushHere({ s, set }: { s: Settings; set: (p: Partial<Settings>) => void }) {
  const me = useMe();
  const [st, setSt] = useState<'' | 'ask' | 'busy' | 'on'>('');
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    void pushState().then((x) => {
      if (!live) return;
      if (x === 'on') { if (localStorage.getItem(CLAIMED) === me?.id) void linkPush(true); }
      // the phone still allows them and the person had them on: they come back by themselves
      else if (x === 'off' && s.reminders?.on && localStorage.getItem(CLAIMED) === me?.id) void on();
      else if (x !== 'no') setSt((v) => v || 'ask');
    }).catch(() => {});
    return () => { live = false; };
  }, [me?.id, s.reminders?.on]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = async () => {
    setSt('busy'); setErr('');
    const r = baseSet(s.reminders);
    try {
      const e = await enablePush(s, r);
      if (!e) { set({ reminders: r }); await linkPush(true); setSt('on'); return; }
      setErr(e === 'denied' ? _t("Телефон не разрешил уведомления. Их можно включить позже: Профиль → Настройки → Уведомления.") : _t("Этот браузер не умеет присылать уведомления."));
    } catch { setErr(_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")); }
    setSt('ask');
  };
  if (!st) return null;
  return (
    <>
      {st === 'on' ? <p className="rg-note" role="status">✓ {_t("Уведомления включены")}</p>
        : <button type="button" className="ghost-btn" disabled={st === 'busy'} onClick={() => void on()}>{_t("Включить уведомления")}</button>}
      {err && <p className="em-err" role="alert">{err}</p>}
    </>
  );
}

/** Top of Profile: «✓ Зарегистрирован с 6 декабря · почта» or «Ты пока гость · Сохранить». */
export function RegLine({ she, onSave }: { she?: boolean; onSave?: () => void }) {
  const me = useMe();
  if (onClaude()) return null;
  if (me) {
    const at = regAt();
    return <small className="rg-line ok">✓ {at ? (she ? _t("Зарегистрирована с {0}", dayMonth(at, LANG)) : _t("Зарегистрирован с {0}", dayMonth(at, LANG))) : she ? _t("Зарегистрирована") : _t("Зарегистрирован")} · {me.email}</small>;
  }
  return (
    <span className="rg-line gu"><span>{_t("Ты пока гость: данные только на этом телефоне")}</span>
      <button type="button" className="rg-save" onClick={(e) => { e.stopPropagation(); if (onSave) onSave(); else void askEmail('profile'); }}>{_t("Сохранить")}</button></span>
  );
}
