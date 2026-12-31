// «Круг» → «Звонки» (24.12.2026, Ильгиз: «кому звонили, кому нет, сколько длился»): one list of private calls and circle
// conversations, only missed ones, everything with one person, who was in a conversation. The data is src/callHist.ts.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ava } from './Nick';
import { Ic } from './LIcon';
import { Arr } from './Calls';
import { RoomAsk } from './Room';
import { callCan, startCall } from '../calls';
import { lookRoom, useRoomLook } from '../room';
import type { CircleKind, CircleRef } from '../cloud';
import { CircleFace } from './CirclePic';
import type { Dm } from '../dm';
import { plural } from '../dates';
import { _t, LOC } from '../i18n';
import { histHide, histPage, histRoom, histRows, lenOf, noTalk, talked, useCallsRefresh, type HistItem, type HistPage, type HistRoom, type HistRow } from '../callHist';

const hm = (iso: string) => new Date(iso).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
function dayName(iso: string) {
  const d = new Date(iso), y = new Date(); y.setDate(y.getDate() - 1);
  return d.toDateString() === new Date().toDateString() ? _t("Сегодня") : d.toDateString() === y.toDateString() ? _t("Вчера") : d.toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
}
/** Splits a list into days, newest first. */
function byDay<T>(l: T[], at: (x: T) => string): [string, T[]][] {
  const o: [string, T[]][] = [];
  for (const x of l) { const n = dayName(at(x)); if (o[o.length - 1]?.[0] === n) o[o.length - 1][1].push(x); else o.push([n, [x]]); }
  return o;
}
const dirOf = (x: HistItem) => (x.miss ? 'miss' : x.out ? 'out' : 'in');
const nameOf = (x: HistItem) => x.name || (x.t === 'room' ? _t("Круг") : _t("Участник"));

const kindOf = (x: HistItem) => (x.v ? (x.miss ? _t("Пропущенный видеозвонок") : x.out ? _t("Исходящий видеозвонок") : _t("Входящий видеозвонок"))
  : x.miss ? _t("Пропущенный") : x.out ? _t("Исходящий") : _t("Входящий"));

function lineOf(x: HistItem) {
  if (x.t === 'room') return [x.mine ? _t("Разговор") : _t("Без тебя"), _t("{0} чел.", x.people), lenOf(x.sec)].join(' · ');
  if (x.miss) return kindOf(x);
  return `${kindOf(x)} · ${talked(x) ? lenOf(x.sec) : noTalk(x.k)}`;
}

function RoomAva({ code, kind, size = 46 }: { code: string; kind: string; size?: number }) {
  return <span className="chist-rav" style={{ width: size, height: size, fontSize: size * 0.46 }}><CircleFace code={code} kind={kind as CircleKind} cls="chist-rface" /></span>;
}

/** What the tab showed last, so that coming back to it draws at once. */
const kept: Record<string, HistPage | undefined> = {};

export type HistOpen = HistItem;

/** The tab itself. */
export function CallsTab({ dms, circles, onDetail, onOpen, onSeen }: {
  dms: Dm[]; circles: Map<string, CircleRef>; onDetail: (x: HistOpen) => void; onOpen: (c: CircleRef) => void; onSeen: () => void;
}) {
  const [missed, setMissed] = useState(false);
  const key = missed ? 'm' : 'a';
  const [pages, setPages] = useState<{ key: string; p: HistPage } | null>(() => (kept.a ? { key: 'a', p: kept.a } : null));
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const older = useRef(false); // «Показать раньше» was pressed: the refresh must not fold the list back
  const cur = useRef(key); cur.current = key;
  const page = pages?.key === key ? pages.p : null;
  const show = (k: string, p: HistPage) => { kept[k] = p; if (cur.current === k) setPages({ key: k, p }); };

  const load = useCallback(() => {
    if (older.current) return;
    void histPage({ missed }).then((p) => {
      if (older.current || cur.current !== (missed ? 'm' : 'a')) return;
      if (!p) { setErr(_t("Не загрузилось. Проверь интернет.")); return; }
      setErr(''); show(missed ? 'm' : 'a', p); onSeen();
    });
  }, [missed]); // eslint-disable-line react-hooks/exhaustive-deps
  useCallsRefresh(true, load);
  const pick = (m: boolean) => { older.current = false; const k = m ? 'm' : 'a'; setMissed(m); setPages(kept[k] ? { key: k, p: kept[k] } : null); };

  const more = async () => {
    if (!page) return;
    older.current = true;
    const p = await histPage({ missed, before: page.items[page.items.length - 1].at });
    if (!p) { setErr(_t("Не загрузилось. Проверь интернет.")); return; }
    if (cur.current === key) setPages({ key, p: { ...p, items: [...page.items, ...p.items] } });
  };
  const hide = async (ids: string[]) => {
    if (!page) return;
    const was = page;
    show(key, { ...page, items: page.items.filter((x) => !ids.includes(x.id)) });
    delete kept[missed ? 'a' : 'm'];
    if (!(await histHide({ ids }))) { show(key, was); setErr(_t("Не сохранилось. Проверь интернет.")); }
  };
  const clear = async () => {
    setAsk(false);
    if (!(await histHide())) { setErr(_t("Не сохранилось. Проверь интернет.")); return; }
    delete kept.a; delete kept.m; older.current = false;
    setPages({ key, p: { items: [], more: false, total: null } });
  };

  return (
    <>
      <div className="wa-filt cf-filt chist-filt">
        <button type="button" aria-pressed={!missed} onClick={() => pick(false)}>{_t("Все звонки")}</button>
        <button type="button" aria-pressed={missed} onClick={() => pick(true)}>{_t("Пропущенные")}</button>
        {!missed && page && page.items.length > 0 && <button type="button" className="chist-clear" onClick={() => setAsk(true)}>{_t("Очистить всё")}</button>}
      </div>
      {err && <p className="chist-err" role="alert">{err}</p>}
      {!page ? (err ? null : <p className="wa-none">{_t("Загружаю…")}</p>)
        : !page.items.length ? (missed ? <p className="wa-none">{_t("Пропущенных звонков нет")}</p> : <Empty dms={dms} />)
          : byDay(histRows(page.items), (r) => r.it.at).map(([d, rows]) => (
            <section key={d} className="chist-day">
              <h3>{d}</h3>
              {rows.map((r) => <Row key={r.it.id} r={r} chat={circles.get(r.it.code)} onDetail={onDetail} onOpen={onOpen} onHide={() => void hide(r.ids)} />)}
            </section>
          ))}
      {page?.more && <button type="button" className="link-btn chist-more" onClick={() => void more()}>{_t("Показать раньше")}</button>}
      {page && page.items.length > 0 && !page.more && <p className="chist-note">{_t("История хранится 90 дней. Разговоры не записываются.")}</p>}
      {ask && createPortal(
        <>
          <div className="dim" onClick={() => setAsk(false)} />
          <div className="sheet vroom-ask" role="dialog" aria-modal="true" aria-label={_t("Очистить историю звонков?")}>
            <h3>{_t("Очистить историю звонков?")}</h3>
            <p>{_t("Список станет пустым только у тебя, вернуть его нельзя. В чатах и у других людей записи останутся.")}</p>
            <button type="button" className="pri-btn" onClick={() => void clear()}>{_t("Очистить")}</button>
            <button type="button" className="link-btn" onClick={() => setAsk(false)}>{_t("Отмена")}</button>
          </div>
        </>, document.body)}
    </>
  );
}

/** A line of the list. It scrolls sideways to «Убрать»: a swipe on a phone, two fingers or Tab on a computer. */
function Row({ r, chat, onDetail, onOpen, onHide }: { r: HistRow; chat?: CircleRef; onDetail: (x: HistItem) => void; onOpen: (c: CircleRef) => void; onHide: () => void }) {
  const x = r.it, n = r.ids.length;
  return (
    <div className="chist-sw">
      <div className="chist-row">
        <button type="button" className="chist-main" onClick={() => onDetail(x)}>
          {x.t === 'room' ? <RoomAva code={x.code} kind={x.kind} /> : <Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={46} />}
          <span><b className={x.miss ? 'miss' : ''}>{nameOf(x)}{n > 1 ? ` (${n})` : ''}</b><small>{x.t === 'room' ? <Ic e="👥" /> : <Arr k={dirOf(x)} />}<span>{lineOf(x)}</span></small></span>
          <time dateTime={x.at}>{hm(x.at)}</time>
        </button>
        {x.t === 'call' ? <button type="button" className="chist-go" aria-label={_t("Позвонить: {0}", nameOf(x))} onClick={() => void startCall(x)}><Ic e="📞" /></button>
          : chat ? <button type="button" className="chist-go" aria-label={_t("Открыть чат: {0}", nameOf(x))} onClick={() => onOpen(chat)}><Ic e="💬" /></button> : null}
      </div>
      <button type="button" className="chist-del" aria-label={_t("Убрать из истории: {0}", nameOf(x))} onClick={onHide}><Ic e="🗑" />{_t("Убрать")}</button>
    </div>
  );
}

function Empty({ dms }: { dms: Dm[] }) {
  const [can, setCan] = useState<Dm[]>([]);
  const codes = dms.slice(0, 6).map((d) => d.code).join();
  useEffect(() => {
    let alive = true;
    const l = dms.slice(0, 6);
    void Promise.all(l.map((d) => callCan(d.code))).then((r) => { if (alive) setCan(l.filter((_, i) => r[i] === 'ok').slice(0, 4)); });
    return () => { alive = false; };
  }, [codes]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="chist-empty">
      <i><Ic e="📞" /></i>
      <b>{_t("Звонков пока нет")}</b>
      <p>{_t("Открой личный чат и нажми трубку вверху.")}{can.length > 0 && ` ${_t("Или позвони отсюда:")}`}</p>
      {can.map((d) => (
        <div key={d.code} className="chist-row">
          <span className="chist-main"><Ava pick={d.avatar} color={d.color} photo={d.photo} name={d.name} size={46} /><span><b>{d.name || _t("Участник")}</b></span></span>
          <button type="button" className="chist-go" aria-label={_t("Позвонить: {0}", d.name)} onClick={() => void startCall(d)}><Ic e="📞" /></button>
        </div>
      ))}
    </div>
  );
}

/** One line of the list opened: a person, or a conversation. */
export function CallDetail({ x, chat, me, onOpen }: { x: HistItem; chat?: CircleRef; me: string | null; onOpen: (c: CircleRef) => void }) {
  return x.t === 'room' ? <RoomDetail x={x} chat={chat} me={me} onOpen={onOpen} /> : <PersonDetail x={x} chat={chat} onOpen={onOpen} />;
}

function Head({ title, ava, name, sub, children }: { title: string; ava: ReactNode; name: string; sub: string; children: ReactNode }) {
  return (
    <>
      <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{title}</b></div>
      <div className="chist-top">{ava}<h2>{name}</h2><p>{sub}</p><div className="chist-bs">{children}</div></div>
    </>
  );
}

function PersonDetail({ x, chat, onOpen }: { x: HistItem; chat?: CircleRef; onOpen: (c: CircleRef) => void }) {
  const [p, setP] = useState<HistPage | null>(null);
  const [err, setErr] = useState('');
  const older = useRef(false);
  const load = useCallback(() => {
    if (older.current) return;
    void histPage({ peer: x.uid }).then((r) => { if (older.current) return; if (r) { setP(r); setErr(''); } else setErr(_t("Не загрузилось. Проверь интернет.")); });
  }, [x.uid]);
  useCallsRefresh(true, load);
  const more = async () => {
    if (!p) return;
    older.current = true;
    const r = await histPage({ peer: x.uid, before: p.items[p.items.length - 1].at });
    if (r) setP({ ...r, items: [...p.items, ...r.items] }); else setErr(_t("Не загрузилось. Проверь интернет."));
  };
  const hide = async () => {
    if (!(await histHide({ peer: x.uid }))) { setErr(_t("Не сохранилось. Проверь интернет.")); return; }
    delete kept.a; delete kept.m;
    history.back();
  };
  const n = p?.total?.n ?? 0;
  return (
    <div className="page wa-list chist-page">
      <Head title={_t("Звонки")} name={nameOf(x)} ava={<Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={84} />}
        sub={p?.total ? `${_t("За 90 дней")}: ${n} ${plural(n, _t("звонок"), _t("звонка"), _t("звонков"))}${p.total.sec ? `, ${lenOf(p.total.sec)}` : ''}` : ' '}>
        <button type="button" onClick={() => void startCall(x)}><Ic e="📞" />{_t("Позвонить")}</button>
        {chat && <button type="button" onClick={() => onOpen(chat)}><Ic e="💬" />{_t("Чат")}</button>}
      </Head>
      {err && <p className="chist-err" role="alert">{err}</p>}
      {p && byDay(p.items, (i) => i.at).map(([d, l]) => (
        <section key={d} className="chist-day">
          <h3>{d}</h3>
          <div className="chist-box">
            {l.map((i) => (
              <div key={i.id} className="chist-it">
                <i className={i.miss ? 'miss' : ''}><Arr k={dirOf(i)} /></i>
                <span><b className={i.miss ? 'miss' : ''}>{kindOf(i)}</b><small>{talked(i) ? lenOf(i.sec) : i.miss ? _t("гудки {0}", lenOf(i.rang)) : noTalk(i.k)}</small></span>
                <time dateTime={i.at}>{hm(i.at)}</time>
              </div>
            ))}
          </div>
        </section>
      ))}
      {p?.more && <button type="button" className="link-btn chist-more" onClick={() => void more()}>{_t("Показать раньше")}</button>}
      {p && p.items.length > 0 && <button type="button" className="link-btn chist-more chist-red" onClick={() => void hide()}>{_t("Убрать эти звонки из моей истории")}</button>}
    </div>
  );
}

function RoomDetail({ x, chat, me, onOpen }: { x: HistItem; chat?: CircleRef; me: string | null; onOpen: (c: CircleRef) => void }) {
  const [r, setR] = useState<HistRoom | null>(null);
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const look = useRoomLook(chat?.code);
  useEffect(() => { let alive = true; void histRoom(x.id).then((v) => { if (!alive) return; if (v) setR(v); else setErr(_t("Не загрузилось. Проверь интернет.")); }); return () => { alive = false; }; }, [x.id]);
  const hide = async () => {
    if (!(await histHide({ ids: [x.id] }))) { setErr(_t("Не сохранилось. Проверь интернет.")); return; }
    delete kept.a;
    history.back();
  };
  return (
    <div className="page wa-list chist-page">
      <Head title={_t("Разговор")} name={nameOf(x)} ava={<RoomAva code={x.code} kind={x.kind} size={84} />} sub={`${dayName(x.at)}, ${hm(x.at)} · ${lenOf(x.sec)}`}>
        {look?.room ? <button type="button" onClick={() => lookRoom(nameOf(x), look.room!)}><Ic e="📞" />{_t("Идёт разговор")}</button>
          : look?.may === 'ok' && <button type="button" onClick={() => setAsk(true)}><Ic e="📞" />{_t("Начать снова")}</button>}
        {chat && <button type="button" onClick={() => onOpen(chat)}><Ic e="💬" />{_t("Чат")}</button>}
      </Head>
      {err && <p className="chist-err" role="alert">{err}</p>}
      {r && (
        <section className="chist-day">
          <h3>{_t("Кто был")}</h3>
          <div className="chist-box">
            {r.who.map((w) => (
              <div key={w.uid} className="chist-it">
                <Ava pick={w.avatar} color={w.color} photo={w.photo} name={w.name} size={36} />
                <span><b>{w.uid === me ? _t("Ты") : w.name || _t("Участник")}</b>{w.uid === r.starter && <small>{_t("начало разговора")}</small>}</span>
                <time>{lenOf(w.sec)}</time>
              </div>
            ))}
          </div>
        </section>
      )}
      {r && <button type="button" className="link-btn chist-more chist-red" onClick={() => void hide()}>{_t("Убрать из моей истории")}</button>}
      {ask && <RoomAsk code={x.code} title={nameOf(x)} onClose={() => setAsk(false)} />}
    </div>
  );
}
