// Voice conversations in circles (24.12.2026): the question before starting, the card in the chat, the room over the whole
// app, the green strip, the line afterwards and the owner's setting. The engine is src/room.ts.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { Btn, Down, micHow, mmss, useSec } from './Calls';
import { currentCircle } from '../cloud';
import { isEn, _t, _tj, LOC } from '../i18n';
import { plural } from '../dates';
import type { Msg } from '../chat';
import {
  closeRoom, enterRoom, foldRoom, leaveRoom, lookRoom, muteRoom, roomSet, ROOM_MAX, useRoom,
  type Room, type RoomLook, type RoomWho, type Seat, type SrvRoom,
} from '../room';

const JOIN = () => (isEn ? 'Join' : 'Войти'); // «Войти» in the dictionary is «Sign in»
const people = (n: number) => `${n} ${plural(n, _t("человек"), _t("человека"), _t("человек"))}`;
/** «идёт разговор · 3 человека» for the circle's header. */
export const roomSub = (r: SrvRoom) => _t("идёт разговор · {0}", people(r.seats.length));

/** Once in the app, next to CallHost: the room or its strip, over any tab. */
export function RoomHost({ onChat }: { onChat: (code: string) => void }) {
  const r = useRoom();
  const strip = Boolean(r?.min);
  useEffect(() => { if (!strip) return; document.documentElement.classList.add('vcall-on'); return () => document.documentElement.classList.remove('vcall-on'); }, [strip]);
  if (!r) return null;
  return createPortal(strip ? <Strip r={r} /> : <Screen r={r} onChat={onChat} />, document.body);
}

function Strip({ r }: { r: Room }) {
  const s = useSec(r.since);
  return (
    <button type="button" className="vcall-strip" onClick={() => foldRoom(false)}>
      <Ic e="📞" /><b>{r.title}</b><span>{r.phase === 'in' ? `· ${mmss(s)}` : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("Соединяем…")}</span><em>{_t("Вернуться")}</em>
    </button>
  );
}

function whyOf(r: Room): { h: string; t: string; s: string; go?: string } {
  switch (r.why) {
    case 'full': return { h: _t("Идёт разговор"), t: _t("Мест больше нет"), s: _t("Внутри уже 6 человек. Скажем, когда место освободится.") };
    case 'free': return { h: _t("Идёт разговор"), t: _t("Место освободилось"), s: _t("Можно войти."), go: JOIN() };
    case 'fail': return { h: _t("Связь прервалась"), t: _t("Слабый интернет"), s: _t("Не получилось восстановить связь за 20 секунд. Остальные продолжают говорить."), go: _t("Войти снова") };
    case 'net': return { h: _t("Не удалось соединиться"), t: _t("Телефоны не нашли друг друга"), s: _t("Так бывает в мобильном интернете. Попробуй через Wi-Fi."), go: _t("Войти снова") };
    case 'kicked': case 'closed': return { h: _t("Ты вышел из разговора"), t: _t("Тебя больше нет в этом круге"), s: _t("Говорить могут только участники круга.") };
    case 'other': return { h: _t("Ты вышел из разговора"), t: _t("Разговор открыт на другом телефоне"), s: _t("Войти можно только с одного устройства сразу."), go: _t("Войти здесь") };
    case 'late': return { h: _t("Разговор закончился"), t: '', s: _t("Все уже вышли. Можно начать новый в чате.") };
    case 'owner': return { h: _t("Разговор не начался"), t: '', s: _t("В этом круге разговор начинает только владелец.") };
    case 'none': case 'open': return { h: _t("Разговор не начался"), t: '', s: _t("В этом круге голосовые разговоры выключены.") };
    case 'slow': return { h: _t("Разговор не начался"), t: _t("Подожди немного"), s: _t("Ты уже начинал много разговоров за этот час.") };
    default: return { h: _t("Нет интернета"), t: '', s: _t("Проверь связь и войди снова."), go: _t("Войти снова") };
  }
}

function SeatBox({ s, me, out }: { s?: Seat; me?: boolean; /** seen from outside: who speaks is not known */ out?: boolean }) {
  if (!s) return <div className="vroom-seat emp"><span className="vroom-av"><i>＋</i></span><b>{_t("Свободно")}</b></div>;
  const st = s.st === 'join' ? _t("соединяем…") : s.st === 'lost' ? _t("нет связи…") : s.muted ? _t("без звука") : out ? _t("в разговоре") : s.talk ? _t("говорит") : _t("слушает");
  return (
    <div className={`vroom-seat s-${s.st}${s.talk ? ' talk' : ''}`}>
      <span className="vroom-av"><Ava pick={s.avatar} color={s.color} photo={s.photo} name={s.name} size={92} />{s.muted && s.st !== 'join' && <em><Ic e="mic-off" /></em>}</span>
      <b>{me ? _t("Ты") : s.name.split(' ')[0]}</b><small>{st}</small>
    </div>
  );
}

function Screen({ r, onChat }: { r: Room; onChat: (code: string) => void }) {
  const s = useSec(r.phase === 'end' ? 0 : r.since);
  const here = currentCircle()?.code === r.code;
  const inside = r.phase === 'join' || r.phase === 'in' || r.phase === 'lost';
  const end = r.phase === 'end' ? whyOf(r) : null;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = o; };
  }, []);
  // my own face first, then those who came earlier
  const seats = [...r.seats].sort((a, b) => Number(b.me) - Number(a.me) || a.ord - b.ord);
  const free = inside ? Math.max(0, ROOM_MAX - seats.length) : 0;
  const enter = () => void enterRoom(r.code, r.title);
  // «В чат» keeps the talk going in the strip. Another circle's chat would need a reload, so there it only folds.
  const toChat = () => { if (inside) foldRoom(true); else closeRoom(); if (here) onChat(r.code); };
  return (
    <div className={`vcall vroom p-${r.phase}`} role="dialog" aria-modal="true" aria-label={_t("Разговор в круге «{0}»", r.title)} tabIndex={-1} ref={box}>
      <div className="vroom-top">
        <h2>{r.title}</h2>
        <p aria-live="polite">{end ? end.h : r.phase === 'look' ? _t("Идёт разговор") : r.phase === 'join' ? _t("Соединяем…") : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("{0} · {1} из {2}", mmss(s), seats.length, ROOM_MAX)}</p>
        {(inside || r.phase === 'look' || r.why === 'full' || r.why === 'free') && <div className="vroom-seats">
          {seats.map((x) => <SeatBox key={x.uid} s={x} me={x.me} out={!inside} />)}
          {Array.from({ length: free }, (_, i) => <SeatBox key={i} />)}
        </div>}
      </div>
      <div className="vcall-mid">
        {inside && r.phase !== 'lost' && seats.length === 1 && <div className="vcall-net"><span>{_t("Ты пока один. Карточка разговора видна в чате круга.")}</span></div>}
        {inside && r.noMic && <div className="vcall-why"><b>{_t("Нет доступа к микрофону")}</b>{_t("Ты слышишь всех, но тебя не слышно.")} {micHow()}</div>}
        {end && <div className="vcall-why">{end.t && <b>{end.t}</b>}{end.s}</div>}
      </div>
      <div className="vcall-bs">
        {inside ? <>
          <Btn cls={r.muted ? 'wht' : ''} on={r.muted} label={r.muted ? _t("Без звука") : _t("Микрофон")} onClick={() => void muteRoom()}><Ic e={r.muted ? 'mic-off' : '🎙'} /></Btn>
          <Btn cls="red" label={_t("Выйти")} onClick={leaveRoom}><Down /></Btn>
          <Btn label={here ? _t("В чат") : _t("Свернуть")} onClick={toChat}><Ic e="💬" /></Btn>
        </> : <>
          {(r.phase === 'look' || end?.go) && <Btn cls="grn" label={end?.go ?? JOIN()} onClick={enter}><Ic e="📞" /></Btn>}
          <Btn label={here ? _t("В чат") : _t("Закрыть")} onClick={toChat}><Ic e="💬" /></Btn>
        </>}
      </div>
    </div>
  );
}

/** «Начать разговор в круге?» */
export function RoomAsk({ code, title, onClose }: { code: string; title: string; onClose: () => void }) {
  const [push, setPush] = useState(true);
  return createPortal(
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet vroom-ask" role="dialog" aria-modal="true" aria-label={_t("Начать разговор в круге?")}>
        <h3>{_t("Начать разговор в круге?")}</h3>
        <p>{_t("В чате появится карточка «Идёт разговор». Войти сможет любой из круга, до 6 человек сразу.")}</p>
        <label className="dm-tg"><span>{_t("Позвать уведомлением")}<small>{_t("придёт тем, у кого включены уведомления круга")}</small></span>
          <input type="checkbox" role="switch" checked={push} onChange={(e) => setPush(e.target.checked)} /></label>
        <button type="button" className="pri-btn" onClick={() => { onClose(); void enterRoom(code, title, true, push); }}>{_t("Начать разговор")}</button>
        <button type="button" className="link-btn" onClick={onClose}>{_t("Не сейчас")}</button>
      </div>
    </>, document.body);
}

/** The phone in the circle's header. Somebody talks already: it shows who; otherwise it asks before starting. */
export function RoomBtn({ look, code, title }: { look: RoomLook | null; code: string; title: string }) {
  const [q, setQ] = useState(false);
  const mine = useRoom();
  if (!look || look.may === 'closed' || look.may === 'open' || (look.may !== 'ok' && !look.room) || (mine?.code === code && mine.min)) return null;
  return (
    <>
      <button type="button" className="wa-hbtn vcall-hb" aria-label={look.room ? _t("Войти в разговор") : _t("Начать разговор")} onClick={() => (look.room ? lookRoom(title, look.room) : setQ(true))}><Ic e="📞" /></button>
      {q && <RoomAsk code={code} title={title} onClose={() => setQ(false)} />}
    </>
  );
}

/** «Идёт разговор» in the chat, at the place where it began. */
export function RoomCard({ r, title }: { r: SrvRoom; title: string }) {
  const mine = useRoom();
  const since = useRef({ id: '', at: 0 });
  if (since.current.id !== r.id) since.current = { id: r.id, at: Date.now() - r.sec * 1000 };
  const s = useSec(since.current.at);
  const inn = mine?.code === r.code && (mine.phase === 'in' || mine.phase === 'join' || mine.phase === 'lost');
  return (
    <div className="vroom-card">
      <div><i /><b>{_t("Идёт разговор")}</b><small>{_t("{0} из {1}", r.seats.length, ROOM_MAX)} · {mmss(s)}</small></div>
      <div>
        <span className="vroom-faces" aria-label={r.seats.map((x) => x.name).join(', ')}>{r.seats.map((x) => <Ava key={x.uid} pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={30} />)}</span>
        <button type="button" onClick={() => (inn ? foldRoom(false) : void enterRoom(r.code, title))}>{inn ? _t("Ты внутри") : JOIN()}</button>
      </div>
    </div>
  );
}

/** The line a conversation leaves in the chat. */
export function RoomLine({ m, nm }: { m: Msg; nm: (id: string) => string }) {
  const sec = m.ref?.s ?? 0, who = m.ref?.o ?? [];
  const min = Math.floor(sec / 60);
  const len = min >= 60 ? _t("{0} ч {1} мин", Math.floor(min / 60), min % 60) : min ? _t("{0} мин", min) : _t("{0} сек", sec);
  const at = new Date(m.at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="vcall-line">
      <i className="ok"><Ic e="📞" /></i>
      <span><b>{_t("Разговор")} · {len}</b><small>{who.length > 1 ? who.map((u) => nm(u).split(' ')[0]).join(', ') : _t("{0}, больше никто не вошёл", nm(who[0] ?? m.uid).split(' ')[0])} · {at}</small></span>
    </div>
  );
}

/** Данные круга → «Голосовые разговоры», for the owner. */
export function RoomOwnerBox({ look, code }: { look: RoomLook | null; code: string }) {
  const [who, setWho] = useState<RoomWho | null>(null);
  const [err, setErr] = useState(false);
  if (!look?.boss) return null;
  const cur = who ?? look.who ?? 'all';
  const L: Record<RoomWho, string> = { all: _t("Все в круге"), owner: _t("Только владелец"), none: _t("Никто") };
  const set = async (v: RoomWho) => { setWho(v); setErr(false); if (!(await roomSet(code, v))) { setWho(null); setErr(true); } };
  const R = ({ v, sub }: { v: RoomWho; sub?: string }) => (
    <label className="dm-opt"><input type="radio" name="roomwho" checked={cur === v} onChange={() => void set(v)} /><span>{L[v]}{sub && <small>{sub}</small>}</span></label>
  );
  return (
    <details className="wa-isec vroom-own">
      <summary><Ic e="📞" /><span><b>{_t("Голосовые разговоры")}</b><small>{look.may === 'open' ? _t("в открытых кругах пока нет") : _tj("начинает: {0}", L[cur].toLowerCase())}</small></span></summary>
      {look.may !== 'open' && <div className="dm-grp"><h4>{_t("Кто может начать")}</h4><R v="all" sub={_t("по умолчанию")} /><R v="owner" /><R v="none" sub={_t("трубки в круге не будет")} /></div>}
      {err && <p className="dm-sub">{_t("Не сохранилось. Проверь интернет.")}</p>}
      <p className="dm-sub"><b>{_t("Только участники этого круга")}</b>{_t("По ссылке и со стороны войти нельзя. Кого убрали из круга, тот сразу выходит и из разговора.")}</p>
      <p className="dm-sub"><b>{_t("Открытые круги")}</b>{_t("Там разговоров пока нет: в них могут войти незнакомые люди.")}</p>
    </details>
  );
}
