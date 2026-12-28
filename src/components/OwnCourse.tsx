import { useEffect, useState } from 'react';
import { Ic, IcT } from './LIcon';
import type { AppState } from '../types';
import type { VideoItem, VideoState } from '../videos';
import { catOf } from '../videos';
import { buyCourse, courseOpen, lessonKey, lessonOpen, lmOf, lmPoster, walletCached, walletSync, type LmLesson } from '../ownCourse';
import { eur, FREE_NOW, owned, PAID_LATER, payMode } from '../svcStore';
import { askAssistant } from './Assistant';
import { CryptoPay, NoPay } from './CryptoPay';
import { useCryptoOk } from '../region';
import { drawCard, shareCard, type CardSpec } from '../share';
import { courseLink } from '../courseFlow';
import { cachedProfile } from './Nick';
import { dayKey, fromKey } from '../dates';
import { _t, LOC } from '../i18n';
import { track, trackOnce } from '../usage';
import type { CryptoOrder } from '../cryptoPay';

// Our own course (kind 'lm', made by Муаллим): the course page, a lesson (video, «Главное», task → habit, 3 questions,
// «Спросить по уроку»), and the certificate. Mockup /mnt/project-files/courses-paid/mockup.png screens 3–7.

type SetVs = (fn: (v: VideoState) => VideoState) => void;
type Page = { p: 'course' } | { p: 'lesson'; i: number } | { p: 'cert' };
const today = () => dayKey(new Date());
const plural = (n: number) => (n === 1 ? _t("урок") : n > 1 && n < 5 ? _t("урока") : _t("уроков"));
const WALLET: CryptoOrder = { kind: 'svc', svc: 'wallet', plan: '5', eur: 5, title: _t("Кошелёк курсов · пополнить €5") };

/** The price line: free, «Сейчас бесплатно» while payments are off (26.12.2026), or €1 / «твой». */
export function LmPrice({ item }: { item: VideoItem }) {
  const p = lmOf(item);
  if (!p) return null;
  if (p.price === 'free') return <span className="lmc-price free">{_t("Бесплатно")}</span>;
  if (!payMode()) return <span className="lmc-price free">{FREE_NOW()}</span>;
  if (courseOpen(item)) return <span className="lmc-price own">{owned('all') ? _t("во «Всё включено»") : _t("твой")}</span>;
  return <span className="lmc-price">€1</span>;
}

export function LmCard({ item, vs, onClick }: { item: VideoItem; vs: VideoState; onClick: () => void }) {
  const p = lmOf(item);
  const n = p?.lessons.length ?? 0;
  const done = (p?.lessons ?? []).filter((l) => vs.pos[lessonKey(item, l)]?.done).length;
  const poster = lmPoster(item);
  return (
    <button type="button" className="vcard lmc" onClick={onClick}>
      <span className="vth" style={poster ? { backgroundImage: `url(${poster})` } : undefined}>
        <i className="lmc-our">Living Muslim</i>
        {n > 0 && <i className="vdur">{n} {plural(n)} · {p?.min} {_t("мин")}</i>}
        {done > 0 && n > 0 && <i className="vbar" style={{ width: `${(done / n) * 100}%` }} />}
      </span>
      <b>{item.title}</b>
      <small><Ic e={catOf(item.cat).ic} cls="lead" />{item.lang === 'en' ? 'EN · ' : ''}<LmPrice item={item} />{vs.doneC?.[item.id] ? _t(" · пройден") : ''}</small>
    </button>
  );
}

function BuySheet({ item, onClose, onOpen }: { item: VideoItem; onClose: () => void; onOpen: () => void }) {
  const [w, setW] = useState(walletCached());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [pay, setPay] = useState(false);
  const cryptoOk = useCryptoOk();
  useEffect(() => { walletSync(true).then(setW); }, []);
  const buy = async () => {
    setBusy(true); setMsg('');
    const r = await buyCourse(item.id);
    setBusy(false);
    if ('ok' in r) { track('videos', 'buy'); onOpen(); return; }
    setMsg(r.error === 'low' ? _t("В кошельке меньше €1. Пополни на €5.") : r.error === 'auth' ? _t("Сначала войди по почте в Профиле.") : _t("Не получилось. Проверь интернет."));
  };
  if (pay) return <CryptoPay order={WALLET} onClose={() => setPay(false)} onPaid={() => { setPay(false); walletSync().then(setW); }} />;
  const cents = w.cents;
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet lmc-buy" role="dialog" aria-label={_t("Открыть курс")}>
        <div className="grab" />
        <h3>{_t("Открыть весь курс")}</h3>
        <p className="tiny">«{item.title}»</p>
        <div className="lmc-wallet"><span>{_t("Кошелёк курсов")}</span><b>{eur(cents / 100)}</b></div>
        {cents >= 100 ? (
          <button type="button" className="pri-btn big-btn" disabled={busy} onClick={buy}>{busy ? '…' : _t("Взять за €1 из кошелька")}</button>
        ) : !cryptoOk ? cryptoOk === false && <NoPay /> : (
          <>
            <p className="tiny">{_t("Сначала пополни кошелёк на €5. Потом каждый курс стоит €1, это 5 курсов.")}</p>
            <button type="button" className="pri-btn big-btn" onClick={() => setPay(true)}>{_t("Пополнить €5")}</button>
          </>
        )}
        <p className="tiny">{_t("«Всё включено» открывает все курсы без кошелька.")}</p>
        {msg && <p className="tiny hk-warn">{msg}</p>}
        <button type="button" className="link-btn" onClick={onClose}>{_t("Не сейчас")}</button>
      </div>
    </>
  );
}

function Quiz3({ item, l, vs, setVs }: { item: VideoItem; l: LmLesson; vs: VideoState; setVs: SetVs }) {
  const qs = l.quiz ?? [];
  const key = lessonKey(item, l);
  const [ans, setAns] = useState<Record<number, number>>({});
  if (!qs.length) return null;
  const best = vs.quiz?.[key];
  const all = qs.every((_, k) => ans[k] !== undefined);
  const right = qs.filter((q, k) => ans[k] === q.a).length;
  return (
    <div className="lmc-quiz">
      <h4>{_t("3 вопроса")}{best !== undefined ? <small> · {_t("лучший результат {0}%", best)}</small> : null}</h4>
      {qs.map((q, k) => (
        <div key={k} className="lmc-q">
          <p>{k + 1}. {q.q}</p>
          {q.opts.map((o, j) => {
            const picked = ans[k] === j;
            const cls = ans[k] === undefined ? '' : j === q.a ? ' ok' : picked ? ' no' : '';
            return <button key={j} type="button" className={`lmc-opt${cls}`} disabled={ans[k] !== undefined} onClick={() => {
              const nx = { ...ans, [k]: j };
              setAns(nx);
              if (qs.every((_, z) => nx[z] !== undefined)) {
                const pct = Math.round((qs.filter((qq, z) => nx[z] === qq.a).length / qs.length) * 100);
                setVs((v) => ({ ...v, quiz: { ...(v.quiz ?? {}), [key]: Math.max(pct, v.quiz?.[key] ?? 0) } }));
              }
            }}>{o}</button>;
          })}
          {ans[k] !== undefined && q.why && <p className="tiny">{q.why}</p>}
        </div>
      ))}
      {all && <p className="lmc-res">{_t("Верно {0} из {1}", right, qs.length)}{right === qs.length ? ' · ' + _t("Машаллах!") : ''}</p>}
    </div>
  );
}

function Lesson({ item, i, vs, setVs, onHabit, onBack, onNext, onWatched }: {
  item: VideoItem; i: number; vs: VideoState; setVs: SetVs; onHabit: (a: string) => 'active' | 'queued' | 'have'; onBack: () => void; onNext: () => void; onWatched: () => void;
}) {
  const p = lmOf(item)!;
  const l = p.lessons[i];
  const key = lessonKey(item, l);
  const [habit, setHabit] = useState('');
  const done = Boolean(vs.pos[key]?.done);
  const markDone = () => {
    setVs((v) => ({ ...v, lastDay: today(), last: { item: item.id, v: key }, pos: { ...v.pos, [key]: { ...(v.pos[key] ?? { t: 0 }), done: true } }, byCourse: { ...(v.byCourse ?? {}), [item.id]: [...new Set([...(v.byCourse?.[item.id] ?? []), key])] } }));
    if (!done) { track('videos', 'lesson'); trackOnce('videos', `start:${item.id}`); onWatched(); }
  };
  useEffect(() => { setVs((v) => ({ ...v, last: { item: item.id, v: key }, started: [...new Set([...(v.started ?? []), item.id])] })); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = l.video;
  const last = i === p.lessons.length - 1;
  return (
    <div className="page vids lmc-lesson">
      <button type="button" className="link-btn pro-back" onClick={onBack}><IcT t={`← ${item.title}`} /></button>
      <p className="lmc-k">{_t("Урок {0} из {1}", i + 1, p.lessons.length)} · {l.min} {_t("мин")}</p>
      <h1 className="page-h">{l.title}</h1>
      {v.mp4 ? <video className="lmc-video" src={v.mp4} poster={v.poster || undefined} controls playsInline preload="metadata" onEnded={markDone} />
        : v.yt ? <div className="lmc-yt"><iframe src={`https://www.youtube-nocookie.com/embed/${v.yt}?rel=0&modestbranding=1`} title={l.title} allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
          : <p className="tiny">{_t("Видео скоро появится.")}</p>}
      {!!l.sum?.length && <div className="lmc-sum"><h4>{_t("Главное")}</h4><ul>{l.sum.map((x, k) => <li key={k}>{x}</li>)}</ul></div>}
      {!!l.text?.length && <details className="lmc-text"><summary>{_t("Текст урока")}</summary>{l.text.map((x, k) => <p key={k}>{x}</p>)}</details>}
      {l.act && (
        <div className="lmc-act">
          <h4>{_t("Задание")}</h4>
          <p>{l.act}</p>
          {habit ? <p className="tiny">{habit === 'have' ? _t("Такая привычка уже есть.") : habit === 'active' ? _t("Добавлено в привычки.") : _t("Добавлено в очередь привычек.")}</p>
            : <button type="button" className="ghost-btn" onClick={() => setHabit(onHabit(l.act!))}>{_t("Сделать привычкой")}</button>}
        </div>
      )}
      <Quiz3 item={item} l={l} vs={vs} setVs={setVs} />
      <button type="button" className="ghost-btn lmc-ask" onClick={() => askAssistant(_t("Вопрос по уроку «{0}» курса «{1}»: ", l.title, item.title))}><Ic e="💬" cls="lead" />{_t("Спросить по уроку")}</button>
      {l.src && <p className="tiny">{_t("Источник")}: {l.src}</p>}
      <button type="button" className="pri-btn big-btn" onClick={() => { markDone(); onNext(); }}>{last ? _t("Завершить курс") : done ? _t("Следующий урок") : _t("Урок пройден, дальше")}</button>
    </div>
  );
}

function Cert({ item, state, vs, setVs, onBack }: { item: VideoItem; state: AppState; vs: VideoState; setVs: SetVs; onBack: () => void }) {
  const p = lmOf(item)!;
  const done = p.lessons.every((l) => vs.pos[lessonKey(item, l)]?.done);
  const day = vs.doneC?.[item.id] ?? today();
  const nick = cachedProfile()?.nick;
  const name = nick ? `@${nick}` : (state.settings.name ?? '').trim();
  const [img, setImg] = useState('');
  const [msg, setMsg] = useState('');
  const spec: CardSpec = {
    theme: 'green', kicker: _t("Сертификат"), title: item.title,
    body: _t("Курс Living Muslim пройден"),
    stats: [[String(p.lessons.length), _t("уроков")], [String(p.min), _t("минут")]],
    note: name || undefined,
    foot: fromKey(day).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' }),
  };
  useEffect(() => {
    if (!done) return;
    if (!vs.doneC?.[item.id]) setVs((v) => ({ ...v, doneC: { ...(v.doneC ?? {}), [item.id]: day } }));
    trackOnce('videos', `done:${item.id}`);
    let url = '';
    drawCard(spec).then((b) => { if (b) { url = URL.createObjectURL(b); setImg(url); } });
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [done, name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="page vids">
      <button type="button" className="link-btn pro-back" onClick={onBack}><IcT t={_t("← К курсу")} /></button>
      {!done ? <p className="page-sub">{_t("Сертификат появится, когда пройдёшь все уроки.")}</p> : (
        <>
          <h1 className="page-h">{_t("Курс пройден. Машаллах!")}</h1>
          <div className="cs-img">{img ? <img src={img} alt={_t("Сертификат: {0}", item.title)} /> : <span>{_t("Рисую сертификат…")}</span>}</div>
          <button type="button" className="pri-btn big-btn" onClick={async () => {
            const r = await shareCard(spec, 'living-muslim-certificate.png', `${_t("Прошёл курс «{0}» в Living Muslim.", item.title)}\n${_t("Попробуй и ты:")} ${courseLink(item.id, nick ?? undefined)}`);
            setMsg(r === 'saved' ? _t("Картинка сохранена, текст со ссылкой скопирован") : '');
          }}>{_t("Поделиться")}</button>
          {msg && <p className="tiny">{msg}</p>}
        </>
      )}
    </div>
  );
}

export function OwnCourse({ item, state, vs, setVs, lockAt, onLocked, onBack, onHabit, onWatched, start }: {
  item: VideoItem; state: AppState; vs: VideoState; setVs: SetVs; lockAt?: (idx: number) => boolean; onLocked?: () => void;
  onBack: () => void; onHabit: (a: string) => 'active' | 'queued' | 'have'; onWatched: () => void; start?: number;
}) {
  const [page, setPage] = useState<Page>(start != null ? { p: 'lesson', i: start } : { p: 'course' });
  const [buy, setBuy] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => { if (payMode() && lmOf(item)?.price === 'eur1') walletSync().then(() => setTick((n) => n + 1)); }, [item.id]);
  const p = lmOf(item);
  if (!p) return null;
  const open = (i: number) => {
    if (lockAt?.(i)) { onLocked?.(); return; }
    if (!lessonOpen(item, i)) { setBuy(true); return; }
    setPage({ p: 'lesson', i }); window.scrollTo(0, 0);
  };
  if (page.p === 'lesson') return (
    <Lesson item={item} i={page.i} vs={vs} setVs={setVs} onHabit={onHabit} onWatched={onWatched}
      onBack={() => setPage({ p: 'course' })}
      onNext={() => (page.i + 1 < p.lessons.length ? open(page.i + 1) : setPage({ p: 'cert' }))} />
  );
  if (page.p === 'cert') return <Cert item={item} state={state} vs={vs} setVs={setVs} onBack={() => setPage({ p: 'course' })} />;
  const doneN = p.lessons.filter((l) => vs.pos[lessonKey(item, l)]?.done).length;
  const next = p.lessons.findIndex((l) => !vs.pos[lessonKey(item, l)]?.done);
  const paid = p.price === 'eur1';
  return (
    <div className="page vids lmc-page">
      <button type="button" className="link-btn pro-back" onClick={onBack}><IcT t={_t("← Курсы")} /></button>
      <div className="lmc-hero" style={lmPoster(item) ? { backgroundImage: `url(${lmPoster(item)})` } : undefined}><i className="lmc-our">Living Muslim</i></div>
      <h1 className="page-h">{item.title}</h1>
      <p className="lmc-meta">{p.lessons.length} {plural(p.lessons.length)} · {p.min} {_t("мин")} · {p.faith ? _t("Вера") : catOf(item.cat).ru} · <LmPrice item={item} /></p>
      {paid && !payMode() && <p className="lmc-free">{PAID_LATER()}</p>}
      {p.sub && <p className="page-sub">{p.sub}</p>}
      {!!p.outcomes.length && <div className="lmc-out"><h4>{_t("Что ты унесёшь")}</h4><ul>{p.outcomes.map((x, k) => <li key={k}>{x}</li>)}</ul></div>}
      <button type="button" className="pri-btn big-btn" onClick={() => (next < 0 ? setPage({ p: 'cert' }) : open(next))}>
        {next < 0 ? _t("Сертификат") : doneN ? _t("Продолжить: урок {0}", next + 1) : _t("Начать курс")}
      </button>
      <div className="vls">
        {p.lessons.map((l, i) => {
          const d = vs.pos[lessonKey(item, l)]?.done;
          const lk = !lessonOpen(item, i);
          return (
            <button key={l.id} type="button" className={`vl${d ? ' d' : ''}${i === next ? ' n' : ''}`} onClick={() => open(i)}>
              <i aria-hidden="true">{d ? <Ic e="✓" /> : lk ? <Ic e="🔒" /> : i + 1}</i>
              <span><b>{l.title}</b><small>{l.min} {_t("мин")}{i === 0 && paid && payMode() ? ` · ${_t("бесплатно")}` : ''}{l.quiz?.length ? ` · ${_t("3 вопроса")}` : ''}</small></span>
            </button>
          );
        })}
      </div>
      {paid && payMode() && !courseOpen(item) && <button type="button" className="ghost-btn" onClick={() => setBuy(true)}>{_t("Открыть весь курс за €1")}</button>}
      {!!p.src.length && <div className="lmc-src"><h4>{_t("Источники")}</h4><ul>{p.src.map((x, k) => <li key={k}>{x}</li>)}</ul><p className="tiny">{_t("Курс написан своими словами по этим книгам и лекциям.")}</p></div>}
      {buy && <BuySheet item={item} onClose={() => setBuy(false)} onOpen={() => { setBuy(false); setTick((n) => n + 1); }} />}
    </div>
  );
}
