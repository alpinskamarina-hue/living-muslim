// Voice conversations in circles (24.12.2026): the question before starting, the card in the chat, the room over the whole
// app, the little tab of a folded talk, the line afterwards and the owner's setting. The engine is src/room.ts.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { Btn, Down, FoldTab, micHow, mmss, useSec } from './Calls';
import { RoadBtn, RoadNote } from './OnRoad';
import { cloudMe, currentCircle } from '../cloud';
import { isEn, _t, _tj, LOC } from '../i18n';
import { plural } from '../dates';
import type { Msg } from '../chat';
import {
  closeRoom, enterRoom, foldRoom, leaveRoom, lookRoom, muteRoom, roomSet, ROOM_MAX, showRoom, useRoom, videoSet,
  type Room, type RoomLook, type RoomWho, type Seat, type ShowWho, type SrvRoom,
} from '../room';

/** If its part of the app does not load (weak internet), the voice room is shown: talking matters more than pictures. */
const Meet = lazy(() => import('./Meet').then((m) => ({ default: m.Meet }), () => ({ default: Screen })));

const JOIN = () => (isEn ? 'Join' : 'Войти'); // «Войти» in the dictionary is «Sign in»
const people = (n: number) => `${n} ${plural(n, _t("человек"), _t("человека"), _t("человек"))}`;
/** «идёт разговор · 3 человека» for the circle's header; «созвон» where the camera and the screen are switched on. */
export const roomSub = (r: SrvRoom) => (r.video ? _t("идёт созвон · {0}", people(r.seats.length)) : _t("идёт разговор · {0}", people(r.seats.length)));

/** Once in the app, next to CallHost: the room or its tab, over any tab. */
export function RoomHost({ onChat }: { onChat: (code: string) => void }) {
  const r = useRoom();
  const strip = Boolean(r?.min);
  if (!r) return null;
  const voice = <Screen r={r} onChat={onChat} />;
  const live = r.phase === 'join' || r.phase === 'in' || r.phase === 'lost';
  return createPortal(strip ? <Strip r={r} /> : r.video && live ? <Suspense fallback={voice}><Meet r={r} onChat={onChat} /></Suspense> : voice, document.body);
}

function Strip({ r }: { r: Room }) {
  const s = useSec(r.since);
  const note = r.phase === 'in' ? mmss(s) : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("Соединяем…");
  const tab = { note, time: r.phase === 'in' ? mmss(s) : '…', warn: r.phase === 'lost', onOpen: () => foldRoom(false) };
  if (r.scr) return <FoldTab {...tab} icon="screen" title={_t("Ты показываешь экран")} amber><button type="button" className="stop" onClick={() => void showRoom()}>{_t("Остановить")}</button></FoldTab>;
  return <FoldTab {...tab} icon="📞" title={r.title} />;
}

function whyOf(r: Room): { h: string; t: string; s: string; go?: string } {
  switch (r.why) {
    case 'full': return { h: r.video ? _t("Идёт созвон") : _t("Идёт разговор"), t: _t("Мест больше нет"), s: _t("Внутри уже 6 человек. Скажем, когда место освободится.") };
    case 'free': return { h: r.video ? _t("Идёт созвон") : _t("Идёт разговор"), t: _t("Место освободилось"), s: _t("Можно войти."), go: JOIN() };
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
  const [ask, setAsk] = useState(false);
  const enter = () => { if (r.video) setAsk(true); else void enterRoom(r.code, r.title); };
  // «В чат» keeps the talk going in the tab. Another circle's chat would need a reload, so there it only folds.
  const toChat = () => { if (inside) foldRoom(true); else closeRoom(); if (here) onChat(r.code); };
  return (
    <div className={`vcall vroom p-${r.phase}`} role="dialog" aria-modal="true" aria-label={_t("Разговор в круге «{0}»", r.title)} tabIndex={-1} ref={box}>
      <div className="vroom-top">
        <h2>{r.title}</h2>
        <p aria-live="polite">{end ? end.h : r.phase === 'look' ? (r.video ? _t("Идёт созвон") : _t("Идёт разговор")) : r.phase === 'join' ? _t("Соединяем…") : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("{0} · {1} из {2}", mmss(s), seats.length, ROOM_MAX)}</p>
        {(inside || r.phase === 'look' || r.why === 'full' || r.why === 'free') && <div className="vroom-seats">
          {seats.map((x) => <SeatBox key={x.uid} s={x} me={x.me} out={!inside} />)}
          {Array.from({ length: free }, (_, i) => <SeatBox key={i} />)}
        </div>}
      </div>
      <div className="vcall-mid">
        {inside && <RoadNote quiet={r.quiet ?? 0} />}
        {inside && r.phase !== 'lost' && seats.length === 1 && <div className="vcall-net"><span>{_t("Ты пока один. Карточка разговора видна в чате круга.")}</span></div>}
        {inside && r.noMic && <div className="vcall-why"><b>{_t("Нет доступа к микрофону")}</b>{_t("Ты слышишь всех, но тебя не слышно.")} {micHow()}</div>}
        {end && <div className="vcall-why">{end.t && <b>{end.t}</b>}{end.s}</div>}
      </div>
      <div className="vcall-bs">
        {inside ? <>
          <Btn cls={r.muted ? 'wht' : ''} on={r.muted} label={r.muted ? _t("Без звука") : _t("Микрофон")} onClick={() => void muteRoom()}><Ic e={r.muted ? 'mic-off' : '🎙'} /></Btn>
          <RoadBtn />
          <Btn label={here ? _t("В чат") : _t("Свернуть")} onClick={toChat}><Ic e="💬" /></Btn>
          <Btn cls="red" label={_t("Выйти")} onClick={leaveRoom}><Down /></Btn>
        </> : <>
          {(r.phase === 'look' || end?.go) && <Btn cls="grn" label={end?.go ?? JOIN()} onClick={enter}><Ic e="📞" /></Btn>}
          <Btn label={here ? _t("В чат") : _t("Закрыть")} onClick={toChat}><Ic e="💬" /></Btn>
        </>}
      </div>
      {ask && <JoinAsk code={r.code} title={r.title} seats={r.seats} onClose={() => setAsk(false)} />}
    </div>
  );
}

/** «Войти» where there are pictures: with the camera or without, so nobody stays unseen without knowing it (30.12.2026). */
function JoinAsk({ code, title, seats, onClose }: { code: string; title: string; seats: SrvRoom['seats']; onClose: () => void }) {
  const go = (cam: boolean) => { onClose(); void enterRoom(code, title, false, false, { cam, video: true }); };
  const me = cloudMe()?.uid, others = seats.filter((s) => s.uid !== me), names = (l: typeof others) => l.map((s) => s.name.split(' ')[0]).join(', ');
  const seen = others.filter((s) => s.cam);
  return createPortal(
    <div className="vmeet-join">
      <div className="dim" onClick={onClose} />
      <div className="sheet vroom-ask" role="dialog" aria-modal="true" aria-label={_t("Войти в созвон?")}>
        <h3>{_t("Войти в созвон?")}</h3>
        {others.length > 0 && <p>{_t("Внутри: {0}.", names(others))}{seen.length > 0 && <> {_t("С камерой: {0}.", names(seen))}</>}</p>}
        <button type="button" className="pri-btn" onClick={() => go(true)}><Ic e="cam" />{_t("Войти с камерой")}</button>
        <button type="button" className="ghost" onClick={() => go(false)}><Ic e="cam-off" />{_t("Войти без камеры")}</button>
        <small>{_t("Камеру можно включить и выключить в любой момент.")}</small>
      </div>
    </div>, document.body);
}

/** «Начать разговор в круге?», or «Начать созвон?» with the microphone and the camera to choose. */
export function RoomAsk({ code, title, video, onClose }: { code: string; title: string; video?: boolean; onClose: () => void }) {
  const [push, setPush] = useState(true);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(false);
  const h = video ? _t("Начать созвон?") : _t("Начать разговор в круге?");
  return createPortal(
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet vroom-ask" role="dialog" aria-modal="true" aria-label={h}>
        <h3>{h}</h3>
        <p>{video ? _t("В чате появится карточка «Идёт созвон». Войдёт любой из круга, до 6 человек сразу.") : _t("В чате появится карточка «Идёт разговор». Войти сможет любой из круга, до 6 человек сразу.")}</p>
        {video && <div className="vmeet-pre">
          <button type="button" aria-pressed={mic} onClick={() => setMic(!mic)}><Ic e={mic ? '🎙' : 'mic-off'} /><span>{_t("Микрофон")}<small>{mic ? _t("включён") : _t("выключен")}</small></span></button>
          <button type="button" aria-pressed={cam} onClick={() => setCam(!cam)}><Ic e={cam ? 'cam' : 'cam-off'} /><span>{_t("Камера")}<small>{cam ? _t("включена") : _t("выключена")}</small></span></button>
        </div>}
        <label className="dm-tg"><span>{_t("Позвать уведомлением")}<small>{_t("придёт тем, у кого включены уведомления круга")}</small></span>
          <input type="checkbox" role="switch" checked={push} onChange={(e) => setPush(e.target.checked)} /></label>
        <button type="button" className="pri-btn" onClick={() => { onClose(); void enterRoom(code, title, true, push, { quiet: !mic, cam, video }); }}>{video ? _t("Начать созвон") : _t("Начать разговор")}</button>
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
      <button type="button" className="wa-hbtn vcall-hb" aria-label={look.video ? (look.room ? _t("Войти в созвон") : _t("Начать созвон")) : look.room ? _t("Войти в разговор") : _t("Начать разговор")} onClick={() => (look.room ? lookRoom(title, look.room) : setQ(true))}><Ic e={look.video ? 'cam' : '📞'} /></button>
      {q && <RoomAsk code={code} title={title} video={look.video} onClose={() => setQ(false)} />}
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
  const who = r.seats.find((x) => x.scr);
  const [ask, setAsk] = useState(false);
  return (
    <div className="vroom-card">
      <div><i /><b>{r.video ? _t("Идёт созвон") : _t("Идёт разговор")}</b><small>{_t("{0} из {1}", r.seats.length, ROOM_MAX)} · {mmss(s)}</small></div>
      {who && <p className="vmeet-who"><Ic e="screen" />{_t("{0} показывает экран", who.name.split(' ')[0])}</p>}
      <div>
        <span className="vroom-faces" aria-label={r.seats.map((x) => x.name).join(', ')}>{r.seats.map((x) => <Ava key={x.uid} pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={30} />)}</span>
        <button type="button" onClick={() => { if (inn) foldRoom(false); else if (r.video) setAsk(true); else void enterRoom(r.code, title); }}>{inn ? _t("Ты внутри") : JOIN()}</button>
      </div>
      {ask && <JoinAsk code={r.code} title={title} seats={r.seats} onClose={() => setAsk(false)} />}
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

/** Данные круга → «Созвоны», for the owner: camera and screen (circle-video.sql), who starts, who shows the screen. */
export function RoomOwnerBox({ look, code }: { look: RoomLook | null; code: string }) {
  const [now, setNow] = useState<{ who?: RoomWho; video?: boolean; screen?: ShowWho }>({});
  const [err, setErr] = useState(false);
  if (!look?.boss) return null;
  const who = now.who ?? look.who ?? 'all', can = look.video !== undefined, video = now.video ?? look.video ?? false, screen = now.screen ?? look.screen ?? 'all';
  const L: Record<RoomWho, string> = { all: _t("Все в круге"), owner: _t("Только владелец"), none: _t("Никто") };
  const save = async (p: typeof now, go: () => Promise<boolean>) => { const was = now; setNow({ ...now, ...p }); setErr(false); if (!(await go())) { setNow(was); setErr(true); } };
  const setWho = (v: RoomWho) => void save({ who: v }, () => roomSet(code, v));
  const setVideo = (v: boolean, s: ShowWho) => void save({ video: v, screen: s }, () => videoSet(code, v, s));
  const opt = (group: string, v: RoomWho, on: boolean, pick: () => void, sub?: string) => (
    <label className="dm-opt"><input type="radio" name={group} checked={on} onChange={pick} /><span>{L[v]}{sub && <small>{sub}</small>}</span></label>
  );
  return (
    <details className="wa-isec vroom-own">
      <summary><Ic e={video ? 'cam' : '📞'} /><span><b>{can ? _t("Созвоны") : _t("Голосовые разговоры")}</b><small>{look.may === 'open' ? _t("в открытых кругах пока нет") : _tj("начинает: {0}", L[who].toLowerCase())}</small></span></summary>
      {look.may !== 'open' && <>
        {can && <div className="dm-grp vroom-ask"><label className="dm-tg"><span>{_t("Камера и показ экрана")}<small>{video ? _t("созвоны как в Zoom, до 6 человек") : _t("сейчас в круге только голос")}</small></span>
          <input type="checkbox" role="switch" checked={video} onChange={(e) => setVideo(e.target.checked, screen)} /></label></div>}
        <div className="dm-grp"><h4>{video ? _t("Кто может начать созвон") : _t("Кто может начать")}</h4>
          {opt('roomwho', 'all', who === 'all', () => setWho('all'), _t("по умолчанию"))}{opt('roomwho', 'owner', who === 'owner', () => setWho('owner'))}{opt('roomwho', 'none', who === 'none', () => setWho('none'), _t("кнопки в круге не будет"))}</div>
        {video && <div className="dm-grp"><h4>{_t("Кто может показать экран")}</h4>
          {opt('roomscr', 'all', screen === 'all', () => setVideo(true, 'all'))}{opt('roomscr', 'owner', screen === 'owner', () => setVideo(true, 'owner'), _t("остальные смотрят"))}</div>}
      </>}
      {err && <p className="dm-sub">{_t("Не сохранилось. Проверь интернет.")}</p>}
      <p className="dm-sub"><b>{_t("Только участники этого круга")}</b>{_t("По ссылке и со стороны войти нельзя. Кого убрали из круга, тот сразу выходит и из разговора.")}</p>
      <p className="dm-sub"><b>{_t("Открытые круги")}</b>{_t("Там разговоров пока нет: в них могут войти незнакомые люди.")}</p>
      {video && <p className="dm-sub"><b>{_t("Записи нет")}</b>{_t("Созвон никуда не сохраняется. Камера при входе выключена, каждый включает её сам.")}</p>}
    </details>
  );
}
