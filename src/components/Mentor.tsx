// «Наставник» (13.12.2026; 30.12.2026 по макету /mnt/project-files/mentor-all/mockup.png, утвердил Ильгиз): one helper for all the services.
// The choice of up to 4 services (by icons or in one's own words), what it already sees there and two or three questions, the day by the
// prayers with «Открыть», the chat where one phrase changes the plan with «Отменить», the week by services, what it remembers.
// Logic and storage: src/mentor.ts, src/mentorSvc.ts; the server: api/_mentor.js.
import { FreeNow } from './FreeNow';
import { useEffect, useRef, useState } from 'react';
import type { AppState, MentorItem, MentorState } from '../types';
import { _t, _tj, LANG } from '../i18n';
import { IcT } from './LIcon';
import { SvcIcon } from './SvcIcon';
import { track } from '../usage';
import { authMe } from '../auth';
import { listen, sttAvailable, type Listening } from '../speech';
import { M_DIRS, M_MAX, M_SLOTS } from '../mentorDirs';
import { M_GROUPS, baseOf, goName, guessDirs, mName, mentorBook, placeLine, svcOf, takeSnap } from '../mentorSvc';
import {
  LIMIT, applyAnswer, askChat, askPlan, dayOf, deliverDue, hintOf, inOrder, leftMin, loadChat, saveChat, undoTo, usedToday, weekBySvc, weekOver, weekStats, type MMsg,
} from '../mentor';

type Upd = (f: (s: AppState) => AppState) => void;
type View = 'chat' | 'plan' | 'set';
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
const ERR: Record<string, () => string> = {
  signin: () => _t("Наставнику нужен вход по почте: Профиль → Аккаунт."),
  limit: () => _tj("На сегодня {0} сообщений закончились. Завтра продолжим, ин шаа Аллах.", LIMIT),
  refused: () => _t("Не получилось ответить. Попробуй сказать по-другому."),
};
const errText = (e: string) => (ERR[e] ?? (() => _t("Нет связи. Попробуй ещё раз.")))();
const SLOT: Record<string, string> = { fajr: _t("После Фаджра"), dhuhr: _t("После Зухра"), asr: _t("После Асра"), maghrib: _t("После Магриба"), isha: _t("После Иши"), sleep: _t("Перед сном"), '': _t("В любое время") };
const slotOf = (x: MentorItem) => (M_SLOTS.includes(x.at ?? '') ? x.at! : '');
/** Opens a place of the app; App.tsx listens. */
const openPlace = (id: string) => { track('mentor', 'open'); window.dispatchEvent(new CustomEvent('lm-mentor-go', { detail: id })); };
const placeFor = (x: MentorItem) => x.go || M_DIRS[x.dir]?.places[0] || '';
const Mark = ({ d }: { d?: 0 | 1 | 2 }) => <i>{d === 1 ? '✓' : d === 0 ? '✕' : d === 2 ? '½' : ''}</i>;
const cls = (x: MentorItem) => (x.done === 1 ? ' ok' : x.done === 0 ? ' no' : x.done === 2 ? ' half' : '');

/** A field to write or say something. */
function Say({ value, set, onSend, busy, ph, lines = 1 }: { value: string; set: (t: string) => void; onSend?: () => void; busy?: boolean; ph: string; lines?: number }) {
  const [mic, setMic] = useState<Listening | null>(null);
  const micRef = useRef<Listening | null>(null);
  micRef.current = mic;
  useEffect(() => () => micRef.current?.abort(), []);
  const talk = () => {
    if (mic) { mic.stop(); return; }
    const was = value.trim();
    const put = (t: string) => set(`${was}${was && t ? ' ' : ''}${t}`.slice(0, 1500));
    setMic(listen(LANG === 'en' ? 'en-US' : 'ru-RU', put, (t) => { if (t) put(t); setMic(null); }));
  };
  return (
    <form className={`mn-in${onSend ? '' : ' free'}`} onSubmit={(e) => { e.preventDefault(); mic?.stop(); onSend?.(); }}>
      <textarea rows={lines} value={value} maxLength={1500} placeholder={mic ? _t("Слушаю…") : ph} onChange={(e) => set(e.target.value)} />
      {sttAvailable() && <button type="button" className={`mn-mic${mic ? ' on' : ''}`} onClick={talk} aria-label={mic ? _t("Остановить запись") : _t("Сказать голосом")}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></button>}
      {onSend && <button type="submit" disabled={busy || !value.trim()} aria-label={_t("Отправить")}>➤</button>}
    </form>
  );
}

export function Mentor({ state, update, today, times, back, onExit }: { state: AppState; update: Upd; today: string; times: Record<string, Date> | null; back: string; onExit: () => void }) {
  const m = state.mentor;
  const you = state.settings.aiYou ?? 'ty';
  const name = (state.settings.name ?? '').split(' ')[0];
  const [view, setView] = useState<View>('chat');
  const [chat, setChat] = useState<MMsg[]>(loadChat);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const seen = useRef(chat.length);
  const setM = (f: (x: MentorState) => MentorState) => update((s) => (s.mentor ? { ...s, mentor: f(s.mentor) } : s));
  const push = (list: MMsg[]) => { setChat(list); saveChat(list); };
  const patchMsg = (id: string, f: (x: MMsg) => MMsg) => push(chat.map((x) => (x.id === id ? f(x) : x)));

  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => { // the same conversation on another device of this person (src/syncExtra.ts)
    const f = (e: Event) => { if (!busyRef.current && (e as CustomEvent<string[]>).detail.includes('lm.mentor.chat')) setChat(loadChat()); };
    window.addEventListener('lm-extra', f);
    return () => window.removeEventListener('lm-extra', f);
  }, []);

  // The morning plan, the hint and the evening question that are due appear as its messages (made from the plan, no AI).
  useEffect(() => {
    if (!m?.on || m.paused) return;
    const n = deliverDue(m, today, times, name, chat, hintOf(state, today, times));
    if (n) { seen.current = n.length; push(n); }
  }, [m?.days, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // The day stands on top; the screen goes down only when something new is said.
  useEffect(() => { if (view === 'chat' && (busy || chat.length > seen.current)) endRef.current?.scrollIntoView({ block: 'end' }); seen.current = chat.length; }, [chat.length, view, busy]);

  if (!m?.on) return <Setup state={state} update={update} today={today} back={back} onExit={onExit} onDone={(hello) => { const l: MMsg[] = [...loadChat(), { id: `h${Date.now()}`, role: 'assistant', text: hello, at: Date.now() }]; seen.current = l.length; push(l); setView('chat'); window.scrollTo(0, 0); }} />;

  const send = async (t: string) => {
    const q = t.trim();
    if (!q || busy) return;
    setErr(''); setText('');
    const list = [...chat.map((x) => (x.quick ? { ...x, quick: undefined } : x)), { id: `u${Date.now()}`, role: 'user' as const, text: q, at: Date.now() }];
    push(list);
    setBusy(true);
    const a = await askChat(state, m, list, today, you);
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    track('mentor', 'chat');
    const r = applyAnswer(m, a, today);
    const bk = a.card ? mentorBook(state) : undefined;
    // ticks made while it was thinking stay: the answer is applied to the plan as it is now
    update((s) => {
      if (!s.mentor) return s;
      const x = { ...s, mentor: applyAnswer(s.mentor, a, today).m };
      return bk && a.card ? { ...x, books: (x.books ?? []).map((b) => (b.id === bk.id ? { ...b, myCards: [...(b.myCards ?? []), { q: a.card!.q, a: a.card!.a, page: b.page || 1 }] } : b)) } : x;
    });
    push([...list, { id: `a${Date.now()}`, role: 'assistant', text: a.text, at: Date.now(), quick: a.quick.length ? a.quick : undefined,
      ...(a.open ? { open: a.open } : {}), ...(r.l.length ? { ch: { l: r.l, days: m.days } } : {}), ...(bk && a.card ? { card: { book: bk.id, q: a.card.q } } : {}) }]);
  };
  const undo = (x: MMsg) => { if (!x.ch?.days) return; const days = x.ch.days; setM((y) => undoTo(y, days)); patchMsg(x.id, (y) => ({ ...y, ch: { l: y.ch!.l, ok: 2 } })); };
  const uncard = (x: MMsg) => {
    const c = x.card!;
    update((s) => ({ ...s, books: (s.books ?? []).map((b) => (b.id === c.book ? { ...b, myCards: (b.myCards ?? []).filter((y) => y.q !== c.q) } : b)) }));
    patchMsg(x.id, (y) => ({ ...y, card: { ...c, ok: 2 } }));
  };
  // auto '' = the person took the tick off: the app does not put it back by itself
  const tick = (d: string, it: MentorItem) => setM((x) => ({ ...x, days: x.days.map((y) => (y.d === d ? { ...y, items: y.items.map((z) => (z.id === it.id ? (z.done === 1 ? { ...z, done: undefined, auto: '' } : { ...z, done: 1 as const, auto: undefined }) : z)) } : y)) }));

  const over = weekOver(m, today);
  const todayDay = dayOf(m, today);
  const list = inOrder(todayDay);
  const ok = list.filter((x) => x.done === 1).length, left = leftMin(todayDay);
  const used = usedToday(today);
  const lastCh = [...chat].reverse().find((x) => x.ch?.days && !x.ch.ok)?.id;

  return (
    <div className="page mnt">
      <button type="button" className="link-btn pro-back" onClick={onExit}><IcT t={back} /></button>
      <div className="mn-hd"><div className="mn-av">ن</div><div><b>{_t("Наставник")}</b><small>{m.paused ? _t("на паузе") : m.dirs.map(mName).filter(Boolean).join(' · ')}</small></div></div>
      <div className="mn-sg mn-tabs">
        {(['chat', 'plan', 'set'] as View[]).map((v) => <button key={v} type="button" className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'chat' ? _t("Сегодня") : v === 'plan' ? _t("План") : _t("Настройки")}</button>)}
      </div>

      {over && !m.review && <WeekEnd state={state} m={m} today={today} you={you} onReady={(r) => setM((x) => ({ ...x, review: r }))} />}
      {m.review && <Review state={state} m={m} today={today} you={you} onAccept={() => {
        const r = m.review!;
        update((s) => (s.mentor ? { ...s, mentor: { ...s.mentor, week: r.week + 1, goal: r.next.goal, days: r.next.days, review: undefined, base: baseOf(s, s.mentor.dirs), snap: { d: today, v: takeSnap(s, s.mentor.dirs, today) } } } : s));
        push([...chat.map((x) => (x.ch?.days ? { ...x, ch: { ...x.ch, days: undefined } } : x)), { id: `w${Date.now()}`, role: 'assistant', text: r.next.hello, at: Date.now(), auto: 'week' }]);
        setView('chat'); window.scrollTo(0, 0);
      }} onRedo={(r) => setM((x) => ({ ...x, review: r }))} />}

      {view === 'chat' && <>
        {list.length > 0 && <>
          <div className="mn-prog"><b>{_tj("{0} из {1}", ok, list.length)}</b><div className="mn-bar"><i style={{ width: `${(ok / list.length) * 100}%` }} /></div><span>{ok === list.length ? _t("на сегодня всё") : left ? _tj("осталось {0} мин", left) : ''}</span></div>
          {list.map((it, i) => {
            const sl = slotOf(it), go = placeFor(it);
            return <div key={it.id}>
              {(i === 0 || slotOf(list[i - 1]) !== sl) && <div className="mn-slot">{SLOT[sl]}</div>}
              <div className={`mn-task${cls(it)}`}>
                <SvcIcon k={svcOf(it.dir)?.ic ?? ''} size={36} />
                <div><b>{it.t}</b><small>{it.done === 1 && it.auto ? _tj("увидел сам в сервисе, {0}", it.auto) : placeLine(it)}</small></div>
                {it.done !== 1 && go && <button type="button" className="mn-open" onClick={() => openPlace(go)}>{_t("Открыть")}</button>}
                <button type="button" className="mn-tick" aria-pressed={it.done === 1} aria-label={it.done === 1 ? _tj("Снять отметку: {0}", it.t) : _tj("Отметить: {0}", it.t)} onClick={() => tick(today, it)}><Mark d={it.done} /></button>
              </div>
            </div>;
          })}
        </>}
        {!list.length && todayDay && <p className="mn-card">{_t("Сегодня день отдыха по плану.")}</p>}
        <div className="mn-chat">
          {chat.slice(-30).map((x) => <div key={x.id} className={`mn-m ${x.role === 'user' ? 'u' : 'a'}`}>
            <p>{x.text}</p>
            {x.ch && <div className="mn-chg">
              {x.ch.l.slice(0, 8).map((c, i) => <div key={i} className="mn-chl"><SvcIcon k={svcOf(c.dir)?.ic ?? ''} size={26} /><span><b>{mName(c.dir)}</b><small>{c.t}</small></span></div>)}
              {x.ch.l.length > 8 && <small className="mn-c">{_tj("и ещё изменений: {0}", x.ch.l.length - 8)}</small>}
              {x.ch.ok === 2 ? <small className="mn-c">{_t("Отменено, план как был.")}</small> : x.id === lastCh && <div className="mn-row2">
                <button type="button" className="svs-b1" onClick={() => patchMsg(x.id, (y) => ({ ...y, ch: { l: y.ch!.l, ok: 1 } }))}>{_t("Хорошо")}</button>
                <button type="button" className="svs-b2" onClick={() => undo(x)}>{_t("Отменить")}</button></div>}
            </div>}
            {x.card && <div className="mn-crd"><SvcIcon k="books" size={26} /><b>{x.card.ok === 2 ? _t("Карточка убрана") : _t("Карточка добавлена")}</b>{x.card.ok !== 2 && <button type="button" className="link-btn" onClick={() => uncard(x)}>{_t("Отменить")}</button>}</div>}
            {(x.open || x.quick) && <div className="mn-qr">
              {x.open && goName(x.open) && <button type="button" className="on" onClick={() => openPlace(x.open!)}>{_tj("Открыть: {0}", goName(x.open))}</button>}
              {x.quick?.map((q) => <button key={q} type="button" disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
          </div>)}
          {busy && <div className="mn-m a"><p className="mn-dots">…</p></div>}
          {err && <p className="tiny mn-err">{err}</p>}
          <div ref={endRef} />
        </div>
        <Say value={text} set={setText} onSend={() => send(text)} busy={busy} ph={_t("Напиши или скажи…")} />
        <p className="tiny mn-c">{_tj("Сообщений сегодня: {0} из {1}", used, LIMIT)}</p>
        <FreeNow />
      </>}

      {view === 'plan' && <div className="mn-plan">
        <h3>{_tj("Неделя {0}", m.week)}</h3>
        {m.goal && <p className="tiny">{_tj("Цель: {0}", m.goal)}</p>}
        {m.days.map((d) => {
          const n = d.items.filter((x) => x.done === 1).length;
          return <div key={d.d} className={`mn-day${d.d === today ? ' now' : ''}`}>
            <h4>{fmtDay(d.d)}{d.d === today ? ` · ${_t("сегодня")}` : ''} <em>{d.d <= today && d.items.length ? _tj("{0} из {1}", n, d.items.length) : ''}</em></h4>
            {d.items.length ? inOrder(d).map((it) => <button key={it.id} type="button" className={`mn-it sm${cls(it)}`} disabled={d.d > today} onClick={() => tick(d.d, it)}>
              <Mark d={it.done} /><span>{it.t}<small>{[mName(it.dir), slotOf(it) ? SLOT[slotOf(it)].toLowerCase() : ''].filter(Boolean).join(' · ')}</small></span></button>) : <p className="tiny">{_t("День отдыха")}</p>}
          </div>;
        })}
        <p className="tiny mn-c">{_t("Хочешь поменять план? Напиши одной фразой во вкладке «Сегодня»: «заболел», «уехал на два дня», «давай легче».")}</p>
      </div>}

      {view === 'set' && <div className="mn-set">
        <div className="mn-lbl">{_t("Что я помню о тебе")}</div>
        {m.mem.length ? m.mem.map((x, i) => <div key={i} className="mn-mem"><span>{x}</span><button type="button" aria-label={_t("Удалить")} onClick={() => setM((y) => ({ ...y, mem: y.mem.filter((_, j) => j !== i) }))}>✕</button></div>)
          : <p className="tiny">{_t("Пока ничего. Расскажи в чате о своём графике, здоровье и целях, и я запомню главное.")}</p>}
        <div className="mn-lbl">{_t("Сообщения сегодня")}</div>
        <div className="mn-card">{_tj("{0} из {1}", used, LIMIT)}<div className="mn-bar"><i style={{ width: `${Math.min(100, (used / LIMIT) * 100)}%` }} /></div><small>{_t("Утреннее и вечернее сообщение Наставника в лимит не входят.")}</small></div>
        <div className="mn-lbl">{_t("Когда писать")}</div>
        <When when={m.when} eve={m.eve !== false} set={(p) => setM((x) => ({ ...x, ...p }))} />
        <div className="mn-lbl">{_t("Подсказки о других сервисах")}</div>
        <div className="mn-sg"><button type="button" className={m.hints !== false ? 'on' : ''} onClick={() => setM((x) => ({ ...x, hints: undefined }))}>{_t("Не чаще одной в день")}</button><button type="button" className={m.hints === false ? 'on' : ''} onClick={() => setM((x) => ({ ...x, hints: false }))}>{_t("Не нужны")}</button></div>
        {!state.settings.reminders?.on && <p className="tiny mn-c">{_t("Чтобы Наставник писал первым, включи уведомления: Профиль → Напоминания.")}</p>}
        <button type="button" className="svs-b2 w" onClick={() => setM((x) => ({ ...x, paused: !x.paused }))}>{m.paused ? _t("Снять с паузы") : _t("Поставить на паузу")}</button>
        <button type="button" className="link-btn mn-reset" onClick={() => { update((s) => ({ ...s, mentor: s.mentor ? { ...s.mentor, on: false } : s.mentor })); window.scrollTo(0, 0); }}>{_t("Выбрать другие сервисы и составить план заново")}</button>
        <p className="tiny mn-c">{_t("План, память и переписка хранятся на твоём телефоне, а в облаке только если копия включена. Наставник не даёт фетв, не заменяет врача, не читает никах, круги и личные чаты.")}</p>
      </div>}
    </div>
  );
}

function When({ when, eve, set }: { when: MentorState['when']; eve: boolean; set: (p: Partial<Pick<MentorState, 'when' | 'eve'>>) => void }) {
  return <>
    <div className="mn-sg">{(['fajr', 'morning', 'day'] as const).map((w) => <button key={w} type="button" className={when === w ? 'on' : ''} onClick={() => set({ when: w })}>{w === 'fajr' ? _t("После Фаджра") : w === 'morning' ? _t("Утром") : _t("Днём")}</button>)}</div>
    <div className="mn-sg" style={{ marginTop: 6 }}><button type="button" className={!eve ? 'on' : ''} onClick={() => set({ eve: false })}>{_t("Не вечером")}</button><button type="button" className={eve ? 'on' : ''} onClick={() => set({ eve: true })}>{_t("Итог после Иши")}</button></div>
  </>;
}

function Setup({ state, update, today, back, onExit, onDone }: { state: AppState; update: Upd; today: string; back: string; onExit: () => void; onDone: (hello: string) => void }) {
  const old = state.mentor;
  const [step, setStep] = useState<1 | 2>(1);
  const [wish, setWish] = useState(old?.wish ?? '');
  const [dirs, setDirs] = useState<string[]>((old?.dirs ?? []).filter((d) => svcOf(d)).slice(0, M_MAX));
  const [full, setFull] = useState(false);
  const [ask, setAsk] = useState<Record<string, string[]>>(old?.ask ?? {});
  const [min, setMin] = useState(old?.min ?? 30);
  const [when, setWhen] = useState<MentorState['when']>(old?.when ?? 'fajr');
  const [eve, setEve] = useState(old?.eve ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const off = useRef(new Set<string>()); // taken off by hand: the words do not bring them back
  const name = (state.settings.name ?? '').split(' ')[0];
  const toggle = (id: string) => {
    if (dirs.includes(id)) { off.current.add(id); setFull(false); setDirs(dirs.filter((x) => x !== id)); return; }
    if (dirs.length >= M_MAX) { setFull(true); return; }
    off.current.delete(id); setDirs([...dirs, id]);
  };
  const say = (t: string) => {
    setWish(t);
    const add = guessDirs(t).filter((x) => !off.current.has(x));
    setDirs((d) => [...new Set([...d, ...add])].slice(0, M_MAX));
  };
  const legacy = dirs.filter((d) => M_DIRS[d]?.legacy);
  const go = async () => {
    if (!authMe()) { setErr(errText('signin')); return; }
    setBusy(true); setErr('');
    const m: MentorState = { on: true, dirs, min, when, eve, week: 1, goal: '', days: [], mem: old?.mem ?? [], hints: old?.hints, ask: Object.fromEntries(Object.entries(ask).filter(([d]) => dirs.includes(d))), wish: wish.trim() || undefined };
    const a = await askPlan(state, m, today, state.settings.aiYou ?? 'ty');
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    track('mentor', 'start');
    update((s) => ({ ...s, mentor: { ...m, goal: a.goal, days: a.days, base: baseOf(s, dirs), snap: { d: today, v: takeSnap(s, dirs, today) } } }));
    onDone(a.hello);
  };
  const tile = (id: string) => <button key={id} type="button" className={dirs.includes(id) ? 'on' : ''} aria-pressed={dirs.includes(id)} onClick={() => toggle(id)}><SvcIcon k={svcOf(id)?.ic ?? ''} size={48} /><span>{mName(id)}</span></button>;
  const sees = dirs.map((d) => ({ d, t: svcOf(d)?.sees(state, today) ?? '' })).filter((x) => x.t);
  const qs = dirs.flatMap((d) => (svcOf(d)?.qs(state, today) ?? []).map((q, i) => ({ d, i, q })));
  // answers are kept as «question: answer» under their service
  const picked = (d: string, q: string) => ask[d]?.find((x) => x.startsWith(`${q} `))?.slice(q.length + 1);
  const pick = (d: string, q: string, o: string) => setAsk((x) => { const l = (x[d] ?? []).filter((y) => !y.startsWith(`${q} `)); return { ...x, [d]: picked(d, q) === o ? l : [...l, `${q} ${o}`] }; });

  if (step === 2) return (
    <div className="page mnt">
      <button type="button" className="link-btn pro-back" onClick={() => { setStep(1); window.scrollTo(0, 0); }}><IcT t={_t("← Назад")} /></button>
      <div className="mn-hd"><div className="mn-av">ن</div><div><b>{_t("Наставник")}</b><small>{dirs.map(mName).join(' · ')}</small></div></div>
      {sees.length > 0 && <div className="mn-sees"><b>{_t("Что я уже вижу")}</b>{sees.map((x) => <div key={x.d} className="mn-chl"><SvcIcon k={svcOf(x.d)?.ic ?? ''} size={26} /><span>{mName(x.d)}: {x.t}</span></div>)}</div>}
      {qs.map(({ d, i, q }) => <div key={d + i} className="mn-q">
        <div className="mn-m a"><p>{i === 0 && dirs.length > 1 && <b>{mName(d)}. </b>}{q.q}</p></div>
        <div className="mn-qr">{q.opts.map((o) => <button key={o} type="button" className={picked(d, q.q) === o ? 'on' : ''} aria-pressed={picked(d, q.q) === o} onClick={() => pick(d, q.q, o)}>{o}</button>)}</div>
      </div>)}
      <div className="mn-q"><div className="mn-m a"><p>{_t("Сколько времени в день есть на всё вместе?")}</p></div>
        <div className="mn-qr">{[15, 30, 45, 60].map((n) => <button key={n} type="button" className={min === n ? 'on' : ''} aria-pressed={min === n} onClick={() => setMin(n)}>{n === 60 ? _t("1 час") : _tj("{0} мин", n)}</button>)}</div></div>
      <div className="mn-lbl">{_t("Когда писать")}</div>
      <When when={when} eve={eve} set={(p) => { if (p.when) setWhen(p.when); if (p.eve !== undefined) setEve(p.eve); }} />
      <div className="mn-foot"><button type="button" className="svs-b1 w" disabled={busy} onClick={go}>{busy ? _t("Составляю план…") : _t("Составить план")}</button></div>
      {err && <p className="tiny mn-err">{err}</p>}
      <p className="tiny mn-c">{_t("На вопросы можно не отвечать. План меняется в любой момент, просто напиши в чат.")}</p>
    </div>
  );
  return (
    <div className="page mnt">
      <button type="button" className="link-btn pro-back" onClick={onExit}><IcT t={back} /></button>
      <div className="mn-hd"><div className="mn-av">ن</div><div><b>{name ? _tj("Ассаляму алейкум, {0}!", name) : _t("Ассаляму алейкум!")}</b><small>{_t("Чем займёмся вместе?")}</small></div></div>
      <Say value={wish} set={say} ph={_t("Скажи своими словами: «Хочу в умру и дочитать книгу»")} lines={2} />
      {[...M_GROUPS, ...(legacy.length ? [{ t: _t("Было раньше"), ids: legacy }] : [])].map((g) => <div key={g.t}><div className="mn-lbl">{g.t}</div><div className="mn-tiles">{g.ids.map(tile)}</div></div>)}
      {dirs.includes('nikah') && <p className="tiny mn-c">{_t("Никах: помогу с анкетой и вопросами. Анкету и переписку я не читаю.")}</p>}
      <div className="mn-foot">
        {full && <p className="tiny mn-c" role="status">{_tj("Вместе можно вести до {0}, чтобы не перегореть.", M_MAX)}</p>}
        <button type="button" className="svs-b1 w" disabled={!dirs.length} onClick={() => { setStep(2); window.scrollTo(0, 0); }}>{dirs.length ? _tj("Дальше · выбрано {0}", dirs.length) : _t("Выбери от одного до четырёх")}</button>
      </div>
      <FreeNow />
    </div>
  );
}

function Bars({ state, m }: { state: AppState; m: MentorState }) {
  return <>{weekBySvc(state, m).map((x) => <div key={x.dir} className="mn-card mn-svc"><SvcIcon k={svcOf(x.dir)?.ic ?? ''} size={36} /><div><b>{mName(x.dir)}</b><small>{[_tj("сделано {0} из {1}", x.done, x.total), x.move].filter(Boolean).join(' · ')}</small><div className="mn-bar"><i style={{ width: `${(x.done / x.total) * 100}%` }} /></div></div></div>)}</>;
}

function WeekEnd({ state, m, today, you, onReady }: { state: AppState; m: MentorState; today: string; you: string; onReady: (r: NonNullable<MentorState['review']>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const st = weekStats(m);
  const go = async () => {
    setBusy(true); setErr('');
    const a = await askPlan(state, { ...m, week: m.week + 1 }, today, you, m.days);
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    onReady({ week: m.week, review: a.review, changes: a.changes, done: st.done, total: st.total, next: { goal: a.goal, days: a.days, hello: a.hello } });
  };
  return <div className="mn-card gold">
    <b>{_tj("Неделя {0} закончилась", m.week)}</b>
    <p className="tiny">{_tj("Сделано {0} из {1}. Наставник подведёт итог и составит план на следующую неделю.", st.done, st.total)}</p>
    <button type="button" className="svs-b1 w" disabled={busy} onClick={go}>{busy ? _t("Подвожу итог…") : _t("Итог недели и новый план")}</button>
    {err && <p className="tiny mn-err">{err}</p>}
  </div>;
}

function Review({ state, m, today, you, onAccept, onRedo }: { state: AppState; m: MentorState; today: string; you: string; onAccept: () => void; onRedo: (r: NonNullable<MentorState['review']>) => void }) {
  const r = m.review!;
  const [fix, setFix] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const redo = async () => {
    setBusy(true); setErr('');
    const a = await askPlan(state, { ...m, week: r.week + 1 }, today, you, m.days, note);
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    setFix(false); setNote('');
    onRedo({ ...r, review: a.review.length ? a.review : r.review, changes: a.changes, next: { goal: a.goal, days: a.days, hello: a.hello } });
  };
  return <div className="mn-review">
    <h3>{_tj("Итог недели {0}", r.week)}</h3>
    <p className="tiny">{_tj("Сделано {0} из {1}", r.done, r.total)}</p>
    <Bars state={state} m={m} />
    {r.review.length > 0 && <><div className="mn-lbl">{_t("Что заметил")}</div><div className="mn-card">{r.review.map((x, i) => <p key={i} className="mn-li">{x}</p>)}</div></>}
    <div className="mn-lbl">{_tj("Что меняю на неделю {0}", r.week + 1)}</div>
    <div className="mn-card gold">{r.changes.map((x, i) => <p key={i} className="mn-li">• {x}</p>)}{r.next.goal && <p className="tiny">{_tj("Цель: {0}", r.next.goal)}</p>}</div>
    {fix && <textarea className="mn-note" rows={3} value={note} maxLength={600} placeholder={_t("Что поменять? Например: тренировки только по выходным")} onChange={(e) => setNote(e.target.value)} />}
    <div className="mn-row2">
      <button type="button" className="svs-b1" onClick={onAccept} disabled={busy}>{_t("Принять план")}</button>
      {fix ? <button type="button" className="svs-b2" disabled={busy || !note.trim()} onClick={redo}>{busy ? _t("Составляю…") : _t("Составить заново")}</button>
        : <button type="button" className="svs-b2" onClick={() => setFix(true)}>{_t("Поправить")}</button>}
    </div>
    {err && <p className="tiny mn-err">{err}</p>}
    <p className="tiny mn-c">{_t("Итог видишь только ты. Делиться необязательно.")}</p>
  </div>;
}

