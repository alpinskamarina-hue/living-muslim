// «Наставник» (13.12.2026, макет утверждён: /mnt/project-files/services-mentor/mockup.png): choose directions,
// the week plan, the chat where it writes first in the morning and asks in the evening, the week review,
// what it remembers and the daily limit. Logic and storage: src/mentor.ts; the server: api/_mentor.js.
import { FreeNow } from './FreeNow';
import { useEffect, useRef, useState } from 'react';
import type { AppState, MentorItem, MentorState } from '../types';
import { _t, _tj, LANG } from '../i18n';
import { IcT } from './LIcon';
import { track } from '../usage';
import { authMe } from '../auth';
import {
  DIRS, LIMIT, applyAnswer, askChat, askPlan, dayOf, deliverDue, dirOf, loadChat, saveChat, usedToday, weekOver, weekStats, type MMsg,
} from '../mentor';

type View = 'chat' | 'plan' | 'set';
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
const ERR: Record<string, () => string> = {
  signin: () => _t("Наставнику нужен вход по почте: Профиль → Аккаунт."),
  limit: () => _tj("На сегодня {0} сообщений закончились. Завтра продолжим, ин шаа Аллах.", LIMIT),
  refused: () => _t("Не получилось ответить. Попробуй сказать по-другому."),
};
const errText = (e: string) => (ERR[e] ?? (() => _t("Нет связи. Попробуй ещё раз.")))();

export function Mentor({ state, update, today, times, back, onExit }: { state: AppState; update: (f: (s: AppState) => AppState) => void; today: string; times: Record<string, Date> | null; back: string; onExit: () => void }) {
  const m = state.mentor;
  const you = state.settings.aiYou ?? 'ty';
  const name = (state.settings.name ?? '').split(' ')[0];
  const [view, setView] = useState<View>('chat');
  const [chat, setChat] = useState<MMsg[]>(loadChat);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const setM = (f: (x: MentorState) => MentorState) => update((s) => (s.mentor ? { ...s, mentor: f(s.mentor) } : s));
  const push = (list: MMsg[]) => { setChat(list); saveChat(list); };

  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => { // the same conversation on another device of this person (src/syncExtra.ts)
    const f = (e: Event) => { if (!busyRef.current && (e as CustomEvent<string[]>).detail.includes('lm.mentor.chat')) setChat(loadChat()); };
    window.addEventListener('lm-extra', f);
    return () => window.removeEventListener('lm-extra', f);
  }, []);

  // The morning plan and the evening question that are due appear as its messages (made from the plan, no AI).
  useEffect(() => {
    if (!m?.on || m.paused) return;
    const n = deliverDue(m, today, times, name, chat);
    if (n) push(n);
  }, [m?.days, today]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (view === 'chat') endRef.current?.scrollIntoView({ block: 'end' }); }, [chat.length, view, busy]);

  if (!m?.on) return <Setup state={state} update={update} today={today} back={back} onExit={onExit} onDone={(hello) => { push([...loadChat(), { id: `h${Date.now()}`, role: 'assistant', text: hello, at: Date.now() }]); setView('chat'); }} />;

  const send = async (t: string) => {
    const q = t.trim();
    if (!q || busy) return;
    setErr(''); setText('');
    const list = [...chat, { id: `u${Date.now()}`, role: 'user' as const, text: q, at: Date.now() }];
    push(list.map((x) => (x.quick ? { ...x, quick: undefined } : x)));
    setBusy(true);
    const a = await askChat(m, list, today, you);
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    track('mentor', 'chat');
    setM((x) => applyAnswer(x, a));
    push([...list.map((x) => (x.quick ? { ...x, quick: undefined } : x)), { id: `a${Date.now()}`, role: 'assistant', text: a.text, at: Date.now(), quick: a.quick.length ? a.quick : undefined }]);
  };
  const tick = (d: string, it: MentorItem) => setM((x) => ({ ...x, days: x.days.map((y) => (y.d === d ? { ...y, items: y.items.map((z) => (z.id === it.id ? { ...z, done: z.done === 1 ? undefined : 1 } : z)) } : y)) }));

  const over = weekOver(m, today);
  const todayDay = dayOf(m, today);
  const used = usedToday(today);

  return (
    <div className="page mnt">
      <button type="button" className="link-btn pro-back" onClick={onExit}><IcT t={back} /></button>
      <div className="mn-hd"><div className="mn-av">ن</div><div><b>{_t("Наставник")}</b><small>{m.paused ? _t("на паузе") : m.goal || _t("ведёт твой план")}</small></div></div>
      <FreeNow />
      <div className="mn-sg mn-tabs">
        {(['chat', 'plan', 'set'] as View[]).map((v) => <button key={v} type="button" className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'chat' ? _t("Сегодня") : v === 'plan' ? _t("План") : _t("Настройки")}</button>)}
      </div>

      {over && !m.review && <WeekEnd m={m} today={today} you={you} onReady={(r) => setM((x) => ({ ...x, review: r }))} />}
      {m.review && <Review m={m} today={today} you={you} onAccept={() => {
        const r = m.review!;
        setM((x) => ({ ...x, week: r.week + 1, goal: r.next.goal, days: r.next.days, review: undefined }));
        push([...chat, { id: `w${Date.now()}`, role: 'assistant', text: r.next.hello, at: Date.now(), auto: 'week' }]);
        setView('chat');
      }} onRedo={(r) => setM((x) => ({ ...x, review: r }))} />}

      {view === 'chat' && <>
        {todayDay && <div className="mn-today">
          <div className="mn-lbl">{_t("Сегодня")} <em>{_tj("{0} из {1}", todayDay.items.filter((x) => x.done === 1).length, todayDay.items.length)}</em></div>
          {todayDay.items.map((it) => <button key={it.id} type="button" className={`mn-it${it.done === 1 ? ' ok' : it.done === 0 ? ' no' : it.done === 2 ? ' half' : ''}`} onClick={() => tick(today, it)}>
            <i>{it.done === 1 ? '✓' : it.done === 0 ? '✕' : it.done === 2 ? '½' : ''}</i><span>{dirOf(it.dir)?.ic} {it.t}</span></button>)}
        </div>}
        <div className="mn-chat">
          {chat.slice(-40).map((x) => <div key={x.id} className={`mn-m ${x.role === 'user' ? 'u' : 'a'}`}>
            <p>{x.text}</p>
            {x.quick && <div className="mn-qr">{x.quick.map((q) => <button key={q} type="button" disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
          </div>)}
          {busy && <div className="mn-m a"><p className="mn-dots">…</p></div>}
          {err && <p className="tiny mn-err">{err}</p>}
          <div ref={endRef} />
        </div>
        <form className="mn-in" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <textarea rows={1} value={text} maxLength={1500} placeholder={_t("Напиши Наставнику…")} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={busy || !text.trim()} aria-label={_t("Отправить")}>➤</button>
        </form>
        <p className="tiny mn-c">{_tj("Сообщений сегодня: {0} из {1}", used, LIMIT)}</p>
      </>}

      {view === 'plan' && <div className="mn-plan">
        <h3>{_tj("Неделя {0}", m.week)}</h3>
        {m.goal && <p className="tiny">{_tj("Цель: {0}", m.goal)}</p>}
        {m.days.map((d) => {
          const ok = d.items.filter((x) => x.done === 1).length;
          return <div key={d.d} className={`mn-day${d.d === today ? ' now' : ''}`}>
            <h4>{fmtDay(d.d)}{d.d === today ? ` · ${_t("сегодня")}` : ''} <em>{d.d <= today && d.items.length ? _tj("{0} из {1}", ok, d.items.length) : ''}</em></h4>
            {d.items.length ? d.items.map((it) => <button key={it.id} type="button" className={`mn-it sm${it.done === 1 ? ' ok' : it.done === 0 ? ' no' : it.done === 2 ? ' half' : ''}`} onClick={() => tick(d.d, it)}>
              <i>{it.done === 1 ? '✓' : it.done === 0 ? '✕' : it.done === 2 ? '½' : ''}</i><span>{dirOf(it.dir)?.ic} {it.t}</span></button>) : <p className="tiny">{_t("День отдыха")}</p>}
          </div>;
        })}
        <p className="tiny mn-c">{_t("Хочешь поменять план? Просто напиши Наставнику во вкладке «Сегодня».")}</p>
      </div>}

      {view === 'set' && <div className="mn-set">
        <div className="mn-lbl">{_t("Что я помню о тебе")}</div>
        {m.mem.length ? m.mem.map((x, i) => <div key={i} className="mn-mem"><span>{x}</span><button type="button" aria-label={_t("Удалить")} onClick={() => setM((y) => ({ ...y, mem: y.mem.filter((_, j) => j !== i) }))}>✕</button></div>)
          : <p className="tiny">{_t("Пока ничего. Расскажи в чате о своём графике, здоровье и целях, и я запомню главное.")}</p>}
        <div className="mn-lbl">{_t("Сообщения сегодня")}</div>
        <div className="mn-card">{_tj("{0} из {1}", used, LIMIT)}<div className="mn-bar"><i style={{ width: `${Math.min(100, (used / LIMIT) * 100)}%` }} /></div><small>{_t("Утреннее и вечернее сообщение Наставника в лимит не входят.")}</small></div>
        <div className="mn-lbl">{_t("Когда писать")}</div>
        <div className="mn-sg">{(['fajr', 'morning', 'day'] as const).map((w) => <button key={w} type="button" className={m.when === w ? 'on' : ''} onClick={() => setM((x) => ({ ...x, when: w }))}>{w === 'fajr' ? _t("После Фаджра") : w === 'morning' ? _t("Утром") : _t("Днём")}</button>)}</div>
        <div className="mn-sg" style={{ marginTop: 6 }}><button type="button" className={!m.eve ? 'on' : ''} onClick={() => setM((x) => ({ ...x, eve: false }))}>{_t("Не вечером")}</button><button type="button" className={m.eve ? 'on' : ''} onClick={() => setM((x) => ({ ...x, eve: true }))}>{_t("Итог после Иши")}</button></div>
        {!state.settings.reminders?.on && <p className="tiny mn-c">{_t("Чтобы Наставник писал первым, включи уведомления: Профиль → Напоминания.")}</p>}
        <button type="button" className="svs-b2 w" onClick={() => setM((x) => ({ ...x, paused: !x.paused }))}>{m.paused ? _t("Снять с паузы") : _t("Поставить на паузу")}</button>
        <button type="button" className="link-btn mn-reset" onClick={() => { update((s) => ({ ...s, mentor: s.mentor ? { ...s.mentor, on: false } : s.mentor })); }}>{_t("Изменить направления и составить план заново")}</button>
      </div>}
    </div>
  );
}

function Setup({ state, update, today, back, onExit, onDone }: { state: AppState; update: (f: (s: AppState) => AppState) => void; today: string; back: string; onExit: () => void; onDone: (hello: string) => void }) {
  const old = state.mentor;
  const [dirs, setDirs] = useState<string[]>(old?.dirs ?? []);
  const [min, setMin] = useState(old?.min ?? 30);
  const [when, setWhen] = useState<MentorState['when']>(old?.when ?? 'fajr');
  const [eve, setEve] = useState(old?.eve ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const name = (state.settings.name ?? '').split(' ')[0];
  const toggle = (id: string) => setDirs((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length >= 4 ? d : [...d, id]));
  const go = async () => {
    if (!authMe()) { setErr(errText('signin')); return; }
    setBusy(true); setErr('');
    const base: MentorState = { on: true, dirs, min, when, eve, week: 1, goal: '', days: [], mem: old?.mem ?? [] };
    const a = await askPlan(base, today, state.settings.aiYou ?? 'ty');
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    track('mentor', 'start');
    update((s) => ({ ...s, mentor: { ...base, goal: a.goal, days: a.days } }));
    onDone(a.hello);
  };
  return (
    <div className="page mnt">
      <button type="button" className="link-btn pro-back" onClick={onExit}><IcT t={back} /></button>
      <div className="mn-hd"><div className="mn-av">ن</div><div><b>{name ? _tj("Ассаляму алейкум, {0}!", name) : _t("Ассаляму алейкум!")}</b><small>{_t("Что будем вести вместе?")}</small></div></div>
      <p className="mn-intro">{_t("Я твой личный наставник, как репетитор или тренер, только каждый день рядом. Выбери, в чём хочешь результат: я поставлю цель, дам план, буду проверять и не дам бросить.")}</p>
      <div className="mn-lbl">{_t("Направления · до 4")}</div>
      <div className="mn-chips">{DIRS.map((d) => <button key={d.id} type="button" className={dirs.includes(d.id) ? 'on' : ''} onClick={() => toggle(d.id)}>{d.ic} {d.name()}{dirs.includes(d.id) ? ' ✓' : ''}</button>)}</div>
      <div className="mn-lbl">{_t("Сколько времени в день")}</div>
      <div className="mn-sg">{[15, 30, 45, 60].map((n) => <button key={n} type="button" className={min === n ? 'on' : ''} onClick={() => setMin(n)}>{n === 60 ? _t("1 час") : _tj("{0} мин", n)}</button>)}</div>
      <div className="mn-lbl">{_t("Когда писать")}</div>
      <div className="mn-sg">{(['fajr', 'morning', 'day'] as const).map((w) => <button key={w} type="button" className={when === w ? 'on' : ''} onClick={() => setWhen(w)}>{w === 'fajr' ? _t("После Фаджра") : w === 'morning' ? _t("Утром") : _t("Днём")}</button>)}</div>
      <div className="mn-sg" style={{ marginTop: 6 }}><button type="button" className={!eve ? 'on' : ''} onClick={() => setEve(false)}>{_t("Не вечером")}</button><button type="button" className={eve ? 'on' : ''} onClick={() => setEve(true)}>{_t("Итог после Иши")}</button></div>
      <button type="button" className="svs-b1 w" disabled={!dirs.length || busy} onClick={go}>{busy ? _t("Составляю план…") : _t("Составить план")}</button>
      {err && <p className="tiny mn-err">{err}</p>}
      <p className="tiny mn-c">{_t("План можно поменять в любой момент, просто напиши в чат.")}</p>
    </div>
  );
}

function WeekEnd({ m, today, you, onReady }: { m: MentorState; today: string; you: string; onReady: (r: NonNullable<MentorState['review']>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const st = weekStats(m);
  const go = async () => {
    setBusy(true); setErr('');
    const a = await askPlan({ ...m, week: m.week + 1 }, today, you, m.days);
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

function Review({ m, today, you, onAccept, onRedo }: { m: MentorState; today: string; you: string; onAccept: () => void; onRedo: (r: NonNullable<MentorState['review']>) => void }) {
  const r = m.review!;
  const [fix, setFix] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const redo = async () => {
    setBusy(true); setErr('');
    const a = await askPlan({ ...m, week: r.week + 1 }, today, you, m.days, note);
    setBusy(false);
    if ('error' in a) { setErr(errText(a.error)); return; }
    setFix(false); setNote('');
    onRedo({ ...r, review: a.review.length ? a.review : r.review, changes: a.changes, next: { goal: a.goal, days: a.days, hello: a.hello } });
  };
  return <div className="mn-review">
    <h3>{_tj("Итог недели {0}", r.week)}</h3>
    <div className="mn-card"><b>{_tj("Сделано {0} из {1}", r.done, r.total)}</b><div className="mn-bar"><i style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%` }} /></div>
      {r.review.map((x, i) => <p key={i} className="mn-li">{x}</p>)}</div>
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

