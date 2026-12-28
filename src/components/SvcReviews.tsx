// «Оценки и отзывы» on the page of a service and the sheet to write one (28.12.2026, src/svcReviews.ts, mockup services-reviews).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AppState } from '../types';
import { _t, _tj } from '../i18n';
import { authMe } from '../auth';
import { askEmail } from '../emailAsk';
import { sendFeedback } from '../feedback';
import { localNick, nickMissing } from '../nickPick';
import { track } from '../usage';
import { avgText, BODY_MAX, dropReview, handOver, rateSvc, ratingsN, reportReview, reviewsOf, reviewsOn, usedSvc, useSvcStats, whenText, type MyReview, type SvcReview, type SvcStat } from '../svcReviews';
import { NickPicker } from './NickTake';
import { SvcIcon } from './SvcIcon';

const FIVE = [1, 2, 3, 4, 5];
export const Stars = ({ v, cls = '' }: { v: number; cls?: string }) => (
  <span className={`rv-st ${cls}`} role="img" aria-label={_t("{0} из 5", v)}>{FIVE.map((i) => <i key={i} className={i <= v ? 'on' : ''} aria-hidden="true">★</i>)}</span>
);
/** Five buttons to choose the stars. */
export function PickStars({ v, onPick }: { v: number; onPick: (n: number) => void }) {
  return (
    <div className="rv-pick" role="radiogroup" aria-label={_t("Оценка")}>
      {FIVE.map((i) => <button key={i} type="button" role="radio" aria-checked={v === i} aria-label={_t("{0} из 5", i)} className={i <= v ? 'on' : ''} onClick={() => onPick(i)}>★</button>)}
    </div>
  );
}
/** «★ 4,7 · 37», only from 5 ratings on. */
export const RateLine = ({ s }: { s?: SvcStat }) => (s?.avg ? <em className="rv-line">★ {avgText(s.avg)} <u>· {s.n}</u></em> : null);

const Answer = ({ t }: { t: string }) => (t ? <div className="rv-ans"><b>{_t("Ответ Living Muslim")}</b>{t}</div> : null);
const WHY = { abuse: () => _t("грубость"), ads: () => _t("реклама"), private: () => _t("чужие данные") };

function One({ x }: { x: SvcReview }) {
  const [open, setOpen] = useState(false);
  const [rep, setRep] = useState(x.rep);
  return (
    <div className="rv-one">
      <div className="rv-h"><b>@{x.who}</b><small>{whenText(x.at)}</small>
        {!x.my && authMe() && <button type="button" className="rv-more" aria-expanded={open} aria-label={_t("Ещё")} onClick={() => setOpen(!open)}>⋯</button>}</div>
      <Stars v={x.stars} />
      <p>{x.body}</p>
      <Answer t={x.answer} />
      {open && (rep ? <small className="rv-rep">{_t("Спасибо, мы посмотрим этот отзыв.")}</small>
        : <button type="button" className="link-btn rv-rep" onClick={async () => { if (await reportReview(x.id)) setRep(true); }}>{_t("Пожаловаться на отзыв")}</button>)}
    </div>
  );
}

interface BoxProps { id: string; title: string; ic: string; state: AppState; onOpenSvc: () => void; /** «Как тебе …?» from the main screen: open the sheet with these stars */ start?: number }
export function SvcReviewsBox({ id, title, ic, state, onOpenSvc, start }: BoxProps) {
  const st = useSvcStats()[id];
  const [on, setOn] = useState(false);
  const [mine, setMine] = useState<MyReview | null>(null);
  const [list, setList] = useState<SvcReview[] | null>(null);
  const [n, setN] = useState(0);
  const [all, setAll] = useState(false);
  const [write, setWrite] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const load = async () => {
    const r = await reviewsOf(id);
    if (!live.current || !r) return;
    setMine(r.mine); setList(r.list); setN(r.n);
  };
  useEffect(() => {
    live.current = true;
    void reviewsOn().then((v) => { if (!live.current || !v) return; setOn(true); void load(); if (start) setWrite(start); });
    return () => { live.current = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  const begin = async () => {
    setMsg('');
    if (!usedSvc(id) && !mine) { setMsg('try'); return; }
    if (!authMe()) { await askEmail('other'); if (!authMe()) return; await load(); }
    track('store', `review_open_${id}`);
    setWrite(mine?.stars ?? 0);
  };
  const sent = async (rid: number, wait: boolean) => {
    setWrite(null); setMsg(wait ? 'wait' : 'ok'); await load();
    if (wait) { await handOver(rid); await load(); if (live.current) setMsg((m) => (m === 'wait' ? 'done' : m)); }
  };
  const more = async () => {
    setBusy(true);
    const r = await reviewsOf(id, list?.length ?? 0);
    if (live.current && r) setList((l) => [...(l ?? []), ...r.list.filter((x) => !(l ?? []).some((y) => y.id === x.id))]);
    setBusy(false);
  };
  const others = (list ?? []).filter((x) => !x.my);
  const nOthers = Math.max(0, n - (list ?? []).filter((x) => x.my).length);
  const shown = all ? others : others.slice(0, 3);
  const wr = mine ? null : <button type="button" className="rv-wr" onClick={() => void begin()}>{st?.n ? _t("★ Написать отзыв") : _t("★ Будь первым")}</button>;
  return (
    <section className="rv-box" id="reviews">
      <div className="pgl svt-lbl"><span>{_t("Оценки и отзывы")}</span>{!all && nOthers > 3 && <button type="button" className="link-btn" onClick={() => setAll(true)}>{_t("Все {0} ›", nOthers)}</button>}</div>
      {st?.avg && st.s ? (
        <div className="rv-sum">
          <div><strong>{avgText(st.avg)}</strong><small>{ratingsN(st.n)}</small></div>
          <div className="rv-bars" aria-hidden="true">{[5, 4, 3, 2, 1].map((k) => <div key={k}><small>{k}</small><i><u style={{ width: `${Math.round((st.s![k - 1] / st.n) * 100)}%` }} /></i></div>)}</div>
        </div>
      ) : !st?.n ? (
        <div className="rv-none"><Stars v={0} /><b>{_t("Отзывов пока нет")}</b><p>{_t("Пользуешься этим сервисом? Расскажи, удобно ли. Это поможет другим и нам.")}</p>{wr}</div>
      ) : <p className="tiny">{_t("Оценок пока {0}. Среднюю покажем, когда их будет 5.", st.n)}</p>}
      {st?.n ? wr : null}
      {msg === 'try' && <p className="rv-msg" role="status">{_t("Сначала открой сервис и попробуй, потом возвращайся с отзывом.")} <button type="button" className="link-btn" onClick={onOpenSvc}>{_t("Открыть")}</button></p>}
      {(msg === 'ok' || msg === 'wait' || msg === 'done') && <p className="rv-msg ok" role="status">{msg === 'wait' ? _t("Спасибо! Оценка уже учтена, текст появится после короткой проверки.") : _t("Спасибо! Твоё мнение помогает сделать сервис лучше.")}</p>}
      {mine && (
        <div className="rv-one rv-mine">
          <div className="rv-h"><b>{_t("Твой отзыв")}</b><small>{whenText(mine.at)}</small></div>
          <Stars v={mine.stars} />
          {mine.body && <p>{mine.body}</p>}
          {mine.status === 'hid' ? <small className="rv-state bad">{_t("Скрыт, причина: {0}. Измени текст, и мы проверим его снова.", (WHY[mine.why || 'abuse'] ?? WHY.abuse)())}</small>
            : mine.status !== 'ok' && <small className="rv-state">{_t("Текст на проверке, пока его видишь только ты")}</small>}
          <Answer t={mine.answer} />
          <div className="rv-acts"><button type="button" className="link-btn" onClick={() => void begin()}>{_t("Изменить")}</button>
            <button type="button" className="link-btn" onClick={async () => { if (confirm(_t("Удалить твой отзыв и оценку?")) && await dropReview(id)) { setMsg(''); await load(); } }}>{_t("Удалить")}</button></div>
        </div>
      )}
      {shown.map((x) => <One key={x.id} x={x} />)}
      {all && others.length < nOthers && <button type="button" className="link-btn rv-next" disabled={busy} onClick={() => void more()}>{busy ? _t("Загружаю…") : _t("Показать ещё")}</button>}
      {write !== null && <ReviewSheet id={id} title={title} ic={ic} state={state} mine={mine} stars={write} onClose={() => setWrite(null)} onSent={(r, w) => void sent(r, w)} />}
    </section>
  );
}

function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(<><div className="dim rv-dim" onClick={onClose} /><div className="sheet rv-sheet" role="dialog" aria-modal="true" aria-label={label}><div className="grab" />{children}</div></>, document.body);
}

/** Stars are enough; a text goes with the nick, and without a nick the sheet offers to take one right here. */
function ReviewSheet({ id, title, ic, state, mine, stars, onClose, onSent }: { id: string; title: string; ic: string; state: AppState; mine: MyReview | null; stars: number; onClose: () => void; onSent: (id: number, wait: boolean) => void }) {
  const [v, setV] = useState(stars);
  const [t, setT] = useState(mine?.body ?? '');
  const [tell, setTell] = useState(true);
  const [nick, setNick] = useState(localNick());
  const [step, setStep] = useState<'form' | 'nick'>('form');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { let on = true; if (!nick) void nickMissing().then(() => { if (on) setNick(localNick()); }); return () => { on = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const low = v > 0 && v <= 2;
  const text = t.trim();
  const send = async (body: string, named = nick) => {
    if (!v || busy) return;
    if (body && !named) { setStep('nick'); return; }
    setBusy(true); setErr('');
    const r = await rateSvc(id, v, body);
    if (r.r === 'nick') { setBusy(false); setStep('nick'); return; }
    if (r.r !== 'ok' || !r.id) { setBusy(false); setErr(r.r === 'many' ? _t("Слишком много отзывов подряд. Попробуй позже.") : r.r === 'auth' ? _t("Отзывы пишут после входа по почте.") : _t("Не отправилось. Проверь интернет и попробуй ещё раз.")); return; }
    track('store', `review_${id}_${v}`);
    if (low && tell && text && text !== mine?.body) await sendFeedback({ kind: 'bug', sec: id, title: _t("Отзыв о сервисе «{0}», звёзд: {1}", title, v), body: text, trig: 'review' });
    onSent(r.id, r.status === 'review');
  };
  if (step === 'nick') return (
    <Sheet label={_t("Возьми ник для отзыва")} onClose={onClose}>
      <div className="svt-mh"><SvcIcon k={ic} size={44} /><span><b>{_t("Возьми ник для отзыва")}</b><small>{_t("Его увидят рядом с твоим текстом")}</small></span></div>
      <NickPicker state={state} src="review" act={() => _t("Взять ник и отправить")} onTaken={(x) => { setNick(x); setStep('form'); void send(text, x); }} later={_t("Оставить только звёзды")} onLater={() => { setT(''); setStep('form'); void send(''); }} />
      {err && <p className="rv-err" role="alert">{err}</p>}
    </Sheet>
  );
  return (
    <Sheet label={_t("Написать отзыв")} onClose={onClose}>
      <div className="svt-mh"><SvcIcon k={ic} size={44} /><span><b>{low ? _t("Что не понравилось?") : _t("Как тебе «{0}»?", title)}</b></span></div>
      <PickStars v={v} onPick={setV} />
      <textarea className="rv-ta" rows={3} maxLength={BODY_MAX} value={t} onChange={(e) => setT(e.target.value)} placeholder={_t("Что удобно, чего не хватает? Можно без текста")} aria-label={_t("Текст отзыва")} />
      <div className="rv-cnt">{_t("{0} из {1}", t.length, BODY_MAX)}</div>
      {low && (
        <div className="rv-fix"><b>{_t("Что-то сломалось?")}</b><p>{text ? _t("Передадим команде и напишем тебе, когда починим.") : _t("Напиши, что именно. Передадим команде и напишем тебе, когда починим.")}</p>
          <label><input type="checkbox" checked={tell && !!text} disabled={!text} onChange={(e) => setTell(e.target.checked)} />{_t("Сообщить команде")}</label></div>
      )}
      {text && <div className="rv-nick"><i aria-hidden="true">@</i><span>{nick ? _tj("Отзыв увидят все, {0}", <b key="n">{_t("с твоим ником @{0}", nick)}</b>) : _t("Отзыв увидят все, рядом будет твой ник")}</span></div>}
      {err && <p className="rv-err" role="alert">{err}</p>}
      <button type="button" className="svs-b1 w" disabled={!v || busy} onClick={() => void send(text)}>{busy ? _t("Отправляю…") : _t("Отправить")}</button>
      <p className="tiny svs-c">{!v ? _t("Нажми на звёзды, чтобы оценить.") : text ? _t("Звёзды появятся сразу, текст после короткой проверки.") : _t("Звёзд достаточно, текст по желанию.")}</p>
    </Sheet>
  );
}
