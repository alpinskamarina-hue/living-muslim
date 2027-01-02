// Online lessons in circles «Учёба» (02.01.2027): «Начать урок», the card in the chat, the lesson itself for the teacher and for a student,
// and «Урок закончен». The engine is src/lesson.ts, the page and the board LessonPage.tsx, the recording LessonRec.tsx.
// Never loaded lazily, like every screen of a call: after a new release its file is gone for an open page.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { Btn, Down, FoldTab, micHow, mmss, useSec } from './Calls';
import { Live } from './Live';
import { SideChat, Zoom } from './Meet';
import { RoadNote } from './OnRoad';
import { Board, QuranPage } from './LessonPage';
import { AfterRec } from './LessonRec';
import { currentCircle, meRpc } from '../cloud';
import { useChat } from '../chat';
import { plural } from '../dates';
import { useWide } from '../wide';
import { isEn, _t, _tj } from '../i18n';
import { canShow } from '../room';
import {
  act, askLesson, closeLesson, drawFor, endLesson, enterLesson, floorLesson, foldLesson, handLesson, leaveLesson, LESSON_MAX, micLesson, passLesson, penLesson, qLesson, quizLesson, screenOf,
  scrLesson, soundLesson, useLesson, voteLesson, type Lesson, type LessonLook, type LSeat,
} from '../lesson';
import { startRec, stopRec, useRec } from '../lessonRec';

const JOIN = () => (isEn ? 'Join' : 'Войти'); // «Войти» in the dictionary is «Sign in»
export const people = (n: number) => `${n} ${plural(n, _t("человек"), _t("человека"), _t("человек"))}`;
const first = (n?: string) => (n ?? '').split(' ')[0];
const nameOf = (s?: LSeat) => s?.face?.name || (s?.teacher ? _t("Учитель") : _t("Ученик"));
const Face = ({ s, size }: { s: LSeat; size: number }) => <Ava pick={s.face?.avatar} color={s.face?.color || '#2f7f7a'} photo={s.face?.photo} name={nameOf(s)} size={size} />;
/** «идёт урок · 24 человека» for the circle's header. */
export const lessonSub = (l: NonNullable<LessonLook['lesson']>) => _t("идёт урок · {0}", people(l.n));

/** Once in the app, next to RoomHost: the lesson or its tab, over any tab. */
export function LessonHost({ onChat }: { onChat: (code: string) => void }) {
  const l = useLesson();
  const s = useSec(l?.min ? l.since : 0);
  if (!l) return null;
  const t = l.phase === 'in' ? mmss(s) : '…';
  return createPortal(l.min ? <FoldTab icon="grad" title={l.title} note={l.phase === 'in' ? t : _t("Восстанавливаем связь…")} time={t} warn={l.phase === 'lost'} amber={l.scr} onOpen={() => foldLesson(false)} />
    : l.phase === 'end' ? <End l={l} /> : <Class l={l} onChat={onChat} />, document.body);
}

// ---------- before the lesson ----------
/** «Начать урок»: the topic, what is always so, two switches; then whether to record. */
export function LessonStart({ code, title, onClose, onTalk }: { code: string; title: string; onClose: () => void; /** a simple talk for 6 instead */ onTalk?: () => void }) {
  const [topic, setTopic] = useState('');
  const [chat, setChat] = useState(true), [push, setPush] = useState(true);
  const [ask, setAsk] = useState(false), [voices, setVoices] = useState(false);
  const rec = useRec();
  const go = (on: boolean) => { onClose(); void enterLesson(code, title, { topic: topic.trim(), chat, push }, true, on ? () => void startRec(voices) : undefined); };
  const sw = (on: boolean, set: (v: boolean) => void, a: string, b?: string) => <label className="dm-tg"><span>{a}{b && <small>{b}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>;
  return createPortal(
    <div className="less-new vroom-ask" role="dialog" aria-modal="true" aria-label={_t("Начать урок")}>
      <header><button type="button" aria-label={_t("Назад")} onClick={onClose}><Ic e="back" /></button><h2>{_t("Начать урок")}</h2></header>
      <div className="less-new-b">
        <label className="less-f"><span>{_t("Тема")}</span><input maxLength={120} value={topic} placeholder={_t("Например: Аль-Фатиха и гунна")} onChange={(e) => setTopic(e.target.value)} /></label>
        <h3>{_t("Как пройдёт урок")}</h3>
        <div className="less-box">
          <p><Ic e="check" /><span>{_t("Ученики входят без звука")}<small>{_t("говорит тот, кому дал слово")}</small></span></p>
          <p><Ic e="check" /><span>{_t("Экран и доска только у учителя")}<small>{_t("во время урока можно дать доску ученику")}</small></span></p>
          {sw(chat, setChat, _t("Чат во время урока"))}
          {sw(push, setPush, _t("Позвать уведомлением"), _t("придёт тем, у кого включены уведомления круга"))}
        </div>
        <p className="less-sm">{_t("До {0} учеников. Камер нет. Про запись спросим перед началом.", LESSON_MAX)}</p>
      </div>
      <footer><button type="button" className="pri-btn" onClick={() => (rec.can ? setAsk(true) : go(false))}>{_t("Начать урок")}</button>
        {onTalk && <button type="button" className="link-btn" onClick={() => { onClose(); onTalk(); }}>{_t("Просто поговорить, до 6 человек")}</button>}</footer>
      {ask && <><div className="dim" onClick={() => setAsk(false)} />
        <div className="sheet" role="dialog" aria-modal="true" aria-label={_t("Записать этот урок?")}>
          <h3>{_t("Записать этот урок?")}</h3>
          <p>{_t("Кто не придёт, посмотрит потом. Запись увидят только участники круга. Через 30 дней она удалится сама.")}</p>
          {sw(voices, setVoices, _t("Голоса учеников тоже"), voices ? _t("пишем и тех, кому ты дал слово") : _t("сейчас пишем только тебя, доску и Коран"))}
          <button type="button" className="pri-btn" onClick={() => go(true)}><Ic e="rec" /> {_t("Начать с записью")}</button>
          <button type="button" className="link-btn" onClick={() => go(false)}>{_t("Начать без записи")}</button>
        </div></>}
    </div>, document.body);
}

/** The cap in the circle's header: starts a lesson, or comes into the one that is on. */
export function LessonBtn({ look, code, title, onTalk }: { look: LessonLook; code: string; title: string; onTalk?: () => void }) {
  const [q, setQ] = useState(false);
  const mine = useLesson();
  if (mine?.code === code && mine.min) return null;
  return <>
    <button type="button" className="wa-hbtn vcall-hb" aria-label={look.lesson ? _t("Войти в урок") : _t("Начать урок")} onClick={() => (look.lesson ? void enterLesson(code, title, undefined, look.lesson.teacher === myUid()) : setQ(true))}><Ic e="grad" /></button>
    {q && <LessonStart code={code} title={title} onClose={() => setQ(false)} onTalk={onTalk} />}
  </>;
}
const myUid = () => { try { return JSON.parse(localStorage.getItem('lm.cloud') || '{}').uid as string; } catch { return ''; } };

/** The line a lesson leaves in the chat: how long, how many. */
export function LessonLine({ m }: { m: { body: string; ref: unknown } }) {
  const r = m.ref as { s?: number; n?: unknown } | null, sec = r?.s ?? 0, n = Number(r?.n ?? 0), topic = m.body.replace(/^🎓 Урок:?\s*/, '');
  return <div className="vcall-line"><i className="ok"><Ic e="grad" /></i><span><b>{topic ? _tj("Урок: {0}", topic) : _t("Урок")}</b><small>{_t("{0} мин", Math.max(1, Math.round(sec / 60)))} · {n} {plural(n, _t("ученик"), _t("ученика"), _t("учеников"))}</small></span></div>;
}

/** «Идёт урок» in the chat. */
export function LessonCard({ l, code, title }: { l: NonNullable<LessonLook['lesson']>; code: string; title: string }) {
  const mine = useLesson();
  const since = useRef({ id: '', at: 0 });
  if (since.current.id !== l.id) since.current = { id: l.id, at: Date.now() - l.sec * 1000 };
  const s = useSec(since.current.at);
  const inn = mine?.id === l.id && mine.phase !== 'end', own = l.teacher === myUid();
  return (
    <div className="vroom-card less-card">
      <div><i /><b>{_t("Идёт урок")}</b><small>{people(l.n)} · {mmss(s)}</small></div>
      {l.title && <p>{_tj("Тема: {0}", l.title)}</p>}
      <div><small>{own ? _t("Ты ведёшь этот урок") : _tj("{0} ведёт. Войдёшь без звука, камер нет", first(l.name))}</small>
        <button type="button" onClick={() => (inn ? foldLesson(false) : void enterLesson(code, title, undefined, own))}>{inn ? _t("Ты внутри") : JOIN()}</button></div>
    </div>
  );
}

/** The same as one line over «Учёба» and «Занятия», where the chat is not seen. */
export function LessonBar({ l, code, title }: { l: NonNullable<LessonLook['lesson']>; code: string; title: string }) {
  const mine = useLesson(), inn = mine?.id === l.id && mine.phase !== 'end', own = l.teacher === myUid();
  return <div className="less-bar"><i /><span><b>{_t("Идёт урок")}{l.title ? `: ${l.title}` : ''}</b><small>{people(l.n)}</small></span><button type="button" onClick={() => (inn ? foldLesson(false) : void enterLesson(code, title, undefined, own))}>{inn ? _t("Ты внутри") : JOIN()}</button></div>;
}

// ---------- the lesson ----------
type Pane = 'people' | 'qs' | 'chat';
function Class({ l, onChat }: { l: Lesson; onChat: (code: string) => void }) {
  const desk = useWide() === 'desk';
  const s = useSec(l.since), rec = useRec();
  const [pane, setPane] = useState<Pane>('people');
  const [sheet, setSheet] = useState<'' | 'ask' | 'people' | 'qs' | 'tools' | 'quiz' | 'rec' | 'end' | 'noscr'>('');
  const box = useRef<HTMLDivElement>(null);
  const chat = useChat(desk && l.chat ? l.code : undefined, desk && pane === 'chat');
  useEffect(() => { box.current?.focus(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; }; }, []);
  const hands = l.seats.filter((x) => x.hand).sort((a, b) => a.hand - b.hand);
  const teacher = l.seats.find((x) => x.teacher), here = currentCircle()?.code === l.code;
  const n = l.seats.length, students = l.seats.filter((x) => !x.teacher).length, open = l.qs.filter((q) => !q.done).length;
  const toChat = () => { if (desk) { setPane('chat'); return; } foldLesson(true); if (here) onChat(l.code); };
  const show = (v: 'quran' | 'board') => act(v === 'quran' && !l.stage.q ? ['q', 1, 1, 7] : ['v', l.stage.v === v ? '' : v]);
  const screen = () => { setSheet(''); if (!l.scr && !canShow()) setSheet('noscr'); else void scrLesson(); };
  // once, a few minutes in: somebody of the circle is not here and nothing is recorded
  const [nag, setNag] = useState(0);
  const absent = l.all - n;
  useEffect(() => { if (l.teach && !nag && !l.rec && rec.can && absent > 0 && s >= 120) setNag(1); if (l.rec) setNag(2); }, [l.teach, l.rec, s, absent, nag, rec.can]);
  const pic = screenOf(), scr = teacher?.scr || l.scr;
  const say = l.phase === 'join' ? _t("Соединяем…") : l.phase === 'lost' ? _t("Восстанавливаем связь…") : `${mmss(s)} · ${people(n)}${l.teach ? ` · ${_t("ведёшь ты")}` : teacher ? ` · ${_tj("ведёт {0}", nameOf(teacher))}` : ''}`;
  const tools: [string, string, boolean, () => void][] = [['book', _t("Коран"), l.stage.v === 'quran', () => show('quran')], ['pen', _t("Доска"), l.stage.v === 'board', () => show('board')], ['screen', _t("Экран"), l.scr, screen], ['poll', _t("Опрос"), Boolean(l.quiz), () => setSheet('quiz')]];
  const stage = (
    <div className="less-stage">
      {scr ? <div className="vmeet-stage">{pic && (l.teach ? <Live st={pic} cls="scr" /> : <Zoom><Live st={pic} cls="scr" /></Zoom>)}<span className="vmeet-wait">{l.teach ? _t("Ты показываешь экран") : _t("Открываем экран…")}</span></div>
        : l.stage.v === 'quran' ? <QuranPage st={l.stage} act={l.teach ? act : undefined} teach={l.teach} />
        : l.stage.v === 'board' ? <Board st={l.stage} act={l.teach ? act : undefined} send={l.draw ? drawFor : undefined} />
        : <Talkers l={l} />}
    </div>
  );
  return (
    <div className={`vcall vroom vmeet less${desk ? ' desk' : ''}${l.teach ? ' teach' : ''} p-${l.phase === 'join' ? 'join' : 'in'}`} role="dialog" aria-modal="true" aria-label={_t("Урок в круге «{0}»", l.title)} tabIndex={-1} ref={box}>
      <header className="vmeet-top"><h2>{l.title}</h2><p aria-live="polite">{say}</p>{desk && <button type="button" onClick={() => foldLesson(true)}>{_t("Свернуть")}</button>}</header>
      <div className="less-bars">
        {l.rec > 0 && <p className="less-rec" role="status"><i />{l.teach ? (l.rec === 2 ? _t("Идёт запись · голоса учеников тоже") : _t("Идёт запись")) : l.rec === 2 ? _t("Идёт запись · твой голос запишется, когда тебе дадут слово") : _t("Идёт запись · твой голос не записывается")}</p>}
        {l.tap && <button type="button" className="less-tap" onClick={soundLesson}><Ic e="sound" /> {_t("Нажми, чтобы включить звук")}</button>}
      </div>
      <div className="vmeet-main">
        {desk && l.teach && <nav className="less-tools">{tools.map(([i, t, on, f]) => <button key={i} type="button" aria-pressed={on} onClick={f}><Ic e={i} />{t}</button>)}</nav>}
        {stage}
        {l.quiz && !desk && <QuizCard l={l} students={students} />}
        {!desk && !l.teach && (l.stage.v || scr) && !l.floor && <Speaking l={l} />}
        {!l.teach && l.floor && <Turn l={l} />}
        {!desk && l.teach && nag === 1 ? <Nag l={l} onDone={() => setNag(2)} /> : !desk && l.teach && <div className="less-side mini"><Hands l={l} hands={hands} short /></div>}
        {desk && <aside className="less-side">
          {l.quiz && <QuizCard l={l} students={students} />}
          <div className="less-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={pane === 'people'} onClick={() => setPane('people')}>{_t("Ученики")} {students}</button>
            <button type="button" role="tab" aria-selected={pane === 'qs'} onClick={() => setPane('qs')}>{_t("Вопросы")}{open > 0 && <em>{open}</em>}</button>
            {l.chat && <button type="button" role="tab" aria-selected={pane === 'chat'} onClick={() => setPane('chat')}>{_t("Чат")}</button>}
          </div>
          {l.teach && nag === 1 && <Nag l={l} onDone={() => setNag(2)} />}
          {pane === 'people' ? <Hands l={l} hands={hands} /> : pane === 'qs' ? <Questions l={l} /> : <SideChat chat={chat} seats={l.seats.map((x) => ({ uid: x.uid, name: nameOf(x) }))} />}
        </aside>}
      </div>
      <div className="vmeet-notes">
        <RoadNote quiet={l.quiet ?? 0} />
        {l.say ? <div className="vcall-why" role="status">{SAY()[l.say]}</div>
          : l.noMic && (l.teach || l.floor) ? <div className="vcall-why"><b>{_t("Нет доступа к микрофону")}</b>{_t("Тебя не слышно.")} {micHow()}</div>
          : l.teach && l.phase === 'in' && !students ? <div className="vcall-net"><span>{_t("Ты пока один. Карточка урока видна в чате круга.")}</span></div>
          : !l.teach && l.phase === 'in' && !teacher ? <div className="vcall-net"><span>{_t("Учитель вышел или потерял связь. Ждём его.")}</span></div> : null}
      </div>
      <div className="vcall-bs vmeet-bs">
        {l.teach ? <>
          <Btn cls={l.onAir && !l.muted ? 'wht' : ''} on={l.onAir && !l.muted} label={l.onAir && !l.muted ? _t("Микрофон") : _t("Без звука")} onClick={() => void micLesson()}><Ic e={l.onAir && !l.muted ? '🎙' : 'mic-off'} /></Btn>
          {!desk && <Btn label={hands.length ? _t("Руки: {0}", hands.length) : _t("Ученики")} onClick={() => setSheet('people')}><Ic e={hands.length ? 'raise' : 'users'} />{hands.length > 0 && <em className="vmeet-new">{hands.length}</em>}</Btn>}
          {!desk && <Btn label={_t("Показать")} onClick={() => setSheet('tools')}><Ic e="pen" /></Btn>}
          {desk && <Btn label={_t("Всех без звука")} onClick={() => void floorLesson(null, false)}><Ic e="mute" /></Btn>}
          {!desk && <Btn label={_t("Вопросы")} onClick={() => setSheet('qs')}><Ic e="question" />{open > 0 && <em className="vmeet-new">{open}</em>}</Btn>}
          {desk && rec.can && <Btn cls={l.rec ? 'wht' : ''} on={l.rec > 0} label={_t("Запись")} onClick={() => setSheet('rec')}><Ic e="rec" /></Btn>}
          <Btn cls="red" label={_t("Закончить")} onClick={() => setSheet('end')}><Down /></Btn>
        </> : <>
          <Btn cls={l.onAir && !l.muted ? 'wht' : l.floor ? '' : 'dimm'} on={l.onAir && !l.muted} label={l.onAir && !l.muted ? _t("Микрофон") : _t("Без звука")} onClick={() => { if (l.floor) void micLesson(); else void handLesson(); }}><Ic e={l.onAir && !l.muted ? '🎙' : 'mic-off'} /></Btn>
          <Btn cls={l.hand ? 'wht' : ''} on={l.hand} label={l.hand ? _t("Опустить") : _t("Рука")} onClick={() => void handLesson()}><Ic e="raise" /></Btn>
          <Btn label={_t("Вопрос")} onClick={() => setSheet('ask')}><Ic e="question" /></Btn>
          {l.chat && <Btn label={_t("Чат")} onClick={toChat}><Ic e="💬" /></Btn>}
          <Btn cls="red" label={_t("Выйти")} onClick={leaveLesson}><Down /></Btn>
        </>}
      </div>
      {sheet && <><div className="dim" onClick={() => setSheet('')} />
        <div className="sheet vroom-ask vmeet-sheet less-sh" role="dialog" aria-modal="true" aria-label={_t("Урок")}>
          {sheet === 'ask' && <AskSheet l={l} onClose={() => setSheet('')} />}
          {sheet === 'people' && <><h3>{_t("Ученики")} {students}</h3><Hands l={l} hands={hands} /></>}
          {sheet === 'qs' && <><h3>{_t("Вопросы")}</h3><Questions l={l} /></>}
          {sheet === 'quiz' && <QuizNew l={l} onClose={() => setSheet('')} />}
          {sheet === 'rec' && <RecSheet l={l} onClose={() => setSheet('')} />}
          {sheet === 'tools' && <><h3>{_t("Что показать классу")}</h3><div className="less-grid">{tools.map(([i, t, on, f]) => <button key={i} type="button" aria-pressed={on} onClick={() => { setSheet(''); f(); }}><Ic e={i} />{t}</button>)}
            {rec.can && <button type="button" aria-pressed={l.rec > 0} onClick={() => setSheet('rec')}><Ic e="rec" />{_t("Запись")}</button>}{l.chat && <button type="button" onClick={() => { setSheet(''); toChat(); }}><Ic e="💬" />{_t("Чат")}</button>}</div></>}
          {sheet === 'noscr' && <><h3>{_t("С этого устройства показать нельзя")}</h3><p>{_t("Экран показывают с компьютера или с iPhone на iOS 27. Коран и доска работают на любом телефоне.")}</p><button type="button" className="pri-btn" onClick={() => setSheet('')}>{_t("Понятно")}</button></>}
          {sheet === 'end' && <><h3>{_t("Закончить урок для всех?")}</h3><p>{l.rec ? _t("Запись остановится. Дальше ты решишь, отправить её в круг или удалить.") : _t("Все ученики выйдут из урока.")}</p>
            <button type="button" className="pri-btn red" onClick={() => void endLesson()}>{_t("Закончить урок")}</button><button type="button" className="link-btn" onClick={() => setSheet('')}>{_t("Продолжить урок")}</button></>}
        </div></>}
    </div>
  );
}
const SAY = (): Record<Exclude<Lesson['say'], ''>, string> => ({
  scrno: _t("Не получилось показать экран. Разреши браузеру запись экрана в настройках системы."), many: _t("Сразу говорить могут пятеро. Сначала выключи кого-то."), floor: _t("Слово даёт учитель. Подними руку."),
  nomic: _t("Нет доступа к микрофону"), sent: _t("Вопрос отправлен учителю."), slow: _t("Ты задал много вопросов. Подожди немного."), qno: _t("Вопрос не отправился. Проверь интернет."),
});

/** Nothing is shown: who speaks, large. */
function Talkers({ l }: { l: Lesson }) {
  const on = l.seats.filter((x) => x.teacher || x.mic);
  return <div className="less-talk">{on.map((x) => <div key={x.uid} className={`vroom-seat${x.talk ? ' talk' : ''}`}><span className="vroom-av"><Face s={x} size={92} />{x.muted && <em><Ic e="mic-off" /></em>}</span><b>{x.me ? _t("Ты") : first(nameOf(x))}</b><small>{x.teacher ? _t("учитель") : x.talk ? _t("говорит") : _t("слушает")}</small></div>)}
    {l.topic && <p>{_tj("Тема: {0}", l.topic)}</p>}</div>;
}
function Speaking({ l }: { l: Lesson }) {
  const on = l.seats.filter((x) => x.mic && !x.muted), x = on.find((y) => y.talk && !y.teacher) ?? on.find((y) => y.talk) ?? l.seats.find((y) => y.teacher); if (!x) return null;
  return <div className={`less-who${x.talk ? ' talk' : ''}`}><Face s={x} size={38} /><span><b>{x.me ? _t("Ты") : nameOf(x)}</b><small>{x.talk ? _t("говорит") : x.muted || !x.mic ? _t("без звука") : x.teacher ? _t("учитель") : _t("слушает")}</small></span><Ic e={x.muted || !x.mic ? 'mic-off' : '🎙'} /></div>;
}
/** The student was given the floor: nothing is heard until he switches the microphone on himself. */
function Turn({ l }: { l: Lesson }) {
  return <div className="less-turn" role="status"><b>{l.onAir ? (l.muted ? _t("Ты без звука") : _t("Тебя слышат все")) : _t("Тебе дали слово")}</b>
    {!l.onAir && <p>{_t("Тебя услышат, когда нажмёшь кнопку.")}</p>}
    <button type="button" className="pri-btn" disabled={l.busy} onClick={() => void micLesson()}><Ic e={l.onAir && !l.muted ? 'mic-off' : '🎙'} /> {l.busy ? _t("Включаем…") : l.onAir && !l.muted ? _t("Выключить звук") : _t("Включить микрофон")}</button>
    <button type="button" className="link-btn" onClick={passLesson}>{l.onAir ? _t("Закончить говорить") : _t("Пропустить")}</button></div>;
}
function Nag({ l, onDone }: { l: Lesson; onDone: () => void }) {
  const n = l.all - l.seats.length;
  return <div className="less-turn" role="status"><b>{_t("Урок не записывается")}</b><p>{_t("Нет {0} из круга. Записать для них?", people(n))}</p>
    <button type="button" className="pri-btn" onClick={() => { onDone(); void startRec(false); }}><Ic e="rec" /> {_t("Записывать с этого места")}</button><button type="button" className="link-btn" onClick={onDone}>{_t("Не нужно")}</button></div>;
}
function Row({ s, sub, children }: { s: LSeat; sub: string; children?: ReactNode }) { return <div className={`less-row${s.talk ? ' talk' : ''}`}><Face s={s} size={34} /><span><b>{s.me ? _t("Ты") : nameOf(s)}</b><small>{sub}</small></span>{children}</div>; }
/** Raised hands in their order, who speaks, who listens. The buttons are only the teacher's. */
function Hands({ l, hands, short }: { l: Lesson; hands: LSeat[]; short?: boolean }) {
  const t = l.teach, floor = l.seats.filter((x) => x.floor && !x.teacher), rest = l.seats.filter((x) => !x.teacher && !x.floor && !x.hand);
  const at = (i: number) => [_t("первый"), _t("второй"), _t("третий")][i] ?? _t("{0}-й", i + 1);
  return <div className="less-list">
    {short && !hands.length && !floor.length && <p className="less-none">{_t("Когда ученик поднимет руку, он появится здесь.")}</p>}
    {hands.length > 0 && <h4>{_t("Подняли руку")}</h4>}
    {hands.map((x, i) => <Row key={x.uid} s={x} sub={at(i)}>{t && <button type="button" className="go" onClick={() => void floorLesson(x.uid, true)}>{_t("Дать слово")}</button>}</Row>)}
    {floor.length > 0 && <h4>{_t("Говорит")}</h4>}
    {floor.map((x) => <Row key={x.uid} s={x} sub={x.mic ? (x.muted ? _t("без звука") : _t("на связи")) : _t("ещё не включил микрофон")}>{t && <>{l.stage.v === 'board' && <button type="button" aria-pressed={x.draw} onClick={() => void penLesson(x.uid, !x.draw)}>{x.draw ? _t("Забрать доску") : _t("Дать доску")}</button>}<button type="button" onClick={() => void floorLesson(x.uid, false)}>{_t("Выключить")}</button></>}</Row>)}
    {!short && rest.length > 0 && <h4>{_t("Слушают")}</h4>}
    {!short && rest.map((x) => <Row key={x.uid} s={x} sub={_t("без звука")}>{t && <button type="button" onClick={() => void floorLesson(x.uid, true)}>{_t("Дать слово")}</button>}</Row>)}
    {!short && !l.seats.some((x) => !x.teacher) && <p className="less-none">{_t("Здесь появятся ученики, когда войдут.")}</p>}
    {!short && t && floor.length > 0 && <button type="button" className="ghost-btn" onClick={() => void floorLesson(null, false)}><Ic e="mic-off" /> {_t("Выключить всех")}</button>}
  </div>;
}
function Questions({ l }: { l: Lesson }) {
  return <div className="less-list">{!l.qs.length && <p className="less-none">{l.teach ? _t("Вопросов пока нет. Ученик может спросить и без имени.") : _t("Вопросов пока нет.")}</p>}
    {l.qs.map((q) => <div key={q.id} className={`less-q${q.done ? ' done' : ''}`}><b>{q.mine ? _t("Ты") : q.anon ? _t("Аноним") : q.name}</b><p>{q.body}</p>
      {q.done ? <small><Ic e="check" /> {_t("отвечено на уроке")}</small> : <>{q.too > 0 && <small>{_t("у {0} тоже", people(q.too))}</small>}
        {l.teach ? <button type="button" className="go" onClick={() => void qLesson(q.id, 'done')}>{_t("Отвечено")}</button> : !q.mine && <button type="button" aria-pressed={q.too_me} onClick={() => void qLesson(q.id, 'too')}>{_t("У меня тоже")}</button>}</>}</div>)}
    {l.teach && l.qs.some((q) => !q.done) && <p className="less-none">{_t("На что не успеешь ответить, останется в круге: Учёба → Вопросы.")}</p>}</div>;
}
function AskSheet({ l, onClose }: { l: Lesson; onClose: () => void }) {
  const [t, setT] = useState(''), [anon, setAnon] = useState(false), [busy, setBusy] = useState(false);
  const others = l.qs.filter((q) => !q.done && !q.mine);
  const go = async (e: FormEvent) => { e.preventDefault(); if (!t.trim() || busy) return; setBusy(true); const ok = await askLesson(t.trim(), anon); setBusy(false); if (ok) onClose(); };
  return <form onSubmit={go}><h3>{_t("Вопрос учителю")}</h3><textarea rows={3} maxLength={400} value={t} autoFocus placeholder={_t("Что непонятно?")} onChange={(e) => setT(e.target.value)} />
    <label className="dm-tg"><span>{_t("Не показывать моё имя")}<small>{_t("учитель и ученики увидят «Аноним»")}</small></span><input type="checkbox" role="switch" checked={anon} onChange={(e) => setAnon(e.target.checked)} /></label>
    <button type="submit" className="pri-btn" disabled={!t.trim() || busy}>{_t("Отправить")}</button><button type="button" className="link-btn" onClick={onClose}>{_t("Отмена")}</button>
    {others.length > 0 && <><h4>{_t("Уже спросили")}</h4><Questions l={{ ...l, qs: others }} /></>}</form>;
}

// ---------- the quick question ----------
function QuizCard({ l, students }: { l: Lesson; students: number }) {
  const z = l.quiz!, all = z.all ?? [], n = all.reduce((a, b) => a + b, 0), shown = Boolean(z.all);
  return <div className="less-quiz"><small>{z.open ? (l.teach ? _t("Опрос · ответили {0} из {1}", n, students) : _t("Опрос")) : _t("Итог опроса · ответили {0}", n)}</small><b>{z.q}</b>
    {z.o.map((o, i) => { const p = n ? Math.round(((all[i] ?? 0) / n) * 100) : 0; const cls = `${z.ok === i ? 'ok' : ''}${z.mine === i ? ' mine' : ''}`; return shown ? <div key={i} className={`r ${cls}`}><i style={{ width: `${p}%` }} /><span>{o}{z.ok === i && <Ic e="check" />}</span><em>{p}%</em></div> : <button key={i} type="button" className={`r ${cls}`} aria-pressed={z.mine === i} onClick={() => voteLesson(i)}><span>{o}</span></button>; })}
    {l.teach ? <p>{z.open && <button type="button" className="go" onClick={() => void quizLesson({ open: false })}>{_t("Показать итог")}</button>}<button type="button" onClick={() => void quizLesson(null)}>{_t("Убрать опрос")}</button></p>
      : <small>{z.open ? (z.mine != null ? _t("Ответ принят, его можно поменять.") : _t("Имена видит только учитель.")) : z.ok != null && z.mine != null ? (z.mine === z.ok ? _t("Ты ответил верно, машаАллах!") : _t("Верный ответ отмечен зелёным.")) : _t("Имена видит только учитель.")}</small>}
    {l.teach && z.who && z.ok != null && !z.open && (() => { const bad = l.seats.filter((x) => z.who![x.uid] !== undefined && z.who![x.uid] !== z.ok); return bad.length ? <small>{_tj("Ошиблись (видишь только ты): {0}", bad.map((x) => first(nameOf(x))).join(', '))}</small> : null; })()}
  </div>;
}
function QuizNew({ l, onClose }: { l: Lesson; onClose: () => void }) {
  const [q, setQ] = useState(''), [o, setO] = useState(['', '']), [ok, setOk] = useState<number | null>(null), [bad, setBad] = useState(false);
  const full = o.map((x) => x.trim()).filter(Boolean);
  const go = async (e: FormEvent) => { e.preventDefault(); const right = ok !== null && o[ok]?.trim() ? full.indexOf(o[ok].trim()) : null; if (await quizLesson({ q: q.trim(), o: full, ok: right })) onClose(); else setBad(true); };
  return <form onSubmit={go}><h3>{_t("Быстрый опрос")}</h3><input className="less-in" maxLength={200} value={q} autoFocus placeholder={_t("Например: сколько счётов тянем гунну?")} aria-label={_t("Вопрос")} onChange={(e) => setQ(e.target.value)} />
    {o.map((x, i) => <div key={i} className="less-opt"><button type="button" role="radio" aria-checked={ok === i} aria-label={_t("Это верный ответ")} onClick={() => setOk(ok === i ? null : i)}>{ok === i && <Ic e="check" />}</button><input className="less-in" maxLength={100} value={x} placeholder={_t("Ответ {0}", i + 1)} onChange={(e) => setO(o.map((y, k) => (k === i ? e.target.value : y)))} /></div>)}
    {o.length < 5 && <button type="button" className="link-btn" onClick={() => setO([...o, ''])}>{_t("＋ Ещё ответ")}</button>}
    <small>{_t("Отметь кружком верный ответ, если он есть. Ученики увидят его только в итоге.")}</small>{bad && <p>{_t("Не отправилось. Проверь интернет.")}</p>}
    <button type="submit" className="pri-btn" disabled={!q.trim() || full.length < 2}>{l.quiz ? _t("Заменить опрос") : _t("Спросить класс")}</button><button type="button" className="link-btn" onClick={onClose}>{_t("Отмена")}</button></form>;
}
function RecSheet({ l, onClose }: { l: Lesson; onClose: () => void }) {
  const [voices, setVoices] = useState(false);
  return l.rec ? <><h3>{_t("Идёт запись")}</h3><p>{_t("Её увидят только участники круга, когда ты отправишь её после урока.")}</p><button type="button" className="pri-btn" onClick={() => { stopRec(); onClose(); }}>{_t("Остановить запись")}</button><button type="button" className="link-btn" onClick={onClose}>{_t("Записывать дальше")}</button></>
    : <><h3>{_t("Записывать урок?")}</h3><p>{_t("Кто не пришёл, посмотрит потом. Все ученики увидят строку «Идёт запись».")}</p>
      <label className="dm-tg"><span>{_t("Голоса учеников тоже")}<small>{voices ? _t("пишем и тех, кому ты дал слово") : _t("сейчас пишем только тебя, доску и Коран")}</small></span><input type="checkbox" role="switch" checked={voices} onChange={(e) => setVoices(e.target.checked)} /></label>
      <button type="button" className="pri-btn" onClick={() => { onClose(); void startRec(voices); }}><Ic e="rec" /> {_t("Записывать с этого места")}</button><button type="button" className="link-btn" onClick={onClose}>{_t("Не нужно")}</button></>;
}

// ---------- after the lesson ----------
function whyOf(why: string): { h: string; s: string; go?: string } {
  switch (why) {
    case 'over': return { h: _t("Урок закончен"), s: _t("Домашка и конспект будут в круге, на вкладках «Учёба» и «Занятия».") };
    case 'late': return { h: _t("Урок уже закончился"), s: _t("Если была запись, она появится в чате круга и в «Занятиях».") };
    case 'full': return { h: _t("Мест больше нет"), s: _t("На уроке уже {0} учеников.", LESSON_MAX) };
    case 'lead': return { h: _t("Урок не начался"), s: _t("Урок начинает учитель или владелец круга.") };
    case 'kicked': case 'closed': return { h: _t("Ты вышел из урока"), s: _t("Тебя больше нет в этом круге.") };
    case 'other': return { h: _t("Урок открыт на другом устройстве"), s: _t("Войти можно только с одного устройства сразу."), go: _t("Войти здесь") };
    case 'slow': return { h: _t("Урок не начался"), s: _t("Слишком много уроков за этот час. Подожди немного.") };
    case 'fail': return { h: _t("Связь прервалась"), s: _t("Урок продолжается, можно вернуться."), go: _t("Войти снова") };
    default: return { h: _t("Нет интернета"), s: _t("Проверь связь и войди снова."), go: _t("Войти снова") };
  }
}
interface Report { title: string; day: string; sec: number; qs: number; who: { uid: string; name: string; color: string; avatar?: never; photo?: string; sec: number; spoke: boolean }[] }
function End({ l }: { l: Lesson }) {
  const mine = l.teach && (l.why === 'ended' || l.why === 'over');
  const w = whyOf(l.why);
  if (mine) return <After l={l} />;
  return <div className="less-new less-end" role="dialog" aria-modal="true" aria-label={w.h}><header><button type="button" aria-label={_t("Закрыть")} onClick={closeLesson}><Ic e="back" /></button><h2>{w.h}</h2></header>
    <div className="less-new-b"><p>{w.s}</p></div><footer>{w.go && <button type="button" className="pri-btn" onClick={() => void enterLesson(l.code, l.title, undefined, l.teach)}>{w.go}</button>}<button type="button" className="link-btn" onClick={closeLesson}>{_t("В круг")}</button></footer></div>;
}
const addDay = (n: number) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** «Урок закончен» for the teacher: the recording, who was there, homework, the notes. */
function After({ l }: { l: Lesson }) {
  const [r, setR] = useState<Report | null>(null), [all, setAll] = useState(false);
  const [form, setForm] = useState<'' | 'hw' | 'note'>(''), [hw, setHw] = useState({ t: '', d: 7 }), [note, setNote] = useState(''), [did, setDid] = useState({ hw: false, note: false }), [bad, setBad] = useState(false);
  useEffect(() => { void meRpc<Report | null>('lm_less_report', { p_lesson: l.id }).then(setR, () => {}); }, [l.id]);
  const few = Math.min(60, (r?.sec ?? 0) / 3); // came for less than a minute: was not there
  const was = r?.who.filter((x) => x.sec > few) ?? [], not = r?.who.filter((x) => x.sec <= few) ?? [], list = [...was, ...not];
  const part = (x: number) => (r && x > r.sec * 0.85 ? _t("весь урок") : _t("{0} мин", Math.max(1, Math.round(x / 60))));
  const say = (body: string) => void meRpc('lm_chat_send', { p_code: l.code, p_body: body.slice(0, 300), p_ref: null, p_kind: 'event' }).catch(() => {});
  const openNote = () => {
    const words = l.stage.b.filter((i) => i.t).map((i) => i.t!), qs = l.qs.filter((q) => q.done).map((q) => q.body);
    setNote([words.length ? `${_t("На доске")}:\n${words.join('\n')}` : '', qs.length ? `${_t("Вопросы на уроке")}:\n${qs.map((q) => `· ${q}`).join('\n')}` : ''].filter(Boolean).join('\n\n')); setForm('note');
  };
  const saveHw = async () => { const id = await meRpc<number>('lm_st_task_set', { p_code: l.code, p_id: 0, p: { title: hw.t.trim(), body: '', due: addDay(hw.d), due_p: null } }).catch(() => 0); setBad(!id); if (id) { say(_tj("📝 Домашка: «{0}»{1}", hw.t.trim(), '')); setDid({ ...did, hw: true }); setForm(''); } };
  const saveNote = async () => { const id = await meRpc<number>('lm_st_note_set', { p_code: l.code, p_id: 0, p: { title: l.topic || _t("Урок"), day: addDay(0), body: note.trim() } }).catch(() => 0); setBad(!id); if (id) { setDid({ ...did, note: true }); setForm(''); } };
  return (
    <div className="less-new less-end vroom-ask" role="dialog" aria-modal="true" aria-label={_t("Урок закончен")}>
      <header><button type="button" aria-label={_t("Закрыть")} onClick={closeLesson}><Ic e="back" /></button><h2>{_t("Урок закончен")}</h2></header>
      <div className="less-new-b">
        <AfterRec id={l.id} absent={not.map((x) => x.name)} />
        <div className="less-box"><b>{r ? _t("Кто был: {0} из {1}", was.length, list.length) : _t("Кто был")}</b>{!r && <p>{_t("Загружаю…")}</p>}
          {(all ? list : list.slice(0, 4)).map((x) => <div key={x.uid} className="less-row"><Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={34} /><span><b>{x.name}</b><small>{x.sec > few ? `${part(x.sec)}${x.spoke ? ` · ${_t("говорил")}` : ''}` : _t("не был")}</small></span></div>)}
          {list.length > 4 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>{_t("Показать всех")}</button>}</div>
        <div className="less-box">
          <button type="button" className="less-do" disabled={did.hw} onClick={() => setForm(form === 'hw' ? '' : 'hw')}><Ic e={did.hw ? 'check' : 'pen'} /><span>{did.hw ? _t("Домашка отправлена в круг") : _t("Дать домашку")}<small>{_t("сдать можно голосом, в «Учёбе»")}</small></span></button>
          {form === 'hw' && <div className="less-form"><input className="less-in" autoFocus maxLength={140} value={hw.t} placeholder={_t("Например: прочитать Аль-Фатиху голосом")} onChange={(e) => setHw({ ...hw, t: e.target.value })} /><div className="bw-chips">{([[1, _t("Завтра")], [3, _t("3 дня")], [7, _t("Неделя")]] as [number, string][]).map(([d, t]) => <button key={d} type="button" aria-pressed={hw.d === d} onClick={() => setHw({ ...hw, d })}>{t}</button>)}</div><button type="button" className="pri-btn" disabled={!hw.t.trim()} onClick={() => void saveHw()}>{_t("Дать задание")}</button></div>}
          <button type="button" className="less-do" disabled={did.note} onClick={openNote}><Ic e={did.note ? 'check' : 'book'} /><span>{did.note ? _t("Конспект сохранён в «Занятиях»") : _t("Сохранить конспект")}<small>{_t("слова с доски и отвеченные вопросы")}</small></span></button>
          {form === 'note' && <div className="less-form"><textarea rows={6} maxLength={8000} value={note} placeholder={_t("Что прошли на уроке")} onChange={(e) => setNote(e.target.value)} /><button type="button" className="pri-btn" disabled={!note.trim()} onClick={() => void saveNote()}>{_t("Сохранить")}</button></div>}
          {r && r.qs > 0 && <p><Ic e="question" /><span>{_t("Осталось вопросов: {0}", r.qs)}<small>{_t("ответить можно позже: Учёба → Вопросы")}</small></span></p>}
          {bad && <p>{_t("Не сохранилось. Проверь интернет.")}</p>}
        </div>
      </div>
      <footer><button type="button" className="pri-btn" onClick={closeLesson}>{_t("Готово")}</button></footer>
    </div>
  );
}
