// Voice calls in chats of two (24.12.2026): the call screen over the whole app, the little tab of a folded call, the button in the
// chat's header, the line in the chat and «Кто может мне звонить». The engine is src/calls.ts.
import { useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { currentCircle } from '../cloud';
import { localNick } from '../nickPick';
import { dmOf, type Dm } from '../dm';
import { isIOS, isStandalone } from '../push';
import type { DayTimes } from '../prayer';
import type { Msg } from '../chat';
import { _t, _tj, LOC } from '../i18n';
import { plural } from '../dates';
import { useWide } from '../wide';
import { RoadBtn, RoadNote } from './OnRoad';
import { Live } from './Live';
import { lenOf, noTalk } from '../callHist';
import {
  answerCall, camCall, camHush, callCan, callPicture, callSettings, callSettingsSet, callsReady, callVideo, closeCall, turnCam, declineWith, foldCall, hangUp, initCalls, muteCall, setCallPrayer, startCall, useCall,
  type Call, type CallSettings,
} from '../calls';

export const mmss = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export const Down = () => <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 14.8c0-6.4 18-6.4 18 0l-.4 1.8-4.6-.9-.5-2.9a11 11 0 0 0-7 0L8 15.7l-4.6.9z" /></svg>;

export function useSec(since: number) {
  const [, tick] = useState(0);
  useEffect(() => { if (!since) return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [since]);
  return since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0;
}

/** Where to switch the microphone on, for this phone. */
export function micHow() {
  if (isIOS()) return isStandalone() ? _t("Закрой приложение и открой снова, айфон спросит ещё раз. Если не спросил: Настройки → Safari → Микрофон → Разрешить.") : _t("Настройки → Safari → Микрофон → Разрешить. Потом обнови страницу.");
  if (/android/i.test(navigator.userAgent)) return isStandalone() ? _t("Подержи значок Living Muslim → «О приложении» → Разрешения → Микрофон.") : _t("Нажми значок слева от адреса сайта → Разрешения → Микрофон.");
  return _t("Нажми значок слева от адреса сайта и разреши микрофон.");
}

/** The same for the camera, step by step. An iPhone asks again after a restart of the app; since iOS 18 the browsers are under «Приложения». */
export function camHow(call = false): string[] {
  const ua = navigator.userAgent, back = call ? _t("Вернись и позвони снова.") : _t("Вернись и войди в созвон.");
  if (isIOS()) {
    const br = /CriOS/.test(ua) ? 'Chrome' : /YaBrowser/.test(ua) ? _t("Яндекс Браузер") : /FxiOS/.test(ua) ? 'Firefox' : 'Safari';
    const way = Number(/OS (\d+)_/.exec(ua)?.[1] ?? 18) >= 18 ? _t("Настройки → Приложения → {0} → Камера → Разрешить", br) : _t("Настройки → {0} → Камера → Разрешить", br);
    return isStandalone() ? [_t("Закрой приложение и открой снова: айфон спросит про камеру ещё раз."), _t("Не спросил? {0}.", way), back]
      : [`${way}.`, call ? _t("Обнови страницу и позвони снова.") : _t("Обнови страницу и войди в созвон.")];
  }
  if (/android/i.test(ua)) return isStandalone() ? [_t("Подержи значок Living Muslim на экране телефона → «О приложении»."), _t("Разрешения → Камера → Разрешить."), _t("Вернись сюда и нажми «Попробовать снова».")]
    : [_t("Нажми значок слева от адреса сайта."), _t("Разрешения → Камера → Разрешить."), _t("Вернись сюда и нажми «Попробовать снова».")];
  return [_t("Нажми значок слева от адреса сайта."), _t("Разреши камеру."), _t("Вернись сюда и нажми «Попробовать снова».")];
}

/** The last screen: a clear reason instead of silence. */
function whyOf(c: Call): { h: string; t?: string; s?: string; again?: boolean; voice?: boolean } {
  const first = c.name.split(' ')[0] || _t("Человек");
  switch (c.why) {
    case 'done': return { h: _t("Звонок завершён"), s: '' };
    case 'missed': return c.sent ? { h: _t("Не отвечает"), t: _t("Человек не в сети"), s: _t("Мы отправили ему уведомление о звонке."), again: true, voice: true }
      : c.sent === null ? { h: _t("Не отвечает"), s: _t("Пропущенный звонок останется в чате."), again: true, voice: true }
      : { h: _t("Не отвечает"), t: _t("Уведомление не ушло"), s: _t("У собеседника выключены уведомления. Пропущенный звонок он увидит в чате."), again: true, voice: true };
    case 'declined': return { h: _t("Сейчас не может говорить"), t: _t("Звонок отклонён"), s: _t("Можно оставить голосовое."), voice: true };
    case 'busy': return { h: _t("Занято"), t: _t("Идёт другой разговор"), s: _t("Попробуй через пару минут."), again: true, voice: true };
    case 'fail': return { h: _t("Связь прервалась"), t: _t("Слабый интернет"), s: _t("Не получилось восстановить связь за 20 секунд."), again: true };
    case 'net': return { h: _t("Не удалось соединиться"), t: _t("Телефоны не нашли друг друга"), s: _t("Так бывает в мобильном интернете. Попробуйте оба через Wi-Fi."), again: true, voice: true };
    case 'mic': return { h: _t("Звонок не начался"), t: _t("Нет доступа к микрофону"), s: micHow(), again: true };
    case 'micbusy': return { h: _t("Звонок не начался"), t: _t("Микрофон занят"), s: _t("Его использует другое приложение или его нет на этом устройстве."), again: true };
    case 'slow': return { h: _t("Слишком много звонков"), t: _t("Подожди немного"), s: _t("Уже было несколько звонков подряд. Напиши или попробуй через 10 минут."), voice: true };
    case 'sister': return { h: _t("Звонок недоступен"), s: _t("Сестра выключила звонки в этом чате.") };
    case 'sister_me': return { h: _t("Звонок недоступен"), s: _t("Ты выключила звонки с братьями. Включить можно в Профиль → Приватность.") };
    case 'offline': return { h: _t("Нет интернета"), s: _t("Проверь связь и позвони снова."), again: true };
    default: return { h: _t("Звонок недоступен"), s: _t("{0} сейчас не принимает звонки.", first) };
  }
}

/** Once in the app: listens for calls and draws the call over any tab. */
export function CallHost({ times, onChat }: { times: DayTimes; onChat: (code: string) => void }) {
  const c = useCall();
  const t = useRef(times); t.current = times;
  useEffect(() => {
    setCallPrayer(() => { const now = Date.now(); return (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).some((a) => { const d = now - t.current[a].getTime(); return d >= 0 && d < 20 * 60000; }); });
    initCalls();
  }, []);
  const strip = Boolean(c?.min);
  if (!c) return null;
  return createPortal(strip ? <Strip c={c} /> : <Screen c={c} onChat={onChat} />, document.body);
}

/** Where the tab was left: the side and how high, until the page is reloaded. */
let tabAt = { left: false, y: 0 };
/** A folded call (30.12.2026, Ильгиз: neither the menu on top nor the one below may be covered): a small tab at the edge of
 *  the screen that can be dragged away. The name comes out under the mouse. */
export function FoldTab({ icon, title, note, time, warn, amber, onOpen, children }: { icon: string; title: string; note: string; time: string; warn?: boolean; amber?: boolean; onOpen: () => void; children?: ReactNode }) {
  const [at, setAt] = useState(tabAt);
  const wide = useWide(); // a tablet and a laptop have their menu on the left: there only up and down
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; top: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const down = (e: PE) => { moved.current = false; drag.current = { x: e.clientX, y: e.clientY, top: box.current!.getBoundingClientRect().top, on: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PE) => {
    const d = drag.current; if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
    d.on = moved.current = true;
    // between the header and the tabs: there it can never cover a menu
    const h = window.innerHeight, y = Math.min(h - 150, Math.max(76, d.top + e.clientY - d.y));
    setAt(tabAt = { left: wide === 'phone' && e.clientX < window.innerWidth / 2, y: y / h });
  };
  const up = () => { drag.current = null; };
  return (
    <div ref={box} className={`vcall-tab${at.left && wide === 'phone' ? ' left' : ''}${warn ? ' warn' : ''}${amber ? ' amber' : ''}`} style={at.y ? { top: `${at.y * 100}%`, bottom: 'auto' } : undefined}>
      <button type="button" className="vcall-tab-b" aria-label={`${title}, ${note}. ${_t("Вернуться")}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={() => { if (moved.current) { moved.current = false; return; } onOpen(); }}>
        <Ic e={icon} /><small>{time}</small>
      </button>
      <div className="vcall-tab-l"><b>{title}</b>{children ?? <span>{note === time ? _t("Вернуться") : note}</span>}</div>
    </div>
  );
}

function Strip({ c }: { c: Call }) {
  const s = useSec(c.since);
  const note = c.phase === 'talk' ? mmss(s) : c.phase === 'lost' ? _t("Восстанавливаем связь…") : c.phase === 'out' ? _t("Звоним…") : _t("Соединяем…");
  return <FoldTab icon={c.cam || c.their ? 'cam' : '📞'} title={c.name} note={note} time={c.phase === 'talk' ? mmss(s) : '…'} warn={c.phase === 'lost'} onOpen={() => foldCall(false)} />;
}

export function Btn({ cls = '', label, onClick, children, on }: { cls?: string; label: string; onClick: () => void; children: React.ReactNode; on?: boolean }) {
  return <button type="button" className="vcall-b" aria-pressed={on} onClick={onClick}><span className={cls}>{children}</span><small>{label}</small></button>;
}

function Screen({ c, onChat }: { c: Call; onChat: (code: string) => void }) {
  const s = useSec(c.phase === 'end' ? 0 : c.since);
  const d = dmOf(c.code);
  const from = d?.src?.startsWith('c:') ? d.src.slice(2) : '';
  const here = currentCircle()?.code === c.code;
  const end = c.phase === 'end' ? whyOf(c) : null;
  const box = useRef<HTMLDivElement>(null);
  // the pictures: theirs large and mine in the small window, or the other way round after a tap on it
  const [swap, setSwap] = useState(false);
  const [hush, setHush] = useState(false);
  const calling = c.phase !== 'end' && c.phase !== 'in', met = c.phase === 'talk' || c.phase === 'lost';
  const mine = calling && c.cam ? callPicture('me') : null, theirs = met && c.their === 1 ? callPicture('they') : null;
  const meBig = Boolean(mine) && (!met || (swap && Boolean(theirs)));
  const big = meBig ? mine : theirs, small = met ? (meBig ? theirs : mine) : null;
  const phone = useRef(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches).current;
  const mir = c.back ? '' : 'mir';
  useEffect(() => { if (!c.their) setHush(false); }, [c.their]);
  useEffect(() => {
    box.current?.focus();
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = o; };
  }, []);
  const line = end ? (c.why === 'done' ? _t("Звонок завершён · {0}", mmss(c.sec)) : end.h)
    : c.phase === 'in' ? (c.video ? (from ? _t("Видеозвонок · {0}", from) : _t("Звонит тебе с видео")) : from ? _t("Звонит тебе · {0}", from) : _t("Звонит тебе"))
      : c.phase === 'out' ? (c.video ? _t("Видеозвонок · Звоним…") : _t("Звоним…")) : c.phase === 'join' ? _t("Соединяем…") : mmss(s);
  const net = c.phase === 'lost' ? _t("Восстанавливаем связь…") : c.phase !== 'talk' || !c.net ? '' : c.net === 3 ? _t("Связь хорошая") : c.net === 2 ? _t("Связь слабая") : _t("Связь плохая");
  // «В чат» keeps the talk going in the tab. Called from another chat, it only folds: the person stays in the chat where they were.
  const toChat = () => { foldCall(true); if (here) onChat(c.code); };
  const leave = (voice = false) => { closeCall(); onChat(c.code); if (voice) setTimeout(() => window.dispatchEvent(new Event('lm-chat-voice')), 500); };
  const who = { code: c.code, uid: c.uid, name: c.name, color: c.color, avatar: c.avatar ?? d?.avatar, photo: c.photo ?? '' } as Pick<Dm, 'code' | 'uid' | 'name' | 'color' | 'avatar' | 'photo'>;
  return (
    <div className={`vcall p-${c.phase}${big ? ' vcam' : ''}`} role="dialog" aria-modal="true" aria-label={_t("Звонок: {0}", c.name)} tabIndex={-1} ref={box}>
      {big && <div className="vcam-big"><Live key={meBig ? 'me' : 'they'} st={big} cls={meBig ? mir : ''} /></div>}
      {big ? <div className="vcam-top"><h2>{c.name}</h2><p aria-live="polite">{line}</p></div> : <div className="vcall-arch">
        <span className={`vcall-ava${c.phase === 'in' || c.phase === 'out' ? ' ring' : ''}`}><Ava pick={c.avatar} color={c.color} photo={c.photo} name={c.name} size={126} /></span>
        <h2>{c.name}</h2>
        <p aria-live="polite">{line}</p>
      </div>}
      <div className="vcall-mid">
        {small && <button type="button" className="vcam-me" aria-label={_t("Поменять картинки местами")} onClick={() => { if (theirs) setSwap(!swap); }}><Live key={meBig ? 'they' : 'me'} st={small} cls={meBig ? '' : mir} /></button>}
        {net && !(big && c.phase === 'talk' && c.net === 3) && <div className={`vcall-net n${c.phase === 'lost' ? 0 : c.net}`}><i /><i /><i /><span>{net}</span></div>}
        {!end && c.phase !== 'in' && <RoadNote quiet={c.quiet ?? 0} />}
        {met && (c.weak || c.their === 3) && <div className="vcall-why" role="status"><b>{_t("Видео на паузе")}</b>{_t("Голос идёт. Картинка вернётся сама, когда связь станет лучше.")}</div>}
        {met && c.their === 2 && <div className="vcall-net"><span>{_t("Камера собеседника на паузе, голос идёт")}</span></div>}
        {calling && c.say && c.say !== 'camno' && <div className="vcall-why" role="status">{c.say === 'old' ? _t("У собеседника ещё старая версия приложения: видео он не увидит. Голос идёт.") : _t("Камера не нашлась или занята другой программой.")}</div>}
        {met && c.can && c.their === 1 && !c.cam && !hush && <div className="vmeet-off" role="status">
          <span><b>{d?.gender === 'f' ? _t("{0} включила камеру", c.name.split(' ')[0]) : _t("{0} включил камеру", c.name.split(' ')[0])}</b>{_t("Тебя не видно, твоя выключена")}</span>
          <button type="button" className="go" onClick={camCall}>{_t("Включить")}</button>
          <button type="button" className="x" aria-label={_t("Закрыть")} onClick={() => setHush(true)}><Ic e="close" /></button></div>}
        {(c.phase === 'talk' && c.muted) && <div className="vcall-net"><span>{_t("Тебя не слышно, микрофон выключен")}</span></div>}
        {c.phase === 'out' && localNick() && <div className="vcall-net"><span className="vcall-as">{_t("Ты звонишь как @{0}", localNick())}</span></div>}
        {c.phase === 'out' && c.sent !== null && <div className="vcall-net"><span>{c.sent ? _t("Отправили уведомление") : _t("Уведомления у собеседника выключены")}</span></div>}
        {c.phase === 'in' && c.noMic && <div className="vcall-why"><b>{_t("Нет доступа к микрофону")}</b>{micHow()}</div>}
        {end && c.why !== 'done' && (end.t || end.s) && <div className="vcall-why">{end.t && <b>{end.t}</b>}{end.s}</div>}
        {c.phase === 'in' && (
          <div className="vcall-qk">
            {[_t("Перезвоню позже"), _t("Я на намазе")].map((x) => <button key={x} type="button" onClick={() => declineWith(x)}>{x}</button>)}
          </div>
        )}
      </div>
      <div className="vcall-bs">
        {c.phase === 'in' ? <>
          <Btn cls="red" label={_t("Отклонить")} onClick={hangUp}><Down /></Btn>
          <Btn cls="grn" label={c.video && c.can ? _t("Голосом") : _t("Ответить")} onClick={() => void answerCall()}><Ic e="📞" /></Btn>
          {c.video && c.can && <Btn cls="grn" label={_t("С видео")} onClick={() => void answerCall(true)}><Ic e="cam" /></Btn>}
        </> : end ? (c.why === 'done' ? null : <>
          {end.voice && <Btn label={_t("Голосовое")} onClick={() => leave(true)}><Ic e="🎙" /></Btn>}
          {end.again && <Btn cls="grn" label={_t("Снова")} onClick={() => void startCall(who, c.video && callVideo(c.code))}><Ic e={c.video && callVideo(c.code) ? 'cam' : '📞'} /></Btn>}
          <Btn label={_t("В чат")} onClick={() => leave()}><Ic e="💬" /></Btn>
        </>) : <>
          <Btn cls={c.muted ? 'wht' : ''} on={c.muted} label={c.muted ? _t("Без звука") : _t("Микрофон")} onClick={muteCall}><Ic e={c.muted ? 'mic-off' : '🎙'} /></Btn>
          {c.can && <Btn cls={c.cam ? 'wht' : ''} on={c.cam} label={_t("Камера")} onClick={camCall}><Ic e={c.cam ? 'cam' : 'cam-off'} /></Btn>}
          {c.cam && phone && <Btn label={_t("Повернуть")} onClick={turnCam}><Ic e="flip" /></Btn>}
          {!c.cam && <RoadBtn />}
          {(met || !c.cam) && <Btn label={here ? _t("В чат") : _t("Свернуть")} onClick={toChat}><Ic e="💬" /></Btn>}
          <Btn cls="red" label={c.phase === 'out' ? _t("Отменить") : _t("Завершить")} onClick={hangUp}><Down /></Btn>
        </>}
      </div>
      {c.say === 'camno' && calling && <>
        <div className="dim" onClick={camHush} />
        <div className="sheet vroom-ask vmeet-sheet" role="dialog" aria-modal="true" aria-label={_t("Камера")}>
          <h3>{_t("Камера не включилась")}</h3>
          <p>{_t("Нет разрешения. Тебя не видно, но звонок продолжается. Чтобы разрешить камеру:")}</p>
          <ol className="vmeet-how">{camHow(true).map((x) => <li key={x}>{x}</li>)}</ol>
          <button type="button" className="pri-btn" onClick={camCall}>{_t("Попробовать снова")}</button>
          <button type="button" className="link-btn" onClick={camHush}>{_t("Остаться без камеры")}</button>
        </div>
      </>}
    </div>
  );
}

/** The phone in the header of a chat of two: only when a call is possible at all. The camera next to it: only for people on the owner's list. */
export function CallBtn({ d }: { d: Dm }) {
  const [can, setCan] = useState('');
  const [cam, setCam] = useState(false);
  useEffect(() => {
    let alive = true, t = 0;
    const ask = async () => {
      const r = document.visibilityState === 'visible' ? await callCan(d.code) : 'later';
      if (!alive) return;
      if (r !== 'later') { setCan(r); setCam(callVideo(d.code)); }
      // both have to write first: the button comes by itself soon after the reply
      if (r === 'first' || r === 'later') t = window.setTimeout(ask, 15000);
    };
    void ask();
    return () => { alive = false; clearTimeout(t); };
  }, [d.code, d.blocked]);
  if (can !== 'ok') return null;
  return <>
    {cam && <button type="button" className="wa-hbtn vcall-hb vcall-hv" aria-label={_t("Позвонить с видео")} onClick={() => void startCall(d, true)}><Ic e="cam" /></button>}
    <button type="button" className="wa-hbtn vcall-hb" aria-label={_t("Позвонить")} onClick={() => void startCall(d)}><Ic e="📞" /></button>
  </>;
}

/** An arrow: to them, from them, missed. */
export const Arr = ({ k }: { k: 'in' | 'out' | 'miss' }) => <svg className={`vcall-arr ${k}`} viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={k === 'out' ? 'M7 17L17 7M9 7h8v8' : 'M17 7L7 17M15 17H7V9'} /></svg>;

const hadTalk = (m: Msg) => m.ref?.k === 'done' || (m.ref?.s ?? 0) > 0;
/** A line about a call that I missed. */
export const isMissed = (m: Msg | undefined, me: string | null) => Boolean(m && m.kind === 'event' && m.ref?.t === 'call' && m.uid !== me && !hadTalk(m) && m.ref.k !== 'declined');
/** The last message of a chat is a call: what the list of chats says about it. `n`: missed ones in a row. */
export function callShort(m: Msg, me: string | null, n = 1) {
  if (isMissed(m, me)) return n > 1 ? _t("Пропущенные звонки: {0}", n) : m.ref?.v ? _t("Пропущенный видеозвонок") : _t("Пропущенный звонок");
  return `${m.ref?.v ? (m.uid === me ? _t("Исходящий видеозвонок") : _t("Входящий видеозвонок")) : m.uid === me ? _t("Исходящий") : _t("Входящий")} · ${hadTalk(m) ? lenOf(m.ref?.s ?? 0) : noTalk(m.ref?.k ?? '')}`;
}
export const callDir = (m: Msg, me: string | null) => (isMissed(m, me) ? 'miss' : m.uid === me ? 'out' : 'in');

/** The line a call leaves in the chat. `n`: missed calls in a row share one line. */
export function CallLine({ m, mine, n = 1 }: { m: Msg; mine: boolean; n?: number }) {
  const v = Boolean(m.ref?.v), talk = hadTalk(m), miss = !talk && !mine && m.ref?.k !== 'declined';
  const h = miss ? (n > 1 ? `${n} ${plural(n, _t("пропущенный"), _t("пропущенных"), _t("пропущенных"))}` : v ? _t("Пропущенный видеозвонок") : _t("Пропущенный звонок")) : v ? (mine ? _t("Исходящий видеозвонок") : _t("Входящий видеозвонок")) : mine ? _t("Исходящий звонок") : _t("Входящий звонок");
  const at = new Date(m.at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  const how = talk ? `${lenOf(m.ref?.s ?? 0)} · ${at}` : !miss ? `${noTalk(m.ref?.k ?? '')} · ${at}` : n > 1 ? _t("последний в {0}", at) : at;
  const code = currentCircle()?.code;
  return (
    <div className="vcall-line">
      <i className={miss ? 'no' : 'ok'}><Ic e={v ? 'cam' : '📞'} /></i>
      <span><b>{h}</b><small><Arr k={miss ? 'miss' : mine ? 'out' : 'in'} />{how}</small></span>
      {!talk && <button type="button" onClick={() => { const d = dmOf(code); if (d) void startCall(d, v && callVideo(d.code)); }}>{mine ? _t("Ещё раз") : _t("Перезвонить")}</button>}
    </div>
  );
}

/** Профиль → Личные сообщения: «Кто может мне звонить». */
export function CallSettingsBox() {
  const [s, setS] = useState<CallSettings | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { void callsReady().then((ok) => { if (ok) void callSettings().then(setS); }); }, []);
  if (!s) return null;
  const set = async (p: Partial<CallSettings>) => { const old = s; setS({ ...s, ...p }); setErr(false); if (!(await callSettingsSet(p))) { setS(old); setErr(true); } };
  const R = ({ v, l, sub }: { v: CallSettings['who']; l: string; sub?: string }) => (
    <label className="dm-opt"><input type="radio" name="callwho" checked={s.who === v} onChange={() => set({ who: v })} /><span>{l}{sub && <small>{sub}</small>}</span></label>
  );
  return (
    <>
      <div className="dm-grp">
        <h4>{_t("Кто может мне звонить")}</h4>
        <R v="chats" l={_t("Все, с кем я переписываюсь")} sub={_t("по умолчанию")} />
        <R v="pinned" l={_t("Только закреплённые чаты")} />
        <R v="none" l={_t("Никто")} sub={_t("трубка у них не появится")} />
      </div>
      <div className="dm-grp">
        <label className="dm-tg"><span>{_t("Тихо во время намаза")}<small>{_t("20 минут после азана звонок придёт без звука")}</small></span>
          <input type="checkbox" role="switch" checked={s.quiet} onChange={(e) => set({ quiet: e.target.checked })} /></label>
      </div>
      <div className="dm-grp">
        <h4>{_t("Брат и сестра")}</h4>
        {s.gender === 'f' ? (
          <>
            <label className="dm-tg"><span>{s.video ? _t("Голосовые звонки") : _t("Разрешить звонки в этих чатах")}<small>{_t("Можно выключить в любой момент")}</small></span>
              <input type="checkbox" role="switch" checked={s.bro} onChange={(e) => set({ bro: e.target.checked })} /></label>
            {s.video && <label className="dm-tg"><span>{_t("Видеозвонки")}<small>{_t("Выключены, пока ты сама не включишь. Кнопки камеры в этих чатах нет.")}</small></span>
              <input type="checkbox" role="switch" checked={Boolean(s.vbro)} onChange={(e) => set({ vbro: e.target.checked })} /></label>}
          </>
        ) : <p className="dm-sub">{_t("Звонки в этих чатах включены. Сестра может выключить их у себя.")}{s.video && ` ${_t("Видео в них выключено, пока сестра сама не включит.")}`}</p>}
      </div>
      {err && <p className="dm-sub">{_t("Не сохранилось. Проверь интернет.")}</p>}
      <p className="dm-sub">{_tj("Звонки не записываются. Мы храним только время и длительность.")}</p>
    </>
  );
}
