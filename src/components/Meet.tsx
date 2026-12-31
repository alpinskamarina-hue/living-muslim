// The room with cameras and a shared screen (28.12.2026), in circles whose owner switched «Камера и показ экрана» on.
// Computer: the screen large, people in a column, the circle's chat on the right. Phone: the screen on top, people under it.
// The engine is src/room.ts; a circle without the switch keeps the voice room of Room.tsx.
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as PEv, type ReactNode } from 'react';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { Btn, camHow, Down, micHow, mmss, useSec } from './Calls';
import { RoadBtn, RoadNote } from './OnRoad';
import { shortOf } from './CircleChat';
import { cloudMe, currentCircle, meRpc } from '../cloud';
import { useChat, type ChatApi } from '../chat';
import { snapGet } from '../snap';
import { copyText } from '../sentMark';
import { useWide } from '../wide';
import { _t, LOC } from '../i18n';
import { camLater, camRoom, canShow, foldRoom, leaveRoom, muteRoom, pictureOf, ROOM_MAX, showRoom, showsPhone, type Room, type Say, type Seat } from '../room';

const first = (n: string) => n.split(' ')[0];
const SAY = (): Record<Exclude<Say, '' | 'camno'>, string> => ({
  camnone: _t("Камера не нашлась или занята другой программой."),
  scrno: _t("Компьютер не дал показать экран. Разреши браузеру запись экрана в настройках системы."),
  busy: _t("Экран уже показывает другой человек. Подожди, пока он закончит."),
  owner: _t("В этом круге экран показывает только владелец."),
  off: _t("Владелец выключил камеру и показ экрана."),
});

/** A live picture. It appears with its first frame, so there is never a black square instead of a face. */
function Live({ st, cls = '' }: { st: MediaStream; cls?: string }) {
  const el = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const v = el.current; if (!v) return;
    setOn(false);
    v.muted = true; v.srcObject = st; void v.play().catch(() => {});
    return () => { v.srcObject = null; };
  }, [st]);
  return <video ref={el} className={`vmeet-v ${cls}${on ? ' on' : ''}`} muted playsInline autoPlay onLoadedData={() => setOn(true)} onResize={() => setOn(true)} />;
}

function Tile({ s, cam }: { s: Seat; cam: boolean }) {
  const st = cam && s.cam && s.st === 'on' ? pictureOf(s.uid, 'cam') : null;
  return (
    <div className={`vmeet-tile s-${s.st}${s.talk ? ' talk' : ''}`}>
      <Ava pick={s.avatar} color={s.color} photo={s.photo} name={s.name} size={72} />
      {cam && !s.me && !s.cam && s.st === 'on' && <em className="vmeet-dark"><Ic e="cam-off" /><span>{_t("камера выключена")}</span></em>}
      {st && <Live st={st} cls={s.me ? 'mir' : ''} />}
      <b>{s.muted && s.st !== 'join' && <Ic e="mic-off" />}{s.me ? _t("Ты") : first(s.name)}{s.st === 'join' ? ` · ${_t("соединяем…")}` : s.st === 'lost' ? ` · ${_t("нет связи…")}` : ''}</b>
    </div>
  );
}

/** Two fingers (or the wheel) make it larger, one finger moves it, a double tap goes there and back. */
function Zoom({ children }: { children: ReactNode }) {
  const [z, setZ] = useState({ k: 1, x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef({ at: 0, x: 0, y: 0 });
  const put = (k: number, x: number, y: number) => {
    const b = box.current?.getBoundingClientRect(); if (!b) return;
    const q = Math.min(5, Math.max(1, k)), mx = (b.width * (q - 1)) / 2, my = (b.height * (q - 1)) / 2;
    setZ({ k: q, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) });
  };
  /** Larger around the point under the fingers. */
  const at = (k: number, cx: number, cy: number, dx = 0, dy = 0) => {
    const b = box.current?.getBoundingClientRect(); if (!b) return;
    const q = Math.min(5, Math.max(1, k)), px = cx - b.left - b.width / 2, py = cy - b.top - b.height / 2;
    put(q, px - ((px - z.x) * q) / z.k + dx, py - ((py - z.y) * q) / z.k + dy);
  };
  const down = (e: PEv) => { if ((e.target as Element).closest('button')) return; box.current?.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const move = (e: PEv) => {
    const was = pts.current.get(e.pointerId); if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pts.current].find(([i]) => i !== e.pointerId)?.[1];
    pts.current.set(e.pointerId, now);
    if (other) {
      const d0 = Math.hypot(was.x - other.x, was.y - other.y) || 1, d1 = Math.hypot(now.x - other.x, now.y - other.y);
      at((z.k * d1) / d0, (now.x + other.x) / 2, (now.y + other.y) / 2, (now.x - was.x) / 2, (now.y - was.y) / 2);
    } else if (z.k > 1) put(z.k, z.x + now.x - was.x, z.y + now.y - was.y);
  };
  const up = (e: PEv) => {
    const p = pts.current.get(e.pointerId); pts.current.delete(e.pointerId);
    if (!p || pts.current.size || e.type !== 'pointerup') return;
    const t = tap.current, near = Math.hypot(e.clientX - t.x, e.clientY - t.y) < 24;
    if (near && e.timeStamp - t.at < 320) { if (z.k > 1) put(1, 0, 0); else at(2.5, e.clientX, e.clientY); tap.current = { at: 0, x: 0, y: 0 }; } else tap.current = { at: e.timeStamp, x: e.clientX, y: e.clientY };
  };
  return (
    <div className="vmeet-zoom" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => at(z.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY)}>
      <div style={{ transform: `translate(${z.x}px, ${z.y}px) scale(${z.k})` }}>{children}</div>
    </div>
  );
}

/** The circle's chat next to the screen: words and links; photos and voice are opened in the chat itself. */
function SideChat({ chat, seats }: { chat: ChatApi; seats: Seat[] }) {
  const me = cloudMe()?.uid;
  const [t, setT] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const end = useRef<HTMLDivElement>(null);
  const code = chat.code;
  useEffect(() => {
    if (!code) return;
    type M = { members?: { uid: string; name: string }[] } | null;
    const take = (s: M) => { if (s?.members?.length) setNames(Object.fromEntries(s.members.map((m) => [m.uid, m.name]))); return Boolean(s?.members?.length); };
    if (!take(snapGet<M>(`state.${code}`))) void meRpc<M>('lm_state', { p_code: code }).then(take, () => {});
  }, [code]);
  const list = chat.msgs.filter((m) => !m.deleted).slice(-60), last = list[list.length - 1]?.id;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [last]);
  const send = (e: FormEvent) => { e.preventDefault(); const b = t.trim(); if (!b) return; setT(''); void chat.send(b); };
  const text = (s: string) => s.split(/(https?:\/\/[^\s]+)/).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer">{x}</a> : x));
  return (
    <aside className="vmeet-chat" aria-label={_t("Чат круга")}>
      <h3>{_t("Чат круга")}</h3>
      <div className="vmeet-msgs">
        {list.map((m) => (
          <div key={m.id} className={`vmeet-msg${m.uid === me ? ' my' : ''}${m.failed ? ' bad' : ''}`} onClick={m.failed ? () => chat.retry(m) : undefined}>
            {m.uid !== me && <b>{m.kind === 'ai' ? m.ref?.n || _t("Помощник") : first(names[m.uid] || seats.find((s) => s.uid === m.uid)?.name || _t("Участник"))}</b>}
            <span>{m.kind === 'text' || m.kind === 'ai' ? text(m.body) : shortOf(m)}</span>
            <small>{new Date(m.at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })}</small>
          </div>
        ))}
        <div ref={end} />
      </div>
      {chat.error && <p className="vmeet-err">{chat.error}</p>}
      <form onSubmit={send}>
        <input value={t} maxLength={2000} placeholder={_t("Сообщение")} aria-label={_t("Сообщение")} onChange={(e) => setT(e.target.value)} />
        <button type="submit" aria-label={_t("Отправить")} disabled={!t.trim()}><Ic e="send" /></button>
      </form>
    </aside>
  );
}

export function Meet({ r, onChat }: { r: Room; onChat: (code: string) => void }) {
  const desk = useWide() === 'desk';
  const s = useSec(r.since);
  const here = currentCircle()?.code === r.code;
  const [side, setSide] = useState(true);
  const [big, setBig] = useState(false);
  const [sheet, setSheet] = useState<'' | 'phone' | 'no'>('');
  const [copied, setCopied] = useState(false);
  const chat = useChat(desk ? r.code : undefined, desk && side);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = o; };
  }, []);
  const who = r.seats.find((x) => x.scr && !x.me);
  const pic = who ? pictureOf(who.uid, 'scr') : null;
  useEffect(() => { if (!who) setBig(false); }, [who]);
  useEffect(() => {
    if (!big) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [big]);
  // whoever shows the screen first, me last
  const seats = [...r.seats].sort((a, b) => Number(b.scr && !b.me) - Number(a.scr && !a.me) || Number(a.me) - Number(b.me) || a.ord - b.ord);
  const toChat = () => { if (desk) { setSide((x) => !x); return; } foldRoom(true); if (here) onChat(r.code); };
  const screen = () => { if (r.scr) void showRoom(); else if (!canShow()) setSheet('no'); else if (showsPhone() && r.mayShow && !who) setSheet('phone'); else void showRoom(); };
  const link = async () => {
    const url = `${location.origin}/app/?chat=${r.code}`;
    if (typeof navigator.share === 'function') { try { await navigator.share({ title: r.title, url }); setSheet(''); } catch { /* closed */ } return; }
    setCopied(await copyText(url));
  };
  const say = r.phase === 'join' ? _t("Соединяем…") : r.phase === 'lost' ? _t("Восстанавливаем связь…") : _t("{0} · {1} из {2}", mmss(s), seats.length, ROOM_MAX);
  return (
    <div className={`vcall vroom p-${r.phase} vmeet${desk ? ' desk' : ''}${who ? ' has-scr' : ''}${desk && side ? ' has-chat' : ''}`} role="dialog" aria-modal="true" aria-label={_t("Созвон в круге «{0}»", r.title)} tabIndex={-1} ref={box}>
      <header className="vmeet-top">
        <h2>{r.title}</h2>
        <p aria-live="polite">{say}{who && <> · {_t("{0} показывает экран", first(who.name))}</>}</p>
        {!desk && <RoadBtn top />}
        {desk && <button type="button" onClick={() => foldRoom(true)}>{_t("Свернуть")}</button>}
      </header>
      {r.scr && <div className="vmeet-bar"><Ic e="screen" /><b>{_t("Ты показываешь экран")}</b><button type="button" onClick={() => void showRoom()}>{_t("Остановить")}</button></div>}
      <div className="vmeet-main">
        {who && (
          <div className={`vmeet-stage${big ? ' big' : ''}`}>
            {pic ? <Zoom key={big ? 1 : 0}><Live st={pic} cls="scr" /></Zoom> : null}
            <span className="vmeet-wait">{_t("Открываем экран…")}</span>
            <button type="button" className="vmeet-full" aria-label={big ? _t("Уменьшить экран") : _t("Во весь экран")} aria-pressed={big} onClick={() => setBig(!big)}><Ic e={big ? 'close' : 'full'} /></button>
          </div>
        )}
        {who && !desk && <p className="vmeet-hint">{_t("Поверни телефон, и экран станет во всю ширину. Двумя пальцами можно приблизить.")}</p>}
        <div className={`vmeet-tiles n${seats.length}`}>{seats.map((x) => <Tile key={x.uid} s={x} cam={r.video} />)}</div>
        {desk && side && <SideChat chat={chat} seats={r.seats} />}
      </div>
      <div className="vmeet-notes">
        <RoadNote quiet={r.quiet ?? 0} />
        {r.say && r.say !== 'camno' ? <div className="vcall-why" role="status">{SAY()[r.say]}</div>
          : r.noMic ? <div className="vcall-why"><b>{_t("Нет доступа к микрофону")}</b>{_t("Ты слышишь всех, но тебя не слышно.")} {micHow()}</div>
          : r.phase === 'in' && seats.length === 1 ? <div className="vcall-net"><span>{_t("Ты пока один. Карточка созвона видна в чате круга.")}</span></div>
          : r.phase === 'in' && r.video && r.dark && !r.cam && !r.scr && !who ? <div className="vmeet-off" role="status">
            <span><b>{_t("Тебя не видно")}</b>{_t("Твоя камера выключена")}</span>
            <button type="button" className="go" onClick={() => void camRoom()}>{_t("Включить")}</button>
            <button type="button" className="x" aria-label={_t("Закрыть")} onClick={camLater}><Ic e="close" /></button></div> : null}
      </div>
      <div className="vcall-bs vmeet-bs">
        <Btn cls={r.muted ? 'wht' : ''} on={r.muted} label={r.muted ? _t("Без звука") : _t("Микрофон")} onClick={() => void muteRoom()}><Ic e={r.muted ? 'mic-off' : '🎙'} /></Btn>
        <Btn cls={r.cam ? 'wht' : ''} on={r.cam} label={_t("Камера")} onClick={() => void camRoom()}><Ic e={r.cam ? 'cam' : 'cam-off'} /></Btn>
        <Btn cls={r.scr ? 'wht' : ''} on={r.scr} label={_t("Экран")} onClick={screen}><Ic e="screen" /></Btn>
        <Btn cls={desk && side ? 'wht' : ''} on={desk ? side : undefined} label={desk || here ? _t("Чат") : _t("Свернуть")} onClick={toChat}><Ic e="💬" />{desk && !side && chat.unread > 0 && <em className="vmeet-new">{chat.unread}</em>}</Btn>
        <Btn cls="red" label={_t("Выйти")} onClick={leaveRoom}><Down /></Btn>
      </div>
      {r.say === 'camno' && !sheet && <>
        <div className="dim" onClick={camLater} />
        <div className="sheet vroom-ask vmeet-sheet" role="dialog" aria-modal="true" aria-label={_t("Камера")}>
          <h3>{_t("Камера не включилась")}</h3>
          <p>{_t("Нет разрешения. Тебя не видно, но созвон продолжается. Чтобы разрешить камеру:")}</p>
          <ol className="vmeet-how">{camHow().map((x) => <li key={x}>{x}</li>)}</ol>
          <button type="button" className="pri-btn" onClick={() => void camRoom()}>{_t("Попробовать снова")}</button>
          <button type="button" className="link-btn" onClick={camLater}>{_t("Остаться без камеры")}</button>
        </div>
      </>}
      {sheet && <>
        <div className="dim" onClick={() => setSheet('')} />
        <div className="sheet vroom-ask vmeet-sheet" role="dialog" aria-modal="true" aria-label={_t("Экран")}>
          {sheet === 'phone' ? <>
            <h3>{_t("Показать экран iPhone?")}</h3>
            <p>{_t("Все увидят всё, что на твоём экране, и уведомления тоже. Дальше iPhone сам спросит разрешение.")}</p>
            <button type="button" className="pri-btn" onClick={() => { setSheet(''); void showRoom(); }}>{_t("Показать экран")}</button>
            <button type="button" className="link-btn" onClick={() => setSheet('')}>{_t("Отмена")}</button>
          </> : <>
            <h3>{_t("С этого устройства показать нельзя")}</h3>
            <p>{/android/i.test(navigator.userAgent) ? _t("Браузеры на Android этого пока не умеют.") : _t("Нужен iPhone с iOS 27 или новее либо компьютер.")} {_t("Смотреть чужой экран, говорить и включать камеру можно. Чтобы показать свой, открой созвон на компьютере.")}</p>
            <button type="button" className="pri-btn" onClick={() => void link()}>{copied ? _t("Ссылка скопирована") : _t("Отправить себе ссылку для компьютера")}</button>
            <button type="button" className="link-btn" onClick={() => setSheet('')}>{_t("Понятно")}</button>
          </>}
        </div>
      </>}
    </div>
  );
}
